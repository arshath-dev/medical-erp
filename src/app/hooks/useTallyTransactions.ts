import { useState, useEffect, useCallback } from "react";
import {
    collection,
    query,
    orderBy,
    where,
    getDocs,
    doc,
    runTransaction,
    type Transaction,
} from "firebase/firestore";
import { db } from "../config/firebase";
import type { Invoice } from "./useInvoices";
import { financialYearOf } from "../utils/financialYear";
import { normalizeTransaction, salesLedgerName, type TallyTransaction, type LedgerEntryType } from "../domain/ledgerEntry";
import { getCachedCompanyProfile, fetchCompanyProfile } from "./useCompanyProfile";
import { readCounter, allocateVoucherNumber, SERIES_LABEL } from "../services/voucherSeries";
import { notify } from "../services/notifications";
import { AUDIENCE_ADMINS } from "../domain/notification";

// The accounting rules themselves live in ../domain/ledgerEntry (pure, no IO).
// Re-exported here so existing imports from this module keep working.
export {
    normalizeTransaction,
    entryDelta,
    salesLedgerName,
} from "../domain/ledgerEntry";
export type { LedgerEntryType, TallyTransaction, NormalizedTransaction } from "../domain/ledgerEntry";

export interface TallyTransactionInput {
    date: string;
    particulars: string;
    vchType: string;
    vchNo: string;
    debit: number;
    credit: number;
}

// ── READS ────────────────────────────────────────────────────────────────

/**
 * @param hospitalId  when given, fetches only that party's ledger — far
 *                    cheaper than pulling the whole book to filter in the
 *                    browser, which is what the first version did.
 */
