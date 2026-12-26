/**
 * Financial-year-scoped voucher numbering.
 *
 * Tally voucher numbers look like SMD/746/26-27 — a prefix, a serial that
 * restarts each financial year, and the FY label. Invoices previously
 * printed their raw Firestore document id, which is not a legal invoice
 * number under GST rules and cannot be quoted on a ledger statement.
 *
 * Serials live in counters/{series}_{fy} and are allocated inside the same
 * Firestore transaction that creates the voucher, so two users billing at
 * the same moment can never be handed the same number.
 */
import { doc, type Transaction, type DocumentSnapshot } from "firebase/firestore";
import { db } from "../config/firebase";
import { financialYearOf } from "../utils/financialYear";

export type VoucherSeries = "sale" | "receipt" | "creditNote";

export const SERIES_LABEL: Record<VoucherSeries, string> = {
    sale: "GST - Sale",
    receipt: "Receipt",
    creditNote: "Credit Note",
};

function counterId(series: VoucherSeries, fy: string): string {
    return `${series}_${fy}`;
}

export function counterRef(series: VoucherSeries, fy: string) {
    return doc(db, "counters", counterId(series, fy));
}

/**
 * Reads the counter for a series+FY. Firestore transactions require every
 * read to happen before the first write, so callers fetch the snapshot in
 * their read phase and hand it to allocateVoucherNumber() later.
 */
export async function readCounter(
    tx: Transaction,
    series: VoucherSeries,
    dateStr: string
): Promise<{ snap: DocumentSnapshot; fy: string }> {
    const fy = financialYearOf(dateStr);
    const snap = await tx.get(counterRef(series, fy));
    return { snap, fy };
}

export interface AllocatedVoucher {
    /** Serial within the financial year, starting at 1. */
    serial: number;
    /** Formatted number as printed: "SKI/746/26-27", or "746" for receipts. */
    number: string;
    fy: string;
}

/**
 * Consumes the next serial and writes the incremented counter.
 * Must be called in the write phase of the same transaction as `readCounter`.
 *
 * @param formatted  false => bare serial ("148"), matching how Tally prints
 *                   receipt voucher numbers. true => prefixed full number.
 */
export function allocateVoucherNumber(
    tx: Transaction,
    series: VoucherSeries,
    read: { snap: DocumentSnapshot; fy: string },
    prefix: string,
    formatted = true
): AllocatedVoucher {
    const current = read.snap.exists() ? (read.snap.data()?.lastSerial as number) || 0 : 0;
    const serial = current + 1;

    const payload = { series, financialYear: read.fy, lastSerial: serial, updatedAt: new Date().toISOString() };
    if (read.snap.exists()) {
        tx.update(counterRef(series, read.fy), payload);
    } else {
        tx.set(counterRef(series, read.fy), payload);
    }

    return {
        serial,
        fy: read.fy,
        number: formatted ? `${prefix}/${serial}/${read.fy}` : String(serial),
    };
}

/**
 * A stable display number for vouchers created before the series existed.
 * Derived from the document id so it never changes between renders, and
 * marked LEG- so it is obvious in an audit that it was not issued by the
 * counter.
 */
export function legacyVoucherNumber(docId: string, dateStr: string, prefix: string): string {
    const tail = (docId || "").slice(-5).toUpperCase();
    return `${prefix}/LEG-${tail}/${financialYearOf(dateStr)}`;
}
