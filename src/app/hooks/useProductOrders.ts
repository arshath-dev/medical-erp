import { useEffect, useState } from "react";
import { collection, collectionGroup, query, getDocs, where, documentId } from "firebase/firestore";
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

/** Firestore allows at most 30 values in an `in` filter. */
const IN_CHUNK = 30;

async function fetchOrdersByIds(ids: string[]): Promise<Map<string, Record<string, unknown>>> {
    const out = new Map<string, Record<string, unknown>>();
    for (let i = 0; i < ids.length; i += IN_CHUNK) {
        const chunk = ids.slice(i, i + IN_CHUNK);
        if (!chunk.length) continue;
        const snap = await getDocs(query(collection(db, "orders"), where(documentId(), "in", chunk)));
        snap.docs.forEach((d) => out.set(d.id, d.data()));
    }
    return out;
}

/**
 * Order history for one product.
 *
 * Uses a collectionGroup query across every order's `orderItems`, then loads
 * only the handful of parent orders that actually matched. The earlier
 * version read *every* order and then issued one subcollection query per
 * order — so looking up a product that had sold twice still cost as many
 * round trips as there were orders in the business.
 *
 * Cancelled orders are excluded: their stock was returned and their revenue
 * reversed, so counting them would overstate how a product is selling.
 */
export async function fetchProductOrderHistory(productId: string): Promise<ProductOrderEntry[]> {
    const itemsSnap = await getDocs(
        query(collectionGroup(db, "orderItems"), where("productId", "==", productId))
    );

    const orderIds = Array.from(
        new Set(
            itemsSnap.docs
                .map((d) => d.ref.parent.parent?.id)
                .filter((id): id is string => !!id)
        )
    );
    const orders = await fetchOrdersByIds(orderIds);

    const results: ProductOrderEntry[] = [];
    itemsSnap.docs.forEach((itemDoc) => {
        const orderId = itemDoc.ref.parent.parent?.id;
        if (!orderId) return;
        const order = orders.get(orderId);
        if (!order || order.status === "Cancelled") return;

        const item = itemDoc.data();
        results.push({
            orderId,
            hospitalName: (order.hospitalName as string) || "",
            hospitalId: (order.hospitalId as string) || "",
            employeeName: (order.employeeName as string) || "",
            date: (order.date as string) || "",
            quantity: item.quantity || 0,
            sellingPrice: item.sellingPriceSnapshot || 0,
            lineRevenue: item.lineRevenue || 0,
            lineProfit: item.lineProfit || 0,
            gstRate: item.gstRateSnapshot || 18,
        });
    });

    results.sort((a, b) => b.date.localeCompare(a.date));
    return results;
}

export interface TopProductEntry {
    productId: string;
    productName: string;
    quantity: number;
    revenue: number;
    profit: number;
    orderCount: number;
}

/**
 * Best-selling products by revenue, across every non-cancelled order.
 *
 * One collectionGroup read over the line items plus one small query for the
 * cancelled order ids, rather than walking the orders collection.
 */
export async function fetchTopProducts(limitCount = 5): Promise<TopProductEntry[]> {
    const [itemsSnap, cancelledSnap] = await Promise.all([
        getDocs(collectionGroup(db, "orderItems")),
        getDocs(query(collection(db, "orders"), where("status", "==", "Cancelled"))),
    ]);

    const cancelled = new Set(cancelledSnap.docs.map((d) => d.id));
    const byProduct = new Map<string, TopProductEntry>();
    const ordersSeen = new Map<string, Set<string>>();

    itemsSnap.docs.forEach((d) => {
        const orderId = d.ref.parent.parent?.id;
        if (!orderId || cancelled.has(orderId)) return;

        const item = d.data();
        const productId = (item.productId as string) || "";
        if (!productId) return;

        const entry =
            byProduct.get(productId) || {
                productId,
                productName: (item.productNameSnapshot as string) || "Unknown product",
                quantity: 0,
                revenue: 0,
                profit: 0,
                orderCount: 0,
            };

        entry.quantity += (item.quantity as number) || 0;
        entry.revenue += (item.lineRevenue as number) || 0;
        entry.profit += (item.lineProfit as number) || 0;
        byProduct.set(productId, entry);

        const seen = ordersSeen.get(productId) || new Set<string>();
        seen.add(orderId);
        ordersSeen.set(productId, seen);
    });

    byProduct.forEach((entry, productId) => {
        entry.orderCount = ordersSeen.get(productId)?.size || 0;
    });

    return Array.from(byProduct.values())
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, limitCount);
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
