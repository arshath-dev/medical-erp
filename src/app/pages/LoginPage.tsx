import { useState } from "react";
import { motion } from "motion/react";
import { Activity, Eye, EyeOff, AlertCircle } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { AppButton } from "../components/shared/AppButton";
import { AppInput } from "../components/shared/AppInput";
import { Link, Navigate } from "react-router";

export function LoginPage() {
  const { login, isAuthenticated, loading, authError } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // While Firebase is resolving the persisted session, show nothing
  // to avoid a flash of the login form before redirecting
  if (loading) return null;

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;
    setSubmitting(true);
    try {
      await login(email, password);
      // Navigation handled automatically by isAuthenticated → <Navigate />
    } catch {
      // authError is set inside login()
    } finally {
      setSubmitting(false);
    }
  };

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
            <div className="w-12 h-12 rounded-2xl bg-primary flex items-center justify-center mb-4">
              <Activity className="w-6 h-6 text-primary-foreground" />
            </div>
            <h2 className="text-text-primary">Skandha Infix</h2>
            <p className="text-[14px] text-text-muted mt-1">Medical Distribution ERP</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <AppInput
              label="Email Address"
              type="email"
              placeholder="you@skandha.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <div className="relative">
              <AppInput
                label="Password"
                type={showPw ? "text" : "password"}
                placeholder="Enter your password"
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

            {authError && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-center gap-2 px-4 py-3 rounded-xl bg-destructive-soft text-destructive text-[13px]"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                {authError}
              </motion.div>
            )}

            <div className="flex items-center justify-between text-[13px]">
              <label className="flex items-center gap-2 text-text-secondary cursor-pointer">
                <input type="checkbox" className="rounded border-border accent-primary" />
                Remember me
              </label>
              <Link to="/forgot-password" className="text-primary hover:text-primary-hover transition-colors">
                Forgot password?
              </Link>
            </div>

            <AppButton type="submit" fullWidth size="lg" disabled={submitting}>
              {submitting ? "Signing in..." : "Sign In"}
            </AppButton>
          </form>
        </div>
      </motion.div>
    </div>
  );
}
