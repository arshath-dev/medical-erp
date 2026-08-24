import { useState, useMemo, useCallback } from "react";
import {
  Search,
  Plus,
  Mail,
  Filter,
  ArrowUpDown,
  CheckCircle2,
  DollarSign,
  Percent,
  TrendingUp,
  Users,
} from "lucide-react";
import { AppButton } from "../components/shared/AppButton";
import { AppModal } from "../components/shared/AppModal";
import { AppInput } from "../components/shared/AppInput";
import { StatusBadge } from "../components/shared/StatusBadge";
import { KpiCard } from "../components/shared/KpiCard";
import { EmployeeDetailOverlay } from "../components/shared/EmployeeDetailOverlay";
import { motion, AnimatePresence } from "motion/react";
import { useEmployees, addEmployee, updateEmployeePayroll, type Employee } from "../hooks/useEmployees";
import { useMonthlyReports, creditSalary, payIncentive, type MonthlyReport } from "../hooks/useMonthlyReports";
import { ShimmerLoader } from "../components/shared/ShimmerLoader";
import { Toaster, toast } from "sonner";
import { useAuth } from "../context/AuthContext";

type SortField = "name" | "revenue" | "profit" | "salary";
type SortDir = "asc" | "desc";
type PayFilter = "all" | "salary_pending" | "salary_paid" | "incentive_pending" | "incentive_paid";

