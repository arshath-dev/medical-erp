import { useState, useEffect } from "react";
import { Search, Plus, X, Package, Building2, User, Calendar, Receipt, TrendingUp, ChevronRight, Loader2, Ban } from "lucide-react";
import { formatDate } from "../utils/dateFormat";
import { AppButton } from "../components/shared/AppButton";
import { StatusBadge } from "../components/shared/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { Link } from "react-router";
import { motion, AnimatePresence } from "motion/react";
import { useOrders, cancelOrder, type Order } from "../hooks/useOrders";
import { ShimmerLoader } from "../components/shared/ShimmerLoader";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../config/firebase";
import { Toaster, toast } from "sonner";

interface OrderItem {
  id: string;
  productId: string;
  productNameSnapshot: string;
  quantity: number;
  sellingPriceSnapshot: number;
  costPriceSnapshot: number;
  gstRateSnapshot: number;
  lineRevenue: number;
  lineBaseValue: number;
  lineTax: number;
  lineCost: number;
  lineProfit: number;
}

function formatCurrency(val: number) {
  return "₹" + Math.round(val).toLocaleString("en-IN");
}

// ── Order Detail Overlay ─────────────────────────────────────────────────────
function OrderDetailOverlay({
  order,
  onClose,
  isAdmin,
}: {
  order: Order;
  onClose: () => void;
  isAdmin: boolean;
}) {
  const [items, setItems] = useState<OrderItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getDocs(collection(db, "orders", order.id, "orderItems"))
      .then((snap) => {
        setItems(
          snap.docs.map((d) => ({ id: d.id, ...d.data() } as OrderItem))
        );
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [order.id]);

  const subtotal = order.subtotal || Math.round(order.totalRevenue / 1.18);
  const gst = order.totalTax || Math.round(order.totalRevenue - subtotal);
  const total = order.totalRevenue || order.amount;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Panel */}
      <motion.div
        initial={{ opacity: 0, y: 40, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 40, scale: 0.96 }}
        transition={{ type: "spring", damping: 28, stiffness: 350 }}
        className="relative bg-card rounded-2xl border border-border shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="flex items-start justify-between px-6 py-5 border-b border-border shrink-0">
          <div className="flex items-center gap-4">
            <div className="w-11 h-11 rounded-xl bg-primary-tint flex items-center justify-center shrink-0">
              <Receipt className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h3 className="text-text-primary text-[16px] font-semibold">Order Details</h3>
              <p className="text-[12px] text-text-muted mt-0.5 font-mono">{order.id}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-muted transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4 text-text-muted" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto">

          {/* Info Cards Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-6 pb-4">
            <div className="rounded-xl border border-border p-3.5 space-y-1.5">
              <div className="flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-primary" />
                <span className="text-[11px] text-text-muted uppercase tracking-wide">Hospital</span>
              </div>
              <p className="text-[13px] text-text-primary font-medium leading-snug">{order.hospitalName}</p>
            </div>

            <div className="rounded-xl border border-border p-3.5 space-y-1.5">
              <div className="flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-info" />
                <span className="text-[11px] text-text-muted uppercase tracking-wide">Employee</span>
              </div>
              <p className="text-[13px] text-text-primary font-medium">{order.employeeName}</p>
            </div>

            <div className="rounded-xl border border-border p-3.5 space-y-1.5">
              <div className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-warning" />
                <span className="text-[11px] text-text-muted uppercase tracking-wide">Date</span>
              </div>
              <p className="text-[13px] text-text-primary font-medium">{formatDate(order.date)}</p>
            </div>

            <div className="rounded-xl border border-border p-3.5 space-y-1.5">
              <div className="flex items-center gap-1.5">
                <Package className="w-3.5 h-3.5 text-success" />
                <span className="text-[11px] text-text-muted uppercase tracking-wide">Items</span>
              </div>
              <p className="text-[13px] text-text-primary font-medium">{loading ? "..." : items.length} products</p>
            </div>
          </div>

          {/* Products Table */}
          <div className="px-6 pb-4">
            <h4 className="text-[13px] font-medium text-text-secondary mb-3 flex items-center gap-2">
              <Package className="w-3.5 h-3.5" /> Products Ordered
            </h4>

            <div className="rounded-xl border border-border overflow-hidden">
              {loading ? (
                <div className="py-8"><ShimmerLoader /></div>
              ) : items.length === 0 ? (
                <div className="py-10 text-center text-[13px] text-text-muted">No items found</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[500px]">
                    <thead>
                      <tr className="border-b border-border bg-muted/30">
                        <th className="text-left text-[12px] text-text-muted font-medium px-4 py-2.5">Product</th>
                        <th className="text-right text-[12px] text-text-muted font-medium px-4 py-2.5">Qty</th>
                        <th className="text-right text-[12px] text-text-muted font-medium px-4 py-2.5">Base</th>
                        <th className="text-right text-[12px] text-text-muted font-medium px-4 py-2.5">GST</th>
                        {isAdmin && (
                          <th className="text-right text-[12px] text-text-muted font-medium px-4 py-2.5">Cost</th>
                        )}
                        <th className="text-right text-[12px] text-text-muted font-medium px-4 py-2.5">Revenue</th>
                        {isAdmin && (
                          <th className="text-right text-[12px] text-text-muted font-medium px-4 py-2.5">Profit</th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((item) => (
                        <tr key={item.id} className="border-b border-border last:border-b-0 hover:bg-muted/20 transition-colors">
                          <td className="px-4 py-3">
                            <p className="text-[13px] text-text-primary font-medium">{item.productNameSnapshot}</p>
                          </td>
                          <td className="px-4 py-3 text-[13px] text-text-primary text-right font-medium">{item.quantity}</td>
                          <td className="px-4 py-3 text-[13px] text-text-secondary text-right">{formatCurrency(item.lineBaseValue || (item.lineRevenue / 1.18))}</td>
                          <td className="px-4 py-3 text-[13px] text-text-muted text-right">{formatCurrency(item.lineTax || (item.lineRevenue - item.lineRevenue / 1.18))} <span className="text-[10px]">({item.gstRateSnapshot ?? 18}%)</span></td>
                          {isAdmin && (
                            <td className="px-4 py-3 text-[13px] text-text-secondary text-right">{formatCurrency(item.lineCost || (item.costPriceSnapshot * item.quantity))}</td>
                          )}
                          <td className="px-4 py-3 text-[13px] text-text-primary font-medium text-right">{formatCurrency(item.lineRevenue)}</td>
                          {isAdmin && (
                            <td className="px-4 py-3 text-[13px] text-success font-medium text-right">{formatCurrency(item.lineProfit)}</td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Totals */}
          <div className="px-6 pb-6">
            <div className="rounded-xl border border-border overflow-hidden">
              <div className="flex items-center justify-between px-5 py-3 border-b border-border bg-muted/20">
                <span className="text-[13px] text-text-muted">Subtotal (excl. GST)</span>
                <span className="text-[13px] text-text-primary">{formatCurrency(subtotal)}</span>
              </div>
              <div className="flex items-center justify-between px-5 py-3 border-b border-border">
                <span className="text-[13px] text-text-muted">GST</span>
                <span className="text-[13px] text-text-muted">{formatCurrency(gst)}</span>
              </div>
              {isAdmin && (
                <>
                  <div className="flex items-center justify-between px-5 py-3 border-b border-border">
                    <span className="text-[13px] text-text-muted">Total Cost</span>
                    <span className="text-[13px] text-text-secondary">{formatCurrency(order.totalCost || 0)}</span>
                  </div>
                  <div className="flex items-center justify-between px-5 py-3 border-b border-border">
                    <span className="text-[13px] text-text-muted flex items-center gap-1.5">
                      <TrendingUp className="w-3.5 h-3.5 text-success" /> Profit
                    </span>
                    <span className="text-[13px] text-success font-medium">{formatCurrency(order.totalProfit || 0)}</span>
                  </div>
                </>
              )}
              <div className="flex items-center justify-between px-5 py-4 bg-primary/5">
                <span className="text-[14px] text-text-primary font-semibold">Grand Total</span>
                <span className="text-[16px] text-primary font-bold">{formatCurrency(total)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-border shrink-0 flex justify-end">
          <AppButton variant="ghost" onClick={onClose}>Close</AppButton>
        </div>
      </motion.div>
    </div>
  );
}

// ── Orders List Page ─────────────────────────────────────────────────────────
export function OrdersPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const { orders, loading, refetch } = useOrders(isAdmin ? undefined : user?.id);
  const [search, setSearch] = useState("");
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const handleCancel = async (e: React.MouseEvent, order: Order) => {
    e.stopPropagation();
    if (!user) return;
    if (!confirm(`Cancel the order for ${order.hospitalName}? This restores stock and reverses revenue/incentive impact. This cannot be undone.`)) return;
    setCancellingId(order.id);
    try {
      await cancelOrder(order.id, user.id, user.name);
      toast.success("Order cancelled.");
      await refetch();
    } catch (e: any) {
      toast.error(e.message || "Failed to cancel order.");
    } finally {
      setCancellingId(null);
    }
  };

  const filtered = orders.filter(
    (o) =>
      o.id.toLowerCase().includes(search.toLowerCase()) ||
      o.hospitalName.toLowerCase().includes(search.toLowerCase()) ||
      (o.employeeName || "").toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <Toaster richColors position="top-right" />
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-text-primary">Orders</h2>
          <p className="text-[14px] text-text-muted mt-1">
            Track and manage all orders — click any row for details
          </p>
        </div>
        <Link to="/orders/create">
          <AppButton>
            <Plus className="w-4 h-4" /> Create Order
          </AppButton>
        </Link>
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
        <input
          placeholder="Search orders..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-card text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
        />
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
                  <th className="text-left text-[13px] text-text-muted font-medium px-5 py-3">Hospital</th>
                  <th className="text-left text-[13px] text-text-muted font-medium px-5 py-3">Employee</th>
                  <th className="text-left text-[13px] text-text-muted font-medium px-5 py-3">Subtotal</th>
                  <th className="text-left text-[13px] text-text-muted font-medium px-5 py-3">GST</th>
                  <th className="text-left text-[13px] text-text-muted font-medium px-5 py-3">Total</th>
                  <th className="text-left text-[13px] text-text-muted font-medium px-5 py-3">Date</th>
                  <th className="text-left text-[13px] text-text-muted font-medium px-5 py-3">Status</th>
                  <th className="text-right text-[13px] text-text-muted font-medium px-5 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((order) => {
                  const isCancelled = order.status === "Cancelled";
                  return (
                  <tr
                    key={order.id}
                    onClick={() => setSelectedOrder(order)}
                    className={`border-b border-border last:border-b-0 hover:bg-muted/30 transition-colors cursor-pointer group ${isCancelled ? "opacity-50" : ""}`}
                  >
                    <td className="px-5 py-3.5 text-[14px] text-text-primary font-medium">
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
                    <td className="px-5 py-3.5 text-[14px] text-text-primary font-semibold">
                      ₹{(order.totalRevenue || order.amount).toLocaleString("en-IN")}
                    </td>
                    <td className="px-5 py-3.5 text-[14px] text-text-muted">
                      {formatDate(order.date)}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge label={isCancelled ? "Cancelled" : "Active"} variant={isCancelled ? "error" : "success"} />
                    </td>
                    <td className="px-5 py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                      {isAdmin && !isCancelled ? (
                        <button
                          onClick={(e) => handleCancel(e, order)}
                          disabled={cancellingId === order.id}
                          className="w-8 h-8 rounded-lg inline-flex items-center justify-center hover:bg-destructive-soft text-text-muted hover:text-destructive transition-colors cursor-pointer disabled:opacity-50"
                          title="Cancel Order"
                        >
                          {cancellingId === order.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Ban className="w-4 h-4" />}
                        </button>
                      ) : (
                        <ChevronRight className="w-4 h-4 text-text-muted inline-block opacity-0 group-hover:opacity-100 transition-opacity" />
                      )}
                    </td>
                  </tr>
                  );
                })}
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

      {/* Order Detail Overlay */}
      <AnimatePresence>
        {selectedOrder && (
          <OrderDetailOverlay
            order={selectedOrder}
            onClose={() => setSelectedOrder(null)}
            isAdmin={isAdmin}
          />
        )}
      </AnimatePresence>
    </div>
  );
}