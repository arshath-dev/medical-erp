import { useMemo, useState } from "react";
import { Link } from "react-router";
import { motion } from "motion/react";
import {
  FileSpreadsheet, Search, TrendingUp, Wallet, Receipt, Scale,
  ArrowUpRight, AlertCircle, Loader2,
} from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import { AppButton } from "../components/shared/AppButton";
import { ShimmerLoader } from "../components/shared/ShimmerLoader";
import { PeriodSelector } from "../components/shared/PeriodSelector";
import { useTallyTransactions } from "../hooks/useTallyTransactions";
import { useHospitals } from "../hooks/useHospitals";
import { useCompanyProfile } from "../hooks/useCompanyProfile";
import { buildPartySummaries, totalSummaries, bucketMovements } from "../services/ledgerStatement";
import { exportSummaryCsv } from "../services/ledgerExport";
import {
  buildPeriod, formatTallyDate, periodSlug, type AccountingPeriod,
} from "../utils/accountingPeriod";
import { formatAmount, formatBalance, formatCompactINR, formatINR } from "../utils/currency";
import { Toaster, toast } from "sonner";

/**
 * Accounting summary across every hospital for a chosen period — opening
 * balance brought forward, the period's sales and receipts, and the closing
 * balance each party is left owing. Downloadable as a spreadsheet, and each
 * row links through to that hospital's full statement.
 */