function formatMonth(yyyyMm: string) {
  const date = new Date(`${yyyyMm}-01`);
  return date.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

function formatCurrency(val: number) {
  return "₹" + val.toLocaleString("en-IN");
}

export function EmployeesPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const { employees, payrolls, loading: employeesLoading, refetch: refetchEmployees } = useEmployees();
  const { reports, loading: reportsLoading, refetch: refetchReports } = useMonthlyReports(isAdmin ? undefined : user?.id);

  // Generate available months dynamically
  const availableMonths = useMemo(() => {
    if (!reports || reports.length === 0) {
      const d = new Date();
      const m = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      return [{ value: m, label: formatMonth(m) }];
    }
    const unique = Array.from(new Set(reports.map(r => r.month))).sort().reverse();
    return unique.map(m => ({ value: m, label: formatMonth(m) }));
  }, [reports]);

  const [search, setSearch] = useState("");
  const [selectedMonth, setSelectedMonth] = useState(availableMonths[0]?.value || "");
  const [payFilter, setPayFilter] = useState<PayFilter>("all");
  const [sortField, setSortField] = useState<SortField>("revenue");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);

  // Add EMployee form state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addingName, setAddingName] = useState("");
  const [addingEmail, setAddingEmail] = useState("");
  const [addingPassword, setAddingPassword] = useState("");
  const [addingPhone, setAddingPhone] = useState("");
  const [addingRole, setAddingRole] = useState("Sales Executive");
  const [addingSalary, setAddingSalary] = useState(35000);
  const [addingIncentive, setAddingIncentive] = useState(10);
  const [adding, setAdding] = useState(false);

  // Ensure selectedMonth is valid when availableMonths loads
  if (selectedMonth === "" && availableMonths.length > 0) {
    setSelectedMonth(availableMonths[0].value);
  }

  const getReport = useCallback(
    (empId: string) => reports.find((r) => r.employeeId === empId && r.month === selectedMonth),
    [reports, selectedMonth]
  );

  const kpis = useMemo(() => {
    const monthReports = reports.filter((r) => r.month === selectedMonth);
    return {
      totalRevenue: monthReports.reduce((s, r) => s + r.totalRevenue, 0),
      totalProfit: monthReports.reduce((s, r) => s + r.totalProfit, 0),
      salaryPending: monthReports.filter((r) => !r.salaryCredited).length,
      incentivePending: monthReports.filter((r) => !r.incentivePaid).length,
      activeEmployees: employees.length, // Not distinguishing isActive here as it's not on the db model yet, but could be added mapping role != admin
    };
  }, [reports, selectedMonth, employees]);

  const displayEmployees = useMemo(() => {
    let list = employees.filter(
      (e) =>
        e.name.toLowerCase().includes(search.toLowerCase()) ||
        e.email.toLowerCase().includes(search.toLowerCase())
    );

    if (payFilter !== "all") {
      list = list.filter((e) => {
        const report = getReport(e.id);
        if (!report) return false;
        switch (payFilter) {
          case "salary_pending": return !report.salaryCredited;
          case "salary_paid": return report.salaryCredited;
          case "incentive_pending": return !report.incentivePaid;
          case "incentive_paid": return report.incentivePaid;
          default: return true;
        }
      });
    }

    list = [...list].sort((a, b) => {
      const rA = getReport(a.id);
      const rB = getReport(b.id);
      let valA = 0, valB = 0;
      switch (sortField) {
        case "name": return sortDir === "asc" ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name);
        case "revenue":
          valA = rA?.totalRevenue || 0;
          valB = rB?.totalRevenue || 0;
          break;
        case "profit":
          valA = rA?.totalProfit || 0;
          valB = rB?.totalProfit || 0;
          break;
        case "salary":
          valA = payrolls.get(a.id)?.baseSalary || 0;
          valB = payrolls.get(b.id)?.baseSalary || 0;
          break;
      }
      return sortDir === "asc" ? valA - valB : valB - valA;
    });

    return list;
  }, [employees, search, payFilter, sortField, sortDir, getReport]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortField(field); setSortDir("desc"); }
  };

  const handleUpdateEmployee = async (empId: string, field: "baseSalary" | "incentivePercentage", value: number) => {
    try {
      await updateEmployeePayroll(empId, field, value);
      toast.success(`${field === "baseSalary" ? "Salary" : "Incentive"} updated successfully.`);
      await refetchEmployees();
    } catch (e: any) {
      console.error("Update Employee Error:", e);
      toast.error(e.message || "Failed to update employee details");
    }
  };

  const handleCreditSalary = async (reportId: string) => {
    try {
      await creditSalary(reportId, user!.id, user!.name);
      toast.success("Salary credited");
      await refetchReports();
    } catch {
      toast.error("Failed to credit salary");
    }
  };

  const handlePayIncentive = async (reportId: string) => {
    try {
      await payIncentive(reportId, user!.id, user!.name);
      toast.success("Incentive marked paid");
      await refetchReports();
    } catch {
      toast.error("Failed to pay incentive");
    }
  };

  const handleCreateEmployeeSubmit = async () => {
    if (!addingName || !addingEmail || !addingPassword || !addingPhone || !addingRole) {
      toast.error("Please fill all required fields");
      return;
    }
    setAdding(true);
    try {
      await addEmployee({ name: addingName, email: addingEmail, password: addingPassword, phone: addingPhone, role: addingRole as "admin" | "employee", isActive: true, createdAt: new Date().toISOString().split("T")[0], baseSalary: addingSalary, incentivePercentage: addingIncentive });
      toast.success("Employee created successfully!");
      setAddModalOpen(false);
      setAddingName("");
      setAddingEmail("");
      setAddingPassword("");
      setAddingPhone("");
      setAddingRole("Sales Executive");
      setAddingSalary(35000);
      setAddingIncentive(10);
      await refetchEmployees();
    } catch (e: any) {
      toast.error(e.message || "Failed to create employee");
    } finally {
      setAdding(false);
    }
  };

  const payFilterOptions: { value: PayFilter; label: string }[] = [
    { value: "all", label: "All" },
    { value: "salary_pending", label: "Salary Pending" },
    { value: "salary_paid", label: "Salary Paid" },
    { value: "incentive_pending", label: "Incentive Due" },
    { value: "incentive_paid", label: "Incentive Paid" },
  ];

  const SortButton = ({ field, children }: { field: SortField; children: React.ReactNode }) => (
    <button onClick={() => toggleSort(field)} className="flex items-center gap-1 cursor-pointer group">
      <span>{children}</span>
      <ArrowUpDown className={`w-3 h-3 transition-colors ${sortField === field ? "text-primary" : "text-text-muted/50 group-hover:text-text-muted"}`} />
    </button>
  );

  if (employeesLoading || reportsLoading) {
    return <div className="py-8"><ShimmerLoader /></div>;
  }

  return (
    <div className="space-y-6">
      <Toaster richColors position="top-right" />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-text-primary">{isAdmin ? "Employees" : "My Performance"}</h2>
          <p className="text-[14px] text-text-muted mt-1">Manage team, payroll & performance</p>
        </div>
        {isAdmin && (
          <AppButton onClick={() => setAddModalOpen(true)}>
            <Plus className="w-4 h-4" /> Add Employee
          </AppButton>
        )}
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-5 gap-3 lg:gap-4">
        <KpiCard title="Month Revenue" value={kpis.totalRevenue} prefix="₹" icon={DollarSign} />
        <KpiCard title="Month Profit" value={kpis.totalProfit} prefix="₹" icon={TrendingUp} iconColor="text-success" iconBg="bg-success-soft" />
        <KpiCard title="Salary Pending" value={kpis.salaryPending} icon={DollarSign} iconColor="text-warning" iconBg="bg-warning-soft" />
        <KpiCard title="Incentive Due" value={kpis.incentivePending} icon={Percent} iconColor="text-destructive" iconBg="bg-destructive-soft" />
        {isAdmin && <KpiCard title="Active Team" value={kpis.activeEmployees} icon={Users} iconColor="text-info" iconBg="bg-info-soft" />}
      </div>

      <div className="flex flex-col lg:flex-row gap-3 items-start lg:items-center">
        <div className="relative flex-1 max-w-sm w-full">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
          <input placeholder="Search employees..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-card text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
        </div>

        <select value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)} className="px-4 py-2.5 rounded-xl border border-border bg-card text-text-primary text-[14px] focus:outline-none focus:ring-2 focus:ring-primary/20 appearance-none cursor-pointer">
          {availableMonths.map((m) => (
            <option key={m.value} value={m.value}>{m.label}</option>
          ))}
        </select>

        <div className="flex items-center gap-2 overflow-x-auto">
          <Filter className="w-4 h-4 text-text-muted shrink-0" />
          <div className="flex gap-1.5">
            {payFilterOptions.map((f) => (
              <button key={f.value} onClick={() => setPayFilter(f.value)} className={`px-3 py-1.5 rounded-lg text-[13px] whitespace-nowrap transition-colors cursor-pointer ${payFilter === f.value ? "bg-primary text-primary-foreground" : "bg-muted text-text-secondary hover:bg-border"}`}>{f.label}</button>
            ))}
          </div>
        </div>
      </div>

      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="bg-card rounded-xl border border-border overflow-hidden" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
        <div className="hidden lg:block overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border bg-muted/30">
                <th className="text-left text-[13px] text-text-muted font-medium px-5 py-3"><SortButton field="name">Employee</SortButton></th>
                <th className="text-left text-[13px] text-text-muted font-medium px-5 py-3"><SortButton field="salary">Base Salary</SortButton></th>
                <th className="text-left text-[13px] text-text-muted font-medium px-5 py-3">Incentive %</th>
                <th className="text-right text-[13px] text-text-muted font-medium px-5 py-3"><SortButton field="revenue">Revenue</SortButton></th>
                <th className="text-right text-[13px] text-text-muted font-medium px-5 py-3"><SortButton field="profit">Profit</SortButton></th>
                <th className="text-right text-[13px] text-text-muted font-medium px-5 py-3">Incentive</th>
                <th className="text-center text-[13px] text-text-muted font-medium px-5 py-3">Salary</th>
                <th className="text-center text-[13px] text-text-muted font-medium px-5 py-3">Incentive</th>
                <th className="text-right text-[13px] text-text-muted font-medium px-5 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {displayEmployees.map((emp) => {
                const report = getReport(emp.id);
                return (
                  <tr key={emp.id} className="border-b border-border last:border-b-0 hover:bg-muted/30 transition-colors cursor-pointer" onClick={() => setSelectedEmployee(emp)}>
                    <td className="px-5 py-3.5"><div className="flex items-center gap-3"><div className="w-9 h-9 rounded-full bg-primary-soft flex items-center justify-center shrink-0"><span className="text-[13px] font-medium text-primary">{emp.name.charAt(0)}</span></div><div className="min-w-0"><p className="text-[14px] text-text-primary truncate">{emp.name}</p><p className="text-[12px] text-text-muted flex items-center gap-1 truncate"><Mail className="w-3 h-3 shrink-0" /> {emp.email}</p></div></div></td>
                    <td className="px-5 py-3.5 text-[14px] text-text-primary">{formatCurrency(payrolls.get(emp.id)?.baseSalary || 0)}</td>
                    <td className="px-5 py-3.5 text-[14px] text-text-secondary">{payrolls.get(emp.id)?.incentivePercentage ?? 0}%</td>
                    <td className="px-5 py-3.5 text-[14px] text-text-primary text-right font-medium">{report ? formatCurrency(report.totalRevenue) : "—"}</td>
                    <td className="px-5 py-3.5 text-[14px] text-success text-right font-medium">{report ? formatCurrency(report.totalProfit) : "—"}</td>
                    <td className="px-5 py-3.5 text-[14px] text-text-primary text-right">{report ? formatCurrency(report.incentiveEarned || 0) : "—"}</td>
                    <td className="px-5 py-3.5 text-center">{report ? <StatusBadge label={report.salaryCredited ? "Paid" : "Pending"} variant={report.salaryCredited ? "success" : "warning"} /> : <span className="text-[13px] text-text-muted">—</span>}</td>
                    <td className="px-5 py-3.5 text-center">{report ? <StatusBadge label={report.incentivePaid ? "Paid" : "Due"} variant={report.incentivePaid ? "success" : "error"} /> : <span className="text-[13px] text-text-muted">—</span>}</td>
                    <td className="px-5 py-3.5" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1.5">
                        {isAdmin && report && !report.salaryCredited && <AppButton size="sm" variant="primary" onClick={() => handleCreditSalary(report.id)}><CheckCircle2 className="w-3.5 h-3.5" /><span className="hidden xl:inline"> Credit</span></AppButton>}
                        {isAdmin && report && report.salaryCredited && !report.incentivePaid && <AppButton size="sm" variant="success" onClick={() => handlePayIncentive(report.id)}><CheckCircle2 className="w-3.5 h-3.5" /><span className="hidden xl:inline"> Pay</span></AppButton>}
                        {report && report.salaryCredited && report.incentivePaid && <span className="text-[12px] text-success flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> All Paid</span>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile cards omitted for brevity assuming same structure */}

        {displayEmployees.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 gap-2"><Users className="w-8 h-8 text-text-muted" /><p className="text-[14px] text-text-muted">No employees found</p></div>
        )}
      </motion.div>

      <p className="text-[12px] text-text-muted text-center">Showing payroll data for <span className="text-text-secondary font-medium">{selectedMonth ? formatMonth(selectedMonth) : "Loading..."}</span></p>

      <AnimatePresence>
        {selectedEmployee && (
          <EmployeeDetailOverlay
            employee={selectedEmployee}
            payroll={payrolls.get(selectedEmployee.id)}
            onClose={() => setSelectedEmployee(null)}
            onCreditSalary={handleCreditSalary}
            onPayIncentive={handlePayIncentive}
            onUpdateEmployee={handleUpdateEmployee}
            reportsData={reports}
            isAdmin={isAdmin}
          />
        )}
      </AnimatePresence>

      <AppModal open={addModalOpen} onClose={() => setAddModalOpen(false)} title="Add New Employee">
        <div className="space-y-4">
          <AppInput label="Full Name" placeholder="Enter full name" value={addingName} onChange={(e) => setAddingName(e.target.value)} />
          <div className="grid grid-cols-2 gap-4">
            <AppInput label="Email" placeholder="email@skandha.com" type="email" value={addingEmail} onChange={(e) => setAddingEmail(e.target.value)} />
            <AppInput label="Phone" placeholder="+91 XXXXX XXXXX" value={addingPhone} onChange={(e) => setAddingPhone(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <AppInput label="Initial Password" placeholder="123456" type="password" value={addingPassword} onChange={(e) => setAddingPassword(e.target.value)} />
            <div className="space-y-1.5">
              <label className="text-[13px] text-text-secondary">Role</label>
              <select value={addingRole} onChange={(e) => setAddingRole(e.target.value)} className="w-full px-4 py-2.5 rounded-xl border border-border bg-card text-text-primary focus:outline-none focus:ring-2 focus:ring-primary/20 appearance-none">
                <option value="employee">Sales Executive</option>
                <option value="admin">Admin</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <AppInput label="Base Salary (₹)" placeholder="35000" type="number" value={addingSalary} onChange={(e) => setAddingSalary(Number(e.target.value))} />
            <AppInput label="Incentive %" placeholder="10" type="number" value={addingIncentive} onChange={(e) => setAddingIncentive(Number(e.target.value))} />
          </div>
          <div className="flex justify-end gap-3 pt-4">
            <AppButton variant="ghost" onClick={() => setAddModalOpen(false)}>Cancel</AppButton>
            <AppButton onClick={handleCreateEmployeeSubmit} disabled={adding}>
              <Plus className="w-4 h-4" /> {adding ? "Adding..." : "Add Employee"}
            </AppButton>
          </div>
        </div>
      </AppModal>
    </div>
  );
}