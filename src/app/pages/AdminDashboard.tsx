import { DollarSign, ShoppingCart, Clock, AlertTriangle, ArrowUpRight } from "lucide-react";
import { KpiCard } from "../components/shared/KpiCard";
import { StatusBadge } from "../components/shared/StatusBadge";
import { motion } from "motion/react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  AreaChart, Area,
} from "recharts";
import { Link } from "react-router";
import { useOrders } from "../hooks/useOrders";
import { useMonthlyReports } from "../hooks/useMonthlyReports";
import { useInvoices } from "../hooks/useInvoices";
import { useEmployees } from "../hooks/useEmployees";
import { ShimmerLoader } from "../components/shared/ShimmerLoader";

function formatCurrency(val: number) {
  return "₹" + val.toLocaleString("en-IN");
}

const statusMap: Record<string, "success" | "warning" | "info" | "error" | "default"> = {
  approved: "success",
  pending: "warning",
  rejected: "error",
  reverted: "default",
};

export function AdminDashboard() {
  const { orders, loading: ordersLoading } = useOrders();
  const { reports, loading: reportsLoading } = useMonthlyReports();
  const { invoices, loading: invoicesLoading } = useInvoices();
  const { employees, loading: empLoading } = useEmployees();

  if (ordersLoading || reportsLoading || invoicesLoading || empLoading) {
    return <div className="py-8"><ShimmerLoader /></div>;
  }

  // Calculate KPIs
  const totalRevenue = orders.filter(o => o.status === "approved").reduce((sum, o) => sum + o.totalRevenue, 0);
  const totalOrders = orders.length;
  const pendingOrders = orders.filter(o => o.status === "pending").length;
  const overdueInvoices = invoices.filter(i => i.status === "Overdue").length;

  // Chart data (mock format but can be adapted, right now just doing simple aggregations for demonstration)
  // For production, these would group by exact date/month
  const revenueData = [
    { month: "Sep", revenue: 420000 },
    { month: "Oct", revenue: 380000 },
    { month: "Nov", revenue: 510000 },
    { month: "Dec", revenue: 470000 },
    { month: "Jan", revenue: 620000 },
    { month: "Feb", revenue: totalRevenue > 0 ? totalRevenue : 580000 }, // injecting live data here for current month demo
  ];

  const orderTrend = [
    { day: "Mon", orders: 42 },
    { day: "Tue", orders: 38 },
    { day: "Wed", orders: 55 },
    { day: "Thu", orders: 47 },
    { day: "Fri", orders: 63 },
    { day: "Sat", orders: 31 },
    { day: "Sun", orders: totalOrders > 0 ? totalOrders : 18 },
  ];

  const recentOrders = [...orders].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 5);

  const d = new Date();
  const currentMonthStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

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

  return (
    <div className="space-y-8">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 lg:gap-6">
        <KpiCard
          title="Total Revenue"
          value={totalRevenue}
          prefix="₹"
          change="12.5%"
          changeType="up"
          icon={DollarSign}
        />
        <KpiCard
          title="Total Orders"
          value={totalOrders}
          change="8.2%"
          changeType="up"
          icon={ShoppingCart}
          iconColor="text-success"
          iconBg="bg-success-soft"
        />
        <KpiCard
          title="Pending Orders"
          value={pendingOrders}
          change="3"
          changeType="down"
          icon={Clock}
          iconColor="text-warning"
          iconBg="bg-warning-soft"
        />
        <KpiCard
          title="Overdue Invoices"
          value={overdueInvoices}
          change="2"
          changeType="up"
          icon={AlertTriangle}
          iconColor="text-destructive"
          iconBg="bg-destructive-soft"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 lg:gap-6">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="bg-card rounded-xl border border-border p-6" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
          <div className="flex items-center justify-between mb-6">
            <div><h4 className="text-text-primary">Revenue Overview</h4><p className="text-[13px] text-text-muted mt-0.5">Last 6 months</p></div>
          </div>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={revenueData} barSize={32}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 13 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 13 }} tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`} />
                <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #E2E8F0", boxShadow: "0 4px 16px rgba(0,0,0,0.08)", fontFamily: "Manrope" }} formatter={(value: number) => [formatCurrency(value), "Revenue"]} />
                <Bar dataKey="revenue" fill="#0EA5A4" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="bg-card rounded-xl border border-border p-6" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
          <div className="flex items-center justify-between mb-6">
            <div><h4 className="text-text-primary">Order Trend</h4><p className="text-[13px] text-text-muted mt-0.5">This week</p></div>
          </div>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={orderTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 13 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 13 }} />
                <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #E2E8F0", boxShadow: "0 4px 16px rgba(0,0,0,0.08)", fontFamily: "Manrope" }} />
                <defs><linearGradient id="orderGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#0EA5A4" stopOpacity={0.15} /><stop offset="95%" stopColor="#0EA5A4" stopOpacity={0} /></linearGradient></defs>
                <Area type="monotone" dataKey="orders" stroke="#0EA5A4" strokeWidth={2} fill="url(#orderGrad)" />
              </AreaChart>
            </ResponsiveContainer>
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
                  <th className="text-left text-[13px] text-text-muted font-medium px-6 py-3">Status</th>
                  <th className="text-left text-[13px] text-text-muted font-medium px-6 py-3">Date</th>
                </tr>
              </thead>
              <tbody>
                {recentOrders.map((order) => (
                  <tr key={order.id} className="border-b border-border last:border-b-0 hover:bg-muted/50 transition-colors">

                    <td className="px-6 py-3.5 text-[14px] text-text-primary">{order.hospitalName}</td>
                    <td className="px-6 py-3.5 text-[14px] text-text-primary">{formatCurrency(order.totalRevenue)}</td>
                    <td className="px-6 py-3.5"><StatusBadge label={order.status} variant={statusMap[order.status] || "default"} /></td>
                    <td className="px-6 py-3.5 text-[14px] text-text-muted">{order.date}</td>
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