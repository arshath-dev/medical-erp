import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ReactNode,
} from "react";
import { useAuth } from "./AuthContext";
import {
    audienceTokensFor,
    countUnread,
    isUnread,
    typeMeta,
    type AppNotification,
    type NotificationSeverity,
} from "../domain/notification";
import {
    deleteNotification,
    markAllRead,
    markNotificationRead,
    subscribeToNotifications,
} from "../services/notifications";
import { playNotificationSound, unlockAudio, isAudioUnlocked } from "../services/notificationSound";
import { sweepOverdueInvoices } from "../services/alertSweeps";
import { useNotificationPreferences, type NotificationPreferences } from "../hooks/useNotificationPreferences";
import type { NotificationType } from "../domain/notification";

interface NotificationContextValue {
    /** Visible to this user, newest first, already filtered by preferences. */
    notifications: AppNotification[];
    unreadCount: number;
    loading: boolean;
    error: string | null;
    /** False when the browser is still blocking audio pending a gesture. */
    audioReady: boolean;
    prefs: NotificationPreferences;
    updatePrefs: (patch: Partial<NotificationPreferences>) => void;
    setTypeEnabled: (type: NotificationType, enabled: boolean) => void;
    resetPrefs: () => void;
    markRead: (id: string) => Promise<void>;
    markEverythingRead: () => Promise<void>;
    remove: (id: string) => Promise<void>;
    /** Plays a chime on demand, for the Settings preview. */
    previewSound: (severity: NotificationSeverity) => boolean;
    requestDesktopPermission: () => Promise<boolean>;
}

/** Exported so a harness or test can supply a value without Firestore. */
export const NotificationContext = createContext<NotificationContextValue | null>(null);
export type { NotificationContextValue };

const SEVERITY_RANK: Record<NotificationSeverity, number> = {
    info: 0,
    success: 1,
    warning: 2,
    critical: 3,
};

