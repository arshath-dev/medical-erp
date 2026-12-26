/**
 * Shared INR formatting. Previously each page carried its own copy of
 * formatCurrency, and they disagreed on decimals — which showed up as
 * ledger rows that didn't visibly add up to their own totals.
 */

/** "₹1,95,064" — Indian digit grouping, no paise. For dense UI tables. */
export function formatINR(amount: number): string {
    return "₹" + Math.round(amount || 0).toLocaleString("en-IN");
}

/** "1,95,064.00" — two decimals, no symbol. The accounting/PDF format. */
export function formatAmount(amount: number): string {
    return (amount || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

/** "₹1,95,064.00" — two decimals with symbol, for statement totals on screen. */
export function formatINRExact(amount: number): string {
    return "₹" + formatAmount(amount);
}

/** A ledger balance with its Dr/Cr suffix: 1950.5 -> "1,950.50 Dr". */
export function formatBalance(amount: number): string {
    const abs = Math.abs(amount || 0);
    // A zero balance is square — neither side.
    if (abs < 0.005) return "0.00";
    return `${formatAmount(abs)} ${amount > 0 ? "Dr" : "Cr"}`;
}

/** Compact lakhs/crores for chart axes: 1250000 -> "₹12.5L". */
export function formatCompactINR(amount: number): string {
    const v = amount || 0;
    if (Math.abs(v) >= 10000000) return `₹${(v / 10000000).toFixed(2)}Cr`;
    if (Math.abs(v) >= 100000) return `₹${(v / 100000).toFixed(1)}L`;
    if (Math.abs(v) >= 1000) return `₹${(v / 1000).toFixed(1)}K`;
    return `₹${Math.round(v)}`;
}
