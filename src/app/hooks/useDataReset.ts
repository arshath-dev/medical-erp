import { collection, getDocs, writeBatch, type DocumentReference } from "firebase/firestore";
import { db } from "../config/firebase";

// Firestore batches cap at 500 writes; stay under that with margin.
const CHUNK_SIZE = 450;

async function commitDeletes(refs: DocumentReference[]) {
    for (let i = 0; i < refs.length; i += CHUNK_SIZE) {
        const batch = writeBatch(db);
        refs.slice(i, i + CHUNK_SIZE).forEach((ref) => batch.delete(ref));
        await batch.commit();
    }
}

export interface ResetSummary {
    ordersDeleted: number;
    orderItemsDeleted: number;
    invoicesDeleted: number;
    reportsDeleted: number;
    hospitalsReset: number;
}

/**
 * Wipes transactional data (Orders + their orderItems, Invoices, Monthly
 * Reports) and resets each hospital's lifetime counters back to zero.
 * Products, Hospitals (as records), Employees, and logins are left intact.
 */
export async function resetTransactionalData(): Promise<ResetSummary> {
    const ordersSnap = await getDocs(collection(db, "orders"));

    // Collect every orderItems subcollection doc across all orders first,
    // since they must be deleted before (or independently of) their parents.
    const orderItemRefs: DocumentReference[] = [];
    await Promise.all(ordersSnap.docs.map(async (orderDoc) => {
        const itemsSnap = await getDocs(collection(db, "orders", orderDoc.id, "orderItems"));
        itemsSnap.docs.forEach((itemDoc) => orderItemRefs.push(itemDoc.ref));
    }));
    await commitDeletes(orderItemRefs);

    const orderRefs = ordersSnap.docs.map((d) => d.ref);
    await commitDeletes(orderRefs);

    const invoicesSnap = await getDocs(collection(db, "invoices"));
    await commitDeletes(invoicesSnap.docs.map((d) => d.ref));

    const reportsSnap = await getDocs(collection(db, "monthlyReports"));
    await commitDeletes(reportsSnap.docs.map((d) => d.ref));

    const hospitalsSnap = await getDocs(collection(db, "hospitals"));
    for (let i = 0; i < hospitalsSnap.docs.length; i += CHUNK_SIZE) {
        const batch = writeBatch(db);
        hospitalsSnap.docs.slice(i, i + CHUNK_SIZE).forEach((hDoc) => {
            batch.update(hDoc.ref, {
                lifetimeRevenue: 0,
                lifetimeProfit: 0,
                lifetimeTotalOrders: 0,
                totalOrders: 0,
                outstandingAmount: 0,
                lastOrderDate: null,
            });
        });
        await batch.commit();
    }

    return {
        ordersDeleted: orderRefs.length,
        orderItemsDeleted: orderItemRefs.length,
        invoicesDeleted: invoicesSnap.docs.length,
        reportsDeleted: reportsSnap.docs.length,
        hospitalsReset: hospitalsSnap.docs.length,
    };
}
