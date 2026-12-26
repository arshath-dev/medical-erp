import { useState } from "react";
import { Link } from "react-router";
import {
  Search, Plus, MapPin, Phone, Building2, User,
  Calendar, ShoppingCart, DollarSign, Clock, X, TrendingUp, Edit, Trash2, History, BookOpen
} from "lucide-react";
import { AppButton } from "../components/shared/AppButton";
import { AppModal } from "../components/shared/AppModal";
import { AppInput } from "../components/shared/AppInput";
import { StatusBadge } from "../components/shared/StatusBadge";
import { ShimmerLoader } from "../components/shared/ShimmerLoader";
import { motion, AnimatePresence } from "motion/react";
import { useAuth } from "../context/AuthContext";
import { useHospitals, addHospital, updateHospital, deleteHospital, type Hospital } from "../hooks/useHospitals";
import { useOrders, type Order } from "../hooks/useOrders";
import { formatDate } from "../utils/dateFormat";
import { Toaster, toast } from "sonner";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../config/firebase";

function formatCurrency(val: number) {
  return "₹" + val.toLocaleString("en-IN");
}

// ── Hospital Detail Overlay (with order history) ──
function HospitalDetailOverlay({ hospital, onClose }: { hospital: Hospital; onClose: () => void }) {
  const [tab, setTab] = useState<"info" | "orders">("info");
  const { orders, loading: ordersLoading } = useOrders();

  const hospitalOrders = orders
    .filter(o => o.hospitalId === hospital.id)
    .sort((a, b) => b.date.localeCompare(a.date));

  const stats = [
    { icon: ShoppingCart, label: "Total Orders", value: (hospital.lifetimeTotalOrders || 0).toString(), color: "text-primary", bg: "bg-primary-tint" },
    { icon: DollarSign, label: "Total Revenue", value: formatCurrency(hospital.lifetimeRevenue || 0), color: "text-success", bg: "bg-success-soft" },
    { icon: TrendingUp, label: "Total Profit", value: formatCurrency(hospital.lifetimeProfit || 0), color: "text-info", bg: "bg-info-soft" },
    { icon: Clock, label: "Last Order", value: formatDate(hospital.lastOrderDate), color: "text-warning", bg: "bg-warning-soft" },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <motion.div
        initial={{ opacity: 0, y: 40, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 40, scale: 0.96 }}
        transition={{ type: "spring", damping: 28, stiffness: 350 }}
        className="relative bg-card rounded-2xl border border-border shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="sticky top-0 z-10 bg-card/95 backdrop-blur-sm border-b border-border px-6 py-5 rounded-t-2xl shrink-0">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-primary-tint flex items-center justify-center shrink-0">
                <Building2 className="w-6 h-6 text-primary" />
              </div>
              <div>
                <h3 className="text-text-primary">{hospital.name}</h3>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-[13px] text-text-muted">{hospital.type}</span>
                  <span className="text-text-muted">&middot;</span>
                  <StatusBadge label={hospital.status} variant={hospital.status === "Active" ? "success" : "default"} />
                </div>
              </div>
            </div>
            <button onClick={onClose} className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-muted transition-colors cursor-pointer shrink-0">
              <X className="w-4 h-4 text-text-muted" />
            </button>
          </div>
          {/* Tabs */}
          <div className="flex gap-2 mt-4">
            <button
              onClick={() => setTab("info")}
              className={`px-4 py-1.5 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${tab === "info" ? "bg-primary text-white" : "bg-muted text-text-secondary hover:bg-border"}`}
            >
              Info
            </button>
            <button
              onClick={() => setTab("orders")}
              className={`px-4 py-1.5 rounded-lg text-[13px] font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${tab === "orders" ? "bg-primary text-white" : "bg-muted text-text-secondary hover:bg-border"}`}
            >
              <History className="w-3.5 h-3.5" />
              Order History {hospitalOrders.length > 0 && `(${hospitalOrders.length})`}
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          {tab === "info" ? (
            <div className="p-6 space-y-6">
              <div className="grid grid-cols-2 gap-3">
                {stats.map((stat) => (
                  <div key={stat.label} className="rounded-xl border border-border p-4 space-y-2">
                    <div className="flex items-center gap-2">
                      <div className={`w-8 h-8 rounded-lg ${stat.bg} flex items-center justify-center`}>
                        <stat.icon className={`w-4 h-4 ${stat.color}`} />
                      </div>
                      <span className="text-[12px] text-text-muted">{stat.label}</span>
                    </div>
                    <p className="text-[16px] text-text-primary font-semibold" style={{ fontFamily: "var(--font-heading)" }}>{stat.value}</p>
                  </div>
                ))}
              </div>

              {hospital.outstandingAmount > 0 && (
                <div className="rounded-xl bg-warning-soft border border-warning/20 p-4 flex items-center gap-3">
                  <DollarSign className="w-5 h-5 text-warning" />
                  <div>
                    <p className="text-[13px] text-warning font-medium">Outstanding Amount</p>
                    <p className="text-[15px] text-text-primary font-semibold">{formatCurrency(hospital.outstandingAmount)}</p>
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-border p-5 space-y-4">
                <h4 className="text-text-primary text-[15px]">Contact Information</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center shrink-0 mt-0.5"><User className="w-4 h-4 text-text-muted" /></div>
                    <div><p className="text-[12px] text-text-muted">Contact Person</p><p className="text-[14px] text-text-primary">{hospital.contactPerson}</p></div>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center shrink-0 mt-0.5"><Phone className="w-4 h-4 text-text-muted" /></div>
                    <div><p className="text-[12px] text-text-muted">Phone</p><p className="text-[14px] text-text-primary">{hospital.contact}</p></div>
                  </div>
                  <div className="flex items-start gap-3 sm:col-span-2">
                    <div className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center shrink-0 mt-0.5"><MapPin className="w-4 h-4 text-text-muted" /></div>
                    <div><p className="text-[12px] text-text-muted">Address</p><p className="text-[14px] text-text-primary">{hospital.address}</p></div>
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-muted/40 border border-border p-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <User className="w-3.5 h-3.5 text-text-muted" />
                  <span className="text-[13px] text-text-muted">Added by</span>
                  <span className="text-[13px] text-text-primary font-medium">{hospital.addedByName || "—"}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Calendar className="w-3.5 h-3.5 text-text-muted" />
                  <span className="text-[13px] text-text-muted">{formatDate(hospital.createdAt)}</span>
                </div>
              </div>
            </div>
          ) : (
            <div>
              {ordersLoading ? (
                <div className="p-6"><ShimmerLoader /></div>
              ) : hospitalOrders.length === 0 ? (
                <div className="py-16 text-center text-[14px] text-text-muted">No orders placed for this hospital yet</div>
              ) : (
                <>
                  {/* Orders summary strip */}
                  <div className="grid grid-cols-3 gap-3 px-6 py-4 border-b border-border bg-muted/30">
                    <div className="text-center">
                      <p className="text-[11px] text-text-muted uppercase tracking-wide">Orders</p>
                      <p className="text-[18px] font-semibold text-text-primary mt-0.5">{hospitalOrders.length}</p>
                    </div>
                    <div className="text-center">
                      <p className="text-[11px] text-text-muted uppercase tracking-wide">Total Revenue</p>
                      <p className="text-[18px] font-semibold text-primary mt-0.5">{formatCurrency(hospitalOrders.reduce((s, o) => s + o.totalRevenue, 0))}</p>
                    </div>
                    <div className="text-center">
                      <p className="text-[11px] text-text-muted uppercase tracking-wide">Total Profit</p>
                      <p className="text-[18px] font-semibold text-success mt-0.5">{formatCurrency(hospitalOrders.reduce((s, o) => s + o.totalProfit, 0))}</p>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[500px]">
                      <thead>
                        <tr className="border-b border-border bg-muted/20">
                          <th className="text-left text-[12px] text-text-muted font-medium px-6 py-3">Employee</th>
                          <th className="text-right text-[12px] text-text-muted font-medium px-6 py-3">Subtotal</th>
                          <th className="text-right text-[12px] text-text-muted font-medium px-6 py-3">Revenue</th>
                          <th className="text-right text-[12px] text-text-muted font-medium px-6 py-3">Profit</th>
                          <th className="text-left text-[12px] text-text-muted font-medium px-6 py-3">Date</th>
                        </tr>
                      </thead>
                      <tbody>
                        {hospitalOrders.map((order: Order) => (
                          <ExpandableOrderRow key={order.id} order={order} />
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        <div className="sticky bottom-0 bg-card/95 backdrop-blur-sm border-t border-border px-6 py-4 rounded-b-2xl shrink-0">
          <div className="flex items-center justify-end gap-3">
            <Link to={`/ledger?hospital=${hospital.id}`} onClick={onClose}>
              <AppButton variant="outline"><BookOpen className="w-4 h-4" /> View Ledger</AppButton>
            </Link>
            <AppButton variant="ghost" onClick={onClose}>Close</AppButton>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

export function HospitalsPage() {
  const { user } = useAuth();
  const { hospitals, loading, refetch } = useHospitals();
  const [search, setSearch] = useState("");
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [selectedHospital, setSelectedHospital] = useState<Hospital | null>(null);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", contactPerson: "", city: "", type: "Multi-Specialty", contact: "", address: "", email: "", gstNo: "", state: "", pincode: "", status: "Active" as "Active" | "Inactive" });

  const isAdmin = user?.role === "admin";

  const filtered = hospitals.filter(
    (h) => h.status !== "Inactive" && (h.name.toLowerCase().includes(search.toLowerCase()) || h.city.toLowerCase().includes(search.toLowerCase()))
  );

  const handleAddOrEdit = async () => {
    if (!form.name || !form.city || !form.contact) { toast.error("Please fill required fields."); return; }
    setSaving(true);
    try {
      if (editingId) {
        await updateHospital(editingId, {
          name: form.name, contactPerson: form.contactPerson, city: form.city, type: form.type, contact: form.contact, address: form.address,
          email: form.email, gstNo: form.gstNo, state: form.state, pincode: form.pincode, status: form.status
        });
        toast.success("Hospital updated!");
      } else {
        await addHospital({ name: form.name, contactPerson: form.contactPerson, city: form.city, type: form.type, contact: form.contact, address: form.address, email: form.email, gstNo: form.gstNo, state: form.state, pincode: form.pincode, status: form.status, addedBy: user!.id, addedByName: user?.name, createdAt: new Date().toISOString().split("T")[0] }, user!.id);
        toast.success("Hospital added!");
      }
      setForm({ name: "", contactPerson: "", city: "", type: "Multi-Specialty", contact: "", address: "", email: "", gstNo: "", state: "", pincode: "", status: "Active" });
      setEditingId(null);
      setAddModalOpen(false);
      await refetch();
    } catch { toast.error(editingId ? "Failed to update hospital." : "Failed to add hospital."); } finally { setSaving(false); }
  };

  const startEdit = (e: React.MouseEvent, hospital: Hospital) => {
    e.stopPropagation();
    setEditingId(hospital.id);
    setForm({
      name: hospital.name,
      contactPerson: hospital.contactPerson,
      city: hospital.city,
      type: hospital.type,
      contact: hospital.contact,
      address: hospital.address,
      email: hospital.email || "",
      gstNo: hospital.gstNo || "",
      state: hospital.state || "",
      pincode: hospital.pincode || "",
      status: hospital.status,
    });
    setAddModalOpen(true);
  };

  const handleDelete = async (e: React.MouseEvent, id: string, name: string) => {
    e.stopPropagation();
    if (confirm(`Are you sure you want to remove ${name}?`)) {
      try {
        await deleteHospital(id);
        toast.success("Hospital removed!");
        await refetch();
      } catch {
        toast.error("Failed to remove hospital.");
      }
    }
  };

  const handleOpenModal = () => {
    setEditingId(null);
    setForm({ name: "", contactPerson: "", city: "", type: "Multi-Specialty", contact: "", address: "", email: "", gstNo: "", state: "", pincode: "", status: "Active" });
    setAddModalOpen(true);
  };

  return (
    <div className="space-y-6">
      <Toaster richColors position="top-right" />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-text-primary">Hospitals</h2>
          <p className="text-[14px] text-text-muted mt-1">Manage hospital network ({filtered.length} hospitals)</p>
        </div>
        {isAdmin && (
          <AppButton onClick={handleOpenModal}><Plus className="w-4 h-4" /> Add Hospital</AppButton>
        )}
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
        <input placeholder="Search hospitals..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-card text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
      </div>

      {loading ? (
        <div className="py-8"><ShimmerLoader /></div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 lg:gap-6">
          {filtered.map((hospital, i) => (
            <motion.div key={hospital.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} whileHover={{ y: -2, boxShadow: "0 8px 30px rgba(0,0,0,0.06)" }} className="bg-card rounded-xl border border-border cursor-pointer transition-shadow" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }} onClick={() => setSelectedHospital(hospital)}>
              <div className="p-5">
                <div className="flex items-start justify-between mb-4">
                  <div className="w-10 h-10 rounded-xl bg-primary-tint flex items-center justify-center"><Building2 className="w-5 h-5 text-primary" /></div>
                  <div className="flex items-center gap-2">
                    <StatusBadge label={hospital.status} variant={hospital.status === "Active" ? "success" : "default"} />
                    {isAdmin && (
                      <div className="flex items-center gap-1">
                        <button onClick={(e) => startEdit(e, hospital)} className="w-7 h-7 rounded flex items-center justify-center hover:bg-muted text-text-muted hover:text-primary transition-colors">
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={(e) => handleDelete(e, hospital.id, hospital.name)} className="w-7 h-7 rounded flex items-center justify-center hover:bg-destructive-soft text-text-muted hover:text-destructive transition-colors">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
                <h4 className="text-text-primary mb-1">{hospital.name}</h4>
                <p className="text-[13px] text-text-muted mb-3">{hospital.type}</p>
                <div className="space-y-2 text-[13px] text-text-secondary">
                  <div className="flex items-center gap-2"><MapPin className="w-3.5 h-3.5 text-text-muted" />{hospital.city}</div>
                  <div className="flex items-center gap-2"><Phone className="w-3.5 h-3.5 text-text-muted" />{hospital.contact}</div>
                  <div className="flex items-center gap-2"><User className="w-3.5 h-3.5 text-text-muted" />{hospital.contactPerson}</div>
                </div>
                <div className="mt-4 pt-4 border-t border-border flex items-center justify-between">
                  <span className="text-[13px] text-text-muted">Total Orders</span>
                  <span className="text-[14px] font-medium text-text-primary">{hospital.lifetimeTotalOrders || 0}</span>
                </div>
              </div>
            </motion.div>
          ))}
          {filtered.length === 0 && <div className="col-span-3 py-16 text-center text-[14px] text-text-muted">No hospitals found</div>}
        </div>
      )}

      <AnimatePresence>
        {selectedHospital && <HospitalDetailOverlay hospital={selectedHospital} onClose={() => setSelectedHospital(null)} />}
      </AnimatePresence>

      <AppModal open={addModalOpen} onClose={() => setAddModalOpen(false)} title={editingId ? "Edit Hospital" : "Add New Hospital"}>
        <div className="space-y-4">
          <AppInput label="Hospital Name" placeholder="Enter hospital name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <AppInput label="Contact Person" placeholder="Dr. Full Name" value={form.contactPerson} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} />
          <div className="grid grid-cols-2 gap-4">
            <AppInput label="City" placeholder="e.g., Mumbai" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            <div className="space-y-1.5">
              <label className="text-[13px] text-text-secondary">Type</label>
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="w-full px-4 py-2.5 rounded-xl border border-border bg-card text-text-primary focus:outline-none focus:ring-2 focus:ring-primary/20 appearance-none">
                <option>Multi-Specialty</option>
                <option>Super Specialty</option>
                <option>Government</option>
              </select>
            </div>
          </div>
          <AppInput label="Contact Number" placeholder="+91 XXXXX XXXXX" value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })} />
          <AppInput label="Address" placeholder="Full address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />

          {/* Billing details — printed on the GST invoice and on the ledger
              statement sent to this hospital. */}
          <div className="grid grid-cols-2 gap-4">
            <AppInput label="Pincode" placeholder="620018" value={form.pincode} onChange={(e) => setForm({ ...form, pincode: e.target.value })} />
            <AppInput label="State" placeholder="Tamilnadu" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <AppInput label="GSTIN" placeholder="33AAAAA0000A1Z5" value={form.gstNo} onChange={(e) => setForm({ ...form, gstNo: e.target.value })} />
            <AppInput label="Email" type="email" placeholder="accounts@hospital.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div className="flex justify-end gap-3 pt-4">
            <AppButton variant="ghost" onClick={() => setAddModalOpen(false)}>Cancel</AppButton>
            <AppButton onClick={handleAddOrEdit} disabled={saving}><Building2 className="w-4 h-4" />{saving ? "Saving..." : (editingId ? "Save Changes" : "Add Hospital")}</AppButton>
          </div>
        </div>
      </AppModal>
    </div>
  );
}

function ExpandableOrderRow({ order }: { order: Order }) {
  const [expanded, setExpanded] = useState(false);
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const toggleExpand = async () => {
    if (!expanded && items.length === 0) {
      setLoading(true);
      try {
        const snap = await getDocs(collection(db, "orders", order.id, "orderItems"));
        setItems(snap.docs.map(d => d.data()));
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    }
    setExpanded(!expanded);
  };

  return (
    <>
      <tr onClick={toggleExpand} className="border-b border-border hover:bg-muted/30 transition-colors cursor-pointer">
        <td className="px-6 py-3 text-[13px] text-text-secondary">{order.employeeName}</td>
        <td className="px-6 py-3 text-[13px] text-text-primary text-right">{formatCurrency(order.subtotal || 0)}</td>
        <td className="px-6 py-3 text-[13px] text-text-primary font-medium text-right">{formatCurrency(order.totalRevenue)}</td>
        <td className="px-6 py-3 text-[13px] text-success font-medium text-right">{formatCurrency(order.totalProfit)}</td>
        <td className="px-6 py-3 text-[13px] text-text-muted">{formatDate(order.date)}</td>
      </tr>
      {expanded && (
        <tr className="bg-muted/10 border-b border-border">
          <td colSpan={5} className="px-6 py-4">
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              {loading ? (
                <div className="p-4 text-center text-[13px] text-text-muted">Loading items...</div>
              ) : items.length === 0 ? (
                <div className="p-4 text-center text-[13px] text-text-muted">No items found</div>
              ) : (
                <table className="w-full">
                  <thead>
                    <tr className="bg-muted/30 border-b border-border">
                      <th className="text-left text-[11px] text-text-muted font-medium px-4 py-2 uppercase tracking-wide">Product</th>
                      <th className="text-right text-[11px] text-text-muted font-medium px-4 py-2 uppercase tracking-wide">Qty</th>
                      <th className="text-right text-[11px] text-text-muted font-medium px-4 py-2 uppercase tracking-wide">Price</th>
                      <th className="text-right text-[11px] text-text-muted font-medium px-4 py-2 uppercase tracking-wide">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item, idx) => (
                      <tr key={idx} className="border-b border-border last:border-b-0">
                        <td className="px-4 py-2 text-[13px] text-text-primary">{item.productNameSnapshot}</td>
                        <td className="px-4 py-2 text-[13px] text-text-primary text-right">{item.quantity}</td>
                        <td className="px-4 py-2 text-[13px] text-text-secondary text-right">{formatCurrency(item.sellingPriceSnapshot)}</td>
                        <td className="px-4 py-2 text-[13px] text-text-primary font-medium text-right">{formatCurrency(item.lineRevenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
