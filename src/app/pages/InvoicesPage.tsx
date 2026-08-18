import { useState, useCallback } from "react";
import { Search, Filter, Download, FileText, ExternalLink, Share2, Eye, Loader2, CheckCircle2 } from "lucide-react";
import { StatusBadge } from "../components/shared/StatusBadge";
import { AppButton } from "../components/shared/AppButton";
import { InvoicePreviewModal } from "../components/shared/InvoicePreviewModal";
import { downloadInvoice, openInvoiceInNewTab } from "../components/shared/InvoicePDF";
import type { InvoiceData } from "../components/shared/InvoicePDF";
import { motion } from "motion/react";
import { useAuth } from "../context/AuthContext";
import { useInvoices, recordPayment, type Invoice } from "../hooks/useInvoices";
import { AppModal } from "../components/shared/AppModal";
import { AppInput } from "../components/shared/AppInput";
import { ShimmerLoader } from "../components/shared/ShimmerLoader";
import { Toaster, toast } from "sonner";
import { formatDate } from "../utils/dateFormat";

const statusMap: Record<string, "success" | "warning" | "error" | "info"> = {
  Paid: "success",
  "Partially Paid": "info",
  Unpaid: "warning",
  Overdue: "error",
};

export function InvoicesPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const { invoices, loading } = useInvoices(isAdmin ? undefined : user?.id);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewData, setPreviewData] = useState<InvoiceData | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [selectedInvoiceForPayment, setSelectedInvoiceForPayment] = useState<Invoice | null>(null);
  const [paymentForm, setPaymentForm] = useState({ amount: "", method: "Bank Transfer", note: "" });
  const [recordingPayment, setRecordingPayment] = useState(false);

  const statuses = ["All", "Paid", "Partially Paid", "Unpaid", "Overdue"];

  const filtered = invoices.filter(
    (inv) =>
      (statusFilter === "All" || inv.status === statusFilter) &&
      (inv.id.toLowerCase().includes(search.toLowerCase()) ||
        inv.invoiceSnapshot.hospitalName.toLowerCase().includes(search.toLowerCase()))
  );

  const buildInvoiceData = (invoice: Invoice): InvoiceData => {
    return {
      invoiceNumber: invoice.id,
      invoiceDate: invoice.invoiceDate,
      dueDate: invoice.dueDate,
      status: invoice.status,
      hospitalName: invoice.invoiceSnapshot.hospitalName,
      hospitalContact: invoice.invoiceSnapshot.hospitalContact,
      hospitalPhone: invoice.invoiceSnapshot.hospitalPhone,
      hospitalAddress: invoice.invoiceSnapshot.hospitalAddress,
      orderId: invoice.orderId,
      employeeName: invoice.employeeName,
      products: invoice.invoiceSnapshot.items.map((i) => ({
        name: i.name,
        quantity: i.qty,
        unitPrice: i.sellingPriceSnapshot,
        unitBasePrice: i.lineBaseValue,
        unitTax: i.lineTax,
        totalPrice: i.lineRevenue,
      })),
      subtotal: invoice.invoiceSnapshot.subtotal,
      taxAmount: invoice.invoiceSnapshot.taxAmount,
      grandTotal: invoice.invoiceSnapshot.grandTotal,
      amountPaid: invoice.amountPaid || 0,
      paymentHistory: invoice.paymentHistory || [],
    };
  };

  const handlePreview = useCallback((invoice: Invoice) => {
    setPreviewOpen(true);
    setPreviewData(buildInvoiceData(invoice));
  }, []);

  const handleQuickDownload = useCallback(async (invoice: Invoice) => {
    setDownloadingId(invoice.id);
    await new Promise((r) => setTimeout(r, 400));
    downloadInvoice(buildInvoiceData(invoice));
    setDownloadingId(null);
  }, []);



  const handleQuickOpen = useCallback((invoice: Invoice) => {
    openInvoiceInNewTab(buildInvoiceData(invoice));
  }, []);

  const openPaymentModal = (invoice: Invoice) => {
    setSelectedInvoiceForPayment(invoice);
    const balance = invoice.invoiceSnapshot.grandTotal - (invoice.amountPaid || 0);
    setPaymentForm({ amount: balance.toString(), method: "Bank Transfer", note: "" });
    setPaymentModalOpen(true);
  };

  const submitPayment = async () => {
    if (!selectedInvoiceForPayment) return;
    const amount = parseFloat(paymentForm.amount);
    if (isNaN(amount) || amount <= 0) {
      toast.error("Enter a valid amount.");
      return;
    }
    setRecordingPayment(true);
    try {
      await recordPayment(
        selectedInvoiceForPayment.id,
        selectedInvoiceForPayment.hospitalId,
        amount,
        paymentForm.method,
        paymentForm.note
      );
      toast.success("Payment recorded successfully!");
      setPaymentModalOpen(false);
    } catch (e: any) {
      toast.error(e.message || "Failed to record payment");
    } finally {
      setRecordingPayment(false);
    }
  };

  return (
    <div className="space-y-6">
      <Toaster richColors position="top-right" />
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-text-primary">Invoices</h2>
          <p className="text-[14px] text-text-muted mt-1">
            Generate, preview, and download professional PDF invoices
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
          <input
            placeholder="Search invoices..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-card text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-text-muted shrink-0" />
          <div className="flex gap-1.5">
            {statuses.map((s) => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1.5 rounded-lg text-[13px] whitespace-nowrap transition-colors cursor-pointer ${statusFilter === s
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-text-secondary hover:bg-border"
                  }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Invoice Table */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-card rounded-xl border border-border overflow-hidden"
        style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}
      >
        {loading ? (
          <div className="py-8"><ShimmerLoader /></div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full min-w-[800px]">
                <thead>
                  <tr className="border-b border-border bg-muted/30">

                    <th className="text-left text-[13px] text-text-muted font-medium px-5 py-3">Hospital</th>
                    <th className="text-right text-[13px] text-text-muted font-medium px-5 py-3">Total</th>
                    <th className="text-right text-[13px] text-text-muted font-medium px-5 py-3">Paid</th>
                    <th className="text-right text-[13px] text-text-muted font-medium px-5 py-3">Balance</th>
                    <th className="text-left text-[13px] text-text-muted font-medium px-5 py-3">Status</th>
                    <th className="text-left text-[13px] text-text-muted font-medium px-5 py-3">Due Date</th>
                    <th className="text-right text-[13px] text-text-muted font-medium px-5 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((inv) => {
                    const paid = inv.amountPaid || 0;
                    const balance = inv.invoiceSnapshot.grandTotal - paid;
                    return (
                    <tr
                      key={inv.id}
                      className="border-b border-border last:border-b-0 hover:bg-muted/30 transition-colors group"
                    >

                      <td className="px-5 py-3.5 text-[14px] text-text-primary">{inv.invoiceSnapshot.hospitalName}</td>
                      <td className="px-5 py-3.5 text-[14px] text-text-primary font-medium text-right">₹{inv.invoiceSnapshot.grandTotal.toLocaleString("en-IN")}</td>
                      <td className="px-5 py-3.5 text-[14px] text-success font-medium text-right">₹{paid.toLocaleString("en-IN")}</td>
                      <td className="px-5 py-3.5 text-[14px] text-warning font-medium text-right">₹{balance.toLocaleString("en-IN")}</td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <StatusBadge label={inv.status} variant={statusMap[inv.status] as any} />
                          {isAdmin && inv.status !== "Paid" && (
                            <button
                              onClick={() => openPaymentModal(inv)}
                              className="w-7 h-7 rounded-lg flex items-center justify-center bg-primary-soft hover:bg-primary text-primary hover:text-white transition-colors cursor-pointer"
                              title="Record Payment"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-[14px] text-text-muted">{formatDate(inv.dueDate)}</td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => handlePreview(inv)}
                            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-primary-soft text-text-muted hover:text-primary transition-colors cursor-pointer"
                            title="Preview Invoice"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleQuickDownload(inv)}
                            disabled={downloadingId === inv.id}
                            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-primary-soft text-text-muted hover:text-primary transition-colors cursor-pointer disabled:opacity-50"
                            title="Download PDF"
                          >
                            {downloadingId === inv.id ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Download className="w-4 h-4" />
                            )}
                          </button>
                          <button
                            onClick={() => handleQuickOpen(inv)}
                            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-primary-soft text-text-muted hover:text-primary transition-colors cursor-pointer"
                            title="Open in New Tab"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="lg:hidden divide-y divide-border">
              {filtered.map((inv) => (
                <div key={inv.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-lg bg-primary-soft flex items-center justify-center shrink-0">
                        <FileText className="w-4.5 h-4.5 text-primary" />
                      </div>
                      <div>
                        <p className="text-[14px] text-primary font-medium">Invoice</p>
                      </div>
                    </div>
                    <StatusBadge label={inv.status} variant={statusMap[inv.status]} />
                  </div>

                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-[14px] text-text-primary">{inv.invoiceSnapshot.hospitalName}</p>
                      <p className="text-[12px] text-text-muted">Due: {formatDate(inv.dueDate)}</p>
                    </div>
                    <p className="text-[15px] text-text-primary font-medium">₹{inv.invoiceSnapshot.grandTotal.toLocaleString("en-IN")}</p>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    {isAdmin && inv.status !== "Paid" && (
                      <AppButton variant="success" size="sm" className="flex-1" onClick={() => handleMarkPaid(inv)}>
                        <CheckCircle2 className="w-3.5 h-3.5" /> Mark Paid
                      </AppButton>
                    )}
                    <AppButton variant="outline" size="sm" className="flex-1" onClick={() => handlePreview(inv)}>
                      <Eye className="w-3.5 h-3.5" /> Preview
                    </AppButton>
                    <AppButton variant="outline" size="sm" onClick={() => handleQuickDownload(inv)} disabled={downloadingId === inv.id}>
                      {downloadingId === inv.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                    </AppButton>
                  </div>
                </div>
              ))}
            </div>

            {/* Empty State */}
            {filtered.length === 0 && (
              <div className="flex flex-col items-center justify-center py-16 gap-3">
                <div className="w-12 h-12 rounded-xl bg-muted flex items-center justify-center">
                  <FileText className="w-6 h-6 text-text-muted" />
                </div>
                <p className="text-[14px] text-text-muted">No invoices found</p>
              </div>
            )}
          </>
        )}
      </motion.div>

      {/* Preview Modal */}
      <InvoicePreviewModal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        invoiceData={previewData}
        loading={false}
      />

      {/* Record Payment Modal */}
      <AppModal open={paymentModalOpen} onClose={() => setPaymentModalOpen(false)} title="Record Payment">
        <div className="space-y-4">
          <div className="p-3 bg-muted/20 border border-border rounded-xl">
            <div className="flex justify-between text-[13px]">
              <span className="text-text-muted">Total Invoice Amount</span>
              <span className="font-medium text-text-primary">₹{selectedInvoiceForPayment?.invoiceSnapshot.grandTotal.toLocaleString("en-IN")}</span>
            </div>
            <div className="flex justify-between text-[13px] mt-1">
              <span className="text-text-muted">Amount Paid So Far</span>
              <span className="font-medium text-success">₹{(selectedInvoiceForPayment?.amountPaid || 0).toLocaleString("en-IN")}</span>
            </div>
            <div className="flex justify-between text-[14px] font-semibold mt-2 pt-2 border-t border-border">
              <span className="text-text-primary">Remaining Balance</span>
              <span className="text-warning">₹{((selectedInvoiceForPayment?.invoiceSnapshot.grandTotal || 0) - (selectedInvoiceForPayment?.amountPaid || 0)).toLocaleString("en-IN")}</span>
            </div>
          </div>
          
          <AppInput label="Payment Amount (₹)" placeholder="0.00" type="number" value={paymentForm.amount} onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })} />
          
          <div className="space-y-1.5">
            <label className="text-[13px] text-text-secondary">Payment Method</label>
            <select value={paymentForm.method} onChange={(e) => setPaymentForm({ ...paymentForm, method: e.target.value })} className="w-full px-4 py-2.5 rounded-xl border border-border bg-card text-text-primary focus:outline-none focus:ring-2 focus:ring-primary/20 appearance-none">
              <option>Bank Transfer</option>
              <option>UPI</option>
              <option>Cash</option>
              <option>Cheque</option>
            </select>
          </div>

          <AppInput label="Notes (Optional)" placeholder="Transaction ID, Cheque No, etc." value={paymentForm.note} onChange={(e) => setPaymentForm({ ...paymentForm, note: e.target.value })} />

          <div className="flex justify-end gap-3 pt-4">
            <AppButton variant="ghost" onClick={() => setPaymentModalOpen(false)}>Cancel</AppButton>
            <AppButton onClick={submitPayment} disabled={recordingPayment}>{recordingPayment ? "Saving..." : "Record Payment"}</AppButton>
          </div>
        </div>
      </AppModal>
    </div>
  );
}
