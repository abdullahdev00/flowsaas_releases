import { useState, useEffect } from 'react';
import sqliteService from '../../services/sqliteService';
import { useLocalServerStore } from '../../store/useLocalServerStore';

export const useSqliteInit = () => {
    const [isDbReady, setIsDbReady] = useState(false);
    const [dbError, setDbError] = useState<Error | null>(null);
    const isSqliteLocalEnabled = useLocalServerStore(state => state.isSqliteLocalEnabled);

    useEffect(() => {
        if (!isSqliteLocalEnabled) {
            setIsDbReady(false);
            return;
        }

        const initializeDatabase = async () => {

            try {
                // 1. Initialize SQLite Connection
                await sqliteService.initialize();

                // 2. Define Table Schemas for all 24 collections
                const tables = [
                    'admins',
                    'analyticsvaults',
                    'branches',
                    'categories',
                    'clientconfigs',
                    'counters',
                    'coupons',
                    'customers',
                    'deals',
                    'expenses',
                    'financeaccounts',
                    'financetransactions',
                    'inventories',
                    'inventoryhistories',
                    'kitchensections',
                    'ledgersettlements',
                    'orders',
                    'products',
                    'receiptsettings',
                    'restaurantsettings',
                    'securityconfigs',
                    'staffattendances',
                    'suppliers',
                    'suppliertransactions',
                    'tables'
                ];

                // Construct a batch execution string
                let statements = '';
                for (const table of tables) {
                    statements += `
                        CREATE TABLE IF NOT EXISTS ${table} (
                            id TEXT PRIMARY KEY,
                            data TEXT NOT NULL,
                            updatedAt TEXT NOT NULL,
                            syncStatus TEXT NOT NULL DEFAULT 'synced'
                        );
                        CREATE INDEX IF NOT EXISTS idx_${table}_syncStatus ON ${table}(syncStatus);
                    `;
                }

                // 3. Execute Schema Creation
                await sqliteService.execute(statements);
                
                setIsDbReady(true);
                console.log('SQLite schemas and indexes created successfully.');
            } catch (error: any) {
                console.error('SQLite initialization failed:', error);
                setDbError(error instanceof Error ? error : new Error(String(error)));
            }
        };

        initializeDatabase();
    }, [isSqliteLocalEnabled]);

    return { isDbReady, dbError };
};

export default useSqliteInit;
