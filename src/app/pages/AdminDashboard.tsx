import { useMemo, useState } from "react";
import { DollarSign, ShoppingCart, AlertTriangle, ArrowUpRight, TrendingUp, FileText, Clock, CheckCircle2 } from "lucide-react";
import { KpiCard } from "../components/shared/KpiCard";
import { motion } from "motion/react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  AreaChart, Area, Legend,
} from "recharts";
import { Link } from "react-router";
import { useOrders } from "../hooks/useOrders";
import { useMonthlyReports } from "../hooks/useMonthlyReports";
import { useInvoices } from "../hooks/useInvoices";
import { useEmployees } from "../hooks/useEmployees";
import { ShimmerLoader } from "../components/shared/ShimmerLoader";
import { formatDate } from "../utils/dateFormat";
import { StatusBadge } from "../components/shared/StatusBadge";
import { getPeriodRange, type PeriodFilterKind } from "../utils/periodFilter";

function formatCurrency(val: number) {
  return "₹" + val.toLocaleString("en-IN");
}

function todayMonthStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function todayDateStr() {
  return new Date().toISOString().split("T")[0];
}

export function AdminDashboard() {
  const { orders, loading: ordersLoading } = useOrders();
  const { reports, loading: reportsLoading } = useMonthlyReports();
  const { invoices, loading: invoicesLoading } = useInvoices();
  const { employees, loading: empLoading } = useEmployees();

  const [periodKind, setPeriodKind] = useState<PeriodFilterKind>("current");
  const [specificMonth, setSpecificMonth] = useState(todayMonthStr());
  const [customStart, setCustomStart] = useState(todayDateStr());
  const [customEnd, setCustomEnd] = useState(todayDateStr());

  const { start, end, label } = useMemo(
    () => getPeriodRange(periodKind, specificMonth, customStart, customEnd),
    [periodKind, specificMonth, customStart, customEnd]
  );

  const filteredOrders = useMemo(
    () => orders.filter((o) => o.status !== "Cancelled" && o.date >= start && o.date <= end),
    [orders, start, end]
  );

  // Order Trend chart stays order-based (Total Orders is an operational count, unrelated to payment).
  const orderTrend = useMemo(() => {
    const map = new Map<string, number>();
    filteredOrders.forEach((o) => map.set(o.date, (map.get(o.date) || 0) + 1));
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, orders]) => ({
        label: new Date(date).toLocaleDateString("en-US", { day: "numeric", month: "short" }),
        orders,
      }));
  }, [filteredOrders]);

  // Revenue/Profit only realize once an invoice is actually Paid — gated on paidAt, not order/invoice creation.
  const paidInvoicesInPeriod = useMemo(() => {
    return invoices.filter((i) => {
      if (i.status !== "Paid" || !i.paidAt) return false;
      const paidDate = i.paidAt.split("T")[0];
      return paidDate >= start && paidDate <= end;
    });
  }, [invoices, start, end]);

  const revenueProfitTrend = useMemo(() => {
    const map = new Map<string, { revenue: number; profit: number }>();
    paidInvoicesInPeriod.forEach((inv) => {
      const paidDate = inv.paidAt!.split("T")[0];
      const revenue = inv.invoiceSnapshot.subtotal;
      const profit = inv.invoiceSnapshot.items.reduce((s, it) => s + (it.lineProfit || 0), 0);
      const entry = map.get(paidDate) || { revenue: 0, profit: 0 };
      entry.revenue += revenue;
      entry.profit += profit;
      map.set(paidDate, entry);
    });
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, v]) => ({
        label: new Date(date).toLocaleDateString("en-US", { day: "numeric", month: "short" }),
        ...v,
      }));
  }, [paidInvoicesInPeriod]);

  if (ordersLoading || reportsLoading || invoicesLoading || empLoading) {
    return <div className="py-8"><ShimmerLoader /></div>;
  }

  // Revenue/Profit — only Paid invoices within the period contribute.
  const totalRevenue = paidInvoicesInPeriod.reduce((sum, i) => sum + i.invoiceSnapshot.subtotal, 0);
  const totalProfit = paidInvoicesInPeriod.reduce(
    (sum, i) => sum + i.invoiceSnapshot.items.reduce((s, it) => s + (it.lineProfit || 0), 0),
    0
  );
  const totalOrders = filteredOrders.length;

  // Invoice status counts, scoped to invoices generated within the period (excluding cancelled).
  const invoicesInPeriod = invoices.filter((i) => i.status !== "Cancelled" && i.invoiceDate >= start && i.invoiceDate <= end);
  const generatedInvoices = invoicesInPeriod.length;
  const pendingInvoicesCount = invoicesInPeriod.filter((i) => i.status !== "Paid").length;
  const paidInvoicesCount = invoicesInPeriod.filter((i) => i.status === "Paid").length;

  // Overdue Invoices is a live/operational stat — stays unfiltered by period.
  const overdueInvoices = invoices.filter((i) => i.status === "Overdue").length;

  const recentOrders = [...orders].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 5);

  const currentMonthStr = todayMonthStr();
  const currentMonthReports = reports.filter(r => r.month === currentMonthStr);
  const topEmployees = [...currentMonthReports].sort((a, b) => b.totalRevenue - a.totalRevenue).slice(0, 5).map(report => {
    const emp = employees.find(e => e.id === report.employeeId);
    return {
      name: emp?.name ?? report.employeeId,
      revenue: report.totalRevenue,
      orders: report.totalOrders,
      salaryCredited: report.salaryCredited,
      incentivePaid: report.incentivePaid,
    };
  });

  const periodButtons: { kind: PeriodFilterKind; label: string }[] = [
    { kind: "current", label: "Current Month" },
    { kind: "previous", label: "Previous Month" },
    { kind: "specific", label: "Specific Month" },
    { kind: "custom", label: "Custom Range" },
  ];

  return (
    <div className="space-y-8">
      {/* Period Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex gap-1.5 flex-wrap">
          {periodButtons.map((b) => (
            <button
              key={b.kind}
              onClick={() => setPeriodKind(b.kind)}
              className={`px-3 py-1.5 rounded-lg text-[13px] whitespace-nowrap transition-colors cursor-pointer ${periodKind === b.kind
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-text-secondary hover:bg-border"
                }`}
            >
              {b.label}
            </button>
          ))}
        </div>
        {periodKind === "specific" && (
          <input
            type="month"
            value={specificMonth}
            onChange={(e) => setSpecificMonth(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-border bg-card text-text-primary text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
          />
        )}
        {periodKind === "custom" && (
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-border bg-card text-text-primary text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
            />
            <span className="text-text-muted text-[13px]">to</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-border bg-card text-text-primary text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
            />
          </div>
        )}
        <span className="text-[13px] text-text-muted">{label}</span>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6">
        <KpiCard
          title="Total Revenue"
          value={totalRevenue}
          prefix="₹"
          icon={DollarSign}
        />
        <KpiCard
          title="Total Profit"
          value={totalProfit}
          prefix="₹"
          icon={TrendingUp}
          iconColor="text-success"
          iconBg="bg-success-soft"
        />
        <KpiCard
          title="Total Orders"
          value={totalOrders}
          icon={ShoppingCart}
          iconColor="text-info"
          iconBg="bg-info-soft"
        />
        <KpiCard
          title="Overdue Invoices"
          value={overdueInvoices}
          icon={AlertTriangle}
          iconColor="text-destructive"
          iconBg="bg-destructive-soft"
        />
        <KpiCard
          title="Generated Invoices"
          value={generatedInvoices}
          icon={FileText}
          iconColor="text-primary"
          iconBg="bg-primary-tint"
        />
        <KpiCard
          title="Pending Invoices"
          value={pendingInvoicesCount}
          icon={Clock}
          iconColor="text-warning"
          iconBg="bg-warning-soft"
        />
        <KpiCard
          title="Paid Invoices"
          value={paidInvoicesCount}
          icon={CheckCircle2}
          iconColor="text-success"
          iconBg="bg-success-soft"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 lg:gap-6">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="bg-card rounded-xl border border-border p-6" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
          <div className="flex items-center justify-between mb-6">
            <div><h4 className="text-text-primary">Revenue & Profit</h4><p className="text-[13px] text-text-muted mt-0.5">{label} — Paid invoices only</p></div>
          </div>
          <div className="h-[260px]">
            {revenueProfitTrend.length === 0 ? (
              <div className="h-full flex items-center justify-center text-[13px] text-text-muted">No paid invoices in this period</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={revenueProfitTrend} barSize={16}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 12 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 13 }} tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`} />
                  <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #E2E8F0", boxShadow: "0 4px 16px rgba(0,0,0,0.08)", fontFamily: "Manrope" }} formatter={(value: number, name: string) => [formatCurrency(value), name]} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="revenue" name="Revenue" fill="#0EA5A4" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="profit" name="Profit" fill="#16A34A" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="bg-card rounded-xl border border-border p-6" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
          <div className="flex items-center justify-between mb-6">
            <div><h4 className="text-text-primary">Order Trend</h4><p className="text-[13px] text-text-muted mt-0.5">{label}</p></div>
          </div>
          <div className="h-[260px]">
            {orderTrend.length === 0 ? (
              <div className="h-full flex items-center justify-center text-[13px] text-text-muted">No orders in this period</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={orderTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 12 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 13 }} allowDecimals={false} />
                  <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #E2E8F0", boxShadow: "0 4px 16px rgba(0,0,0,0.08)", fontFamily: "Manrope" }} />
                  <defs><linearGradient id="orderGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#0EA5A4" stopOpacity={0.15} /><stop offset="95%" stopColor="#0EA5A4" stopOpacity={0} /></linearGradient></defs>
                  <Area type="monotone" dataKey="orders" name="Orders" stroke="#0EA5A4" strokeWidth={2} fill="url(#orderGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </motion.div>
      </div>

      {/* Recent Orders & Top Employees */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 lg:gap-6">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }} className="xl:col-span-2 bg-card rounded-xl border border-border" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
          <div className="flex items-center justify-between px-6 py-4 border-b border-border">
            <h4 className="text-text-primary">Recent Orders</h4>
            <Link to="/orders"><button className="flex items-center gap-1 text-[13px] text-primary hover:text-primary-hover transition-colors cursor-pointer">View All <ArrowUpRight className="w-3.5 h-3.5" /></button></Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border">

                  <th className="text-left text-[13px] text-text-muted font-medium px-6 py-3">Hospital</th>
                  <th className="text-left text-[13px] text-text-muted font-medium px-6 py-3">Amount</th>
                  <th className="text-left text-[13px] text-text-muted font-medium px-6 py-3">Date</th>
                </tr>
              </thead>
              <tbody>
                {recentOrders.map((order) => (
                  <tr key={order.id} className={`border-b border-border last:border-b-0 hover:bg-muted/50 transition-colors ${order.status === "Cancelled" ? "opacity-50" : ""}`}>

                    <td className="px-6 py-3.5 text-[14px] text-text-primary">
                      {order.hospitalName}
                      {order.status === "Cancelled" && <span className="ml-2 text-[11px] text-destructive">(Cancelled)</span>}
                    </td>
                    <td className="px-6 py-3.5 text-[14px] text-text-primary">{formatCurrency(order.totalRevenue)}</td>
                    <td className="px-6 py-3.5 text-[14px] text-text-muted">{formatDate(order.date)}</td>
                  </tr>
                ))}
                {recentOrders.length === 0 && <tr><td colSpan={4} className="py-8 text-center text-text-muted text-[14px]">No recent orders</td></tr>}
              </tbody>
            </table>
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }} className="bg-card rounded-xl border border-border flex flex-col" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
          <div className="px-6 py-4 border-b border-border shrink-0">
            <h4 className="text-text-primary">Top Employees</h4>
            <p className="text-[13px] text-text-muted mt-0.5">This month</p>
          </div>
          <div className="p-4 space-y-3 flex-1 overflow-y-auto">
            {topEmployees.map((emp, i) => (
              <div key={emp.name} className="flex items-center gap-3 p-3 rounded-xl hover:bg-muted/50 transition-colors">
                <div className="w-9 h-9 rounded-full bg-primary-soft flex items-center justify-center shrink-0"><span className="text-[13px] font-medium text-primary">#{i + 1}</span></div>
                <div className="min-w-0 flex-1"><p className="text-[14px] text-text-primary truncate">{emp.name}</p><p className="text-[13px] text-text-muted">{emp.orders} orders</p></div>
                <div className="text-right shrink-0"><p className="text-[14px] font-medium text-text-primary">{formatCurrency(emp.revenue)}</p><div className="flex items-center gap-1.5 justify-end mt-0.5"><StatusBadge label={emp.salaryCredited ? "Salary Paid" : "Pending"} variant={emp.salaryCredited ? "success" : "warning"} /></div></div>
              </div>
            ))}
            {topEmployees.length === 0 && <div className="py-8 text-center text-text-muted text-[14px]">No employee data for this month</div>}
          </div>
          <div className="px-4 pb-4 pt-2 border-t border-border shrink-0">
            <Link to="/employees"><button className="w-full flex items-center justify-center gap-1 text-[13px] text-primary hover:text-primary-hover transition-colors cursor-pointer py-2.5 rounded-xl hover:bg-muted">View All Employees <ArrowUpRight className="w-3.5 h-3.5" /></button></Link>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
