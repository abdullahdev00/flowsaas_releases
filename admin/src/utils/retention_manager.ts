import { collection, query, where, getDocs, writeBatch, doc, getDoc, Timestamp, orderBy, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { useNotificationStore } from '../store/useNotificationStore';

export interface DailyRetentionSummary {
    date: string;
    orderCount: number;
    rawRevenue: number;
    vaultRevenue: number;
    isSynced: boolean;
    canPurge: boolean;
}

/**
 * Gets a summary of orders grouped by date for retention analysis.
 */
export const getDailyRetentionStats = async (daysThreshold: number): Promise<DailyRetentionSummary[]> => {
    const now = new Date();
    const thresholdDate = new Date(now.getTime() - daysThreshold * 24 * 60 * 60 * 1000);
    thresholdDate.setHours(0, 0, 0, 0);

    const q = query(
        collection(db, 'orders'),
        where('createdAt', '<', Timestamp.fromDate(thresholdDate)),
        orderBy('createdAt', 'desc')
    );

    const querySnapshot = await getDocs(q);
    const ordersByDate: Record<string, { count: number, revenue: number }> = {};

    querySnapshot.forEach(docSnap => {
        const data = docSnap.data();
        const createdAt = data.createdAt;
        if (!createdAt) return;

        const date = createdAt instanceof Timestamp ? createdAt.toDate() : new Date(createdAt);
        const dateId = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

        if (!ordersByDate[dateId]) ordersByDate[dateId] = { count: 0, revenue: 0 };
        ordersByDate[dateId].count++;
        if (data.status === 'completed') {
            ordersByDate[dateId].revenue += (data.total || 0);
        }
    });

    const summaries: DailyRetentionSummary[] = [];

    for (const [dateId, stats] of Object.entries(ordersByDate)) {
        const vaultSnap = await getDoc(doc(db, 'analytics_vault', dateId));
        const vaultRevenue = vaultSnap.exists() ? (vaultSnap.data().totals?.revenue || 0) : 0;

        // Difference threshold for floating point comparison
        const diff = Math.abs(stats.revenue - vaultRevenue);
        const isSynced = vaultSnap.exists() && diff < 1; // 1 PKR threshold

        summaries.push({
            date: dateId,
            orderCount: stats.count,
            rawRevenue: Math.round(stats.revenue),
            vaultRevenue: Math.round(vaultRevenue),
            isSynced,
            canPurge: isSynced
        });
    }

    return summaries.sort((a, b) => b.date.localeCompare(a.date));
};

/**
 * Purges orders for a specific date in batches.
 */
export const purgeOrdersForDate = async (dateId: string, progressCallback?: (deleted: number) => void) => {
    const startOfDay = new Date(dateId);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(dateId);
    endOfDay.setHours(23, 59, 59, 999);

    const q = query(
        collection(db, 'orders'),
        where('createdAt', '>=', Timestamp.fromDate(startOfDay)),
        where('createdAt', '<=', Timestamp.fromDate(endOfDay))
    );

    const snapshot = await getDocs(q);
    const docs = snapshot.docs;
    let deletedCount = 0;

    // Firebase batch limit is 500
    for (let i = 0; i < docs.length; i += 500) {
        const batch = writeBatch(db);
        const chunk = docs.slice(i, i + 500);

        chunk.forEach(d => batch.delete(d.ref));
        await batch.commit();

        deletedCount += chunk.length;
        if (progressCallback) progressCallback(deletedCount);
    }

    // Mark vault as verified after successful purge
    try {
        const vaultRef = doc(db, 'analytics_vault', dateId);
        await updateDoc(vaultRef, {
            'metadata.isVerified': true,
            'metadata.purgedAt': Timestamp.now()
        });
    } catch (err: any) {
        useNotificationStore.getState().addNotification({
            title: 'Maintenance Error',
            message: `Failed to mark vault as verified for ${dateId}: ${err.message}`,
            type: 'error',
            persistent: true
        });
    }

    return deletedCount;
};
