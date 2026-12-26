/**
 * Client-side CSV download.
 *
 * CSV rather than a real .xlsx: Excel, Google Sheets and Tally all import it,
 * and it needs no extra dependency in the bundle. A UTF-8 BOM is prefixed so
 * Excel on Windows reads the rupee sign and Indian names correctly instead of
 * showing mojibake.
 */

function escapeCell(value: unknown): string {
    if (value === null || value === undefined) return "";
    const s = String(value);
    // A leading =, +, - or @ makes Excel treat the cell as a formula; prefix
    // a quote so an imported party name can never execute anything.
    const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
    return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(rows: unknown[][]): string {
    return rows.map((r) => r.map(escapeCell).join(",")).join("\r\n");
}

export function downloadCsv(fileName: string, rows: unknown[][]): void {
    const blob = new Blob(["\uFEFF" + toCsv(rows)], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName.endsWith(".csv") ? fileName : `${fileName}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    // Revoke on the next tick — revoking synchronously can cancel the download
    // in Safari before it has started reading the blob.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
