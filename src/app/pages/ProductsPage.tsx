import { useState } from "react";
import { Search, Plus, Package, Edit, Trash2, History, X, Loader2 } from "lucide-react";
import { AppButton } from "../components/shared/AppButton";
import { StatusBadge } from "../components/shared/StatusBadge";
import { AppModal } from "../components/shared/AppModal";
import { AppInput } from "../components/shared/AppInput";
import { useAuth } from "../context/AuthContext";
import { motion, AnimatePresence } from "motion/react";
import { ShimmerLoader } from "../components/shared/ShimmerLoader";
import { useProducts, addProduct, updateProduct, deleteProduct, type Product } from "../hooks/useProducts";
import { useProductOrderHistory, type ProductOrderEntry } from "../hooks/useProductOrders";
import { formatDate } from "../utils/dateFormat";
import { Toaster, toast } from "sonner";

const stockStatus: Record<string, "success" | "warning" | "error"> = {
  "In Stock": "success",
  "Low Stock": "warning",
  "Out of Stock": "error",
};

function getStockStatus(stock: number) {
  if (stock === 0) return "Out of Stock";
  if (stock < 100) return "Low Stock";
  return "In Stock";
}

function formatCurrency(n: number) {
  return "₹" + n.toLocaleString("en-IN");
}