export function useTallyTransactions(hospitalId?: string) {
    const [transactions, setTransactions] = useState<TallyTransaction[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const refetch = useCallback(async () => {
        const q = hospitalId
            ? query(collection(db, "tallyTransactions"), where("hospitalId", "==", hospitalId), orderBy("date", "asc"))
            : query(collection(db, "tallyTransactions"), orderBy("date", "desc"));
        const snap = await getDocs(q);
        setTransactions(snap.docs.map((d) => normalizeTransaction({ id: d.id, ...d.data() } as TallyTransaction)));
    }, [hospitalId]);

    useEffect(() => {
        setLoading(true);
        setError(null);
        refetch()
            .catch((e) => setError(e?.message || "Failed to load ledger."))
            .finally(() => setLoading(false));
    }, [refetch]);

    return { transactions, loading, error, refetch };
}

/** One-shot fetch of a single party's ledger, oldest first. */
export async function fetchHospitalLedger(hospitalId: string): Promise<TallyTransaction[]> {
    const snap = await getDocs(
        query(collection(db, "tallyTransactions"), where("hospitalId", "==", hospitalId), orderBy("date", "asc"))
    );
    return snap.docs.map((d) => normalizeTransaction({ id: d.id, ...d.data() } as TallyTransaction));
}

// ── WRITES ───────────────────────────────────────────────────────────────

export interface SaleEntryParams {
    date: string;
    hospitalId: string;
    hospitalName: string;
    orderId: string;
    invoiceId: string;
    invoiceNumber: string;
    /** Invoice grand total including GST — what the hospital now owes. */
    amount: number;
    gstRates: number[];
    userId: string;
    userName: string;
}

/**
 * Queues the sale side of a billing into the caller's transaction.
 * Call only in the write phase. Returns the ledger doc id so the invoice can
 * point back at it.
 */
export function queueSaleEntry(tx: Transaction, params: SaleEntryParams): string {
    const ref = doc(collection(db, "tallyTransactions"));
    tx.set(ref, {
        date: params.date,
        particulars: salesLedgerName(params.gstRates),
        vchType: SERIES_LABEL.sale,
        vchNo: params.invoiceNumber,
        debit: Math.round(params.amount),
        credit: 0,
        entryType: "sale" as LedgerEntryType,
        contraSide: "Cr",
        invoiceId: params.invoiceId,
        hospitalId: params.hospitalId,
        hospitalName: params.hospitalName,
        orderId: params.orderId,
        financialYear: financialYearOf(params.date),
        narration: "",
        createdAt: new Date().toISOString(),
        createdBy: params.userId,
        createdByName: params.userName,
    });
    return ref.id;
}

export interface ReceiptInput {
    date: string;
    /** Bank/cash ledger the money landed in, e.g. "IDBI 1619102000005623". */
    particulars: string;
    vchType: string;
    /** Blank => the next receipt serial for the financial year is allocated. */
    vchNo: string;
    amount: number;
    narration?: string;
}

/**
 * Records money received against an invoice: credits the party ledger and
 * advances the invoice towards settlement.
 *
 * Partial payments are supported — the invoice becomes "Partially Paid" and
 * stays open until the cumulative amount reaches the grand total. (The old
 * implementation always wrote the full total and jumped straight to "Paid",
 * which made the "Partially Paid" status unreachable and overstated
 * collections whenever a hospital paid in instalments.)
 *
 * Everything happens in one Firestore transaction, so a double-click or two
 * admins acting at once cannot double-count a receipt.
 */
export async function recordReceipt(
    invoice: Invoice,
    input: ReceiptInput,
    userId: string,
    userName: string
): Promise<{ ledgerId: string; vchNo: string; fullySettled: boolean }> {
    const amount = Math.round(input.amount);
    if (!(amount > 0)) throw new Error("Enter a receipt amount greater than zero.");

    const profile = await fetchCompanyProfile().catch(() => getCachedCompanyProfile());
    const now = new Date().toISOString();
    const ledgerRef = doc(collection(db, "tallyTransactions"));

    const result = await runTransaction(db, async (tx) => {
        // ── READS (all of them, before any write) ──
        const invRef = doc(db, "invoices", invoice.id);
        const invSnap = await tx.get(invRef);
        if (!invSnap.exists()) throw new Error("Invoice not found.");

        const invData = invSnap.data() as Invoice;
        if (invData.status === "Cancelled") throw new Error("This invoice has been cancelled.");

        const grandTotal = invData.invoiceSnapshot?.grandTotal ?? invoice.invoiceSnapshot.grandTotal;
        const alreadyPaid = invData.amountPaid || 0;
        const outstanding = grandTotal - alreadyPaid;

        if (outstanding <= 0) throw new Error("This invoice is already fully settled.");
        if (amount > outstanding) {
            throw new Error(
                `Receipt exceeds the outstanding balance of Rs. ${outstanding.toLocaleString("en-IN")}.`
            );
        }

        const hospitalRef = doc(db, "hospitals", invoice.hospitalId);
        const hospitalSnap = await tx.get(hospitalRef);

        const needsNumber = !input.vchNo?.trim();
        const counterRead = needsNumber ? await readCounter(tx, "receipt", input.date) : null;

        // ── WRITES ──
        const vchNo = counterRead
            ? allocateVoucherNumber(tx, "receipt", counterRead, profile.voucherPrefix, false).number
            : input.vchNo.trim();

        const newPaid = alreadyPaid + amount;
        const fullySettled = newPaid >= grandTotal;

        tx.update(invRef, {
            status: fullySettled ? "Paid" : "Partially Paid",
            amountPaid: newPaid,
            paidAt: fullySettled ? now : invData.paidAt || null,
            paymentHistory: [
                ...(invData.paymentHistory || []),
                { date: input.date, amount, method: input.vchType, note: input.particulars },
            ],
            // Keep the original single-id field pointing at the first receipt so
            // nothing that reads it breaks, and collect them all alongside.
            tallyTransactionId: invData.tallyTransactionId || ledgerRef.id,
            receiptLedgerIds: [...((invData as any).receiptLedgerIds || []), ledgerRef.id],
        });

        tx.set(ledgerRef, {
            date: input.date,
            particulars: input.particulars,
            vchType: input.vchType || SERIES_LABEL.receipt,
            vchNo,
            debit: 0,
            credit: amount,
            entryType: "receipt" as LedgerEntryType,
            contraSide: "Dr",
            invoiceId: invoice.id,
            hospitalId: invoice.hospitalId,
            hospitalName: invoice.invoiceSnapshot.hospitalName || "",
            orderId: invoice.orderId,
            financialYear: financialYearOf(input.date),
            narration: input.narration || "",
            createdAt: now,
            createdBy: userId,
            createdByName: userName,
        });

        if (hospitalSnap.exists()) {
            const h = hospitalSnap.data();
            tx.update(hospitalRef, {
                outstandingAmount: Math.max(0, (h.outstandingAmount || 0) - amount),
                lastPaymentDate: input.date,
            });
        }

        return { ledgerId: ledgerRef.id, vchNo, fullySettled, outstandingAfter: grandTotal - newPaid };
    });

    // Announced only after the receipt is committed. notify() never throws,
    // so a notification problem cannot fail a payment that was recorded.
    const party = invoice.invoiceSnapshot.hospitalName || "Hospital";
    const rupees = `Rs. ${amount.toLocaleString("en-IN")}`;
    notify({
        type: result.fullySettled ? "payment.received" : "payment.partial",
        title: result.fullySettled
            ? `Payment settled · ${party}`
            : `Part payment · ${party}`,
        body: result.fullySettled
            ? `${rupees} received against ${invoice.invoiceNumber || "the invoice"}. Nothing outstanding.`
            : `${rupees} received. Rs. ${Math.max(0, result.outstandingAfter).toLocaleString("en-IN")} still outstanding.`,
        audience: AUDIENCE_ADMINS,
        link: "/invoices",
        actorId: userId,
        actorName: userName,
    });

    return result;
}

/**
 * Back-compatible wrapper kept so existing callers keep working.
 * @deprecated Prefer recordReceipt, which supports partial settlement.
 */
export async function recordInvoicePayment(
    invoice: Invoice,
    fields: TallyTransactionInput,
    userId: string,
    userName: string
) {
    const amount = fields.credit || fields.debit || invoice.invoiceSnapshot.grandTotal;
    return recordReceipt(
        invoice,
        {
            date: fields.date,
            particulars: fields.particulars,
            vchType: fields.vchType,
            vchNo: fields.vchNo,
            amount,
        },
        userId,
        userName
    );
}
