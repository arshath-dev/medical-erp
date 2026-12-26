import { useCallback, useEffect, useState } from "react";
import {
    ALL_NOTIFICATION_TYPES,
    NOTIFICATION_TYPES,
    type NotificationType,
} from "../domain/notification";

/**
 * Notification preferences.
 *
 * Deliberately per-device rather than per-account: whether a chime should
 * sound, and how loudly, depends on where someone is sitting — a shared
 * billing terminal at the counter and a manager's laptop want different
 * answers from the same login. They are keyed by user id so two people
 * sharing a machine do not overwrite each other.
 */
export interface NotificationPreferences {
    soundEnabled: boolean;
    /** 0-1. */
    volume: number;
    /** Show OS-level notifications when the tab is in the background. */
    desktopEnabled: boolean;
    /** Per-event-type delivery switches. */
    types: Record<NotificationType, boolean>;
}

const STORAGE_PREFIX = "skandha.notifications.v1";

export function defaultPreferences(): NotificationPreferences {
    const types = {} as Record<NotificationType, boolean>;
    ALL_NOTIFICATION_TYPES.forEach((t) => {
        types[t] = NOTIFICATION_TYPES[t].defaultEnabled;
    });
    return { soundEnabled: true, volume: 0.6, desktopEnabled: false, types };
}

function storageKey(userId: string | undefined): string {
    return `${STORAGE_PREFIX}.${userId || "anon"}`;
}

function clamp01(n: unknown, fallback: number): number {
    const v = typeof n === "number" ? n : Number(n);
    if (!Number.isFinite(v)) return fallback;
    return Math.max(0, Math.min(1, v));
}

export function loadPreferences(userId: string | undefined): NotificationPreferences {
    const base = defaultPreferences();
    if (typeof localStorage === "undefined") return base;

    try {
        const raw = localStorage.getItem(storageKey(userId));
        if (!raw) return base;
        const saved = JSON.parse(raw) as Partial<NotificationPreferences>;

        return {
            soundEnabled: typeof saved.soundEnabled === "boolean" ? saved.soundEnabled : base.soundEnabled,
            volume: clamp01(saved.volume, base.volume),
            desktopEnabled: typeof saved.desktopEnabled === "boolean" ? saved.desktopEnabled : base.desktopEnabled,
            // Merge rather than replace, so a type added in a later release
            // arrives at its default instead of being treated as disabled.
            types: { ...base.types, ...(saved.types || {}) },
        };
    } catch {
        // Corrupt or blocked storage — fall back rather than break the app.
        return base;
    }
}

export function savePreferences(userId: string | undefined, prefs: NotificationPreferences): void {
    try {
        localStorage.setItem(storageKey(userId), JSON.stringify(prefs));
    } catch {
        /* storage full or disabled; preferences simply won't persist */
    }
}

export function useNotificationPreferences(userId: string | undefined) {
    const [prefs, setPrefs] = useState<NotificationPreferences>(() => loadPreferences(userId));

    // Re-read when the signed-in user changes.
    useEffect(() => {
        setPrefs(loadPreferences(userId));
    }, [userId]);

    const update = useCallback(
        (patch: Partial<NotificationPreferences>) => {
            setPrefs((current) => {
                const next = { ...current, ...patch, types: { ...current.types, ...(patch.types || {}) } };
                savePreferences(userId, next);
                return next;
            });
        },
        [userId]
    );

    const setType = useCallback(
        (type: NotificationType, enabled: boolean) => {
            setPrefs((current) => {
                const next = { ...current, types: { ...current.types, [type]: enabled } };
                savePreferences(userId, next);
                return next;
            });
        },
        [userId]
    );

    const reset = useCallback(() => {
        const next = defaultPreferences();
        savePreferences(userId, next);
        setPrefs(next);
    }, [userId]);

    return { prefs, update, setType, reset };
}
