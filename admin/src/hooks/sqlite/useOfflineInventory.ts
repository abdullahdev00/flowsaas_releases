import { useState, useCallback } from 'react';
import sqliteService from '../../services/sqliteService';

export const useOfflineInventory = () => {
    const [loading, setLoading] = useState(false);

    const getInventories = useCallback(async () => {
        setLoading(true);
        try {
            const rows = await sqliteService.query('SELECT data FROM inventories');
            return rows.map(r => JSON.parse(r.data));
        } catch (error) {
            console.error('Failed to retrieve inventories offline:', error);
            return [];
        } finally {
            setLoading(false);
        }
    }, []);

    const getInventoryHistories = useCallback(async () => {
        setLoading(true);
        try {
            const rows = await sqliteService.query('SELECT data FROM inventoryhistories');
            return rows.map(r => JSON.parse(r.data));
        } catch (error) {
            console.error('Failed to retrieve inventory history offline:', error);
            return [];
        } finally {
            setLoading(false);
        }
    }, []);

    const upsertInventory = useCallback(async (id: string, inventoryData: any, syncStatus: 'synced' | 'pending' = 'synced') => {
        try {
            const dataStr = JSON.stringify(inventoryData);
            const now = new Date().toISOString();
            await sqliteService.run(
                'INSERT INTO inventories (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                [id, dataStr, now, syncStatus]
            );
        } catch (error) {
            console.error('Failed to upsert inventory item locally:', error);
            throw error;
        }
    }, []);

    const upsertInventoryHistory = useCallback(async (id: string, historyData: any, syncStatus: 'synced' | 'pending' = 'synced') => {
        try {
            const dataStr = JSON.stringify(historyData);
            const now = new Date().toISOString();
            await sqliteService.run(
                'INSERT INTO inventoryhistories (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                [id, dataStr, now, syncStatus]
            );
        } catch (error) {
            console.error('Failed to upsert inventory history record locally:', error);
            throw error;
        }
    }, []);

    return {
        loading,
        getInventories,
        getInventoryHistories,
        upsertInventory,
        upsertInventoryHistory
    };
};

export default useOfflineInventory;
