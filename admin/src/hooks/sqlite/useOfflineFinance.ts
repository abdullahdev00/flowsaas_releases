import { useState, useCallback } from 'react';
import sqliteService from '../../services/sqliteService';

export const useOfflineFinance = () => {
    const [loading, setLoading] = useState(false);

    const getExpenses = useCallback(async () => {
        setLoading(true);
        try {
            const rows = await sqliteService.query('SELECT data FROM expenses');
            return rows.map(r => JSON.parse(r.data));
        } catch (error) {
            console.error('Failed to retrieve expenses offline:', error);
            return [];
        } finally {
            setLoading(false);
        }
    }, []);

    const getFinanceTransactions = useCallback(async () => {
        setLoading(true);
        try {
            const rows = await sqliteService.query('SELECT data FROM financetransactions');
            return rows.map(r => JSON.parse(r.data));
        } catch (error) {
            console.error('Failed to retrieve finance transactions offline:', error);
            return [];
        } finally {
            setLoading(false);
        }
    }, []);

    const upsertExpense = useCallback(async (id: string, expenseData: any, syncStatus: 'synced' | 'pending' = 'synced') => {
        try {
            const dataStr = JSON.stringify(expenseData);
            const now = new Date().toISOString();
            await sqliteService.run(
                'INSERT INTO expenses (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                [id, dataStr, now, syncStatus]
            );
        } catch (error) {
            console.error('Failed to upsert expense record locally:', error);
            throw error;
        }
    }, []);

    const upsertFinanceTransaction = useCallback(async (id: string, transactionData: any, syncStatus: 'synced' | 'pending' = 'synced') => {
        try {
            const dataStr = JSON.stringify(transactionData);
            const now = new Date().toISOString();
            await sqliteService.run(
                'INSERT INTO financetransactions (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                [id, dataStr, now, syncStatus]
            );
        } catch (error) {
            console.error('Failed to upsert finance transaction record locally:', error);
            throw error;
        }
    }, []);

    return {
        loading,
        getExpenses,
        getFinanceTransactions,
        upsertExpense,
        upsertFinanceTransaction
    };
};

export default useOfflineFinance;
