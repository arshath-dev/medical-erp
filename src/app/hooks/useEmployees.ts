import { useState, useEffect, useCallback } from "react";
import {
    collection,
    query,
    where,
    orderBy,
    getDocs,
    doc,
    getDoc,
    setDoc,
} from "firebase/firestore";
import { db } from "../config/firebase";
import { notify } from "../services/notifications";
import { AUDIENCE_ADMINS } from "../domain/notification";
import { createUserWithEmailAndPassword, getAuth } from "firebase/auth";
import { firebaseConfig } from "../config/firebase";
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

    const refetch = useCallback(async () => {
        if (uid) {
            // ── Employee mode: only fetch own data ──
            const [userSnap, payrollSnap] = await Promise.all([
                getDoc(doc(db, "users", uid)),
                getDoc(doc(db, "employeePayroll", uid)),
            ]);

            setEmployees(userSnap.exists() ? [{ id: userSnap.id, ...userSnap.data() } as Employee] : []);

            const map = new Map<string, EmployeePayroll>();
            if (payrollSnap.exists()) {
                map.set(uid, { uid, ...payrollSnap.data() } as EmployeePayroll);
            }
            setPayrolls(map);
        } else {
            // ── Admin mode: fetch all employees + all payrolls ──
            const uq = query(
                collection(db, "users"),
                where("role", "==", "employee"),
                orderBy("name")
            );
            const pq = query(collection(db, "employeePayroll"));

            const [usersSnap, payrollsSnap] = await Promise.all([getDocs(uq), getDocs(pq)]);

            setEmployees(usersSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Employee)));

            const map = new Map<string, EmployeePayroll>();
            payrollsSnap.docs.forEach((d) => map.set(d.id, { uid: d.id, ...d.data() } as EmployeePayroll));
            setPayrolls(map);
        }
    }, [uid]);

    useEffect(() => {
        setLoading(true);
        refetch().finally(() => setLoading(false));
    }, [refetch]);

    return { employees, payrolls, loading, refetch };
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

    notify({
        type: "user.registered",
        title: `Employee added · ${userData.name}`,
        body: `${userData.email} can now sign in to the employee portal.`,
        audience: AUDIENCE_ADMINS,
        link: "/employees",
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
