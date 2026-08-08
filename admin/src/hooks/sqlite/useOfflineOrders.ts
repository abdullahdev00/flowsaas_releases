import { useState, useCallback } from 'react';
import sqliteService from '../../services/sqliteService';

export const useOfflineOrders = () => {
    const [loading, setLoading] = useState(false);

    const getOrders = useCallback(async () => {
        setLoading(true);
        try {
            const rows = await sqliteService.query('SELECT data FROM orders');
            return rows.map(r => JSON.parse(r.data));
        } catch (error) {
            console.error('Failed to retrieve orders offline:', error);
            return [];
        } finally {
            setLoading(false);
        }
    }, []);

    const getAnalyticsVaults = useCallback(async () => {
        setLoading(true);
        try {
            const rows = await sqliteService.query('SELECT data FROM analyticsvaults');
            return rows.map(r => JSON.parse(r.data));
        } catch (error) {
            console.error('Failed to retrieve analytics vault data offline:', error);
            return [];
        } finally {
            setLoading(false);
        }
    }, []);

    const upsertOrder = useCallback(async (id: string, orderData: any, syncStatus: 'synced' | 'pending' = 'synced') => {
        try {
            const dataStr = JSON.stringify(orderData);
            const now = new Date().toISOString();
            await sqliteService.run(
                'INSERT INTO orders (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                [id, dataStr, now, syncStatus]
            );
        } catch (error) {
            console.error('Failed to upsert order locally:', error);
            throw error;
        }
    }, []);

    const upsertAnalyticsVault = useCallback(async (id: string, vaultData: any, syncStatus: 'synced' | 'pending' = 'synced') => {
        try {
            const dataStr = JSON.stringify(vaultData);
            const now = new Date().toISOString();
            await sqliteService.run(
                'INSERT INTO analyticsvaults (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                [id, dataStr, now, syncStatus]
            );
        } catch (error) {
            console.error('Failed to upsert analytics vault record locally:', error);
            throw error;
        }
    }, []);

    return {
        loading,
        getOrders,
        getAnalyticsVaults,
        upsertOrder,
        upsertAnalyticsVault
    };
};

export default useOfflineOrders;
