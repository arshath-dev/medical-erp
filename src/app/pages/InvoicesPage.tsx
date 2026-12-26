import { useState, useCallback } from "react";
import { Search, Filter, Download, FileText, ExternalLink, Eye, Loader2, CheckCircle2, Ban } from "lucide-react";
import { StatusBadge } from "../components/shared/StatusBadge";
import { AppButton } from "../components/shared/AppButton";
import { InvoicePreviewModal } from "../components/shared/InvoicePreviewModal";
import { downloadInvoice, openInvoiceInNewTab } from "../components/shared/InvoicePDF";
import type { InvoiceData } from "../components/shared/InvoicePDF";
import { motion } from "motion/react";
import { useAuth } from "../context/AuthContext";
import { useInvoices, type Invoice } from "../hooks/useInvoices";
import { useCompanyProfile } from "../hooks/useCompanyProfile";
import { recordReceipt } from "../hooks/useTallyTransactions";
import { cancelOrder } from "../hooks/useOrders";
import { AppModal } from "../components/shared/AppModal";
import { AppInput } from "../components/shared/AppInput";
import { ShimmerLoader } from "../components/shared/ShimmerLoader";
import { Toaster, toast } from "sonner";
import { formatDate } from "../utils/dateFormat";
import { formatINR, formatAmount } from "../utils/currency";

const statusMap: Record<string, "success" | "warning" | "error" | "info"> = {
  Paid: "success",
  "Partially Paid": "info",
  Unpaid: "warning",
  Overdue: "error",
  Cancelled: "error",
};

