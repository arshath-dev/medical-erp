/**
 * Brings historical records into the ledger.
 *
 * Until now the ledger only ever received a row when an invoice was marked
 * Paid, so every invoice raised before this change has no sale entry and its
 * party statement would open at zero. This service walks the existing
 * invoices and posts the missing sale side.
 *
 * Three properties make it safe to run against live books:
 *
 *  1. ADDITIVE ONLY. Nothing is deleted and no existing ledger row is
 *     modified. Invoices gain a voucher number only where they have none.
 *  2. IDEMPOTENT. A sale entry is written at the deterministic id
 *     `${orderId}_sale`, the same id createOrder uses, so re-running cannot
 *     double-post. Running it twice produces the same books as running it once.
 *  3. PREVIEWABLE. planLedgerBackfill() reports exactly what would change
 *     without writing anything, so the figures can be checked first.
 */
import {
    collection,
    getDocs,
    query,
    orderBy,
    writeBatch,
    doc,
    getDoc,
} from "firebase/firestore";
import { db } from "../config/firebase";
import type { Invoice } from "../hooks/useInvoices";
import type { TallyTransaction } from "../domain/ledgerEntry";
import { normalizeTransaction, entryDelta, salesLedgerName } from "../domain/ledgerEntry";
import { financialYearOf } from "../utils/financialYear";
import { legacyVoucherNumber } from "./voucherSeries";
import { fetchCompanyProfile, getCachedCompanyProfile } from "../hooks/useCompanyProfile";

const BATCH_LIMIT = 400;

export interface MissingSaleEntry {
    ledgerId: string;
    invoiceId: string;
    orderId: string;
    hospitalId: string;
    hospitalName: string;
    date: string;
    amount: number;
    voucherNo: string;
    gstRates: number[];
    needsInvoiceNumber: boolean;
}

export interface HospitalReconciliation {
    hospitalId: string;
    hospitalName: string;
    storedOutstanding: number;
    ledgerBalance: number;
    difference: number;
}

export interface BackfillPlan {
    invoicesScanned: number;
    ledgerRowsExisting: number;
    missingSales: MissingSaleEntry[];
    /** Invoices that will be given a human-readable voucher number. */
    invoicesNeedingNumber: number;
    /** Parties whose cached outstandingAmount disagrees with the ledger. */
    reconciliations: HospitalReconciliation[];
    skippedCancelled: number;
}

export interface BackfillResult {
    saleEntriesCreated: number;
    invoiceNumbersAssigned: number;
    hospitalsReconciled: number;
}

async function loadAll() {
    const [invSnap, ledgerSnap, hospSnap] = await Promise.all([
        getDocs(query(collection(db, "invoices"), orderBy("invoiceDate", "asc"))),
        getDocs(collection(db, "tallyTransactions")),
        getDocs(collection(db, "hospitals")),
    ]);

    const invoices = invSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Invoice));
    const ledger = ledgerSnap.docs.map((d) =>
        normalizeTransaction({ id: d.id, ...d.data() } as TallyTransaction)
    );
    const hospitals = hospSnap.docs.map((d) => ({
        id: d.id,
        name: (d.data().name as string) || "",
        outstandingAmount: (d.data().outstandingAmount as number) || 0,
    }));

    return { invoices, ledger, hospitals };
}

/** Works out what a backfill would do. Writes nothing. */
export async function planLedgerBackfill(): Promise<BackfillPlan> {
    const profile = await fetchCompanyProfile().catch(() => getCachedCompanyProfile());
    const { invoices, ledger, hospitals } = await loadAll();

    // Which invoices already have their sale posted, by either id or link.
    const postedInvoiceIds = new Set<string>();
    const existingLedgerIds = new Set<string>();
    ledger.forEach((t) => {
        existingLedgerIds.add(t.id);
        if (t.entryType === "sale" && t.invoiceId) postedInvoiceIds.add(t.invoiceId);
    });

    const missingSales: MissingSaleEntry[] = [];
    let invoicesNeedingNumber = 0;
    let skippedCancelled = 0;

    invoices.forEach((inv) => {
        if (inv.status === "Cancelled") {
            skippedCancelled += 1;
            return;
        }
        const ledgerId = `${inv.orderId || inv.id}_sale`;
        if (postedInvoiceIds.has(inv.id) || existingLedgerIds.has(ledgerId)) return;

        const amount = Math.round(inv.invoiceSnapshot?.grandTotal || 0);
        if (amount <= 0) return;

        const anyInv = inv as unknown as Record<string, unknown>;
        const hasNumber = typeof anyInv.invoiceNumber === "string" && !!anyInv.invoiceNumber;
        if (!hasNumber) invoicesNeedingNumber += 1;

        missingSales.push({
            ledgerId,
            invoiceId: inv.id,
            orderId: inv.orderId || "",
            hospitalId: inv.hospitalId,
            hospitalName: inv.invoiceSnapshot?.hospitalName || "",
            date: (inv.invoiceDate || inv.createdAt || "").substring(0, 10),
            amount,
            voucherNo: hasNumber
                ? (anyInv.invoiceNumber as string)
                : legacyVoucherNumber(inv.id, inv.invoiceDate, profile.voucherPrefix),
            gstRates: (inv.invoiceSnapshot?.items || [])
                .map((i) => i.gstRateSnapshot)
                .filter((r): r is number => typeof r === "number"),
            needsInvoiceNumber: !hasNumber,
        });
    });

    // Project the post-backfill balance per party and compare with the cached
    // outstandingAmount the dashboards read.
    const projected = new Map<string, number>();
    ledger.forEach((t) => {
        if (!t.hospitalId) return;
        projected.set(t.hospitalId, (projected.get(t.hospitalId) || 0) + entryDelta(t));
    });
    missingSales.forEach((m) => {
        projected.set(m.hospitalId, (projected.get(m.hospitalId) || 0) + m.amount);
    });

    const reconciliations: HospitalReconciliation[] = [];
    hospitals.forEach((h) => {
        const ledgerBalance = Math.round(projected.get(h.id) || 0);
        const stored = Math.round(h.outstandingAmount);
        if (Math.abs(ledgerBalance - stored) >= 1) {
            reconciliations.push({
                hospitalId: h.id,
                hospitalName: h.name,
                storedOutstanding: stored,
                ledgerBalance,
                difference: ledgerBalance - stored,
            });
        }
    });

    return {
        invoicesScanned: invoices.length,
        ledgerRowsExisting: ledger.length,
        missingSales,
        invoicesNeedingNumber,
        reconciliations,
        skippedCancelled,
    };
}

