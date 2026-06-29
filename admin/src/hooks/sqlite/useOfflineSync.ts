import { useState, useEffect, useCallback } from 'react';
import { Network, type ConnectionStatus } from '@capacitor/network';
import type { PluginListenerHandle } from '@capacitor/core';
import { db } from '../../firebase';
import { collection, getDocs, doc, setDoc } from 'firebase/firestore';
import sqliteService from '../../services/sqliteService';
import { useLocalServerStore } from '../../store/useLocalServerStore';

export const useOfflineSync = () => {
    const [isOnline, setIsOnline] = useState(true);
    const [syncing, setSyncing] = useState(false);
    const [pendingCount, setPendingCount] = useState(0);
    const isSqliteCloudSyncEnabled = useLocalServerStore(state => state.isSqliteCloudSyncEnabled);

    // Track online/offline status
    useEffect(() => {
        const handler = Network.addListener('networkStatusChange', (status: ConnectionStatus) => {
            setIsOnline(status.connected);
        });
        
        Network.getStatus().then((status: ConnectionStatus) => {
            setIsOnline(status.connected);
        });

        return () => {
            handler.then((h: PluginListenerHandle) => h.remove());
        };
    }, []);

    // Calculate pending sync entries count across all transactional tables
    const updatePendingCount = useCallback(async () => {
        const transactionalTables = [
            'orders',
            'ledgersettlements',
            'suppliertransactions',
            'inventoryhistories',
            'inventories',
            'expenses',
            'financeaccounts',
            'financetransactions',
            'staffattendances',
            'customers',
            'tables',
            'products',
            'categories',
            'companies',
            'deals',
            'coupons',
            'suppliers',
            'admins',
            'cashsettlements',
            'walletlogs',
            'shifts'
        ];

        let total = 0;
        try {
            for (const table of transactionalTables) {
                const rows = await sqliteService.query(`SELECT COUNT(*) as count FROM ${table} WHERE syncStatus = 'pending'`);
                total += rows[0]?.count || 0;
            }
            setPendingCount(total);
        } catch (error) {
            console.error('Failed to calculate pending sync counts:', error);
        }
    }, []);


    // Pull catalog from Firebase and save to SQLite
    const pullCatalog = useCallback(async () => {
        if (!isOnline || !isSqliteCloudSyncEnabled) return;
        
        const catalogMappings = [
            { col: 'products', table: 'products' },
            { col: 'categories', table: 'categories' },
            { col: 'companies', table: 'companies' },
            { col: 'deals', table: 'deals' },
            { col: 'users', table: 'customers' },
            { col: 'suppliers', table: 'suppliers' },
            { col: 'inventory', table: 'inventories' },
            { col: 'admins', table: 'admins' },
            { col: 'finance_accounts', table: 'financeaccounts' },
            { col: 'clientConfigs', table: 'clientconfigs' },
            { col: 'restaurantSettings', table: 'restaurantsettings' },
            { col: 'receiptSettings', table: 'receiptsettings' },
            { col: 'securityConfigs', table: 'securityconfigs' },
            { col: 'branches', table: 'branches' },
            { col: 'branch_counters', table: 'counters' },
            { col: 'kitchensections', table: 'kitchensections' },
            { col: 'tables', table: 'tables' },
            { col: 'coupons', table: 'coupons' },
            { col: 'shifts', table: 'shifts' }
        ];

        for (const map of catalogMappings) {
            try {
                const snap = await getDocs(collection(db, map.col));
                const now = new Date().toISOString();
                
                await sqliteService.transaction(async (dbInstance) => {
                    for (const docSnap of snap.docs) {
                        const id = docSnap.id;
                        const data = { id, ...docSnap.data() };
                        const dataStr = JSON.stringify(data);
                        
                        await dbInstance.run(
                            `INSERT INTO ${map.table} (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus`,
                            [id, dataStr, now, 'synced']
                        );
                    }
                });
                console.log(`Successfully pulled catalog collection: ${map.col}`);
            } catch (error) {
                console.error(`Failed to pull catalog for ${map.col}:`, error);
            }
        }
    }, [isOnline, isSqliteCloudSyncEnabled]);

    // Push local pending transactions to Firebase
    const pushTransactions = useCallback(async () => {
        if (!isOnline || !isSqliteCloudSyncEnabled) return;

        const transactionalMappings = [
            { table: 'orders', col: 'orders' },
            { table: 'ledgersettlements', col: 'ledger_settlements' },
            { table: 'suppliertransactions', col: 'supplier_transactions' },
            { table: 'inventoryhistories', col: 'inventory_history' },
            { table: 'inventories', col: 'inventory' },
            { table: 'expenses', col: 'expenses' },
            { table: 'financeaccounts', col: 'finance_accounts' },
            { table: 'financetransactions', col: 'finance_transactions' },
            { table: 'staffattendances', col: 'staff_attendance' },
            { table: 'customers', col: 'users' },
            { table: 'tables', col: 'tables' },
            { table: 'products', col: 'products' },
            { table: 'categories', col: 'categories' },
            { table: 'companies', col: 'companies' },
            { table: 'deals', col: 'deals' },
            { table: 'coupons', col: 'coupons' },
            { table: 'suppliers', col: 'suppliers' },
            { table: 'admins', col: 'admins' },
            { table: 'cashsettlements', col: 'cash_settlements' },
            { table: 'walletlogs', col: 'wallet_logs' },
            { table: 'shifts', col: 'shifts' }
        ];

        for (const map of transactionalMappings) {
            try {
                const pendingRows = await sqliteService.query(`SELECT id, data FROM ${map.table} WHERE syncStatus = 'pending'`);
                
                for (const row of pendingRows) {
                    const id = row.id;
                    const docData = JSON.parse(row.data);
                    
                    // Upload transaction to Firestore
                    await setDoc(doc(db, map.col, id), docData, { merge: true });
                    
                    // Update local sync status to synced
                    await sqliteService.run(
                        `UPDATE ${map.table} SET syncStatus = 'synced' WHERE id = ?`,
                        [id]
                    );
                }
                if (pendingRows.length > 0) {
                    console.log(`Successfully pushed ${pendingRows.length} items from ${map.table} to cloud.`);
                }
            } catch (error) {
                console.error(`Failed to push transactions for ${map.table}:`, error);
            }
        }
        await updatePendingCount();
    }, [isOnline, isSqliteCloudSyncEnabled, updatePendingCount]);

    // Synchronize all data
    const syncAll = useCallback(async () => {
        if (!isOnline || syncing || !isSqliteCloudSyncEnabled) return;
        setSyncing(true);
        try {
            console.log('Starting SQLite synchronization...');
            await pushTransactions();
            await pullCatalog();
            console.log('SQLite synchronization complete.');
        } catch (error) {
            console.error('Synchronization failed:', error);
        } finally {
            setSyncing(false);
        }
    }, [isOnline, syncing, isSqliteCloudSyncEnabled, pullCatalog, pushTransactions]);

    // Automatically sync when back online
    useEffect(() => {
        if (isOnline && isSqliteCloudSyncEnabled) {
            syncAll();
        }
    }, [isOnline, isSqliteCloudSyncEnabled]);

    // Background interval to check and push pending changes automatically
    useEffect(() => {
        updatePendingCount();
        const interval = setInterval(async () => {
            await updatePendingCount();
            if (isOnline && isSqliteCloudSyncEnabled && !syncing) {
                try {
                    await pushTransactions();
                } catch (err) {
                    console.error('Background auto-push failed:', err);
                }
            }
        }, 15000);
        return () => clearInterval(interval);
    }, [updatePendingCount, isOnline, isSqliteCloudSyncEnabled, syncing, pushTransactions]);

    return {
        isOnline,
        syncing,
        pendingCount,
        syncAll,
        pullCatalog,
        pushTransactions
    };
};

export default useOfflineSync;
