import { useState } from "react";
import { motion } from "motion/react";
import { Activity, ArrowLeft } from "lucide-react";
import { AppButton } from "../components/shared/AppButton";
import { AppInput } from "../components/shared/AppInput";
import { Link } from "react-router";

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);

  return (
    <div className="min-h-screen bg-primary-tint flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-[420px]"
      >
        <div className="bg-card rounded-2xl border border-border shadow-lg p-8">
          <div className="flex flex-col items-center mb-8">
            <div className="w-12 h-12 rounded-2xl bg-primary flex items-center justify-center mb-4">
              <Activity className="w-6 h-6 text-primary-foreground" />
            </div>
            <h2 className="text-text-primary">Reset Password</h2>
            <p className="text-[14px] text-text-muted mt-1">
              {sent ? "Check your inbox for reset link" : "Enter your email to receive a reset link"}
            </p>
          </div>

          {!sent ? (
            <form onSubmit={(e) => { e.preventDefault(); setSent(true); }} className="space-y-5">
              <AppInput
                label="Email Address"
                type="email"
                placeholder="your@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <AppButton type="submit" fullWidth size="lg">Send Reset Link</AppButton>
            </form>
          ) : (
            <div className="text-center space-y-4">
              <div className="w-16 h-16 rounded-full bg-success-soft flex items-center justify-center mx-auto">
                <span className="text-success text-2xl">&#10003;</span>
              </div>
              <p className="text-[14px] text-text-secondary">
                We've sent a password reset link to <strong>{email}</strong>
              </p>
            </div>
          )}

          <Link
            to="/login"
            className="flex items-center justify-center gap-2 mt-6 text-[14px] text-primary hover:text-primary-hover transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Sign In
          </Link>
        </div>
      </motion.div>
    </div>
  );
}
