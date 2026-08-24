import { useState } from "react";
import { motion } from "motion/react";
import { Eye, EyeOff, AlertCircle } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { AppButton } from "../components/shared/AppButton";
import { AppInput } from "../components/shared/AppInput";
import { Link, Navigate } from "react-router";

export function AdminRegisterPage() {
  const { registerAdmin, isAuthenticated, loading, authError } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (loading) return null;

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name || !email || !password || !confirmPassword) return;
    if (password !== confirmPassword) {
      setFormError("Passwords do not match.");
      return;
    }
    if (password.length < 6) {
      setFormError("Password should be at least 6 characters.");
      return;
    }
    setSubmitting(true);
    try {
      await registerAdmin(name, email, password);
      // Navigation handled automatically by isAuthenticated → <Navigate />
    } catch {
      // authError is set inside registerAdmin()
    } finally {
      setSubmitting(false);
    }
  };

  const displayError = formError || authError;

  return (
    <div className="min-h-screen bg-primary-tint flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-[420px]"
      >
        <div className="bg-card rounded-2xl border border-border shadow-lg p-8">
          {/* Brand */}
          <div className="flex flex-col items-center mb-8">
            <img src="/logo.jpeg" alt="Logo" className="w-16 h-16 rounded-2xl object-cover mb-4" />
            <h2 className="text-text-primary">Create Admin Account</h2>
            <p className="text-[14px] text-text-muted mt-1">Medical Distribution ERP</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <AppInput
              label="Full Name"
              placeholder="Your full name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <AppInput
              label="Email Address"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <div className="relative">
              <AppInput
                label="Password"
                type={showPw ? "text" : "password"}
                placeholder="At least 6 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowPw(!showPw)}
                className="absolute right-3 top-[34px] text-text-muted hover:text-text-secondary transition-colors cursor-pointer"
              >
                {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <AppInput
              label="Confirm Password"
              type={showPw ? "text" : "password"}
              placeholder="Re-enter your password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />

            {displayError && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-center gap-2 px-4 py-3 rounded-xl bg-destructive-soft text-destructive text-[13px]"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                {displayError}
              </motion.div>
            )}

            <AppButton type="submit" fullWidth size="lg" disabled={submitting}>
              {submitting ? "Creating admin account..." : "Create Admin Account"}
            </AppButton>
          </form>

          <p className="text-center text-[13px] text-text-muted mt-6">
            Already an admin?{" "}
            <Link to="/login" className="text-primary hover:text-primary-hover transition-colors">
              Sign in
            </Link>
          </p>
        </div>
      </motion.div>
    </div>
  );
}
