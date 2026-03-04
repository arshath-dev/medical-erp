/**
 * InvoicePDF - Professional PDF Invoice Generator for Skandha Infix
 * Uses jsPDF + jspdf-autotable for clean, enterprise-grade A4 invoices.
 *
 * Why jsPDF over @react-pdf/renderer:
 * - Direct control over pixel-perfect layout positioning
 * - Better multi-page support via autotable
 * - Lightweight blob generation for download & share
 * - No React rendering overhead — pure JS generation
 */
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

// ── Brand Colors (from design system, no raw hex in business logic) ──
const COLORS = {
  primary: [14, 165, 164] as [number, number, number],       // #0EA5A4
  primaryDark: [8, 145, 178] as [number, number, number],    // #0891B2
  textPrimary: [15, 23, 42] as [number, number, number],     // #0F172A
  textSecondary: [51, 65, 85] as [number, number, number],   // #334155
  textMuted: [100, 116, 139] as [number, number, number],    // #64748B
  border: [226, 232, 240] as [number, number, number],       // #E2E8F0
  bgLight: [248, 250, 252] as [number, number, number],      // #F8FAFC
  white: [255, 255, 255] as [number, number, number],
  successBg: [220, 252, 231] as [number, number, number],    // #DCFCE7
  success: [22, 163, 74] as [number, number, number],        // #16A34A
  warningBg: [254, 243, 199] as [number, number, number],    // #FEF3C7
  warning: [217, 119, 6] as [number, number, number],        // #D97706
  errorBg: [254, 226, 226] as [number, number, number],      // #FEE2E2
  error: [220, 38, 38] as [number, number, number],          // #DC2626
  primarySoft: [240, 253, 250] as [number, number, number],  // #F0FDFA
};

export interface InvoiceProduct {
  name: string;
  quantity: number;
  unitPrice: number; // Final selling price with GST
  unitBasePrice?: number;
  unitTax?: number;
  gstRate?: number;
  totalPrice: number;
}

export interface InvoiceData {
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  status: "Paid" | "Unpaid" | "Overdue";

  // Hospital
  hospitalName: string;
  hospitalContact: string;
  hospitalPhone: string;
  hospitalAddress: string;

  // Order
  orderId: string;
  employeeName: string;

  // Products
  products: InvoiceProduct[];

  // Amounts
  subtotal: number;
  taxRate?: number;
  taxAmount?: number;
  grandTotal: number;
}

