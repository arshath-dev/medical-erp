import { AppButton } from "../components/shared/AppButton";
import { AppInput } from "../components/shared/AppInput";
import { motion } from "motion/react";
import { Save } from "lucide-react";

export function SettingsPage() {
  return (
    <div className="space-y-6 max-w-2xl">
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
    </div>
  );
}
