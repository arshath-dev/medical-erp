import { motion } from "motion/react";
import { BarChart3, TrendingUp, Users, Building2 } from "lucide-react";
import {
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip,
  LineChart, Line, XAxis, YAxis, CartesianGrid
} from "recharts";
import { useOrders } from "../hooks/useOrders";
import { useProducts } from "../hooks/useProducts";
import { useEmployees } from "../hooks/useEmployees";
import { useHospitals } from "../hooks/useHospitals";
import { ShimmerLoader } from "../components/shared/ShimmerLoader";
import { useMemo } from "react";

const COLORS = ["#0EA5A4", "#2563EB", "#16A34A", "#D97706", "#8B5CF6"];

function formatCurrency(val: number) {
  return "₹" + val.toLocaleString("en-IN");
}

export function ReportsPage() {
  const { orders, loading: ordersLoading } = useOrders();
  const { employees, loading: empLoading } = useEmployees();
  const { hospitals, loading: hospLoading } = useHospitals();
  const { products, loading: productsLoading } = useProducts();

  const categoryData = useMemo(() => {
    // Since orderItems are stored in subcollections now, calculating category 
    // revenue dynamically requires a complex multi-collection query.
    // Given the previous chart simply showed category distribution, we will 
    // show product category distribution natively from the products list.
    const cats: Record<string, number> = {};
    products.forEach(p => {
      cats[p.category] = (cats[p.category] || 0) + 1;
    });

    const entries = Object.entries(cats).sort((a, b) => b[1] - a[1]);
    const total = entries.reduce((s, e) => s + e[1], 0) || 1;

    return entries.map(([name, count]) => ({
      name,
      value: Math.round((count / total) * 100)
    })).slice(0, 5); // top 5
  }, [products]);

  const monthlyTrend = useMemo(() => {
    // Generate last 6 months 
    const trend = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      const mStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

      const monOrders = orders.filter(o => o.date.startsWith(mStr) && o.status === "approved");
      trend.push({
        month: d.toLocaleDateString('en-US', { month: 'short' }),
        revenue: monOrders.reduce((sum, o) => sum + o.totalRevenue, 0) / 100000, // converted to Lakhs for chart yAxis
        orders: monOrders.length
      });
    }
    return trend;
  }, [orders]);

  const totalRevenue = orders.filter(o => o.status === "approved").reduce((sum, o) => sum + o.totalRevenue, 0);

  if (ordersLoading || empLoading || hospLoading) {
    return <div className="py-8"><ShimmerLoader /></div>;
  }

  const summaryCards = [
    { label: "Total Revenue", value: formatCurrency(totalRevenue), icon: BarChart3, color: "text-primary", bg: "bg-primary-tint" },
    { label: "Growth Rate", value: "Real-time", icon: TrendingUp, color: "text-success", bg: "bg-success-soft" },
    { label: "Active Employees", value: employees.length.toString(), icon: Users, color: "text-info", bg: "bg-info-soft" },
    { label: "Hospital Partners", value: hospitals.length.toString(), icon: Building2, color: "text-warning", bg: "bg-warning-soft" },
  ];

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
          <h4 className="text-text-primary mb-6">Sales by Category</h4>
          <div className="h-[280px] flex items-center">
            {categoryData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={categoryData} cx="50%" cy="50%" innerRadius={70} outerRadius={100} paddingAngle={4} dataKey="value">
                    {categoryData.map((_, idx) => (
                      <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #E2E8F0" }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="w-full text-center text-text-muted text-[14px]">No category data available</div>
            )}
          </div>
          <div className="flex flex-wrap gap-4 justify-center mt-4">
            {categoryData.map((cat, idx) => (
              <div key={cat.name} className="flex items-center gap-2 text-[13px] text-text-secondary">
                <div className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[idx] }} />
                {cat.name} ({cat.value}%)
              </div>
            ))}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
