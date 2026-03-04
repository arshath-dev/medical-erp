// seed.mjs — Run once with: node seed.mjs
// Populates Firestore with all initial data for Skandha Infix Medical ERP
// Requires: npm install firebase (already installed)
// NOTE: This uses the client SDK with admin credentials (signInWithEmailAndPassword)
// to bypass Security Rules during seeding.

import { initializeApp } from "firebase/app";
import {
    getFirestore,
    doc,
    setDoc,
    collection,
    addDoc,
    writeBatch,
    serverTimestamp,
} from "firebase/firestore";
import { getAuth, signInWithEmailAndPassword } from "firebase/auth";

const firebaseConfig = {
    apiKey: "AIzaSyD0HcAb5zu8iaFmnMBGsrachjbFumFAg88",
    authDomain: "medical-erp-76b27.firebaseapp.com",
    projectId: "medical-erp-76b27",
    storageBucket: "medical-erp-76b27.firebasestorage.app",
    messagingSenderId: "261067916920",
    appId: "1:261067916920:web:3d059313d898ef70770f8d",
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// ── Admin UID (created manually in Firebase Console) ──
const ADMIN_UID = "sZIVNhSqtHh6VPRcMptwRbzxQOJ3";

// ── Employee UIDs — fill these after creating accounts in Firebase Console ──
// Go to: Firebase Console → Authentication → Add User for each
// Email/password as listed below, then paste the UID here and re-run
const EMPLOYEES = [
    { uid: "rIMUNlNT1iZ2hbhwBNgVJF9WBHI2", name: "Rajesh Patel", email: "rajesh@skandha.com", password: "Rajesh@123", role: "Sales Executive", baseSalary: 35000, incentivePercentage: 10, hospitalsCount: 18, isActive: true, createdAt: "2024-06-15" },
    { uid: "9vUms9lBBiNFOUqDMUuapw4uE9O2", name: "Sneha Reddy", email: "sneha@skandha.com", password: "Sneha@123", role: "Sales Executive", baseSalary: 35000, incentivePercentage: 10, hospitalsCount: 15, isActive: true, createdAt: "2024-08-01" },
    { uid: "CPEWbBDkHjXBzIVFcncjRqT1zAG2", name: "Amit Sharma", email: "amit@skandha.com", password: "Amit@123", role: "Sales Executive", baseSalary: 32000, incentivePercentage: 8, hospitalsCount: 12, isActive: true, createdAt: "2024-09-10" },
    { uid: "CyYul7bslrPu6JNQ2l1KL1dqZ4r1", name: "Priya Nair", email: "priya@skandha.com", password: "Priya@123", role: "Sales Executive", baseSalary: 30000, incentivePercentage: 8, hospitalsCount: 10, isActive: false, createdAt: "2024-11-20" },
    { uid: "ROa6eDPvGkbLHjDO4AEKlSSqfkL2", name: "Vikram Singh", email: "vikram@skandha.com", password: "Vikram@123", role: "Sales Manager", baseSalary: 55000, incentivePercentage: 12, hospitalsCount: 22, isActive: true, createdAt: "2024-03-01" },
];

// NOTE: Before running, create these accounts in Firebase Console:
// Authentication → Add User:
//   rajesh@skandha.com / Rajesh@123
//   sneha@skandha.com  / Sneha@123
//   amit@skandha.com   / Amit@123
//   priya@skandha.com  / Priya@123
//   vikram@skandha.com / Vikram@123
// Then paste the UIDs into EMPLOYEES array above and re-run this script.

const PRODUCTS = [
    { id: "PRD-001", name: "Amoxicillin 500mg", category: "Antibiotics", costPrice: 85, sellingPrice: 120, stock: 2400, isActive: true },
    { id: "PRD-002", name: "Paracetamol 650mg", category: "Analgesics", costPrice: 28, sellingPrice: 45, stock: 5200, isActive: true },
    { id: "PRD-003", name: "Atorvastatin 10mg", category: "Cardiovascular", costPrice: 120, sellingPrice: 180, stock: 150, isActive: true },
    { id: "PRD-004", name: "Metformin 500mg", category: "Antidiabetic", costPrice: 52, sellingPrice: 85, stock: 3100, isActive: true },
    { id: "PRD-005", name: "Omeprazole 20mg", category: "Gastrointestinal", costPrice: 58, sellingPrice: 95, stock: 0, isActive: true },
    { id: "PRD-006", name: "Ciprofloxacin 500mg", category: "Antibiotics", costPrice: 95, sellingPrice: 140, stock: 1800, isActive: true },
    { id: "PRD-007", name: "Losartan 50mg", category: "Cardiovascular", costPrice: 105, sellingPrice: 165, stock: 80, isActive: true },
    { id: "PRD-008", name: "Azithromycin 250mg", category: "Antibiotics", costPrice: 145, sellingPrice: 210, stock: 920, isActive: true },
];

const HOSPITALS = [
    { id: "H001", name: "Apollo Hospitals", city: "Chennai", contact: "+91 98765 43210", contactPerson: "Dr. Rajesh Kumar", address: "21, Greams Lane, Chennai 600006", type: "Multi-Specialty", totalOrders: 145, lifetimeRevenue: 1856000, lifetimeProfit: 420000, outstandingAmount: 0, lastOrderDate: "2026-02-24", addedByName: "Rajesh Patel", status: "Active", createdAt: "2025-01-15" },
    { id: "H002", name: "Fortis Healthcare", city: "Mumbai", contact: "+91 98765 43211", contactPerson: "Dr. Ananya Sharma", address: "Mulund West, Mumbai 400078", type: "Super Specialty", totalOrders: 98, lifetimeRevenue: 1245000, lifetimeProfit: 295000, outstandingAmount: 122000, lastOrderDate: "2026-02-24", addedByName: "Sneha Reddy", status: "Active", createdAt: "2025-03-08" },
    { id: "H003", name: "Max Super Specialty", city: "New Delhi", contact: "+91 98765 43212", contactPerson: "Dr. Vikram Singh", address: "1, Press Enclave Road, Saket, New Delhi", type: "Super Specialty", totalOrders: 112, lifetimeRevenue: 1520000, lifetimeProfit: 360000, outstandingAmount: 0, lastOrderDate: "2026-02-23", addedByName: "Amit Sharma", status: "Active", createdAt: "2025-02-20" },
    { id: "H004", name: "Medanta Hospital", city: "Gurugram", contact: "+91 98765 43213", contactPerson: "Dr. Priya Mehta", address: "Sector 38, Gurugram, Haryana 122001", type: "Multi-Specialty", totalOrders: 76, lifetimeRevenue: 980000, lifetimeProfit: 225000, outstandingAmount: 0, lastOrderDate: "2026-02-23", addedByName: "Priya Nair", status: "Inactive", createdAt: "2025-04-12" },
    { id: "H005", name: "AIIMS Delhi", city: "New Delhi", contact: "+91 98765 43214", contactPerson: "Dr. Suresh Reddy", address: "Sri Aurobindo Marg, Ansari Nagar, Delhi", type: "Government", totalOrders: 203, lifetimeRevenue: 2845000, lifetimeProfit: 680000, outstandingAmount: 97800, lastOrderDate: "2026-02-22", addedByName: "Rajesh Patel", status: "Active", createdAt: "2025-01-05" },
    { id: "H006", name: "Manipal Hospitals", city: "Bangalore", contact: "+91 98765 43215", contactPerson: "Dr. Kavita Iyer", address: "98, HAL Old Airport Rd, Bengaluru 560017", type: "Multi-Specialty", totalOrders: 89, lifetimeRevenue: 1120000, lifetimeProfit: 265000, outstandingAmount: 0, lastOrderDate: "2026-02-20", addedByName: "Sneha Reddy", status: "Active", createdAt: "2025-05-18" },
];

function generateReports(empId, baseSalary, incentivePct) {
    const months = [
        { month: "2025-09", orders: 12, revenue: 185000, profit: 42000 },
        { month: "2025-10", orders: 15, revenue: 210000, profit: 48500 },
        { month: "2025-11", orders: 14, revenue: 198000, profit: 45000 },
        { month: "2025-12", orders: 18, revenue: 265000, profit: 61000 },
        { month: "2026-01", orders: 20, revenue: 312000, profit: 72000 },
        { month: "2026-02", orders: 17, revenue: 284000, profit: 65500 },
    ];
    const factor = empId === "emp-001" ? 1.0 : empId === "emp-002" ? 0.88 : empId === "emp-003" ? 0.76 : empId === "emp-004" ? 0.65 : 1.25;

    return months.map((m, i) => {
        const revenue = Math.round(m.revenue * factor);
        const profit = Math.round(m.profit * factor);
        const incentiveEarned = Math.round(profit * (incentivePct / 100));
        const isPast = i < months.length - 1;
        return {
            employeeId: empId,
            month: m.month,
            totalOrders: Math.round(m.orders * factor),
            totalRevenue: revenue,
            totalProfit: profit,
            incentiveEarned,
            baseSalarySnapshot: baseSalary,
            incentivePercentageSnapshot: incentivePct,
            salaryAmount: baseSalary,
            salaryCredited: isPast,
            incentivePaid: isPast && i < months.length - 2,
            creditedAt: isPast ? `${m.month}-28T10:00:00Z` : null,
            incentivePaidAt: isPast && i < months.length - 2 ? `${m.month}-30T10:00:00Z` : null,
            adjustments: [],
            netAdjustment: 0,
            isLocked: isPast,
        };
    });
}

async function seed() {
    console.log("🔐 Signing in as admin...");
    await signInWithEmailAndPassword(auth, "admin@skandha.com", "123456");
    console.log("✅ Signed in.");

    // ── 1. Admin user doc ──
    console.log("\n📝 Seeding admin user doc...");
    await setDoc(doc(db, "users", ADMIN_UID), {
        name: "Dr. Arvind Kumar",
        email: "admin@skandha.com",
        role: "admin",
        phone: "+91 98765 00000",
        isActive: true,
        createdAt: "2024-01-01",
    });
    console.log("✅ Admin user doc written.");

    // ── 2. Employee user docs (only if UIDs are filled) ──
    const empIdMap = {}; // will map emp-001 etc. to real uid
    const empsWithUid = EMPLOYEES.filter(e => e.uid);
    const legacyIds = ["emp-001", "emp-002", "emp-003", "emp-004", "emp-005"];

    if (empsWithUid.length === 0) {
        console.log("\n⚠️  No employee UIDs provided yet.");
        console.log("   Create these accounts in Firebase Console → Authentication → Add User:");
        EMPLOYEES.forEach(e => console.log(`   ${e.email}  /  ${e.password}`));
        console.log("   Then paste UIDs into EMPLOYEES array in this script and re-run.\n");
    } else {
        console.log(`\n📝 Seeding ${empsWithUid.length} employee user docs...`);
        for (let i = 0; i < EMPLOYEES.length; i++) {
            const emp = EMPLOYEES[i];
            if (!emp.uid) continue;
            empIdMap[legacyIds[i]] = emp.uid;
            await setDoc(doc(db, "users", emp.uid), {
                name: emp.name,
                email: emp.email,
                role: "employee",
                phone: `+91 98765 4321${i}`,
                isActive: emp.isActive,
                createdAt: emp.createdAt,
            });
            await setDoc(doc(db, "employeePayroll", emp.uid), {
                baseSalary: emp.baseSalary,
                incentivePercentage: emp.incentivePercentage,
                hospitalsCount: emp.hospitalsCount,
                effectiveFrom: emp.createdAt,
            });
        }
        console.log("✅ Employee docs written.");
    }

    // ── 3. Products ──
    console.log("\n📦 Seeding products...");
    for (const p of PRODUCTS) {
        await setDoc(doc(db, "products", p.id), {
            name: p.name,
            category: p.category,
            costPrice: p.costPrice,
            sellingPrice: p.sellingPrice,
            stock: p.stock,
            isActive: p.isActive,
            unit: "Units",
            createdAt: "2024-01-01",
            updatedAt: "2024-01-01",
        });
    }
    console.log("✅ Products seeded.");

    // ── 4. Hospitals ──
    console.log("\n🏥 Seeding hospitals...");
    for (const h of HOSPITALS) {
        const { id, ...data } = h;
        await setDoc(doc(db, "hospitals", id), {
            ...data,
            addedBy: ADMIN_UID,
        });
    }
    console.log("✅ Hospitals seeded.");

    // ── 5. Monthly Reports (only if employee UIDs provided) ──
    if (empsWithUid.length > 0) {
        console.log("\n📊 Seeding monthly reports...");
        for (let i = 0; i < EMPLOYEES.length; i++) {
            const emp = EMPLOYEES[i];
            if (!emp.uid) continue;
            const legacyId = legacyIds[i];
            const reports = generateReports(legacyId, emp.baseSalary, emp.incentivePercentage);
            for (const r of reports) {
                const docId = `${emp.uid}_${r.month}`;
                await setDoc(doc(db, "monthlyReports", docId), {
                    ...r,
                    employeeId: emp.uid,
                });
            }
        }
        console.log("✅ Monthly reports seeded.");
    }

    // ── 6. Orders + OrderItems ──
    // Seed orders only if we have employee UIDs so we can set real employeeId
    if (empsWithUid.length > 0) {
        console.log("\n🛒 Seeding orders...");
        const sampleOrders = [
            { hospitalId: "H001", hospitalName: "Apollo Hospitals", employeeIdx: 0, status: "approved", amount: 84500, totalCost: 62000, totalRevenue: 84500, totalProfit: 22500, date: "2026-02-24", month: "2026-02" },
            { hospitalId: "H002", hospitalName: "Fortis Healthcare", employeeIdx: 1, status: "pending", amount: 122000, totalCost: 90000, totalRevenue: 122000, totalProfit: 32000, date: "2026-02-24", month: "2026-02" },
            { hospitalId: "H003", hospitalName: "Max Super Specialty", employeeIdx: 2, status: "pending", amount: 56200, totalCost: 42000, totalRevenue: 56200, totalProfit: 14200, date: "2026-02-23", month: "2026-02" },
            { hospitalId: "H004", hospitalName: "Medanta Hospital", employeeIdx: 3, status: "approved", amount: 215000, totalCost: 160000, totalRevenue: 215000, totalProfit: 55000, date: "2026-02-23", month: "2026-02" },
            { hospitalId: "H005", hospitalName: "AIIMS Delhi", employeeIdx: 0, status: "rejected", amount: 97800, totalCost: 72000, totalRevenue: 97800, totalProfit: 25800, date: "2026-02-22", month: "2026-02" },
            { hospitalId: "H006", hospitalName: "Manipal Hospitals", employeeIdx: 1, status: "pending", amount: 68400, totalCost: 50000, totalRevenue: 68400, totalProfit: 18400, date: "2026-02-22", month: "2026-02" },
            { hospitalId: "H001", hospitalName: "Apollo Hospitals", employeeIdx: 2, status: "approved", amount: 145000, totalCost: 108000, totalRevenue: 145000, totalProfit: 37000, date: "2026-02-21", month: "2026-02" },
        ];

        for (const o of sampleOrders) {
            const emp = EMPLOYEES[o.employeeIdx];
            if (!emp?.uid) continue;
            const orderRef = await addDoc(collection(db, "orders"), {
                hospitalId: o.hospitalId,
                hospitalName: o.hospitalName,
                employeeId: emp.uid,
                employeeName: emp.name,
                status: o.status,
                month: o.month,
                amount: o.amount,
                totalCost: o.totalCost,
                totalRevenue: o.totalRevenue,
                totalProfit: o.totalProfit,
                isLocked: false,
                date: o.date,
                createdAt: `${o.date}T08:00:00Z`,
                updatedAt: `${o.date}T08:00:00Z`,
            });

            // Seed a sample orderItem
            await addDoc(collection(db, "orders", orderRef.id, "orderItems"), {
                productId: "PRD-001",
                productNameSnapshot: "Amoxicillin 500mg",
                costPriceSnapshot: 85,
                sellingPriceSnapshot: 120,
                quantity: Math.round(o.amount / 120),
                lineRevenue: o.totalRevenue,
                lineCost: o.totalCost,
                lineProfit: o.totalProfit,
            });

            // Seed statusHistory for non-pending orders
            if (o.status !== "pending") {
                await addDoc(collection(db, "orders", orderRef.id, "statusHistory"), {
                    from: "pending",
                    to: o.status,
                    changedBy: ADMIN_UID,
                    changedByName: "Dr. Arvind Kumar",
                    changedAt: `${o.date}T10:00:00Z`,
                    note: "",
                    financialEffect: { revenueApplied: o.status === "approved" ? o.totalRevenue : 0, profitApplied: o.status === "approved" ? o.totalProfit : 0 },
                });
            }
        }
        console.log("✅ Orders seeded.");
    }

    // ── 7. Invoices ──
    if (empsWithUid.length > 0) {
        console.log("\n🧾 Seeding invoices...");
        const invoices = [
            { id: "INV-1895", hospitalId: "H001", hospitalName: "Apollo Hospitals", empIdx: 0, amount: 84500, status: "Paid", date: "2026-02-24", dueDate: "2026-03-10" },
            { id: "INV-1894", hospitalId: "H002", hospitalName: "Fortis Healthcare", empIdx: 1, amount: 122000, status: "Unpaid", date: "2026-02-24", dueDate: "2026-03-10" },
            { id: "INV-1893", hospitalId: "H004", hospitalName: "Medanta Hospital", empIdx: 3, amount: 215000, status: "Paid", date: "2026-02-23", dueDate: "2026-03-09" },
            { id: "INV-1892", hospitalId: "H005", hospitalName: "AIIMS Delhi", empIdx: 0, amount: 97800, status: "Overdue", date: "2026-02-22", dueDate: "2026-03-08" },
            { id: "INV-1891", hospitalId: "H001", hospitalName: "Apollo Hospitals", empIdx: 2, amount: 145000, status: "Unpaid", date: "2026-02-21", dueDate: "2026-03-07" },
        ];

        for (const inv of invoices) {
            const emp = EMPLOYEES[inv.empIdx];
            if (!emp?.uid) continue;
            const subtotal = Math.round(inv.amount / 1.18);
            const taxAmount = inv.amount - subtotal;
            await setDoc(doc(db, "invoices", inv.id), {
                hospitalId: inv.hospitalId,
                employeeId: emp.uid,
                employeeName: emp.name,
                status: inv.status,
                invoiceSnapshot: {
                    hospitalName: inv.hospitalName,
                    hospitalContact: "Dr. Contact",
                    hospitalPhone: "+91 98765 43210",
                    hospitalAddress: "Hospital Address, India",
                    employeeName: emp.name,
                    items: [{ name: "Medical Supplies", qty: 1, sellingPriceSnapshot: inv.amount, lineRevenue: inv.amount }],
                    subtotal,
                    taxRate: 18,
                    taxAmount,
                    grandTotal: inv.amount,
                },
                invoiceDate: inv.date,
                dueDate: inv.dueDate,
                publicShareToken: Math.random().toString(36).substring(2),
                pdfUrl: null,
                createdAt: `${inv.date}T08:00:00Z`,
                paidAt: inv.status === "Paid" ? `${inv.date}T12:00:00Z` : null,
            });
        }
        console.log("✅ Invoices seeded.");
    }

    console.log("\n🎉 Seed complete! Your Firestore database is populated.");
    console.log("─────────────────────────────────────────");
    if (empsWithUid.length === 0) {
        console.log("NEXT STEP: Create employee accounts in Firebase Console,");
        console.log("paste their UIDs into EMPLOYEES array, and re-run this script.");
    } else {
        console.log("All data is in Firestore. Start the app with: npm run dev");
    }
    process.exit(0);
}

seed().catch(e => { console.error("Seed failed:", e); process.exit(1); });
