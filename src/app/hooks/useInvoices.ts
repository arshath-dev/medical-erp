import { useState, useEffect, useCallback } from "react";
import {
    collection,
    query,
    orderBy,
    where,
    getDocs,
} from "firebase/firestore";
import { db } from "../config/firebase";

export interface InvoiceItem {
    name: string;
    qty: number;
    sellingPriceSnapshot: number;
    lineRevenue: number;
    lineBaseValue?: number;
    lineCgst?: number;
    lineSgst?: number;
    lineTax?: number;
    lineCost?: number;
    lineProfit?: number;
    gstRateSnapshot?: number;
    batchNo?: string;
    hsnCode?: string;
    accessionNumber?: string;
}

export interface InvoiceSnapshot {
    hospitalName: string;
    hospitalContact: string;
    hospitalPhone: string;
    hospitalAddress: string;
    hospitalGstNo?: string;
    hospitalState?: string;
    hospitalEmail?: string;
    employeeName: string;
    items: InvoiceItem[];
    subtotal: number;
    taxRate: number;
    taxAmount: number;
    cgstAmount?: number;
    sgstAmount?: number;
    grandTotal: number;
}

export interface PaymentRecord {
    date: string;
    amount: number;
    method: string;
    note: string;
}

export interface Invoice {
    id: string;
    /**
     * Human-readable voucher number, e.g. "SKI/746/26-27" — allocated from a
     * financial-year series at billing time. Older invoices created before
     * the series existed have none until the ledger backfill assigns one;
     * fall back to the document id for display.
     */
    invoiceNumber?: string;
    financialYear?: string;
    /** Ledger row this invoice's sale was posted to. */
    saleLedgerId?: string;
    orderId: string;
    hospitalId: string;
    employeeId: string;
    employeeName: string;
    status: "Paid" | "Partially Paid" | "Unpaid" | "Overdue" | "Cancelled";
    invoiceSnapshot: InvoiceSnapshot;
    invoiceDate: string;
    dueDate: string;
    publicShareToken: string;
    pdfUrl: string | null;
    createdAt: string;
    paidAt: string | null;
    amountPaid?: number;
    paymentHistory?: PaymentRecord[];
    tallyTransactionId?: string;
    /** Every receipt posted against this invoice, in order. */
    receiptLedgerIds?: string[];
    cancelledAt?: string;
}

export function useInvoices(employeeId?: string) {
    const [invoices, setInvoices] = useState<Invoice[]>([]);
    const [loading, setLoading] = useState(true);

    const refetch = useCallback(async () => {
        let q;
        if (employeeId) {
            q = query(
                collection(db, "invoices"),
                where("employeeId", "==", employeeId),
                orderBy("invoiceDate", "desc")
            );
        } else {
            q = query(collection(db, "invoices"), orderBy("invoiceDate", "desc"));
        }
        const snap = await getDocs(q);
        setInvoices(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Invoice)));
    }, [employeeId]);

    useEffect(() => {
        setLoading(true);
        refetch().finally(() => setLoading(false));
    }, [refetch]);

    return { invoices, loading, refetch };
}
