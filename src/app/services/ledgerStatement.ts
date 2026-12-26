/**
 * Turns raw ledger rows into the party statement Tally prints.
 *
 * The layout this reproduces (see any Tally "Ledger Account" export):
 *
 *   - An Opening Balance row carrying everything that happened before the
 *     period, shown in whichever column its side belongs to.
 *   - The period's movements, oldest first.
 *   - A totals row whose Debit column *includes* the opening balance.
 *   - A Closing Balance printed under the smaller of the two columns, so
 *     both columns foot to the same grand total.
 *
 * Worked example from a real statement:
 *   opening 1,95,442 Dr + sales 1,21,154 = debit total 3,16,596
 *   receipts 1,21,532                    = credit total 1,21,532
 *   closing  3,16,596 - 1,21,532         = 1,95,064 Dr
 *   grand total on both columns          = 3,16,596
 */
import {
    entryDelta,
    normalizeTransaction,
    type TallyTransaction,
} from "../domain/ledgerEntry";
import type { AccountingPeriod } from "../utils/accountingPeriod";

export interface StatementRow extends TallyTransaction {
    /** Party balance after this row, signed: positive = Dr. */
    runningBalance: number;
}

export interface PartyStatement {
    hospitalId: string;
    hospitalName: string;
    period: AccountingPeriod;
    /** Signed balance brought forward. Positive = the party owes us (Dr). */
    openingBalance: number;
    rows: StatementRow[];
    /** Sum of the Debit column *including* an opening Dr balance. */
    totalDebit: number;
    /** Sum of the Credit column *including* an opening Cr balance. */
    totalCredit: number;
    /** Signed closing balance. Positive = Dr. */
    closingBalance: number;
    /** The figure both columns foot to. */
    grandTotal: number;
    // Period movement, excluding the brought-forward balance.
    periodSales: number;
    periodReceipts: number;
    periodReversals: number;
    entryCount: number;
}

function sortChronologically(a: TallyTransaction, b: TallyTransaction): number {
    const byDate = (a.date || "").localeCompare(b.date || "");
    if (byDate !== 0) return byDate;
    // Same day: post sales before receipts so a same-day settlement reads
    // naturally, then fall back to creation time for a stable order.
    const rank = (t: TallyTransaction) => (t.entryType === "sale" ? 0 : 1);
    const byRank = rank(a) - rank(b);
    if (byRank !== 0) return byRank;
    return (a.createdAt || "").localeCompare(b.createdAt || "");
}

/**
 * @param transactions  every row for this party — unfiltered. The opening
 *                      balance is derived from the ones before the period,
 *                      so passing a pre-filtered list would silently produce
 *                      a statement that starts from zero.
 */
export function buildPartyStatement(
    transactions: TallyTransaction[],
    period: AccountingPeriod,
    meta: { hospitalId: string; hospitalName: string }
): PartyStatement {
    const all = transactions.map(normalizeTransaction).sort(sortChronologically);

    const before = period.start ? all.filter((t) => (t.date || "") < period.start) : [];
    const within = all.filter((t) => {
        const d = t.date || "";
        if (period.start && d < period.start) return false;
        if (period.end && d > period.end) return false;
        return true;
    });

    const openingBalance = before.reduce((sum, t) => sum + entryDelta(t), 0);

    let running = openingBalance;
    const rows: StatementRow[] = within.map((t) => {
        running += entryDelta(t);
        return { ...t, runningBalance: running };
    });

    const periodDebit = within.reduce((s, t) => s + (t.debit || 0), 0);
    const periodCredit = within.reduce((s, t) => s + (t.credit || 0), 0);

    const totalDebit = periodDebit + Math.max(0, openingBalance);
    const totalCredit = periodCredit + Math.max(0, -openingBalance);
    const closingBalance = totalDebit - totalCredit;

    return {
        hospitalId: meta.hospitalId,
        hospitalName: meta.hospitalName,
        period,
        openingBalance,
        rows,
        totalDebit,
        totalCredit,
        closingBalance,
        grandTotal: Math.max(totalDebit, totalCredit),
        periodSales: within.filter((t) => t.entryType === "sale").reduce((s, t) => s + (t.debit || 0), 0),
        periodReceipts: within.filter((t) => t.entryType === "receipt").reduce((s, t) => s + (t.credit || 0), 0),
        periodReversals: within.filter((t) => t.entryType === "reversal").reduce((s, t) => s + (t.credit || 0), 0),
        entryCount: within.length,
    };
}

