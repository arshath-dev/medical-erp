import { useEffect, useState } from "react";
import { collection, query, getDocs, where, doc, getDoc } from "firebase/firestore";
import { db } from "../config/firebase";

export interface ProductOrderEntry {
    orderId: string;
    hospitalName: string;
    hospitalId: string;
    employeeName: string;
    date: string;
    quantity: number;
    sellingPrice: number;
    lineRevenue: number;
    lineProfit: number;
    gstRate: number;
}

/**
 * Fetch order history for a specific product.
 *
 * APPROACH: Instead of a collectionGroup query (which requires a Firestore index),
 * we first fetch all order IDs, then query each order's "orderItems" subcollection
 * for the given productId. Regular subcollection queries are indexed automatically.
 */
export async function fetchProductOrderHistory(productId: string): Promise<ProductOrderEntry[]> {
    // Step 1: Get all orders (just IDs + order-level fields needed)
    const ordersSnap = await getDocs(collection(db, "orders"));
    const results: ProductOrderEntry[] = [];

    // Step 2: For each order, check its orderItems subcollection for this product
    await Promise.all(ordersSnap.docs.map(async (orderDoc) => {
        const order = orderDoc.data();

        // Query this order's items subcollection for the specific product
        const itemsQuery = query(
            collection(db, "orders", orderDoc.id, "orderItems"),
            where("productId", "==", productId)
        );
        const itemsSnap = await getDocs(itemsQuery);

        // If this order contains the product, add one entry per matching line
        itemsSnap.docs.forEach((itemDoc) => {
            const item = itemDoc.data();
            results.push({
                orderId: orderDoc.id,
                hospitalName: order.hospitalName || "",
                hospitalId: order.hospitalId || "",
                employeeName: order.employeeName || "",
                date: order.date || "",
                quantity: item.quantity || 0,
                sellingPrice: item.sellingPriceSnapshot || 0,
                lineRevenue: item.lineRevenue || 0,
                lineProfit: item.lineProfit || 0,
                gstRate: item.gstRateSnapshot || 18,
            });
        });
    }));

    // Sort by date descending
    results.sort((a, b) => b.date.localeCompare(a.date));
    return results;
}

/** React hook — surfaces errors so the UI can display them */
export function useProductOrderHistory(productId: string | null) {
    const [history, setHistory] = useState<ProductOrderEntry[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!productId) return;
        setLoading(true);
        setError(null);
        fetchProductOrderHistory(productId)
            .then(setHistory)
            .catch((err) => {
                console.error("Product order history error:", err);
                setError(err?.message || "Failed to load order history.");
            })
            .finally(() => setLoading(false));
    }, [productId]);

    return { history, loading, error };
}