export function AccountingPage() {
  const { transactions, loading, error } = useTallyTransactions();
  const { hospitals, loading: hospitalsLoading } = useHospitals();
  const { profile } = useCompanyProfile();

  const [period, setPeriod] = useState<AccountingPeriod>(() => buildPeriod("month"));
  const [search, setSearch] = useState("");
  const [onlyOutstanding, setOnlyOutstanding] = useState(false);
  const [exporting, setExporting] = useState(false);

  const hospitalNames = useMemo(
    () => new Map(hospitals.map((h) => [h.id, h.name])),
    [hospitals]
  );

  const summaries = useMemo(
    () => buildPartySummaries(transactions, period, hospitalNames),
    [transactions, period, hospitalNames]
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return summaries.filter((s) => {
      if (q && !s.hospitalName.toLowerCase().includes(q)) return false;
      if (onlyOutstanding && s.closingBalance < 1) return false;
      return true;
    });
  }, [summaries, search, onlyOutstanding]);

  const totals = useMemo(() => totalSummaries(visible), [visible]);
  const buckets = useMemo(() => bucketMovements(transactions, period), [transactions, period]);

  const chartData = useMemo(
    () => buckets.map((b) => ({ name: b.label, Sales: Math.round(b.sales), Receipts: Math.round(b.receipts) })),
    [buckets]
  );

  const handleExport = async () => {
    setExporting(true);
    try {
      await new Promise((r) => setTimeout(r, 50));
      exportSummaryCsv(visible, totals, period.label, periodSlug(period), profile);
      toast.success("Summary exported.");
    } catch (e) {
      toast.error((e as Error)?.message || "Export failed.");
    } finally {
      setExporting(false);
    }
  };

  if (loading || hospitalsLoading) return <div className="py-8"><ShimmerLoader /></div>;

  const cards = [
    { label: "Opening Balance", value: formatBalance(totals.openingBalance), icon: Scale, color: "text-text-secondary", bg: "bg-muted" },
    { label: "Sales (incl. GST)", value: formatINR(totals.sales), icon: TrendingUp, color: "text-info", bg: "bg-info-soft" },
    { label: "Receipts", value: formatINR(totals.receipts), icon: Receipt, color: "text-success", bg: "bg-success-soft" },
    { label: "Closing Balance", value: formatBalance(totals.closingBalance), icon: Wallet, color: "text-primary", bg: "bg-primary-tint" },
  ];

  return (
    <div className="space-y-6">
      <Toaster richColors position="top-right" />

      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <h2 className="text-text-primary">Accounting</h2>
          <p className="text-[14px] text-text-muted mt-1">
            Sales, receipts and outstanding balances per hospital — by week, month, quarter, year or custom range
          </p>
        </div>
        <AppButton variant="outline" onClick={handleExport} disabled={exporting || visible.length === 0}>
          {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
          Export Summary
        </AppButton>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-card rounded-xl border border-border p-4"
        style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}
      >
        <PeriodSelector period={period} onChange={setPeriod} />
      </motion.div>

      {error && (
        <div className="flex items-start gap-3 px-4 py-3 rounded-xl bg-destructive-soft text-destructive text-[13px]">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {cards.map((c, i) => (
          <motion.div
            key={c.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            className="bg-card rounded-xl border border-border p-5"
            style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}
          >
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-xl ${c.bg} flex items-center justify-center shrink-0`}>
                <c.icon className={`w-5 h-5 ${c.color}`} />
              </div>
              <div className="min-w-0">
                <p className="text-[13px] text-text-muted">{c.label}</p>
                <p className="text-[19px] font-semibold text-text-primary truncate" style={{ fontFamily: "var(--font-heading)" }}>
                  {c.value}
                </p>
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      {chartData.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-card rounded-xl border border-border p-6"
          style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}
        >
          <h4 className="text-text-primary mb-5">Sales vs Receipts · {period.label}</h4>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 12 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 12 }} tickFormatter={(v) => formatCompactINR(Number(v))} />
                <Tooltip
                  formatter={(v: number | string) => formatINR(Number(v))}
                  contentStyle={{ borderRadius: 12, border: "1px solid #E2E8F0", boxShadow: "0 4px 16px rgba(0,0,0,0.08)" }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Sales" fill="#2563EB" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Receipts" fill="#0EA5A4" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.div>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
          <input
            placeholder="Search hospitals..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-card text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
          />
        </div>
        <label className="flex items-center gap-2 text-[13px] text-text-secondary cursor-pointer select-none">
          <input
            type="checkbox"
            checked={onlyOutstanding}
            onChange={(e) => setOnlyOutstanding(e.target.checked)}
            className="w-4 h-4 rounded border-border accent-[var(--color-primary,#0EA5A4)] cursor-pointer"
          />
          Only hospitals with a balance due
        </label>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-card rounded-xl border border-border overflow-hidden"
        style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px]">
            <thead>
              <tr className="border-b border-border bg-muted/30">
                <th className="text-left text-[12px] text-text-muted font-medium px-5 py-3">Hospital</th>
                <th className="text-right text-[12px] text-text-muted font-medium px-3 py-3">Opening</th>
                <th className="text-right text-[12px] text-text-muted font-medium px-3 py-3">Sales</th>
                <th className="text-right text-[12px] text-text-muted font-medium px-3 py-3">Receipts</th>
                <th className="text-right text-[12px] text-text-muted font-medium px-3 py-3">Closing</th>
                <th className="text-right text-[12px] text-text-muted font-medium px-3 py-3">Invoices</th>
                <th className="text-left text-[12px] text-text-muted font-medium px-3 py-3">Last Activity</th>
                <th className="text-right text-[12px] text-text-muted font-medium px-5 py-3">Statement</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((s) => (
                <tr key={s.hospitalId} className="border-b border-border last:border-b-0 hover:bg-muted/30 transition-colors">
                  <td className="px-5 py-3.5 text-[14px] text-text-primary font-medium">{s.hospitalName}</td>
                  <td className="px-3 py-3.5 text-[13px] text-text-muted text-right whitespace-nowrap">{formatBalance(s.openingBalance)}</td>
                  <td className="px-3 py-3.5 text-[13px] text-info text-right">{s.sales ? formatAmount(s.sales) : "—"}</td>
                  <td className="px-3 py-3.5 text-[13px] text-success text-right">{s.receipts ? formatAmount(s.receipts) : "—"}</td>
                  <td className="px-3 py-3.5 text-[13px] text-text-primary font-semibold text-right whitespace-nowrap">{formatBalance(s.closingBalance)}</td>
                  <td className="px-3 py-3.5 text-[13px] text-text-secondary text-right">{s.invoiceCount || "—"}</td>
                  <td className="px-3 py-3.5 text-[13px] text-text-muted">{s.lastActivity ? formatTallyDate(s.lastActivity) : "—"}</td>
                  <td className="px-5 py-3.5 text-right">
                    <Link
                      to={`/ledger?hospital=${s.hospitalId}`}
                      className="inline-flex items-center gap-1 text-[13px] text-primary hover:underline"
                    >
                      Open <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                  </td>
                </tr>
              ))}
              {visible.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-16 text-center text-[14px] text-text-muted">
                    No ledger activity in {period.label}.
                  </td>
                </tr>
              )}
            </tbody>
            {visible.length > 0 && (
              <tfoot>
                <tr className="border-t-2 border-border bg-muted/20 font-semibold">
                  <td className="px-5 py-3 text-[13px] text-text-primary">Total · {totals.partyCount} parties</td>
                  <td className="px-3 py-3 text-[13px] text-text-primary text-right whitespace-nowrap">{formatBalance(totals.openingBalance)}</td>
                  <td className="px-3 py-3 text-[13px] text-info text-right">{formatAmount(totals.sales)}</td>
                  <td className="px-3 py-3 text-[13px] text-success text-right">{formatAmount(totals.receipts)}</td>
                  <td className="px-3 py-3 text-[13px] text-primary text-right whitespace-nowrap">{formatBalance(totals.closingBalance)}</td>
                  <td className="px-3 py-3 text-[13px] text-text-secondary text-right">{totals.invoiceCount}</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </motion.div>
    </div>
  );
}
