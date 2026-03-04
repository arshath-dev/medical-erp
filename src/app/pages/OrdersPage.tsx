import { useState, useCallback, useRef, useEffect } from "react";
import {
  Search,
  Filter,
  Plus,
  ChevronDown,
  RotateCcw,
  Clock,
  X,
} from "lucide-react";
import { AppButton } from "../components/shared/AppButton";
import { StatusBadge } from "../components/shared/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { Link } from "react-router";
import { motion, AnimatePresence } from "motion/react";
import { useOrders, updateOrderStatus, type OrderStatus, type StatusHistoryEntry } from "../hooks/useOrders";
import { ShimmerLoader } from "../components/shared/ShimmerLoader";
import { Toaster, toast } from "sonner";

const statusConfig: Record<
  OrderStatus | "reverted",
  { label: string; variant: "warning" | "success" | "error" | "default" }
> = {
  pending: { label: "Pending", variant: "warning" },
  approved: { label: "Approved", variant: "success" },
  rejected: { label: "Rejected", variant: "error" },
  reverted: { label: "Reverted", variant: "default" },
};

const allStatuses: OrderStatus[] = ["pending", "approved", "rejected"];

// ── Status Update Modal Component ──
function StatusUpdateModal({
  isOpen,
  onClose,
  currentStatus,
  onUpdateStatus,
}: {
  isOpen: boolean;
  onClose: () => void;
  currentStatus: OrderStatus | "reverted";
  onUpdateStatus: (newStatus: OrderStatus) => void;
}) {
  const [selectedStatus, setSelectedStatus] = useState<OrderStatus>("pending");

  useEffect(() => {
    if (isOpen && currentStatus !== "reverted") {
      setSelectedStatus(currentStatus as OrderStatus);
    }
  }, [isOpen, currentStatus]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-background/80 backdrop-blur-sm" onClick={onClose} />
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        transition={{ duration: 0.2 }}
        className="relative w-full max-w-sm bg-card rounded-2xl border border-border shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <h3 className="text-[16px] font-semibold text-text-primary">Update Status</h3>
          <button onClick={onClose} className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-muted text-text-muted transition-colors cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 space-y-3">
          {allStatuses.map((s) => (
            <button
              key={s}
              onClick={() => setSelectedStatus(s)}
              className={`w-full px-4 py-3 rounded-xl border flex items-center gap-3 transition-colors cursor-pointer ${selectedStatus === s
                ? "bg-primary-soft border-primary text-primary"
                : "bg-transparent border-border hover:border-text-muted text-text-secondary"
                }`}
            >
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${s === "pending"
                  ? "bg-warning"
                  : s === "approved"
                    ? "bg-success"
                    : "bg-destructive"
                  }`}
              />
              <span className="font-medium text-[14px]">{statusConfig[s].label}</span>
              {currentStatus === s && (
                <span className="ml-auto text-[11px] bg-muted px-2 py-0.5 rounded-full text-text-muted">Current</span>
              )}
            </button>
          ))}
        </div>
        <div className="px-6 py-4 bg-muted/30 border-t border-border flex justify-end gap-3">
          <AppButton variant="outline" onClick={onClose}>Cancel</AppButton>
          <AppButton
            onClick={() => {
              if (selectedStatus !== currentStatus) {
                onUpdateStatus(selectedStatus);
              }
              onClose();
            }}
            disabled={selectedStatus === currentStatus}
          >
            Update Status
          </AppButton>
        </div>
      </motion.div>
    </div>
  );
}

// ── History Tooltip ──
function HistoryTooltip({ history }: { history: StatusHistoryEntry[] }) {
  const [show, setShow] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setShow(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  if (!history || history.length === 0) return null;

  const historyContent = (
    <div className="max-h-[280px] overflow-y-auto w-full">
      {[...history].reverse().map((entry, i) => (
        <div key={i} className="px-4 py-3 hover:bg-muted/50 border-b border-border last:border-b-0 w-full">
          <div className="flex items-center gap-1.5 text-[12px] flex-wrap">
            <StatusBadge
              label={statusConfig[entry.from]?.label || entry.from}
              variant={statusConfig[entry.from]?.variant || "default"}
            />
            <span className="text-text-muted">→</span>
            <StatusBadge
              label={statusConfig[entry.to]?.label || entry.to}
              variant={statusConfig[entry.to]?.variant || "default"}
            />
          </div>
          <p className="text-[12px] text-text-muted mt-1.5">
            by {entry.changedByName} &middot;{" "}
            {new Date(entry.changedAt).toLocaleDateString("en-IN", {
              day: "numeric",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </p>
        </div>
      ))}
    </div>
  );

  return (
    <>
      <button
        onClick={() => setShow(true)}
        className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-muted text-text-muted hover:text-text-secondary transition-colors cursor-pointer"
        title="View status history"
      >
        <Clock className="w-3.5 h-3.5" />
      </button>

      {/* Desktop dropdown */}
      <AnimatePresence>
        {show && (
          <>
            {/* Desktop version */}
            <div className="hidden lg:block">
              <div className="fixed inset-0 z-40" onClick={() => setShow(false)} />
              <div ref={ref} className="absolute z-50 top-full mt-1 right-0">
                <motion.div
                  initial={{ opacity: 0, y: -4, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.95 }}
                  transition={{ duration: 0.15 }}
                  className="bg-card rounded-xl border border-border shadow-xl min-w-[280px] py-0 overflow-hidden"
                >
                  <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/30">
                    <p className="text-[13px] text-text-primary font-medium">
                      Status History
                    </p>
                    <button
                      onClick={() => setShow(false)}
                      className="w-6 h-6 rounded flex items-center justify-center hover:bg-muted cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5 text-text-muted" />
                    </button>
                  </div>
                  {historyContent}
                </motion.div>
              </div>
            </div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}

// ── Main Component ──
export function OrdersPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const { orders, loading } = useOrders(isAdmin ? undefined : user?.id);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [selectedOrderForStatus, setSelectedOrderForStatus] = useState<{ id: string, status: OrderStatus | "reverted" } | null>(null);

  const filterStatuses = ["All", "Pending", "Approved", "Rejected", "Reverted"];

  const filtered = orders.filter(
    (o) =>
      (statusFilter === "All" ||
        o.status === statusFilter.toLowerCase()) &&
      (o.id.toLowerCase().includes(search.toLowerCase()) ||
        o.hospitalName.toLowerCase().includes(search.toLowerCase()))
  );

  const handleStatusChange = useCallback(
    async (orderId: string, newStatus: OrderStatus) => {
      try {
        await updateOrderStatus(orderId, newStatus, user!.id, user!.name);
        toast.success(`Order status updated to ${newStatus}`);
      } catch (err: any) {
        toast.error(err.message || "Failed to update order status");
      }
    },
    [user]
  );

  const handleRevert = useCallback(
    async (orderId: string, orderHistory: StatusHistoryEntry[] = []) => {
      if (orderHistory.length === 0) return;
      const lastEntry = orderHistory[orderHistory.length - 1];
      try {
        await updateOrderStatus(orderId, lastEntry.from, user!.id, user!.name, "Reverted status");
        toast.success(`Order status reverted to ${lastEntry.from}`);
      } catch (err: any) {
        toast.error(err.message || "Failed to revert order status");
      }
    },
    [user]
  );

  return (
    <div className="space-y-6">
      <Toaster richColors position="top-right" />
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-text-primary">Orders</h2>
          <p className="text-[14px] text-text-muted mt-1">
            Track and manage all orders
          </p>
        </div>
        <Link to="/orders/create">
          <AppButton>
            <Plus className="w-4 h-4" /> Create Order
          </AppButton>
        </Link>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
          <input
            placeholder="Search orders..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-card text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-text-muted shrink-0" />
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {filterStatuses.map((s) => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1.5 rounded-lg text-[13px] whitespace-nowrap transition-colors cursor-pointer ${statusFilter === s
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-text-secondary hover:bg-border"
                  }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Orders Table */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-card rounded-xl border border-border overflow-hidden"
        style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}
      >
        {loading ? (
          <div className="py-8"><ShimmerLoader /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px]">
              <thead>
                <tr className="border-b border-border bg-muted/30">

                  <th className="text-left text-[13px] text-text-muted font-medium px-5 py-3">
                    Hospital
                  </th>
                  <th className="text-left text-[13px] text-text-muted font-medium px-5 py-3">
                    Employee
                  </th>
                  <th className="text-left text-[13px] text-text-muted font-medium px-5 py-3">
                    Subtotal
                  </th>
                  <th className="text-left text-[13px] text-text-muted font-medium px-5 py-3">
                    GST
                  </th>
                  <th className="text-left text-[13px] text-text-muted font-medium px-5 py-3">
                    Total
                  </th>
                  <th className="text-left text-[13px] text-text-muted font-medium px-5 py-3">
                    Status
                  </th>
                  <th className="text-left text-[13px] text-text-muted font-medium px-5 py-3">
                    Date
                  </th>
                  <th className="text-right text-[13px] text-text-muted font-medium px-5 py-3">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((order) => (
                  <tr
                    key={order.id}
                    className="relative border-b border-border last:border-b-0 hover:bg-muted/30 transition-colors"
                  >

                    <td className="px-5 py-3.5 text-[14px] text-text-primary">
                      {order.hospitalName}
                    </td>
                    <td className="px-5 py-3.5 text-[14px] text-text-secondary">
                      {order.employeeName}
                    </td>
                    <td className="px-5 py-3.5 text-[14px] text-text-primary">
                      ₹{order.subtotal ? order.subtotal.toLocaleString("en-IN") : Math.round(order.totalRevenue / 1.18).toLocaleString("en-IN")}
                    </td>
                    <td className="px-5 py-3.5 text-[14px] text-text-muted">
                      ₹{order.totalTax ? order.totalTax.toLocaleString("en-IN") : Math.round(order.totalRevenue - (order.totalRevenue / 1.18)).toLocaleString("en-IN")}
                    </td>
                    <td className="px-5 py-3.5 text-[14px] text-text-primary font-medium">
                      ₹{(order.totalRevenue || order.amount).toLocaleString("en-IN")}
                    </td>
                    <td className="px-5 py-3.5">
                      <button
                        onClick={() => {
                          setSelectedOrderForStatus({ id: order.id, status: order.status });
                          setStatusModalOpen(true);
                        }}
                        disabled={!isAdmin || order.isLocked}
                        className={`inline-block ${!isAdmin || order.isLocked ? "cursor-default opacity-90" : "cursor-pointer hover:opacity-80 transition-opacity"}`}
                      >
                        <StatusBadge
                          label={statusConfig[order.status]?.label || order.status}
                          variant={statusConfig[order.status]?.variant || "default"}
                        />
                      </button>
                    </td>
                    <td className="px-5 py-3.5 text-[14px] text-text-muted">
                      {order.date}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1">
                        <HistoryTooltip history={order.statusHistory || []} />
                        {(order.statusHistory?.length ?? 0) > 0 && isAdmin && !order.isLocked && (
                          <button
                            onClick={() => handleRevert(order.id, order.statusHistory)}
                            className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-warning-soft text-text-muted hover:text-warning transition-colors cursor-pointer"
                            title={`Revert to ${statusConfig[order.statusHistory![order.statusHistory!.length - 1].from]?.label || order.statusHistory![order.statusHistory!.length - 1].from}`}
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-16 text-center text-[14px] text-text-muted">
                      No orders found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </motion.div>

      <AnimatePresence>
        {statusModalOpen && selectedOrderForStatus && (
          <StatusUpdateModal
            isOpen={statusModalOpen}
            onClose={() => {
              setStatusModalOpen(false);
              setTimeout(() => setSelectedOrderForStatus(null), 200);
            }}
            currentStatus={selectedOrderForStatus.status}
            onUpdateStatus={(newStatus) => handleStatusChange(selectedOrderForStatus.id, newStatus)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}