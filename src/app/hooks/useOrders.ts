import { useState, useEffect, useCallback } from "react";
import {
    collection,
    query,
    orderBy,
    where,
    getDocs,
    doc,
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
    amount: number; // Grand total incl. GST (what the hospital owes)
    subtotal: number; // Taxable/selling value excl. GST
    totalTax: number; // CGST + SGST combined
    totalCgst: number;
    totalSgst: number;
    totalCost: number; // Actual cost value (cost price x qty)
    totalRevenue: number; // Selling value excl. GST — the "Revenue" metric (= subtotal)
    totalProfit: number; // totalRevenue - totalCost
    totalQuantity: number;
    isLocked: boolean;
    date: string;
    createdAt: string;
    status?: "Cancelled";
    cancelledAt?: string;
    cancelledBy?: string;
    cancelledByName?: string;
}

export function useOrders(employeeId?: string) {
    const [orders, setOrders] = useState<Order[]>([]);
    const [loading, setLoading] = useState(true);

    const refetch = useCallback(async () => {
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
        const snap = await getDocs(q);
        setOrders(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Order)));
    }, [employeeId]);

    useEffect(() => {
        setLoading(true);
        refetch().finally(() => setLoading(false));
    }, [refetch]);

    return { orders, loading, refetch };
}

