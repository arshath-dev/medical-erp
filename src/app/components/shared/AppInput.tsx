import type { InputHTMLAttributes } from "react";

interface AppInputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export function AppInput({ label, error, className = "", ...props }: AppInputProps) {
  return (
    <div className="space-y-1.5">
      {label && (
        <label className="text-[13px] text-text-secondary">{label}</label>
      )}
      <input
        className={`w-full px-4 py-2.5 rounded-xl border border-border bg-card text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all duration-200 ${error ? "border-destructive" : ""} ${className}`}
        {...props}
      />
      {error && <p className="text-[13px] text-destructive">{error}</p>}
    </div>
  );
}
