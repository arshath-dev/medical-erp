import { useState, useEffect } from "react";
import { Trash2, Plus, ShoppingCart, AlertCircle } from "lucide-react";
import { AppButton } from "../components/shared/AppButton";
import { useAuth } from "../context/AuthContext";
import { motion } from "motion/react";
import { useProducts, type Product } from "../hooks/useProducts";
import { useHospitals, type Hospital } from "../hooks/useHospitals";
import { createOrder } from "../hooks/useOrders";
import { ShimmerLoader } from "../components/shared/ShimmerLoader";
import { Toaster, toast } from "sonner";
import { useNavigate } from "react-router";

interface OrderLine {
  productId: string;
  quantity: number;
  sellingPrice: number;
}

export function CreateOrderPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { products, loading: productsLoading } = useProducts();
  const { hospitals, loading: hospitalsLoading } = useHospitals();

  const [hospitalId, setHospitalId] = useState("");
  const [lines, setLines] = useState<OrderLine[]>([{ productId: "", quantity: 1, sellingPrice: 0 }]);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const activeProducts = products.filter((p) => p.isActive && p.stock > 0);
  const activeHospitals = hospitals.filter((h) => h.status === "Active");

  const addLine = () => setLines([...lines, { productId: "", quantity: 1, sellingPrice: 0 }]);
  const removeLine = (idx: number) => setLines(lines.filter((_, i) => i !== idx));

  const updateLine = (idx: number, field: keyof OrderLine, value: string | number) => {
    const updated = [...lines];
    if (field === "productId") {
      const product = activeProducts.find((p) => p.id === value);
      updated[idx] = { ...updated[idx], productId: value as string, sellingPrice: product ? product.sellingPrice : 0 };
    } else {
      (updated[idx] as unknown as Record<string, number | string>)[field] = value;
    }
    setLines(updated);
  };

  const getProduct = (id: string): Product | undefined => activeProducts.find((p) => p.id === id);
  const selectedHospital: Hospital | undefined = activeHospitals.find((h) => h.id === hospitalId);
  const validLines = lines.filter((l) => l.productId && l.quantity > 0 && l.sellingPrice > 0);

  const totalAmount = validLines.reduce((s, l) => s + l.sellingPrice * l.quantity, 0);

  const handleSubmit = async () => {
    if (!hospitalId || validLines.length === 0) { toast.error("Select a hospital and at least one product."); return; }

    // Validate stock
    for (const l of validLines) {
        const product = getProduct(l.productId);
        if (product && l.quantity > product.stock) {
            toast.error(`Quantity for ${product.name} exceeds available stock (${product.stock}).`);
            return;
        }
    }

    setSubmitting(true);
    try {
      const orderLines = validLines.map((l) => {
        const product = getProduct(l.productId)!;
        return {
          productId: l.productId,
          productName: product.name,
          costPrice: product.costPrice,
          sellingPrice: l.sellingPrice,
          quantity: l.quantity,
          gstRate: product.gstRate || 18, // Fallback to 18% if missing
          batchCode: product.batchCode,
          hsnCode: product.hsnCode,
          accessionNumber: product.accessionNumber,
        };
      });
      await createOrder(hospitalId, selectedHospital!.name, user!.id, user!.name, orderLines);
      toast.success("Order submitted for approval!");
      setTimeout(() => navigate("/orders"), 1000);
    } catch (e) {
      toast.error("Failed to submit order. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (productsLoading || hospitalsLoading) return <div className="py-8"><ShimmerLoader /></div>;

  return (
    <div className="space-y-6 max-w-4xl">
      <Toaster richColors position="top-right" />
      <div>
        <h2 className="text-text-primary">Create Order</h2>
        <p className="text-[14px] text-text-muted mt-1">Add products and submit for approval</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Order Form */}
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="lg:col-span-2 bg-card rounded-xl border border-border p-6 space-y-6" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
          {/* Hospital */}
          <div className="space-y-1.5">
            <label className="text-[13px] text-text-secondary">Hospital</label>
            <select value={hospitalId} onChange={(e) => setHospitalId(e.target.value)} className="w-full px-4 py-2.5 rounded-xl border border-border bg-card text-text-primary focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all appearance-none">
              <option value="">Select Hospital</option>
              {activeHospitals.map((h) => <option key={h.id} value={h.id}>{h.name} — {h.city}</option>)}
            </select>
          </div>

          {/* Product Lines */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <label className="text-[13px] text-text-secondary">Products</label>
              <AppButton variant="ghost" size="sm" onClick={addLine}><Plus className="w-3.5 h-3.5" /> Add Product</AppButton>
            </div>

            <div className="hidden sm:grid sm:grid-cols-[1fr_80px_110px_90px_40px] gap-3 items-end">
              <label className="text-[12px] text-text-muted">Product</label>
              <label className="text-[12px] text-text-muted">Qty</label>
              <label className="text-[12px] text-text-muted">Selling Price</label>
              <label className="text-[12px] text-text-muted">Line Total</label>
              <span />
            </div>

            {lines.map((line, idx) => {
              const product = getProduct(line.productId);
              const lineTotal = line.sellingPrice * line.quantity;
              const isBelowBase = product && line.sellingPrice < product.sellingPrice;

              return (
                <motion.div key={idx} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} className="flex flex-col sm:grid sm:grid-cols-[1fr_80px_110px_90px_40px] gap-3 items-start sm:items-center">
                  {/* Product Select */}
                  <div className="w-full">
                    <label className="text-[12px] text-text-muted sm:hidden mb-1 block">Product</label>
                    <select value={line.productId} onChange={(e) => updateLine(idx, "productId", e.target.value)} className="w-full px-4 py-2.5 rounded-xl border border-border bg-card text-text-primary focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all appearance-none">
                      <option value="">Select Product</option>
                      {activeProducts.map((p) => <option key={p.id} value={p.id}>{p.name} — Base ₹{p.sellingPrice}</option>)}
                    </select>
                  </div>

                  {/* Quantity */}
                  <div className="w-full sm:w-auto">
                    <div className="flex items-center justify-between sm:block">
                      <label className="text-[12px] text-text-muted sm:hidden mb-1 block">Qty</label>
                      {product && (
                        <span className="text-[11px] text-text-muted sm:hidden mb-1 block">Avail: {product.stock}</span>
                      )}
                    </div>
                    <input type="number" min={1} max={product?.stock || undefined} value={line.quantity} onChange={(e) => updateLine(idx, "quantity", parseInt(e.target.value) || 1)} className={`w-full px-3 py-2.5 rounded-xl border bg-card text-text-primary focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all text-center ${product && line.quantity > product.stock ? "border-destructive text-destructive" : "border-border"}`} />
                    {product && (
                      <p className="hidden sm:block text-[11px] text-text-muted mt-1 text-center">Avail: {product.stock}</p>
                    )}
                  </div>

                  {/* Selling Price */}
                  <div className="w-full sm:w-auto">
                    <label className="text-[12px] text-text-muted sm:hidden mb-1 block">Selling Price</label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[13px] text-text-muted">₹</span>
                      <input type="number" min={0} step={1} value={line.sellingPrice || ""} onChange={(e) => updateLine(idx, "sellingPrice", parseFloat(e.target.value) || 0)} disabled={!line.productId} className={`w-full pl-7 pr-3 py-2.5 rounded-xl border bg-card text-text-primary focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all disabled:opacity-40 disabled:cursor-not-allowed ${isBelowBase ? "border-warning ring-1 ring-warning/20" : "border-border"}`} />
                    </div>
                    {isBelowBase && (
                      <p className="flex items-center gap-1 text-[11px] text-warning mt-1">
                        <AlertCircle className="w-3 h-3" /> Below base price (₹{product.sellingPrice})
                      </p>
                    )}
                  </div>

                  {/* Line Total */}
                  <div className="w-full sm:w-auto text-[14px] text-text-primary py-2.5 sm:py-0">
                    <span className="sm:hidden text-[12px] text-text-muted mr-2">Total:</span>
                    {line.productId ? `₹${lineTotal.toLocaleString()}` : "—"}
                  </div>

                  {/* Remove */}
                  {lines.length > 1 && (
                    <button onClick={() => removeLine(idx)} className="p-2.5 rounded-xl hover:bg-destructive-soft transition-colors text-text-muted hover:text-destructive cursor-pointer">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </motion.div>
              );
            })}
          </div>

          {/* Notes */}
          <div className="space-y-1.5">
            <label className="text-[13px] text-text-secondary">Order Notes <span className="text-text-muted">(optional)</span></label>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Any special instructions..." rows={3} className="w-full px-4 py-2.5 rounded-xl border border-border bg-card text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all resize-none" />
          </div>
        </motion.div>

        {/* Order Summary Panel */}
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="bg-card rounded-xl border border-border p-6 h-fit sticky top-24" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
          <h4 className="text-text-primary mb-4">Order Summary</h4>
          <div className="space-y-3">
            {validLines.map((line, idx) => {
              const product = getProduct(line.productId);
              if (!product) return null;
              return (
                <div key={idx} className="flex justify-between text-[13px]">
                  <span className="text-text-secondary truncate mr-2">{product.name} x{line.quantity}</span>
                  <span className="text-text-primary shrink-0">₹{(line.sellingPrice * line.quantity).toLocaleString()}</span>
                </div>
              );
            })}
            {validLines.length === 0 && <p className="text-[13px] text-text-muted text-center py-4">No products added yet</p>}
          </div>

          <div className="border-t border-border mt-4 pt-4 space-y-3">
            <div className="flex justify-between">
              <span className="text-[13px] text-text-muted">Items</span>
              <span className="text-[14px] text-text-primary">{validLines.length}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[14px] text-text-secondary">Total Amount</span>
              <span className="text-[16px] font-semibold text-text-primary" style={{ fontFamily: "var(--font-heading)" }}>₹{totalAmount.toLocaleString()}</span>
            </div>
          </div>

          {selectedHospital && (
            <div className="border-t border-border mt-4 pt-4">
              <p className="text-[12px] text-text-muted mb-1">Billing To</p>
              <p className="text-[14px] text-text-primary">{selectedHospital.name}</p>
              <p className="text-[12px] text-text-muted">{selectedHospital.city}</p>
            </div>
          )}

          <AppButton fullWidth size="lg" className="mt-6" disabled={!hospitalId || validLines.length === 0 || submitting} onClick={() => {
            if (!submitting) handleSubmit();
          }}>
            <ShoppingCart className="w-4 h-4" /> {submitting ? "Submitting..." : "Submit Order"}
          </AppButton>
          <p className="text-[11px] text-text-muted text-center mt-3">Order will be submitted for approval</p>
        </motion.div>
      </div>
    </div>
  );
}
