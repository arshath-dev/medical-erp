/**
 * InvoicePDF - Professional PDF Invoice Generator for Skandha Infix
 * Redesigned to exactly match the SKANDA-INFIX GST Invoice template.
 */
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { logoDataUri } from "../../assets/logo";
import { getCachedCompanyProfile } from "../../hooks/useCompanyProfile";
import type { CompanyProfile } from "../../config/companyProfile";

export interface InvoiceProduct {
  name: string;
  quantity: number;
  unitPrice: number; // Final selling price with GST
  unitBasePrice?: number;
  unitTax?: number;
  gstRate?: number;
  totalPrice: number;

  // Skanda-Infix Specific fields
  mfr?: string;
  pack?: string;
  batchNo?: string;
  hsn?: string;
  accessionNumber?: string;
  mrp?: number;
  sgstRate?: number;
  cgstRate?: number;
  rate?: number;
  value?: number;
}

export interface InvoiceData {
  /** Letterhead to print. Defaults to the saved company profile. */
  company?: CompanyProfile;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  status: "Paid" | "Partially Paid" | "Unpaid" | "Overdue" | "Cancelled";
  amountPaid?: number;
  paymentHistory?: { date: string, amount: number, method: string, note: string }[];

  // Hospital
  hospitalName: string;
  hospitalContact: string;
  hospitalPhone: string;
  hospitalAddress: string;
  hospitalGstNo?: string;
  hospitalState?: string;

  // Order
  orderId: string;
  employeeName: string;
  transport?: string;
  casesCount?: number;
  dcNo?: string;

  // Products
  products: InvoiceProduct[];

  // Amounts
  subtotal: number;
  taxRate?: number;
  taxAmount?: number;
  grandTotal: number;
}

function numberToWords(num: number): string {
  if (num === 0) return "Zero";
  const a = ['', 'One ', 'Two ', 'Three ', 'Four ', 'Five ', 'Six ', 'Seven ', 'Eight ', 'Nine ', 'Ten ', 'Eleven ', 'Twelve ', 'Thirteen ', 'Fourteen ', 'Fifteen ', 'Sixteen ', 'Seventeen ', 'Eighteen ', 'Nineteen '];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const numStr = Math.floor(Math.abs(num)).toString();
  if (numStr.length > 9) return 'Amount too large';

  const n = ('000000000' + numStr).slice(-9).match(/^(\d{2})(\d{2})(\d{2})(\d{1})(\d{2})$/);
  if (!n) return '';
  let str = '';
  str += (n[1] !== '00') ? (a[Number(n[1])] || b[Number(n[1][0])] + ' ' + a[Number(n[1][1])]) + 'Crore ' : '';
  str += (n[2] !== '00') ? (a[Number(n[2])] || b[Number(n[2][0])] + ' ' + a[Number(n[2][1])]) + 'Lakh ' : '';
  str += (n[3] !== '00') ? (a[Number(n[3])] || b[Number(n[3][0])] + ' ' + a[Number(n[3][1])]) + 'Thousand ' : '';
  str += (n[4] !== '00') ? (a[Number(n[4])] || b[Number(n[4][0])] + ' ' + a[Number(n[4][1])]) + 'Hundred ' : '';
  str += (n[5] !== '00') ? ((str !== '') ? 'And ' : '') + (a[Number(n[5])] || b[Number(n[5][0])] + ' ' + a[Number(n[5][1])]) : '';
  return str.trim();
}

function formatCurrency(amount: number, noSymbol = false): string {
  const val = amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return noSymbol ? val : val; // Using no symbol by default for clear tables
}

