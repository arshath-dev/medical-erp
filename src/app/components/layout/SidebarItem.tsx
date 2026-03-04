import { Link, useLocation } from "react-router";
import type { LucideIcon } from "lucide-react";

interface SidebarItemProps {
  icon: LucideIcon;
  label: string;
  to: string;
  collapsed?: boolean;
  onClick?: () => void;
}

export function SidebarItem({ icon: Icon, label, to, collapsed, onClick }: SidebarItemProps) {
  const location = useLocation();
  const isActive = location.pathname === to || (to !== "/" && location.pathname.startsWith(to));

  return (
    <Link
      to={to}
      onClick={onClick}
      className={`group flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-200 ${
        isActive
          ? "bg-sidebar-accent text-sidebar-accent-foreground"
          : "text-sidebar-foreground hover:bg-muted"
      } ${collapsed ? "justify-center" : ""}`}
    >
      <Icon
        className={`w-[20px] h-[20px] shrink-0 transition-colors ${
          isActive ? "text-primary" : "text-text-muted group-hover:text-text-secondary"
        }`}
      />
      {!collapsed && (
        <span className={`text-[15px] truncate ${isActive ? "font-medium" : ""}`}>
          {label}
        </span>
      )}
    </Link>
  );
}
