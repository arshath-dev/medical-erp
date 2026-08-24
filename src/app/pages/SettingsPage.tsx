import { useState } from "react";
import { AppButton } from "../components/shared/AppButton";
import { AppInput } from "../components/shared/AppInput";
import { AppModal } from "../components/shared/AppModal";
import { motion } from "motion/react";
import { Save, AlertTriangle, Loader2, Trash2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { resetTransactionalData } from "../hooks/useDataReset";
import { Toaster, toast } from "sonner";

const CONFIRM_PHRASE = "DELETE ALL DATA";

export function SettingsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [resetting, setResetting] = useState(false);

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
        <h4 className="text-text-primary">Company Information</h4>
        <div className="space-y-4">
          <AppInput label="Company Name" defaultValue="Skandha Infix Pvt. Ltd." />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <AppInput label="GST Number" defaultValue="27AABCS1234D1ZN" />
            <AppInput label="Contact Email" defaultValue="admin@skandhainfix.com" />
          </div>
          <AppInput label="Address" defaultValue="123, Pharma Park, Andheri East, Mumbai 400069" />
        </div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="bg-card rounded-xl border border-border p-6 space-y-6"
        style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}
      >
        <h4 className="text-text-primary">Notifications</h4>
        <div className="space-y-4">
          {["Email notifications for new orders", "SMS alerts for overdue invoices", "Weekly revenue summary report"].map((item) => (
            <label key={item} className="flex items-center justify-between cursor-pointer">
              <span className="text-[14px] text-text-secondary">{item}</span>
              <div className="relative">
                <input type="checkbox" defaultChecked className="sr-only peer" />
                <div className="w-10 h-6 rounded-full bg-switch-background peer-checked:bg-primary transition-colors"></div>
                <div className="absolute left-0.5 top-0.5 w-5 h-5 rounded-full bg-white shadow peer-checked:translate-x-4 transition-transform"></div>
              </div>
            </label>
          ))}
        </div>
      </motion.div>

      <div className="flex justify-end">
        <AppButton>
          <Save className="w-4 h-4" /> Save Changes
        </AppButton>
      </div>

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
              revenue/profit counters to zero. There is no undo.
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
