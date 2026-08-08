import { useState, useCallback } from 'react';
import sqliteService from '../../services/sqliteService';

export const useOfflineInfrastructure = () => {
    const [loading, setLoading] = useState(false);

    const getBranches = useCallback(async () => {
        setLoading(true);
        try {
            const rows = await sqliteService.query('SELECT id, data FROM branches');
            return rows.map(r => ({ id: r.id, ...JSON.parse(r.data) }));
        } catch (error) {
            console.error('Failed to retrieve branches offline:', error);
            return [];
        } finally {
            setLoading(false);
        }
    }, []);

    const getCounters = useCallback(async () => {
        setLoading(true);
        try {
            const rows = await sqliteService.query('SELECT data FROM counters');
            return rows.map(r => JSON.parse(r.data));
        } catch (error) {
            console.error('Failed to retrieve counters offline:', error);
            return [];
        } finally {
            setLoading(false);
        }
    }, []);

    const getKitchenSections = useCallback(async () => {
        setLoading(true);
        try {
            const rows = await sqliteService.query('SELECT data FROM kitchensections');
            return rows.map(r => JSON.parse(r.data));
        } catch (error) {
            console.error('Failed to retrieve kitchen sections offline:', error);
            return [];
        } finally {
            setLoading(false);
        }
    }, []);

    const getTables = useCallback(async () => {
        setLoading(true);
        try {
            const rows = await sqliteService.query('SELECT data FROM tables');
            return rows.map(r => JSON.parse(r.data));
        } catch (error) {
            console.error('Failed to retrieve dining tables offline:', error);
            return [];
        } finally {
            setLoading(false);
        }
    }, []);

    const upsertBranch = useCallback(async (id: string, branchData: any) => {
        try {
            const dataStr = JSON.stringify(branchData);
            const now = new Date().toISOString();
            await sqliteService.run(
                'INSERT INTO branches (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                [id, dataStr, now, 'synced']
            );
        } catch (error) {
            console.error('Failed to upsert branch locally:', error);
            throw error;
        }
    }, []);

    const upsertCounter = useCallback(async (id: string, counterData: any) => {
        try {
            const dataStr = JSON.stringify(counterData);
            const now = new Date().toISOString();
            await sqliteService.run(
                'INSERT INTO counters (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                [id, dataStr, now, 'synced']
            );
        } catch (error) {
            console.error('Failed to upsert counter locally:', error);
            throw error;
        }
    }, []);

    const upsertKitchenSection = useCallback(async (id: string, sectionData: any) => {
        try {
            const dataStr = JSON.stringify(sectionData);
            const now = new Date().toISOString();
            await sqliteService.run(
                'INSERT INTO kitchensections (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                [id, dataStr, now, 'synced']
            );
        } catch (error) {
            console.error('Failed to upsert kitchen section locally:', error);
            throw error;
        }
    }, []);

    const upsertTable = useCallback(async (id: string, tableData: any) => {
        try {
            const dataStr = JSON.stringify(tableData);
            const now = new Date().toISOString();
            await sqliteService.run(
                'INSERT INTO tables (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                [id, dataStr, now, 'synced']
            );
        } catch (error) {
            console.error('Failed to upsert dining table locally:', error);
            throw error;
        }
    }, []);

    return {
        loading,
        getBranches,
        getCounters,
        getKitchenSections,
        getTables,
        upsertBranch,
        upsertCounter,
        upsertKitchenSection,
        upsertTable
    };
};

export default useOfflineInfrastructure;
