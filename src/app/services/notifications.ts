/**
 * Notification delivery.
 *
 * Notifications are written to Firestore and read back over onSnapshot, so
 * an order billed on the counter terminal lights up the manager's screen
 * without a refresh. This is the only live listener in the app; everything
 * else is request/response.
 *
 * Emitting never throws. A notification is a courtesy, and failing to
 * deliver one must never roll back or fail the billing it describes — so
 * every emit swallows its errors and reports success as a boolean.
 */
import {
    addDoc,
    collection,
    doc,
    getDocs,
    limit,
    onSnapshot,
    orderBy,
    query,
    setDoc,
    updateDoc,
    where,
    writeBatch,
    arrayUnion,
    deleteDoc,
} from "firebase/firestore";
import { db } from "../config/firebase";
import {
    AUDIENCE_ADMINS,
    type AppNotification,
    type NotificationSeverity,
    type NotificationType,
    typeMeta,
} from "../domain/notification";

const COLLECTION = "notifications";

/** How many are kept on screen. Older ones stay in Firestore. */
export const NOTIFICATION_PAGE_SIZE = 60;

export interface EmitInput {
    type: NotificationType;
    title: string;
    body: string;
    /** Defaults to "admins". */
    audience?: string;
    /** Defaults to the type's own severity. */
    severity?: NotificationSeverity;
    link?: string;
    actorId?: string;
    actorName?: string;
    /**
     * A stable id makes the write idempotent — used for conditions that are
     * re-detected on every load, such as an invoice being overdue, so the
     * same fact cannot pile up a new notification each time the app opens.
     */
    dedupeKey?: string;
}

function buildPayload(input: EmitInput): Omit<AppNotification, "id"> {
    return {
        type: input.type,
        severity: input.severity || typeMeta(input.type).severity,
        title: input.title,
        body: input.body,
        audience: input.audience || AUDIENCE_ADMINS,
        readBy: [],
        link: input.link || "",
        actorId: input.actorId || "",
        actorName: input.actorName || "",
        createdAt: new Date().toISOString(),
    };
}

/**
 * Raises a notification. Returns false if it could not be written — callers
 * are expected to ignore that rather than surface it.
 */
export async function emitNotification(input: EmitInput): Promise<boolean> {
    try {
        const payload = buildPayload(input);
        if (input.dedupeKey) {
            // createdAt is left alone on re-emit so the notification keeps its
            // original position and does not jump back to the top of the list.
            await setDoc(doc(db, COLLECTION, input.dedupeKey), payload, { merge: false });
        } else {
            await addDoc(collection(db, COLLECTION), payload);
        }
        return true;
    } catch {
        return false;
    }
}

/** Fire-and-forget form, for use inside business operations. */
export function notify(input: EmitInput): void {
    void emitNotification(input);
}

/** Raises several at once, without letting one failure stop the rest. */
export async function emitMany(inputs: EmitInput[]): Promise<number> {
    const results = await Promise.all(inputs.map((i) => emitNotification(i)));
    return results.filter(Boolean).length;
}

/**
 * Live subscription to the notifications a user should see.
 *
 * @param audienceTokens from audienceTokensFor(userId, role)
 * @returns an unsubscribe function
 */
export function subscribeToNotifications(
    audienceTokens: string[],
    onChange: (items: AppNotification[]) => void,
    onError?: (message: string) => void
): () => void {
    if (!audienceTokens.length) return () => {};

    const q = query(
        collection(db, COLLECTION),
        where("audience", "in", audienceTokens),
        orderBy("createdAt", "desc"),
        limit(NOTIFICATION_PAGE_SIZE)
    );

    return onSnapshot(
        q,
        (snap) => {
            onChange(
                snap.docs.map((d) => {
                    const data = d.data() as Omit<AppNotification, "id">;
                    return { ...data, readBy: data.readBy || [], id: d.id };
                })
            );
        },
        (err) => onError?.(err?.message || "Could not listen for notifications.")
    );
}

export async function markNotificationRead(id: string, userId: string): Promise<void> {
    // arrayUnion keeps this safe when two tabs mark the same item at once.
    await updateDoc(doc(db, COLLECTION, id), { readBy: arrayUnion(userId) });
}

export async function markAllRead(items: AppNotification[], userId: string): Promise<void> {
    const unread = items.filter((n) => !(n.readBy || []).includes(userId));
    if (!unread.length) return;

    // Firestore batches cap at 500 writes.
    for (let i = 0; i < unread.length; i += 400) {
        const batch = writeBatch(db);
        unread.slice(i, i + 400).forEach((n) => {
            batch.update(doc(db, COLLECTION, n.id), { readBy: arrayUnion(userId) });
        });
        await batch.commit();
    }
}

/** Removes a notification for everyone. Admin-only under the rules. */
export async function deleteNotification(id: string): Promise<void> {
    await deleteDoc(doc(db, COLLECTION, id));
}

/**
 * Deletes notifications older than `days`. Nothing calls this automatically —
 * it is offered from Settings so housekeeping stays a deliberate act.
 */
export async function purgeNotificationsOlderThan(days: number): Promise<number> {
    const cutoff = new Date(Date.now() - days * 86400000).toISOString();
    const snap = await getDocs(
        query(collection(db, COLLECTION), where("createdAt", "<", cutoff), orderBy("createdAt", "asc"), limit(500))
    );
    if (snap.empty) return 0;

    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    return snap.size;
}
