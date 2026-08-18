import { useState, useEffect } from "react";
import {
    collection,
    query,
    where,
    orderBy,
    onSnapshot,
    doc,
    getDoc,
    updateDoc,
    setDoc,
} from "firebase/firestore";
import { db } from "../config/firebase";
import { createUserWithEmailAndPassword, getAuth } from "firebase/auth";
import { auth, firebaseConfig } from "../config/firebase";
import { initializeApp } from "firebase/app";

export interface Employee {
    id: string; // Firestore doc ID = Firebase Auth UID
    name: string;
    email: string;
    phone: string;
    role: string;
    isActive: boolean;
    createdAt: string;
}

export interface EmployeePayroll {
    uid: string;
    baseSalary: number;
    incentivePercentage: number;
    hospitalsCount: number;
}

/**
 * useEmployees(uid?)
 *
 * - Admin mode (no uid): subscribes to all employees + all payrolls
 * - Employee mode (uid provided): fetches ONLY that one user + their own payroll
 *   This avoids permission-denied errors since employees can only read their own payroll doc.
 */
export function useEmployees(uid?: string) {
    const [employees, setEmployees] = useState<Employee[]>([]);
    const [payrolls, setPayrolls] = useState<Map<string, EmployeePayroll>>(new Map());
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (uid) {
            // ── Employee mode: only fetch own data ──
            let userDone = false;
            let payrollDone = false;
            const checkDone = () => { if (userDone && payrollDone) setLoading(false); };

            // Subscribe to their own user doc
            const uUnsub = onSnapshot(doc(db, "users", uid), (snap) => {
                if (snap.exists()) {
                    setEmployees([{ id: snap.id, ...snap.data() } as Employee]);
                } else {
                    setEmployees([]);
                }
                userDone = true;
                checkDone();
            });

            // Subscribe to their own payroll doc
            const pUnsub = onSnapshot(doc(db, "employeePayroll", uid), (snap) => {
                const map = new Map<string, EmployeePayroll>();
                if (snap.exists()) {
                    map.set(uid, { uid, ...snap.data() } as EmployeePayroll);
                }
                setPayrolls(map);
                payrollDone = true;
                checkDone();
            });

            return () => { uUnsub(); pUnsub(); };
        } else {
            // ── Admin mode: fetch all employees + all payrolls ──
            const uq = query(
                collection(db, "users"),
                where("role", "==", "employee"),
                orderBy("name")
            );
            const pq = query(collection(db, "employeePayroll"));

            let usersDone = false;
            let payrollDone = false;
            const checkDone = () => { if (usersDone && payrollDone) setLoading(false); };

            const u = onSnapshot(uq, (snap) => {
                setEmployees(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Employee)));
                usersDone = true;
                checkDone();
            });

            const p = onSnapshot(pq, (snap) => {
                const map = new Map<string, EmployeePayroll>();
                snap.docs.forEach((d) => map.set(d.id, { uid: d.id, ...d.data() } as EmployeePayroll));
                setPayrolls(map);
                payrollDone = true;
                checkDone();
            });

            return () => { u(); p(); };
        }
    }, [uid]);

    return { employees, payrolls, loading };
}

export async function addEmployee(
    data: Omit<Employee, "id"> & { password: string; baseSalary: number; incentivePercentage: number }
) {
    const { password, baseSalary, incentivePercentage, ...userData } = data;
    const secondaryApp = initializeApp(firebaseConfig, `SecondaryApp_${Date.now()}`);
    const secondaryAuth = getAuth(secondaryApp);
    const cred = await createUserWithEmailAndPassword(secondaryAuth, userData.email, password);
    const uid = cred.user.uid;
    await secondaryAuth.signOut(); // DO NOT log out the primary user
    
    await setDoc(doc(db, "users", uid), { ...userData, role: "employee" });
    await setDoc(doc(db, "employeePayroll", uid), {
        baseSalary,
        incentivePercentage,
        hospitalsCount: 0,
        effectiveFrom: new Date().toISOString().split("T")[0],
    });
    return uid;
}

export async function updateEmployeePayroll(
    uid: string,
    field: "baseSalary" | "incentivePercentage",
    value: number
) {
    return setDoc(doc(db, "employeePayroll", uid), { [field]: value }, { merge: true });
}
