import { createBrowserRouter } from "react-router";
import { AppLayout } from "./components/layout/AppLayout";
import { AdminLoginPage, EmployeeLoginPage } from "./pages/PortalLoginPage";

/**
 * Routes are code-split: each page is fetched the first time it is opened
 * rather than shipped in the initial bundle. Reporting pulls in recharts,
 * invoicing pulls in jsPDF, and neither has any business delaying the login
 * screen on a clinic's connection.
 *
 * The login pages and the layout stay eager — they are what a cold visit
 * renders first, so lazy-loading them would only add a round trip.
 */
const lazyPage = <M extends Record<string, unknown>>(
    loader: () => Promise<M>,
    name: keyof M
) => async () => ({ Component: (await loader())[name] as React.ComponentType });

export const router = createBrowserRouter([
    {
        path: "/login",
        Component: AdminLoginPage,
    },
    {
        path: "/employee-login",
        Component: EmployeeLoginPage,
    },
    // /register and /admin-register are deliberately not routed.
    //
    // Both were public and unauthenticated, and /admin-register wrote
    // role: "admin" — anyone who reached that URL on the deployed site got
    // full access to every hospital, invoice and payroll record. Staff
    // accounts are created by an admin on the Employees page instead.
    //
    // The page components are still in src/app/pages if this is ever wanted
    // back; route them behind an admin check rather than publicly.
    {
        path: "/forgot-password",
        lazy: lazyPage(() => import("./pages/ForgotPasswordPage"), "ForgotPasswordPage"),
    },
    {
        path: "/",
        Component: AppLayout,
        children: [
            { index: true, lazy: lazyPage(() => import("./pages/DashboardPage"), "DashboardPage") },
            { path: "employees", lazy: lazyPage(() => import("./pages/EmployeesPage"), "EmployeesPage") },
            { path: "products", lazy: lazyPage(() => import("./pages/ProductsPage"), "ProductsPage") },
            { path: "hospitals", lazy: lazyPage(() => import("./pages/HospitalsPage"), "HospitalsPage") },
            { path: "orders", lazy: lazyPage(() => import("./pages/OrdersPage"), "OrdersPage") },
            { path: "orders/create", lazy: lazyPage(() => import("./pages/CreateOrderPage"), "CreateOrderPage") },
            { path: "invoices", lazy: lazyPage(() => import("./pages/InvoicesPage"), "InvoicesPage") },

            // Accounting
            { path: "accounting", lazy: lazyPage(() => import("./pages/AccountingPage"), "AccountingPage") },
            { path: "ledger", lazy: lazyPage(() => import("./pages/HospitalLedgerPage"), "HospitalLedgerPage") },
            { path: "reports", lazy: lazyPage(() => import("./pages/TallyReportPage"), "TallyReportPage") },
            { path: "analytics", lazy: lazyPage(() => import("./pages/ReportsPage"), "ReportsPage") },

            { path: "settings", lazy: lazyPage(() => import("./pages/SettingsPage"), "SettingsPage") },
            { path: "profile", lazy: lazyPage(() => import("./pages/ProfilePage"), "ProfilePage") },
            { path: "*", lazy: lazyPage(() => import("./pages/NotFoundPage"), "NotFoundPage") },
        ],
    },
]);
