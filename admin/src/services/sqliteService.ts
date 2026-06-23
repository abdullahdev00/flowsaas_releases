import { SQLiteConnection, SQLiteDBConnection, CapacitorSQLite } from '@capacitor-community/sqlite';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

class SqliteService {
    private sqliteConnection: SQLiteConnection | null = null;
    private dbInstance: SQLiteDBConnection | null = null;
    private isInitialized = false;
    private initPromise: Promise<void> | null = null;
    private opQueue: Promise<any> = Promise.resolve();

    private async enqueue<T>(op: () => Promise<T>): Promise<T> {
        const nextOp = this.opQueue.then(op);
        this.opQueue = nextOp.catch(() => {});
        return nextOp;
    }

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

                // Define Table Schemas for all 25 collections
                const tables = [
                    'admins',
                    'analyticsvaults',
                    'branches',
                    'categories',
                    'companies',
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

                // Execute Schema Creation directly on dbInstance (with transaction=false)
                for (const table of tables) {
                    await this.dbInstance.execute(`
                        CREATE TABLE IF NOT EXISTS ${table} (
                            id TEXT PRIMARY KEY,
                            data TEXT NOT NULL,
                            updatedAt TEXT NOT NULL,
                            syncStatus TEXT NOT NULL DEFAULT 'synced'
                        );
                    `, false);
                    await this.dbInstance.execute(`
                        CREATE INDEX IF NOT EXISTS idx_${table}_syncStatus ON ${table}(syncStatus);
                    `, false);
                }

                if (platform === 'web') {
                    await this.sqliteConnection.saveToStore('hafizsons_pos_db');
                }

                this.isInitialized = true;
                console.log(`SQLite initialized and schemas verified successfully on platform: ${platform}`);
            } catch (error) {
                this.initPromise = null;
                console.error('Failed to initialize SQLite connection and schemas:', error);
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
        return this.enqueue(async () => {
            const db = this.getDb();
            try {
                const res = await db.query(statement, values);
                return (res.values || []) as T[];
            } catch (error) {
                console.error(`Query Execution Error: ${statement} with values ${JSON.stringify(values)}`, error);
                throw error;
            }
        });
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
        return this.enqueue(async () => {
            const db = this.getDb();
            try {
                await db.execute(statements);
                await this.saveToStore();
            } catch (error) {
                console.error(`Execute Batch Error: ${statements}`, error);
                throw error;
            }
        });
    }

    async run(statement: string, values: any[] = []): Promise<any> {
        return this.enqueue(async () => {
            const db = this.getDb();
            try {
                const res = await db.run(statement, values);
                await this.saveToStore();
                return res;
            } catch (error) {
                console.error(`Run Statement Error: ${statement} with values ${JSON.stringify(values)}`, error);
                throw error;
            }
        });
    }

    async transaction(actions: (db: SQLiteDBConnection) => Promise<void>): Promise<void> {
        return this.enqueue(async () => {
            const db = this.getDb();
            try {
                await actions(db);
                await this.saveToStore();
            } catch (error) {
                console.error('Transaction Failed:', error);
                throw error;
            }
        });
    }

    async close(): Promise<void> {
        try {
            const dbName = 'hafizsons_pos_db';
            const readOnly = false;
            if (this.dbInstance) {
                try {
                    await this.dbInstance.close();
                } catch (e) {
                    console.warn("DB instance close warning:", e);
                }
            }
            if (this.sqliteConnection) {
                try {
                    const isConn = await this.sqliteConnection.isConnection(dbName, readOnly);
                    if (isConn.result) {
                        await this.sqliteConnection.closeConnection(dbName, readOnly);
                    }
                } catch (e) {
                    console.warn("SQLite connection close warning:", e);
                }
            }
            this.dbInstance = null;
            this.isInitialized = false;
            this.initPromise = null;
            console.log("SQLite connection closed successfully");
        } catch (error) {
            console.error("Failed to close SQLite connection:", error);
            throw error;
        }
    }

