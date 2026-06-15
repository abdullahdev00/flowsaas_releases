import { useState, useCallback } from 'react';
import sqliteService from '../../services/sqliteService';

export const useOfflineSuppliers = () => {
    const [loading, setLoading] = useState(false);

    const getSuppliers = useCallback(async () => {
        setLoading(true);
        try {
            const rows = await sqliteService.query('SELECT data FROM suppliers');
            return rows.map(r => JSON.parse(r.data));
        } catch (error) {
            console.error('Failed to retrieve suppliers offline:', error);
            return [];
        } finally {
            setLoading(false);
        }
    }, []);

    const getSupplierTransactions = useCallback(async () => {
        setLoading(true);
        try {
            const rows = await sqliteService.query('SELECT data FROM suppliertransactions');
            return rows.map(r => JSON.parse(r.data));
        } catch (error) {
            console.error('Failed to retrieve supplier transactions offline:', error);
            return [];
        } finally {
            setLoading(false);
        }
    }, []);

    const upsertSupplier = useCallback(async (id: string, supplierData: any, syncStatus: 'synced' | 'pending' = 'synced') => {
        try {
            const dataStr = JSON.stringify(supplierData);
            const now = new Date().toISOString();
            await sqliteService.run(
                'INSERT INTO suppliers (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                [id, dataStr, now, syncStatus]
            );
        } catch (error) {
            console.error('Failed to upsert supplier locally:', error);
            throw error;
        }
    }, []);

    const upsertSupplierTransaction = useCallback(async (id: string, transactionData: any, syncStatus: 'synced' | 'pending' = 'synced') => {
        try {
            const dataStr = JSON.stringify(transactionData);
            const now = new Date().toISOString();
            await sqliteService.run(
                'INSERT INTO suppliertransactions (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                [id, dataStr, now, syncStatus]
            );
        } catch (error) {
            console.error('Failed to upsert supplier transaction locally:', error);
            throw error;
        }
    }, []);

    return {
        loading,
        getSuppliers,
        getSupplierTransactions,
        upsertSupplier,
        upsertSupplierTransaction
    };
};

export default useOfflineSuppliers;
