// ── Firestore Schema: users + employeeMonthlyReports ──

export interface Employee {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  baseSalary: number;
  incentivePercentage: number;
  isActive: boolean;
  hospitalsCount: number;
  createdAt: string;
}

export interface MonthlyReport {
  id: string;
  employeeId: string;
  month: string; // "2026-02"
  totalOrders: number;
  totalRevenue: number;
  totalProfit: number;
  incentiveEarned: number;
  salaryAmount: number;
  salaryCredited: boolean;
  incentivePaid: boolean;
  creditedAt: string | null;
  incentivePaidAt: string | null;
  createdAt: string;
}

// ── Mock Employees ──
export const mockEmployees: Employee[] = [
  {
    id: "emp-001",
    name: "Rajesh Patel",
    email: "rajesh@skandha.com",
    phone: "+91 98765 43210",
    role: "Sales Executive",
    baseSalary: 35000,
    incentivePercentage: 10,
    isActive: true,
    hospitalsCount: 18,
    createdAt: "2024-06-15",
  },
  {
    id: "emp-002",
    name: "Sneha Reddy",
    email: "sneha@skandha.com",
    phone: "+91 98765 43211",
    role: "Sales Executive",
    baseSalary: 35000,
    incentivePercentage: 10,
    isActive: true,
    hospitalsCount: 15,
    createdAt: "2024-08-01",
  },
  {
    id: "emp-003",
    name: "Amit Sharma",
    email: "amit@skandha.com",
    phone: "+91 98765 43212",
    role: "Sales Executive",
    baseSalary: 32000,
    incentivePercentage: 8,
    isActive: true,
    hospitalsCount: 12,
    createdAt: "2024-09-10",
  },
  {
    id: "emp-004",
    name: "Priya Nair",
    email: "priya@skandha.com",
    phone: "+91 98765 43213",
    role: "Sales Executive",
    baseSalary: 30000,
    incentivePercentage: 8,
    isActive: false,
    hospitalsCount: 10,
    createdAt: "2024-11-20",
  },
  {
    id: "emp-005",
    name: "Vikram Singh",
    email: "vikram@skandha.com",
    phone: "+91 98765 43214",
    role: "Sales Manager",
    baseSalary: 55000,
    incentivePercentage: 12,
    isActive: true,
    hospitalsCount: 22,
    createdAt: "2024-03-01",
  },
];

// ── Helper: Generate monthly reports for an employee ──
function generateReports(
  empId: string,
  baseSalary: number,
  incentivePct: number
): MonthlyReport[] {
  const months = [
    { month: "2025-09", orders: 12, revenue: 185000, profit: 42000 },
    { month: "2025-10", orders: 15, revenue: 210000, profit: 48500 },
    { month: "2025-11", orders: 14, revenue: 198000, profit: 45000 },
    { month: "2025-12", orders: 18, revenue: 265000, profit: 61000 },
    { month: "2026-01", orders: 20, revenue: 312000, profit: 72000 },
    { month: "2026-02", orders: 17, revenue: 284000, profit: 65500 },
  ];

  // Multiply by a factor unique to employee to diversify data
  const factor =
    empId === "emp-001"
      ? 1.0
      : empId === "emp-002"
        ? 0.88
        : empId === "emp-003"
          ? 0.76
          : empId === "emp-004"
            ? 0.65
            : 1.25;

  return months.map((m, i) => {
    const revenue = Math.round(m.revenue * factor);
    const profit = Math.round(m.profit * factor);
    const incentiveEarned = Math.round(profit * (incentivePct / 100));
    const isPast = i < months.length - 1;
    return {
      id: `rpt-${empId}-${m.month}`,
      employeeId: empId,
      month: m.month,
      totalOrders: Math.round(m.orders * factor),
      totalRevenue: revenue,
      totalProfit: profit,
      incentiveEarned,
      salaryAmount: baseSalary,
      salaryCredited: isPast,
      incentivePaid: isPast && i < months.length - 2,
      creditedAt: isPast ? `${m.month}-28T10:00:00Z` : null,
      incentivePaidAt:
        isPast && i < months.length - 2
          ? `${m.month}-30T10:00:00Z`
          : null,
      createdAt: `${m.month}-01T00:00:00Z`,
    };
  });
}

// ── Generate all reports ──
export const mockMonthlyReports: MonthlyReport[] = mockEmployees.flatMap(
  (emp) => generateReports(emp.id, emp.baseSalary, emp.incentivePercentage)
);

// ── Helper Functions ──
export function getEmployeeReports(employeeId: string, reportsSource?: MonthlyReport[]): MonthlyReport[] {
  const source = reportsSource || mockMonthlyReports;
  return source.filter((r) => r.employeeId === employeeId);
}

export function getCurrentMonthReport(
  employeeId: string,
  reportsSource?: MonthlyReport[]
): MonthlyReport | undefined {
  const source = reportsSource || mockMonthlyReports;
  return source.find(
    (r) => r.employeeId === employeeId && r.month === "2026-02"
  );
}

export function getLifetimeStats(employeeId: string, reportsSource?: MonthlyReport[]) {
  const reports = getEmployeeReports(employeeId, reportsSource);
  return {
    totalRevenue: reports.reduce((s, r) => s + r.totalRevenue, 0),
    totalProfit: reports.reduce((s, r) => s + r.totalProfit, 0),
    totalOrders: reports.reduce((s, r) => s + r.totalOrders, 0),
    totalIncentiveEarned: reports.reduce((s, r) => s + r.incentiveEarned, 0),
    totalSalaryPaid: reports
      .filter((r) => r.salaryCredited)
      .reduce((s, r) => s + r.salaryAmount, 0),
    monthsWorked: reports.length,
  };
}

export function formatMonth(month: string): string {
  const [year, m] = month.split("-");
  const date = new Date(parseInt(year), parseInt(m) - 1);
  return date.toLocaleDateString("en-IN", {
    month: "short",
    year: "numeric",
  });
}

export function formatCurrency(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}