export function NotificationProvider({ children }: { children: ReactNode }) {
    const { user } = useAuth();
    const { prefs, update, setType, reset } = useNotificationPreferences(user?.id);

    const [raw, setRaw] = useState<AppNotification[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [audioReady, setAudioReady] = useState(() => isAudioUnlocked());

    /**
     * Ids already seen in a previous snapshot. The first snapshot after
     * sign-in fills this without chiming — otherwise every login would
     * replay the whole backlog as a burst of sound.
     */
    const seenIds = useRef<Set<string> | null>(null);

    // Preferences are read inside the snapshot handler; a ref keeps that
    // handler stable so toggling a switch doesn't tear down the listener.
    const prefsRef = useRef(prefs);
    useEffect(() => {
        prefsRef.current = prefs;
    }, [prefs]);

    // ── Live subscription ──────────────────────────────────────────────
    useEffect(() => {
        if (!user) {
            setRaw([]);
            seenIds.current = null;
            return;
        }

        setLoading(true);
        setError(null);
        seenIds.current = null;

        const tokens = audienceTokensFor(user.id, user.role);
        const unsubscribe = subscribeToNotifications(
            tokens,
            (items) => {
                setLoading(false);

                const first = seenIds.current === null;
                const previouslySeen = seenIds.current ?? new Set<string>();
                const nextSeen = new Set(items.map((n) => n.id));

                if (!first) {
                    const p = prefsRef.current;
                    const arrivals = items.filter(
                        (n) =>
                            !previouslySeen.has(n.id) &&
                            isUnread(n, user.id) &&
                            p.types[n.type] !== false
                    );

                    if (arrivals.length) {
                        // One chime for a burst, pitched to the most serious item.
                        const loudest = arrivals.reduce((worst, n) =>
                            SEVERITY_RANK[n.severity] > SEVERITY_RANK[worst.severity] ? n : worst
                        );

                        if (p.soundEnabled) {
                            playNotificationSound(loudest.severity, { volume: p.volume });
                            setAudioReady(isAudioUnlocked());
                        }
                        if (p.desktopEnabled) showDesktopNotification(arrivals);
                    }
                }

                seenIds.current = nextSeen;
                setRaw(items);
            },
            (message) => {
                setLoading(false);
                setError(message);
            }
        );

        return unsubscribe;
    }, [user]);

    /**
     * Overdue invoices are a standing condition, not an event, so they have
     * to be looked for. Swept once per signed-in admin session, a moment
     * after load so it never competes with the first paint. The sweep is
     * idempotent, so several admins signing in raise one notification each
     * invoice, not one per person.
     */
    const sweptFor = useRef<string | null>(null);
    useEffect(() => {
        if (!user || user.role !== "admin") return;
        if (sweptFor.current === user.id) return;
        sweptFor.current = user.id;

        const timer = setTimeout(() => {
            void sweepOverdueInvoices().catch(() => {
                /* best-effort: a failed sweep must not disturb the session */
            });
        }, 4000);
        return () => clearTimeout(timer);
    }, [user]);

    // ── Audio unlock state, so the UI can explain the silence ──────────
    useEffect(() => {
        if (audioReady) return;
        const onGesture = () => {
            void unlockAudio().then((ok) => ok && setAudioReady(true));
        };
        window.addEventListener("pointerdown", onGesture, { passive: true });
        window.addEventListener("keydown", onGesture, { passive: true });
        return () => {
            window.removeEventListener("pointerdown", onGesture);
            window.removeEventListener("keydown", onGesture);
        };
    }, [audioReady]);

    const notifications = useMemo(
        () => raw.filter((n) => prefs.types[n.type] !== false),
        [raw, prefs.types]
    );

    const unreadCount = useMemo(
        () => (user ? countUnread(notifications, user.id) : 0),
        [notifications, user]
    );

    // ── Unread count in the tab title ──────────────────────────────────
    useEffect(() => {
        const base = document.title.replace(/^\(\d+\)\s*/, "");
        document.title = unreadCount > 0 ? `(${unreadCount}) ${base}` : base;
        return () => {
            document.title = document.title.replace(/^\(\d+\)\s*/, "");
        };
    }, [unreadCount]);

    const markRead = useCallback(
        async (id: string) => {
            if (!user) return;
            // Update locally first so the badge responds immediately; the
            // snapshot will confirm it a moment later.
            setRaw((list) =>
                list.map((n) => (n.id === id ? { ...n, readBy: [...(n.readBy || []), user.id] } : n))
            );
            try {
                await markNotificationRead(id, user.id);
            } catch {
                /* the snapshot remains the source of truth */
            }
        },
        [user]
    );

    const markEverythingRead = useCallback(async () => {
        if (!user) return;
        try {
            await markAllRead(notifications, user.id);
        } catch (e) {
            setError((e as Error)?.message || "Could not mark everything read.");
        }
    }, [notifications, user]);

    const remove = useCallback(async (id: string) => {
        setRaw((list) => list.filter((n) => n.id !== id));
        try {
            await deleteNotification(id);
        } catch (e) {
            setError((e as Error)?.message || "Could not remove that notification.");
        }
    }, []);

    const previewSound = useCallback(
        (severity: NotificationSeverity) => {
            const played = playNotificationSound(severity, { volume: prefs.volume, force: true });
            setAudioReady(isAudioUnlocked());
            return played;
        },
        [prefs.volume]
    );

    const requestDesktopPermission = useCallback(async () => {
        if (typeof Notification === "undefined") return false;
        if (Notification.permission === "granted") return true;
        try {
            const result = await Notification.requestPermission();
            return result === "granted";
        } catch {
            return false;
        }
    }, []);

    const value: NotificationContextValue = {
        notifications,
        unreadCount,
        loading,
        error,
        audioReady,
        prefs,
        updatePrefs: update,
        setTypeEnabled: setType,
        resetPrefs: reset,
        markRead,
        markEverythingRead,
        remove,
        previewSound,
        requestDesktopPermission,
    };

    return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

/**
 * Raises an OS-level notification. Only meaningful when the tab is in the
 * background — in the foreground the in-app panel and chime already say it.
 */
function showDesktopNotification(arrivals: AppNotification[]): void {
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    if (!document.hidden) return;

    try {
        if (arrivals.length === 1) {
            const n = arrivals[0];
            new Notification(n.title, { body: n.body, tag: n.id, icon: "/logo.jpeg" });
        } else {
            const worst = arrivals.reduce((w, n) =>
                SEVERITY_RANK[n.severity] > SEVERITY_RANK[w.severity] ? n : w
            );
            new Notification(`${arrivals.length} new notifications`, {
                body: `${typeMeta(worst.type).label} and ${arrivals.length - 1} more`,
                tag: "skandha-batch",
                icon: "/logo.jpeg",
            });
        }
    } catch {
        /* some browsers throw when constructing without a service worker */
    }
}

export function useNotifications(): NotificationContextValue {
    const ctx = useContext(NotificationContext);
    if (!ctx) throw new Error("useNotifications must be used inside a NotificationProvider");
    return ctx;
}
