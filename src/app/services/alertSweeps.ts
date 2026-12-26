/**
 * Detection of standing conditions.
 *
 * Most notifications describe an event, raised at the moment it happens. An
 * overdue invoice is different: nothing *occurs* on the due date, the fact
 * simply becomes true and stays true. So it has to be looked for.
 *
 * The sweep runs once per session for admins. Every notification it raises
 * carries a dedupeKey derived from the invoice id, so the same overdue
 * invoice produces one notification no matter how many times the app is
 * opened or how many admins are signed in.
 */
import {
    collection,
    getDocs,
    limit,
    orderBy,
    query,
    where,
    writeBatch,
    doc,
} from "firebase/firestore";
import { db } from "../config/firebase";
import { emitMany, type EmitInput } from "./notifications";
import { AUDIENCE_ADMINS } from "../domain/notification";
import type { Invoice } from "../hooks/useInvoices";

/** Guards against a pathological first run on a long-neglected database. */
const MAX_PER_SWEEP = 100;

export interface OverdueSweepResult {
    found: number;
    notified: number;
    statusUpdated: number;
}

function daysBetween(fromISO: string, toISO: string): number {
    const a = Date.parse(`${fromISO}T00:00:00`);
    const b = Date.parse(`${toISO}T00:00:00`);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
    return Math.max(0, Math.round((b - a) / 86400000));
}

/**
 * Finds invoices past their due date that are still open, raises one
 * notification each, and moves them to the "Overdue" status.
 *
 * That status existed in the data model but nothing ever set it, so the
 * Overdue filter on the Invoices page could never match anything.
 */
export async function sweepOverdueInvoices(): Promise<OverdueSweepResult> {
    const today = new Date().toISOString().split("T")[0];

    // Range filter and ordering on the same field, so the automatic
    // single-field index covers this with no composite index needed.
    const snap = await getDocs(
        query(
            collection(db, "invoices"),
            where("dueDate", "<", today),
            orderBy("dueDate", "asc"),
            limit(MAX_PER_SWEEP)
        )
    );

    const open = snap.docs
        .map((d) => ({ id: d.id, ...d.data() } as Invoice))
        .filter((inv) => inv.status === "Unpaid" || inv.status === "Partially Paid" || inv.status === "Overdue")
        .filter((inv) => (inv.invoiceSnapshot?.grandTotal || 0) - (inv.amountPaid || 0) > 0);

    if (!open.length) return { found: 0, notified: 0, statusUpdated: 0 };

    const messages: EmitInput[] = open.map((inv) => {
        const outstanding = (inv.invoiceSnapshot?.grandTotal || 0) - (inv.amountPaid || 0);
        const late = daysBetween(inv.dueDate, today);
        return {
            type: "invoice.overdue" as const,
            title: `Overdue · ${inv.invoiceSnapshot?.hospitalName || "Hospital"}`,
            body: `${inv.invoiceNumber || "Invoice"} — Rs. ${Math.round(outstanding).toLocaleString("en-IN")} unpaid, ${late} day${late === 1 ? "" : "s"} past due.`,
            audience: AUDIENCE_ADMINS,
            link: "/invoices",
            // One per invoice, ever — re-running the sweep rewrites the same
            // document rather than stacking up duplicates.
            dedupeKey: `overdue_${inv.id}`,
        };
    });

    const notified = await emitMany(messages);

    // Promote the status so the Invoices page's Overdue filter works.
    const toPromote = open.filter((inv) => inv.status !== "Overdue");
    if (toPromote.length) {
        const batch = writeBatch(db);
        toPromote.forEach((inv) => batch.update(doc(db, "invoices", inv.id), { status: "Overdue" }));
        try {
            await batch.commit();
        } catch {
            // A read-only user; the notifications still went out.
            return { found: open.length, notified, statusUpdated: 0 };
        }
    }

    return { found: open.length, notified, statusUpdated: toPromote.length };
}
