/**
 * Ledger domain model — pure, with no Firestore or React imports.
 *
 * Keeping the accounting rules here (rather than inside the data hook that
 * used to hold them) means they can be reasoned about and tested on their
 * own; everything in this file is a plain function of its arguments.
 *
 * ── LEDGER CONVENTION ────────────────────────────────────────────────────
 * Each hospital is a sundry debtor in our books. In that account:
 *
 *   a SALE     debits  the hospital (they now owe us more)
 *   a RECEIPT  credits the hospital (they owe us less)
 *   balance    = sum(debit) - sum(credit);  positive => "Dr" (owed to us)
 *
 * `particulars` holds the *contra* ledger — the other side of the entry —
 * exactly as Tally prints it, and `contraSide` is the Dr/Cr marker shown
 * before it. So a sale reads "Cr  State Sale @ 12%" (the sales ledger was
 * credited) and a receipt reads "Dr  IDBI 1619102000005623" (the bank was
 * debited). That is why the marker looks inverted next to the amount column.
 * ─────────────────────────────────────────────────────────────────────────
 */
import { financialYearOf } from "../utils/financialYear";

export type LedgerEntryType = "sale" | "receipt" | "reversal" | "adjustment" | "opening";

export interface TallyTransaction {
    id: string;
    date: string;
    /** The contra ledger name, e.g. "State Sale @ 12%" or "IDBI 1619102000005623". */
    particulars: string;
    vchType: string;
    vchNo: string;
    debit: number;
    credit: number;
    invoiceId: string;
    hospitalId: string;
    orderId: string;
    createdAt: string;
    createdBy: string;
    createdByName: string;

    // ── Added by the ledger rework; absent on rows written by earlier versions,
    //    which normalizeTransaction() backfills in memory (never on disk).
    entryType?: LedgerEntryType;
    contraSide?: "Dr" | "Cr";
    hospitalName?: string;
    financialYear?: string;
    narration?: string;
    /** Set on an entry that has been reversed, and on the reversing entry. */
    reversalOf?: string;
    reversedBy?: string;
}

export type NormalizedTransaction = TallyTransaction & {
    entryType: LedgerEntryType;
    contraSide: "Dr" | "Cr";
    financialYear: string;
    debit: number;
    credit: number;
};

/**
 * Fills in the fields older rows predate, so every consumer can rely on
 * entryType/contraSide being present. Rows written before the sale ledger
 * existed were always receipts recorded from the "Mark Paid" dialog.
 */
export function normalizeTransaction(t: TallyTransaction): NormalizedTransaction {
    const debit = t.debit || 0;
    const credit = t.credit || 0;

    let entryType = t.entryType;
    if (!entryType) {
        const vch = (t.vchType || "").toLowerCase();
        if (vch.includes("sale")) entryType = "sale";
        else if (vch.includes("credit note") || vch.includes("cancel")) entryType = "reversal";
        else entryType = "receipt";
    }

    // Sales sit in the debit column with the sales ledger credited; receipts
    // the other way round. Where a legacy row contradicts its own type, trust
    // the amounts — those are what the balance is built from.
    let contraSide = t.contraSide;
    if (!contraSide) contraSide = debit > credit ? "Cr" : "Dr";

    return {
        ...t,
        debit,
        credit,
        entryType,
        contraSide,
        financialYear: t.financialYear || financialYearOf(t.date),
    };
}

/** Net effect of one row on the party balance. Positive = they owe more. */
export function entryDelta(t: TallyTransaction): number {
    return (t.debit || 0) - (t.credit || 0);
}

/**
 * Builds the "State Sale @ 12%" contra-ledger name from the GST rates on an
 * invoice. Mixed-rate invoices get one combined line rather than being split,
 * so a ledger row always ties exactly to one invoice total.
 */
export function salesLedgerName(gstRates: number[]): string {
    const distinct = Array.from(new Set(gstRates.filter((r) => Number.isFinite(r))));
    if (distinct.length === 0) return "State Sale";
    if (distinct.length === 1) return `State Sale @ ${distinct[0]}%`;
    return "State Sale (Mixed GST)";
}
