import { AppButton } from "../components/shared/AppButton";
import { AppInput } from "../components/shared/AppInput";
import { useAuth } from "../context/AuthContext";
import { motion } from "motion/react";
import { Save, User } from "lucide-react";

export function ProfilePage() {
  const { user } = useAuth();

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h2 className="text-text-primary">Profile</h2>
        <p className="text-[14px] text-text-muted mt-1">Your personal information</p>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-card rounded-xl border border-border p-6"
        style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}
      >
        <div className="flex items-center gap-4 mb-6">
          <div className="w-16 h-16 rounded-2xl bg-primary-soft flex items-center justify-center">
            <User className="w-8 h-8 text-primary" />
          </div>
          <div>
            <h3 className="text-text-primary">{user?.name}</h3>
            <p className="text-[14px] text-text-muted capitalize">{user?.role}</p>
          </div>
        </div>
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <AppInput label="Full Name" defaultValue={user?.name} />
            <AppInput label="Email" defaultValue={user?.email} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <AppInput label="Phone" defaultValue="+91 98765 43210" />
            <AppInput label="Employee ID" defaultValue="EMP-001" disabled />
          </div>
        </div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="bg-card rounded-xl border border-border p-6 space-y-4"
        style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}
      >
        <h4 className="text-text-primary">Change Password</h4>
        <AppInput label="Current Password" type="password" placeholder="Enter current password" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <AppInput label="New Password" type="password" placeholder="Enter new password" />
          <AppInput label="Confirm Password" type="password" placeholder="Confirm new password" />
        </div>
      </motion.div>

      <div className="flex justify-end">
        <AppButton>
          <Save className="w-4 h-4" /> Update Profile
        </AppButton>
      </div>
    </div>
  );
}
