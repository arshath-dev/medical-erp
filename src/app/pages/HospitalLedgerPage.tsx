import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { motion } from "motion/react";
import { Download, FileSpreadsheet, Printer, Building2, Loader2, AlertCircle } from "lucide-react";
import { AppButton } from "../components/shared/AppButton";
import { ShimmerLoader } from "../components/shared/ShimmerLoader";
import { PeriodSelector } from "../components/shared/PeriodSelector";
import { useHospitals } from "../hooks/useHospitals";
import { fetchHospitalLedger } from "../hooks/useTallyTransactions";
import type { TallyTransaction } from "../domain/ledgerEntry";
import { buildPartyStatement } from "../services/ledgerStatement";
import { exportStatementCsv } from "../services/ledgerExport";
import { downloadLedgerPDF, openLedgerPDF } from "../components/shared/LedgerPDF";
import { useCompanyProfile } from "../hooks/useCompanyProfile";
import { buildPeriod, formatTallyDate, periodCaption, type AccountingPeriod } from "../utils/accountingPeriod";
import { formatAmount, formatBalance } from "../utils/currency";
import { Toaster, toast } from "sonner";

/**
 * A single hospital's account — the on-screen twin of the Tally "Ledger
 * Account" statement, with the same opening balance, voucher rows, totals
 * and closing balance, over any week/month/quarter/year/custom range.
 */