export function generateInvoicePDF(data: InvoiceData): jsPDF {
  // Letterhead comes from the saved company profile rather than being baked
  // into this file, so changing the address or GSTIN is a Settings edit.
  const company = data.company || getCachedCompanyProfile();
  const companyCityLine = [company.addressLine1, company.addressLine2, [company.city, company.pincode].filter(Boolean).join("-")]
    .filter(Boolean)
    .join(", ");

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  
  // Set default font to times for serif appearance
  doc.setFont("times");

  // Basic dimensions
  const marginX = 10;
  const contentWidth = 190; // A4 width 210 - (10 * 2)

  // 1. "GST INVOICE" at the top
  doc.setFont("times", "bold");
  doc.setFontSize(10);
  doc.text("GST INVOICE", 105, 12, { align: "center" });

  // 2. Main Outer Box (spanning y=16 to y=278)
  const topY = 16;
  const bottomY = 278;
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.3);
  doc.rect(marginX, topY, contentWidth, bottomY - topY); // 10, 16, 190, 262

  // 3. Header Section (y=16 to y=48)
  // Logo
  try {
    doc.addImage(logoDataUri, "JPEG", 12, 18, 26, 26);
  } catch {
    // Fall back silently if the image fails to embed (e.g. corrupt data URI)
  }

  // Company Name & Address
  doc.setTextColor(0, 0, 0);
  doc.setFont("times", "bold");
  doc.setFontSize(18);
  doc.text(company.name, 105, 25, { align: "center" });

  doc.setFontSize(12);
  if (company.tagline) doc.text(company.tagline, 105, 30, { align: "center" });

  doc.setFont("times", "normal");
  doc.setFontSize(9);
  doc.text(companyCityLine, 105, 35, { align: "center" });
  if (company.email) doc.text(`Email: ${company.email}`, 105, 39, { align: "center" });
  if (company.phone) doc.text(`CELL: ${company.phone}`, 105, 43, { align: "center" });

  // GST Info (Top Right)
  if (company.gstNo) doc.text(`GST: ${company.gstNo}`, 196, 23, { align: "right" });

  // Header bottom line
  doc.line(marginX, 48, 200, 48);

  // 4. Details Grid (y=48 to y=75)
  // Left Column (To Address) - ends at x=100
  doc.setFont("times", "normal");
  doc.text("To,", 12, 52);
  doc.setFont("times", "bold");
  // No placeholder party here — printing another hospital's name on a blank
  // invoice would be worse than printing nothing.
  doc.text(data.hospitalName || "", 12, 56);
  doc.text(doc.splitTextToSize(data.hospitalAddress || "", 84)[0] || "", 12, 60);
  doc.text(`GST NO: ${data.hospitalGstNo || ""}`, 12, 64);
  doc.text(`State: ${data.hospitalState || company.state || ""}`, 12, 68);

  // Grid separators
  doc.line(100, 48, 100, 75); // Vertical split

  // Right column rows
  doc.line(100, 54, 200, 54);
  doc.line(100, 60, 200, 60);
  doc.line(100, 68, 200, 68);
  doc.line(10, 75, 200, 75); // Bottom of details block

  // Right column vertical split for Row 1
  doc.line(160, 48, 160, 54); 

  // Right column text
  doc.setFont("times", "normal");
  doc.text(`InvoiceNo:`, 102, 52);
  doc.setFont("times", "bold");
  doc.text(`${data.invoiceNumber || ""}`, 120, 52);

  // Convert any yyyy-mm-dd date to dd/mm/yyyy for display
  const toDisplayDate = (d: string | undefined): string => {
    if (!d) return "";
    const plain = d.substring(0, 10);
    const parts = plain.split("-");
    return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : d;
  };

  doc.setFont("times", "normal");
  doc.text(`Date ${toDisplayDate(data.invoiceDate)}`, 180, 52, { align: "center" });


  doc.text(`Sales Man - ${data.employeeName || ""}`, 102, 58);
  
  doc.text(`Order No : ${data.orderId || ""}`, 102, 64);
  doc.text(`MAL.DC .No: ${data.dcNo || ""}`, 102, 67.5);

  doc.text(`Transport      ${data.transport || ""}`, 102, 73);
  doc.text(`No.Of.Cases.   ${data.casesCount || ""}`, 150, 73);
  doc.text(`Page No  1/1`, 180, 73);

  // 5. Bank Details Banner (y=75 to y=85)
  doc.setFont("times", "bold");
  doc.setFontSize(8);
  doc.text(company.bankName || "", 105, 79, { align: "center" });
  doc.text(
    [company.bankAccountNo ? `A/C NO: ${company.bankAccountNo}` : "", company.bankIfsc ? `IFSC CODE: ${company.bankIfsc}` : ""]
      .filter(Boolean)
      .join(", "),
    105,
    83,
    { align: "center" }
  );
  doc.line(10, 85, 200, 85);

  // 6. Products Table (y=85)
  doc.setFont("times", "normal");
  const tableHeaders = [["SN", "MFR", "Product Name", "Pack", "Batch No.", "HSN", "Accn\nNo.", "MRP", "QTY", "SGS\nT", "Rate", "CGST\n%", "Value"]];

  const tableData = data.products.map((p, i) => [
    String(i + 1),
    p.mfr || "",
    p.name,
    p.pack || "",
    p.batchNo || "",
    p.hsn || "",
    p.accessionNumber || "",
    formatCurrency(p.mrp || p.unitPrice),
    String(p.quantity),
    p.sgstRate ? `${p.sgstRate}%` : "2.5%",
    formatCurrency(p.rate || p.unitBasePrice || Math.round(p.totalPrice / 1.18)),
    p.cgstRate ? `${p.cgstRate}%` : "2.5%",
    formatCurrency(p.value || p.totalPrice)
  ]);

  autoTable(doc, {
    startY: 85,
    head: tableHeaders,
    body: tableData,
    theme: "plain",
    styles: { font: "times", fontSize: 8, textColor: [0, 0, 0], cellPadding: 2 },
    headStyles: { fontStyle: "bold", halign: "center" },
    columnStyles: {
      0: { cellWidth: 8, halign: "center" },
      1: { cellWidth: 12, halign: "center" },
      2: { cellWidth: 40 },
      3: { cellWidth: 6, halign: "center" },
      4: { cellWidth: 18, halign: "center" },
      5: { cellWidth: 16, halign: "center" },
      6: { cellWidth: 14, halign: "center" },
      7: { cellWidth: 12, halign: "right" },
      8: { cellWidth: 8, halign: "center" },
      9: { cellWidth: 10, halign: "center" },
      10: { cellWidth: 14, halign: "right" },
      11: { cellWidth: 14, halign: "center" },
      12: { cellWidth: 18, halign: "right" },
    },
    margin: { left: 10, right: 10 },
    didDrawCell: (hookData) => {
      // Draw horizontal line ONLY below the header row
      if (hookData.section === 'head' && hookData.column.index === 0) {
        doc.setDrawColor(0,0,0);
        doc.setLineWidth(0.3);
        const yLine = hookData.cell.y + hookData.cell.height;
        doc.line(10, yLine, 200, yLine);
      }
    }
  });

  // 7. Draw full-height vertical lines for table
  const colX = [10, 18, 30, 70, 76, 94, 110, 124, 136, 144, 154, 168, 182, 200];
  const tableHeaderTop = 85;
  const bottomTableLine = 240; // Fixed bottom for the table grid

  doc.setDrawColor(0,0,0);
  doc.setLineWidth(0.3);
  colX.forEach(x => {
    doc.line(x, tableHeaderTop, x, bottomTableLine);
  });
  doc.line(10, bottomTableLine, 200, bottomTableLine);

  // 8. Bottom Summaries (Row: 240 - 248)
  const summaryRowBg = 248;
  doc.line(10, summaryRowBg, 200, summaryRowBg);

  doc.setFontSize(8);
  doc.setFont("times", "bold");
  doc.text(company.bankAccountNo ? `Our Bank: ${company.bankAccountNo}` : "", 12, 245);
  doc.text([company.bankName, company.bankIfsc].filter(Boolean).join(" "), 55, 245);
  doc.text("Total", 110, 245);
  
  // Summing QTY
  const totalQty = data.products.reduce((acc, p) => acc + p.quantity, 0);
  doc.text(String(totalQty), 132, 245, { align: "center" });
  
  doc.text("Goods Value", 168, 245, { align: "right" });
  
  // Total Goods Value
  const goodsValue = data.products.reduce((acc, p) => acc + (p.value || p.totalPrice), 0);
  doc.text(formatCurrency(goodsValue), 198, 245, { align: "right" });

  // 9. Tax Summary & Signatory Block (248 to 272)
  doc.line(110, 248, 110, 272);
  doc.line(160, 248, 160, 272); // Right side separator

  // Left - Tax Breakdown
  doc.setFontSize(8);
  doc.setFont("times", "bold");
  doc.text("Value", 12, 252);
  doc.text("CGST", 26, 252);
  doc.text("Amt.", 42, 252);
  doc.text("SGS.", 54, 252);
  doc.text("Amt", 68, 252);
  doc.text("Tax Amount", 88, 252);

  doc.setFont("times", "bold");
  let taxY = 256;

  // Group ALL products by their GST rate so the totals are correct regardless
  // of item count, while the printed rows stay compact (one row per rate).
  const rateGroups = new Map<string, { val: number; cgstR: number; sgstR: number }>();
  data.products.forEach((p) => {
    const val = p.value || p.totalPrice;
    const cgstR = p.cgstRate ?? 2.5;
    const sgstR = p.sgstRate ?? 2.5;
    const key = `${cgstR}|${sgstR}`;
    const existing = rateGroups.get(key);
    if (existing) {
      existing.val += val;
    } else {
      rateGroups.set(key, { val, cgstR, sgstR });
    }
  });

  let totalTaxAmt = 0;
  Array.from(rateGroups.values()).forEach((group) => {
    const cgstAmt = group.val * (group.cgstR / 100);
    const sgstAmt = group.val * (group.sgstR / 100);
    totalTaxAmt += cgstAmt + sgstAmt;

    doc.text(formatCurrency(group.val), 12, taxY);
    doc.text(`${group.cgstR}%`, 28, taxY);
    doc.text(formatCurrency(cgstAmt), 42, taxY);
    doc.text(`${group.sgstR}%`, 56, taxY);
    doc.text(formatCurrency(sgstAmt), 68, taxY);
    doc.text(formatCurrency(cgstAmt + sgstAmt), 90, taxY);
    taxY += 4;
  });

  // Middle - Signatory
  doc.setFontSize(8);
  doc.setFont("times", "bold");
  doc.text("For", 112, 252);
  doc.text([company.name, company.tagline].filter(Boolean).join(" "), 120, 256);
  doc.setFont("times", "normal");
  doc.text("Authorised Signatory", 135, 270, { align: "center" });

  // Right - Tax Totals
  doc.setFontSize(8);
  doc.setFont("times", "bold");
  doc.text("GST Amt.", 180, 252, { align: "right" });
  doc.text("Round off(-)", 180, 256, { align: "right" });

  const finalGst = totalTaxAmt || data.taxAmount || 0;
  doc.text(formatCurrency(finalGst), 198, 252, { align: "right" });
  
  const rawTotal = goodsValue + finalGst;
  const grandTotal = Math.round(rawTotal);
  let roundOff = rawTotal - grandTotal;
  let roundStr = roundOff.toFixed(2);
  if (roundOff < 0) {
    roundOff = Math.abs(roundOff);
    roundStr = `-${roundOff.toFixed(2)}`;
  }
  doc.text(roundStr, 198, 256, { align: "right" });

  // 10. Footer Amount (272 to 278)
  doc.line(10, 272, 200, 272);
  // Bottom border was drawn at 278! doc.rect(...)

  doc.setFont("times", "bold");
  const words = numberToWords(grandTotal) + " Rupees Only";
  doc.text(words, 12, 276.5);

  // Vertical separator for Amount
  doc.line(160, 272, 160, 278);
  doc.text("Inv Am. ", 162, 276.5);
  // Add Rupee symbol pseudo approx or just Rs. if ₹ is not rendering properly
  // jsPDF doesn't render ₹ well in non-unicode fonts. Use Rs.
  doc.setFontSize(10);
  doc.text(`Rs. ${formatCurrency(grandTotal)}`, 198, 276.5, { align: "right" });

  return doc;
}

