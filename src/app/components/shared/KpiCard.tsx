import { useEffect, useState } from "react";
import { motion } from "motion/react";
import type { LucideIcon } from "lucide-react";

interface KpiCardProps {
  title: string;
  value: number;
  prefix?: string;
  suffix?: string;
  change?: string;
  changeType?: "up" | "down";
  icon: LucideIcon;
  iconColor?: string;
  iconBg?: string;
}

function AnimatedCounter({ value, prefix = "", suffix = "" }: { value: number; prefix?: string; suffix?: string }) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const duration = 1200;
    const steps = 40;
    const increment = value / steps;
    let current = 0;
    const timer = setInterval(() => {
      current += increment;
      if (current >= value) {
        setCount(value);
        clearInterval(timer);
      } else {
        setCount(Math.floor(current));
      }
    }, duration / steps);
    return () => clearInterval(timer);
  }, [value]);

  return (
    <span>
      {prefix}
      {count.toLocaleString()}
      {suffix}
    </span>
  );
}

export function KpiCard({
  title,
  value,
  prefix,
  suffix,
  change,
  changeType,
  icon: Icon,
  iconColor = "text-primary",
  iconBg = "bg-primary-tint",
}: KpiCardProps) {
  return (
    <motion.div
      whileHover={{ y: -2, boxShadow: "0 8px 30px rgba(0,0,0,0.06)" }}
      transition={{ duration: 0.2 }}
      className="bg-card rounded-xl border border-border p-6 cursor-default"
      style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}
    >
      <div className="flex items-start justify-between">
        <div className="space-y-3">
          <p className="text-[13px] text-text-muted tracking-wide uppercase">{title}</p>
          <p className="text-[28px] font-semibold text-text-primary tracking-tight font-[var(--font-heading)]" style={{ fontFamily: "var(--font-heading)" }}>
            <AnimatedCounter value={value} prefix={prefix} suffix={suffix} />
          </p>
          {change && (
            <p className={`text-[13px] font-medium ${changeType === "up" ? "text-success" : "text-destructive"}`}>
              {changeType === "up" ? "+" : ""}{change} from last month
            </p>
          )}
        </div>
        <div className={`w-11 h-11 rounded-xl ${iconBg} flex items-center justify-center`}>
          <Icon className={`w-5 h-5 ${iconColor}`} />
        </div>
      </div>
    </motion.div>
  );
}
