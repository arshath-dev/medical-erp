import { motion } from "motion/react";
import type { ReactNode, ButtonHTMLAttributes } from "react";

type Variant = "primary" | "success" | "danger" | "warning" | "info" | "ghost" | "outline";

const variantStyles: Record<Variant, string> = {
  primary: "bg-primary text-primary-foreground hover:bg-primary-hover",
  success: "bg-success text-success-foreground hover:opacity-90",
  danger: "bg-destructive text-destructive-foreground hover:opacity-90",
  warning: "bg-warning text-warning-foreground hover:opacity-90",
  info: "bg-info text-info-foreground hover:opacity-90",
  ghost: "bg-transparent text-text-secondary hover:bg-muted",
  outline: "bg-transparent text-text-secondary border border-border hover:bg-muted",
};

interface AppButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  children: ReactNode;
  fullWidth?: boolean;
  size?: "sm" | "md" | "lg";
}

const sizeStyles = {
  sm: "px-3 py-1.5 text-[13px]",
  md: "px-4 py-2.5",
  lg: "px-6 py-3",
};

export function AppButton({
  variant = "primary",
  children,
  fullWidth,
  size = "md",
  className = "",
  ...props
}: AppButtonProps) {
  return (
    <motion.button
      whileTap={{ scale: 0.98 }}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-all duration-200 cursor-pointer ${variantStyles[variant]} ${sizeStyles[size]} ${fullWidth ? "w-full" : ""} disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
      {...(props as any)}
    >
      {children}
    </motion.button>
  );
}
