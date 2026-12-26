/**
 * Notification domain model — pure, with no Firestore, React or DOM imports.
 *
 * A notification records something that *happened* (an order was billed, a
 * receipt came in) or a condition that has *become true* (an invoice went
 * overdue, a product ran low). Both are stored the same way; the difference
 * is only in how they are raised, and that lives in the service layer.
 */

export type NotificationType =
    | "order.created"
    | "order.cancelled"
    | "payment.received"
    | "payment.partial"
    | "invoice.overdue"
    | "stock.low"
    | "stock.out"
    | "user.registered"
    | "hospital.added"
    | "system";

export type NotificationSeverity = "info" | "success" | "warning" | "critical";

/** Audience tokens. A notification's `audience` is one of these or a user id. */
export const AUDIENCE_ADMINS = "admins";
export const AUDIENCE_EVERYONE = "everyone";

export interface AppNotification {
    id: string;
    type: NotificationType;
    severity: NotificationSeverity;
    title: string;
    body: string;
    /** "admins", "everyone", or a specific user id. */
    audience: string;
    /** User ids that have read it. Shared notifications are read per person. */
    readBy: string[];
    /** In-app route this notification is about, e.g. "/invoices". */
    link?: string;
    /** Who caused it, when that was a person. */
    actorId?: string;
    actorName?: string;
    /** ISO timestamp. Sorted on, so always set. */
    createdAt: string;
}

export interface NotificationTypeMeta {
    label: string;
    /** Shown in Settings so the choice is meaningful. */
    description: string;
    severity: NotificationSeverity;
    /** lucide-react icon name; resolved by the UI, keeping this file pure. */
    icon: string;
    /** Whether this type is delivered unless the user turns it off. */
    defaultEnabled: boolean;
    /** Only admins can meaningfully act on some of these. */
    adminOnly: boolean;
}

export const NOTIFICATION_TYPES: Record<NotificationType, NotificationTypeMeta> = {
    "order.created": {
        label: "New order billed",
        description: "An employee raised an order and its invoice.",
        severity: "info",
        icon: "ShoppingCart",
        defaultEnabled: true,
        adminOnly: true,
    },
    "order.cancelled": {
        label: "Order cancelled",
        description: "An order and its invoice were cancelled and reversed.",
        severity: "warning",
        icon: "Ban",
        defaultEnabled: true,
        adminOnly: true,
    },
    "payment.received": {
        label: "Payment settled",
        description: "An invoice was paid in full.",
        severity: "success",
        icon: "CheckCircle2",
        defaultEnabled: true,
        adminOnly: false,
    },
    "payment.partial": {
        label: "Part payment received",
        description: "A receipt came in but the invoice is still open.",
        severity: "info",
        icon: "Receipt",
        defaultEnabled: true,
        adminOnly: false,
    },
    "invoice.overdue": {
        label: "Invoice overdue",
        description: "An invoice passed its due date without being settled.",
        severity: "critical",
        icon: "AlertTriangle",
        defaultEnabled: true,
        adminOnly: true,
    },
    "stock.low": {
        label: "Stock running low",
        description: "A product fell to or below the reorder level.",
        severity: "warning",
        icon: "PackageMinus",
        defaultEnabled: true,
        adminOnly: true,
    },
    "stock.out": {
        label: "Out of stock",
        description: "A product reached zero and can no longer be billed.",
        severity: "critical",
        icon: "PackageX",
        defaultEnabled: true,
        adminOnly: true,
    },
    "user.registered": {
        label: "New account created",
        description: "Somebody registered, or an employee account was added.",
        severity: "warning",
        icon: "UserPlus",
        defaultEnabled: true,
        adminOnly: true,
    },
    "hospital.added": {
        label: "Hospital added",
        description: "A new hospital was added to the directory.",
        severity: "info",
        icon: "Building2",
        defaultEnabled: false,
        adminOnly: true,
    },
    system: {
        label: "System messages",
        description: "Maintenance results and other announcements.",
        severity: "info",
        icon: "Info",
        defaultEnabled: true,
        adminOnly: false,
    },
};

export const ALL_NOTIFICATION_TYPES = Object.keys(NOTIFICATION_TYPES) as NotificationType[];

/** Stock at or below this is reported as low. Zero is reported as out. */
export const LOW_STOCK_THRESHOLD = 10;

export function typeMeta(type: NotificationType): NotificationTypeMeta {
    // Tolerate a type written by a newer version of the app.
    return NOTIFICATION_TYPES[type] || NOTIFICATION_TYPES.system;
}

export function isUnread(n: AppNotification, userId: string): boolean {
    return !(n.readBy || []).includes(userId);
}

export function countUnread(list: AppNotification[], userId: string): number {
    return list.reduce((sum, n) => sum + (isUnread(n, userId) ? 1 : 0), 0);
}

/**
 * The audience tokens a given user should receive. Used as a Firestore
 * `in` filter, which caps at 30 values — three is comfortably inside it.
 */
export function audienceTokensFor(userId: string, role: string): string[] {
    const tokens = [AUDIENCE_EVERYONE, userId];
    if (role === "admin") tokens.push(AUDIENCE_ADMINS);
    return tokens;
}

/** "just now" / "5m ago" / "3h ago" / "2d ago" / "14 Jun" */
export function relativeTime(iso: string, now: number = Date.now()): string {
    const then = Date.parse(iso);
    if (!Number.isFinite(then)) return "";

    const seconds = Math.floor((now - then) / 1000);
    if (seconds < 45) return "just now";
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    if (seconds < 7 * 86400) return `${Math.floor(seconds / 86400)}d ago`;

    const d = new Date(then);
    const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/**
 * Groups notifications under date headings for the panel.
 * Returns entries in the order given — the caller sorts.
 */
export function groupByDay(
    list: AppNotification[],
    now: Date = new Date()
): { label: string; items: AppNotification[] }[] {
    const todayKey = now.toISOString().substring(0, 10);
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const yesterdayKey = [
        yesterday.getFullYear(),
        String(yesterday.getMonth() + 1).padStart(2, "0"),
        String(yesterday.getDate()).padStart(2, "0"),
    ].join("-");

    const groups: { label: string; items: AppNotification[] }[] = [];
    const index = new Map<string, number>();

    list.forEach((n) => {
        const key = (n.createdAt || "").substring(0, 10);
        const label = key === todayKey ? "Today" : key === yesterdayKey ? "Yesterday" : relativeTime(n.createdAt);
        let at = index.get(label);
        if (at === undefined) {
            at = groups.length;
            index.set(label, at);
            groups.push({ label, items: [] });
        }
        groups[at].items.push(n);
    });

    return groups;
}
