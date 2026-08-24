import { useState, useEffect, useCallback } from "react";
import {
    collection,
    query,
    orderBy,
    getDocs,
    addDoc,
    updateDoc,
    doc,
    serverTimestamp,
} from "firebase/firestore";
import { db } from "../config/firebase";

export interface Hospital {
    id: string;
    name: string;
    city: string;
    address: string;
    type: string;
    contactPerson: string;
    contact: string;
    status: "Active" | "Inactive";
    addedBy: string;
    addedByName?: string;
    lifetimeRevenue: number;
    lifetimeProfit: number;
    lifetimeTotalOrders: number;
    outstandingAmount: number;
    lastOrderDate: string;
    createdAt: string;
}

export function useHospitals() {
    const [hospitals, setHospitals] = useState<Hospital[]>([]);
    const [loading, setLoading] = useState(true);

    const refetch = useCallback(async () => {
        const q = query(collection(db, "hospitals"), orderBy("name"));
        const snap = await getDocs(q);
        setHospitals(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Hospital)));
    }, []);

    useEffect(() => {
        setLoading(true);
        refetch().finally(() => setLoading(false));
    }, [refetch]);

    return { hospitals, loading, refetch };
}

export async function addHospital(data: Omit<Hospital, "id" | "lifetimeRevenue" | "lifetimeProfit" | "lifetimeTotalOrders" | "outstandingAmount" | "lastOrderDate">, addedByUid: string) {
    return addDoc(collection(db, "hospitals"), {
        ...data,
        addedBy: addedByUid,
        lifetimeRevenue: 0,
        lifetimeProfit: 0,
        lifetimeTotalOrders: 0,
        outstandingAmount: 0,
        lastOrderDate: null,
        createdAt: new Date().toISOString().split("T")[0],
    });
}

export async function updateHospital(id: string, data: Partial<Hospital>) {
    return updateDoc(doc(db, "hospitals", id), data);
}

export async function deleteHospital(id: string) {
    // Soft delete: mark as inactive to preserve order history
    return updateDoc(doc(db, "hospitals", id), { status: "Inactive" });
}
