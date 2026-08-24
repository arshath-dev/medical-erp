/**
 * Shared date-range helpers for dashboard period filtering.
 * Ranges are plain "yyyy-mm-dd" strings, which compare correctly with
 * lexicographic string comparison against Order.date.
 */

export type PeriodFilterKind = "current" | "previous" | "specific" | "custom";

function toDateStr(d: Date): string {
    return d.toISOString().split("T")[0];
}

function firstOfMonth(year: number, month: number): Date {
    return new Date(year, month, 1);
}

function lastOfMonth(year: number, month: number): Date {
    return new Date(year, month + 1, 0);
}

export interface PeriodRange {
    start: string; // yyyy-mm-dd, inclusive
    end: string; // yyyy-mm-dd, inclusive
    label: string;
}

/**
 * @param specificMonth "yyyy-mm" — required when kind === "specific"
 * @param customStart "yyyy-mm-dd" — required when kind === "custom"
 * @param customEnd "yyyy-mm-dd" — required when kind === "custom"
 */
export function getPeriodRange(
    kind: PeriodFilterKind,
    specificMonth?: string,
    customStart?: string,
    customEnd?: string
): PeriodRange {
    const now = new Date();

    if (kind === "previous") {
        const year = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
        const month = now.getMonth() === 0 ? 11 : now.getMonth() - 1;
        const start = firstOfMonth(year, month);
        const end = lastOfMonth(year, month);
        return { start: toDateStr(start), end: toDateStr(end), label: start.toLocaleDateString("en-US", { month: "long", year: "numeric" }) };
    }

    if (kind === "specific" && specificMonth) {
        const [y, m] = specificMonth.split("-").map(Number);
        const start = firstOfMonth(y, m - 1);
        const end = lastOfMonth(y, m - 1);
        return { start: toDateStr(start), end: toDateStr(end), label: start.toLocaleDateString("en-US", { month: "long", year: "numeric" }) };
    }

    if (kind === "custom" && customStart && customEnd) {
        return { start: customStart, end: customEnd, label: `${customStart} to ${customEnd}` };
    }

    // "current" (and fallback)
    const start = firstOfMonth(now.getFullYear(), now.getMonth());
    return { start: toDateStr(start), end: toDateStr(now), label: start.toLocaleDateString("en-US", { month: "long", year: "numeric" }) };
}
