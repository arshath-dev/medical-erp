import { useState, useEffect, useCallback } from "react";
import {
    collection,
    query,
    orderBy,
    getDocs,
    doc,
    runTransaction,
} from "firebase/firestore";
import { db } from "../config/firebase";
import type { Invoice } from "./useInvoices";

export interface TallyTransaction {
    id: string;
    date: string;
    particulars: string;
    vchType: string;
    vchNo: string;
    debit: number;
    credit: number;
    invoiceId: string;
    hospitalId: string;
    orderId: string;
    createdAt: string;
    createdBy: string;
    createdByName: string;
}

export interface TallyTransactionInput {
    date: string;
    particulars: string;
    vchType: string;
    vchNo: string;
    debit: number;
    credit: number;
}

export function useTallyTransactions() {
    const [transactions, setTransactions] = useState<TallyTransaction[]>([]);
    const [loading, setLoading] = useState(true);

    const refetch = useCallback(async () => {
        const q = query(collection(db, "tallyTransactions"), orderBy("date", "desc"));
        const snap = await getDocs(q);
        setTransactions(snap.docs.map((d) => ({ id: d.id, ...d.data() } as TallyTransaction)));
    }, []);

    useEffect(() => {
        setLoading(true);
        refetch().finally(() => setLoading(false));
    }, [refetch]);

    return { transactions, loading, refetch };
}

/**
 * Marks an invoice as Paid and records the user-entered accounting fields as a
 * Tally ledger transaction — atomically, so a double-click (or two admins
 * clicking at once) can never create two transactions or double-count revenue.
 */
export async function recordInvoicePayment(
    invoice: Invoice,
    fields: TallyTransactionInput,
    userId: string,
    userName: string
) {
    const now = new Date().toISOString();
    const grandTotal = invoice.invoiceSnapshot.grandTotal;

    const tallyRef = doc(collection(db, "tallyTransactions"));

    await runTransaction(db, async (tx) => {
        // All reads before any writes.
        const invRef = doc(db, "invoices", invoice.id);
        const invSnap = await tx.get(invRef);
        if (!invSnap.exists()) throw new Error("Invoice not found");

        const invData = invSnap.data() as Invoice;
        if (invData.status === "Paid") {
            throw new Error("Invoice is already marked Paid.");
        }

        const hospitalRef = doc(db, "hospitals", invoice.hospitalId);
        const hospitalSnap = await tx.get(hospitalRef);

        // Writes
        tx.update(invRef, {
            status: "Paid",
            amountPaid: grandTotal,
            paidAt: now,
            paymentHistory: [
                ...(invData.paymentHistory || []),
                { date: fields.date, amount: grandTotal, method: fields.vchType, note: fields.particulars },
            ],
            tallyTransactionId: tallyRef.id,
        });

        tx.set(tallyRef, {
            date: fields.date,
            particulars: fields.particulars,
            vchType: fields.vchType,
            vchNo: fields.vchNo,
            debit: fields.debit || 0,
            credit: fields.credit || 0,
            invoiceId: invoice.id,
            hospitalId: invoice.hospitalId,
            orderId: invoice.orderId,
            createdAt: now,
            createdBy: userId,
            createdByName: userName,
        });

        if (hospitalSnap.exists()) {
            const h = hospitalSnap.data();
            tx.update(hospitalRef, {
                outstandingAmount: Math.max(0, (h.outstandingAmount || 0) - grandTotal),
            });
        }
    });
}
