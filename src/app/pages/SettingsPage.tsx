import { useEffect, useState } from "react";
import { AppButton } from "../components/shared/AppButton";
import { AppInput } from "../components/shared/AppInput";
import { AppModal } from "../components/shared/AppModal";
import { motion } from "motion/react";
import { Save, AlertTriangle, Loader2, Trash2, BookOpen, Check, RefreshCw, Volume2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { resetTransactionalData } from "../hooks/useDataReset";
import { useCompanyProfile } from "../hooks/useCompanyProfile";
import type { CompanyProfile } from "../config/companyProfile";
import { planLedgerBackfill, runLedgerBackfill, type BackfillPlan } from "../services/ledgerBackfill";
import { formatINR } from "../utils/currency";
import { ToggleSwitch } from "../components/shared/ToggleSwitch";
import { useNotifications } from "../context/NotificationContext";
import {
  ALL_NOTIFICATION_TYPES,
  NOTIFICATION_TYPES,
  type NotificationSeverity,
} from "../domain/notification";

const SEVERITY_PREVIEWS: { value: NotificationSeverity; label: string }[] = [
  { value: "info", label: "Routine" },
  { value: "success", label: "Good news" },
  { value: "warning", label: "Warning" },
  { value: "critical", label: "Urgent" },
];
import { Toaster, toast } from "sonner";

const CONFIRM_PHRASE = "DELETE ALL DATA";

export function SettingsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [resetting, setResetting] = useState(false);

  // ── Notifications ──
  const {
    prefs,
    updatePrefs,
    setTypeEnabled,
    resetPrefs,
    previewSound,
    audioReady,
    requestDesktopPermission,
  } = useNotifications();

  const desktopBlocked = typeof window !== "undefined" && typeof Notification === "undefined";

  // Employees are not shown switches for events only an admin ever receives.
  const visibleNotificationTypes = ALL_NOTIFICATION_TYPES.filter(
    (t) => isAdmin || !NOTIFICATION_TYPES[t].adminOnly
  );

  // ── Company profile (letterhead for invoices and ledger statements) ──
  const { profile, loading: profileLoading, save: saveProfile } = useCompanyProfile();
  const [draft, setDraft] = useState<CompanyProfile>(profile);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  useEffect(() => { setDraft(profile); }, [profile]);

  const field = (key: keyof CompanyProfile) => ({
    value: draft[key] ?? "",
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setDraft({ ...draft, [key]: e.target.value }),
  });

  const handleSaveProfile = async () => {
    if (!draft.name.trim()) { toast.error("Company name cannot be empty."); return; }
    setSavingProfile(true);
    try {
      await saveProfile(draft);
      setSavedAt(Date.now());
      toast.success("Company details saved — invoices and statements will use them.");
    } catch (e: any) {
      toast.error(e?.message || "Could not save company details.");
    } finally {
      setSavingProfile(false);
    }
  };

  // ── Ledger backfill ──
  const [plan, setPlan] = useState<BackfillPlan | null>(null);
  const [planning, setPlanning] = useState(false);
  const [applying, setApplying] = useState(false);
  const [reconcile, setReconcile] = useState(true);

  const handlePlan = async () => {
    setPlanning(true);
    try {
      setPlan(await planLedgerBackfill());
    } catch (e: any) {
      toast.error(e?.message || "Could not inspect the ledger.");
    } finally {
      setPlanning(false);
    }
  };

  const handleApply = async () => {
    if (!plan) return;
    setApplying(true);
    try {
      const r = await runLedgerBackfill(plan, {
        reconcileHospitals: reconcile,
        userId: user?.id,
        userName: user?.name,
      });
      toast.success(
        `${r.saleEntriesCreated} sale entries posted, ${r.invoiceNumbersAssigned} invoices numbered` +
        (r.hospitalsReconciled ? `, ${r.hospitalsReconciled} balances reconciled.` : ".")
      );
      setPlan(await planLedgerBackfill());
    } catch (e: any) {
      toast.error(e?.message || "Backfill failed.");
    } finally {
      setApplying(false);
    }
  };

  const handleReset = async () => {
    if (confirmText !== CONFIRM_PHRASE) return;
    setResetting(true);
    try {
      const summary = await resetTransactionalData();
      toast.success(
        `Reset complete: ${summary.ordersDeleted} orders, ${summary.invoicesDeleted} invoices, ${summary.reportsDeleted} reports deleted.`
      );
      setResetModalOpen(false);
      setConfirmText("");
    } catch (e: any) {
      toast.error(e.message || "Failed to reset data.");
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <Toaster richColors position="top-right" />
      <div>
        <h2 className="text-text-primary">Settings</h2>
        <p className="text-[14px] text-text-muted mt-1">Manage your account and preferences</p>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-card rounded-xl border border-border p-6 space-y-6"
        style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}
      >
        <div>
          <h4 className="text-text-primary">Company Information</h4>
          <p className="text-[13px] text-text-muted mt-1">
            Printed as the letterhead on every GST invoice and hospital ledger statement.
          </p>
        </div>

        {profileLoading ? (
          <p className="text-[13px] text-text-muted">Loading…</p>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <AppInput label="Company Name" placeholder="SKANDA-INFIX" {...field("name")} />
              <AppInput label="Tagline / Unit" placeholder="BESTQUALITY" {...field("tagline")} />
            </div>

            <AppInput label="Address Line 1" placeholder="9/11, DEVAR COLONY, WORAIYUR" {...field("addressLine1")} />
            <AppInput label="Address Line 2" placeholder="Optional" {...field("addressLine2")} />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <AppInput label="City" placeholder="TRICHY" {...field("city")} />
              <AppInput label="Pincode" placeholder="620003" {...field("pincode")} />
              <AppInput label="State" placeholder="Tamilnadu" {...field("state")} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <AppInput label="Contact Email" type="email" placeholder="accounts@company.com" {...field("email")} />
              <AppInput label="Phone" placeholder="9344664199" {...field("phone")} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <AppInput label="GSTIN" placeholder="33ESCPD8665J1ZI" {...field("gstNo")} />
              <AppInput label="Drug Licence 1" placeholder="3552/MzII/20B, Dt: 29-03-30" {...field("drugLicence1")} />
              <AppInput label="Drug Licence 2" placeholder="3717/MzII/21B, Dt: 29-03-30" {...field("drugLicence2")} />
            </div>

            <div className="pt-2 border-t border-border space-y-4">
              <p className="text-[13px] text-text-secondary font-medium">Bank details &amp; voucher series</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <AppInput label="Bank Name" placeholder="IOB (CHINTHAMANI BRANCH) TRICHY" {...field("bankName")} />
                <AppInput label="Branch" placeholder="CHINTHAMANI" {...field("bankBranch")} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <AppInput label="Account Number" placeholder="137502000002294" {...field("bankAccountNo")} />
                <AppInput label="IFSC" placeholder="IOBA0001375" {...field("bankIfsc")} />
              </div>
              <div>
                <AppInput label="Voucher Prefix" placeholder="SKI" {...field("voucherPrefix")} />
                <p className="text-[12px] text-text-muted mt-1.5">
                  Invoice numbers are issued as{" "}
                  <span className="font-mono text-text-secondary">{(draft.voucherPrefix || "SKI")}/746/26-27</span>{" "}
                  — prefix, a serial that restarts each financial year, and the year itself.
                  Changing the prefix affects only invoices raised from now on.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              {savedAt && (
                <span className="text-[12px] text-success flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" /> Saved
                </span>
              )}
              <AppButton onClick={handleSaveProfile} disabled={savingProfile}>
                {savingProfile ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {savingProfile ? "Saving..." : "Save Company Details"}
              </AppButton>
            </div>
          </div>
        )}
      </motion.div>

      {/* ── Ledger maintenance ── */}
      {isAdmin && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="bg-card rounded-xl border border-border p-6 space-y-4"
          style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}
        >
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-primary" />
            <h4 className="text-text-primary">Ledger Maintenance</h4>
          </div>
          <p className="text-[13px] text-text-muted">
            Invoices raised before hospital ledgers existed have no sale entry, so their statements
            would open at zero. This posts the missing entries and gives those invoices a proper
            voucher number. It only adds — nothing is deleted or rewritten — and running it twice
            changes nothing the second time.
          </p>

          <div className="flex flex-wrap gap-2">
            <AppButton variant="outline" onClick={handlePlan} disabled={planning || applying}>
              {planning ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              {planning ? "Checking..." : "Check Ledger"}
            </AppButton>
          </div>

          {plan && (
            <div className="rounded-xl border border-border p-4 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[13px]">
                <div>
                  <p className="text-text-muted text-[12px]">Invoices scanned</p>
                  <p className="text-text-primary font-semibold">{plan.invoicesScanned}</p>
                </div>
                <div>
                  <p className="text-text-muted text-[12px]">Ledger rows now</p>
                  <p className="text-text-primary font-semibold">{plan.ledgerRowsExisting}</p>
                </div>
                <div>
                  <p className="text-text-muted text-[12px]">Sale entries missing</p>
                  <p className={`font-semibold ${plan.missingSales.length ? "text-warning" : "text-success"}`}>
                    {plan.missingSales.length}
                  </p>
                </div>
                <div>
                  <p className="text-text-muted text-[12px]">Invoices unnumbered</p>
                  <p className="text-text-primary font-semibold">{plan.invoicesNeedingNumber}</p>
                </div>
              </div>

              {plan.reconciliations.length > 0 && (
                <div className="rounded-lg bg-warning-soft/40 border border-warning/30 p-3 space-y-2">
                  <p className="text-[13px] text-text-primary font-medium">
                    {plan.reconciliations.length} hospital balance
                    {plan.reconciliations.length === 1 ? "" : "s"} disagree with the ledger
                  </p>
                  <div className="max-h-40 overflow-y-auto space-y-1">
                    {plan.reconciliations.slice(0, 20).map((r) => (
                      <div key={r.hospitalId} className="flex justify-between text-[12px]">
                        <span className="text-text-secondary truncate mr-3">{r.hospitalName || r.hospitalId}</span>
                        <span className="text-text-muted whitespace-nowrap">
                          stored {formatINR(r.storedOutstanding)} → ledger {formatINR(r.ledgerBalance)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <label className="flex items-center gap-2 text-[13px] text-text-secondary cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={reconcile}
                      onChange={(e) => setReconcile(e.target.checked)}
                      className="w-4 h-4 rounded border-border cursor-pointer"
                    />
                    Also set each hospital&apos;s outstanding amount to its ledger balance
                  </label>
                </div>
              )}

              {plan.missingSales.length === 0 && plan.reconciliations.length === 0 ? (
                <p className="text-[13px] text-success flex items-center gap-1.5">
                  <Check className="w-4 h-4" /> The ledger is complete — every invoice is posted.
                </p>
              ) : (
                <div className="flex justify-end">
                  <AppButton onClick={handleApply} disabled={applying}>
                    {applying ? <Loader2 className="w-4 h-4 animate-spin" /> : <BookOpen className="w-4 h-4" />}
                    {applying ? "Posting..." : `Post ${plan.missingSales.length} entries`}
                  </AppButton>
                </div>
              )}
            </div>
          )}
        </motion.div>
      )}

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="bg-card rounded-xl border border-border p-6 space-y-6"
        style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}
      >
        <div>
          <h4 className="text-text-primary">Notifications</h4>
          <p className="text-[13px] text-text-muted mt-1">
            Alerts appear in the bell at the top of the screen, in real time. These settings apply to
            this device only — a shared counter terminal and your own laptop can differ.
          </p>
        </div>

        {/* ── Sound ── */}
        <div className="space-y-4 pt-2 border-t border-border">
          <ToggleSwitch
            label="Play a chime for new notifications"
            description="Different tones for routine, good, warning and urgent events."
            checked={prefs.soundEnabled}
            onChange={(v) => updatePrefs({ soundEnabled: v })}
          />

          {prefs.soundEnabled && (
            <>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="chime-volume" className="text-[13px] text-text-secondary">Volume</label>
                  <span className="text-[12px] text-text-muted tabular-nums">{Math.round(prefs.volume * 100)}%</span>
                </div>
                <input
                  id="chime-volume"
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={prefs.volume}
                  onChange={(e) => updatePrefs({ volume: Number(e.target.value) })}
                  className="w-full accent-[var(--color-primary)] cursor-pointer"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[13px] text-text-secondary mr-1">Preview:</span>
                {SEVERITY_PREVIEWS.map((s) => (
                  <button
                    key={s.value}
                    type="button"
                    onClick={() => {
                      const played = previewSound(s.value);
                      if (!played) toast.error("Your browser is still blocking audio — click anywhere on the page first.");
                    }}
                    className="px-3 py-1.5 rounded-lg text-[12px] bg-muted text-text-secondary hover:bg-border transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <Volume2 className="w-3.5 h-3.5" /> {s.label}
                  </button>
                ))}
              </div>

              {!audioReady && (
                <p className="text-[12px] text-warning">
                  Browsers block sound until the page is interacted with. Chimes will start after your first click.
                </p>
              )}
            </>
          )}
        </div>

        {/* ── Desktop notifications ── */}
        <div className="space-y-3 pt-4 border-t border-border">
          <ToggleSwitch
            label="Desktop notifications"
            description="Show an operating-system alert when the app is in a background tab."
            checked={prefs.desktopEnabled}
            disabled={desktopBlocked}
            onChange={async (v) => {
              if (!v) { updatePrefs({ desktopEnabled: false }); return; }
              const granted = await requestDesktopPermission();
              if (granted) {
                updatePrefs({ desktopEnabled: true });
              } else {
                toast.error("Permission denied. Allow notifications for this site in your browser settings.");
              }
            }}
          />
          {desktopBlocked && (
            <p className="text-[12px] text-text-muted">
              This browser does not support desktop notifications.
            </p>
          )}
        </div>

        {/* ── What to be told about ── */}
        <div className="space-y-4 pt-4 border-t border-border">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[13px] text-text-secondary font-medium">What to be notified about</p>
            <button
              type="button"
              onClick={() => { resetPrefs(); toast.success("Notification settings reset."); }}
              className="text-[12px] text-primary hover:underline cursor-pointer"
            >
              Reset to defaults
            </button>
          </div>

          {visibleNotificationTypes.map((type) => (
            <ToggleSwitch
              key={type}
              label={NOTIFICATION_TYPES[type].label}
              description={NOTIFICATION_TYPES[type].description}
              checked={prefs.types[type] !== false}
              onChange={(v) => setTypeEnabled(type, v)}
            />
          ))}
        </div>
      </motion.div>

      {isAdmin && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="bg-card rounded-xl border border-destructive/30 p-6 space-y-4"
          style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-destructive" />
            <h4 className="text-destructive">Danger Zone</h4>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-border p-4">
            <div>
              <p className="text-[14px] text-text-primary font-medium">Reset Transactional Data</p>
              <p className="text-[13px] text-text-muted mt-0.5 max-w-md">
                Permanently deletes all Orders, Invoices, and Monthly Reports, and resets hospital
                lifetime revenue/profit/order counters to zero. Products, Hospitals, and Employee
                logins are kept. This cannot be undone.
              </p>
              <p className="text-[12px] text-text-muted mt-2 max-w-md">
                Ledger entries are <strong>not</strong> deleted — a book of accounts is append-only.
                Past statements will still reconcile, but hospital outstanding amounts will read zero
                until you run <em>Check Ledger</em> above and reconcile them.
              </p>
            </div>
            <AppButton variant="danger" onClick={() => setResetModalOpen(true)} className="shrink-0">
              <Trash2 className="w-4 h-4" /> Reset Data
            </AppButton>
          </div>
        </motion.div>
      )}

      <AppModal
        open={resetModalOpen}
        onClose={() => { if (!resetting) { setResetModalOpen(false); setConfirmText(""); } }}
        title="Reset Transactional Data"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 px-4 py-3 rounded-xl bg-destructive-soft text-destructive text-[13px]">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              This permanently deletes every Order, Invoice, and Monthly Report, and resets hospital
              revenue/profit counters to zero. Ledger entries are kept, so statements already issued
              still reconcile. There is no undo.
            </span>
          </div>
          <AppInput
            label={`Type "${CONFIRM_PHRASE}" to confirm`}
            placeholder={CONFIRM_PHRASE}
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            disabled={resetting}
          />
          <div className="flex justify-end gap-3 pt-2">
            <AppButton variant="ghost" onClick={() => { setResetModalOpen(false); setConfirmText(""); }} disabled={resetting}>
              Cancel
            </AppButton>
            <AppButton variant="danger" onClick={handleReset} disabled={confirmText !== CONFIRM_PHRASE || resetting}>
              {resetting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
              {resetting ? "Resetting..." : "Permanently Delete"}
            </AppButton>
          </div>
        </div>
      </AppModal>
    </div>
  );
}
