import { useState, useEffect } from "react";
import {
    collection,
    query,
    orderBy,
    where,
    onSnapshot,
    doc,
    addDoc,
    updateDoc,
    getDoc,
    getDocs,
    runTransaction,
    serverTimestamp,
    Timestamp,
} from "firebase/firestore";
import { db } from "../config/firebase";

export type OrderStatus = "pending" | "approved" | "rejected" | "reverted";

export interface StatusHistoryEntry {
    from: OrderStatus;
    to: OrderStatus;
    changedBy: string;
    changedByName: string;
    changedAt: string;
    note: string;
    financialEffect: { revenueApplied: number; profitApplied: number };
}

export interface Order {
    id: string;
    hospitalId: string;
    hospitalName: string;
    employeeId: string;
    employeeName: string;
    status: OrderStatus;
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
    statusHistory?: StatusHistoryEntry[];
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

export async function getOrderStatusHistory(orderId: string): Promise<StatusHistoryEntry[]> {
    const snap = await getDocs(
        query(collection(db, "orders", orderId, "statusHistory"), orderBy("changedAt", "asc"))
    );
    return snap.docs.map((d) => d.data() as StatusHistoryEntry);
}

export async function updateOrderStatus(
    orderId: string,
    newStatus: OrderStatus,
    changedBy: string,
    changedByName: string,
    note = ""
) {
    const orderRef = doc(db, "orders", orderId);

    // Pre-fetch items if we are approving (to avoid read-after-write inside the transaction)
    let invoiceItems: any[] = [];
    if (newStatus === "approved") {
        const itemsSnap = await getDocs(collection(db, "orders", orderId, "orderItems"));
        invoiceItems = itemsSnap.docs.map(d => {
            const data = d.data();
            return {
                name: data.productNameSnapshot,
                qty: data.quantity,
                sellingPriceSnapshot: data.sellingPriceSnapshot,
                lineRevenue: data.lineRevenue,
                lineBaseValue: data.lineBaseValue || Math.round(data.lineRevenue / 1.18),
                lineTax: data.lineTax || Math.round(data.lineRevenue - (data.lineRevenue / 1.18)),
                gstRateSnapshot: data.gstRateSnapshot || 18
            };
        });
    }

    await runTransaction(db, async (transaction) => {
        // --- 1. ALL READS ---
        const orderSnap = await transaction.get(orderRef);
        if (!orderSnap.exists()) throw new Error("Order not found");
        const order = orderSnap.data() as Order;

        if (order.isLocked) throw new Error("This order belongs to a locked month and cannot be modified.");

        const hospitalRef = order.hospitalId ? doc(db, "hospitals", order.hospitalId) : null;
        const hospitalSnap = hospitalRef ? await transaction.get(hospitalRef) : null;

        const reportId = (order.employeeId && order.month) ? `${order.employeeId}_${order.month}` : null;
        const reportRef = reportId ? doc(db, "monthlyReports", reportId) : null;
        const reportSnap = reportRef ? await transaction.get(reportRef) : null;

        // --- 2. CALCULATIONS ---
        const prevStatus = order.status;
        const now = new Date().toISOString();

        // Financial delta for hospital and monthlyReport
        let revenueDelta = 0;
        let profitDelta = 0;
        let ordersDelta = 0;

        if (prevStatus !== "approved" && newStatus === "approved") {
            revenueDelta = order.totalRevenue;
            profitDelta = order.totalProfit;
            ordersDelta = 1;
        } else if (prevStatus === "approved" && (newStatus === "rejected" || newStatus === "reverted")) {
            revenueDelta = -order.totalRevenue;
            profitDelta = -order.totalProfit;
            ordersDelta = -1;
        }

        // --- 3. ALL WRITES ---

        // Update order status
        transaction.update(orderRef, { status: newStatus, updatedAt: now });

        // Append to statusHistory
        const historyRef = doc(collection(db, "orders", orderId, "statusHistory"));
        transaction.set(historyRef, {
            from: prevStatus,
            to: newStatus,
            changedBy,
            changedByName,
            changedAt: now,
            note,
            financialEffect: { revenueApplied: revenueDelta, profitApplied: profitDelta },
        });

        // Update hospital (Delta + Outstanding)
        if (hospitalRef && hospitalSnap && hospitalSnap.exists()) {
            const h = hospitalSnap.data();
            const updates: Record<string, any> = {};

            if (revenueDelta !== 0) {
                updates.lifetimeRevenue = (h.lifetimeRevenue || 0) + revenueDelta;
                updates.lifetimeProfit = (h.lifetimeProfit || 0) + profitDelta;
                updates.lifetimeTotalOrders = (h.lifetimeTotalOrders || 0) + ordersDelta;
                updates.totalOrders = (h.totalOrders || 0) + ordersDelta;
                updates.lastOrderDate = ordersDelta > 0 ? order.date : h.lastOrderDate;
            }
            if (newStatus === "approved" && prevStatus !== "approved") {
                updates.outstandingAmount = (h.outstandingAmount || 0) + order.totalRevenue;
            }

            if (Object.keys(updates).length > 0) {
                transaction.update(hospitalRef, updates);
            }
        }

        // Apply delta to monthlyReport
        if (revenueDelta !== 0 && reportRef && reportSnap && reportSnap.exists()) {
            const r = reportSnap.data();
            const newTotalRevenue = (r.totalRevenue || 0) + revenueDelta;
            const newTotalProfit = (r.totalProfit || 0) + profitDelta;
            const newTotalOrders = (r.totalOrders || 0) + ordersDelta;
            const incentiveEarned = Math.round(
                newTotalProfit * ((r.incentivePercentageSnapshot || 10) / 100)
            );
            transaction.update(reportRef, {
                totalRevenue: newTotalRevenue,
                totalProfit: newTotalProfit,
                totalOrders: newTotalOrders,
                incentiveEarned,
            });
        }

        // Create invoice ONLY if newly approved
        if (newStatus === "approved" && prevStatus !== "approved") {
            const invoiceRef = doc(collection(db, "invoices"));
            const invDate = new Date().toISOString().split("T")[0];
            const dueDate = new Date(Date.now() + 15 * 86400000).toISOString().split("T")[0];

            const subtotal = order.subtotal || Math.round(order.totalRevenue / 1.18);
            const taxAmount = order.totalTax || (order.totalRevenue - subtotal);

            transaction.set(invoiceRef, {
                orderId,
                hospitalId: order.hospitalId,
                employeeId: order.employeeId,
                employeeName: order.employeeName,
                status: "Unpaid",
                invoiceSnapshot: {
                    hospitalName: order.hospitalName,
                    hospitalContact: "",
                    hospitalPhone: "",
                    hospitalAddress: "",
                    employeeName: order.employeeName,
                    items: invoiceItems,
                    subtotal,
                    taxAmount,
                    grandTotal: order.totalRevenue, // Total revenue is inclusive of GST
                },
                invoiceDate: invDate,
                dueDate,
                publicShareToken: Math.random().toString(36).substring(2, 18),
                pdfUrl: null,
                createdAt: now,
                paidAt: null,
            });
        }
    });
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

    let totalRevenue = 0; // Grand total (inclusive of GST)
    let subtotal = 0;
    let totalTax = 0;

    lines.forEach(l => {
        const lineTotal = l.sellingPrice * l.quantity; // We assume sellingPrice is inclusive of GST for the UI
        const lineBaseValue = lineTotal / (1 + (l.gstRate / 100)); // Remove GST to get base value
        const lineTax = lineTotal - lineBaseValue;

        totalRevenue += lineTotal;
        subtotal += lineBaseValue;
        totalTax += lineTax;
    });

    const totalCost = lines.reduce((s, l) => s + l.costPrice * l.quantity, 0);
    const totalProfit = subtotal - totalCost; // Profit should be counted against subtotal (exclusive of GST)

    const orderRef = await addDoc(collection(db, "orders"), {
        hospitalId,
        hospitalName,
        employeeId,
        employeeName,
        status: "pending",
        month,
        amount: Math.round(totalRevenue),
        totalRevenue: Math.round(totalRevenue),
        subtotal: Math.round(subtotal),
        totalTax: Math.round(totalTax),
        totalCost,
        totalProfit: Math.round(totalProfit),
        isLocked: false,
        date,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
    });

    // Write order items with price snapshots
    for (const line of lines) {
        const lineTotal = line.sellingPrice * line.quantity;
        const lineBaseValue = lineTotal / (1 + (line.gstRate / 100));

        await addDoc(collection(db, "orders", orderRef.id, "orderItems"), {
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
    }

    // Initialize monthlyReport if not exists
    try {
        const reportId = `${employeeId}_${month}`;
        const reportRef = doc(db, "monthlyReports", reportId);
        const reportSnap = await getDoc(reportRef);
        if (!reportSnap.exists()) {
            const payrollSnap = await getDoc(doc(db, "employeePayroll", employeeId));
            const payroll = payrollSnap.exists() ? payrollSnap.data() : { baseSalary: 0, incentivePercentage: 10 };

            // This may fail due to Firestore rules if employee is creating it
            // but we don't want to crash the whole order creation
            const { setDoc } = await import("firebase/firestore");
            await setDoc(reportRef, {
                employeeId,
                month,
                totalOrders: 0,
                totalRevenue: 0,
                totalProfit: 0,
                incentiveEarned: 0,
                baseSalarySnapshot: payroll.baseSalary,
                incentivePercentageSnapshot: payroll.incentivePercentage,
                salaryAmount: payroll.baseSalary,
                salaryCredited: false,
                incentivePaid: false,
                creditedAt: null,
                incentivePaidAt: null,
                adjustments: [],
                netAdjustment: 0,
                isLocked: false,
            });
        }
    } catch (err) {
        console.warn("Could not initialize monthly report, likely permission limitation:", err);
    }

    return orderRef.id;
}
