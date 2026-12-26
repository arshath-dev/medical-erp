import { useState, useEffect } from "react";
import { motion } from "motion/react";
import { Eye, EyeOff, AlertCircle } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { AppButton } from "../components/shared/AppButton";
import { AppInput } from "../components/shared/AppInput";
import { Link, Navigate } from "react-router";

interface PortalLoginPageProps {
  portal: "admin" | "employee";
}

function PortalLoginPage({ portal }: PortalLoginPageProps) {
  const { login, logout, user, isAuthenticated, loading, authError } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [portalError, setPortalError] = useState<string | null>(null);

  const isAdminPortal = portal === "admin";

  // Signed in, but on the wrong portal for their role — kick them back out.
  useEffect(() => {
    if (isAuthenticated && user && user.role !== portal) {
      setPortalError(
        isAdminPortal
          ? "This is an employee account. Use the employee login below."
          : "This is an admin account. Use the admin login below."
      );
      logout();
    }
  }, [isAuthenticated, user, portal, isAdminPortal, logout]);

  if (loading) return null;

  if (isAuthenticated && user?.role === portal) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;
    setPortalError(null);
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

  const displayError = portalError || authError;

  return (
    <div className={`min-h-screen flex items-center justify-center p-4 ${isAdminPortal ? "bg-primary-tint" : "bg-info-soft"}`}>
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
            <h2 className="text-text-primary">{isAdminPortal ? "Admin Login" : "Employee Login"}</h2>
            <p className="text-[14px] text-text-muted mt-1">
              {isAdminPortal ? "Skandha Infix — Admin Portal" : "Skandha Infix — Employee Portal"}
            </p>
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

          {/* Accounts are issued, not self-served. An admin creates staff on
              the Employees page, which also sets their salary and incentive.
              A public sign-up form here handed anyone who found the URL a
              working login to the company's books. */}
          <p className="text-center text-[13px] text-text-muted mt-6">
            Need access? Ask an administrator to create your account.
          </p>

          <p className="text-center text-[13px] text-text-muted mt-3">
            {isAdminPortal ? (
              <>
                Employee?{" "}
                <Link to="/employee-login" className="text-primary hover:text-primary-hover transition-colors">
                  Sign in here
                </Link>
              </>
            ) : (
              <>
                Admin?{" "}
                <Link to="/login" className="text-primary hover:text-primary-hover transition-colors">
                  Sign in here
                </Link>
              </>
            )}
          </p>
        </div>
      </motion.div>
    </div>
  );
}

export function AdminLoginPage() {
  return <PortalLoginPage portal="admin" />;
}

export function EmployeeLoginPage() {
  return <PortalLoginPage portal="employee" />;
}
