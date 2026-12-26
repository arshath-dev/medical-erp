/**
 * Indian financial-year helpers.
 *
 * The FY runs 1 April -> 31 March. Tally labels it "25-26" (short) or
 * "2025-26" (full), and voucher series are scoped to it: SMD/746/26-27.
 *
 * Every date in this codebase is a plain "yyyy-mm-dd" string, which sorts
 * and compares correctly lexicographically — so these helpers stay on
 * strings and never construct a Date (no timezone drift).
 */

/** Zero-indexed month the financial year starts in (3 = April). */
const FY_START_MONTH_INDEX = 3;

/** Splits "yyyy-mm-dd" (or a full ISO timestamp) into numeric parts. */
function parts(dateStr: string): { y: number; m: number; d: number } {
    const plain = (dateStr || "").substring(0, 10);
    const [y, m, d] = plain.split("-").map(Number);
    return { y: y || 0, m: m || 1, d: d || 1 };
}

/** Calendar year in which the FY containing `dateStr` begins. "2026-02-10" -> 2025 */
export function fyStartYear(dateStr: string): number {
    const { y, m } = parts(dateStr);
    // m is 1-indexed; Jan/Feb/Mar belong to the FY that began the previous April.
    return m - 1 >= FY_START_MONTH_INDEX ? y : y - 1;
}

/** Short Tally label for the FY containing `dateStr`. "2026-06-23" -> "26-27" */
export function financialYearOf(dateStr: string): string {
    return shortFyLabel(fyStartYear(dateStr));
}

/** 2025 -> "25-26" */
export function shortFyLabel(startYear: number): string {
    const a = String(startYear % 100).padStart(2, "0");
    const b = String((startYear + 1) % 100).padStart(2, "0");
    return `${a}-${b}`;
}

/** 2025 -> "2025-26" */
export function fullFyLabel(startYear: number): string {
    return `${startYear}-${String((startYear + 1) % 100).padStart(2, "0")}`;
}

/** Inclusive "yyyy-mm-dd" bounds of the FY beginning in `startYear`. */
export function fyBounds(startYear: number): { start: string; end: string } {
    return { start: `${startYear}-04-01`, end: `${startYear + 1}-03-31` };
}

/** Parses "25-26" / "2025-26" / "2025" back to the FY's start year. */
export function fyStartYearFromLabel(label: string): number {
    const head = (label || "").split("-")[0];
    const n = Number(head);
    if (!Number.isFinite(n)) return new Date().getFullYear();
    return n < 100 ? 2000 + n : n;
}

/** Short label of the FY we are in today. */
export function currentFinancialYear(): string {
    return financialYearOf(new Date().toISOString().split("T")[0]);
}

export function currentFyStartYear(): number {
    return fyStartYear(new Date().toISOString().split("T")[0]);
}

/**
 * Every FY start year from the earliest supplied date up to the current one,
 * newest first — used to populate financial-year pickers from real data.
 */
export function fyStartYearsSpanning(dates: string[]): number[] {
    const current = currentFyStartYear();
    const years = dates.filter(Boolean).map(fyStartYear).filter((y) => y > 1900);
    const earliest = years.length ? Math.min(...years, current) : current;
    const out: number[] = [];
    for (let y = current; y >= earliest; y--) out.push(y);
    return out;
}
