import { useState } from "react";
import { useLocation } from "react-router";
import { Bell, Menu, LogOut, User, ChevronRight } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { useAuth } from "../../context/AuthContext";

const pageTitles: Record<string, string> = {
  "/": "Dashboard",
  "/employees": "Employees",
  "/products": "Products",
  "/hospitals": "Hospitals",
  "/orders": "Orders",
  "/orders/create": "Create Order",
  "/invoices": "Invoices",
  "/reports": "Tally Report",
  "/settings": "Settings",
  "/profile": "Profile",
};

function getBreadcrumbs(pathname: string) {
  if (pathname === "/") return [{ label: "Dashboard", path: "/" }];
  const parts = pathname.split("/").filter(Boolean);
  const crumbs = [{ label: "Home", path: "/" }];
  let current = "";
  for (const part of parts) {
    current += `/${part}`;
    crumbs.push({ label: pageTitles[current] || part.charAt(0).toUpperCase() + part.slice(1), path: current });
  }
  return crumbs;
}

export function Header({ onMenuClick }: { onMenuClick: () => void }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const pageTitle = pageTitles[location.pathname] || "Dashboard";
  const breadcrumbs = getBreadcrumbs(location.pathname);

  return (
    <header className="h-16 bg-card border-b border-border px-4 lg:px-8 flex items-center justify-between sticky top-0 z-20">
      <div className="flex items-center gap-4">
        <button
          onClick={onMenuClick}
          className="lg:hidden w-9 h-9 rounded-xl flex items-center justify-center hover:bg-muted transition-colors cursor-pointer"
        >
          <Menu className="w-5 h-5 text-text-secondary" />
        </button>
        <div>
          <h3 className="text-text-primary">{pageTitle}</h3>
          <div className="flex items-center gap-1 text-[13px] text-text-muted">
            {breadcrumbs.map((crumb, i) => (
              <span key={crumb.path} className="flex items-center gap-1">
                {i > 0 && <ChevronRight className="w-3 h-3" />}
                <span className={i === breadcrumbs.length - 1 ? "text-text-secondary" : ""}>
                  {crumb.label}
                </span>
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3">
        {/* Notification bell */}
        <button className="relative w-9 h-9 rounded-xl flex items-center justify-center hover:bg-muted transition-colors cursor-pointer">
          <Bell className="w-[18px] h-[18px] text-text-muted" />
          <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-destructive rounded-full" />
        </button>

        {/* User dropdown */}
        <div className="relative">
          <button
            onClick={() => setDropdownOpen(!dropdownOpen)}
            className="flex items-center gap-2.5 px-2 py-1.5 rounded-xl hover:bg-muted transition-colors cursor-pointer"
          >
            <div className="w-8 h-8 rounded-full bg-primary-soft flex items-center justify-center">
              <span className="text-[13px] font-medium text-primary">
                {user?.name?.charAt(0) || "U"}
              </span>
            </div>
            <div className="hidden sm:block text-left">
              <p className="text-[14px] text-text-primary">{user?.name}</p>
              <p className="text-[11px] text-text-muted capitalize">{user?.role}</p>
            </div>
          </button>

          <AnimatePresence>
            {dropdownOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setDropdownOpen(false)} />
                <motion.div
                  initial={{ opacity: 0, y: 4, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.97 }}
                  transition={{ duration: 0.15 }}
                  className="absolute right-0 top-full mt-2 w-48 bg-card rounded-xl border border-border shadow-lg z-50 py-1 overflow-hidden"
                >
                  <button className="flex items-center gap-2.5 w-full px-4 py-2.5 text-[14px] text-text-secondary hover:bg-muted transition-colors cursor-pointer">
                    <User className="w-4 h-4" /> Profile
                  </button>
                  <div className="border-t border-border my-1" />
                  <button
                    onClick={logout}
                    className="flex items-center gap-2.5 w-full px-4 py-2.5 text-[14px] text-destructive hover:bg-destructive-soft transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" /> Sign Out
                  </button>
                </motion.div>
              </>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
}
