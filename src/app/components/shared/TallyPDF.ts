/**
 * TallyPDF - Tally-style ledger statement PDF generator, reusing the same
 * company header block as InvoicePDF.ts for visual consistency.
 */
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type { TallyTransaction } from "../../domain/ledgerEntry";
import { getCachedCompanyProfile } from "../../hooks/useCompanyProfile";

export interface TallyPDFOptions {
  ledgerName?: string;
  dateFrom?: string;
  dateTo?: string;
  transactions: TallyTransaction[];
}

function formatCurrency(amount: number): string {
  return amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function toDisplayDate(d: string | undefined): string {
  if (!d) return "";
  const plain = d.substring(0, 10);
  const parts = plain.split("-");
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : d;
}

export function generateTallyPDF(options: TallyPDFOptions): jsPDF {
  const { ledgerName = "Sales Ledger", dateFrom, dateTo, transactions } = options;
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  doc.setFont("times");

  const marginX = 10;
  const contentWidth = 190;

  // Company header, from the saved profile (mirrors InvoicePDF.ts)
  const company = getCachedCompanyProfile();
  doc.setFont("times", "bold");
  doc.setFontSize(18);
  doc.text(company.name, 105, 14, { align: "center" });
  doc.setFontSize(12);
  if (company.tagline) doc.text(company.tagline, 105, 19, { align: "center" });
  doc.setFont("times", "normal");
  doc.setFontSize(9);
  doc.text(
    [company.addressLine1, company.addressLine2, [company.city, company.pincode].filter(Boolean).join("-")]
      .filter(Boolean)
      .join(", "),
    105,
    24,
    { align: "center" }
  );
  doc.text(
    [
      company.email ? `Email: ${company.email}` : "",
      company.gstNo ? `GST: ${company.gstNo}` : "",
      company.phone ? `CELL: ${company.phone}` : "",
    ]
      .filter(Boolean)
      .join("  |  "),
    105,
    28,
    { align: "center" }
  );

  doc.setLineWidth(0.3);
  doc.line(marginX, 32, marginX + contentWidth, 32);

  // Ledger Info
  doc.setFont("times", "bold");
  doc.setFontSize(11);
  doc.text("Ledger Account: ", marginX, 39);
  doc.setFont("times", "normal");
  doc.text(ledgerName, marginX + 32, 39);

  doc.setFont("times", "bold");
  doc.text("Period: ", marginX, 45);
  doc.setFont("times", "normal");
  const periodStr = dateFrom || dateTo
    ? `${toDisplayDate(dateFrom) || "Beginning"}  to  ${toDisplayDate(dateTo) || "Today"}`
    : "All transactions";
  doc.text(periodStr, marginX + 32, 45);

  doc.line(marginX, 49, marginX + contentWidth, 49);

  // Transaction Table
  const tableHeaders = [["Date", "Particulars", "Vch Type", "Vch No.", "Debit", "Credit"]];
  const tableData = transactions.map((t) => [
    toDisplayDate(t.date),
    t.particulars,
    t.vchType,
    t.vchNo,
    t.debit ? formatCurrency(t.debit) : "-",
    t.credit ? formatCurrency(t.credit) : "-",
  ]);

  const totalDebit = transactions.reduce((s, t) => s + (t.debit || 0), 0);
  const totalCredit = transactions.reduce((s, t) => s + (t.credit || 0), 0);
  // Debtor ledgers close at debit - credit; a positive figure is owed to us (Dr).
  const closingBalance = totalDebit - totalCredit;

  autoTable(doc, {
    startY: 53,
    head: tableHeaders,
    body: tableData,
    theme: "grid",
    styles: { font: "times", fontSize: 9, textColor: [0, 0, 0], cellPadding: 2.5 },
    headStyles: { fillColor: [230, 230, 230], textColor: [0, 0, 0], fontStyle: "bold" },
    columnStyles: {
      0: { cellWidth: 22 },
      1: { cellWidth: 68 },
      2: { cellWidth: 28 },
      3: { cellWidth: 28, halign: "center" },
      4: { cellWidth: 22, halign: "right" },
      5: { cellWidth: 22, halign: "right" },
    },
    margin: { left: marginX, right: marginX },
    foot: [[
      "", "", "", "Total",
      formatCurrency(totalDebit),
      formatCurrency(totalCredit),
    ]],
    footStyles: { fontStyle: "bold", fillColor: [245, 245, 245], textColor: [0, 0, 0] },
  });

  // Closing Balance
  const finalY = (doc as any).lastAutoTable?.finalY || 60;
  doc.setFont("times", "bold");
  doc.setFontSize(10);
  doc.text(
    `Closing Balance: Rs. ${formatCurrency(Math.abs(closingBalance))} ${closingBalance >= 0 ? "Dr" : "Cr"}`,
    marginX + contentWidth,
    finalY + 8,
    { align: "right" }
  );

  if (transactions.length === 0) {
    doc.setFont("times", "normal");
    doc.setFontSize(10);
    doc.text("No transactions in the selected range.", 105, finalY + 8, { align: "center" });
  }

  return doc;
}

export function downloadTallyPDF(options: TallyPDFOptions): void {
  const doc = generateTallyPDF(options);
  doc.save(`Tally_Report_${new Date().toISOString().split("T")[0]}.pdf`);
}
