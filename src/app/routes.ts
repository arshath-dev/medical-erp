import { createBrowserRouter } from "react-router";
import { AppLayout } from "./components/layout/AppLayout";
import { DashboardPage } from "./pages/DashboardPage";
import { ProductsPage } from "./pages/ProductsPage";
import { HospitalsPage } from "./pages/HospitalsPage";
import { OrdersPage } from "./pages/OrdersPage";
import { CreateOrderPage } from "./pages/CreateOrderPage";
import { InvoicesPage } from "./pages/InvoicesPage";
import { EmployeesPage } from "./pages/EmployeesPage";
import { TallyReportPage } from "./pages/TallyReportPage";
import { SettingsPage } from "./pages/SettingsPage";
import { ProfilePage } from "./pages/ProfilePage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { AdminLoginPage, EmployeeLoginPage } from "./pages/PortalLoginPage";
import { RegisterPage } from "./pages/RegisterPage";
import { AdminRegisterPage } from "./pages/AdminRegisterPage";
import { ForgotPasswordPage } from "./pages/ForgotPasswordPage";

export const router = createBrowserRouter([
  {
    path: "/login",
    Component: AdminLoginPage,
  },
  {
    path: "/employee-login",
    Component: EmployeeLoginPage,
  },
  {
    path: "/register",
    Component: RegisterPage,
  },
  {
    path: "/admin-register",
    Component: AdminRegisterPage,
  },
  {
    path: "/forgot-password",
    Component: ForgotPasswordPage,
  },
  {
    path: "/",
    Component: AppLayout,
    children: [
      { index: true, Component: DashboardPage },
      { path: "employees", Component: EmployeesPage },
      { path: "products", Component: ProductsPage },
      { path: "hospitals", Component: HospitalsPage },
      { path: "orders", Component: OrdersPage },
      { path: "orders/create", Component: CreateOrderPage },
      { path: "invoices", Component: InvoicesPage },
      { path: "reports", Component: TallyReportPage },
      { path: "settings", Component: SettingsPage },
      { path: "profile", Component: ProfilePage },
      { path: "*", Component: NotFoundPage },
    ],
  },
]);
