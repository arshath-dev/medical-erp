import { useState, useEffect, useCallback } from "react";
import {
    collection,
    query,
    where,
    orderBy,
    getDocs,
    doc,
    updateDoc,
} from "firebase/firestore";
import { db } from "../config/firebase";

export interface Adjustment {
    type: "bonus" | "penalty" | "correction";
    amount: number;
    reason: string;
    appliedBy: string;
    appliedAt: string;
}

export interface PayoutAudit {
    creditedAt: string;
    creditedBy: string;
    creditedByName: string;
    method: string;
    referenceNumber: string;
}

export interface MonthlyReport {
    id: string;
    employeeId: string;
    month: string;
    totalOrders: number;
    totalRevenue: number;
    totalProfit: number;
    incentiveEarned: number;
    baseSalarySnapshot: number;
    incentivePercentageSnapshot: number;
    salaryAmount: number;
    salaryCredited: boolean;
    incentivePaid: boolean;
    creditedAt: string | null;
    incentivePaidAt: string | null;
    adjustments: Adjustment[];
    netAdjustment: number;
    isLocked: boolean;
    salaryAudit?: PayoutAudit;
    incentiveAudit?: PayoutAudit;
}

export function useMonthlyReports(employeeId?: string, month?: string) {
    const [reports, setReports] = useState<MonthlyReport[]>([]);
    const [loading, setLoading] = useState(true);

    const refetch = useCallback(async () => {
        const conditions = [];
        if (employeeId) conditions.push(where("employeeId", "==", employeeId));
        if (month) conditions.push(where("month", "==", month));

        const q = query(
            collection(db, "monthlyReports"),
            ...conditions,
            orderBy("month", "desc")
        );
        const snap = await getDocs(q);
        setReports(snap.docs.map((d) => ({ id: d.id, ...d.data() } as MonthlyReport)));
    }, [employeeId, month]);

    useEffect(() => {
        setLoading(true);
        refetch().finally(() => setLoading(false));
    }, [refetch]);

    return { reports, loading, refetch };
}

export async function creditSalary(
    reportId: string,
    creditedBy: string,
    creditedByName: string
) {
    const now = new Date().toISOString();
    return updateDoc(doc(db, "monthlyReports", reportId), {
        salaryCredited: true,
        creditedAt: now,
        salaryAudit: { creditedBy, creditedByName, creditedAt: now, method: "manual", referenceNumber: "" },
    });
}

export async function payIncentive(
    reportId: string,
    paidBy: string,
    paidByName: string
) {
    const now = new Date().toISOString();
    return updateDoc(doc(db, "monthlyReports", reportId), {
        incentivePaid: true,
        incentivePaidAt: now,
        incentiveAudit: { paidBy, paidByName, paidAt: now, method: "manual", referenceNumber: "" },
    });
}

export async function applyAdjustment(
    reportId: string,
    adjustment: Omit<Adjustment, "appliedAt">,
    appliedBy: string,
    currentAdjustments: Adjustment[],
    currentNetAdjustment: number
) {
    // appliedBy is taken from the acting user, not from the payload, so the
    // audit trail cannot be spoofed by the caller.
    const newAdj: Adjustment = { ...adjustment, appliedBy, appliedAt: new Date().toISOString() };
    const newNet = currentNetAdjustment + adjustment.amount;
    return updateDoc(doc(db, "monthlyReports", reportId), {
        adjustments: [...currentAdjustments, newAdj],
        netAdjustment: newNet,
    });
}
