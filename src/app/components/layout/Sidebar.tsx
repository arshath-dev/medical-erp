import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  LayoutDashboard, Users, Package, Building2, ShoppingCart,
  FileText, BarChart3, Settings, UserCircle, PlusCircle,
  ChevronLeft, ChevronRight, X, Scale, BookOpen, LineChart
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { SidebarItem } from "./SidebarItem";

const adminNav = [
  { icon: LayoutDashboard, label: "Dashboard", to: "/" },
  { icon: Users, label: "Employees", to: "/employees" },
  { icon: Package, label: "Products", to: "/products" },
  { icon: Building2, label: "Hospitals", to: "/hospitals" },
  { icon: ShoppingCart, label: "Orders", to: "/orders" },
  { icon: FileText, label: "Invoices", to: "/invoices" },
  { icon: Scale, label: "Accounting", to: "/accounting" },
  { icon: BookOpen, label: "Hospital Ledger", to: "/ledger" },
  { icon: BarChart3, label: "Tally Report", to: "/reports" },
  { icon: LineChart, label: "Analytics", to: "/analytics" },
  { icon: Settings, label: "Settings", to: "/settings" },
];

const employeeNav = [
  { icon: LayoutDashboard, label: "Dashboard", to: "/" },
  { icon: Building2, label: "My Hospitals", to: "/hospitals" },
  { icon: ShoppingCart, label: "My Orders", to: "/orders" },
  { icon: PlusCircle, label: "Create Order", to: "/orders/create" },
  { icon: FileText, label: "Invoices", to: "/invoices" },
  { icon: BookOpen, label: "Hospital Ledger", to: "/ledger" },
  { icon: UserCircle, label: "Profile", to: "/profile" },
];

export function Sidebar({
  mobileOpen,
  onMobileClose,
}: {
  mobileOpen: boolean;
  onMobileClose: () => void;
}) {
  const { user } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const navItems = user?.role === "admin" ? adminNav : employeeNav;

  const sidebarContent = (isCollapsed: boolean) => (
    <div className="flex flex-col h-full">
      {/* Brand */}
      <div className={`flex items-center gap-3 px-4 h-16 border-b border-border shrink-0 ${isCollapsed ? "justify-center" : ""}`}>
        <img src="/logo.jpeg" alt="Logo" className="w-9 h-9 rounded-xl object-cover shrink-0" />
        {!isCollapsed && (
          <div className="min-w-0">
            <p className="text-[15px] font-semibold text-text-primary tracking-tight truncate" style={{ fontFamily: "var(--font-heading)" }}>
              Skandha Infix
            </p>
            <p className="text-[11px] text-text-muted uppercase tracking-wider">Medical ERP</p>
          </div>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navItems.map((item) => (
          <SidebarItem
            key={item.to}
            icon={item.icon}
            label={item.label}
            to={item.to}
            collapsed={isCollapsed}
            onClick={onMobileClose}
          />
        ))}
      </nav>

      {/* Collapse toggle (desktop only) */}
      <div className="hidden lg:flex px-3 py-3 border-t border-border">
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="w-full flex items-center justify-center gap-2 py-2 rounded-xl hover:bg-muted transition-colors text-text-muted cursor-pointer"
        >
          {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          {!isCollapsed && <span className="text-[13px]">Collapse</span>}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <motion.aside
        animate={{ width: collapsed ? 72 : 260 }}
        transition={{ duration: 0.25, ease: "easeInOut" }}
        className="hidden lg:flex flex-col bg-sidebar border-r border-sidebar-border h-screen sticky top-0 z-30"
      >
        {sidebarContent(collapsed)}
      </motion.aside>

      {/* Mobile drawer — always expanded */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/30 backdrop-blur-sm z-40 lg:hidden"
              onClick={onMobileClose}
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.25, ease: "easeInOut" }}
              className="fixed left-0 top-0 bottom-0 w-[260px] bg-sidebar border-r border-sidebar-border z-50 lg:hidden"
            >
              <button
                onClick={onMobileClose}
                className="absolute top-4 right-3 w-8 h-8 rounded-lg flex items-center justify-center hover:bg-muted transition-colors cursor-pointer"
              >
                <X className="w-4 h-4 text-text-muted" />
              </button>
              {sidebarContent(false)}
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}