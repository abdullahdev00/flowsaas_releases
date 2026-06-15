import { SQLiteConnection, SQLiteDBConnection, CapacitorSQLite } from '@capacitor-community/sqlite';
import { Capacitor } from '@capacitor/core';

class SqliteService {
    private sqliteConnection: SQLiteConnection | null = null;
    private dbInstance: SQLiteDBConnection | null = null;
    private isInitialized = false;
    private initPromise: Promise<void> | null = null;

    async initialize(): Promise<void> {
        if (this.isInitialized) return;
        if (this.initPromise) return this.initPromise;

        this.initPromise = (async () => {
            try {
                const platform = Capacitor.getPlatform();
                this.sqliteConnection = new SQLiteConnection(CapacitorSQLite);

                if (platform === 'web') {
                    // Web/PWA environment setup using jeep-sqlite
                    const { defineCustomElements } = await import('jeep-sqlite/loader');
                    defineCustomElements(window);

                    const jeepSqliteEl = document.createElement('jeep-sqlite');
                    document.body.appendChild(jeepSqliteEl);
                    
                    // Wait for custom elements to load
                    await customElements.whenDefined('jeep-sqlite');
                    await this.sqliteConnection.initWebStore();
                }

                const dbName = 'hafizsons_pos_db';
                const encrypted = false;
                const mode = 'no-encryption';
                const version = 1;
                const readOnly = false;

                const isConn = await this.sqliteConnection.isConnection(dbName, readOnly);
                if (isConn.result) {
                    this.dbInstance = await this.sqliteConnection.retrieveConnection(dbName, readOnly);
                } else {
                    this.dbInstance = await this.sqliteConnection.createConnection(
                        dbName,
                        encrypted,
                        mode,
                        version,
                        readOnly
                    );
                }

                await this.dbInstance.open();
                this.isInitialized = true;
                console.log(`SQLite initialized successfully on platform: ${platform}`);
            } catch (error) {
                this.initPromise = null;
                console.error('Failed to initialize SQLite connection:', error);
                throw error;
            }
        })();

        return this.initPromise;
    }

    getDb(): SQLiteDBConnection {
        if (!this.dbInstance) {
            throw new Error('Database not initialized. Ensure sqliteService.initialize() has completed.');
        }
        return this.dbInstance;
    }

    async query<T = any>(statement: string, values: any[] = []): Promise<T[]> {
        const db = this.getDb();
        try {
            const res = await db.query(statement, values);
            return (res.values || []) as T[];
        } catch (error) {
            console.error(`Query Execution Error: ${statement} with values ${JSON.stringify(values)}`, error);
            throw error;
        }
    }

    async saveToStore(): Promise<void> {
        if (Capacitor.getPlatform() === 'web' && this.sqliteConnection) {
            try {
                await this.sqliteConnection.saveToStore('hafizsons_pos_db');
                console.log('SQLite database saved to Web Store (IndexedDB) successfully.');
            } catch (error) {
                console.error('Failed to save SQLite database to Web Store:', error);
            }
        }
    }

    async execute(statements: string): Promise<void> {
        const db = this.getDb();
        try {
            await db.execute(statements);
            await this.saveToStore();
        } catch (error) {
            console.error(`Execute Batch Error: ${statements}`, error);
            throw error;
        }
    }

    async run(statement: string, values: any[] = []): Promise<any> {
        const db = this.getDb();
        try {
            const res = await db.run(statement, values);
            await this.saveToStore();
            return res;
        } catch (error) {
            console.error(`Run Statement Error: ${statement} with values ${JSON.stringify(values)}`, error);
            throw error;
        }
    }

    async transaction(actions: (db: SQLiteDBConnection) => Promise<void>): Promise<void> {
        const db = this.getDb();
        try {
            await actions(db);
            await this.saveToStore();
        } catch (error) {
            console.error('Transaction Failed:', error);
            throw error;
        }
    }
}

export const sqliteService = new SqliteService();

// Register global helper for easy Chrome DevTools console testing
if (typeof window !== 'undefined') {
    (window as any).debugSqlite = async (query: string, params: any[] = []) => {
        try {
            const res = await sqliteService.query(query, params);
            console.table(res.map(row => {
                try {
                    return { 
                        id: row.id, 
                        syncStatus: row.syncStatus, 
                        updatedAt: row.updatedAt, 
                        ...JSON.parse(row.data) 
                    };
                } catch {
                    return row;
                }
            }));
            return res;
        } catch (err) {
            console.error('debugSqlite error:', err);
        }
    };
}

export default sqliteService;