export async function createOrder(
    hospitalId: string,
    hospitalName: string,
    employeeId: string,
    employeeName: string,
    lines: { productId: string; productName: string; costPrice: number; sellingPrice: number; quantity: number; gstRate: number; batchCode?: string; hsnCode?: string; accessionNumber?: string }[]
) {
    const now = new Date();
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const date = now.toISOString().split("T")[0];
    const timestampStr = now.toISOString();

    // GST-exclusive model: sellingPrice is the taxable value; CGST/SGST are added on top.
    let subtotal = 0; // Sum of taxable values = Revenue (selling value, excl. GST)
    let totalCgst = 0;
    let totalSgst = 0;

    const invoiceItems: any[] = [];

    lines.forEach(l => {
        const lineTaxableValue = l.sellingPrice * l.quantity;
        const lineCgst = lineTaxableValue * (l.gstRate / 200);
        const lineSgst = lineTaxableValue * (l.gstRate / 200);

        subtotal += lineTaxableValue;
        totalCgst += lineCgst;
        totalSgst += lineSgst;

        const lineCost = l.costPrice * l.quantity;

        invoiceItems.push({
            name: l.productName,
            qty: l.quantity,
            sellingPriceSnapshot: l.sellingPrice,
            lineRevenue: Math.round(lineTaxableValue),
            lineBaseValue: Math.round(lineTaxableValue),
            lineCgst: Math.round(lineCgst),
            lineSgst: Math.round(lineSgst),
            lineTax: Math.round(lineCgst + lineSgst),
            lineCost: Math.round(lineCost),
            lineProfit: Math.round(lineTaxableValue - lineCost),
            gstRateSnapshot: l.gstRate,
            batchNo: l.batchCode || "",
            hsnCode: l.hsnCode || "",
            accessionNumber: l.accessionNumber || "",
        });
    });

    const totalCost = lines.reduce((s, l) => s + l.costPrice * l.quantity, 0);
    const totalQuantity = lines.reduce((s, l) => s + l.quantity, 0);

    subtotal = Math.round(subtotal);
    totalCgst = Math.round(totalCgst);
    totalSgst = Math.round(totalSgst);
    const totalTax = totalCgst + totalSgst;
    const grandTotal = subtotal + totalTax; // What the hospital owes (incl. GST)
    const totalRevenue = subtotal; // Revenue = selling value, excl. GST
    const totalProfit = subtotal - totalCost;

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
            amount: grandTotal,
            totalRevenue: totalRevenue,
            subtotal: subtotal,
            totalTax: totalTax,
            totalCgst,
            totalSgst,
            totalCost,
            totalProfit: Math.round(totalProfit),
            totalQuantity,
            isLocked: false,
            date,
            createdAt: timestampStr,
            updatedAt: timestampStr,
        });

        // 2b. Write order items
        lines.forEach(line => {
            const lineTaxableValue = line.sellingPrice * line.quantity;
            const lineCgst = lineTaxableValue * (line.gstRate / 200);
            const lineSgst = lineTaxableValue * (line.gstRate / 200);

            const orderItemRef = doc(collection(db, "orders", orderRef.id, "orderItems"));
            transaction.set(orderItemRef, {
                productId: line.productId,
                productNameSnapshot: line.productName,
                costPriceSnapshot: line.costPrice,
                sellingPriceSnapshot: line.sellingPrice,
                quantity: line.quantity,
                gstRateSnapshot: line.gstRate,
                batchNo: line.batchCode || "",
                hsnCode: line.hsnCode || "",
                accessionNumber: line.accessionNumber || "",
                lineRevenue: Math.round(lineTaxableValue),
                lineBaseValue: Math.round(lineTaxableValue),
                lineCgst: Math.round(lineCgst),
                lineSgst: Math.round(lineSgst),
                lineTax: Math.round(lineCgst + lineSgst),
                lineCost: line.costPrice * line.quantity,
                lineProfit: Math.round(lineTaxableValue - (line.costPrice * line.quantity)),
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
                outstandingAmount: (h.outstandingAmount || 0) + grandTotal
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
                cgstAmount: totalCgst,
                sgstAmount: totalSgst,
                grandTotal: grandTotal,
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

/**
 * Cancels an order + its linked invoice together (they're 1:1, created atomically
 * by createOrder). Reverses everything createOrder did: restores stock, subtracts
 * back out of hospital lifetime stats + outstandingAmount, and subtracts back out
 * of the employee's monthlyReports totals for that month.
 *
 * Blocked if the invoice already has a payment recorded (amountPaid > 0) — cancelling
 * a settled/partially-settled invoice would silently corrupt realized revenue and
 * orphan its Tally transaction. Also blocked if that month's payroll has already been
 * credited/paid/locked, to avoid clawing back money already paid out to an employee.
 */
export async function cancelOrder(orderId: string, cancelledBy: string, cancelledByName: string) {
    const invoicesSnap = await getDocs(query(collection(db, "invoices"), where("orderId", "==", orderId)));
    if (invoicesSnap.empty) throw new Error("Linked invoice not found.");
    const invoiceRef = invoicesSnap.docs[0].ref;

    const orderItemsSnap = await getDocs(collection(db, "orders", orderId, "orderItems"));
    const now = new Date().toISOString();

    await runTransaction(db, async (transaction) => {
        // --- 1. PRE-FETCH ALL DOCUMENTS ---
        const orderRef = doc(db, "orders", orderId);
        const orderSnap = await transaction.get(orderRef);
        if (!orderSnap.exists()) throw new Error("Order not found.");
        const order = orderSnap.data() as Order;
        if (order.status === "Cancelled") throw new Error("Order is already cancelled.");

        const invoiceSnap = await transaction.get(invoiceRef);
        if (!invoiceSnap.exists()) throw new Error("Linked invoice not found.");
        const invoice = invoiceSnap.data();
        if ((invoice.amountPaid || 0) > 0) {
            throw new Error("Cannot cancel — this invoice already has a payment recorded.");
        }

        const hospitalRef = doc(db, "hospitals", order.hospitalId);
        const hospitalSnap = await transaction.get(hospitalRef);

        const reportId = `${order.employeeId}_${order.month}`;
        const reportRef = doc(db, "monthlyReports", reportId);
        const reportSnap = await transaction.get(reportRef);
        if (reportSnap.exists()) {
            const r = reportSnap.data();
            if (r.salaryCredited || r.incentivePaid || r.isLocked) {
                throw new Error("Cannot cancel — payroll for this employee's month has already been processed.");
            }
        }

        const productRefs = orderItemsSnap.docs.map((d) => doc(db, "products", d.data().productId));
        const productSnaps = await Promise.all(productRefs.map((ref) => transaction.get(ref)));

        // --- 2. WRITES ---
        transaction.update(orderRef, {
            status: "Cancelled",
            cancelledAt: now,
            cancelledBy,
            cancelledByName,
        });

        transaction.update(invoiceRef, { status: "Cancelled" });

        if (hospitalSnap.exists()) {
            const h = hospitalSnap.data();
            transaction.update(hospitalRef, {
                lifetimeRevenue: Math.max(0, (h.lifetimeRevenue || 0) - order.totalRevenue),
                lifetimeProfit: (h.lifetimeProfit || 0) - order.totalProfit,
                lifetimeTotalOrders: Math.max(0, (h.lifetimeTotalOrders || 0) - 1),
                totalOrders: Math.max(0, (h.totalOrders || 0) - 1),
                outstandingAmount: Math.max(0, (h.outstandingAmount || 0) - order.amount),
            });
        }

        if (reportSnap.exists()) {
            const r = reportSnap.data();
            const newTotalProfit = (r.totalProfit || 0) - order.totalProfit;
            transaction.update(reportRef, {
                totalRevenue: (r.totalRevenue || 0) - order.totalRevenue,
                totalProfit: newTotalProfit,
                totalOrders: Math.max(0, (r.totalOrders || 0) - 1),
                incentiveEarned: Math.round(newTotalProfit * ((r.incentivePercentageSnapshot || 10) / 100)),
            });
        }

        // Restore stock
        productSnaps.forEach((snap, idx) => {
            if (snap.exists()) {
                const currentStock = snap.data().stock || 0;
                const qty = orderItemsSnap.docs[idx].data().quantity || 0;
                transaction.update(productRefs[idx], { stock: currentStock + qty });
            }
        });
    });
}
