import { motion } from "motion/react";
import { BarChart3, TrendingUp, Users, Building2, Package, ShoppingCart, IndianRupee, Percent } from "lucide-react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import { useOrders } from "../hooks/useOrders";
import { useEmployees } from "../hooks/useEmployees";
import { useHospitals } from "../hooks/useHospitals";
import { fetchTopProducts, type TopProductEntry } from "../hooks/useProductOrders";
import { ShimmerLoader } from "../components/shared/ShimmerLoader";
import { useEffect, useMemo, useState } from "react";

const COLORS = ["#0EA5A4", "#2563EB", "#16A34A", "#D97706", "#8B5CF6"];

function formatCurrency(val: number) {
  return "₹" + val.toLocaleString("en-IN");
}

const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function ReportsPage() {
  const { orders, loading: ordersLoading } = useOrders();
  const { employees, loading: empLoading } = useEmployees();
  const { hospitals, loading: hospLoading } = useHospitals();

  const now = new Date();
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1); // 1-12
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());

  const [topProducts, setTopProducts] = useState<TopProductEntry[]>([]);
  const [topProductsLoading, setTopProductsLoading] = useState(true);

  useEffect(() => {
    fetchTopProducts(5)
      .then(setTopProducts)
      .finally(() => setTopProductsLoading(false));
  }, []);

  const years = useMemo(() => {
    const orderYears = orders.map(o => parseInt(o.month.split("-")[0])).filter(y => !isNaN(y));
    const set = new Set([now.getFullYear(), ...orderYears]);
    return Array.from(set).sort((a, b) => b - a);
  }, [orders]);

  const selectedMonthStr = `${selectedYear}-${String(selectedMonth).padStart(2, "0")}`;

  const monthlyOrders = useMemo(
    () => orders.filter(o => o.month === selectedMonthStr),
    [orders, selectedMonthStr]
  );

  const monthlyReport = useMemo(() => ({
    totalOrders: monthlyOrders.length,
    totalQuantity: monthlyOrders.reduce((s, o) => s + (o.totalQuantity || 0), 0),
    totalCost: monthlyOrders.reduce((s, o) => s + (o.totalCost || 0), 0),
    totalSellingValue: monthlyOrders.reduce((s, o) => s + (o.totalRevenue || 0), 0),
    totalGst: monthlyOrders.reduce((s, o) => s + (o.totalTax || 0), 0),
    totalProfit: monthlyOrders.reduce((s, o) => s + (o.totalProfit || 0), 0),
  }), [monthlyOrders]);

  const monthlyTrend = useMemo(() => {
    // Real revenue/orders trend for the last 6 months ending at the selected month.
    const trend = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(selectedYear, selectedMonth - 1 - i, 1);
      const mStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

      const monOrders = orders.filter(o => o.month === mStr);
      trend.push({
        month: d.toLocaleDateString('en-US', { month: 'short' }),
        revenue: monOrders.reduce((sum, o) => sum + o.totalRevenue, 0) / 100000, // Lakhs
        orders: monOrders.length
      });
    }
    return trend;
  }, [orders, selectedMonth, selectedYear]);

  const totalRevenue = orders.reduce((sum, o) => sum + o.totalRevenue, 0);

  if (ordersLoading || empLoading || hospLoading) {
    return <div className="py-8"><ShimmerLoader /></div>;
  }

  const summaryCards = [
    { label: "Total Revenue (All-time)", value: formatCurrency(totalRevenue), icon: BarChart3, color: "text-primary", bg: "bg-primary-tint" },
    { label: "Growth Rate", value: "Real-time", icon: TrendingUp, color: "text-success", bg: "bg-success-soft" },
    { label: "Active Employees", value: employees.length.toString(), icon: Users, color: "text-info", bg: "bg-info-soft" },
    { label: "Hospital Partners", value: hospitals.length.toString(), icon: Building2, color: "text-warning", bg: "bg-warning-soft" },
  ];

  const monthlyCards = [
    { label: "Total Orders", value: monthlyReport.totalOrders.toString(), icon: ShoppingCart, color: "text-info", bg: "bg-info-soft" },
    { label: "Products Sold", value: monthlyReport.totalQuantity.toLocaleString("en-IN"), icon: Package, color: "text-primary", bg: "bg-primary-tint" },
    { label: "Total Cost", value: formatCurrency(monthlyReport.totalCost), icon: IndianRupee, color: "text-warning", bg: "bg-warning-soft" },
    { label: "Total Selling Value", value: formatCurrency(monthlyReport.totalSellingValue), icon: BarChart3, color: "text-primary", bg: "bg-primary-tint" },
    { label: "Total GST", value: formatCurrency(monthlyReport.totalGst), icon: Percent, color: "text-info", bg: "bg-info-soft" },
    { label: "Total Profit", value: formatCurrency(monthlyReport.totalProfit), icon: TrendingUp, color: "text-success", bg: "bg-success-soft" },
  ];

  const maxTopProductRevenue = Math.max(1, ...topProducts.map(p => p.revenue));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-text-primary">Reports</h2>
        <p className="text-[14px] text-text-muted mt-1">Analytics and business insights</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 lg:gap-6">
        {summaryCards.map((card, i) => (
          <motion.div
            key={card.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            className="bg-card rounded-xl border border-border p-5"
            style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}
          >
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-xl ${card.bg} flex items-center justify-center`}>
                <card.icon className={`w-5 h-5 ${card.color}`} />
              </div>
              <div>
                <p className="text-[13px] text-text-muted">{card.label}</p>
                <p className="text-[20px] font-semibold text-text-primary" style={{ fontFamily: "var(--font-heading)" }}>{card.value}</p>
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Monthly Report */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-card rounded-xl border border-border p-6"
        style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h4 className="text-text-primary">Monthly Report</h4>
            <p className="text-[13px] text-text-muted mt-0.5">{monthNames[selectedMonth - 1]} {selectedYear}</p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(parseInt(e.target.value))}
              className="px-3 py-2 rounded-xl border border-border bg-card text-text-primary text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all appearance-none"
            >
              {monthNames.map((m, idx) => <option key={m} value={idx + 1}>{m}</option>)}
            </select>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(parseInt(e.target.value))}
              className="px-3 py-2 rounded-xl border border-border bg-card text-text-primary text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all appearance-none"
            >
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-4">
          {monthlyCards.map((card) => (
            <div key={card.label} className="rounded-xl border border-border p-4">
              <div className={`w-9 h-9 rounded-lg ${card.bg} flex items-center justify-center mb-3`}>
                <card.icon className={`w-4 h-4 ${card.color}`} />
              </div>
              <p className="text-[12px] text-text-muted">{card.label}</p>
              <p className="text-[16px] font-semibold text-text-primary mt-0.5" style={{ fontFamily: "var(--font-heading)" }}>{card.value}</p>
            </div>
          ))}
        </div>

        {monthlyReport.totalOrders === 0 && (
          <p className="text-center text-[13px] text-text-muted mt-6">No completed orders for {monthNames[selectedMonth - 1]} {selectedYear}</p>
        )}
      </motion.div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 lg:gap-6">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="bg-card rounded-xl border border-border p-6"
          style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}
        >
          <h4 className="text-text-primary mb-6">Revenue & Orders Trend</h4>
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthlyTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 13 }} />
                <YAxis yAxisId="left" axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 13 }} tickFormatter={(v) => `₹${Number(v).toFixed(1)}L`} />
                <YAxis yAxisId="right" orientation="right" axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 13 }} />
                <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #E2E8F0", boxShadow: "0 4px 16px rgba(0,0,0,0.08)" }} />
                <Line yAxisId="left" type="monotone" dataKey="revenue" stroke="#0EA5A4" strokeWidth={2} dot={{ r: 4 }} name="Revenue (Lakhs)" />
                <Line yAxisId="right" type="monotone" dataKey="orders" stroke="#2563EB" strokeWidth={2} dot={{ r: 4 }} name="Orders" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="bg-card rounded-xl border border-border p-6"
          style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}
        >
          <h4 className="text-text-primary mb-6">Top Products by Revenue</h4>
          {topProductsLoading ? (
            <div className="h-[280px]"><ShimmerLoader /></div>
          ) : topProducts.length > 0 ? (
            <div className="space-y-4">
              {topProducts.map((p, idx) => (
                <div key={p.productName}>
                  <div className="flex items-center justify-between text-[13px] mb-1.5">
                    <span className="text-text-primary font-medium truncate mr-2">{p.productName}</span>
                    <span className="text-text-muted shrink-0">{formatCurrency(p.revenue)} · {p.quantity} sold</span>
                  </div>
                  <div className="h-2 rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${(p.revenue / maxTopProductRevenue) * 100}%`, backgroundColor: COLORS[idx % COLORS.length] }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="h-[280px] flex items-center justify-center text-text-muted text-[14px]">No product sales data available</div>
          )}
        </motion.div>
      </div>
    </div>
  );
}