export function downloadInvoice(data: InvoiceData): void {
  const doc = generateInvoicePDF(data);
  const fileName = `Invoice_${data.invoiceNumber}_${data.hospitalName.replace(/\s+/g, "_")}.pdf`;
  doc.save(fileName);
}

export function getInvoiceBlob(data: InvoiceData): Blob {
  const doc = generateInvoicePDF(data);
  return doc.output("blob");
}

export function openInvoiceInNewTab(data: InvoiceData): void {
  // Opening blob urls directly is sometimes blocked by adblockers, but is typically fine in ERP tools.
  const doc = generateInvoicePDF(data);
  const blobUrl = doc.output("bloburl");
  window.open(blobUrl as unknown as string, "_blank");
}

export async function shareInvoice(data: InvoiceData): Promise<boolean> {
  const blob = getInvoiceBlob(data);
  const fileName = `Invoice_${data.invoiceNumber}_${data.hospitalName.replace(/\s+/g, "_")}.pdf`;

  if (navigator.share && navigator.canShare) {
    const file = new File([blob], fileName, { type: "application/pdf" });
    const shareData = { files: [file], title: `Invoice ${data.invoiceNumber}`, text: `Invoice for ${data.hospitalName}` };

    if (navigator.canShare(shareData)) {
      try {
        await navigator.share(shareData);
        return true;
      } catch {
        return false;
      }
    }
  }

  openInvoiceInNewTab(data);
  return true;
}
