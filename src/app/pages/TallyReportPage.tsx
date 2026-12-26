import { useMemo, useState } from "react";
import { Download, Filter, Loader2 } from "lucide-react";
import { motion } from "motion/react";
import { AppButton } from "../components/shared/AppButton";
import { ShimmerLoader } from "../components/shared/ShimmerLoader";
import { useTallyTransactions } from "../hooks/useTallyTransactions";
import { downloadTallyPDF } from "../components/shared/TallyPDF";
import { formatDate } from "../utils/dateFormat";
import { formatINR as formatCurrency } from "../utils/currency";

export function TallyReportPage() {
  const { transactions, loading } = useTallyTransactions();

  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [particulars, setParticulars] = useState("");
  const [vchType, setVchType] = useState("");
  const [vchNo, setVchNo] = useState("");
  const [downloading, setDownloading] = useState(false);

  const filtered = useMemo(() => {
    return transactions.filter((t) => {
      if (dateFrom && t.date < dateFrom) return false;
      if (dateTo && t.date > dateTo) return false;
      if (particulars && !t.particulars.toLowerCase().includes(particulars.toLowerCase())) return false;
      if (vchType && !t.vchType.toLowerCase().includes(vchType.toLowerCase())) return false;
      if (vchNo && !t.vchNo.toLowerCase().includes(vchNo.toLowerCase())) return false;
      return true;
    });
  }, [transactions, dateFrom, dateTo, particulars, vchType, vchNo]);

  const totals = useMemo(() => {
    const totalDebit = filtered.reduce((s, t) => s + (t.debit || 0), 0);
    const totalCredit = filtered.reduce((s, t) => s + (t.credit || 0), 0);
    // Sales debit the party and receipts credit it, so what the hospitals
    // still owe is debit - credit. This was the wrong way round before, which
    // reported a credit balance whenever the book was actually in debit.
    return { totalDebit, totalCredit, closingBalance: totalDebit - totalCredit };
  }, [filtered]);

  const handleDownload = async () => {
    setDownloading(true);
    await new Promise((r) => setTimeout(r, 300));
    downloadTallyPDF({ dateFrom, dateTo, transactions: filtered });
    setDownloading(false);
  };

  if (loading) {
    return <div className="py-8"><ShimmerLoader /></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-text-primary">Tally Report</h2>
          <p className="text-[14px] text-text-muted mt-1">Accounting ledger of all invoice payment transactions</p>
        </div>
        <AppButton onClick={handleDownload} disabled={downloading}>
          {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
          Download PDF
        </AppButton>
      </div>

      {/* Filters */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-card rounded-xl border border-border p-4"
        style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}
      >
        <div className="flex items-center gap-2 mb-3">
          <Filter className="w-4 h-4 text-text-muted" />
          <span className="text-[13px] text-text-secondary font-medium">Filters</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3">
          <div className="space-y-1">
            <label className="text-[12px] text-text-muted">Date From</label>
            <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-border bg-card text-text-primary text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
          </div>
          <div className="space-y-1">
            <label className="text-[12px] text-text-muted">Date To</label>
            <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-border bg-card text-text-primary text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
          </div>
          <div className="space-y-1">
            <label className="text-[12px] text-text-muted">Particulars</label>
            <input placeholder="Search..." value={particulars} onChange={(e) => setParticulars(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-border bg-card text-text-primary text-[13px] placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
          </div>
          <div className="space-y-1">
            <label className="text-[12px] text-text-muted">VCH Type</label>
            <input placeholder="e.g., Receipt" value={vchType} onChange={(e) => setVchType(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-border bg-card text-text-primary text-[13px] placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
          </div>
          <div className="space-y-1">
            <label className="text-[12px] text-text-muted">VCH No.</label>
            <input placeholder="Search..." value={vchNo} onChange={(e) => setVchNo(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-border bg-card text-text-primary text-[13px] placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
          </div>
        </div>
      </motion.div>

      {/* Ledger Table */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-card rounded-xl border border-border overflow-hidden"
        style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px]">
            <thead>
              <tr className="border-b border-border bg-muted/30">
                <th className="text-left text-[13px] text-text-muted font-medium px-5 py-3">Date</th>
                <th className="text-left text-[13px] text-text-muted font-medium px-5 py-3">Particulars</th>
                <th className="text-left text-[13px] text-text-muted font-medium px-5 py-3">Vch Type</th>
                <th className="text-left text-[13px] text-text-muted font-medium px-5 py-3">Vch No.</th>
                <th className="text-right text-[13px] text-text-muted font-medium px-5 py-3">Debit</th>
                <th className="text-right text-[13px] text-text-muted font-medium px-5 py-3">Credit</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((t) => (
                <tr key={t.id} className="border-b border-border last:border-b-0 hover:bg-muted/30 transition-colors">
                  <td className="px-5 py-3 text-[14px] text-text-muted">{formatDate(t.date)}</td>
                  <td className="px-5 py-3 text-[14px] text-text-primary">{t.particulars}</td>
                  <td className="px-5 py-3 text-[14px] text-text-secondary">{t.vchType}</td>
                  <td className="px-5 py-3 text-[14px] text-text-secondary">{t.vchNo}</td>
                  <td className="px-5 py-3 text-[14px] text-text-primary text-right">{t.debit ? formatCurrency(t.debit) : "—"}</td>
                  <td className="px-5 py-3 text-[14px] text-success text-right">{t.credit ? formatCurrency(t.credit) : "—"}</td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-16 text-center text-[14px] text-text-muted">No transactions found</td>
                </tr>
              )}
            </tbody>
            {filtered.length > 0 && (
              <tfoot>
                <tr className="border-t-2 border-border bg-muted/20 font-medium">
                  <td colSpan={4} className="px-5 py-3 text-[14px] text-text-primary text-right">Total</td>
                  <td className="px-5 py-3 text-[14px] text-text-primary text-right">{formatCurrency(totals.totalDebit)}</td>
                  <td className="px-5 py-3 text-[14px] text-success text-right">{formatCurrency(totals.totalCredit)}</td>
                </tr>
                <tr className="bg-muted/20 font-semibold">
                  <td colSpan={5} className="px-5 py-3 text-[14px] text-text-primary text-right">Closing Balance</td>
                  <td className="px-5 py-3 text-[14px] text-primary text-right">{formatCurrency(Math.abs(totals.closingBalance))} {totals.closingBalance >= 0 ? "Dr" : "Cr"}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </motion.div>
    </div>
  );
}
