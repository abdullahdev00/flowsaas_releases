import { useState, useEffect, useCallback } from 'react';
import { Network } from '@capacitor/network';
import { db } from '../../firebase';
import { collection, getDocs, doc, setDoc } from 'firebase/firestore';
import sqliteService from '../../services/sqliteService';

export const useOfflineSync = () => {
    const [isOnline, setIsOnline] = useState(true);
    const [syncing, setSyncing] = useState(false);
    const [pendingCount, setPendingCount] = useState(0);

    // Track online/offline status
    useEffect(() => {
        const handler = Network.addListener('networkStatusChange', status => {
            setIsOnline(status.connected);
        });
        
        Network.getStatus().then(status => {
            setIsOnline(status.connected);
        });

        return () => {
            handler.then(h => h.remove());
        };
    }, []);

    // Calculate pending sync entries count across all transactional tables
    const updatePendingCount = useCallback(async () => {
        const transactionalTables = [
            'orders',
            'ledgersettlements',
            'suppliertransactions',
            'inventoryhistories',
            'expenses',
            'financetransactions',
            'staffattendances',
            'customers'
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

    useEffect(() => {
        updatePendingCount();
        const interval = setInterval(updatePendingCount, 15000);
        return () => clearInterval(interval);
    }, [updatePendingCount]);

    // Pull catalog from Firebase and save to SQLite
    const pullCatalog = useCallback(async () => {
        if (!isOnline) return;
        
        const catalogMappings = [
            { col: 'products', table: 'products' },
            { col: 'categories', table: 'categories' },
            { col: 'deals', table: 'deals' },
            { col: 'users', table: 'customers' },
            { col: 'suppliers', table: 'suppliers' },
            { col: 'inventories', table: 'inventories' },
            { col: 'admins', table: 'admins' },
            { col: 'clientConfigs', table: 'clientconfigs' },
            { col: 'restaurantSettings', table: 'restaurantsettings' },
            { col: 'receiptSettings', table: 'receiptsettings' },
            { col: 'securityConfigs', table: 'securityconfigs' },
            { col: 'branches', table: 'branches' },
            { col: 'branch_counters', table: 'counters' },
            { col: 'kitchensections', table: 'kitchensections' },
            { col: 'tables', table: 'tables' },
            { col: 'coupons', table: 'coupons' }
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
    }, [isOnline]);

    // Push local pending transactions to Firebase
    const pushTransactions = useCallback(async () => {
        if (!isOnline) return;

        const transactionalMappings = [
            { table: 'orders', col: 'orders' },
            { table: 'ledgersettlements', col: 'ledgersettlements' },
            { table: 'suppliertransactions', col: 'suppliertransactions' },
            { table: 'inventoryhistories', col: 'inventoryhistories' },
            { table: 'expenses', col: 'expenses' },
            { table: 'financetransactions', col: 'financetransactions' },
            { table: 'staffattendances', col: 'staffattendances' },
            { table: 'customers', col: 'users' }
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
    }, [isOnline, updatePendingCount]);

    // Synchronize all data
    const syncAll = useCallback(async () => {
        if (!isOnline || syncing) return;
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
    }, [isOnline, syncing, pullCatalog, pushTransactions]);

    // Automatically sync when back online
    useEffect(() => {
        if (isOnline) {
            syncAll();
        }
    }, [isOnline]);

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
