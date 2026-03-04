import {
  DollarSign,
  ShoppingCart,
  Building2,
  Percent,
  CheckCircle2,
  Clock,
  TrendingUp,
} from "lucide-react";
import { KpiCard } from "../components/shared/KpiCard";
import { StatusBadge } from "../components/shared/StatusBadge";
import { motion } from "motion/react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { useAuth } from "../context/AuthContext";
import { useEmployees } from "../hooks/useEmployees";
import { useMonthlyReports } from "../hooks/useMonthlyReports";
import { useOrders } from "../hooks/useOrders";
import { ShimmerLoader } from "../components/shared/ShimmerLoader";

function formatCurrency(val: number) {
  return "₹" + val.toLocaleString("en-IN");
}
function formatMonth(yyyyMm: string) {
  const date = new Date(`${yyyyMm}-01`);
  return date.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

export function EmployeeDashboard() {
  const { user } = useAuth();
  const { employees, payrolls, loading: empLoading } = useEmployees(user?.id);
  const { reports, loading: repLoading } = useMonthlyReports(user?.id);
  const { orders, loading: ordLoading } = useOrders(user?.id);

  if (empLoading || repLoading || ordLoading) return <div className="py-8"><ShimmerLoader /></div>;

  const employee = employees.find(e => e.id === user?.id);
  const payroll = user?.id ? payrolls.get(user.id) : undefined;
  if (!employee) return <div className="py-8 text-center text-text-muted">Employee data not found</div>;

  const d = new Date();
  const currentMonthStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

  const currentReport = reports.find(r => r.month === currentMonthStr) || {
    totalRevenue: 0,
    totalProfit: 0,
    totalOrders: 0,
    incentiveEarned: 0,
    salaryCredited: false,
    incentivePaid: false,
    salaryAmount: payroll?.baseSalary ?? 0,
  };

  const allReports = [...reports].sort((a, b) => a.month.localeCompare(b.month));
  const lifetime = {
    totalRevenue: allReports.reduce((sum, r) => sum + r.totalRevenue, 0),
    totalIncentiveEarned: allReports.reduce((sum, r) => sum + (r.incentiveEarned || 0), 0),
    monthsWorked: allReports.length,
  };

  const chartData = allReports.map((r) => ({
    month: formatMonth(r.month),
    revenue: r.totalRevenue,
    profit: r.totalProfit,
  }));

  const recentOrders = [...orders]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 5)
    .map((o) => {
      const sub = o.subtotal ? o.subtotal : Math.round(o.totalRevenue / 1.18);
      const tax = o.totalTax ? o.totalTax : Math.round(o.totalRevenue - sub);
      const total = o.totalRevenue || o.amount;

      return {
        id: o.id,
        action: `Order ${o.status.toUpperCase()} for ${o.hospitalName} (Subtotal: ₹${sub.toLocaleString("en-IN")} + GST: ₹${tax.toLocaleString("en-IN")} = Total: ₹${total.toLocaleString("en-IN")})`,
        time: new Date(o.date).toLocaleDateString(),
        type: o.status === "approved" ? "success" : o.status === "pending" ? "info" : "default",
      };
    });

  const typeColors: Record<string, string> = {
    success: "bg-success",
    info: "bg-info",
    default: "bg-text-muted",
  };

  return (
    <div className="space-y-8">
      {/* ── KPI Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 lg:gap-6">
        <KpiCard
          title="My Revenue"
          value={currentReport.totalRevenue}
          prefix="₹"
          change="Real-time"
          changeType="up"
          icon={DollarSign}
        />
        <KpiCard
          title="My Orders"
          value={currentReport.totalOrders}
          change="Live"
          changeType="up"
          icon={ShoppingCart}
          iconColor="text-success"
          iconBg="bg-success-soft"
        />
        <KpiCard
          title="My Hospitals"
          value={payroll?.hospitalsCount ?? 0}
          change="Live"
          changeType="up"
          icon={Building2}
          iconColor="text-info"
          iconBg="bg-info-soft"
        />
        <KpiCard
          title="Incentive Earned"
          value={currentReport.incentiveEarned}
          prefix="₹"
          icon={Percent}
          iconColor="text-warning"
          iconBg="bg-warning-soft"
        />
      </div>

      {/* ── Compensation & Payout Status ── */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 lg:gap-6">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="bg-card rounded-xl border border-border" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
          <div className="px-6 py-4 border-b border-border">
            <h4 className="text-text-primary">My Compensation</h4>
            <p className="text-[13px] text-text-muted mt-0.5">Read-only — managed by admin</p>
          </div>
          <div className="p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-primary-tint flex items-center justify-center shrink-0"><DollarSign className="w-4 h-4 text-primary" /></div>
                <div><p className="text-[12px] text-text-muted">Base Salary</p><p className="text-[16px] text-text-primary font-semibold" style={{ fontFamily: "var(--font-heading)" }}>{formatCurrency(payroll?.baseSalary ?? 0)}<span className="text-[12px] text-text-muted font-normal ml-1">/month</span></p></div>
              </div>
            </div>
            <div className="border-t border-border" />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-success-soft flex items-center justify-center shrink-0"><Percent className="w-4 h-4 text-success" /></div>
                <div><p className="text-[12px] text-text-muted">Incentive Percentage</p><p className="text-[16px] text-text-primary font-semibold" style={{ fontFamily: "var(--font-heading)" }}>{payroll?.incentivePercentage ?? 0}%<span className="text-[12px] text-text-muted font-normal ml-1">of monthly profit</span></p></div>
              </div>
            </div>
            <div className="border-t border-border" />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-warning-soft flex items-center justify-center shrink-0"><TrendingUp className="w-4 h-4 text-warning" /></div>
                <div><p className="text-[12px] text-text-muted">This Month Profit</p><p className="text-[16px] text-text-primary font-semibold" style={{ fontFamily: "var(--font-heading)" }}>{formatCurrency(currentReport.totalProfit)}</p></div>
              </div>
            </div>
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="bg-card rounded-xl border border-border" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
          <div className="px-6 py-4 border-b border-border">
            <h4 className="text-text-primary">Payout Status</h4>
            <p className="text-[13px] text-text-muted mt-0.5">Current month — {formatMonth(currentMonthStr)}</p>
          </div>
          <div className="p-6 space-y-4">
            <div className="rounded-xl border border-border p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${currentReport.salaryCredited ? "bg-success-soft" : "bg-warning-soft"}`}>{currentReport.salaryCredited ? <CheckCircle2 className="w-5 h-5 text-success" /> : <Clock className="w-5 h-5 text-warning" />}</div>
                <div><p className="text-[14px] text-text-primary font-medium">Salary</p><p className="text-[13px] text-text-muted">{formatCurrency(currentReport.salaryAmount || payroll?.baseSalary || 0)}</p></div>
              </div>
              <StatusBadge label={currentReport.salaryCredited ? "Credited" : "Pending"} variant={currentReport.salaryCredited ? "success" : "warning"} />
            </div>

            <div className="rounded-xl border border-border p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${currentReport.incentivePaid ? "bg-success-soft" : "bg-destructive-soft"}`}>{currentReport.incentivePaid ? <CheckCircle2 className="w-5 h-5 text-success" /> : <Clock className="w-5 h-5 text-destructive" />}</div>
                <div><p className="text-[14px] text-text-primary font-medium">Incentive</p><p className="text-[13px] text-text-muted">{formatCurrency(currentReport.incentiveEarned || 0)}</p></div>
              </div>
              <StatusBadge label={currentReport.incentivePaid ? "Paid" : "Due"} variant={currentReport.incentivePaid ? "success" : "error"} />
            </div>

            <div className="rounded-xl bg-muted/40 border border-border p-4">
              <div className="grid grid-cols-3 gap-4">
                <div><p className="text-[11px] text-text-muted uppercase tracking-wide">Lifetime Revenue</p><p className="text-[14px] text-text-primary font-semibold mt-1" style={{ fontFamily: "var(--font-heading)" }}>{formatCurrency(lifetime.totalRevenue)}</p></div>
                <div><p className="text-[11px] text-text-muted uppercase tracking-wide">Total Incentive</p><p className="text-[14px] text-success font-semibold mt-1" style={{ fontFamily: "var(--font-heading)" }}>{formatCurrency(lifetime.totalIncentiveEarned)}</p></div>
                <div><p className="text-[11px] text-text-muted uppercase tracking-wide">Months</p><p className="text-[14px] text-text-primary font-semibold mt-1" style={{ fontFamily: "var(--font-heading)" }}>{lifetime.monthsWorked}</p></div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      {chartData.length > 0 && (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="bg-card rounded-xl border border-border p-6" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
          <div className="flex items-center justify-between mb-6">
            <div><h4 className="text-text-primary">My Performance Trend</h4></div>
          </div>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 12 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 12 }} tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`} />
                <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #E2E8F0", boxShadow: "0 4px 16px rgba(0,0,0,0.08)", fontFamily: "Manrope" }} formatter={(value: number) => [formatCurrency(value), ""]} />
                <Area type="monotone" dataKey="revenue" stroke="#0EA5A4" strokeWidth={2} fillOpacity={0.1} fill="#0EA5A4" name="Revenue" />
                <Area type="monotone" dataKey="profit" stroke="#16A34A" strokeWidth={2} fillOpacity={0.1} fill="#16A34A" name="Profit" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </motion.div>
      )}

      {/* ── Monthly Breakdown ── */}
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }} className="bg-card rounded-xl border border-border overflow-hidden" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
        <div className="px-6 py-4 border-b border-border">
          <h4 className="text-text-primary">Monthly Breakdown</h4>
          <p className="text-[13px] text-text-muted mt-0.5">Salary & incentive history</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border bg-muted/30">
                <th className="text-left text-[13px] text-text-muted font-medium px-6 py-3">Month</th>
                <th className="text-right text-[13px] text-text-muted font-medium px-6 py-3">Orders</th>
                <th className="text-right text-[13px] text-text-muted font-medium px-6 py-3">Revenue</th>
                <th className="text-right text-[13px] text-text-muted font-medium px-6 py-3">Profit</th>
                <th className="text-right text-[13px] text-text-muted font-medium px-6 py-3">Incentive</th>
                <th className="text-center text-[13px] text-text-muted font-medium px-6 py-3">Salary</th>
                <th className="text-center text-[13px] text-text-muted font-medium px-6 py-3">Incentive</th>
              </tr>
            </thead>
            <tbody>
              {[...allReports].reverse().map((r) => (
                <tr key={r.id} className="border-b border-border last:border-b-0 hover:bg-muted/30 transition-colors">
                  <td className="px-6 py-3.5 text-[14px] text-text-primary font-medium">{formatMonth(r.month)}</td>
                  <td className="px-6 py-3.5 text-[14px] text-text-secondary text-right">{r.totalOrders}</td>
                  <td className="px-6 py-3.5 text-[14px] text-text-primary text-right">{formatCurrency(r.totalRevenue)}</td>
                  <td className="px-6 py-3.5 text-[14px] text-success text-right">{formatCurrency(r.totalProfit)}</td>
                  <td className="px-6 py-3.5 text-[14px] text-text-primary text-right">{formatCurrency(r.incentiveEarned || 0)}</td>
                  <td className="px-6 py-3.5 text-center"><StatusBadge label={r.salaryCredited ? "Paid" : "Pending"} variant={r.salaryCredited ? "success" : "warning"} /></td>
                  <td className="px-6 py-3.5 text-center"><StatusBadge label={r.incentivePaid ? "Paid" : "Due"} variant={r.incentivePaid ? "success" : "error"} /></td>
                </tr>
              ))}
              {allReports.length === 0 && <tr><td colSpan={7} className="py-8 text-center text-text-muted text-[14px]">No reports found</td></tr>}
            </tbody>
          </table>
        </div>
      </motion.div>

      {/* ── Recent Activity ── */}
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }} className="bg-card rounded-xl border border-border" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
        <div className="px-6 py-4 border-b border-border">
          <h4 className="text-text-primary">Recent Orders</h4>
        </div>
        <div className="divide-y divide-border">
          {recentOrders.map((activity) => (
            <div key={activity.id} className="flex items-start gap-4 px-6 py-4 hover:bg-muted/50 transition-colors">
              <div className={`w-2 h-2 rounded-full mt-2 shrink-0 ${typeColors[activity.type]}`} />
              <div className="min-w-0 flex-1">
                <p className="text-[14px] text-text-primary">{activity.action}</p>
                <p className="text-[13px] text-text-muted mt-0.5">{activity.time}</p>
              </div>
            </div>
          ))}
          {recentOrders.length === 0 && <div className="py-8 text-center text-text-muted text-[14px]">No recent orders</div>}
        </div>
      </motion.div>
    </div>
  );
}
