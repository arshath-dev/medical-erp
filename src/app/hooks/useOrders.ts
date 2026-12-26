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
import { financialYearOf } from "../utils/financialYear";
import { fetchCompanyProfile, getCachedCompanyProfile } from "./useCompanyProfile";
import { readCounter, allocateVoucherNumber, SERIES_LABEL } from "../services/voucherSeries";
import { salesLedgerName } from "../domain/ledgerEntry";
import { computeBill } from "../domain/billing";
import { notify } from "../services/notifications";
import { AUDIENCE_ADMINS, LOW_STOCK_THRESHOLD } from "../domain/notification";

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
    /** grandTotal − (subtotal + totalTax); printed on the invoice as "Round off". */
    roundOff?: number;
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
    /** Human-readable voucher number shared with the invoice, e.g. SKI/746/26-27. */
    invoiceNumber?: string;
    /** Short FY label the voucher belongs to, e.g. "26-27". */
    financialYear?: string;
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
    // The letterhead supplies the voucher prefix (SKI/746/26-27). Fetched
    // before the transaction opens, since Firestore transactions must not
    // await unrelated network calls between their reads and writes.
    const companyProfile = await fetchCompanyProfile().catch(() => getCachedCompanyProfile());

    const now = new Date();
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const date = now.toISOString().split("T")[0];
    const timestampStr = now.toISOString();

    // GST-exclusive model: sellingPrice is the taxable value; CGST/SGST are
    // added on top. computeBill() is the only place this arithmetic lives, so
    // the figures stored here are the same ones the invoice prints — see the
    // note at the top of domain/billing.ts for why that had to be forced.
    const bill = computeBill(lines);

    const {
        subtotal,
        totalCgst,
        totalSgst,
        totalTax,
        roundOff,
        grandTotal,
        totalCost,
        totalProfit,
        totalQuantity,
    } = bill;
    const totalRevenue = subtotal; // Revenue = selling value, excl. GST

    const invoiceItems: any[] = lines.map((l, i) => ({
        name: l.productName,
        qty: l.quantity,
        sellingPriceSnapshot: l.sellingPrice,
        lineRevenue: bill.lines[i].value,
        lineBaseValue: bill.lines[i].value,
        lineCgst: bill.lines[i].cgst,
        lineSgst: bill.lines[i].sgst,
        lineTax: bill.lines[i].tax,
        lineCost: bill.lines[i].cost,
        lineProfit: bill.lines[i].profit,
        gstRateSnapshot: l.gstRate,
        batchNo: l.batchCode || "",
        hsnCode: l.hsnCode || "",
        accessionNumber: l.accessionNumber || "",
    }));

    /**
     * Facts the notifications need, captured on the transaction's final
     * attempt. Firestore retries a contended transaction, so nothing may be
     * announced from inside it — a retry would announce the same order twice.
     */
    let announcement: {
        orderId: string;
        invoiceNumber: string;
        lowStock: { name: string; left: number }[];
    } | null = null;

    // We will do a transaction to atomcially update hospital + monthly report and create the order + invoice
    const newOrderId = await runTransaction(db, async (transaction) => {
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

        // Voucher serial for this financial year — read now, consumed in the
        // write phase below, so two simultaneous billings can't collide.
        const saleCounter = await readCounter(transaction, "sale", date);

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
        const voucher = allocateVoucherNumber(transaction, "sale", saleCounter, companyProfile.voucherPrefix);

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
            roundOff,
            totalCost,
            totalProfit: totalProfit,
            totalQuantity,
            isLocked: false,
            date,
            invoiceNumber: voucher.number,
            financialYear: voucher.fy,
            createdAt: timestampStr,
            updatedAt: timestampStr,
        });

        // 2b. Write order items
        lines.forEach((line, i) => {
            // The same figures the invoice snapshot carries. Recomputing them
            // here is how the two drifted apart in the first place.
            const lt = bill.lines[i];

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
                lineRevenue: lt.value,
                lineBaseValue: lt.value,
                lineCgst: lt.cgst,
                lineSgst: lt.sgst,
                lineTax: lt.tax,
                lineCost: lt.cost,
                lineProfit: lt.profit,
            });
        });

        // 2c. Update Hospital
        if (hospitalSnap.exists()) {
            const h = hospitalSnap.data();
            transaction.update(hospitalRef, {
                lifetimeRevenue: (h.lifetimeRevenue || 0) + totalRevenue,
                lifetimeProfit: (h.lifetimeProfit || 0) + totalProfit,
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
            const newTotalProfit = (r.totalProfit || 0) + totalProfit;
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
            const incentiveEarned = Math.round(totalProfit * (incPct / 100));
            transaction.set(reportRef, {
                employeeId,
                month,
                totalOrders: 1,
                totalRevenue: totalRevenue,
                totalProfit: totalProfit,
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

        // Snapshot the hospital's billing details onto the invoice. They were
        // previously left blank, so every printed invoice fell back to the
        // placeholder address baked into the PDF template.
        const h = hospitalSnap.exists() ? hospitalSnap.data() : {};
        const ledgerId = `${orderRef.id}_sale`;

        transaction.set(invoiceRef, {
            orderId: orderRef.id,
            hospitalId: hospitalId,
            employeeId: employeeId,
            employeeName: employeeName,
            status: "Unpaid",
            invoiceNumber: voucher.number,
            financialYear: voucher.fy,
            saleLedgerId: ledgerId,
            invoiceSnapshot: {
                hospitalName: hospitalName,
                hospitalContact: h.contactPerson || "",
                hospitalPhone: h.contact || "",
                hospitalAddress: [h.address, h.city].filter(Boolean).join(", "),
                hospitalGstNo: h.gstNo || "",
                hospitalState: h.state || "",
                hospitalEmail: h.email || "",
                employeeName: employeeName,
                items: invoiceItems,
                subtotal: subtotal,
                taxAmount: totalTax,
                cgstAmount: totalCgst,
                sgstAmount: totalSgst,
                roundOff: roundOff,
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

        // 2e-bis. Post the sale to the hospital's ledger.
        //
        // This is the entry that was missing: the ledger only ever recorded
        // receipts, so a party statement showed money coming in against
        // nothing going out, and no opening/closing balance could be derived.
        // Writing it here — inside the same transaction as the order and the
        // invoice — means the books and the sales records can never diverge.
        transaction.set(doc(db, "tallyTransactions", ledgerId), {
            date,
            particulars: salesLedgerName(lines.map((l) => l.gstRate)),
            vchType: SERIES_LABEL.sale,
            vchNo: voucher.number,
            debit: grandTotal,
            credit: 0,
            entryType: "sale",
            contraSide: "Cr",
            invoiceId: invoiceRef.id,
            hospitalId,
            hospitalName,
            orderId: orderRef.id,
            financialYear: voucher.fy,
            narration: "",
            createdAt: timestampStr,
            createdBy: employeeId,
            createdByName: employeeName,
        });

        // 2f. Deduct Stock
        const lowStock: { name: string; left: number }[] = [];
        productSnaps.forEach((snap, idx) => {
            // Existence and sufficiency were verified in the read phase above.
            const currentStock = (snap.data()?.stock as number) ?? 0;
            const remaining = currentStock - lines[idx].quantity;
            transaction.update(productRefs[idx], {
                stock: remaining,
                updatedAt: timestampStr,
            });
            if (remaining <= LOW_STOCK_THRESHOLD) {
                lowStock.push({ name: lines[idx].productName, left: remaining });
            }
        });

        announcement = { orderId: orderRef.id, invoiceNumber: voucher.number, lowStock };
        return orderRef.id;
    });

    // ── Announce, after the books are safely committed ──
    // Notifications are best-effort: notify() swallows its own failures, so a
    // delivery problem can never undo a billing that already succeeded.
    const said = announcement as {
        orderId: string;
        invoiceNumber: string;
        lowStock: { name: string; left: number }[];
    } | null;

    if (said) {
        notify({
            type: "order.created",
            title: `New order · ${hospitalName}`,
            body: `${said.invoiceNumber} — ${formatRupees(grandTotal)} across ${totalQuantity} item${totalQuantity === 1 ? "" : "s"}.`,
            audience: AUDIENCE_ADMINS,
            link: "/invoices",
            actorId: employeeId,
            actorName: employeeName,
        });

        said.lowStock.forEach((p) => {
            const out = p.left <= 0;
            notify({
                type: out ? "stock.out" : "stock.low",
                title: out ? `Out of stock · ${p.name}` : `Low stock · ${p.name}`,
                body: out
                    ? "No units left. It cannot be billed until restocked."
                    : `${p.left} unit${p.left === 1 ? "" : "s"} remaining.`,
                audience: AUDIENCE_ADMINS,
                link: "/products",
                // One alert per product per day, however many orders touch it.
                dedupeKey: `stock_${out ? "out" : "low"}_${slugify(p.name)}_${date}`,
            });
        });
    }

    return newOrderId;
}

/** "Rs. 1,19,318" — notification bodies are plain text, so no symbol font. */
function formatRupees(amount: number): string {
    return `Rs. ${Math.round(amount || 0).toLocaleString("en-IN")}`;
}

/** Firestore document ids may not contain "/" and should stay short. */
function slugify(value: string): string {
    return (value || "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 48);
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
 *
 * The ledger is never rewritten: the original sale entry stays exactly as posted
 * and a contra Credit Note entry is added on the cancellation date. That is how
 * a real book of accounts behaves — history is append-only, so a statement
 * printed last month still reconciles with the one printed today.
 */
export async function cancelOrder(orderId: string, cancelledBy: string, cancelledByName: string) {
    const invoicesSnap = await getDocs(query(collection(db, "invoices"), where("orderId", "==", orderId)));
    if (invoicesSnap.empty) throw new Error("Linked invoice not found.");
    const invoiceRef = invoicesSnap.docs[0].ref;

    const orderItemsSnap = await getDocs(collection(db, "orders", orderId, "orderItems"));
    const now = new Date().toISOString();

    // Captured on the final attempt; announced only once the reversal commits.
    let cancelled: { hospitalName: string; amount: number; invoiceNumber: string } | null = null;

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

        transaction.update(invoiceRef, { status: "Cancelled", cancelledAt: now });

        // Contra entry: credit the party for the full invoice value, squaring
        // the original sale without deleting it.
        const reversalRef = doc(collection(db, "tallyTransactions"));
        const saleLedgerId = (invoice as any).saleLedgerId || `${orderId}_sale`;
        const cancelDate = now.split("T")[0];
        transaction.set(reversalRef, {
            date: cancelDate,
            particulars: salesLedgerName([]),
            vchType: "Credit Note",
            vchNo: `CN/${(invoice as any).invoiceNumber || orderId.slice(-6).toUpperCase()}`,
            debit: 0,
            credit: order.amount,
            entryType: "reversal",
            contraSide: "Dr",
            invoiceId: invoiceRef.id,
            hospitalId: order.hospitalId,
            hospitalName: order.hospitalName || "",
            orderId,
            financialYear: financialYearOf(cancelDate),
            narration: `Cancellation of ${(invoice as any).invoiceNumber || "invoice"} by ${cancelledByName}`,
            reversalOf: saleLedgerId,
            createdAt: now,
            createdBy: cancelledBy,
            createdByName: cancelledByName,
        });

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

        cancelled = {
            hospitalName: order.hospitalName || "",
            amount: order.amount || 0,
            invoiceNumber: (invoice as { invoiceNumber?: string }).invoiceNumber || "",
        };
    });

    const said = cancelled as { hospitalName: string; amount: number; invoiceNumber: string } | null;
    if (said) {
        notify({
            type: "order.cancelled",
            title: `Order cancelled · ${said.hospitalName}`,
            body: `${said.invoiceNumber || "Invoice"} for ${formatRupees(said.amount)} was reversed. Stock restored and a credit note posted.`,
            audience: AUDIENCE_ADMINS,
            link: "/invoices",
            actorId: cancelledBy,
            actorName: cancelledByName,
        });
    }
}
