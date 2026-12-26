/**
 * Accounting regression tests.
 *
 * The figures below are taken from a real Tally "Ledger Account" statement
 * for MUKESH ARTHRO CARE HOSPITAL (1-Mar-25 to 4-Aug-26). If a change to the
 * statement builder stops reproducing that document to the rupee, it is
 * wrong — a hospital has already been sent the original.
 *
 * Run with: npm test
 */
import {
    buildPartyStatement,
    buildPartySummaries,
    totalSummaries,
} from "../../services/ledgerStatement";
import { buildPeriod, shiftPeriod } from "../../utils/accountingPeriod";
import { financialYearOf, fyStartYear } from "../../utils/financialYear";
import { normalizeTransaction, type TallyTransaction } from "../ledgerEntry";
import { computeBill, totalAsPrinted, type BillLine } from "../billing";

let passed = 0;
let failed = 0;

function eq(name: string, got: unknown, want: unknown): void {
    const ok = JSON.stringify(got) === JSON.stringify(want);
    if (ok) {
        passed += 1;
        console.log(`  PASS  ${name}`);
    } else {
        failed += 1;
        console.log(`  FAIL  ${name}\n          got  ${JSON.stringify(got)}\n          want ${JSON.stringify(want)}`);
    }
}

function section(title: string): void {
    console.log(`\n${title}`);
}

let seq = 0;
const sale = (date: string, amt: number, rate: number, vch: string): TallyTransaction => ({
    id: `s${++seq}`, date, particulars: `State Sale @ ${rate}%`, vchType: "GST - Sale",
    vchNo: vch, debit: amt, credit: 0, entryType: "sale", contraSide: "Cr",
    hospitalId: "H1", hospitalName: "MUKESH ARTHRO CARE HOSPITAL",
    invoiceId: "", orderId: "", createdAt: date, createdBy: "", createdByName: "",
});

const receipt = (date: string, amt: number, bank: string, vch: number): TallyTransaction => ({
    id: `r${++seq}`, date, particulars: bank, vchType: "Receipt",
    vchNo: String(vch), debit: 0, credit: amt, entryType: "receipt", contraSide: "Dr",
    hospitalId: "H1", hospitalName: "MUKESH ARTHRO CARE HOSPITAL",
    invoiceId: "", orderId: "", createdAt: date, createdBy: "", createdByName: "",
});

const KOTAK = "Kotak Mahindra Bank Ltd_AC NO_3437";
const IDBI = "IDBI 1619102000005623";

const LEDGER: TallyTransaction[] = [
    // The 1,95,442 opening printed on page 1 is itself carried forward from
    // earlier books; modelled as a prior sale so the builder has to derive it.
    sale("2025-02-01", 195442, 12, "SMD/OPEN/24-25"),

    sale("2025-04-01", 6048, 12, "SMD/005/25-26"),
    sale("2025-04-15", 6048, 12, "SMD/084/25-26"),
    sale("2025-04-16", 11261, 5, "SMD/094/25-26"),
    sale("2025-04-21", 6048, 12, "SMD/125/25-26"),
    sale("2025-05-09", 3675, 5, "SMD/230/25-26"),
    sale("2025-05-28", 6048, 12, "SMD/350/25-26"),
    receipt("2025-05-31", 6048, KOTAK, 148),
    sale("2025-06-13", 6048, 12, "SMD/440/25-26"),
    sale("2025-07-02", 9072, 12, "SMD/521/25-26"),
    receipt("2025-07-04", 18144, KOTAK, 232),
    sale("2025-07-24", 6048, 12, "SMD/612/25-26"),
    sale("2025-07-25", 6048, 12, "SMD/624/25-26"),
    receipt("2025-08-06", 6048, KOTAK, 306),
    sale("2025-08-14", 15120, 12, "SMD/716/25-26"),
    receipt("2025-09-11", 6048, KOTAK, 396),
    receipt("2025-09-29", 21168, IDBI, 431),
    sale("2025-10-09", 8505, 5, "SMD/960/25-26"),
    receipt("2025-10-22", 15120, IDBI, 478),
    sale("2025-11-05", 8505, 5, "SMD/1096/25-26"),
    sale("2025-12-12", 8505, 5, "SMD/1273/25-26"),
    receipt("2025-12-24", 8505, IDBI, 612),
    receipt("2025-12-29", 14936, IDBI, 620),
    receipt("2026-01-22", 8505, IDBI, 660),
    sale("2026-01-29", 8505, 5, "SMD/1484/25-26"),
    receipt("2026-02-25", 8505, IDBI, 752),
    sale("2026-03-06", 5670, 5, "SMD/1647/25-26"),
    receipt("2026-03-29", 8505, IDBI, 833),

    // Page 2 — financial year 2026-27
    receipt("2026-05-29", 5670, IDBI, 122),
    sale("2026-06-16", 7980, 5, "SMD/446/26-27"),
    sale("2026-06-23", 62916, 5, "SMD/482/26-27"),
    sale("2026-06-24", 5670, 5, "SMD/497/26-27"),
    sale("2026-06-25", 119318, 5, "SMD/502/26-27"),
    sale("2026-07-16", 8505, 5, "SMD/633/26-27"),
    sale("2026-07-21", 85062, 5, "SMD/664/26-27"),
    receipt("2026-07-22", 195442, KOTAK, 244),
    sale("2026-07-24", 120222, 5, "SMD/693/26-27"),
];

