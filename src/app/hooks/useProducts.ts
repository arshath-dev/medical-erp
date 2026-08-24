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

export interface Product {
    id: string;
    name: string;
    costPrice: number;
    sellingPrice: number;
    stock: number;
    batchCode?: string;
    hsnCode?: string;
    accessionNumber?: string;
    isActive: boolean;
    gstRate: number; // e.g. 5, 12, 18
}

export function useProducts() {
    const [products, setProducts] = useState<Product[]>([]);
    const [loading, setLoading] = useState(true);

    const refetch = useCallback(async () => {
        const q = query(collection(db, "products"), orderBy("name"));
        const snap = await getDocs(q);
        setProducts(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Product)));
    }, []);

    useEffect(() => {
        setLoading(true);
        refetch().finally(() => setLoading(false));
    }, [refetch]);

    return { products, loading, refetch };
}

export async function addProduct(data: Omit<Product, "id">) {
    return addDoc(collection(db, "products"), {
        ...data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
    });
}

export async function updateProduct(id: string, data: Partial<Product>) {
    return updateDoc(doc(db, "products", id), { ...data, updatedAt: serverTimestamp() });
}

export async function deleteProduct(id: string) {
    // Soft delete: mark as inactive
    return updateDoc(doc(db, "products", id), { isActive: false, updatedAt: serverTimestamp() });
}
