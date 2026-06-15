import { useState, useCallback } from 'react';
import sqliteService from '../../services/sqliteService';

export const useOfflineCoupons = () => {
    const [loading, setLoading] = useState(false);

    const getCoupons = useCallback(async () => {
        setLoading(true);
        try {
            const rows = await sqliteService.query('SELECT data FROM coupons');
            return rows.map(r => JSON.parse(r.data));
        } catch (error) {
            console.error('Failed to retrieve coupons offline:', error);
            return [];
        } finally {
            setLoading(false);
        }
    }, []);

    const upsertCoupon = useCallback(async (id: string, couponData: any) => {
        try {
            const dataStr = JSON.stringify(couponData);
            const now = new Date().toISOString();
            await sqliteService.run(
                'INSERT INTO coupons (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                [id, dataStr, now, 'synced']
            );
        } catch (error) {
            console.error('Failed to upsert coupon locally:', error);
            throw error;
        }
    }, []);

    return {
        loading,
        getCoupons,
        upsertCoupon
    };
};

export default useOfflineCoupons;