export function HospitalLedgerPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { hospitals, loading: hospitalsLoading } = useHospitals();
  const { profile } = useCompanyProfile();

  const [hospitalId, setHospitalId] = useState(searchParams.get("hospital") || "");
  const [period, setPeriod] = useState<AccountingPeriod>(() => buildPeriod("fy"));
  const [entries, setEntries] = useState<TallyTransaction[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // Default to the first hospital so the page is never blank on arrival.
  useEffect(() => {
    if (!hospitalId && hospitals.length) setHospitalId(hospitals[0].id);
  }, [hospitals, hospitalId]);

  // Keep the selection in the URL so a statement can be bookmarked or shared.
  useEffect(() => {
    if (hospitalId && searchParams.get("hospital") !== hospitalId) {
      setSearchParams({ hospital: hospitalId }, { replace: true });
    }
  }, [hospitalId, searchParams, setSearchParams]);

  useEffect(() => {
    if (!hospitalId) return;
    let alive = true;
    setLoading(true);
    setError(null);
    fetchHospitalLedger(hospitalId)
      .then((rows) => { if (alive) setEntries(rows); })
      .catch((e) => { if (alive) setError(e?.message || "Could not load this ledger."); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [hospitalId]);

  const hospital = hospitals.find((h) => h.id === hospitalId);

  const statement = useMemo(
    () =>
      buildPartyStatement(entries, period, {
        hospitalId,
        hospitalName: hospital?.name || "",
      }),
    [entries, period, hospitalId, hospital?.name]
  );

  const pdfOptions = () => ({
    company: profile,
    statement,
    allTransactions: entries,
    partyAddress: [hospital?.address, hospital?.city].filter(Boolean).join(", "),
    partyEmail: (hospital as unknown as { email?: string })?.email || "",
    partyGstNo: (hospital as unknown as { gstNo?: string })?.gstNo || "",
  });

  const withBusy = async (key: string, fn: () => void) => {
    setBusy(key);
    try {
      // Yield a frame so the spinner paints before jsPDF blocks the thread.
      await new Promise((r) => setTimeout(r, 50));
      fn();
    } catch (e) {
      toast.error((e as Error)?.message || "Export failed.");
    } finally {
      setBusy(null);
    }
  };

  if (hospitalsLoading) return <div className="py-8"><ShimmerLoader /></div>;

  return (
    <div className="space-y-6">
      <Toaster richColors position="top-right" />

      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <h2 className="text-text-primary">Hospital Ledger</h2>
          <p className="text-[14px] text-text-muted mt-1">
            Party statement with opening and closing balances — the same format sent to hospitals
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <AppButton variant="outline" onClick={() => withBusy("csv", () => exportStatementCsv(statement, profile))} disabled={!!busy || !hospitalId}>
            {busy === "csv" ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
            Excel / CSV
          </AppButton>
          <AppButton variant="outline" onClick={() => withBusy("open", () => openLedgerPDF(pdfOptions()))} disabled={!!busy || !hospitalId}>
            {busy === "open" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
            Print
          </AppButton>
          <AppButton onClick={() => withBusy("pdf", () => downloadLedgerPDF(pdfOptions()))} disabled={!!busy || !hospitalId}>
            {busy === "pdf" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            Download PDF
          </AppButton>
        </div>
      </div>

      {/* Party + period controls */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-card rounded-xl border border-border p-4 space-y-4"
        style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}
      >
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1 min-w-[240px] flex-1 max-w-sm">
            <label className="text-[12px] text-text-muted flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5" /> Hospital
            </label>
            <select
              value={hospitalId}
              onChange={(e) => setHospitalId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-border bg-card text-text-primary text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
            >
              {hospitals.length === 0 && <option value="">No hospitals yet</option>}
              {hospitals.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}{h.status === "Inactive" ? " (inactive)" : ""}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="border-t border-border pt-4">
          <PeriodSelector period={period} onChange={setPeriod} />
        </div>
      </motion.div>

      {error && (
        <div className="flex items-start gap-3 px-4 py-3 rounded-xl bg-destructive-soft text-destructive text-[13px]">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Balance summary */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          { label: "Opening Balance", value: formatBalance(statement.openingBalance), tone: "text-text-primary" },
          { label: "Sales this period", value: formatAmount(statement.periodSales), tone: "text-info" },
          { label: "Receipts this period", value: formatAmount(statement.periodReceipts), tone: "text-success" },
          { label: "Closing Balance", value: formatBalance(statement.closingBalance), tone: "text-primary" },
        ].map((c) => (
          <div key={c.label} className="bg-card rounded-xl border border-border p-4" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
            <p className="text-[12px] text-text-muted">{c.label}</p>
            <p className={`text-[18px] font-semibold mt-1 ${c.tone}`} style={{ fontFamily: "var(--font-heading)" }}>
              {c.value}
            </p>
          </div>
        ))}
      </div>

      {/* Statement */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-card rounded-xl border border-border overflow-hidden"
        style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}
      >
        <div className="px-5 py-4 border-b border-border">
          <p className="text-[15px] font-semibold text-text-primary" style={{ fontFamily: "var(--font-heading)" }}>
            {hospital?.name || "—"}
          </p>
          <p className="text-[12px] text-text-muted mt-0.5">Ledger Account · {periodCaption(period)}</p>
        </div>

        {loading ? (
          <div className="py-8"><ShimmerLoader /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px]">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  <th className="text-left text-[12px] text-text-muted font-medium px-5 py-3">Date</th>
                  <th className="text-left text-[12px] text-text-muted font-medium px-2 py-3">Dr/Cr</th>
                  <th className="text-left text-[12px] text-text-muted font-medium px-3 py-3">Particulars</th>
                  <th className="text-left text-[12px] text-text-muted font-medium px-3 py-3">Vch Type</th>
                  <th className="text-left text-[12px] text-text-muted font-medium px-3 py-3">Vch No.</th>
                  <th className="text-right text-[12px] text-text-muted font-medium px-3 py-3">Debit</th>
                  <th className="text-right text-[12px] text-text-muted font-medium px-3 py-3">Credit</th>
                  <th className="text-right text-[12px] text-text-muted font-medium px-5 py-3">Balance</th>
                </tr>
              </thead>
              <tbody>
                {/* Opening balance — the Dr/Cr marker shows the contra side, so a
                    Dr balance is labelled Cr, exactly as Tally prints it. */}
                <tr className="border-b border-border bg-muted/10">
                  <td className="px-5 py-3 text-[13px] text-text-muted">{formatTallyDate(period.start) || "—"}</td>
                  <td className="px-2 py-3 text-[11px] text-text-muted">{statement.openingBalance >= 0 ? "Cr" : "Dr"}</td>
                  <td className="px-3 py-3 text-[13px] text-text-primary font-semibold" colSpan={3}>Opening Balance</td>
                  <td className="px-3 py-3 text-[13px] text-text-primary text-right font-medium">
                    {statement.openingBalance > 0 ? formatAmount(statement.openingBalance) : ""}
                  </td>
                  <td className="px-3 py-3 text-[13px] text-text-primary text-right font-medium">
                    {statement.openingBalance < 0 ? formatAmount(-statement.openingBalance) : ""}
                  </td>
                  <td className="px-5 py-3 text-[13px] text-text-muted text-right">{formatBalance(statement.openingBalance)}</td>
                </tr>

                {statement.rows.map((r) => (
                  <tr key={r.id} className="border-b border-border hover:bg-muted/30 transition-colors">
                    <td className="px-5 py-3 text-[13px] text-text-muted whitespace-nowrap">{formatTallyDate(r.date)}</td>
                    <td className="px-2 py-3 text-[11px] text-text-muted">{r.contraSide}</td>
                    <td className="px-3 py-3 text-[13px] text-text-primary font-medium">{r.particulars}</td>
                    <td className="px-3 py-3 text-[12px] text-text-secondary whitespace-nowrap">{r.vchType}</td>
                    <td className="px-3 py-3 text-[12px] text-text-secondary whitespace-nowrap">{r.vchNo}</td>
                    <td className="px-3 py-3 text-[13px] text-text-primary text-right">{r.debit ? formatAmount(r.debit) : ""}</td>
                    <td className="px-3 py-3 text-[13px] text-success text-right">{r.credit ? formatAmount(r.credit) : ""}</td>
                    <td className="px-5 py-3 text-[13px] text-text-muted text-right whitespace-nowrap">{formatBalance(r.runningBalance)}</td>
                  </tr>
                ))}

                {statement.rows.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-[13px] text-text-muted">
                      No vouchers in this period.
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-border bg-muted/20 font-medium">
                  <td colSpan={5} className="px-5 py-3 text-[13px] text-text-primary text-right">Total</td>
                  <td className="px-3 py-3 text-[13px] text-text-primary text-right">{formatAmount(statement.totalDebit)}</td>
                  <td className="px-3 py-3 text-[13px] text-text-primary text-right">{formatAmount(statement.totalCredit)}</td>
                  <td />
                </tr>
                <tr className="bg-muted/20">
                  <td colSpan={5} className="px-5 py-3 text-[13px] text-text-primary text-right font-semibold">Closing Balance</td>
                  <td className="px-3 py-3 text-[13px] text-text-primary text-right">
                    {statement.closingBalance < 0 ? formatAmount(-statement.closingBalance) : ""}
                  </td>
                  <td className="px-3 py-3 text-[13px] text-text-primary text-right">
                    {statement.closingBalance > 0 ? formatAmount(statement.closingBalance) : ""}
                  </td>
                  <td className="px-5 py-3 text-[13px] text-primary text-right font-semibold whitespace-nowrap">
                    {formatBalance(statement.closingBalance)}
                  </td>
                </tr>
                <tr className="border-t-2 border-border bg-muted/30 font-semibold">
                  <td colSpan={5} className="px-5 py-3 text-[13px] text-text-muted text-right">Grand Total</td>
                  <td className="px-3 py-3 text-[13px] text-text-primary text-right">{formatAmount(statement.grandTotal)}</td>
                  <td className="px-3 py-3 text-[13px] text-text-primary text-right">{formatAmount(statement.grandTotal)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </motion.div>
    </div>
  );
}