    async restoreDatabase(file: File): Promise<void> {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = async (e) => {
                try {
                    const arrayBuffer = e.target?.result as ArrayBuffer;
                    if (!arrayBuffer) {
                        throw new Error("Failed to read file buffer");
                    }

                    const platform = Capacitor.getPlatform();
                    if (platform !== 'web') {
                        // Native restore
                        
                        // 1. Close current connection
                        await this.close();

                        // 2. Convert ArrayBuffer to base64
                        const bytes = new Uint8Array(arrayBuffer);
                        let binary = '';
                        const len = bytes.byteLength;
                        for (let i = 0; i < len; i++) {
                            binary += String.fromCharCode(bytes[i]);
                        }
                        const base64Data = window.btoa(binary);

                        // 3. Write base64 to DB path
                        const dbPath = '/data/data/com.techdine.flowsaas/databases/hafizsons_pos_dbSQLite.db';
                        await Filesystem.writeFile({
                            path: dbPath,
                            data: base64Data
                        });

                        // 4. Re-open connection
                        await this.initialize();
                        console.log("Native database restored successfully!");
                        resolve();
                    } else {
                        // Web restore
                        const dbNames = ['sqlite_db', 'jeepSqliteStore'];
                        let currentIndex = 0;

                        const tryOpenAndWrite = () => {
                            if (currentIndex >= dbNames.length) {
                                reject(new Error("Could not find SQLite IndexedDB store."));
                                return;
                            }
                            const name = dbNames[currentIndex];
                            const request = indexedDB.open(name);

                            request.onerror = () => {
                                currentIndex++;
                                tryOpenAndWrite();
                            };

                            request.onsuccess = (ev: any) => {
                                const db = ev.target.result;
                                if (!db.objectStoreNames.contains('databases')) {
                                    db.close();
                                    currentIndex++;
                                    tryOpenAndWrite();
                                    return;
                                }

                                try {
                                    const tx = db.transaction(['databases'], 'readwrite');
                                    const store = tx.objectStore('databases');
                                    
                                    // Get keys to find correct key matching 'hafizsons_pos_db'
                                    const getKeysReq = store.getAllKeys();
                                    getKeysReq.onsuccess = (keyEv: any) => {
                                        const keys = keyEv.target.result || [];
                                        const matchingKey = keys.find((k: string) => k.includes('hafizsons_pos_db')) || 'hafizsons_pos_db';
                                        
                                        const uint8Array = new Uint8Array(arrayBuffer);
                                        const putReq = store.put(uint8Array, matchingKey);
                                        
                                        putReq.onsuccess = () => {
                                            db.close();
                                            console.log(`Web database restored successfully for key: ${matchingKey}`);
                                            resolve();
                                        };
                                        
                                        putReq.onerror = (putErr: any) => {
                                            db.close();
                                            reject(new Error("Failed to write database to IndexedDB: " + putErr));
                                        };
                                    };
                                    
                                    getKeysReq.onerror = () => {
                                        db.close();
                                        currentIndex++;
                                        tryOpenAndWrite();
                                    };
                                } catch (err) {
                                    db.close();
                                    currentIndex++;
                                    tryOpenAndWrite();
                                }
                            };
                        };

                        tryOpenAndWrite();
                    }
                } catch (err) {
                    reject(err);
                }
            };
            reader.onerror = () => {
                reject(new Error("File reading failed"));
            };
            reader.readAsArrayBuffer(file);
        });
    }
}

export const sqliteService = new SqliteService();

