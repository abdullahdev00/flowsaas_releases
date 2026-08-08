import { useState, useCallback } from 'react';
import sqliteService from '../../services/sqliteService';

export const useOfflineConfig = () => {
    const [loading, setLoading] = useState(false);

    const getClientConfigs = useCallback(async () => {
        setLoading(true);
        try {
            const rows = await sqliteService.query('SELECT data FROM clientconfigs');
            return rows.map(r => JSON.parse(r.data));
        } catch (error) {
            console.error('Failed to retrieve client configs offline:', error);
            return [];
        } finally {
            setLoading(false);
        }
    }, []);

    const getRestaurantSettings = useCallback(async () => {
        setLoading(true);
        try {
            const rows = await sqliteService.query('SELECT data FROM restaurantsettings');
            return rows.map(r => JSON.parse(r.data));
        } catch (error) {
            console.error('Failed to retrieve restaurant settings offline:', error);
            return [];
        } finally {
            setLoading(false);
        }
    }, []);

    const getReceiptSettings = useCallback(async () => {
        setLoading(true);
        try {
            const rows = await sqliteService.query('SELECT data FROM receiptsettings');
            return rows.map(r => JSON.parse(r.data));
        } catch (error) {
            console.error('Failed to retrieve receipt settings offline:', error);
            return [];
        } finally {
            setLoading(false);
        }
    }, []);

    const getSecurityConfigs = useCallback(async () => {
        setLoading(true);
        try {
            const rows = await sqliteService.query('SELECT data FROM securityconfigs');
            return rows.map(r => JSON.parse(r.data));
        } catch (error) {
            console.error('Failed to retrieve security configs offline:', error);
            return [];
        } finally {
            setLoading(false);
        }
    }, []);

    const upsertClientConfig = useCallback(async (id: string, configData: any) => {
        try {
            const dataStr = JSON.stringify(configData);
            const now = new Date().toISOString();
            await sqliteService.run(
                'INSERT INTO clientconfigs (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                [id, dataStr, now, 'synced']
            );
        } catch (error) {
            console.error('Failed to upsert client config locally:', error);
            throw error;
        }
    }, []);

    const upsertRestaurantSetting = useCallback(async (id: string, settingsData: any) => {
        try {
            const dataStr = JSON.stringify(settingsData);
            const now = new Date().toISOString();
            await sqliteService.run(
                'INSERT INTO restaurantsettings (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                [id, dataStr, now, 'synced']
            );
        } catch (error) {
            console.error('Failed to upsert restaurant settings locally:', error);
            throw error;
        }
    }, []);

    const upsertReceiptSetting = useCallback(async (id: string, receiptData: any) => {
        try {
            const dataStr = JSON.stringify(receiptData);
            const now = new Date().toISOString();
            await sqliteService.run(
                'INSERT INTO receiptsettings (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                [id, dataStr, now, 'synced']
            );
        } catch (error) {
            console.error('Failed to upsert receipt settings locally:', error);
            throw error;
        }
    }, []);

    const upsertSecurityConfig = useCallback(async (id: string, securityData: any) => {
        try {
            const dataStr = JSON.stringify(securityData);
            const now = new Date().toISOString();
            await sqliteService.run(
                'INSERT INTO securityconfigs (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                [id, dataStr, now, 'synced']
            );
        } catch (error) {
            console.error('Failed to upsert security config locally:', error);
            throw error;
        }
    }, []);

    return {
        loading,
        getClientConfigs,
        getRestaurantSettings,
        getReceiptSettings,
        getSecurityConfigs,
        upsertClientConfig,
        upsertRestaurantSetting,
        upsertReceiptSetting,
        upsertSecurityConfig
    };
};

export default useOfflineConfig;
