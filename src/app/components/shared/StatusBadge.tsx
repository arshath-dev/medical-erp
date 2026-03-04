import { motion } from "motion/react";

type BadgeVariant = "success" | "error" | "warning" | "info" | "default";

const variantStyles: Record<BadgeVariant, string> = {
  success: "bg-success-soft text-success",
  error: "bg-destructive-soft text-destructive",
  warning: "bg-warning-soft text-warning",
  info: "bg-info-soft text-info",
  default: "bg-muted text-muted-foreground",
};

export function StatusBadge({
  label,
  variant = "default",
}: {
  label: string;
  variant?: BadgeVariant;
}) {
  return (
    <motion.span
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[13px] font-medium ${variantStyles[variant]}`}
    >
      {label}
    </motion.span>
  );
}
