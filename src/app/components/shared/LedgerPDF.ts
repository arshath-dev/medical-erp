/**
 * Party ledger statement PDF — laid out to match the Tally "Ledger Account"
 * export that the business already sends to its hospitals.
 *
 * Structure, top to bottom:
 *   company block (name, address, drug licences, contact, e-mail)
 *   party name / "Ledger Account" / party address / party e-mail
 *   period caption, page number
 *   Date | Particulars | Vch Type | Vch No. | Debit | Credit
 *   Opening Balance row, the period's vouchers, column totals,
 *   Closing Balance, and a grand total both columns foot to.
 *
 * When the period spans more than one financial year the statement is split
 * the way Tally splits it: each FY starts a fresh page carrying its own
 * opening balance forward, and every page but the last ends "continued ...".
 *
 * No currency symbols are printed — jsPDF's built-in fonts have no glyph for
 * the rupee sign, and Tally's own statements omit it too.
 */
import { jsPDF } from "jspdf";
import type { CompanyProfile } from "../../config/companyProfile";
import { addressLines } from "../../config/companyProfile";
import type { PartyStatement } from "../../services/ledgerStatement";
import { buildPartyStatement } from "../../services/ledgerStatement";
import type { TallyTransaction } from "../../domain/ledgerEntry";
import {
    buildPeriod,
    formatTallyDate,
    periodCaption,
    periodSlug,
    type AccountingPeriod,
} from "../../utils/accountingPeriod";
import { fyBounds, fyStartYear } from "../../utils/financialYear";

export interface LedgerPDFOptions {
    company: CompanyProfile;
    statement: PartyStatement;
    /** Billing details of the party, printed under its name. */
    partyAddress?: string;
    partyEmail?: string;
    partyGstNo?: string;
    /** All of the party's rows — needed to split the statement by FY. */
    allTransactions?: TallyTransaction[];
}

const MARGIN_X = 14;
const PAGE_W = 210;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const RIGHT = PAGE_W - MARGIN_X;

/**
 * Draws text shrunk to fit its lane rather than clipped. A bank reference
 * like "Kotak Mahindra Bank Ltd_AC NO_3437" is the whole point of the
 * Particulars column, so losing its tail would defeat the statement.
 */
function fitText(
    doc: jsPDF,
    text: string,
    x: number,
    y: number,
    maxWidth: number,
    baseSize: number,
    style: "normal" | "bold" = "normal",
    align: "left" | "center" = "left"
): void {
    if (!text) return;
    let size = baseSize;
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
    while (doc.getTextWidth(text) > maxWidth && size > 5) {
        size -= 0.25;
        doc.setFontSize(size);
    }
    const final = doc.getTextWidth(text) > maxWidth
        ? doc.splitTextToSize(text, maxWidth)[0] || text
        : text;
    doc.text(final, x, y, align === "center" ? { align: "center" } : undefined);
    doc.setFontSize(baseSize);
}