const META = { hospitalId: "H1", hospitalName: "MUKESH ARTHRO CARE HOSPITAL" };
const range = (from: string, to: string) => buildPeriod("custom", from, from, to);

export function run(): number {
    passed = 0;
    failed = 0;

    section("Financial year (Apr-Mar)");
    eq("16-Jun-2026 is FY 26-27", financialYearOf("2026-06-16"), "26-27");
    eq("10-Feb-2026 is FY 25-26", financialYearOf("2026-02-10"), "25-26");
    eq("1-Apr-2025 opens FY 25-26", financialYearOf("2025-04-01"), "25-26");
    eq("31-Mar-2026 closes FY 25-26", financialYearOf("2026-03-31"), "25-26");
    eq("29-Mar-26 belongs to FY starting 2025", fyStartYear("2026-03-29"), 2025);

    section("Period bounds");
    const q1 = buildPeriod("quarter", "2026-06-23");
    eq("Q1 FY26-27 is Apr-Jun", [q1.start, q1.end], ["2026-04-01", "2026-06-30"]);
    const q4 = buildPeriod("quarter", "2026-02-15");
    eq("Q4 FY25-26 is Jan-Mar", [q4.start, q4.end], ["2026-01-01", "2026-03-31"]);
    const week = buildPeriod("week", "2026-07-22");
    eq("week runs Mon-Sun", [week.start, week.end], ["2026-07-20", "2026-07-26"]);
    const fy = buildPeriod("fy", "2026-07-24");
    eq("FY period is Apr-Mar", [fy.start, fy.end], ["2026-04-01", "2027-03-31"]);
    eq("February ends on the 28th in 2026", buildPeriod("month", "2026-02-10").end, "2026-02-28");
    eq(
        "stepping back from 31 Mar lands in February",
        shiftPeriod(buildPeriod("month", "2026-03-31"), -1).start,
        "2026-02-01"
    );
    eq("custom range tolerates reversed dates", [range("2026-03-31", "2026-01-01").start, range("2026-03-31", "2026-01-01").end], ["2026-01-01", "2026-03-31"]);

    section("Statement page 1 (1-Mar-25 to 31-Mar-26)");
    const p1 = buildPartyStatement(LEDGER, range("2025-03-01", "2026-03-31"), META);
    eq("opening balance", p1.openingBalance, 195442);
    eq("total debit includes opening", p1.totalDebit, 316596);
    eq("total credit", p1.totalCredit, 121532);
    eq("closing balance is Dr", p1.closingBalance, 195064);
    eq("both columns foot to the grand total", p1.grandTotal, 316596);

    section("Statement page 2 (1-Apr-26 to 4-Aug-26)");
    const p2 = buildPartyStatement(LEDGER, range("2026-04-01", "2026-08-04"), META);
    eq("opening equals page 1 closing", p2.openingBalance, 195064);
    eq("total debit", p2.totalDebit, 604737);
    eq("total credit", p2.totalCredit, 201112);
    eq("closing balance", p2.closingBalance, 403625);
    eq("grand total", p2.grandTotal, 604737);
    eq("period sales", p2.periodSales, 409673);
    eq("period receipts", p2.periodReceipts, 201112);
    eq("running balance ends at closing", p2.rows[p2.rows.length - 1].runningBalance, 403625);

    section("Legacy rows written before entryType existed");
    const legacy = normalizeTransaction({
        id: "L1", date: "2025-05-31", particulars: "Cash", vchType: "Receipt", vchNo: "9",
        debit: 0, credit: 6048, hospitalId: "H1", invoiceId: "", orderId: "",
        createdAt: "", createdBy: "", createdByName: "",
    });
    eq("inferred as a receipt", legacy.entryType, "receipt");
    eq("contra side derived from the amount column", legacy.contraSide, "Dr");
    eq("financial year filled in", legacy.financialYear, "25-26");

    section("Multi-party summary");
    const other = LEDGER.slice(1, 4).map((t, i) => ({
        ...t, id: `o${i}`, hospitalId: "H2", hospitalName: "CITY ORTHO",
    }));
    const summaries = buildPartySummaries(
        [...LEDGER, ...other],
        range("2026-04-01", "2026-08-04"),
        new Map([["H1", "MUKESH ARTHRO CARE HOSPITAL"], ["H2", "CITY ORTHO"]])
    );
    eq("both parties listed", summaries.length, 2);
    eq("sorted by closing balance, largest first", summaries[0].hospitalId, "H1");
    eq("a dormant party still carries its balance forward", summaries[1].closingBalance, 23357);
    eq("totals add up", totalSummaries(summaries).closingBalance, 403625 + 23357);

    section("Billing arithmetic — the invoice and the ledger must agree");

    // The exact basket that used to break: three lines whose taxable value
    // carries paise, so rounding the sum and summing the roundings diverge.
    const awkward: BillLine[] = [
        { sellingPrice: 100.4, quantity: 1, gstRate: 12, costPrice: 60 },
        { sellingPrice: 100.4, quantity: 1, gstRate: 12, costPrice: 60 },
        { sellingPrice: 100.4, quantity: 1, gstRate: 12, costPrice: 60 },
    ];
    const awkwardBill = computeBill(awkward);
    eq("goods value is the sum of the printed lines", awkwardBill.subtotal, 300);
    eq("grand total is whole rupees", awkwardBill.grandTotal, 336);
    eq(
        "ledger debit equals the printed invoice total",
        awkwardBill.grandTotal,
        totalAsPrinted(awkward.map((l, i) => ({
            lineBaseValue: awkwardBill.lines[i].value,
            gstRateSnapshot: l.gstRate,
        })))
    );

    // Mixed slabs: the tax summary prints one row per rate, so the tax has to
    // be the rate times the value printed beside it.
    const mixed: BillLine[] = [
        { sellingPrice: 1250.5, quantity: 3, gstRate: 12, costPrice: 800 },
        { sellingPrice: 499.99, quantity: 7, gstRate: 5, costPrice: 300 },
        { sellingPrice: 75.25, quantity: 11, gstRate: 18, costPrice: 40 },
    ];
    const mixedBill = computeBill(mixed);
    eq(
        "mixed slabs still foot to the printed total",
        mixedBill.grandTotal,
        totalAsPrinted(mixed.map((l, i) => ({
            lineBaseValue: mixedBill.lines[i].value,
            gstRateSnapshot: l.gstRate,
        })))
    );
    eq("CGST and SGST stay equal", mixedBill.totalCgst, mixedBill.totalSgst);
    eq(
        "subtotal + tax + round-off is the grand total",
        Math.round((mixedBill.subtotal + mixedBill.totalTax + mixedBill.roundOff) * 100) / 100,
        mixedBill.grandTotal
    );

    // Sweep a wide range of baskets rather than trusting two hand-picked ones.
    let drift = 0;
    for (let n = 1; n <= 6; n += 1) {
        for (let p = 0; p < 100; p += 1) {
            for (const rate of [5, 12, 18]) {
                const basket: BillLine[] = Array.from({ length: n }, () => ({
                    sellingPrice: 100 + p / 100,
                    quantity: 3,
                    gstRate: rate,
                    costPrice: 50,
                }));
                const b = computeBill(basket);
                const printed = totalAsPrinted(
                    basket.map((l, i) => ({
                        lineBaseValue: b.lines[i].value,
                        gstRateSnapshot: l.gstRate,
                    }))
                );
                if (b.grandTotal !== printed) drift += 1;
            }
        }
    }
    eq("1800 baskets, no drift between ledger and invoice", drift, 0);

    eq("an empty basket is free, not NaN", computeBill([]).grandTotal, 0);
    eq("round-off never exceeds half a rupee", mixedBill.roundOff <= 0.5 && mixedBill.roundOff >= -0.5, true);

    console.log(`\n${passed} passed, ${failed} failed\n`);
    return failed;
}
