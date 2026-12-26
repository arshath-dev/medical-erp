/**
 * Spreadsheet exports of the ledger views — the same figures the PDF prints,
 * in a form that can be reconciled against Tally or pivoted in Excel.
 */
import { downloadCsv } from "../utils/exportFile";
import { formatTallyDate, periodCaption, periodSlug } from "../utils/accountingPeriod";
import type { PartyStatement, PartySummary, SummaryTotals } from "./ledgerStatement";
import type { CompanyProfile } from "../config/companyProfile";

function round2(n: number): number {
    return Math.round((n || 0) * 100) / 100;
}

/** A single party's statement, row for row as printed. */
export function exportStatementCsv(statement: PartyStatement, company: CompanyProfile): void {
    const rows: unknown[][] = [
        [company.name],
        [statement.hospitalName, "Ledger Account"],
        ["Period", periodCaption(statement.period)],
        [],
        ["Date", "Dr/Cr", "Particulars", "Vch Type", "Vch No.", "Debit", "Credit", "Running Balance", "Balance Side"],
        [
            formatTallyDate(statement.period.start),
            statement.openingBalance >= 0 ? "Cr" : "Dr",
            "Opening Balance",
            "",
            "",
            statement.openingBalance > 0 ? round2(statement.openingBalance) : "",
            statement.openingBalance < 0 ? round2(-statement.openingBalance) : "",
            round2(Math.abs(statement.openingBalance)),
            statement.openingBalance >= 0 ? "Dr" : "Cr",
        ],
    ];

    statement.rows.forEach((r) => {
        rows.push([
            formatTallyDate(r.date),
            r.contraSide,
            r.particulars,
            r.vchType,
            r.vchNo,
            r.debit ? round2(r.debit) : "",
            r.credit ? round2(r.credit) : "",
            round2(Math.abs(r.runningBalance)),
            r.runningBalance >= 0 ? "Dr" : "Cr",
        ]);
    });

    rows.push([]);
    rows.push(["", "", "Total", "", "", round2(statement.totalDebit), round2(statement.totalCredit)]);
    rows.push([
        "",
        statement.closingBalance >= 0 ? "Dr" : "Cr",
        "Closing Balance",
        "",
        "",
        statement.closingBalance < 0 ? round2(-statement.closingBalance) : "",
        statement.closingBalance > 0 ? round2(statement.closingBalance) : "",
        round2(Math.abs(statement.closingBalance)),
        statement.closingBalance >= 0 ? "Dr" : "Cr",
    ]);
    rows.push(["", "", "Grand Total", "", "", round2(statement.grandTotal), round2(statement.grandTotal)]);

    const party = (statement.hospitalName || "Party").replace(/[^\w]+/g, "_").toUpperCase();
    downloadCsv(`${party}_Ledger_${periodSlug(statement.period)}`, rows);
}

/** One row per hospital — the period's accounting summary across all parties. */
export function exportSummaryCsv(
    summaries: PartySummary[],
    totals: SummaryTotals,
    periodLabel: string,
    slug: string,
    company: CompanyProfile
): void {
    const rows: unknown[][] = [
        [company.name],
        ["Hospital Accounting Summary"],
        ["Period", periodLabel],
        [],
        [
            "Hospital",
            "Opening Balance",
            "Opening Side",
            "Sales (incl. GST)",
            "Receipts",
            "Credit Notes",
            "Closing Balance",
            "Closing Side",
            "Invoices",
            "Last Activity",
        ],
    ];

    summaries.forEach((s) => {
        rows.push([
            s.hospitalName,
            round2(Math.abs(s.openingBalance)),
            s.openingBalance >= 0 ? "Dr" : "Cr",
            round2(s.sales),
            round2(s.receipts),
            round2(s.reversals),
            round2(Math.abs(s.closingBalance)),
            s.closingBalance >= 0 ? "Dr" : "Cr",
            s.invoiceCount,
            s.lastActivity ? formatTallyDate(s.lastActivity) : "",
        ]);
    });

    rows.push([]);
    rows.push([
        `TOTAL (${totals.partyCount} parties)`,
        round2(Math.abs(totals.openingBalance)),
        totals.openingBalance >= 0 ? "Dr" : "Cr",
        round2(totals.sales),
        round2(totals.receipts),
        round2(totals.reversals),
        round2(Math.abs(totals.closingBalance)),
        totals.closingBalance >= 0 ? "Dr" : "Cr",
        totals.invoiceCount,
        "",
    ]);

    downloadCsv(`Hospital_Accounting_Summary_${slug}`, rows);
}
