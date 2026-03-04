import { useState } from "react";
import {
  X,
  User,
  Mail,
  Phone,
  Calendar,
  Building2,
  DollarSign,
  TrendingUp,
  ShoppingCart,
  Percent,
  CheckCircle2,
  Clock,
  ChevronDown,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { StatusBadge } from "./StatusBadge";
import { AppButton } from "./AppButton";
import { type Employee, type EmployeePayroll } from "../../hooks/useEmployees";
import { type MonthlyReport } from "../../hooks/useMonthlyReports";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

interface EmployeeDetailOverlayProps {
  employee: Employee;
  payroll?: EmployeePayroll;
  onClose: () => void;
  onCreditSalary: (reportId: string) => void;
  onPayIncentive: (reportId: string) => void;
  onUpdateEmployee: (
    empId: string,
    field: "baseSalary" | "incentivePercentage",
    value: number
  ) => void;
  reportsData: MonthlyReport[];
  isAdmin: boolean;
}

function formatMonth(yyyyMm: string) {
  const date = new Date(`${yyyyMm}-01`);
  return date.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

function formatCurrency(val: number) {
  return "₹" + val.toLocaleString("en-IN");
}

export function EmployeeDetailOverlay({
  employee,
  payroll,
  onClose,
  onCreditSalary,
  onPayIncentive,
  onUpdateEmployee,
  reportsData,
  isAdmin,
}: EmployeeDetailOverlayProps) {
  const reports = reportsData.filter((r) => r.employeeId === employee.id).sort((a, b) => b.month.localeCompare(a.month));
  const [editingSalary, setEditingSalary] = useState(false);
  const [editingIncentive, setEditingIncentive] = useState(false);
  const [salaryValue, setSalaryValue] = useState(payroll?.baseSalary || 0);
  const [incentiveValue, setIncentiveValue] = useState(payroll?.incentivePercentage || 0);
  const [activeTab, setActiveTab] = useState<"overview" | "monthly" | "performance">("overview");

  const chartData = [...reports].reverse().map((r) => ({
    month: formatMonth(r.month),
    revenue: r.totalRevenue,
    profit: r.totalProfit,
  }));

  const handleSaveSalary = () => {
    onUpdateEmployee(employee.id, "baseSalary", salaryValue);
    setEditingSalary(false);
  };

  const handleSaveIncentive = () => {
    onUpdateEmployee(employee.id, "incentivePercentage", incentiveValue);
    setEditingIncentive(false);
  };

  const tabs = [
    { key: "overview" as const, label: "Overview" },
    { key: "monthly" as const, label: "Monthly Reports" },
    { key: "performance" as const, label: "Performance" },
  ];

  const totalIncentiveEarned = reports.reduce((s, r) => s + (r.incentiveEarned || 0), 0);
  const totalSalaryPaid = reports.reduce((s, r) => s + (r.salaryCredited ? (r.salaryAmount || 0) : 0), 0);
  const isActive = employee.role !== "admin";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <motion.div initial={{ opacity: 0, y: 40, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 40, scale: 0.96 }} transition={{ type: "spring", damping: 28, stiffness: 350 }} className="relative bg-card rounded-2xl border border-border shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="shrink-0 border-b border-border px-6 py-5">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-xl bg-primary-tint flex items-center justify-center shrink-0">
                <span className="text-[22px] font-semibold text-primary" style={{ fontFamily: "var(--font-heading)" }}>
                  {employee.name.charAt(0)}
                </span>
              </div>
              <div>
                <h3 className="text-text-primary">{employee.name}</h3>
                <div className="flex items-center gap-2 mt-1 flex-wrap">
                  <span className="text-[13px] text-text-muted">{employee.role}</span>
                  <span className="text-text-muted">&middot;</span>
                  <StatusBadge label={isActive ? "Active" : "Admin"} variant={isActive ? "success" : "default"} />
                </div>
              </div>
            </div>
            <button onClick={onClose} className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-muted transition-colors cursor-pointer shrink-0">
              <X className="w-4.5 h-4.5 text-text-muted" />
            </button>
          </div>

          <div className="flex items-center gap-5 mt-4 flex-wrap text-[13px] text-text-muted">
            <span className="flex items-center gap-1.5"><Mail className="w-3.5 h-3.5" /> {employee.email}</span>
            <span className="flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5" /> Joined {new Date().toLocaleDateString("en-IN", { month: "short", year: "numeric" })}</span>
          </div>

          <div className="flex gap-1 mt-5 border-b-0">
            {tabs.map((tab) => (
              <button key={tab.key} onClick={() => setActiveTab(tab.key)} className={`px-4 py-2 rounded-lg text-[13px] transition-colors cursor-pointer ${activeTab === tab.key ? "bg-primary text-primary-foreground" : "text-text-muted hover:bg-muted"}`}>
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {activeTab === "overview" && (
            <OverviewTab
              employee={employee}
              editingSalary={editingSalary}
              editingIncentive={editingIncentive}
              salaryValue={salaryValue}
              incentiveValue={incentiveValue}
              setSalaryValue={setSalaryValue}
              setIncentiveValue={setIncentiveValue}
              setEditingSalary={setEditingSalary}
              setEditingIncentive={setEditingIncentive}
              handleSaveSalary={handleSaveSalary}
              handleSaveIncentive={handleSaveIncentive}
              totalIncentiveEarned={totalIncentiveEarned}
              totalSalaryPaid={totalSalaryPaid}
              monthsWorked={reports.length}
              isAdmin={isAdmin}
            />
          )}

          {activeTab === "monthly" && (
            <MonthlyTab reports={reports} onCreditSalary={onCreditSalary} onPayIncentive={onPayIncentive} />
          )}

          {activeTab === "performance" && (
            <PerformanceTab chartData={chartData} reports={reports} />
          )}
        </div>
      </motion.div>
    </div>
  );
}

function OverviewTab({
  employee,
  editingSalary,
  editingIncentive,
  salaryValue,
  incentiveValue,
  setSalaryValue,
  setIncentiveValue,
  setEditingSalary,
  setEditingIncentive,
  handleSaveSalary,
  handleSaveIncentive,
  totalIncentiveEarned,
  totalSalaryPaid,
  monthsWorked,
  isAdmin,
}: any) {
  const stats = [
    { icon: DollarSign, label: "Lifetime Revenue", value: formatCurrency(employee.lifetimeRevenue || 0), color: "text-primary", bg: "bg-primary-tint" },
    { icon: TrendingUp, label: "Lifetime Profit", value: formatCurrency(employee.lifetimeProfit || 0), color: "text-success", bg: "bg-success-soft" },
    { icon: ShoppingCart, label: "Total Orders", value: (employee.lifetimeOrders || 0).toString(), color: "text-info", bg: "bg-info-soft" },
    { icon: Building2, label: "Hospitals", value: "N/A", color: "text-warning", bg: "bg-warning-soft" }, // Hospital mapping is omitted for brevity
  ];

  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border border-border p-4 space-y-2">
            <div className="flex items-center gap-2"><div className={`w-8 h-8 rounded-lg ${s.bg} flex items-center justify-center`}><s.icon className={`w-4 h-4 ${s.color}`} /></div></div>
            <p className="text-[11px] text-text-muted uppercase tracking-wide">{s.label}</p>
            <p className="text-[16px] text-text-primary font-semibold" style={{ fontFamily: "var(--font-heading)" }}>{s.value}</p>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-border p-5 space-y-5">
        <h4 className="text-text-primary text-[15px]">Compensation Settings</h4>

        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-primary-tint flex items-center justify-center shrink-0"><DollarSign className="w-4 h-4 text-primary" /></div>
            <div>
              <p className="text-[12px] text-text-muted">Base Salary</p>
              {editingSalary ? (
                <div className="flex items-center gap-2 mt-1">
                  <div className="relative">
                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[13px] text-text-muted">₹</span>
                    <input type="number" value={salaryValue} onChange={(e) => setSalaryValue(parseInt(e.target.value) || 0)} className="w-32 pl-7 pr-3 py-1.5 rounded-lg border border-border bg-card text-[14px] text-text-primary focus:outline-none focus:ring-2 focus:ring-primary/20" />
                  </div>
                  <AppButton size="sm" onClick={handleSaveSalary}>Save</AppButton>
                  <AppButton size="sm" variant="ghost" onClick={() => setEditingSalary(false)}>Cancel</AppButton>
                </div>
              ) : (
                <p className="text-[15px] text-text-primary font-medium">{formatCurrency(employee.baseSalary || 0)}<span className="text-[12px] text-text-muted font-normal ml-1">/month</span></p>
              )}
            </div>
          </div>
          {isAdmin && !editingSalary && <AppButton size="sm" variant="outline" onClick={() => setEditingSalary(true)}>Edit</AppButton>}
        </div>

        <div className="border-t border-border" />

        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-success-soft flex items-center justify-center shrink-0"><Percent className="w-4 h-4 text-success" /></div>
            <div>
              <p className="text-[12px] text-text-muted">Incentive Percentage</p>
              {editingIncentive ? (
                <div className="flex items-center gap-2 mt-1">
                  <div className="relative">
                    <input type="number" value={incentiveValue} onChange={(e) => setIncentiveValue(parseFloat(e.target.value) || 0)} min={0} max={100} step={0.5} className="w-24 px-3 py-1.5 rounded-lg border border-border bg-card text-[14px] text-text-primary focus:outline-none focus:ring-2 focus:ring-primary/20" />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[13px] text-text-muted">%</span>
                  </div>
                  <AppButton size="sm" onClick={handleSaveIncentive}>Save</AppButton>
                  <AppButton size="sm" variant="ghost" onClick={() => setEditingIncentive(false)}>Cancel</AppButton>
                </div>
              ) : (
                <p className="text-[15px] text-text-primary font-medium">{employee.incentivePercentage}% of monthly profit</p>
              )}
            </div>
          </div>
          {isAdmin && !editingIncentive && <AppButton size="sm" variant="outline" onClick={() => setEditingIncentive(true)}>Edit</AppButton>}
        </div>
      </div>

      <div className="rounded-xl bg-muted/40 border border-border p-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div><p className="text-[12px] text-text-muted">Total Incentives Earned</p><p className="text-[16px] text-success font-semibold" style={{ fontFamily: "var(--font-heading)" }}>{formatCurrency(totalIncentiveEarned)}</p></div>
          <div><p className="text-[12px] text-text-muted">Total Salary Paid</p><p className="text-[16px] text-text-primary font-semibold" style={{ fontFamily: "var(--font-heading)" }}>{formatCurrency(totalSalaryPaid)}</p></div>
          <div><p className="text-[12px] text-text-muted">Months Active</p><p className="text-[16px] text-text-primary font-semibold" style={{ fontFamily: "var(--font-heading)" }}>{monthsWorked}</p></div>
        </div>
      </div>
    </>
  );
}

function MonthlyTab({ reports, onCreditSalary, onPayIncentive }: any) {
  const [expandedMonth, setExpandedMonth] = useState<string | null>(null);

  if (reports.length === 0) return <div className="text-[14px] text-text-muted py-8 text-center">No reports generated yet</div>;

  return (
    <div className="space-y-3">
      {reports.map((report: MonthlyReport) => {
        const isExpanded = expandedMonth === report.id;
        return (
          <div key={report.id} className="rounded-xl border border-border overflow-hidden">
            <button onClick={() => setExpandedMonth(isExpanded ? null : report.id)} className="w-full flex items-center justify-between px-4 py-3.5 hover:bg-muted/30 transition-colors cursor-pointer">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-muted flex items-center justify-center shrink-0"><Calendar className="w-4 h-4 text-text-muted" /></div>
                <div className="text-left">
                  <p className="text-[14px] text-text-primary font-medium">{formatMonth(report.month)}</p>
                  <p className="text-[12px] text-text-muted">{report.totalOrders} orders &middot; {formatCurrency(report.totalRevenue)} revenue</p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <div className="hidden sm:flex items-center gap-2">
                  <StatusBadge label={report.salaryCredited ? "Salary Paid" : "Salary Pending"} variant={report.salaryCredited ? "success" : "warning"} />
                  <StatusBadge label={report.incentivePaid ? "Incentive Paid" : "Incentive Due"} variant={report.incentivePaid ? "success" : "error"} />
                </div>
                <ChevronDown className={`w-4 h-4 text-text-muted transition-transform ${isExpanded ? "rotate-180" : ""}`} />
              </div>
            </button>

            <AnimatePresence>
              {isExpanded && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
                  <div className="px-4 pb-4 pt-1 border-t border-border space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3">
                      <div><p className="text-[11px] text-text-muted uppercase">Revenue</p><p className="text-[15px] text-text-primary font-medium">{formatCurrency(report.totalRevenue)}</p></div>
                      <div><p className="text-[11px] text-text-muted uppercase">Profit</p><p className="text-[15px] text-text-primary font-medium">{formatCurrency(report.totalProfit)}</p></div>
                      <div><p className="text-[11px] text-text-muted uppercase">Salary</p><p className="text-[15px] text-text-primary font-medium">{formatCurrency(report.salaryAmount || 0)}</p></div>
                      <div><p className="text-[11px] text-text-muted uppercase">Incentive</p><p className="text-[15px] text-success font-medium">{formatCurrency(report.incentiveEarned || 0)}</p></div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {!report.salaryCredited && <AppButton size="sm" variant="primary" onClick={() => onCreditSalary(report.id)}><CheckCircle2 className="w-3.5 h-3.5" /> Mark Salary Credited</AppButton>}
                      {report.salaryCredited && !report.incentivePaid && <AppButton size="sm" variant="success" onClick={() => onPayIncentive(report.id)}><CheckCircle2 className="w-3.5 h-3.5" /> Mark Incentive Paid</AppButton>}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}

function PerformanceTab({ chartData, reports }: any) {
  if (reports.length === 0) return <div className="text-[14px] text-text-muted py-8 text-center">No reports generated yet</div>;

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border p-5">
        <h4 className="text-text-primary text-[15px] mb-4">Revenue & Profit Trend</h4>
        <div className="h-[240px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 12 }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fill: "#64748B", fontSize: 12 }} tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`} />
              <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #E2E8F0", boxShadow: "0 4px 16px rgba(0,0,0,0.08)" }} formatter={(value: number) => [formatCurrency(value), ""]} />
              <Area type="monotone" dataKey="revenue" stroke="#0EA5A4" strokeWidth={2} fillOpacity={0.1} fill="#0EA5A4" name="Revenue" />
              <Area type="monotone" dataKey="profit" stroke="#16A34A" strokeWidth={2} fillOpacity={0.1} fill="#16A34A" name="Profit" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}