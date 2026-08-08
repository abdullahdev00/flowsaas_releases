import { useState, useCallback } from 'react';
import sqliteService from '../../services/sqliteService';

export const useOfflineProducts = () => {
    const [loading, setLoading] = useState(false);

    const getProducts = useCallback(async () => {
        setLoading(true);
        try {
            const rows = await sqliteService.query('SELECT data FROM products');
            return rows.map(r => JSON.parse(r.data));
        } catch (error) {
            console.error('Failed to retrieve products offline:', error);
            return [];
        } finally {
            setLoading(false);
        }
    }, []);

    const getCategories = useCallback(async () => {
        setLoading(true);
        try {
            const rows = await sqliteService.query('SELECT data FROM categories');
            return rows.map(r => JSON.parse(r.data));
        } catch (error) {
            console.error('Failed to retrieve categories offline:', error);
            return [];
        } finally {
            setLoading(false);
        }
    }, []);

    const getDeals = useCallback(async () => {
        setLoading(true);
        try {
            const rows = await sqliteService.query('SELECT data FROM deals');
            return rows.map(r => JSON.parse(r.data));
        } catch (error) {
            console.error('Failed to retrieve deals offline:', error);
            return [];
        } finally {
            setLoading(false);
        }
    }, []);

    const upsertProduct = useCallback(async (id: string, productData: any) => {
        try {
            const dataStr = JSON.stringify(productData);
            const now = new Date().toISOString();
            await sqliteService.run(
                'INSERT INTO products (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                [id, dataStr, now, 'synced']
            );
        } catch (error) {
            console.error('Failed to upsert product locally:', error);
            throw error;
        }
    }, []);

    const upsertCategory = useCallback(async (id: string, categoryData: any) => {
        try {
            const dataStr = JSON.stringify(categoryData);
            const now = new Date().toISOString();
            await sqliteService.run(
                'INSERT INTO categories (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                [id, dataStr, now, 'synced']
            );
        } catch (error) {
            console.error('Failed to upsert category locally:', error);
            throw error;
        }
    }, []);

    const upsertDeal = useCallback(async (id: string, dealData: any) => {
        try {
            const dataStr = JSON.stringify(dealData);
            const now = new Date().toISOString();
            await sqliteService.run(
                'INSERT INTO deals (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                [id, dataStr, now, 'synced']
            );
        } catch (error) {
            console.error('Failed to upsert deal locally:', error);
            throw error;
        }
    }, []);

    return {
        loading,
        getProducts,
        getCategories,
        getDeals,
        upsertProduct,
        upsertCategory,
        upsertDeal
    };
};

export default useOfflineProducts;
