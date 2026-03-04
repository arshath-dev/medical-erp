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

export interface Invoice {
    id: string;
    orderId: string;
    hospitalId: string;
    employeeId: string;
    employeeName: string;
    status: "Paid" | "Unpaid" | "Overdue";
    invoiceSnapshot: InvoiceSnapshot;
    invoiceDate: string;
    dueDate: string;
    publicShareToken: string;
    pdfUrl: string | null;
    createdAt: string;
    paidAt: string | null;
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

export async function markInvoicePaid(invoiceId: string, hospitalId: string) {
    const now = new Date().toISOString();
    await updateDoc(doc(db, "invoices", invoiceId), {
        status: "Paid",
        paidAt: now,
    });
    // Reduce outstanding on hospital
    const { runTransaction } = await import("firebase/firestore");
    await runTransaction(db, async (tx) => {
        const hRef = doc(db, "hospitals", hospitalId);
        const hSnap = await tx.get(hRef);
        if (hSnap.exists()) {
            const h = hSnap.data();
            const invSnap = await tx.get(doc(db, "invoices", invoiceId));
            if (invSnap.exists()) {
                const amount = invSnap.data().invoiceSnapshot?.grandTotal || 0;
                tx.update(hRef, { outstandingAmount: Math.max(0, (h.outstandingAmount || 0) - amount) });
            }
        }
    });
}
