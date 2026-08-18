import { useState, useEffect } from "react";
import {
    collection,
    query,
    orderBy,
    where,
    onSnapshot,
    doc,
    updateDoc,
} from "firebase/firestore";
import { db } from "../config/firebase";

export interface InvoiceItem {
    name: string;
    qty: number;
    sellingPriceSnapshot: number;
    lineRevenue: number;
    lineBaseValue?: number;
    lineTax?: number;
    gstRateSnapshot?: number;
}

export interface InvoiceSnapshot {
    hospitalName: string;
    hospitalContact: string;
    hospitalPhone: string;
    hospitalAddress: string;
    employeeName: string;
    items: InvoiceItem[];
    subtotal: number;
    taxRate: number;
    taxAmount: number;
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
    orderId: string;
    hospitalId: string;
    employeeId: string;
    employeeName: string;
    status: "Paid" | "Partially Paid" | "Unpaid" | "Overdue";
    invoiceSnapshot: InvoiceSnapshot;
    invoiceDate: string;
    dueDate: string;
    publicShareToken: string;
    pdfUrl: string | null;
    createdAt: string;
    paidAt: string | null;
    amountPaid?: number;
    paymentHistory?: PaymentRecord[];
}

export function useInvoices(employeeId?: string) {
    const [invoices, setInvoices] = useState<Invoice[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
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

        const unsubscribe = onSnapshot(q, (snap) => {
            setInvoices(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Invoice)));
            setLoading(false);
        });
        return () => unsubscribe();
    }, [employeeId]);

    return { invoices, loading };
}

export async function recordPayment(invoiceId: string, hospitalId: string, amount: number, method: string, note: string) {
    const { runTransaction } = await import("firebase/firestore");
    const now = new Date().toISOString();

    await runTransaction(db, async (tx) => {
        const invRef = doc(db, "invoices", invoiceId);
        const invSnap = await tx.get(invRef);
        if (!invSnap.exists()) throw new Error("Invoice not found");

        const invData = invSnap.data() as Invoice;
        const currentPaid = invData.amountPaid || 0;
        const newPaid = currentPaid + amount;
        const grandTotal = invData.invoiceSnapshot.grandTotal;

        if (newPaid > grandTotal) {
            throw new Error(`Payment exceeds balance. Remaining balance is ${grandTotal - currentPaid}`);
        }

        const newStatus = newPaid >= grandTotal ? "Paid" : "Partially Paid";
        const history = invData.paymentHistory || [];
        
        tx.update(invRef, {
            amountPaid: newPaid,
            status: newStatus,
            paymentHistory: [...history, { date: now, amount, method, note }],
            ...(newStatus === "Paid" ? { paidAt: now } : {})
        });

        // Reduce outstanding on hospital
        const hRef = doc(db, "hospitals", hospitalId);
        const hSnap = await tx.get(hRef);
        if (hSnap.exists()) {
            const h = hSnap.data();
            tx.update(hRef, { outstandingAmount: Math.max(0, (h.outstandingAmount || 0) - amount) });
        }
    });
}
