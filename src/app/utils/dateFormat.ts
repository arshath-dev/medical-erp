/**
 * Shared date formatting utilities for Skandha ERP.
 * All dates are stored as ISO strings (yyyy-mm-dd or full ISO).
 * Display format is dd/mm/yyyy everywhere.
 */

/** Convert "yyyy-mm-dd" or full ISO string to "dd/mm/yyyy" */
export function formatDate(dateStr: string | null | undefined): string {
    if (!dateStr) return "—";
    // Handle full ISO (e.g. 2026-04-14T10:00:00Z) and plain date (2026-04-14)
    const plain = dateStr.substring(0, 10); // "yyyy-mm-dd"
    const parts = plain.split("-");
    if (parts.length !== 3) return dateStr;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

/** Format month string "yyyy-mm" to readable "Apr 2026" */
export function formatMonth(yyyyMm: string): string {
    const date = new Date(`${yyyyMm}-01`);
    return date.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

/** Format a JS Date to "dd/mm/yyyy" */
export function formatDateObj(date: Date): string {
    const dd = String(date.getDate()).padStart(2, "0");
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const yyyy = date.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
}

/** Get today as "dd/mm/yyyy" */
export function todayFormatted(): string {
    return formatDateObj(new Date());
}
