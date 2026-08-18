import { useState, useEffect } from "react";
import {
    collection,
    query,
    orderBy,
    where,
    onSnapshot,
    doc,
    getDoc,
    runTransaction
} from "firebase/firestore";
import { db } from "../config/firebase";

export interface Order {
    id: string;
    hospitalId: string;
    hospitalName: string;
    employeeId: string;
    employeeName: string;
    month: string;
    amount: number;
    subtotal: number;
    totalTax: number;
    totalCost: number;
    totalRevenue: number;
    totalProfit: number;
    isLocked: boolean;
    date: string;
    createdAt: string;
}

export function useOrders(employeeId?: string) {
    const [orders, setOrders] = useState<Order[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let q;
        if (employeeId) {
            q = query(
                collection(db, "orders"),
                where("employeeId", "==", employeeId),
                orderBy("createdAt", "desc")
            );
        } else {
            q = query(collection(db, "orders"), orderBy("createdAt", "desc"));
        }

        const unsubscribe = onSnapshot(q, (snap) => {
            setOrders(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Order)));
            setLoading(false);
        });
        return () => unsubscribe();
    }, [employeeId]);

    return { orders, loading };
}

export async function createOrder(
    hospitalId: string,
    hospitalName: string,
    employeeId: string,
    employeeName: string,
    lines: { productId: string; productName: string; costPrice: number; sellingPrice: number; quantity: number; gstRate: number }[]
) {
    const now = new Date();
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const date = now.toISOString().split("T")[0];
    const timestampStr = now.toISOString();

    let totalRevenue = 0; // Grand total (inclusive of GST)
    let subtotal = 0;
    let totalTax = 0;

    const invoiceItems: any[] = [];

    lines.forEach(l => {
        const lineTotal = l.sellingPrice * l.quantity; // We assume sellingPrice is inclusive of GST for the UI
        const lineBaseValue = lineTotal / (1 + (l.gstRate / 100)); // Remove GST to get base value
        const lineTax = lineTotal - lineBaseValue;

        totalRevenue += lineTotal;
        subtotal += lineBaseValue;
        totalTax += lineTax;

        invoiceItems.push({
            name: l.productName,
            qty: l.quantity,
            sellingPriceSnapshot: l.sellingPrice,
            lineRevenue: Math.round(lineTotal),
            lineBaseValue: Math.round(lineBaseValue),
            lineTax: Math.round(lineTax),
            gstRateSnapshot: l.gstRate
        });
    });

    const totalCost = lines.reduce((s, l) => s + l.costPrice * l.quantity, 0);
    const totalProfit = subtotal - totalCost;

    totalRevenue = Math.round(totalRevenue);
    subtotal = Math.round(subtotal);
    totalTax = Math.round(totalTax);
    
    // We will do a transaction to atomcially update hospital + monthly report and create the order + invoice
    return await runTransaction(db, async (transaction) => {
        // --- 1. PRE-FETCH ALL DOCUMENTS ---
        const hospitalRef = doc(db, "hospitals", hospitalId);
        const hospitalSnap = await transaction.get(hospitalRef);

        const reportId = `${employeeId}_${month}`;
        const reportRef = doc(db, "monthlyReports", reportId);
        const reportSnap = await transaction.get(reportRef);

        let payroll: any = { baseSalary: 0, incentivePercentage: 10 };
        if (!reportSnap.exists()) {
            const payrollRef = doc(db, "employeePayroll", employeeId);
            const payrollSnap = await transaction.get(payrollRef);
            if (payrollSnap.exists()) {
                payroll = payrollSnap.data();
            }
        }

        // Fetch products to verify and deduct stock
        const productRefs = lines.map(l => doc(db, "products", l.productId));
        const productSnaps = await Promise.all(productRefs.map(ref => transaction.get(ref)));

        // Verify stock
        productSnaps.forEach((snap, idx) => {
            if (!snap.exists()) {
                throw new Error(`Product ${lines[idx].productName} not found.`);
            }
            const p = snap.data();
            if (p.stock < lines[idx].quantity) {
                throw new Error(`Insufficient stock for ${lines[idx].productName}. Available: ${p.stock}`);
            }
        });

        // --- 2. WRITES ---
        // 2a. Create the Order
        const orderRef = doc(collection(db, "orders"));
        transaction.set(orderRef, {
            hospitalId,
            hospitalName,
            employeeId,
            employeeName,
            month,
            amount: totalRevenue,
            totalRevenue: totalRevenue,
            subtotal: subtotal,
            totalTax: totalTax,
            totalCost,
            totalProfit: Math.round(totalProfit),
            isLocked: false,
            date,
            createdAt: timestampStr,
            updatedAt: timestampStr,
        });

        // 2b. Write order items
        lines.forEach(line => {
            const lineTotal = line.sellingPrice * line.quantity;
            const lineBaseValue = lineTotal / (1 + (line.gstRate / 100));

            const orderItemRef = doc(collection(db, "orders", orderRef.id, "orderItems"));
            transaction.set(orderItemRef, {
                productId: line.productId,
                productNameSnapshot: line.productName,
                costPriceSnapshot: line.costPrice,
                sellingPriceSnapshot: line.sellingPrice,
                quantity: line.quantity,
                gstRateSnapshot: line.gstRate,
                lineRevenue: Math.round(lineTotal),
                lineBaseValue: Math.round(lineBaseValue),
                lineTax: Math.round(lineTotal - lineBaseValue),
                lineCost: line.costPrice * line.quantity,
                lineProfit: Math.round(lineBaseValue - (line.costPrice * line.quantity)),
            });
        });

        // 2c. Update Hospital
        if (hospitalSnap.exists()) {
            const h = hospitalSnap.data();
            transaction.update(hospitalRef, {
                lifetimeRevenue: (h.lifetimeRevenue || 0) + totalRevenue,
                lifetimeProfit: (h.lifetimeProfit || 0) + Math.round(totalProfit),
                lifetimeTotalOrders: (h.lifetimeTotalOrders || 0) + 1,
                totalOrders: (h.totalOrders || 0) + 1,
                lastOrderDate: date,
                outstandingAmount: (h.outstandingAmount || 0) + totalRevenue
            });
        }

        // 2d. Update/Create Monthly Report
        if (reportSnap.exists()) {
            const r = reportSnap.data();
            const newTotalRevenue = (r.totalRevenue || 0) + totalRevenue;
            const newTotalProfit = (r.totalProfit || 0) + Math.round(totalProfit);
            const newTotalOrders = (r.totalOrders || 0) + 1;
            const incentiveEarned = Math.round(newTotalProfit * ((r.incentivePercentageSnapshot || 10) / 100));
            
            transaction.update(reportRef, {
                totalRevenue: newTotalRevenue,
                totalProfit: newTotalProfit,
                totalOrders: newTotalOrders,
                incentiveEarned,
            });
        } else {
            const incPct = payroll.incentivePercentage || 10;
            const incentiveEarned = Math.round(Math.round(totalProfit) * (incPct / 100));
            transaction.set(reportRef, {
                employeeId,
                month,
                totalOrders: 1,
                totalRevenue: totalRevenue,
                totalProfit: Math.round(totalProfit),
                incentiveEarned: incentiveEarned,
                baseSalarySnapshot: payroll.baseSalary || 0,
                incentivePercentageSnapshot: incPct,
                salaryAmount: payroll.baseSalary || 0,
                salaryCredited: false,
                incentivePaid: false,
                creditedAt: null,
                incentivePaidAt: null,
                adjustments: [],
                netAdjustment: 0,
                isLocked: false,
            });
        }

        // 2e. Create Invoice
        const invoiceRef = doc(collection(db, "invoices"));
        const dueDate = new Date(Date.now() + 15 * 86400000).toISOString().split("T")[0];

        transaction.set(invoiceRef, {
            orderId: orderRef.id,
            hospitalId: hospitalId,
            employeeId: employeeId,
            employeeName: employeeName,
            status: "Unpaid",
            invoiceSnapshot: {
                hospitalName: hospitalName,
                hospitalContact: "",
                hospitalPhone: "",
                hospitalAddress: "",
                employeeName: employeeName,
                items: invoiceItems,
                subtotal: subtotal,
                taxAmount: totalTax,
                grandTotal: totalRevenue,
            },
            invoiceDate: date,
            dueDate,
            publicShareToken: Math.random().toString(36).substring(2, 18),
            pdfUrl: null,
            createdAt: timestampStr,
            paidAt: null,
            amountPaid: 0,
            paymentHistory: [],
        });

        // 2f. Deduct Stock
        productSnaps.forEach((snap, idx) => {
            const currentStock = snap.data().stock;
            transaction.update(productRefs[idx], {
                stock: currentStock - lines[idx].quantity,
                updatedAt: timestampStr,
            });
        });

        return orderRef.id;
    });
}
