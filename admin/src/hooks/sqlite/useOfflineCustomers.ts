import { useState, useCallback } from 'react';
import sqliteService from '../../services/sqliteService';

export const useOfflineCustomers = () => {
    const [loading, setLoading] = useState(false);

    const getCustomers = useCallback(async () => {
        setLoading(true);
        try {
            const rows = await sqliteService.query('SELECT data FROM customers');
            return rows.map(r => JSON.parse(r.data));
        } catch (error) {
            console.error('Failed to retrieve customers offline:', error);
            return [];
        } finally {
            setLoading(false);
        }
    }, []);

    const getLedgerSettlements = useCallback(async () => {
        setLoading(true);
        try {
            const rows = await sqliteService.query('SELECT data FROM ledgersettlements');
            return rows.map(r => JSON.parse(r.data));
        } catch (error) {
            console.error('Failed to retrieve ledger settlements offline:', error);
            return [];
        } finally {
            setLoading(false);
        }
    }, []);

    const upsertCustomer = useCallback(async (id: string, customerData: any, syncStatus: 'synced' | 'pending' = 'synced') => {
        try {
            const dataStr = JSON.stringify(customerData);
            const now = new Date().toISOString();
            await sqliteService.run(
                'INSERT INTO customers (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                [id, dataStr, now, syncStatus]
            );
        } catch (error) {
            console.error('Failed to upsert customer locally:', error);
            throw error;
        }
    }, []);

    const upsertLedgerSettlement = useCallback(async (id: string, settlementData: any, syncStatus: 'synced' | 'pending' = 'synced') => {
        try {
            const dataStr = JSON.stringify(settlementData);
            const now = new Date().toISOString();
            await sqliteService.run(
                'INSERT INTO ledgersettlements (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                [id, dataStr, now, syncStatus]
            );
        } catch (error) {
            console.error('Failed to upsert ledger settlement locally:', error);
            throw error;
        }
    }, []);

    return {
        loading,
        getCustomers,
        getLedgerSettlements,
        upsertCustomer,
        upsertLedgerSettlement
    };
};

export default useOfflineCustomers;
