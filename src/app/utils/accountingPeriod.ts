/**
 * Accounting period helpers — week / month / quarter / year / financial year /
 * custom, plus "all time".
 *
 * A period is a pair of inclusive "yyyy-mm-dd" bounds. Because every date in
 * the database is stored in that same format, plain string comparison is a
 * correct range test (t.date >= start && t.date <= end) with no Date parsing
 * and no timezone surprises.
 *
 * Periods are derived from an *anchor* date: "the week containing 14 Jun",
 * "the quarter containing 14 Jun". shiftPeriod() then steps the anchor one
 * whole unit backwards or forwards, which is what the prev/next arrows use.
 */
import { fyBounds, fyStartYear, fullFyLabel } from "./financialYear";

export type PeriodKind = "week" | "month" | "quarter" | "year" | "fy" | "custom" | "all";

export interface AccountingPeriod {
    kind: PeriodKind;
    /** Inclusive "yyyy-mm-dd". Empty string on "all" = unbounded. */
    start: string;
    /** Inclusive "yyyy-mm-dd". Empty string on "all" = unbounded. */
    end: string;
    /** Human label for headings and PDF subtitles, e.g. "Q2 2026-27 (Jul-Sep 2026)". */
    label: string;
    /** The date the period was derived from — kept so shiftPeriod can step it. */
    anchor: string;
}

export const PERIOD_KINDS: { value: PeriodKind; label: string }[] = [
    { value: "week", label: "Week" },
    { value: "month", label: "Month" },
    { value: "quarter", label: "Quarter" },
    { value: "year", label: "Year" },
    { value: "fy", label: "Financial Year" },
    { value: "custom", label: "Custom" },
    { value: "all", label: "All Time" },
];

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function toDateStr(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
}

/** Parses "yyyy-mm-dd" into a *local* midnight Date (never UTC — avoids off-by-one). */
export function parseDateStr(dateStr: string): Date {
    const [y, m, d] = (dateStr || "").substring(0, 10).split("-").map(Number);
    return new Date(y || 1970, (m || 1) - 1, d || 1);
}

export function today(): string {
    return toDateStr(new Date());
}

/** Monday of the week containing `d`. Indian business weeks run Mon-Sun. */
function startOfWeek(d: Date): Date {
    const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const dow = copy.getDay(); // 0 = Sunday
    const diff = dow === 0 ? -6 : 1 - dow;
    copy.setDate(copy.getDate() + diff);
    return copy;
}

function addDays(d: Date, n: number): Date {
    const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    copy.setDate(copy.getDate() + n);
    return copy;
}

/**
 * Builds the period of `kind` containing `anchor`.
 * For "custom" pass customStart/customEnd; they are used verbatim.
 */
