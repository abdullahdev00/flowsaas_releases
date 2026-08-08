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
                // Initialize SQLite Connection and create schemas
                await sqliteService.initialize();
                
                setIsDbReady(true);
                console.log('SQLite initialized successfully (schemas loaded).');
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