// Register global helper for easy Chrome DevTools console testing
if (typeof window !== 'undefined') {
    (window as any).sqliteService = sqliteService;
    (window as any).restoreDatabase = async (file: File) => {
        return sqliteService.restoreDatabase(file);
    };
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

    (window as any).downloadDatabase = async () => {
        const platform = Capacitor.getPlatform();
        
        if (platform !== 'web') {
            try {
                const dbPath = '/data/data/com.techdine.flowsaas/databases/hafizsons_pos_dbSQLite.db';
                
                // 1. Read the native database file as base64
                const readResult = await Filesystem.readFile({
                    path: dbPath
                });
                
                // 2. Write it to a temporary file in the app's cache
                const tempFileName = 'hafizsons_pos_db.db';
                const writeResult = await Filesystem.writeFile({
                    path: tempFileName,
                    data: readResult.data,
                    directory: Directory.Cache
                });
                
                // 3. Open the native Share dialog to let user save/share it
                await Share.share({
                    title: 'Hafizsons Database Backup',
                    url: writeResult.uri,
                    dialogTitle: 'Save or Share Database Backup'
                });
                
                // 4. Cleanup the cache file after a short delay
                setTimeout(async () => {
                    await Filesystem.deleteFile({
                        path: tempFileName,
                        directory: Directory.Cache
                    }).catch(e => console.warn("Failed to delete temp file:", e));
                }, 10000);
                
                console.log("Database shared successfully on native platform!");
                return true;
            } catch (err: any) {
                console.error("Native Database Export Error:", err);
                alert("Database export failed: " + (err.message || err));
                throw err;
            }
        }

        return new Promise((resolve, reject) => {
            const dbNames = ['sqlite_db', 'jeepSqliteStore'];
            let currentIndex = 0;

            const tryOpen = () => {
                if (currentIndex >= dbNames.length) {
                    console.error("Could not find SQLite IndexedDB store.");
                    reject(new Error("Database store not found"));
                    return;
                }
                const name = dbNames[currentIndex];
                const request = indexedDB.open(name);
                
                request.onerror = () => {
                    currentIndex++;
                    tryOpen();
                };
                
                request.onsuccess = (e: any) => {
                    const db = e.target.result;
                    if (!db.objectStoreNames.contains('databases')) {
                        db.close();
                        currentIndex++;
                        tryOpen();
                        return;
                    }
                    
                    try {
                        const tx = db.transaction(['databases'], 'readonly');
                        const store = tx.objectStore('databases');
                        const getKeysReq = store.getAllKeys();
                        
                        getKeysReq.onsuccess = (ev: any) => {
                            const keys = ev.target.result || [];
                            console.log("Found IndexedDB database keys:", keys);
                            const matchingKey = keys.find((k: string) => k.includes('hafizsons_pos_db'));
                            
                            if (!matchingKey) {
                                console.error("No key matching 'hafizsons_pos_db' found. Keys:", keys);
                                db.close();
                                currentIndex++;
                                tryOpen();
                                return;
                            }
                            
                            console.log("Attempting to get data for key:", matchingKey);
                            const getDataReq = store.get(matchingKey);
                            
                            getDataReq.onsuccess = (dataEv: any) => {
                                const data = dataEv.target.result;
                                db.close();
                                if (data) {
                                    const bytes = data.buffer || data;
                                    const blob = new Blob([bytes], { type: 'application/x-sqlite3' });
                                    const url = URL.createObjectURL(blob);
                                    const a = document.createElement('a');
                                    a.href = url;
                                    a.download = 'hafizsons_pos_db.db';
                                    document.body.appendChild(a);
                                    a.click();
                                    document.body.removeChild(a);
                                    URL.revokeObjectURL(url);
                                    console.log("Database file (hafizsons_pos_db.db) downloaded successfully!");
                                    resolve(true);
                                } else {
                                    console.error(`Database data for key '${matchingKey}' is empty.`);
                                    reject(new Error("Database content is empty"));
                                }
                            };
                            
                            getDataReq.onerror = () => {
                                db.close();
                                reject(new Error("Failed to get data for key: " + matchingKey));
                            };
                        };
                        
                        getKeysReq.onerror = () => {
                            db.close();
                            currentIndex++;
                            tryOpen();
                        };
                    } catch (err) {
                        db.close();
                        currentIndex++;
                        tryOpen();
                    }
                };
            };
            
            tryOpen();
        });
    };
}

export default sqliteService;