export function buildPeriod(
    kind: PeriodKind,
    anchor: string = today(),
    customStart?: string,
    customEnd?: string
): AccountingPeriod {
    const a = parseDateStr(anchor);

    switch (kind) {
        case "week": {
            const s = startOfWeek(a);
            const e = addDays(s, 6);
            return {
                kind,
                anchor,
                start: toDateStr(s),
                end: toDateStr(e),
                label: `${s.getDate()} ${MONTHS_SHORT[s.getMonth()]} - ${e.getDate()} ${MONTHS_SHORT[e.getMonth()]} ${e.getFullYear()}`,
            };
        }

        case "month": {
            const s = new Date(a.getFullYear(), a.getMonth(), 1);
            const e = new Date(a.getFullYear(), a.getMonth() + 1, 0);
            return {
                kind,
                anchor,
                start: toDateStr(s),
                end: toDateStr(e),
                label: `${s.toLocaleDateString("en-GB", { month: "long" })} ${s.getFullYear()}`,
            };
        }

        case "quarter": {
            // Financial quarters: Q1 = Apr-Jun, Q2 = Jul-Sep, Q3 = Oct-Dec, Q4 = Jan-Mar.
            const fyStart = fyStartYear(anchor);
            const monthsSinceApril = (a.getFullYear() - fyStart) * 12 + (a.getMonth() - 3);
            const qIndex = Math.floor(monthsSinceApril / 3); // 0..3
            const s = new Date(fyStart, 3 + qIndex * 3, 1);
            const e = new Date(fyStart, 3 + qIndex * 3 + 3, 0);
            return {
                kind,
                anchor,
                start: toDateStr(s),
                end: toDateStr(e),
                label: `Q${qIndex + 1} ${fullFyLabel(fyStart)} (${MONTHS_SHORT[s.getMonth()]}-${MONTHS_SHORT[e.getMonth()]} ${e.getFullYear()})`,
            };
        }

        case "year": {
            const s = new Date(a.getFullYear(), 0, 1);
            const e = new Date(a.getFullYear(), 11, 31);
            return { kind, anchor, start: toDateStr(s), end: toDateStr(e), label: `Calendar ${a.getFullYear()}` };
        }

        case "fy": {
            const startYear = fyStartYear(anchor);
            const b = fyBounds(startYear);
            return { kind, anchor, start: b.start, end: b.end, label: `FY ${fullFyLabel(startYear)}` };
        }

        case "custom": {
            const s = customStart || anchor;
            const e = customEnd || anchor;
            // Tolerate a reversed range rather than silently returning nothing.
            const [lo, hi] = s <= e ? [s, e] : [e, s];
            return { kind, anchor, start: lo, end: hi, label: `${formatLong(lo)} to ${formatLong(hi)}` };
        }

        case "all":
        default:
            return { kind: "all", anchor, start: "", end: "", label: "All Time" };
    }
}

/** Steps a period one whole unit back (-1) or forward (+1). "custom"/"all" don't move. */
export function shiftPeriod(period: AccountingPeriod, delta: number): AccountingPeriod {
    if (period.kind === "custom" || period.kind === "all") return period;
    const a = parseDateStr(period.anchor);
    let next: Date;

    switch (period.kind) {
        case "week":
            next = addDays(a, 7 * delta);
            break;
        case "month":
            // Anchor on the 1st so stepping out of a 31-day month can't skip February.
            next = new Date(a.getFullYear(), a.getMonth() + delta, 1);
            break;
        case "quarter":
            next = new Date(a.getFullYear(), a.getMonth() + 3 * delta, 1);
            break;
        case "year":
            next = new Date(a.getFullYear() + delta, 0, 1);
            break;
        case "fy":
            next = new Date(fyStartYear(period.anchor) + delta, 3, 1);
            break;
        default:
            next = a;
    }
    return buildPeriod(period.kind, toDateStr(next));
}

/** True when `dateStr` falls inside the period (an unbounded end is open). */
export function isWithin(period: AccountingPeriod, dateStr: string): boolean {
    const d = (dateStr || "").substring(0, 10);
    if (!d) return false;
    if (period.start && d < period.start) return false;
    if (period.end && d > period.end) return false;
    return true;
}

/** "2026-07-21" -> "21 Jul 2026" */
export function formatLong(dateStr: string): string {
    if (!dateStr) return "";
    const d = parseDateStr(dateStr);
    return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}

/** Tally's own compact style: "21-Jul-26". Used in ledger rows and PDFs. */
export function formatTallyDate(dateStr: string): string {
    if (!dateStr) return "";
    const d = parseDateStr(dateStr);
    return `${d.getDate()}-${MONTHS_SHORT[d.getMonth()]}-${String(d.getFullYear()).slice(-2)}`;
}

/** Period as it appears under a statement heading: "1-Mar-25 to 4-Aug-26". */
export function periodCaption(period: AccountingPeriod): string {
    if (!period.start && !period.end) return "All transactions";
    return `${formatTallyDate(period.start) || "Beginning"} to ${formatTallyDate(period.end) || "Today"}`;
}

/** Filename-safe slug for downloads. */
export function periodSlug(period: AccountingPeriod): string {
    if (period.kind === "all") return "AllTime";
    return `${period.start}_to_${period.end}`;
}