function amount(n: number): string {
    if (!n) return "";
    return n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Column x-offsets, mirroring the spacing of the reference statement.
 * Widths are tuned so the longest real values — a bank ledger name like
 * "Kotak Mahindra Bank Ltd_AC NO_3437" and a voucher number like
 * "SMD/1484/25-26" — clear the money columns instead of printing over them.
 */
const COL = {
    date: MARGIN_X,
    side: MARGIN_X + 19,
    particulars: MARGIN_X + 25,
    particularsMax: 52,
    vchType: MARGIN_X + 78,
    vchTypeMax: 24,
    /** Voucher numbers are centred in their own lane, as Tally prints them. */
    vchNoCenter: MARGIN_X + 120,
    vchNoMax: 28,
    debitRight: MARGIN_X + 158,
    creditRight: RIGHT,
};

/** Full letterhead — page 1 of each FY section. Returns the y to continue at. */
function drawFullHeader(
    doc: jsPDF,
    o: LedgerPDFOptions,
    pageNo: number,
    captionOverride?: string
): number {
    const c = o.company;
    let y = 16;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text(c.name, PAGE_W / 2, y, { align: "center" });
    y += 4.5;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    if (c.tagline) {
        doc.text(c.tagline, PAGE_W / 2, y, { align: "center" });
        y += 4;
    }
    addressLines(c).forEach((line) => {
        doc.text(line, PAGE_W / 2, y, { align: "center" });
        y += 3.8;
    });
    if (c.gstNo) {
        doc.text(`GSTIN: ${c.gstNo}`, PAGE_W / 2, y, { align: "center" });
        y += 3.8;
    }

    y += 1;
    doc.setLineWidth(0.3);
    doc.line(MARGIN_X + 28, y, RIGHT - 28, y);
    y += 6;

    // Party block
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.text((o.statement.hospitalName || "").toUpperCase(), PAGE_W / 2, y, { align: "center" });
    y += 4.5;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.text("Ledger Account", PAGE_W / 2, y, { align: "center" });
    y += 4;

    if (o.partyAddress) {
        // Long addresses wrap rather than running off the page.
        doc.splitTextToSize(o.partyAddress, CONTENT_W - 40).forEach((line: string) => {
            doc.text(line, PAGE_W / 2, y, { align: "center" });
            y += 3.8;
        });
    }
    if (o.partyGstNo) {
        doc.text(`GSTIN: ${o.partyGstNo}`, PAGE_W / 2, y, { align: "center" });
        y += 3.8;
    }
    if (o.partyEmail) {
        doc.text(o.partyEmail, PAGE_W / 2, y, { align: "center" });
        y += 3.8;
    }

    y += 3;
    doc.setFontSize(8.5);
    doc.text(captionOverride || periodCaption(o.statement.period), PAGE_W / 2, y, { align: "center" });
    y += 5;

    doc.setFontSize(8);
    doc.text(`Page ${pageNo}`, RIGHT, y, { align: "right" });
    y += 1.5;

    return y;
}

/** Condensed running header used on continuation pages. */
function drawContinuationHeader(
    doc: jsPDF,
    o: LedgerPDFOptions,
    pageNo: number,
    caption: string
): number {
    let y = 14;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text(o.company.name, MARGIN_X, y);
    y += 4.5;

    doc.setFontSize(8.5);
    doc.text((o.statement.hospitalName || "").toUpperCase(), MARGIN_X, y);
    doc.setFont("helvetica", "normal");
    doc.text("Ledger Account", MARGIN_X + 72, y);
    doc.text(`: ${caption}`, MARGIN_X + 102, y);
    doc.setFontSize(8);
    doc.text(`Page ${pageNo}`, RIGHT, y, { align: "right" });
    y += 2;

    doc.setLineWidth(0.3);
    doc.line(MARGIN_X, y, RIGHT, y);
    y += 1.5;
    return y;
}

/** Column captions plus the rules above and below them. */
function drawColumnHeader(doc: jsPDF, y: number): number {
    doc.setLineWidth(0.3);
    doc.line(MARGIN_X, y, RIGHT, y);
    y += 4.5;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.text("Date", COL.date, y);
    doc.text("Particulars", COL.particulars, y);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text("Vch Type", COL.vchType, y);
    doc.text("Vch No.", COL.vchNoCenter, y, { align: "center" });
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.text("Debit", COL.debitRight, y, { align: "right" });
    doc.text("Credit", COL.creditRight, y, { align: "right" });

    y += 1.8;
    doc.setLineWidth(0.3);
    doc.line(MARGIN_X, y, RIGHT, y);
    return y + 5;
}

interface Section {
    statement: PartyStatement;
    caption: string;
}

/**
 * Splits the requested period at financial-year boundaries, so each FY gets
 * its own opening balance, totals and closing balance — exactly how Tally
 * paginates a multi-year statement.
 */
function buildSections(o: LedgerPDFOptions): Section[] {
    const { statement } = o;
    const source = o.allTransactions;
    const { start, end } = statement.period;

    if (!source || !start || !end) return [{ statement, caption: periodCaption(statement.period) }];

    const firstFy = fyStartYear(start);
    const lastFy = fyStartYear(end);
    if (firstFy === lastFy) return [{ statement, caption: periodCaption(statement.period) }];

    let pendingStart: string | null = null;

    const makeStatement = (from: string, to: string) =>
        buildPartyStatement(source, buildPeriod("custom", from, from, to), {
            hospitalId: statement.hospitalId,
            hospitalName: statement.hospitalName,
        });

    // One candidate slice per financial year the period touches.
    const slices: { start: string; end: string }[] = [];
    for (let fy = firstFy; fy <= lastFy; fy++) {
        const b = fyBounds(fy);
        slices.push({
            start: b.start > start ? b.start : start,
            end: b.end < end ? b.end : end,
        });
    }

    // A period that merely clips the tail of a financial year — one beginning
    // on 1 March, say — yields a slice with no vouchers in it. Printing that
    // would waste a page on an opening balance and nothing else, so it is
    // absorbed into the next slice. Absorbing extends the *start* backwards,
    // which keeps the statement beginning on the date the user asked for and
    // cannot drop any row.
    const merged: { start: string; end: string }[] = [];
    for (const slice of slices) {
        const isEmpty = makeStatement(slice.start, slice.end).rows.length === 0;
        const prev = merged[merged.length - 1];

        if (isEmpty && merged.length === 0) {
            // Leading empty slice — remember its start for whatever follows.
            pendingStart = pendingStart ?? slice.start;
            continue;
        }
        if (isEmpty && prev) {
            // Trailing/interior empty slice — extend the previous one over it.
            prev.end = slice.end;
            continue;
        }
        merged.push({ start: pendingStart ?? slice.start, end: slice.end });
        pendingStart = null;
    }

    // Every slice was empty: fall back to the period as requested.
    if (merged.length === 0) {
        return [{ statement, caption: periodCaption(statement.period) }];
    }

    return merged.map((b) => ({
        statement: makeStatement(b.start, b.end),
        caption: periodCaption(statement.period),
    }));
}

export function generateLedgerPDF(o: LedgerPDFOptions): jsPDF {
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const sections = buildSections(o);
    const BOTTOM_LIMIT = 268;

    let pageNo = 0;

    sections.forEach((section, sectionIdx) => {
        const st = section.statement;
        pageNo += 1;
        if (sectionIdx > 0) doc.addPage();

        let y =
            sectionIdx === 0
                ? drawFullHeader(doc, o, pageNo, section.caption)
                : drawContinuationHeader(doc, o, pageNo, section.caption);
        y = drawColumnHeader(doc, y);

        const newPage = () => {
            doc.setFont("helvetica", "normal");
            doc.setFontSize(8);
            doc.text("continued ...", RIGHT, 285, { align: "right" });
            doc.addPage();
            pageNo += 1;
            let ny = drawContinuationHeader(doc, o, pageNo, section.caption);
            return drawColumnHeader(doc, ny);
        };

        // ── Opening Balance ──
        // The marker is the contra side, i.e. the opposite of the column the
        // figure sits in — which is why a Dr balance is labelled "Cr".
        const ob = st.openingBalance;
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.5);
        doc.text(formatTallyDate(st.period.start), COL.date, y);
        doc.setFontSize(7.5);
        doc.text(ob >= 0 ? "Cr" : "Dr", COL.side, y);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8.5);
        doc.text("Opening Balance", COL.particulars, y);
        const obAbs = Math.abs(ob);
        if (obAbs >= 0.005) {
            doc.text(
                amount(obAbs),
                ob > 0 ? COL.debitRight : COL.creditRight,
                y,
                { align: "right" }
            );
        }
        y += 6;

        // ── Vouchers ──
        doc.setFont("helvetica", "normal");
        st.rows.forEach((row) => {
            if (y > BOTTOM_LIMIT) y = newPage();

            doc.setFont("helvetica", "normal");
            doc.setFontSize(8.5);
            doc.text(formatTallyDate(row.date), COL.date, y, { align: "left" });

            doc.setFontSize(7.5);
            doc.text(row.contraSide || "", COL.side, y);

            fitText(doc, row.particulars || "", COL.particulars, y, COL.particularsMax, 8.5, "bold");
            fitText(doc, row.vchType || "", COL.vchType, y, COL.vchTypeMax, 7.5, "bold");
            fitText(doc, row.vchNo || "", COL.vchNoCenter, y, COL.vchNoMax, 7.5, "normal", "center");

            doc.setFont("helvetica", "normal");
            doc.setFontSize(8.5);
            if (row.debit) doc.text(amount(row.debit), COL.debitRight, y, { align: "right" });
            if (row.credit) doc.text(amount(row.credit), COL.creditRight, y, { align: "right" });

            y += 5.2;
        });

        if (st.rows.length === 0) {
            doc.setFont("helvetica", "italic");
            doc.setFontSize(8.5);
            doc.text("No transactions in this period.", PAGE_W / 2, y + 2, { align: "center" });
            y += 8;
        }

        if (y > BOTTOM_LIMIT - 24) y = newPage();

        // ── Totals ──
        y += 2;
        doc.setLineWidth(0.3);
        doc.line(COL.debitRight - 30, y, RIGHT, y);
        y += 4.5;
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.5);
        doc.text(amount(st.totalDebit), COL.debitRight, y, { align: "right" });
        doc.text(amount(st.totalCredit), COL.creditRight, y, { align: "right" });
        y += 5.5;

        // ── Closing Balance, printed under the lighter column ──
        const cb = st.closingBalance;
        doc.setFontSize(7.5);
        doc.text(cb >= 0 ? "Dr" : "Cr", COL.side, y);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8.5);
        doc.text("Closing Balance", COL.particulars, y);
        const cbAbs = Math.abs(cb);
        if (cbAbs >= 0.005) {
            doc.text(amount(cbAbs), cb > 0 ? COL.creditRight : COL.debitRight, y, { align: "right" });
        }
        y += 2;

        // ── Grand total: both columns foot to the same figure ──
        doc.setLineWidth(0.3);
        doc.line(COL.debitRight - 30, y, RIGHT, y);
        y += 4.5;
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8.5);
        doc.text(amount(st.grandTotal), COL.debitRight, y, { align: "right" });
        doc.text(amount(st.grandTotal), COL.creditRight, y, { align: "right" });
        y += 1.5;
        doc.setLineWidth(0.5);
        doc.line(COL.debitRight - 30, y, RIGHT, y);

        if (sectionIdx < sections.length - 1) {
            doc.setFont("helvetica", "normal");
            doc.setFontSize(8);
            doc.text("continued ...", RIGHT, 285, { align: "right" });
        }
    });

    // Footer note on the final page.
    doc.setFont("helvetica", "italic");
    doc.setFontSize(7);
    doc.setTextColor(110);
    doc.text(
        `Generated ${new Date().toLocaleString("en-GB")} · E & O.E.`,
        MARGIN_X,
        288
    );
    doc.setTextColor(0);

    return doc;
}

function fileName(o: LedgerPDFOptions): string {
    const party = (o.statement.hospitalName || "Party").replace(/[^\w]+/g, "_").toUpperCase();
    return `${party}_Ledger_${periodSlug(o.statement.period)}.pdf`;
}

export function downloadLedgerPDF(o: LedgerPDFOptions): void {
    generateLedgerPDF(o).save(fileName(o));
}

export function openLedgerPDF(o: LedgerPDFOptions): void {
    const url = generateLedgerPDF(o).output("bloburl");
    window.open(url as unknown as string, "_blank");
}

export function ledgerPDFBlobUrl(o: LedgerPDFOptions): string {
    return generateLedgerPDF(o).output("bloburl") as unknown as string;
}

/** Keeps the period type exported alongside, for callers building options. */
export type { AccountingPeriod };
