/**
 * BILLING ARITHMETIC — the one authority for what an order is worth.
 *
 * Every rupee a hospital ever sees has to come from here: the item table on
 * the printed invoice, the GST summary beneath it, the debit posted to the
 * party ledger, and the outstanding figure the receipt screen checks a
 * payment against.
 *
 * It matters that there is exactly one of these. The invoice PDF used to
 * build its total from the per-line rounded values while the order stored a
 * total rounded from the unrounded sums. On a basket where the paise did not
 * fall kindly the two disagreed by a rupee: the hospital paid what its
 * invoice said, the ledger expected a rupee more, and the invoice sat at
 * "Partially Paid" for ever while the party statement never squared.
 *
 * The convention below is Tally's, and the printed document is what wins:
 *
 *   1. each line is rounded to the rupee, exactly as the item table shows it;
 *   2. GST is charged per rate slab, on the sum of those rounded lines —
 *      not per line, because the invoice prints one tax row per slab and
 *      that row has to be the rate times the value beside it;
 *   3. the grand total is whole rupees, and the difference is printed as
 *      "Round off" rather than being quietly absorbed.
 *
 * Keeping CGST and SGST at two decimals is deliberate. They are half of the
 * slab tax each and must stay equal for an intra-state sale; forcing them to
 * whole rupees would make them unequal on an odd total, which is the one
 * thing a GST officer will notice.
 */

export interface BillLine {
    sellingPrice: number;
    quantity: number;
    gstRate: number;
    costPrice: number;
}

export interface BillLineTotals {
    /** Taxable value, rounded to the rupee — what the item table prints. */
    value: number;
    cgst: number;
    sgst: number;
    tax: number;
    cost: number;
    profit: number;
}

export interface BillTotals {
    lines: BillLineTotals[];
    /** Sum of the rounded line values: the invoice's "Goods Value". */
    subtotal: number;
    totalCgst: number;
    totalSgst: number;
    totalTax: number;
    /** grandTotal − (subtotal + totalTax). Printed as "Round off". */
    roundOff: number;
    /** Whole rupees. What is owed, what is posted, what is printed. */
    grandTotal: number;
    totalCost: number;
    totalProfit: number;
    totalQuantity: number;
}

/** Two decimals, the most a rupee figure may carry. */
const paise = (n: number): number => Math.round(n * 100) / 100;

export function computeBill(lines: BillLine[]): BillTotals {
    const lineTotals: BillLineTotals[] = lines.map((l) => {
        const value = Math.round(l.sellingPrice * l.quantity);
        const cgst = paise(value * (l.gstRate / 200));
        const sgst = paise(value * (l.gstRate / 200));
        const cost = l.costPrice * l.quantity;
        return {
            value,
            cgst,
            sgst,
            tax: paise(cgst + sgst),
            cost: Math.round(cost),
            profit: Math.round(value - cost),
        };
    });

    const subtotal = lineTotals.reduce((s, l) => s + l.value, 0);

    // Group by slab before applying the rate, so the tax summary's one row
    // per rate is internally consistent with the figure printed next to it.
    const slabs = new Map<number, number>();
    lines.forEach((l, i) => {
        slabs.set(l.gstRate, (slabs.get(l.gstRate) || 0) + lineTotals[i].value);
    });

    let taxExact = 0;
    slabs.forEach((slabValue, rate) => {
        taxExact += slabValue * (rate / 100);
    });

    const totalCgst = paise(taxExact / 2);
    const totalSgst = paise(taxExact / 2);
    const totalTax = paise(totalCgst + totalSgst);

    const rawTotal = subtotal + totalTax;
    const grandTotal = Math.round(rawTotal);
    const roundOff = paise(grandTotal - rawTotal);

    const totalCost = lines.reduce((s, l) => s + l.costPrice * l.quantity, 0);
    const totalQuantity = lines.reduce((s, l) => s + l.quantity, 0);

    return {
        lines: lineTotals,
        subtotal,
        totalCgst,
        totalSgst,
        totalTax,
        roundOff,
        grandTotal,
        totalCost: Math.round(totalCost),
        totalProfit: Math.round(subtotal - totalCost),
        totalQuantity,
    };
}

/**
 * Re-derives the invoice total the way InvoicePDF draws it, from the stored
 * line snapshots alone. The tests assert this equals the stored grandTotal:
 * if the two ever drift apart again, the suite fails rather than a hospital
 * discovering it.
 */
export function totalAsPrinted(
    items: { lineBaseValue: number; gstRateSnapshot: number }[]
): number {
    const goodsValue = items.reduce((s, i) => s + i.lineBaseValue, 0);
    const slabs = new Map<number, number>();
    items.forEach((i) => {
        slabs.set(i.gstRateSnapshot, (slabs.get(i.gstRateSnapshot) || 0) + i.lineBaseValue);
    });
    let tax = 0;
    slabs.forEach((value, rate) => {
        tax += value * (rate / 100);
    });
    return Math.round(goodsValue + tax);
}
