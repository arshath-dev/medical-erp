import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { X, Download, ExternalLink, Share2, Loader2, FileText } from "lucide-react";
import { AppButton } from "./AppButton";
import type { InvoiceData } from "./InvoicePDF";
import { generateInvoicePDF, downloadInvoice, openInvoiceInNewTab, shareInvoice } from "./InvoicePDF";

interface InvoicePreviewModalProps {
  open: boolean;
  onClose: () => void;
  invoiceData: InvoiceData | null;
  loading?: boolean;
}

export function InvoicePreviewModal({ open, onClose, invoiceData, loading = false }: InvoicePreviewModalProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [sharing, setSharing] = useState(false);
  const urlRef = useRef<string | null>(null);

  useEffect(() => {
    if (invoiceData && open) {
      try {
        const doc = generateInvoicePDF(invoiceData);
        const url = URL.createObjectURL(doc.output("blob"));
        setPreviewUrl(url);
        urlRef.current = url;
      } catch {
        setPreviewUrl(null);
      }
    }
    return () => {
      if (urlRef.current) {
        URL.revokeObjectURL(urlRef.current);
        urlRef.current = null;
      }
      setPreviewUrl(null);
    };
  }, [invoiceData, open]);

  const handleDownload = async () => {
    if (!invoiceData) return;
    setDownloading(true);
    await new Promise((r) => setTimeout(r, 400));
    downloadInvoice(invoiceData);
    setDownloading(false);
  };

  const handleShare = async () => {
    if (!invoiceData) return;
    setSharing(true);
    await shareInvoice(invoiceData);
    setSharing(false);
  };

  const handleOpenTab = () => {
    if (!invoiceData) return;
    openInvoiceInNewTab(invoiceData);
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.96 }}
            transition={{ duration: 0.25 }}
            className="relative bg-card rounded-xl border border-border shadow-2xl w-[95vw] max-w-5xl h-[90vh] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-primary-soft flex items-center justify-center">
                  <Download className="w-4 h-4 text-primary" />
                </div>
                <div>
                  <h3 className="text-text-primary">
                    Invoice Preview
                  </h3>
                  {invoiceData && (
                    <p className="text-[12px] text-text-muted mt-0.5">
                      {invoiceData.hospitalName}
                    </p>
                  )}
                </div>
              </div>
              <button
                onClick={onClose}
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-muted transition-colors cursor-pointer"
              >
                <X className="w-4 h-4 text-text-muted" />
              </button>
            </div>

            {/* Preview Area */}
            <div className="flex-1 overflow-hidden bg-muted/50 p-4 min-h-0 relative">
              {loading ? (
                <div className="flex flex-col items-center justify-center h-full gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                    <Loader2 className="w-5 h-5 text-primary animate-spin" />
                  </div>
                  <p className="text-[14px] text-text-muted">Generating invoice...</p>
                </div>
              ) : previewUrl ? (
                <div className="flex flex-col md:flex-row gap-4 h-full">
                  <div className="flex-1 min-h-0">
                    {/* Desktop Iframe Viewer */}
                    <iframe
                      src={previewUrl}
                      className="hidden md:block w-full h-full rounded-lg border border-border bg-white"
                      title="Invoice Preview"
                    />
                    {/* Mobile Fallback UI */}
                    <div className="md:hidden flex flex-col items-center justify-center h-full gap-4 text-center px-4 bg-card rounded-lg border border-border">
                      <div className="w-16 h-16 rounded-2xl bg-primary-soft flex items-center justify-center">
                        <FileText className="w-8 h-8 text-primary" />
                      </div>
                      <div>
                        <h4 className="text-text-primary font-medium text-[16px]">Ready to View</h4>
                        <p className="text-[14px] text-text-muted mt-1 max-w-xs">
                          Mobile browsers don't support inline PDF previews. Please open or download the invoice to view it.
                        </p>
                      </div>
                      <div className="flex items-center gap-3 mt-2">
                        <AppButton variant="outline" onClick={handleOpenTab}>
                          <ExternalLink className="w-4 h-4" />
                          Open PDF
                        </AppButton>
                      </div>
                    </div>
                  </div>
                  
                  {invoiceData?.paymentHistory && invoiceData.paymentHistory.length > 0 && (
                    <div className="w-full md:w-80 shrink-0 bg-card rounded-lg border border-border flex flex-col overflow-hidden">
                      <div className="p-4 border-b border-border bg-muted/20">
                        <h4 className="text-text-primary font-semibold text-[14px]">Payment History</h4>
                        <p className="text-[12px] text-text-muted">Total Paid: ₹{invoiceData.amountPaid?.toLocaleString("en-IN")}</p>
                      </div>
                      <div className="flex-1 overflow-y-auto p-4 space-y-3">
                        {invoiceData.paymentHistory.map((p, idx) => (
                          <div key={idx} className="border border-border rounded-lg p-3 space-y-1">
                            <div className="flex justify-between items-start">
                              <span className="text-[14px] font-semibold text-text-primary">₹{p.amount.toLocaleString("en-IN")}</span>
                              <span className="text-[11px] text-text-muted">{new Date(p.date).toLocaleDateString()}</span>
                            </div>
                            <div className="flex items-center gap-2 text-[12px] text-text-secondary">
                              <span className="px-1.5 py-0.5 rounded bg-muted/50 border border-border text-[10px] uppercase">{p.method}</span>
                              {p.note && <span className="truncate">{p.note}</span>}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center h-full gap-2">
                  <p className="text-[14px] text-text-muted">Unable to generate preview</p>
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex items-center justify-between px-6 py-4 border-t border-border shrink-0">
              <AppButton variant="ghost" size="sm" onClick={onClose}>
                Close
              </AppButton>
              <div className="flex items-center gap-2">
                <AppButton
                  variant="outline"
                  size="sm"
                  onClick={handleOpenTab}
                  disabled={!invoiceData || loading}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Open in Tab</span>
                </AppButton>
                <AppButton
                  variant="outline"
                  size="sm"
                  onClick={handleShare}
                  disabled={!invoiceData || sharing || loading}
                >
                  {sharing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Share2 className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden sm:inline">Share</span>
                </AppButton>
                <AppButton
                  variant="primary"
                  size="sm"
                  onClick={handleDownload}
                  disabled={!invoiceData || downloading || loading}
                >
                  {downloading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  Download PDF
                </AppButton>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