// ── Product Order History Overlay ──
function ProductHistoryOverlay({ product, onClose }: { product: Product; onClose: () => void }) {
  const { history, loading, error } = useProductOrderHistory(product.id);

  const totalRevenue = history.reduce((s, h) => s + h.lineRevenue, 0);
  const totalProfit = history.reduce((s, h) => s + h.lineProfit, 0);
  const totalQty = history.reduce((s, h) => s + h.quantity, 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        onClick={onClose}
      />
      <motion.div
        initial={{ opacity: 0, y: 40, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 40, scale: 0.96 }}
        transition={{ type: "spring", damping: 28, stiffness: 350 }}
        className="relative bg-card rounded-2xl border border-border shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="flex items-start justify-between px-6 py-5 border-b border-border shrink-0">
          <div>
            <h3 className="text-text-primary text-[17px] font-semibold">{product.name}</h3>
            <p className="text-[13px] text-text-muted mt-0.5">Order History — {history.length} orders</p>
          </div>
          <button onClick={onClose} className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-muted transition-colors cursor-pointer shrink-0">
            <X className="w-4 h-4 text-text-muted" />
          </button>
        </div>

        {/* Summary */}
        {!loading && history.length > 0 && (
          <div className="grid grid-cols-3 gap-3 px-6 py-4 border-b border-border bg-muted/30 shrink-0">
            <div className="text-center">
              <p className="text-[12px] text-text-muted uppercase tracking-wide">Total Qty Sold</p>
              <p className="text-[18px] font-semibold text-text-primary mt-0.5">{totalQty}</p>
            </div>
            <div className="text-center">
              <p className="text-[12px] text-text-muted uppercase tracking-wide">Total Revenue</p>
              <p className="text-[18px] font-semibold text-primary mt-0.5">{formatCurrency(totalRevenue)}</p>
            </div>
            <div className="text-center">
              <p className="text-[12px] text-text-muted uppercase tracking-wide">Total Profit</p>
              <p className="text-[18px] font-semibold text-success mt-0.5">{formatCurrency(totalProfit)}</p>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-text-muted">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span className="text-[14px]">Loading order history...</span>
            </div>
          ) : error ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 px-6">
              <div className="w-10 h-10 rounded-xl bg-destructive-soft flex items-center justify-center">
                <X className="w-5 h-5 text-destructive" />
              </div>
              <p className="text-[14px] text-destructive font-medium text-center">Failed to load order history</p>
              <p className="text-[12px] text-text-muted text-center max-w-xs">{error}</p>
            </div>
          ) : history.length === 0 ? (
            <div className="py-16 text-center text-[14px] text-text-muted">
              No orders placed for this product yet
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px]">
                <thead>
                  <tr className="border-b border-border bg-muted/20">
                    <th className="text-left text-[12px] text-text-muted font-medium px-6 py-3">Hospital</th>
                    <th className="text-left text-[12px] text-text-muted font-medium px-6 py-3">Employee</th>
                    <th className="text-right text-[12px] text-text-muted font-medium px-6 py-3">Qty</th>
                    <th className="text-right text-[12px] text-text-muted font-medium px-6 py-3">Price</th>
                    <th className="text-right text-[12px] text-text-muted font-medium px-6 py-3">Revenue</th>
                    <th className="text-right text-[12px] text-text-muted font-medium px-6 py-3">Profit</th>
                    <th className="text-left text-[12px] text-text-muted font-medium px-6 py-3">Date</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((entry, i) => (
                    <tr key={i} className="border-b border-border last:border-b-0 hover:bg-muted/30 transition-colors">
                      <td className="px-6 py-3 text-[13px] text-text-primary">{entry.hospitalName}</td>
                      <td className="px-6 py-3 text-[13px] text-text-secondary">{entry.employeeName}</td>
                      <td className="px-6 py-3 text-[13px] text-text-primary text-right">{entry.quantity}</td>
                      <td className="px-6 py-3 text-[13px] text-text-secondary text-right">{formatCurrency(entry.sellingPrice)}</td>
                      <td className="px-6 py-3 text-[13px] text-text-primary font-medium text-right">{formatCurrency(entry.lineRevenue)}</td>
                      <td className="px-6 py-3 text-[13px] text-success font-medium text-right">{formatCurrency(entry.lineProfit)}</td>
                      <td className="px-6 py-3 text-[13px] text-text-muted">{formatDate(entry.date)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-border shrink-0 flex justify-end">
          <AppButton variant="ghost" onClick={onClose}>Close</AppButton>
        </div>
      </motion.div>
    </div>
  );
}

// ── Main Products Page ──
export function ProductsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const { products, loading, refetch } = useProducts();
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [historyProduct, setHistoryProduct] = useState<Product | null>(null);

  // Form state
  const [form, setForm] = useState({
    name: "", costPrice: "", sellingPrice: "", stock: "", batchCode: "", hsnCode: "", accessionNumber: "", gstRate: "18"
  });
  const [editingId, setEditingId] = useState<string | null>(null);

  const filtered = products.filter(
    (p) =>
      p.isActive &&
      (p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.id.toLowerCase().includes(search.toLowerCase()))
  );

  const handleAddOrEdit = async () => {
    if (!form.name || !form.costPrice || !form.sellingPrice || !form.gstRate) {
      toast.error("Please fill in all required fields.");
      return;
    }
    setSaving(true);
    try {
      if (editingId) {
        await updateProduct(editingId, {
          name: form.name,
          costPrice: parseFloat(form.costPrice),
          sellingPrice: parseFloat(form.sellingPrice),
          stock: parseInt(form.stock) || 0,
          batchCode: form.batchCode,
          hsnCode: form.hsnCode,
          accessionNumber: form.accessionNumber,
          gstRate: parseFloat(form.gstRate) || 0,
        });
        toast.success("Product updated successfully!");
      } else {
        await addProduct({
          name: form.name,
          costPrice: parseFloat(form.costPrice),
          sellingPrice: parseFloat(form.sellingPrice),
          stock: parseInt(form.stock) || 0,
          batchCode: form.batchCode,
          hsnCode: form.hsnCode,
          accessionNumber: form.accessionNumber,
          isActive: true,
          gstRate: parseFloat(form.gstRate) || 0,
        });
        toast.success("Product added successfully!");
      }
      setForm({ name: "", costPrice: "", sellingPrice: "", stock: "", batchCode: "", hsnCode: "", accessionNumber: "", gstRate: "18" });
      setEditingId(null);
      setModalOpen(false);
      await refetch();
    } catch {
      toast.error(editingId ? "Failed to update product." : "Failed to add product.");
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (product: Product) => {
    setEditingId(product.id);
    setForm({
      name: product.name,
      costPrice: product.costPrice.toString(),
      sellingPrice: product.sellingPrice.toString(),
      stock: product.stock.toString(),
      batchCode: product.batchCode || "",
      hsnCode: product.hsnCode || "",
      accessionNumber: product.accessionNumber || "",
      gstRate: (product.gstRate ?? 18).toString(),
    });
    setModalOpen(true);
  };

  const handleDelete = async (id: string, name: string) => {
    if (confirm(`Are you sure you want to delete ${name}? This action cannot be undone.`)) {
      try {
        await deleteProduct(id);
        toast.success("Product deleted successfully!");
        await refetch();
      } catch {
        toast.error("Failed to delete product.");
      }
    }
  };

  const handleOpenModal = () => {
    setEditingId(null);
    setForm({ name: "", costPrice: "", sellingPrice: "", stock: "", batchCode: "", hsnCode: "", accessionNumber: "", gstRate: "18" });
    setModalOpen(true);
  };

  return (
    <div className="space-y-6">
      <Toaster richColors position="top-right" />
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-text-primary">Products</h2>
          <p className="text-[14px] text-text-muted mt-1">Manage your product inventory ({filtered.length} products)</p>
        </div>
        {isAdmin && (
          <AppButton onClick={handleOpenModal}>
            <Plus className="w-4 h-4" /> Add Product
          </AppButton>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
          <input
            placeholder="Search by product name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-card text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
          />
        </div>
      </div>

      {/* Table */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-card rounded-xl border border-border overflow-hidden"
        style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}
      >
        {loading ? (
          <div className="p-6"><ShimmerLoader /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  <th className="text-left text-[13px] text-text-muted font-medium px-6 py-3">Product</th>
                  <th className="text-left text-[13px] text-text-muted font-medium px-6 py-3">Batch Code</th>
                  <th className="text-left text-[13px] text-text-muted font-medium px-6 py-3">HSN Code</th>
                  <th className="text-left text-[13px] text-text-muted font-medium px-6 py-3">Accession No.</th>
                  {isAdmin && (
                    <th className="text-left text-[13px] text-text-muted font-medium px-6 py-3">Cost Price</th>
                  )}
                  <th className="text-left text-[13px] text-text-muted font-medium px-6 py-3">Selling Price</th>
                  <th className="text-left text-[13px] text-text-muted font-medium px-6 py-3">GST</th>
                  <th className="text-left text-[13px] text-text-muted font-medium px-6 py-3">Stock</th>
                  <th className="text-left text-[13px] text-text-muted font-medium px-6 py-3">Status</th>
                  <th className="text-right text-[13px] text-text-muted font-medium px-6 py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((product) => {
                  const status = getStockStatus(product.stock);
                  return (
                    <tr key={product.id} className="border-b border-border last:border-b-0 hover:bg-muted/30 transition-colors">
                      <td className="px-6 py-3.5">
                        <div>
                          <p className="text-[14px] text-text-primary font-medium">{product.name}</p>
                          <p className="text-[12px] text-text-muted">{product.id}</p>
                        </div>
                      </td>
                      <td className="px-6 py-3.5 text-[14px] text-text-muted">{product.batchCode || "—"}</td>
                      <td className="px-6 py-3.5 text-[14px] text-text-muted">{product.hsnCode || "—"}</td>
                      <td className="px-6 py-3.5 text-[14px] text-text-muted">{product.accessionNumber || "—"}</td>
                      {isAdmin && <td className="px-6 py-3.5 text-[14px] text-text-secondary">₹{product.costPrice}</td>}
                      <td className="px-6 py-3.5 text-[14px] text-text-primary font-medium">₹{product.sellingPrice}</td>
                      <td className="px-6 py-3.5 text-[14px] text-text-secondary">{product.gstRate ?? 18}%</td>
                      <td className="px-6 py-3.5 text-[14px] text-text-primary">{product.stock.toLocaleString()}</td>
                      <td className="px-6 py-3.5">
                        <StatusBadge label={status} variant={stockStatus[status]} />
                      </td>
                      <td className="px-6 py-3.5">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => setHistoryProduct(product)}
                            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-muted text-text-muted hover:text-info transition-colors cursor-pointer"
                            title="View Order History"
                          >
                            <History className="w-4 h-4" />
                          </button>
                          {isAdmin && (
                            <>
                              <button
                                onClick={() => startEdit(product)}
                                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-muted text-text-muted hover:text-primary transition-colors cursor-pointer"
                                title="Edit Product"
                              >
                                <Edit className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleDelete(product.id, product.name)}
                                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-destructive-soft text-text-muted hover:text-destructive transition-colors cursor-pointer"
                                title="Delete Product"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={isAdmin ? 10 : 9} className="py-16 text-center text-[14px] text-text-muted">
                      No products found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </motion.div>

      {/* Product History Overlay */}
      <AnimatePresence>
        {historyProduct && (
          <ProductHistoryOverlay product={historyProduct} onClose={() => setHistoryProduct(null)} />
        )}
      </AnimatePresence>

      {/* Add/Edit Product Modal */}
      <AppModal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? "Edit Product" : "Add New Product"}>
        <div className="space-y-4">
          <AppInput label="Product Name" placeholder="e.g., Amoxicillin 500mg" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <div className="grid grid-cols-2 gap-4">
            <AppInput label="Cost Price (₹)" placeholder="0.00" type="number" value={form.costPrice} onChange={(e) => setForm({ ...form, costPrice: e.target.value })} />
            <AppInput label="Selling Price (₹)" placeholder="0.00" type="number" value={form.sellingPrice} onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <AppInput label="GST Rate (%)" placeholder="18" type="number" value={form.gstRate} onChange={(e) => setForm({ ...form, gstRate: e.target.value })} />
            <AppInput label="Stock Quantity" placeholder="0" type="number" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <AppInput label="Batch Code (optional)" placeholder="e.g., BATCH-2026-001" value={form.batchCode} onChange={(e) => setForm({ ...form, batchCode: e.target.value })} />
            <AppInput label="HSN Code (optional)" placeholder="e.g., 3005" value={form.hsnCode} onChange={(e) => setForm({ ...form, hsnCode: e.target.value })} />
          </div>
          <AppInput label="Accession Number (optional)" placeholder="e.g., ACC-2026-001" value={form.accessionNumber} onChange={(e) => setForm({ ...form, accessionNumber: e.target.value })} />
          <div className="flex justify-end gap-3 pt-4">
            <AppButton variant="ghost" onClick={() => setModalOpen(false)}>Cancel</AppButton>
            <AppButton onClick={handleAddOrEdit} disabled={saving}>
              <Package className="w-4 h-4" /> {saving ? "Saving..." : (editingId ? "Save Changes" : "Add Product")}
            </AppButton>
          </div>
        </div>
      </AppModal>
    </div>
  );
}