function formatCurrency(amount: number): string {
  return `₹${amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function generateInvoicePDF(data: InvoiceData): jsPDF {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 20;
  const contentWidth = pageWidth - margin * 2;
  let y = 0;

  // ── Top Brand Bar ──
  doc.setFillColor(...COLORS.primary);
  doc.rect(0, 0, pageWidth, 4, "F");

  y = 16;

  // ── Header Section ──
  // Company Name
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.setTextColor(...COLORS.primary);
  doc.text("SKANDHA INFIX", margin, y);

  // INVOICE label on right
  doc.setFontSize(28);
  doc.setTextColor(...COLORS.textMuted);
  doc.text("INVOICE", pageWidth - margin, y, { align: "right" });

  y += 8;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...COLORS.textSecondary);
  doc.text("Medical Distribution Solutions", margin, y);

  y += 5;
  doc.setFontSize(8);
  doc.setTextColor(...COLORS.textMuted);
  doc.text("Plot No. 42, Sector 18, Gurugram, Haryana 122015", margin, y);
  y += 4;
  doc.text("Phone: +91 124 456 7890  |  Email: billing@skandhainfix.com", margin, y);
  y += 4;
  doc.text("GSTIN: 06AABCS1234H1ZP  |  www.skandhainfix.com", margin, y);

  // Invoice meta on right side
  const metaX = pageWidth - margin;
  let metaY = y - 12;

  doc.setFontSize(9);
  doc.setTextColor(...COLORS.textMuted);
  doc.text("Invoice No.", metaX - 50, metaY);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...COLORS.textPrimary);
  doc.text(data.invoiceNumber, metaX, metaY, { align: "right" });

  metaY += 5;
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...COLORS.textMuted);
  doc.text("Date", metaX - 50, metaY);
  doc.setTextColor(...COLORS.textPrimary);
  doc.text(data.invoiceDate, metaX, metaY, { align: "right" });

  metaY += 5;
  doc.setTextColor(...COLORS.textMuted);
  doc.text("Due Date", metaX - 50, metaY);
  doc.setTextColor(...COLORS.textPrimary);
  doc.text(data.dueDate, metaX, metaY, { align: "right" });

  // ── Divider ──
  y += 8;
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.5);
  doc.line(margin, y, pageWidth - margin, y);

  y += 8;

  // ── Bill To & Order Info (two columns) ──
  const colWidth = contentWidth / 2;

  // Bill To box
  doc.setFillColor(...COLORS.bgLight);
  doc.roundedRect(margin, y - 2, colWidth - 5, 36, 2, 2, "F");

  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...COLORS.primary);
  doc.text("BILL TO", margin + 6, y + 4);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...COLORS.textPrimary);
  doc.text(data.hospitalName, margin + 6, y + 11);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...COLORS.textSecondary);
  doc.text(`Contact: ${data.hospitalContact}`, margin + 6, y + 17);
  doc.text(`Phone: ${data.hospitalPhone}`, margin + 6, y + 22);

  // Wrap address
  const addressLines = doc.splitTextToSize(data.hospitalAddress, colWidth - 16);
  doc.text(addressLines, margin + 6, y + 27);

  // Order Info box
  const col2X = margin + colWidth + 5;
  doc.setFillColor(...COLORS.bgLight);
  doc.roundedRect(col2X, y - 2, colWidth - 5, 36, 2, 2, "F");

  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...COLORS.primary);
  doc.text("ORDER DETAILS", col2X + 6, y + 4);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...COLORS.textMuted);
  doc.text("Order ID", col2X + 6, y + 11);
  doc.setTextColor(...COLORS.textPrimary);
  doc.setFont("helvetica", "bold");
  doc.text(data.orderId, col2X + 40, y + 11);

  doc.setFont("helvetica", "normal");
  doc.setTextColor(...COLORS.textMuted);
  doc.text("Sales Rep", col2X + 6, y + 17);
  doc.setTextColor(...COLORS.textPrimary);
  doc.text(data.employeeName, col2X + 40, y + 17);

  doc.setTextColor(...COLORS.textMuted);
  doc.text("Payment", col2X + 6, y + 23);

  // Status badge
  const statusColors = {
    Paid: { bg: COLORS.successBg, text: COLORS.success },
    Unpaid: { bg: COLORS.warningBg, text: COLORS.warning },
    Overdue: { bg: COLORS.errorBg, text: COLORS.error },
  };
  const sc = statusColors[data.status];
  const badgeX = col2X + 40;
  const badgeY = y + 20;
  const badgeText = data.status.toUpperCase();
  const badgeWidth = doc.getStringUnitWidth(badgeText) * 8 / doc.internal.scaleFactor + 6;
  doc.setFillColor(...sc.bg);
  doc.roundedRect(badgeX - 1, badgeY, badgeWidth, 5, 1.5, 1.5, "F");
  doc.setFontSize(7);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...sc.text);
  doc.text(badgeText, badgeX + 2, badgeY + 3.5);

  y += 42;

  // ── Products Table ──
  const tableHeaders = [["#", "Product Name", "Qty", "Base Value", "GST", "Total"]];
  const tableBody = data.products.map((p, i) => [
    String(i + 1),
    p.name,
    String(p.quantity),
    formatCurrency(p.unitBasePrice || Math.round(p.totalPrice / 1.18)),
    formatCurrency(p.unitTax || Math.round(p.totalPrice - (p.totalPrice / 1.18))),
    formatCurrency(p.totalPrice),
  ]);

  autoTable(doc, {
    startY: y,
    head: tableHeaders,
    body: tableBody,
    margin: { left: margin, right: margin },
    theme: "plain",
    styles: {
      fontSize: 9,
      cellPadding: { top: 4, bottom: 4, left: 6, right: 6 },
      textColor: COLORS.textPrimary,
      lineColor: COLORS.border,
      lineWidth: 0.3,
      font: "helvetica",
    },
    headStyles: {
      fillColor: COLORS.primary,
      textColor: COLORS.white,
      fontStyle: "bold",
      fontSize: 8.5,
      cellPadding: { top: 5, bottom: 5, left: 6, right: 6 },
    },
    columnStyles: {
      0: { halign: "center", cellWidth: 10 },
      1: { cellWidth: "auto" },
      2: { halign: "center", cellWidth: 15 },
      3: { halign: "right", cellWidth: 30 },
      4: { halign: "right", cellWidth: 30 },
      5: { halign: "right", cellWidth: 35 },
    },
    alternateRowStyles: {
      fillColor: COLORS.bgLight,
    },
    didDrawPage: () => {
      // Re-draw top bar on new pages
      doc.setFillColor(...COLORS.primary);
      doc.rect(0, 0, pageWidth, 4, "F");
    },
  });

  // Get the Y after the table
  y = (doc as any).lastAutoTable.finalY + 8;

  // ── Totals Section ──
  const totalsX = pageWidth - margin - 80;
  const totalsWidth = 80;

  // Subtotal
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...COLORS.textMuted);
  doc.text("Subtotal", totalsX, y);
  doc.setTextColor(...COLORS.textPrimary);
  doc.text(formatCurrency(data.subtotal), totalsX + totalsWidth, y, { align: "right" });

  // Tax
  if (data.taxRate && data.taxAmount) {
    y += 7;
    doc.setTextColor(...COLORS.textMuted);
    doc.text(`GST (${data.taxRate}%)`, totalsX, y);
    doc.setTextColor(...COLORS.textPrimary);
    doc.text(formatCurrency(data.taxAmount), totalsX + totalsWidth, y, { align: "right" });
  }

  // Divider before grand total
  y += 5;
  doc.setDrawColor(...COLORS.border);
  doc.line(totalsX, y, totalsX + totalsWidth, y);

  // Grand Total
  y += 8;
  doc.setFillColor(...COLORS.primarySoft);
  doc.roundedRect(totalsX - 4, y - 5, totalsWidth + 8, 12, 2, 2, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...COLORS.primary);
  doc.text("GRAND TOTAL", totalsX, y + 2);
  doc.text(formatCurrency(data.grandTotal), totalsX + totalsWidth, y + 2, { align: "right" });

  // ── Footer ──
  const footerY = doc.internal.pageSize.getHeight() - 40;

  // Thank you note
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.3);
  doc.line(margin, footerY - 8, pageWidth - margin, footerY - 8);

  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...COLORS.primary);
  doc.text("Thank you for your business!", margin, footerY);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...COLORS.textMuted);
  doc.text("Payment is due within 15 days. Please include the invoice number in your payment reference.", margin, footerY + 5);
  doc.text("For queries, contact billing@skandhainfix.com or call +91 124 456 7890.", margin, footerY + 10);

  // Signature section on right
  const sigX = pageWidth - margin - 50;
  doc.setDrawColor(...COLORS.textMuted);
  doc.setLineWidth(0.4);
  doc.line(sigX, footerY + 14, sigX + 50, footerY + 14);
  doc.setFontSize(8);
  doc.setTextColor(...COLORS.textSecondary);
  doc.text("Authorized Signatory", sigX + 8, footerY + 19);
  doc.setFontSize(7);
  doc.setTextColor(...COLORS.textMuted);
  doc.text("Skandha Infix Pvt. Ltd.", sigX + 9, footerY + 23);

  // Bottom brand bar
  doc.setFillColor(...COLORS.primary);
  doc.rect(0, doc.internal.pageSize.getHeight() - 4, pageWidth, 4, "F");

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

  // Fallback: open in new tab
  openInvoiceInNewTab(data);
  return true;
}