/**
 * Applies a plan.
 *
 * @param reconcileHospitals  also rewrite each hospital's cached
 *        outstandingAmount to the ledger balance. Off by default: it changes
 *        figures shown on the dashboards, so it should be a deliberate choice.
 */
export async function runLedgerBackfill(
    plan: BackfillPlan,
    options: { reconcileHospitals?: boolean; userId?: string; userName?: string } = {}
): Promise<BackfillResult> {
    const now = new Date().toISOString();
    const userId = options.userId || "system";
    const userName = options.userName || "Ledger backfill";

    let saleEntriesCreated = 0;
    let invoiceNumbersAssigned = 0;

    for (let i = 0; i < plan.missingSales.length; i += BATCH_LIMIT) {
        const batch = writeBatch(db);
        const chunk = plan.missingSales.slice(i, i + BATCH_LIMIT);

        chunk.forEach((m) => {
            batch.set(doc(db, "tallyTransactions", m.ledgerId), {
                date: m.date,
                particulars: salesLedgerName(m.gstRates),
                vchType: "GST - Sale",
                vchNo: m.voucherNo,
                debit: m.amount,
                credit: 0,
                entryType: "sale",
                contraSide: "Cr",
                invoiceId: m.invoiceId,
                hospitalId: m.hospitalId,
                hospitalName: m.hospitalName,
                orderId: m.orderId,
                financialYear: financialYearOf(m.date),
                narration: "Posted by ledger backfill from existing invoice",
                backfilled: true,
                createdAt: now,
                createdBy: userId,
                createdByName: userName,
            });
            saleEntriesCreated += 1;

            if (m.needsInvoiceNumber) {
                batch.update(doc(db, "invoices", m.invoiceId), {
                    invoiceNumber: m.voucherNo,
                    financialYear: financialYearOf(m.date),
                    saleLedgerId: m.ledgerId,
                });
                invoiceNumbersAssigned += 1;
            } else {
                batch.update(doc(db, "invoices", m.invoiceId), { saleLedgerId: m.ledgerId });
            }
        });

        await batch.commit();
    }

    let hospitalsReconciled = 0;
    if (options.reconcileHospitals && plan.reconciliations.length) {
        for (let i = 0; i < plan.reconciliations.length; i += BATCH_LIMIT) {
            const batch = writeBatch(db);
            plan.reconciliations.slice(i, i + BATCH_LIMIT).forEach((r) => {
                batch.update(doc(db, "hospitals", r.hospitalId), {
                    outstandingAmount: Math.max(0, r.ledgerBalance),
                    outstandingReconciledAt: now,
                });
                hospitalsReconciled += 1;
            });
            await batch.commit();
        }
    }

    return { saleEntriesCreated, invoiceNumbersAssigned, hospitalsReconciled };
}

/**
 * Seeds an opening balance for a party — money owed from before the system
 * went live. Posted as an ordinary dated ledger row so it flows through the
 * statement like any other entry.
 */
export async function postOpeningBalance(params: {
    hospitalId: string;
    hospitalName: string;
    date: string;
    amount: number;
    userId: string;
    userName: string;
}): Promise<void> {
    const id = `${params.hospitalId}_opening_${params.date}`;
    const existing = await getDoc(doc(db, "tallyTransactions", id));
    if (existing.exists()) throw new Error("An opening balance already exists for that party and date.");

    const batch = writeBatch(db);
    batch.set(doc(db, "tallyTransactions", id), {
        date: params.date,
        particulars: "Opening Balance b/f",
        vchType: "Opening",
        vchNo: "",
        debit: Math.round(params.amount),
        credit: 0,
        entryType: "opening",
        contraSide: "Cr",
        invoiceId: "",
        hospitalId: params.hospitalId,
        hospitalName: params.hospitalName,
        orderId: "",
        financialYear: financialYearOf(params.date),
        narration: "Balance brought forward from previous books",
        createdAt: new Date().toISOString(),
        createdBy: params.userId,
        createdByName: params.userName,
    });
    await batch.commit();
}
