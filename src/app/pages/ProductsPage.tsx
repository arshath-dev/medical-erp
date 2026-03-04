import { useState } from "react";
import { Search, Filter, Plus, Package, Edit, Trash2 } from "lucide-react";
import { AppButton } from "../components/shared/AppButton";
import { StatusBadge } from "../components/shared/StatusBadge";
import { AppModal } from "../components/shared/AppModal";
import { AppInput } from "../components/shared/AppInput";
import { useAuth } from "../context/AuthContext";
import { motion } from "motion/react";
import { ShimmerLoader } from "../components/shared/ShimmerLoader";
import { useProducts, addProduct, updateProduct, deleteProduct, type Product } from "../hooks/useProducts";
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

export function ProductsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const { products, loading } = useProducts();
  const [search, setSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState("All");
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Form state
  const [form, setForm] = useState({
    name: "", category: "", costPrice: "", sellingPrice: "", stock: "", unit: "Units", gstRate: "18"
  });
  const [editingId, setEditingId] = useState<string | null>(null);

  const categories = ["All", ...Array.from(new Set(products.map((p) => p.category))).sort()];
  const filtered = products.filter(
    (p) =>
      p.isActive &&
      (filterCategory === "All" || p.category === filterCategory) &&
      (p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.id.toLowerCase().includes(search.toLowerCase()))
  );

  const handleAddOrEdit = async () => {
    if (!form.name || !form.category || !form.costPrice || !form.sellingPrice || !form.gstRate) {
      toast.error("Please fill in all required fields.");
      return;
    }
    setSaving(true);
    try {
      if (editingId) {
        await updateProduct(editingId, {
          name: form.name,
          category: form.category,
          costPrice: parseFloat(form.costPrice),
          sellingPrice: parseFloat(form.sellingPrice),
          stock: parseInt(form.stock) || 0,
          unit: form.unit,
          gstRate: parseFloat(form.gstRate) || 0,
        });
        toast.success("Product updated successfully!");
      } else {
        await addProduct({
          name: form.name,
          category: form.category,
          costPrice: parseFloat(form.costPrice),
          sellingPrice: parseFloat(form.sellingPrice),
          stock: parseInt(form.stock) || 0,
          unit: form.unit,
          isActive: true,
          gstRate: parseFloat(form.gstRate) || 0,
        });
        toast.success("Product added successfully!");
      }
      setForm({ name: "", category: "", costPrice: "", sellingPrice: "", stock: "", unit: "Units", gstRate: "18" });
      setEditingId(null);
      setModalOpen(false);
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
      category: product.category,
      costPrice: product.costPrice.toString(),
      sellingPrice: product.sellingPrice.toString(),
      stock: product.stock.toString(),
      unit: product.unit,
      gstRate: (product.gstRate ?? 18).toString(),
    });
    setModalOpen(true);
  };

  const handleDelete = async (id: string, name: string) => {
    if (confirm(`Are you sure you want to delete ${name}? This action cannot be undone.`)) {
      try {
        await deleteProduct(id);
        toast.success("Product deleted successfully!");
      } catch {
        toast.error("Failed to delete product.");
      }
    }
  };

  const handleOpenModal = () => {
    setEditingId(null);
    setForm({ name: "", category: "", costPrice: "", sellingPrice: "", stock: "", unit: "Units", gstRate: "18" });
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
            placeholder="Search products..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-card text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-text-muted" />
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setFilterCategory(cat)}
                className={`px-3 py-1.5 rounded-lg text-[13px] whitespace-nowrap transition-colors cursor-pointer ${filterCategory === cat
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-text-secondary hover:bg-border"
                  }`}
              >
                {cat}
              </button>
            ))}
          </div>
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
                  <th className="text-left text-[13px] text-text-muted font-medium px-6 py-3">Category</th>
                  {isAdmin && (
                    <th className="text-left text-[13px] text-text-muted font-medium px-6 py-3">Cost Price</th>
                  )}
                  <th className="text-left text-[13px] text-text-muted font-medium px-6 py-3">Selling Price</th>
                  <th className="text-left text-[13px] text-text-muted font-medium px-6 py-3">GST</th>
                  <th className="text-left text-[13px] text-text-muted font-medium px-6 py-3">Stock</th>
                  <th className="text-left text-[13px] text-text-muted font-medium px-6 py-3">Status</th>
                  {isAdmin && <th className="text-right text-[13px] text-text-muted font-medium px-6 py-3">Actions</th>}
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
                      <td className="px-6 py-3.5 text-[14px] text-text-muted">{product.category}</td>
                      {isAdmin && <td className="px-6 py-3.5 text-[14px] text-text-secondary">₹{product.costPrice}</td>}
                      <td className="px-6 py-3.5 text-[14px] text-text-primary font-medium">₹{product.sellingPrice}</td>
                      <td className="px-6 py-3.5 text-[14px] text-text-secondary">{product.gstRate ?? 18}%</td>
                      <td className="px-6 py-3.5 text-[14px] text-text-primary">{product.stock.toLocaleString()}</td>
                      <td className="px-6 py-3.5">
                        <StatusBadge label={status} variant={stockStatus[status]} />
                      </td>
                      {isAdmin && (
                        <td className="px-6 py-3.5">
                          <div className="flex items-center justify-end gap-2">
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
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={isAdmin ? 8 : 6} className="py-16 text-center text-[14px] text-text-muted">
                      No products found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </motion.div>

      {/* Add/Edit Product Modal */}
      <AppModal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? "Edit Product" : "Add New Product"}>
        <div className="space-y-4">
          <AppInput label="Product Name" placeholder="e.g., Amoxicillin 500mg" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <div className="grid grid-cols-2 gap-4">
            <AppInput label="Category" placeholder="e.g., Antibiotics" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
            <AppInput label="Unit" placeholder="e.g., Tablets, Box/100" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <AppInput label="Cost Price (₹)" placeholder="0.00" type="number" value={form.costPrice} onChange={(e) => setForm({ ...form, costPrice: e.target.value })} />
            <AppInput label="Selling Price (₹)" placeholder="0.00" type="number" value={form.sellingPrice} onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <AppInput label="GST Rate (%)" placeholder="18" type="number" value={form.gstRate} onChange={(e) => setForm({ ...form, gstRate: e.target.value })} />
            <AppInput label="Stock Quantity" placeholder="0" type="number" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} />
          </div>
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