export function InvoicesPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const { invoices, loading, refetch } = useInvoices(isAdmin ? undefined : user?.id);
  const { profile: companyProfile } = useCompanyProfile();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewData, setPreviewData] = useState<InvoiceData | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [selectedInvoiceForPayment, setSelectedInvoiceForPayment] = useState<Invoice | null>(null);
  const [paymentForm, setPaymentForm] = useState({
    date: new Date().toISOString().split("T")[0],
    particulars: "",
    vchType: "Receipt",
    vchNo: "",
    amount: "",
  });
  const [recordingPayment, setRecordingPayment] = useState(false);

  const statuses = ["All", "Paid", "Partially Paid", "Unpaid", "Overdue", "Cancelled"];
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const filtered = invoices.filter(
    (inv) =>
      (statusFilter === "All" || inv.status === statusFilter) &&
      ((inv.invoiceNumber || inv.id).toLowerCase().includes(search.toLowerCase()) ||
        inv.invoiceSnapshot.hospitalName.toLowerCase().includes(search.toLowerCase()))
  );

  const buildInvoiceData = (invoice: Invoice): InvoiceData => {
    return {
      // Prefer the allocated voucher number; older invoices fall back to the
      // document id until the ledger backfill assigns them one.
      invoiceNumber: invoice.invoiceNumber || invoice.id,
      invoiceDate: invoice.invoiceDate,
      dueDate: invoice.dueDate,
      status: invoice.status,
      hospitalName: invoice.invoiceSnapshot.hospitalName,
      hospitalContact: invoice.invoiceSnapshot.hospitalContact,
      hospitalPhone: invoice.invoiceSnapshot.hospitalPhone,
      hospitalAddress: invoice.invoiceSnapshot.hospitalAddress,
      hospitalGstNo: invoice.invoiceSnapshot.hospitalGstNo,
      hospitalState: invoice.invoiceSnapshot.hospitalState,
      orderId: invoice.orderId,
      employeeName: invoice.employeeName,
      products: invoice.invoiceSnapshot.items.map((i) => ({
        name: i.name,
        quantity: i.qty,
        unitPrice: i.sellingPriceSnapshot,
        unitBasePrice: i.lineBaseValue,
        unitTax: i.lineTax,
        totalPrice: i.lineRevenue,
        rate: i.sellingPriceSnapshot,
        value: i.lineBaseValue,
        gstRate: i.gstRateSnapshot,
        cgstRate: i.gstRateSnapshot != null ? i.gstRateSnapshot / 2 : undefined,
        sgstRate: i.gstRateSnapshot != null ? i.gstRateSnapshot / 2 : undefined,
        batchNo: i.batchNo,
        hsn: i.hsnCode,
        accessionNumber: i.accessionNumber,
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

  const outstandingOf = (inv: Invoice) =>
    Math.max(0, inv.invoiceSnapshot.grandTotal - (inv.amountPaid || 0));

  const openPaymentModal = (invoice: Invoice) => {
    setSelectedInvoiceForPayment(invoice);
    setPaymentForm({
      date: new Date().toISOString().split("T")[0],
      // Particulars names the bank or cash ledger the money landed in — that
      // is what prints in the hospital's statement, so default to the
      // company's bank rather than a generic sentence.
      particulars: companyProfile.bankName || "Bank",
      vchType: "Receipt",
      vchNo: "",
      amount: String(outstandingOf(invoice)),
    });
    setPaymentModalOpen(true);
  };

  const submitPayment = async () => {
    if (!selectedInvoiceForPayment || !user) return;
    if (!paymentForm.date || !paymentForm.particulars || !paymentForm.vchType) {
      toast.error("Fill in Date, Received Into, and Voucher Type.");
      return;
    }
    const amount = parseFloat(paymentForm.amount) || 0;
    if (amount <= 0) {
      toast.error("Enter the amount received.");
      return;
    }
    const outstanding = outstandingOf(selectedInvoiceForPayment);
    if (amount > outstanding) {
      toast.error(`That is more than the ${formatINR(outstanding)} still outstanding.`);
      return;
    }
    setRecordingPayment(true);
    try {
      const result = await recordReceipt(
        selectedInvoiceForPayment,
        {
          date: paymentForm.date,
          particulars: paymentForm.particulars,
          vchType: paymentForm.vchType,
          vchNo: paymentForm.vchNo,
          amount,
        },
        user.id,
        user.name
      );
      toast.success(
        result.fullySettled
          ? `Receipt ${result.vchNo} recorded — invoice fully settled.`
          : `Receipt ${result.vchNo} recorded — ${formatINR(outstanding - amount)} still outstanding.`
      );
      setPaymentModalOpen(false);
      await refetch();
    } catch (e: any) {
      toast.error(e.message || "Failed to record the receipt.");
    } finally {
      setRecordingPayment(false);
    }
  };

  const handleCancelInvoice = async (invoice: Invoice) => {
    if (!user) return;
    if (!confirm(`Cancel this invoice for ${invoice.invoiceSnapshot.hospitalName}? This also cancels the underlying order, restores stock, and reverses revenue/incentive impact. This cannot be undone.`)) return;
    setCancellingId(invoice.id);
    try {
      await cancelOrder(invoice.orderId, user.id, user.name);
      toast.success("Invoice and order cancelled.");
      await refetch();
    } catch (e: any) {
      toast.error(e.message || "Failed to cancel invoice.");
    } finally {
      setCancellingId(null);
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
                    <th className="text-left text-[13px] text-text-muted font-medium px-5 py-3">Invoice No.</th>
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
                      <td className="px-5 py-3.5 text-[13px] text-text-secondary font-mono whitespace-nowrap">
                        {inv.invoiceNumber || <span className="text-text-muted italic font-sans">not numbered</span>}
                      </td>
                      <td className="px-5 py-3.5 text-[14px] text-text-primary">{inv.invoiceSnapshot.hospitalName}</td>
                      <td className="px-5 py-3.5 text-[14px] text-text-primary font-medium text-right">₹{inv.invoiceSnapshot.grandTotal.toLocaleString("en-IN")}</td>
                      <td className="px-5 py-3.5 text-[14px] text-success font-medium text-right">₹{paid.toLocaleString("en-IN")}</td>
                      <td className="px-5 py-3.5 text-[14px] text-warning font-medium text-right">₹{balance.toLocaleString("en-IN")}</td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <StatusBadge label={inv.status} variant={statusMap[inv.status] as any} />
                          {isAdmin && inv.status !== "Paid" && inv.status !== "Cancelled" && (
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
                          {isAdmin && !(inv.amountPaid || 0) && inv.status !== "Cancelled" && (
                            <button
                              onClick={() => handleCancelInvoice(inv)}
                              disabled={cancellingId === inv.id}
                              className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-destructive-soft text-text-muted hover:text-destructive transition-colors cursor-pointer disabled:opacity-50"
                              title="Cancel Invoice"
                            >
                              {cancellingId === inv.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Ban className="w-4 h-4" />}
                            </button>
                          )}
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
                        <p className="text-[14px] text-primary font-medium">
                          {inv.invoiceNumber || "Invoice"}
                        </p>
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
                    {isAdmin && inv.status !== "Paid" && inv.status !== "Cancelled" && (
                      <AppButton variant="success" size="sm" className="flex-1" onClick={() => openPaymentModal(inv)}>
                        <CheckCircle2 className="w-3.5 h-3.5" /> Record Receipt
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

      {/* Record Receipt — posts a credit to the hospital's ledger */}
      <AppModal open={paymentModalOpen} onClose={() => !recordingPayment && setPaymentModalOpen(false)} title="Record Receipt">
        {selectedInvoiceForPayment && (() => {
          const inv = selectedInvoiceForPayment;
          const total = inv.invoiceSnapshot.grandTotal;
          const paid = inv.amountPaid || 0;
          const outstanding = outstandingOf(inv);
          const entered = parseFloat(paymentForm.amount) || 0;
          const remaining = Math.max(0, outstanding - entered);

          return (
            <div className="space-y-4">
              <div className="p-3 bg-muted/20 border border-border rounded-xl space-y-1.5">
                <div className="flex justify-between text-[13px]">
                  <span className="text-text-muted">{inv.invoiceNumber || "Invoice"} · {inv.invoiceSnapshot.hospitalName}</span>
                </div>
                <div className="flex justify-between text-[13px]">
                  <span className="text-text-muted">Invoice total</span>
                  <span className="font-medium text-text-primary">{formatINR(total)}</span>
                </div>
                {paid > 0 && (
                  <div className="flex justify-between text-[13px]">
                    <span className="text-text-muted">Already received</span>
                    <span className="font-medium text-success">{formatINR(paid)}</span>
                  </div>
                )}
                <div className="flex justify-between text-[13px] pt-1.5 border-t border-border">
                  <span className="text-text-muted">Outstanding</span>
                  <span className="font-semibold text-warning">{formatINR(outstanding)}</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[13px] text-text-secondary">Amount Received (Rs.)</label>
                  <button
                    type="button"
                    onClick={() => setPaymentForm({ ...paymentForm, amount: String(outstanding) })}
                    className="text-[12px] text-primary hover:underline cursor-pointer"
                  >
                    Full amount
                  </button>
                </div>
                <input
                  type="number"
                  min="0"
                  max={outstanding}
                  step="0.01"
                  value={paymentForm.amount}
                  onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl border border-border bg-card text-text-primary focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                />
                {entered > 0 && entered < outstanding && (
                  <p className="text-[12px] text-info">
                    Part payment — {formatAmount(remaining)} will stay outstanding and the invoice remains open.
                  </p>
                )}
                {entered > outstanding && (
                  <p className="text-[12px] text-destructive">
                    More than the outstanding balance of {formatAmount(outstanding)}.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <AppInput label="Date" type="date" value={paymentForm.date} onChange={(e) => setPaymentForm({ ...paymentForm, date: e.target.value })} />
                <AppInput label="Voucher Type" placeholder="Receipt" value={paymentForm.vchType} onChange={(e) => setPaymentForm({ ...paymentForm, vchType: e.target.value })} />
              </div>

              <AppInput
                label="Received Into (bank / cash ledger)"
                placeholder="e.g. IDBI 1619102000005623"
                value={paymentForm.particulars}
                onChange={(e) => setPaymentForm({ ...paymentForm, particulars: e.target.value })}
              />
              <p className="text-[12px] text-text-muted -mt-2">
                This is what appears in the Particulars column of the hospital's statement.
              </p>

              <AppInput
                label="Voucher No. (optional)"
                placeholder="Leave blank to auto-number"
                value={paymentForm.vchNo}
                onChange={(e) => setPaymentForm({ ...paymentForm, vchNo: e.target.value })}
              />

              <div className="flex justify-end gap-3 pt-2">
                <AppButton variant="ghost" onClick={() => setPaymentModalOpen(false)} disabled={recordingPayment}>Cancel</AppButton>
                <AppButton onClick={submitPayment} disabled={recordingPayment || entered <= 0 || entered > outstanding}>
                  {recordingPayment ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  {recordingPayment ? "Saving..." : "Record Receipt"}
                </AppButton>
              </div>
            </div>
          );
        })()}
      </AppModal>
    </div>
  );
}