// ── Multi-party summary ──────────────────────────────────────────────────

export interface PartySummary {
    hospitalId: string;
    hospitalName: string;
    openingBalance: number;
    sales: number;
    receipts: number;
    reversals: number;
    closingBalance: number;
    invoiceCount: number;
    lastActivity: string;
}

/**
 * One row per party for the chosen period — the "monthly accounting details
 * for each hospital" view. Parties with no movement *and* no brought-forward
 * balance are dropped, so the report doesn't fill with dormant accounts.
 */
export function buildPartySummaries(
    transactions: TallyTransaction[],
    period: AccountingPeriod,
    hospitalNames: Map<string, string>
): PartySummary[] {
    const byParty = new Map<string, TallyTransaction[]>();
    transactions.forEach((raw) => {
        const t = normalizeTransaction(raw);
        if (!t.hospitalId) return;
        const list = byParty.get(t.hospitalId);
        if (list) list.push(t);
        else byParty.set(t.hospitalId, [t]);
    });

    const out: PartySummary[] = [];

    byParty.forEach((rows, hospitalId) => {
        const name =
            hospitalNames.get(hospitalId) ||
            rows.find((r) => r.hospitalName)?.hospitalName ||
            "(unnamed party)";

        const statement = buildPartyStatement(rows, period, { hospitalId, hospitalName: name });

        const hasMovement = statement.entryCount > 0;
        const hasBalance = Math.abs(statement.openingBalance) >= 1;
        if (!hasMovement && !hasBalance) return;

        out.push({
            hospitalId,
            hospitalName: name,
            openingBalance: statement.openingBalance,
            sales: statement.periodSales,
            receipts: statement.periodReceipts,
            reversals: statement.periodReversals,
            closingBalance: statement.closingBalance,
            invoiceCount: statement.rows.filter((r) => r.entryType === "sale").length,
            lastActivity: statement.rows.length ? statement.rows[statement.rows.length - 1].date : "",
        });
    });

    return out.sort((a, b) => b.closingBalance - a.closingBalance);
}

export interface SummaryTotals {
    openingBalance: number;
    sales: number;
    receipts: number;
    reversals: number;
    closingBalance: number;
    invoiceCount: number;
    partyCount: number;
}

export function totalSummaries(summaries: PartySummary[]): SummaryTotals {
    return summaries.reduce<SummaryTotals>(
        (acc, s) => ({
            openingBalance: acc.openingBalance + s.openingBalance,
            sales: acc.sales + s.sales,
            receipts: acc.receipts + s.receipts,
            reversals: acc.reversals + s.reversals,
            closingBalance: acc.closingBalance + s.closingBalance,
            invoiceCount: acc.invoiceCount + s.invoiceCount,
            partyCount: acc.partyCount + 1,
        }),
        { openingBalance: 0, sales: 0, receipts: 0, reversals: 0, closingBalance: 0, invoiceCount: 0, partyCount: 0 }
    );
}

// ── Period breakdown (for the trend table/chart) ─────────────────────────

export interface BucketSummary {
    key: string;
    label: string;
    sales: number;
    receipts: number;
    net: number;
    count: number;
}

/**
 * Groups a party's (or everyone's) movements into sub-buckets of the chosen
 * period — days for a week, days for a month, months for a quarter/year.
 */
export function bucketMovements(
    transactions: TallyTransaction[],
    period: AccountingPeriod
): BucketSummary[] {
    const granularity: "day" | "month" =
        period.kind === "week" || period.kind === "month" ? "day" : "month";

    const buckets = new Map<string, BucketSummary>();
    const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

    transactions.map(normalizeTransaction).forEach((t) => {
        const d = (t.date || "").substring(0, 10);
        if (!d) return;
        if (period.start && d < period.start) return;
        if (period.end && d > period.end) return;

        const key = granularity === "day" ? d : d.substring(0, 7);
        const [y, m, day] = d.split("-");
        const label = granularity === "day" ? `${Number(day)} ${MONTHS[Number(m) - 1]}` : `${MONTHS[Number(m) - 1]} ${y}`;

        const existing = buckets.get(key) || { key, label, sales: 0, receipts: 0, net: 0, count: 0 };
        if (t.entryType === "sale") existing.sales += t.debit || 0;
        if (t.entryType === "receipt") existing.receipts += t.credit || 0;
        existing.net += entryDelta(t);
        existing.count += 1;
        buckets.set(key, existing);
    });

    return Array.from(buckets.values()).sort((a, b) => a.key.localeCompare(b.key));
}
