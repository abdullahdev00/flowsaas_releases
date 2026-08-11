const path = require('path');
const fs = require('fs');
const Module = require('module');

const isPkg = typeof process.pkg !== 'undefined';
const rootDir = isPkg ? path.dirname(process.execPath) : __dirname;
const logFile = path.join(rootDir, 'local-server-log.txt');

function logToFile(msg) {
    const timestamp = new Date().toISOString();
    const formattedMsg = `[${timestamp}] ${msg}\n`;
    try {
        fs.appendFileSync(logFile, formattedMsg);
    } catch (e) {
        // Fallback if file system is read-only or error
    }
}

// Global Exception Loggers
process.on('uncaughtException', (err) => {
    logToFile('FATAL UNCAUGHT EXCEPTION: ' + (err.stack || err.message || err));
    process.exit(1);
});
process.on('unhandledRejection', (reason, promise) => {
    logToFile('FATAL UNHANDLED REJECTION: ' + (reason?.stack || reason || ''));
});

// Interceptor for loading native sqlite3 bindings in pkg executable
const originalRequire = Module.prototype.require;
Module.prototype.require = function (id) {
    if (id === 'bindings' && typeof process.pkg !== 'undefined') {
        return function (bindingName) {
            if (bindingName === 'node_sqlite3.node') {
                const externalPath = path.join(rootDir, 'node_modules', 'sqlite3', 'build', 'Release', 'node_sqlite3.node');
                return originalRequire.call(this, externalPath);
            }
            return originalRequire.call(this, id)(bindingName);
        };
    }
    return originalRequire.apply(this, arguments);
};

const nodeCrypto = require('crypto');
if (typeof globalThis.crypto === 'undefined') {
    globalThis.crypto = nodeCrypto.webcrypto || nodeCrypto;
}
const mongoose = require('mongoose');

// Load cached tunnel URL from file on startup if present to prevent empty tunnel state on boot
const cachedTunnelFilePath = path.join(rootDir, 'tunnel-url.txt');
if (fs.existsSync(cachedTunnelFilePath)) {
  try {
    const savedUrl = fs.readFileSync(cachedTunnelFilePath, 'utf8').trim();
    if (savedUrl) {
      global.activeTunnelUrl = savedUrl;
      console.log(`🔗 [Startup] Restored cached tunnel URL from file: ${savedUrl}`);
    }
  } catch (e) {
    console.warn('⚠️ [Startup] Could not read tunnel-url.txt:', e.message);
  }
}

// --- Server-Sent Events (SSE) Client Storage & Broadcast ---
const sseClients = new Set();

function broadcastSyncNeeded() {
    console.log(`[SSE] Broadcasting 'sync-needed' to ${sseClients.size} clients`);
    const data = JSON.stringify({ type: 'sync-needed', timestamp: Date.now() });
    for (const res of sseClients) {
        try {
            res.write(`data: ${data}\n\n`);
            if (typeof res.flush === 'function') res.flush();
        } catch (e) {
            console.error('[SSE] Failed to write to client, removing:', e.message);
            sseClients.delete(res);
        }
    }
}

// Register a global plugin to intercept database mutations and broadcast SSE notifications
mongoose.plugin((schema) => {
    // Intercept single document saves
    schema.post('save', function(doc) {
        // If the document is marked as synced (isSynced: true), do not trigger another sync cycle
        if (doc && doc.isSynced === true) {
            return;
        }
        broadcastSyncNeeded();
    });

    // Intercept bulk insertions
    schema.post('insertMany', function(docs) {
        // If all docs are already synced (e.g., pulled from cloud), don't trigger sync-needed
        if (Array.isArray(docs) && docs.every(d => d && d.isSynced === true)) {
            return;
        }
        broadcastSyncNeeded();
    });

    // Intercept queries that update or delete
    const queryHooks = [
        'updateOne',
        'updateMany',
        'findOneAndUpdate',
        'findOneAndDelete',
        'deleteOne',
        'deleteMany',
        'remove'
    ];
    queryHooks.forEach((hook) => {
        schema.post(hook, function() {
            const update = typeof this.getUpdate === 'function' ? this.getUpdate() : null;
            if (update) {
                // If it is setting isSynced to true, do not broadcast sync-needed
                if (update.$set && update.$set.isSynced === true) {
                    return;
                }
                if (update.isSynced === true) {
                    return;
                }
            }
            broadcastSyncNeeded();
        });
    });
});

const express = require('express');
const cors = require('cors');
const os = require('os');

const util = require('util');

// Redirect Console to File & Filter Repetitive Tunnel HTTP Logs
const originalLog = console.log;
const originalInfo = console.info;
const originalError = console.error;
const originalWarn = console.warn;

function isRepetitiveHttpLog(msg) {
    // Filter out tunnelmole [304 Not Modified] and routine GET status logs to keep console clean
    return msg.includes('304 Not Modified') || /\[(304|200)\s+[^\]]+\]\s+GET\s+/i.test(msg);
}

function formatArg(a) {
    if (a instanceof Error) return a.stack || a.message;
    if (typeof a === 'object') return util.inspect(a, { depth: null });
    return String(a);
}

console.log = (...args) => {
    const formatted = args.map(formatArg).join(' ');
    if (isRepetitiveHttpLog(formatted)) return;
    logToFile('INFO: ' + formatted);
    originalLog.apply(console, args);
};
console.info = (...args) => {
    const formatted = args.map(formatArg).join(' ');
    if (isRepetitiveHttpLog(formatted)) return;
    logToFile('INFO: ' + formatted);
    originalInfo.apply(console, args);
};
console.error = (...args) => {
    const formatted = args.map(formatArg).join(' ');
    logToFile('ERROR: ' + formatted);
    originalError.apply(console, args);
};
console.warn = (...args) => {
    const formatted = args.map(formatArg).join(' ');
    if (isRepetitiveHttpLog(formatted)) return;
    logToFile('WARN: ' + formatted);
    originalWarn.apply(console, args);
};

logToFile('🎬 TechDine Server Starting...');
logToFile(`📂 Root Directory: ${rootDir}`);
console.log('🚀 Root Directory:', rootDir);

// --- AUTO-COMPILE RAW PRINTER HELPER (Windows Only) ---
if (process.platform === 'win32') {
    const exePath = path.join(rootDir, 'RawPrinterHelper.exe');
    if (!fs.existsSync(exePath)) {
        console.log('⚡ RawPrinterHelper.exe not found, attempting to compile...');
        const csPath = path.join(rootDir, 'RawPrinterHelper.cs');
        const csCode = `using System;
using System.IO;
using System.Runtime.InteropServices;

public class RawPrinterHelper {
    [DllImport("winspool.Drv", EntryPoint = "OpenPrinterA", SetLastError = true, CharSet = CharSet.Ansi, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool OpenPrinter([MarshalAs(UnmanagedType.LPStr)] string szPrinter, out IntPtr hPrinter, IntPtr pd);

    [DllImport("winspool.Drv", EntryPoint = "ClosePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool ClosePrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "StartDocPrinterA", SetLastError = true, CharSet = CharSet.Ansi, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool StartDocPrinter(IntPtr hPrinter, int level, [In, MarshalAs(UnmanagedType.LPStruct)] DOCINFOA di);

    [DllImport("winspool.Drv", EntryPoint = "EndDocPrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool EndDocPrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "StartPagePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool StartPagePrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "EndPagePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool EndPagePrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "WritePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool WritePrinter(IntPtr hPrinter, IntPtr pBytes, int dwCount, out int dwWritten);

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)]
    public class DOCINFOA {
        [MarshalAs(UnmanagedType.LPStr)] public string pDocName;
        [MarshalAs(UnmanagedType.LPStr)] public string pOutputFile;
        [MarshalAs(UnmanagedType.LPStr)] public string pDatatype;
    }

    public static bool SendBytesToPrinter(string szPrinterName, byte[] bytes, string szDocName) {
        IntPtr hPrinter = IntPtr.Zero;
        DOCINFOA di = new DOCINFOA();
        bool bSuccess = false;

        di.pDocName = szDocName;
        di.pDatatype = "RAW";

        if (OpenPrinter(szPrinterName, out hPrinter, IntPtr.Zero)) {
            if (StartDocPrinter(hPrinter, 1, di)) {
                if (StartPagePrinter(hPrinter)) {
                    IntPtr pBytes = Marshal.AllocHGlobal(bytes.Length);
                    Marshal.Copy(bytes, 0, pBytes, bytes.Length);
                    int dwWritten = 0;
                    bSuccess = WritePrinter(hPrinter, pBytes, bytes.Length, out dwWritten);
                    Marshal.FreeHGlobal(pBytes);
                    EndPagePrinter(hPrinter);
                }
                EndDocPrinter(hPrinter);
            }
            ClosePrinter(hPrinter);
        }
        return bSuccess;
    }

    public static int Main(string[] args) {
        if (args.Length < 2) {
            Console.WriteLine("Usage: RawPrinterHelper.exe <printerName> <filePath> [docTitle]");
            return 1;
        }

        string printerName = args[0];
        string filePath = args[1];
        string docTitle = args.Length > 2 ? args[2] : "Raw Print Job";

        if (!File.Exists(filePath)) {
            Console.WriteLine("Error: File not found: " + filePath);
            return 2;
        }

        try {
            byte[] bytes = File.ReadAllBytes(filePath);
            if (SendBytesToPrinter(printerName, bytes, docTitle)) {
                Console.WriteLine("Success: Raw bytes sent to " + printerName);
                return 0;
            } else {
                Console.WriteLine("Error: Failed to print raw bytes.");
                return 3;
            }
        } catch (Exception ex) {
            Console.WriteLine("Exception: " + ex.Message);
            return 4;
        }
    }
}
`;

        try {
            fs.writeFileSync(csPath, csCode, 'utf8');
            const compilers = [
                'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe',
                'C:\\Windows\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe'
            ];
            let csc = null;
            for (const p of compilers) {
                if (fs.existsSync(p)) {
                    csc = p;
                    break;
                }
            }

            if (csc) {
                const { exec } = require('child_process');
                const compileCmd = `"${csc}" /out:"${exePath}" /target:exe "${csPath}"`;
                exec(compileCmd, (err, stdout, stderr) => {
                    if (fs.existsSync(csPath)) {
                        try { fs.unlinkSync(csPath); } catch (e) {}
                    }
                    if (err) {
                        console.error('❌ RawPrinterHelper compilation failed:', stderr || stdout);
                    } else {
                        console.log('⚡ RawPrinterHelper.exe compiled successfully!');
                    }
                });
            } else {
                console.warn('⚠️ csc.exe compiler not found, using PowerShell fallback.');
                if (fs.existsSync(csPath)) {
                    try { fs.unlinkSync(csPath); } catch (e) {}
                }
            }
        } catch (e) {
            console.error('❌ RawPrinterHelper auto-compilation setup error:', e.message);
        }
    } else {
        console.log('⚡ RawPrinterHelper.exe exists, direct binary spooling ready.');
    }
}

// Load .env from the correct location
require('dotenv').config({ path: path.join(rootDir, '.env'), override: true });

let PORT = process.env.PORT || 3001;
let MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/techdine_local';


const { getModel } = require('./utils/dbAdapter');

const Order = getModel('Order');
const Counter = getModel('Counter');
const Inventory = getModel('Inventory');
const InventoryHistory = getModel('InventoryHistory');
const Product = getModel('Product');
const Category = getModel('Category');
const Deal = getModel('Deal');
const Table = getModel('Table');
const DeletionLog = getModel('DeletionLog');
const Expense = getModel('Expense');
const Supplier = getModel('Supplier');
const SupplierTransaction = getModel('SupplierTransaction');
const Admin = getModel('Admin');
const StaffAttendance = getModel('StaffAttendance');
const FinanceAccount = getModel('FinanceAccount');
const FinanceTransaction = getModel('FinanceTransaction');
const Shift = getModel('Shift');
const CashSettlement = getModel('CashSettlement');
const WalletLog = getModel('WalletLog');
const Customer = getModel('Customer');
const DeliveryPartner = getModel('DeliveryPartner');
const ReceiptSetting = getModel('ReceiptSetting');
const Branch = getModel('Branch');
const Coupon = getModel('Coupon');
const KitchenSection = getModel('KitchenSection');
const LedgerSettlement = getModel('LedgerSettlement');
const ClientConfig = getModel('ClientConfig');
const RestaurantSetting = getModel('RestaurantSetting');
const SecurityConfig = getModel('SecurityConfig');
const AnalyticsVault = getModel('AnalyticsVault');
const Company = getModel('Company');


const app = express();

// Performance Optimization Middleware
const compression = require('compression');
app.use(compression({
    filter: (req, res) => {
        // Do not compress or buffer Server-Sent Events stream
        if (req.headers['accept'] === 'text/event-stream' || res.getHeader('Content-Type') === 'text/event-stream') {
            return false;
        }
        return compression.filter(req, res);
    }
}));
app.use(cors({
  origin: (origin, callback) => {
    // Dynamically echo back the origin to allow credentials
    callback(null, true);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'bypass-tunnel-reminder'],
  maxAge: 86400 // Cache preflight requests for 24 hours
}));
app.use(express.json({ limit: '10mb' })); // Allow larger order payloads

app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    if (duration > 500) {
      logToFile(`SLOW: ${req.method} ${req.url} took ${duration}ms`);
    }
  });
  next();
});

// System Info Endpoint for IP Discovery
app.get('/api/system/info', (req, res) => {
    const interfaces = os.networkInterfaces();
    const addresses = [];
    for (const name in interfaces) {
        for (const iface of interfaces[name]) {
            if (iface.family === 'IPv4' && !iface.internal) {
                addresses.push({ name, address: iface.address });
            }
        }
    }
    res.json({ 
        success: true, 
        ips: addresses, 
        hostname: os.hostname(),
        platform: os.platform(),
        arch: os.arch()
    });
});

// Endpoint to start MongoDB service if it stops
app.post('/api/system/start-mongo', (req, res) => {
    const { exec } = require('child_process');
    if (os.platform() === 'win32') {
        exec('net start MongoDB', (error, stdout, stderr) => {
            if (error) {
                console.warn('[start-mongo] Direct net start failed, checking for permission issue...', error);
                const outStr = (stdout || '').toLowerCase() + ' ' + (stderr || '').toLowerCase();
                
                if (outStr.includes('already been started')) {
                    // Try to reconnect mongoose just in case
                    if (mongoose.connection.readyState !== 1) {
                        mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 5000 }).catch(() => {});
                    }
                    return res.json({ success: true, message: 'MongoDB service is already running.' });
                }

                // If System error 5 / Access is denied, attempt elevated run via PowerShell
                if (outStr.includes('access is denied') || outStr.includes('system error 5') || error.code === 5 || error.message.includes('5')) {
                    const elevateCmd = `powershell -Command "Start-Process -FilePath 'net' -ArgumentList 'start', 'MongoDB' -Verb RunAs -WindowStyle Hidden"`;
                    console.log('[start-mongo] Requesting Windows administrator elevation...');
                    
                    exec(elevateCmd, (elevErr, elevStdout, elevStderr) => {
                        if (elevErr) {
                            console.error('[start-mongo] UAC prompt spawn failed:', elevErr);
                            return res.status(500).json({
                                success: false,
                                error: `Failed to request administrator privileges: ${elevStderr.trim() || elevErr.message}`
                            });
                        }
                        
                        // Set timeout to attempt reconnection in 2.5 seconds (gives user time to click Yes on UAC)
                        setTimeout(() => {
                            if (mongoose.connection.readyState !== 1) {
                                mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 5000 }).catch(() => {});
                            }
                        }, 2500);

                        return res.json({ 
                            success: true, 
                            message: 'Administrator permission requested. Please click "Yes" on the Windows User Account Control (UAC) popup on your screen to start MongoDB.' 
                        });
                    });
                    return;
                }

                return res.status(500).json({ 
                    success: false, 
                    error: `Failed to start MongoDB service: ${stderr.trim() || error.message}`
                });
            }
            
            console.log('[start-mongo] MongoDB service started successfully:', stdout);
            
            // Reconnect mongoose immediately
            if (mongoose.connection.readyState !== 1) {
                mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 5000 }).catch(() => {});
            }
            
            res.json({ success: true, message: 'MongoDB service started successfully.' });
        });
    } else {
        // macOS / Linux fallbacks
        exec('sudo systemctl start mongod || brew services start mongodb-community', (error, stdout, stderr) => {
            if (error) {
                return res.status(500).json({ success: false, error: stderr.trim() || error.message });
            }
            // Reconnect mongoose immediately
            if (mongoose.connection.readyState !== 1) {
                mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 5000 }).catch(() => {});
            }
            res.json({ success: true, message: 'MongoDB service start triggered.' });
        });
    }
});

// SQLite Local Server Database Download & Restore endpoints
async function syncMongoToSqlite() {
    try {
        if (mongoose.connection.readyState !== 1) return;
        const { initSqlite } = require('./utils/sqliteDb');
        const sqliteDb = await initSqlite();

        const modelNames = [
            'Admin', 'AnalyticsVault', 'Branch', 'CashSettlement', 'Category',
            'ClientConfig', 'Company', 'Counter', 'Coupon', 'Customer',
            'Deal', 'DeletionLog', 'DeliveryPartner', 'Expense', 'FinanceAccount',
            'FinanceTransaction', 'Inventory', 'InventoryHistory', 'KitchenSection',
            'LedgerSettlement', 'Order', 'Product', 'ReceiptSetting',
            'RestaurantSetting', 'SecurityConfig', 'Shift', 'StaffAttendance',
            'Supplier', 'SupplierTransaction', 'Table', 'WalletLog'
        ];

        const { getTableName } = require('./utils/dbAdapter');
        for (const name of modelNames) {
            try {
                const MongooseModel = mongoose.models[name];
                if (!MongooseModel) continue;

                const docs = await MongooseModel.find({}).lean();
                const tableName = getTableName(name);

                await sqliteDb.exec(`DELETE FROM ${tableName};`);

                for (const doc of docs) {
                    const docId = String(doc.id || doc._id || '');
                    if (!docId) continue;

                    const copy = { ...doc };
                    delete copy._id;
                    delete copy.__v;

                    const updatedAtVal = doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString();
                    const syncStatusVal = doc.isSynced ? 'synced' : 'pending';

                    await sqliteDb.run(
                        `INSERT OR REPLACE INTO ${tableName} (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?)`,
                        [docId, JSON.stringify(copy), updatedAtVal, syncStatusVal]
                    );
                }
            } catch (err) {
                console.error(`[Sync Mongo -> SQLite] Error syncing model ${name}:`, err.message);
            }
        }
        console.log('✅ [Sync Mongo -> SQLite] Synced live MongoDB data into SQLite backup file.');
    } catch (err) {
        console.error('❌ [Sync Mongo -> SQLite] Exception:', err.message);
    }
}

async function syncSqliteToMongo() {
    try {
        if (mongoose.connection.readyState !== 1) return;
        const { initSqlite } = require('./utils/sqliteDb');
        const sqliteDb = await initSqlite();

        const modelNames = [
            'Admin', 'AnalyticsVault', 'Branch', 'CashSettlement', 'Category',
            'ClientConfig', 'Company', 'Counter', 'Coupon', 'Customer',
            'Deal', 'DeletionLog', 'DeliveryPartner', 'Expense', 'FinanceAccount',
            'FinanceTransaction', 'Inventory', 'InventoryHistory', 'KitchenSection',
            'LedgerSettlement', 'Order', 'Product', 'ReceiptSetting',
            'RestaurantSetting', 'SecurityConfig', 'Shift', 'StaffAttendance',
            'Supplier', 'SupplierTransaction', 'Table', 'WalletLog'
        ];

        const { getTableName } = require('./utils/dbAdapter');
        for (const name of modelNames) {
            try {
                const MongooseModel = mongoose.models[name];
                if (!MongooseModel) continue;

                const tableName = getTableName(name);
                const rows = await sqliteDb.all(`SELECT * FROM ${tableName}`);
                if (rows && rows.length > 0) {
                    await MongooseModel.deleteMany({});
                    const bulkOps = rows.map(r => {
                        const data = JSON.parse(r.data);
                        return {
                            updateOne: {
                                filter: { id: r.id },
                                update: { $set: { ...data, id: r.id } },
                                upsert: true
                            }
                        };
                    });
                    await MongooseModel.bulkWrite(bulkOps);
                }
            } catch (err) {
                console.error(`[Sync SQLite -> Mongo] Error syncing model ${name}:`, err.message);
            }
        }
        console.log('✅ [Sync SQLite -> Mongo] Restored data from SQLite backup file into MongoDB.');
    } catch (err) {
        console.error('❌ [Sync SQLite -> Mongo] Exception:', err.message);
    }
}

app.get('/api/system/db/download', async (req, res) => {
    try {
        const { dbPath: activeDbPath } = require('./utils/sqliteDb');
        const targetDbFile = activeDbPath || path.join(rootDir, 'flowsaas_pos_db.db');

        const dbType = process.env.DATABASE_TYPE || 'mongodb';
        if (dbType === 'mongodb' && mongoose.connection.readyState === 1) {
            await syncMongoToSqlite();
        }

        if (!fs.existsSync(targetDbFile)) {
            return res.status(404).json({ success: false, error: 'SQLite database file not found on local server.' });
        }
        res.download(targetDbFile, 'flowsaas_pos_db.db');
    } catch (err) {
        console.error('❌ Failed to download database:', err);
        res.status(500).json({ success: false, error: err.message });
    }
});

app.get('/api/system/logs/download', (req, res) => {
    try {
        const targetLogFile = fs.existsSync(logFile) ? logFile : path.join(__dirname, 'local-server-log.txt');
        if (!fs.existsSync(targetLogFile)) {
            return res.status(404).json({ success: false, error: 'Server log file not found on local server.' });
        }
        res.download(targetLogFile, 'local-server-log.txt');
    } catch (err) {
        console.error('❌ Failed to download logs:', err);
        res.status(500).json({ success: false, error: err.message });
    }
});

app.post('/api/system/db/restore', express.raw({ type: 'application/octet-stream', limit: '150mb' }), async (req, res) => {
    try {
        const { dbPath: activeDbPath, closeSqliteDb, initSqlite } = require('./utils/sqliteDb');
        const targetDbFile = activeDbPath || path.join(rootDir, 'flowsaas_pos_db.db');
        
        if (!req.body || !Buffer.isBuffer(req.body) || req.body.length === 0) {
            return res.status(400).json({ success: false, error: 'Empty database payload. Please upload a valid .db file.' });
        }

        console.log(`🔄 [Restore DB] Received binary payload of size: ${req.body.length} bytes.`);

        await closeSqliteDb();

        if (fs.existsSync(targetDbFile)) {
            fs.copyFileSync(targetDbFile, targetDbFile + '.bak');
        }

        fs.writeFileSync(targetDbFile, req.body);
        console.log(`💾 Overwrote ${targetDbFile} with uploaded backup.`);

        await initSqlite(true);
        console.log('✅ SQLite connection re-initialized.');

        const dbType = process.env.DATABASE_TYPE || 'mongodb';
        if (dbType === 'mongodb' && mongoose.connection.readyState === 1) {
            await syncSqliteToMongo();
        }

        res.json({ success: true, message: 'SQLite database restored successfully on local server.' });
    } catch (err) {
        console.error('❌ Failed to restore database:', err);
        res.status(500).json({ success: false, error: err.message });
    }
});

app.post('/api/system/db/clear', async (req, res) => {
    try {
        const { clearSqliteDb } = require('./utils/sqliteDb');
        await clearSqliteDb();
        res.json({ success: true, message: 'SQLite database cleared successfully on local server.' });
    } catch (err) {
        console.error('❌ Failed to clear SQLite database:', err);
        res.status(500).json({ success: false, error: err.message });
    }
});

// MongoDB / SQLite Connection
const dbType = process.env.DATABASE_TYPE || 'mongodb';

if (dbType === 'mongodb') {
    if (!MONGO_URI) MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/techdine_local';

    if (MONGO_URI.includes('?')) {
        if (!MONGO_URI.includes('retryWrites=')) MONGO_URI += '&retryWrites=false';
        else MONGO_URI = MONGO_URI.replace(/retryWrites=[^&]*/, 'retryWrites=false');
        
        if (!MONGO_URI.includes('directConnection=')) MONGO_URI += '&directConnection=true';
        else MONGO_URI = MONGO_URI.replace(/directConnection=[^&]*/, 'directConnection=true');
    } else {
        MONGO_URI += '?retryWrites=false&directConnection=true';
    }

    console.log('🚀 Attempting to connect to MongoDB at: ' + MONGO_URI);

    mongoose.connect(MONGO_URI, {
      serverSelectionTimeoutMS: 5000,
      retryWrites: false,
      directConnection: true
    })
      .then(() => console.log('✅ Connected to Local MongoDB'))
      .catch(err => {
        console.error('❌ MongoDB Connection Error: ' + err.message);
      });
} else {
    console.log('⚡ Running in SQLite database mode, skipping MongoDB connection.');
    const { initSqlite } = require('./utils/sqliteDb');
    initSqlite().catch(err => {
        console.error('❌ SQLite startup initialization failed:', err.message);
    });
}

// Health Check Endpoint (polled by frontend LocalServerWatcher)
app.get('/status', async (req, res) => {
  const dbType = process.env.DATABASE_TYPE || 'mongodb';
  if (dbType === 'sqlite') {
    const { initSqlite } = require('./utils/sqliteDb');
    await initSqlite().catch(err => console.error('❌ Failed to initialize SQLite on status check:', err.message));
  }
  const dbState = dbType === 'sqlite' ? 1 : mongoose.connection.readyState;
  const isDbConnected = dbType === 'sqlite' ? true : (dbState === 1 || dbState === 2);

  // Handshake Logic
  const branchId = req.query.branchId;
  const clientDbType = req.query.databaseType; // e.g. 'sqlite'
  
  if ((branchId && branchId !== 'all') || (clientDbType && clientDbType !== dbType)) {
    const currentBranchId = process.env.BRANCH_ID;
    const currentDbType = process.env.DATABASE_TYPE || 'mongodb';
    
    const targetBranchId = branchId && branchId !== 'all' ? branchId : (currentBranchId || '');
    const targetDbType = clientDbType || currentDbType;
    
    if (targetBranchId !== currentBranchId || targetDbType !== currentDbType) {
      console.log(`🤝 [Handshake] Updating active branch ID to: ${targetBranchId}, DB: ${targetDbType}`);
      process.env.BRANCH_ID = targetBranchId;
      process.env.DATABASE_TYPE = targetDbType;

      if (targetDbType === 'sqlite') {
        const { initSqlite } = require('./utils/sqliteDb');
        await initSqlite().catch(err => {
            console.error('❌ Failed to initialize SQLite during handshake:', err.message);
        });
      }
      
      // Update .env file to persist across restarts
      try {
        const envPath = path.join(rootDir, '.env');
        const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/techdine_local';
        const port = process.env.PORT || 3001;
        const content = `MONGO_URI=${mongoUri}\nPORT=${port}\nBRANCH_ID=${targetBranchId}\nDATABASE_TYPE=${targetDbType}`;
        fs.writeFileSync(envPath, content);
      } catch (err) {
        console.warn('⚠️ [Handshake] Failed to write new branchId/DATABASE_TYPE to .env:', err.message);
      }
    }

    // Ensure activeTunnelUrl fallback from file if not set in memory
    if (!global.activeTunnelUrl && fs.existsSync(path.join(rootDir, 'tunnel-url.txt'))) {
      try {
        global.activeTunnelUrl = fs.readFileSync(path.join(rootDir, 'tunnel-url.txt'), 'utf8').trim();
      } catch (e) {}
    }

    // Update local Branch document & Firestore in real-time for target branch ID
    if (global.activeTunnelUrl) {
      const { updateBranchTunnelUrl } = require('./syncEngine');
      if (typeof updateBranchTunnelUrl === 'function') {
        updateBranchTunnelUrl(global.activeTunnelUrl, targetBranchId)
          .then(() => {
            global.lastSyncedTunnelUrl = global.activeTunnelUrl;
          })
          .catch(err => console.warn('⚠️ [Handshake] Failed to update branch tunnelUrl:', err.message));
      }
    }
  }

  res.json({
    success: true,
    server: 'online',
    mongo: dbType === 'sqlite' ? 'connected (sqlite)' : (isDbConnected ? 'connected' : 'disconnected'),
    mongoState: dbState,
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    tunnelUrl: global.activeTunnelUrl || "",
    branchId: process.env.BRANCH_ID || "",
    databaseType: dbType
  });
});

// --- PRINTER BRIDGE ENDPOINTS ---
const { exec } = require('child_process');

// 0.1 Get List of Installed Printers (Windows)
app.get('/api/system/printers', (req, res) => {
    // PowerShell command to get printer names
    const cmd = 'powershell -Command "Get-Printer | Select-Object Name | ConvertTo-Json"';
    exec(cmd, (error, stdout, stderr) => {
        if (error) {
            console.error('❌ Error fetching printers:', error.message);
            return res.status(500).json({ success: false, error: error.message });
        }
        try {
            if (!stdout || stdout.trim() === "") {
                return res.json({ success: true, printers: [] });
            }
            let printers = JSON.parse(stdout);
            // Ensure it's an array (PowerShell returns object if only 1 printer)
            if (!Array.isArray(printers)) printers = [printers];
            
            const printerList = printers.map(p => p.Name).filter(name => name);
            res.json({ success: true, printers: printerList });
        } catch (e) {
            console.error('❌ JSON Parse Error for printers:', e.message);
            res.status(500).json({ success: false, error: "Failed to parse printer list" });
        }
    });
});

// 0.2 Submit Print Job (Silent)
app.post('/api/system/print', async (req, res) => {
    const { printerName, content, title } = req.body;
    if (!printerName || !content) {
        return res.status(400).json({ success: false, error: 'printerName and content are required' });
    }

    const tempDir = os.tmpdir();
    const tempBinFile = path.join(tempDir, `print_${Date.now()}.bin`);
    const tempPs1File = path.join(tempDir, `print_${Date.now()}.ps1`);

    try {
        // Write content as binary to preserve raw ESC/POS byte values (0-255)
        fs.writeFileSync(tempBinFile, content, 'binary');

        const exePath = path.join(rootDir, 'RawPrinterHelper.exe');
        if (fs.existsSync(exePath) && process.platform === 'win32') {
            // Run compiled C# helper for instant spooling (under 50ms)
            const { execFile } = require('child_process');
            execFile(exePath, [printerName, tempBinFile, title || 'Print Job'], (error, stdout, stderr) => {
                if (fs.existsSync(tempBinFile)) {
                    try { fs.unlinkSync(tempBinFile); } catch (e) {}
                }
                if (error) {
                    console.error(`❌ RawPrinterHelper Error for ${printerName}:`, error.message, stderr);
                    // Fallback to traditional PowerShell method on helper failure
                    console.log(`⚠️ Falling back to PowerShell method for ${printerName}...`);
                    // Rewrite bin file for the fallback since it was deleted
                    fs.writeFileSync(tempBinFile, content, 'binary');
                    printWithPowerShell(printerName, content, title, tempBinFile, tempPs1File, res);
                } else {
                    console.log(`✅ Print Job Sent Successfully (Fast Path): ${title || 'Unnamed Job'} -> ${printerName}`);
                    res.json({ success: true, message: `Fast job sent to ${printerName}` });
                }
            });
        } else {
            // Fallback to traditional powershell method if RawPrinterHelper.exe is missing
            printWithPowerShell(printerName, content, title, tempBinFile, tempPs1File, res);
        }
    } catch (e) {
        if (fs.existsSync(tempBinFile)) fs.unlinkSync(tempBinFile);
        if (fs.existsSync(tempPs1File)) fs.unlinkSync(tempPs1File);
        console.error(`❌ Sync Print Error:`, e.message);
        res.status(500).json({ success: false, error: e.message });
    }
});

function printWithPowerShell(printerName, content, title, tempBinFile, tempPs1File, res) {
    try {
        const escapedPrinterName = printerName.replace(/'/g, "''");
        const escapedBinPath = tempBinFile.replace(/'/g, "''");
        const escapedDocName = (title || 'Print Job').replace(/'/g, "''");

        const ps1Content = `$code = @'
using System;
using System.Runtime.InteropServices;

public class RawPrinterHelper {
    [DllImport("winspool.Drv", EntryPoint = "OpenPrinterA", SetLastError = true, CharSet = CharSet.Ansi, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool OpenPrinter([MarshalAs(UnmanagedType.LPStr)] string szPrinter, out IntPtr hPrinter, IntPtr pd);

    [DllImport("winspool.Drv", EntryPoint = "ClosePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool ClosePrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "StartDocPrinterA", SetLastError = true, CharSet = CharSet.Ansi, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool StartDocPrinter(IntPtr hPrinter, int level, [In, MarshalAs(UnmanagedType.LPStruct)] DOCINFOA di);

    [DllImport("winspool.Drv", EntryPoint = "EndDocPrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool EndDocPrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "StartPagePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool StartPagePrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "EndPagePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool EndPagePrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "WritePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool WritePrinter(IntPtr hPrinter, IntPtr pBytes, int dwCount, out int dwWritten);

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)]
    public class DOCINFOA {
        [MarshalAs(UnmanagedType.LPStr)] public string pDocName;
        [MarshalAs(UnmanagedType.LPStr)] public string pOutputFile;
        [MarshalAs(UnmanagedType.LPStr)] public string pDatatype;
    }
}
'@

try {
    Add-Type -TypeDefinition $code -ErrorAction SilentlyContinue
} catch {}

$PrinterName = '${escapedPrinterName}'
$BinPath = '${escapedBinPath}'
$DocName = '${escapedDocName}'

if (Test-Path $BinPath) {
    $Bytes = [System.IO.File]::ReadAllBytes($BinPath)
    if ($Bytes.Length -gt 0) {
        $hPrinter = [IntPtr]::Zero
        if ([RawPrinterHelper]::OpenPrinter($PrinterName, [ref]$hPrinter, [IntPtr]::Zero)) {
            $di = New-Object RawPrinterHelper+DOCINFOA
            $di.pDocName = $DocName
            $di.pDatatype = "RAW"
            
            if ([RawPrinterHelper]::StartDocPrinter($hPrinter, 1, $di)) {
                [RawPrinterHelper]::StartPagePrinter($hPrinter)
                
                $pBytes = [System.Runtime.InteropServices.Marshal]::AllocHGlobal($Bytes.Length)
                [System.Runtime.InteropServices.Marshal]::Copy($Bytes, 0, $pBytes, $Bytes.Length)
                
                $dwWritten = 0
                [RawPrinterHelper]::WritePrinter($hPrinter, $pBytes, $Bytes.Length, [ref]$dwWritten)
                
                [System.Runtime.InteropServices.Marshal]::FreeHGlobal($pBytes)
                [RawPrinterHelper]::EndPagePrinter($hPrinter)
                [RawPrinterHelper]::EndDocPrinter($hPrinter)
            }
            [RawPrinterHelper]::ClosePrinter($hPrinter)
        } else {
            throw "Failed to open printer: $PrinterName"
        }
    }
}
`;

        fs.writeFileSync(tempPs1File, ps1Content, 'utf8');

        const { exec } = require('child_process');
        const cmd = `powershell -ExecutionPolicy Bypass -File "${tempPs1File}"`;

        exec(cmd, (error) => {
            if (fs.existsSync(tempBinFile)) fs.unlinkSync(tempBinFile);
            if (fs.existsSync(tempPs1File)) fs.unlinkSync(tempPs1File);

            if (error) {
                console.error(`❌ Print Error (PowerShell Fallback) for ${printerName}:`, error.message);
                return res.status(500).json({ success: false, error: error.message });
            }
            console.log(`✅ Print Job Sent Successfully (PowerShell Fallback): ${title || 'Unnamed Job'} -> ${printerName}`);
            res.json({ success: true, message: `Job sent via PowerShell to ${printerName}` });
        });
    } catch (e) {
        if (fs.existsSync(tempBinFile)) fs.unlinkSync(tempBinFile);
        if (fs.existsSync(tempPs1File)) fs.unlinkSync(tempPs1File);
        console.error(`❌ Sync Print Error (PowerShell Fallback):`, e.message);
        res.status(500).json({ success: false, error: e.message });
    }
}

// 0.2 Get Next Order Number (Atomic Increment)
app.get('/api/orders/next-number', async (req, res) => {
  try {
    const { branchId } = req.query;
    const bid = branchId || 'default';
    
    const counter = await Counter.findOneAndUpdate(
      { branchId: bid },
      { 
        $inc: { lastOrderNumber: 1 }, 
        $set: { updatedAt: new Date() },
        $setOnInsert: { id: bid }
      },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    );
    
    res.json({ success: true, orderNumber: counter.lastOrderNumber });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- TAX COMPLIANCE PROXY ROUTE ---
const axios = require('axios');
app.post('/api/tax/proxy', async (req, res) => {
    const { url, method, headers, data } = req.body;
    if (!url) {
        return res.status(400).json({ success: false, error: 'url is required' });
    }

    try {
        console.log(`[TaxProxy] Relaying ${method || 'POST'} request to: ${url}`);
        const response = await axios({
            url,
            method: method || 'POST',
            headers: headers || {},
            data: data || {},
            timeout: 10000 // 10 second timeout
        });

        res.json({
            success: true,
            status: response.status,
            data: response.data
        });
    } catch (error) {
        console.error(`[TaxProxy] Error relaying to ${url}:`, error.message);
        res.status(error.response?.status || 500).json({
            success: false,
            error: error.message,
            status: error.response?.status,
            data: error.response?.data
        });
    }
});

// --- API ROUTES ---

// 0.3 Inventory Management is handled below in the CORE INVENTORY PROCESSING section.

// 1. Save New Order Locally
app.post('/api/orders', async (req, res) => {
  try {
    const { id, orderNumber, branchId } = req.body;
    console.log(`📦 Incoming Order: ${orderNumber} (ID: ${id}) for Branch: ${branchId}`);
    
    // Run Order save and Counter sync in parallel for maximum performance
    const savePromise = Order.findOneAndUpdate(
      { id: id },
      { 
        ...req.body, 
        isSynced: false,
        lastUpdated: new Date()
      },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    );

    let counterPromise = Promise.resolve();
    if (orderNumber && branchId) {
      const num = parseInt(orderNumber.split('-').pop());
      if (!isNaN(num)) {
        counterPromise = Counter.findOneAndUpdate(
          { branchId: branchId || 'default' },
          { $max: { lastOrderNumber: num }, $set: { updatedAt: new Date() } },
          { upsert: true }
        );
      }
    }

    const [savedOrder] = await Promise.all([savePromise, counterPromise]);
    res.status(201).json({ success: true, data: savedOrder });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 1.1 Cloud Sync (Push from Frontend to Local)
// Frontend already saved to Cloud, now just mirroring locally
app.post('/api/orders/cloud-sync', async (req, res) => {
    try {
        const { id } = req.body;
        // Check if exists
        const existing = await Order.findOne({ id });
        if (existing) {
            // Update
            Object.assign(existing, req.body, { isSynced: true });
            await existing.save();
        } else {
            // Create
            const newOrder = new Order({
                ...req.body,
                isSynced: true
            });
            await newOrder.save();
        }
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 1.1b Cloud Sync Batch (Push from Frontend to Local)
app.post('/api/orders/cloud-sync-batch', async (req, res) => {
    try {
        const { orders } = req.body;
        if (!orders || !Array.isArray(orders)) {
            return res.status(400).json({ success: false, error: 'Orders must be an array' });
        }

        const operations = orders.map(order => ({
            updateOne: {
                filter: { id: order.id },
                update: { $set: { ...order, isSynced: true } },
                upsert: true
            }
        }));

        if (operations.length > 0) {
            await Order.bulkWrite(operations);
        }

        // Update branch counters for these orders
        for (const order of orders) {
            if (order.orderNumber && order.branchId) {
                const num = parseInt(order.orderNumber.split('-').pop());
                if (!isNaN(num)) {
                    await Counter.findOneAndUpdate(
                        { branchId: order.branchId },
                        { 
                            $max: { lastOrderNumber: num }, 
                            $set: { id: order.branchId, updatedAt: new Date() } 
                        },
                        { upsert: true }
                    );
                }
            }
        }

        res.json({ success: true, count: orders.length });
    } catch (error) {
        console.error('❌ Cloud sync batch error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Next order number route is already defined above at line 57


// 1.3 Get Current Counter Status
app.get('/api/orders/counter/current', async (req, res) => {
    try {
        const { branchId } = req.query;
        const bId = branchId || 'default';
        const counter = await Counter.findOne({ branchId: bId });
        if (!counter) {
            return res.json({ success: true, orderNumber: 0, updatedAt: new Date().toISOString() });
        }
        res.json({ success: true, orderNumber: counter.lastOrderNumber, updatedAt: counter.updatedAt });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 1.3.1 Sync Counter (Push from Cloud to Local)
app.post('/api/orders/counter/sync', async (req, res) => {
    try {
        const { branchId, lastOrderNumber } = req.body;
        const bId = branchId || 'default';
        
        // Find existing counter or create new one
        await Counter.findOneAndUpdate(
            { branchId: bId },
            { 
                $set: { 
                    lastOrderNumber: lastOrderNumber,
                    updatedAt: new Date()
                } 
            },
            { upsert: true, returnDocument: 'after' }
        );
        
        res.json({ success: true, message: "Counter synced successfully" });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 1.3.2 Reset Counter (Set to 0)
app.post('/api/orders/counter/reset', async (req, res) => {
    try {
        const { branchId } = req.body;
        const bId = branchId || 'default';
        
        await Counter.findOneAndUpdate(
            { branchId: bId },
            { 
                $set: { 
                    lastOrderNumber: 0,
                    lastResetAt: new Date(),
                    localSessionStartDate: new Date().toISOString(),
                    updatedAt: new Date(),
                    isSynced: false
                } 
            },
            { upsert: true, returnDocument: 'after' }
        );
        
        res.json({ success: true, message: `Counter for ${bId} reset to 0` });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 1.4 Update Order (Status, Timeline, etc.)
app.patch('/api/orders/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const updatePayload = { ...req.body };
        
        console.log(`📝 [PATCH] Status Update Request for: ${id}`);
        console.log(`📦 Payload:`, JSON.stringify(updatePayload, null, 2));

        // [Safety] Remove immutable/internal fields from payload
        delete updatePayload._id;
        delete updatePayload.id;

        // Search by both Firestore ID field ('id') and MongoDB internal '_id'
        // This ensures compatibility regardless of which ID the frontend passes
        const query = {
            $or: [
                { id: id },
                { _id: mongoose.Types.ObjectId.isValid(id) ? new mongoose.Types.ObjectId(id) : null }
            ].filter(q => q._id !== null || q.id !== undefined)
        };

        const updatedOrder = await Order.findOneAndUpdate(
            query,
            { 
                $set: { 
                    ...updatePayload,
                    isSynced: false, // Mark for cloud sync engine
                    lastUpdated: new Date()
                } 
            },
            { returnDocument: 'after', runValidators: false }
        );

        if (!updatedOrder) {
            console.warn(`⚠️ [PATCH] Order not found for update: ${id}`);
            return res.status(404).json({ 
                success: false, 
                message: `Order ${id} not found in local database. Check if the ID is correct.` 
            });
        }

        console.log(`✅ [PATCH] Success for #${updatedOrder.orderNumber} -> New Status: ${updatedOrder.status}`);
        res.json({ success: true, data: updatedOrder });
    } catch (error) {
        console.error('❌ [PATCH] Error Details:', error);
        res.status(500).json({ 
            success: false, 
            message: error.message,
            stack: process.env.NODE_ENV === 'development' ? error.stack : undefined 
        });
    }
});

// --- INVENTORY & PRODUCT ROUTES ---

// 2. Get All Inventory Items
app.get('/api/inventory', async (req, res) => {
    try {
        const { branchId } = req.query;
        const query = {};
        if (branchId && branchId !== 'all') {
            query.$or = [
                { branchId: branchId },
                { branchId: 'all' },
                { branchIds: branchId },
                { branchIds: 'all' }
            ];
        }
        const items = await Inventory.find(query).sort({ name: 1 });
        res.json({ success: true, data: items });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.0a Create a Single Inventory Item
app.post('/api/inventory', async (req, res) => {
    try {
        const data = req.body;
        // Generate an ID if one wasn't provided
        if (!data.id) {
            data.id = `inv_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        }
        const item = await Inventory.findOneAndUpdate(
            { id: data.id },
            { ...data, isSynced: false, lastUpdated: new Date() },
            { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
        );
        console.log(`📦 Inventory Created: ${item.name} (ID: ${item.id})`);
        res.status(201).json({ success: true, data: item });
    } catch (error) {
        console.error('❌ Inventory Create Error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.0b Update a Single Inventory Item
app.put('/api/inventory/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const data = req.body;
        const item = await Inventory.findOneAndUpdate(
            { id },
            { ...data, isSynced: false, lastUpdated: new Date() },
            { returnDocument: 'after' }
        );
        if (!item) return res.status(404).json({ success: false, error: 'Item not found' });
        console.log(`✏️ Inventory Updated: ${item.name} (ID: ${item.id})`);
        res.json({ success: true, data: item });
    } catch (error) {
        console.error('❌ Inventory Update Error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.0c Delete a Single Inventory Item
app.delete('/api/inventory/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const item = await Inventory.findOneAndDelete({ id });
        if (!item) return res.status(404).json({ success: false, error: 'Item not found' });
        console.log(`🗑️ Inventory Deleted: ${item.name} (ID: ${item.id})`);
        res.json({ success: true, data: item });
    } catch (error) {
        console.error('❌ Inventory Delete Error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.0.1 Get Inventory History
app.get('/api/inventory/history', async (req, res) => {
    try {
        const { branchId, date, limit } = req.query;
        const query = {};
        const andConditions = [];
        
        if (branchId && branchId !== 'all') {
            andConditions.push({
                $or: [
                    { branchId: branchId },
                    { branchId: 'all' },
                    { branchIds: branchId },
                    { branchIds: 'all' }
                ]
            });
        }
        
        if (date) {
            const startDate = new Date(date);
            startDate.setHours(0, 0, 0, 0);
            const endDate = new Date(date);
            endDate.setHours(23, 59, 59, 999);
            
            andConditions.push({
                $or: [
                    { businessDate: date },
                    { createdAt: { $gte: startDate, $lte: endDate } }
                ]
            });
        }

        if (andConditions.length > 0) {
            query.$and = andConditions;
        }

        const maxLimit = parseInt(limit) || 20;

        const logs = await InventoryHistory.find(query)
            .sort({ createdAt: -1 })
            .limit(maxLimit);

        res.json({ success: true, data: logs });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.0.2 Create a Single Inventory History Log
app.post('/api/inventory/history', async (req, res) => {
    try {
        const data = req.body;
        if (!data.id) {
            data.id = `hist_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        }
        const log = await InventoryHistory.findOneAndUpdate(
            { id: data.id },
            { ...data, isSynced: false, lastUpdated: new Date() },
            { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
        );
        console.log(`📋 History Log Created: ${data.type} for ${data.itemName || 'bulk'}`);
        res.status(201).json({ success: true, data: log });
    } catch (error) {
        console.error('❌ History Log Create Error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.0.3 Stock Adjust (Add/Deduct) — Atomic: updates inventory + creates history log
app.post('/api/inventory/adjust', async (req, res) => {
    try {
        const { itemId, delta, type, notes, userId, userName, branchId, businessDate } = req.body;

        if (!itemId || delta === undefined) {
            return res.status(400).json({ success: false, error: 'itemId and delta are required' });
        }

        console.log(`📦 [ADJUST] ${type} request: itemId=${itemId}, delta=${delta}`);

        // 1. Find and update the inventory item
        const updateData = {
            $inc: { quantity: delta },
            $set: { isSynced: false, lastUpdated: new Date() }
        };

        // Track stockIn/stockOut separately
        if (delta > 0) {
            updateData.$inc.stockIn = Math.abs(delta);
        } else {
            updateData.$inc.stockOut = Math.abs(delta);
        }

        const updatedItem = await Inventory.findOneAndUpdate(
            { id: itemId },
            updateData,
            { returnDocument: 'after' }
        );

        if (!updatedItem) {
            console.warn(`⚠️ [ADJUST] Inventory item not found: ${itemId}`);
            return res.status(404).json({ success: false, error: `Inventory item ${itemId} not found` });
        }

        // 2. Create history log
        const historyId = `hist_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        const previousQuantity = (updatedItem.quantity || 0) - delta; // Calculate what it was before
        
        await InventoryHistory.findOneAndUpdate(
            { id: historyId },
            {
                id: historyId,
                itemId: itemId,
                itemName: updatedItem.name || 'Unknown',
                type: type || (delta > 0 ? 'add' : 'deduct'),
                quantity: delta,
                previousQuantity: previousQuantity,
                newQuantity: updatedItem.quantity,
                branchId: branchId || 'all',
                userId: userId || 'Admin',
                userName: userName || 'Admin',
                notes: notes || 'Manual Stock Adjustment',
                businessDate: businessDate || new Date().toISOString().split('T')[0],
                timestamp: new Date(),
                isSynced: false,
                lastUpdated: new Date()
            },
            { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
        );

        console.log(`✅ [ADJUST] ${updatedItem.name}: ${previousQuantity} → ${updatedItem.quantity} (delta: ${delta})`);
        res.json({ success: true, data: updatedItem });
    } catch (error) {
        console.error('❌ [ADJUST] Error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.0.4 Process Order Inventory Deductions (Local MongoDB Mode)
app.post('/api/inventory/process-order', async (req, res) => {
    try {
        const { order } = req.body;
        if (!order || !order.id || !order.items) {
            return res.status(400).json({ success: false, error: 'Order details required' });
        }

        const currentOrder = await Order.findOne({ id: order.id });
        if (currentOrder && currentOrder.inventoryProcessed) {
            return res.json({ success: true, alreadyProcessed: true });
        }

        const logItems = [];
        const items = [...order.items];
        let hasChanges = false;

        const getActiveDealItems = (item) => {
            const activeItems = [];
            if (item.category !== 'deals') return activeItems;
            if (item.selectedSelections && Array.isArray(item.selectedSelections)) {
                item.selectedSelections.forEach((sel) => {
                    if (sel) {
                        activeItems.push({ id: sel.productId, variantId: sel.variantId, quantity: sel.quantity || 1 });
                    }
                });
            }
            if (item.items && Array.isArray(item.items)) {
                item.items.forEach((sub, idx) => {
                    if (sub.selectionType !== 'category' && !sub.isFlavorDynamic) {
                        const isSwapped = item.selectedSelections?.some((sel) => sel && sel.itemIndex === idx);
                        if (!isSwapped) {
                            activeItems.push({ id: sub.productId, variantId: sub.variantId, quantity: sub.quantity || 1 });
                        }
                    }
                });
            }
            return activeItems;
        };

        const deductProduct = async (productId, variantId, delta) => {
            const product = await Product.findOne({ id: productId });
            if (!product) return;

            let config = product.inventoryConfig;
            let activeVariant = null;

            if (variantId && product.variants) {
                activeVariant = product.variants.find(v => v.id === variantId);
                if (activeVariant?.inventoryConfig && activeVariant.inventoryConfig.mode !== 'none') {
                    config = activeVariant.inventoryConfig;
                }
            }

            if (!config || config.mode === 'none') return;

            if (config.mode === 'stock' || config.mode === 'ready') {
                let isNowAvailable = true;
                let nextStock = config.currentStock || 0;

                if (config.mode === 'ready' && config.readyItemId) {
                    const invDoc = await Inventory.findOne({ id: config.readyItemId });
                    if (invDoc) {
                        const prevQty = invDoc.quantity || 0;
                        const newQty = prevQty - delta;
                        await Inventory.updateOne({ id: config.readyItemId }, { $inc: { quantity: -delta, stockOut: delta }, $set: { isSynced: false, lastUpdated: new Date() } });
                        isNowAvailable = newQty > 0;
                        logItems.push({ itemId: config.readyItemId, itemName: invDoc.name || 'Unknown Ingredient', quantityChange: -delta, previousQuantity: prevQty, newQuantity: newQty, trackingMode: 'ready', itemCategory: 'ingredient' });
                    }
                } else {
                    const prevStock = config.currentStock || 0;
                    nextStock = Math.max(0, prevStock - delta);
                    isNowAvailable = nextStock > 0;
                    config.currentStock = nextStock;
                    logItems.push({ itemId: productId, itemName: `${product.title} (Direct Stock)`, quantityChange: -delta, previousQuantity: prevStock, newQuantity: nextStock, trackingMode: 'stock', itemCategory: 'menu_item' });
                }

                if (activeVariant) {
                    const newVariants = product.variants.map((v) => {
                        if (v.id === activeVariant.id) {
                            return { ...v, isAvailable: isNowAvailable, inventoryConfig: { ...v.inventoryConfig, currentStock: nextStock } };
                        }
                        return v;
                    });
                    await Product.updateOne({ id: productId }, { $set: { variants: newVariants, isAvailable: product.isAvailable && newVariants.some(v => v.isAvailable), isSynced: false, lastUpdated: new Date() } });
                } else {
                    await Product.updateOne({ id: productId }, { $set: { isAvailable: isNowAvailable, 'inventoryConfig.currentStock': nextStock, isSynced: false, lastUpdated: new Date() } });
                }
            } else if (config.mode === 'recipe' && config.recipe) {
                for (const ing of config.recipe) {
                    const deduction = Number(ing.quantity) * delta;
                    const invDoc = await Inventory.findOne({ id: ing.ingredientId });
                    if (invDoc) {
                        const prevQty = invDoc.quantity || 0;
                        const newQty = prevQty - deduction;
                        await Inventory.updateOne({ id: ing.ingredientId }, { $inc: { quantity: -deduction, stockOut: deduction }, $set: { isSynced: false, lastUpdated: new Date() } });
                        logItems.push({ itemId: ing.ingredientId, itemName: invDoc.name || 'Unknown Ingredient', quantityChange: -deduction, previousQuantity: prevQty, newQuantity: newQty, trackingMode: 'recipe', itemCategory: 'ingredient' });
                    }
                }
            }
        };

        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            const currentQty = item.quantity || 0;
            const deductedQty = item.deductedQuantity || 0;
            const delta = currentQty - deductedQty;
            if (delta <= 0) continue;

            await deductProduct(item.id, item.variantId || item.selectedVariant?.id, delta);
            if (item.subItems && Array.isArray(item.subItems)) {
                for (const si of item.subItems) {
                    await deductProduct(si.id, si.variantId || si.selectedVariant?.id, (si.quantity || 1) * delta);
                }
            }
            if (item.category === 'deals') {
                const activeDealItems = getActiveDealItems(item);
                for (const di of activeDealItems) {
                    await deductProduct(di.id, di.variantId || null, di.quantity * delta);
                }
            }
            items[i].deductedQuantity = currentQty;
            items[i].inventoryDeducted = true;
            items[i].inventoryDeductedAt = new Date().toISOString();
            hasChanges = true;
        }

        if (logItems.length > 0) {
            const logId = `hist_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
            await InventoryHistory.create({
                id: logId,
                type: 'order_deduct',
                items: logItems,
                timestamp: new Date(),
                branchId: order.branchId || 'global',
                orderId: order.id,
                orderNumber: order.orderNumber,
                notes: `Order #${order.orderNumber} deduction`,
                businessDate: order.businessDate || new Date().toISOString().split('T')[0],
                isSynced: false,
                lastUpdated: new Date()
            });
        }

        await Order.updateOne({ id: order.id }, { $set: { items, inventoryProcessed: true, inventoryProcessedAt: new Date().toISOString(), isSynced: false, lastUpdated: new Date() } });

        console.log(`✅ [Local Inventory] Order #${order.orderNumber} inventory processed successfully.`);
        res.json({ success: true, alreadyProcessed: false });
    } catch (error) {
        console.error('❌ [Local Inventory Error]:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.0.5 Menu Product Direct Stock Adjust (Local MongoDB Mode)
app.post('/api/products/adjust-stock', async (req, res) => {
    try {
        const { itemId, delta, type, notes, userId, userName, branchId, businessDate } = req.body;
        if (!itemId || delta === undefined) {
            return res.status(400).json({ success: false, error: 'itemId and delta are required' });
        }

        const product = await Product.findOne({ id: itemId });
        if (!product) {
            return res.status(404).json({ success: false, error: 'Product not found' });
        }

        const prevStock = product.inventoryConfig?.currentStock || 0;
        const newStock = Math.max(0, prevStock + delta);
        const isNowAvailable = newStock > 0;

        await Product.updateOne({ id: itemId }, {
            $set: {
                isAvailable: isNowAvailable,
                'inventoryConfig.currentStock': newStock,
                isSynced: false,
                lastUpdated: new Date()
            }
        });

        const historyId = `hist_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        await InventoryHistory.create({
            id: historyId,
            itemId: itemId,
            itemName: `${product.title} (Direct Stock)`,
            type: type || (delta > 0 ? 'add' : 'deduct'),
            quantity: delta,
            previousQuantity: prevStock,
            newQuantity: newStock,
            trackingMode: 'stock',
            itemCategory: 'menu_item',
            branchId: branchId || 'all',
            userId: userId || 'Admin',
            userName: userName || 'Admin',
            notes: notes || 'Manual Stock Adjustment',
            businessDate: businessDate || new Date().toISOString().split('T')[0],
            timestamp: new Date(),
            isSynced: false,
            lastUpdated: new Date()
        });

        console.log(`✅ [PRODUCT ADJUST] ${product.title}: ${prevStock} → ${newStock}`);
        res.json({ success: true, newStock });
    } catch (error) {
        console.error('❌ [PRODUCT ADJUST] Error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Webhook for incoming phone call detection
function formatPhoneToLocal(phone) {
    let clean = phone.replace(/[\s-+]/g, '');
    if (clean.startsWith('92')) {
        clean = '0' + clean.slice(2);
    } else if (clean.length === 10 && !clean.startsWith('0')) {
        clean = '0' + clean;
    }
    return clean;
}

app.post('/api/incoming-call', async (req, res) => {
    let { phone, name, terminalToken } = req.body;
    if (!phone) {
        phone = req.query.phone;
    }
    if (!name) {
        name = req.query.name;
    }
    if (!terminalToken) {
        terminalToken = req.query.terminalToken || req.query.terminal_token || req.body.terminal_token;
    }
    if (!phone) {
        return res.status(400).json({ success: false, error: 'phone number is required' });
    }

    const cleanPhone = formatPhoneToLocal(phone);
    console.log(`📞 [Incoming Call Webhook] Phone: ${cleanPhone} (raw: ${phone}), Name: ${name || 'None'}, Token: ${terminalToken || 'None'}`);

    try {
        // Query Customer in local MongoDB using normalized phone
        const customer = await Customer.findOne({
            phone: cleanPhone
        });

        const callData = JSON.stringify({
            type: 'incoming-call',
            phone: cleanPhone,
            customerExists: !!customer,
            customerName: customer ? customer.name : (name || 'New Customer'),
            customer: customer || null,
            terminalToken: terminalToken || null,
            timestamp: Date.now()
        });

        // Broadcast via SSE to all connected clients
        console.log(`[SSE] Broadcasting incoming call to ${sseClients.size} clients`);
        for (const client of sseClients) {
            try {
                client.write(`data: ${callData}\n\n`);
                if (typeof client.flush === 'function') client.flush();
            } catch (e) {
                console.error('[SSE] Failed to write incoming call event to client, removing:', e.message);
                sseClients.delete(client);
            }
        }

        res.json({ success: true, customerExists: !!customer, customerName: customer ? customer.name : 'New Customer' });
    } catch (err) {
        console.error('❌ [Incoming Call Error]', err.message);
        res.status(500).json({ success: false, error: err.message });
    }
});

// Also support GET for simple webhooks
app.get('/api/incoming-call', async (req, res) => {
    let { phone } = req.query;
    if (!phone) {
        return res.status(400).json({ success: false, error: 'phone number is required' });
    }

    const cleanPhone = formatPhoneToLocal(phone);
    console.log(`📞 [Incoming Call Webhook GET] Phone: ${cleanPhone} (raw: ${phone})`);

    try {
        const customer = await Customer.findOne({
            phone: cleanPhone
        });

        const callData = JSON.stringify({
            type: 'incoming-call',
            phone: cleanPhone,
            customerExists: !!customer,
            customerName: customer ? customer.name : 'New Customer',
            customer: customer || null,
            timestamp: Date.now()
        });

        for (const client of sseClients) {
            try {
                client.write(`data: ${callData}\n\n`);
                if (typeof client.flush === 'function') client.flush();
            } catch (e) {
                sseClients.delete(client);
            }
        }

        res.json({ success: true, customerExists: !!customer, customerName: customer ? customer.name : 'New Customer' });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// SSE endpoint to broadcast real-time sync needs to the client watchers
app.get('/api/sync/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('x-no-compression', 'true');
    res.flushHeaders(); // Establish connection immediately

    sseClients.add(res);
    console.log(`[SSE] Client connected. Total clients: ${sseClients.size}`);

    // Send handshake keepalive
    res.write(`data: ${JSON.stringify({ type: 'handshake', timestamp: Date.now() })}\n\n`);
    if (typeof res.flush === 'function') res.flush();

    req.on('close', () => {
        sseClients.delete(res);
        console.log(`[SSE] Client disconnected. Total clients: ${sseClients.size}`);
    });
});

// 2.1 Get Sync Queue for Frontend Client-Side Upload
app.get('/api/sync/queue', async (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 100;
        const branchId = req.query.branchId;
        const type = req.query.type;
        const queue = [];

        // Define all models and their Firestore entity type mapping
        const syncModels = [
            { model: DeletionLog, type: 'deletions' },
            { model: Order, type: 'orders' },
            { model: Inventory, type: 'inventory' },
            { model: InventoryHistory, type: 'inventory_history' },
            { model: Product, type: 'products' },
            { model: Category, type: 'categories' },
            { model: Deal, type: 'deals' },
            { model: Table, type: 'tables' },
            { model: Expense, type: 'expenses' },
            { model: Supplier, type: 'suppliers' },
            { model: SupplierTransaction, type: 'supplier_transactions' },
            { model: Admin, type: 'admins' },
            { model: StaffAttendance, type: 'staff_attendance' },
            { model: FinanceAccount, type: 'finance_accounts' },
            { model: FinanceTransaction, type: 'finance_transactions' },
            { model: Shift, type: 'shifts' },
            { model: CashSettlement, type: 'cash_settlements' },
            { model: WalletLog, type: 'wallet_logs' },
            { model: Customer, type: 'customers' },
            { model: DeliveryPartner, type: 'delivery-partners' },
            { model: ReceiptSetting, type: 'receiptSettings' },
            { model: Branch, type: 'branches' },
            { model: Coupon, type: 'coupons' },
            { model: KitchenSection, type: 'kitchen_sections' },
            { model: LedgerSettlement, type: 'ledger_settlements' },
            { model: ClientConfig, type: 'clientConfigs' },
            { model: RestaurantSetting, type: 'restaurantSettings' },
            { model: SecurityConfig, type: 'securityConfigs' },
            { model: AnalyticsVault, type: 'analytics_vault' }
        ];

        const modelsToProcess = type
            ? syncModels.filter(item => item.type === type)
            : syncModels;

        for (const item of modelsToProcess) {
            if (queue.length >= limit) break;
            const remainingLimit = limit - queue.length;
            
            let query = { isSynced: false };
            // Apply branch filter if relevant to the model and branchId is provided
            if (branchId && branchId !== 'all' && ['Order', 'Inventory', 'InventoryHistory', 'Expense', 'Supplier', 'StaffAttendance', 'FinanceAccount', 'FinanceTransaction', 'Shift', 'Table'].includes(item.model.modelName)) {
                query.branchId = branchId;
            }

            const docs = await item.model.find(query).limit(remainingLimit);
            
            for (const doc of docs) {
                const docObj = doc.toObject();
                const entityId = docObj.id || docObj._id.toString();
                
                if (item.type === 'deletions') {
                    queue.push({
                        _id: docObj._id.toString(),
                        entityId: docObj.itemId,
                        entityType: 'deletions',
                        data: {
                            itemId: docObj.itemId,
                            collectionName: docObj.collectionName
                        }
                    });
                } else {
                    delete docObj._id;
                    delete docObj.__v;
                    delete docObj.isSynced;
                    
                    queue.push({
                        _id: doc._id.toString(), // Internal mongo _id to refer back to for done-batch
                        entityId: entityId,
                        entityType: item.type,
                        data: docObj
                    });
                }
            }
        }

        res.json({ success: true, queue });
    } catch (error) {
        console.error('❌ [SYNC QUEUE] Error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.1b Mark Unsynced Queue Items as Done
app.post('/api/sync/done-batch', async (req, res) => {
    try {
        const { syncIds } = req.body;
        if (!syncIds || !Array.isArray(syncIds)) {
            return res.status(400).json({ success: false, error: 'syncIds array is required' });
        }

        const syncModels = [
            DeletionLog, Order, Inventory, InventoryHistory, Product, Category, Deal, Table, 
            Expense, Supplier, SupplierTransaction, Admin, StaffAttendance, FinanceAccount, 
            FinanceTransaction, Shift, CashSettlement, WalletLog, Customer, DeliveryPartner, 
            ReceiptSetting, Branch, Coupon, KitchenSection, LedgerSettlement, ClientConfig, 
            RestaurantSetting, SecurityConfig, AnalyticsVault
        ];

        let updatedCount = 0;
        for (const model of syncModels) {
            const result = await model.updateMany(
                { _id: { $in: syncIds }, isSynced: false },
                { $set: { isSynced: true, lastUpdated: new Date() } }
            );
            updatedCount += result.modifiedCount;
        }

        console.log(`✅ [SYNC DONE-BATCH] Marked ${updatedCount} items as synced.`);
        res.json({ success: true, count: updatedCount });
    } catch (error) {
        console.error('❌ [SYNC DONE-BATCH] Error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.1c Get Storage & Sync Status for POS Settings Dashboard
app.get('/api/sync/status', async (req, res) => {
    try {
        const branchId = req.query.branchId;

        const syncModels = [
            { model: Order, name: 'orders' },
            { model: Inventory, name: 'inventory' },
            { model: InventoryHistory, name: 'inventory_history' },
            { model: Product, name: 'products' },
            { model: Category, name: 'categories' },
            { model: Deal, name: 'deals' },
            { model: Table, name: 'tables' },
            { model: Expense, name: 'expenses' },
            { model: Supplier, name: 'suppliers' },
            { model: SupplierTransaction, name: 'supplier_transactions' },
            { model: Admin, name: 'admins' },
            { model: StaffAttendance, name: 'staff_attendance' },
            { model: FinanceAccount, name: 'finance_accounts' },
            { model: FinanceTransaction, name: 'finance_transactions' },
            { model: Shift, name: 'shifts' },
            { model: CashSettlement, name: 'cash_settlements' },
            { model: WalletLog, name: 'wallet_logs' },
            { model: Customer, name: 'customers' },
            { model: DeliveryPartner, name: 'delivery-partners' },
            { model: ReceiptSetting, name: 'receiptSettings' },
            { model: Branch, name: 'branches' },
            { model: Coupon, name: 'coupons' },
            { model: KitchenSection, name: 'kitchen_sections' },
            { model: LedgerSettlement, name: 'ledger_settlements' },
            { model: ClientConfig, name: 'clientConfigs' },
            { model: RestaurantSetting, name: 'restaurantSettings' },
            { model: SecurityConfig, name: 'securityConfigs' },
            { model: AnalyticsVault, name: 'analytics_vault' }
        ];

        let localOrders = 0;
        let syncedOrders = 0;
        let pendingSync = 0;
        const collections = [];

        for (const item of syncModels) {
            let totalQuery = {};
            let syncedQuery = { isSynced: true };
            let pendingQuery = { isSynced: false };

            if (branchId && branchId !== 'all' && ['Order', 'Inventory', 'InventoryHistory', 'Expense', 'Supplier', 'StaffAttendance', 'FinanceAccount', 'FinanceTransaction', 'Shift', 'Table'].includes(item.model.modelName)) {
                totalQuery.branchId = branchId;
                syncedQuery.branchId = branchId;
                pendingQuery.branchId = branchId;
            }

            const total = await item.model.countDocuments(totalQuery);
            const synced = await item.model.countDocuments(syncedQuery);
            const pending = await item.model.countDocuments(pendingQuery);

            if (item.name === 'orders') {
                localOrders = total;
                syncedOrders = synced;
            }
            pendingSync += pending;

            collections.push({
                name: item.name,
                modelName: item.model.modelName,
                total,
                synced,
                pending
            });
        }

        // Add pending deletions to pendingSync and collections list
        const pendingDeletions = await DeletionLog.countDocuments({ isSynced: false });
        pendingSync += pendingDeletions;

        collections.push({
            name: 'deletions',
            modelName: 'DeletionLog',
            total: pendingDeletions,
            synced: 0,
            pending: pendingDeletions
        });

        res.json({
            success: true,
            localOrders,
            syncedOrders,
            pendingSync,
            collections
        });
    } catch (error) {
        console.error('❌ [SYNC STATUS] Error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.1d Purge Synced Orders from Local Server Storage
app.post('/api/sync/purge', async (req, res) => {
    try {
        const { branchId } = req.query;
        let query = { isSynced: true };
        if (branchId && branchId !== 'all') {
            query.branchId = branchId;
        }

        const result = await Order.deleteMany(query);
        console.log(`🧹 [PURGE] Purged ${result.deletedCount} synced orders from local MongoDB.`);
        res.json({ success: true, count: result.deletedCount });
    } catch (error) {
        console.error('❌ [PURGE] Error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.2 Mass Sync Inventory from Cloud
app.post('/api/sync/inventory', async (req, res) => {
    try {
        const { items } = req.body;
        if (!items || items.length === 0) {
            return res.json({ success: true, count: 0 });
        }
        const ops = items.map(item => {
            const { _id, ...data } = item;
            return {
                updateOne: {
                    filter: { id: item.id },
                    update: { $set: { ...data, isSynced: true } },
                    upsert: true
                }
            };
        });
        await Inventory.bulkWrite(ops);
        res.json({ success: true, count: items.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.3 Mass Sync History from Cloud
app.post('/api/sync/history', async (req, res) => {
    try {
        const { logs } = req.body;
        if (!logs || logs.length === 0) {
            return res.json({ success: true, count: 0 });
        }
        const ops = logs.map(log => {
            const { _id, ...data } = log;
            return {
                updateOne: {
                    filter: { id: log.id },
                    update: { $set: { ...data, isSynced: true } },
                    upsert: true
                }
            };
        });
        await InventoryHistory.bulkWrite(ops);
        res.json({ success: true, count: logs.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Helper to merge cloud product updates with local inventory state
function mergeProductInventoryState(incoming, existing) {
    if (!existing) return { product: incoming, changed: false };
    
    let changed = false;
    
    // Top-level product
    const localMode = existing.inventoryConfig?.mode || 'none';
    if (localMode !== 'none') {
        if (incoming.inventoryConfig && incoming.inventoryConfig.currentStock !== existing.inventoryConfig.currentStock) {
            incoming.inventoryConfig.currentStock = existing.inventoryConfig.currentStock;
            changed = true;
        }
        if (incoming.isAvailable !== existing.isAvailable) {
            incoming.isAvailable = existing.isAvailable;
            changed = true;
        }
    }
    
    // Variants
    if (incoming.variants && existing.variants) {
        incoming.variants = incoming.variants.map(v => {
            const existingVar = existing.variants.find(ev => ev.id === v.id);
            if (existingVar) {
                const varMode = existingVar.inventoryConfig?.mode || 'none';
                if (varMode !== 'none') {
                    if (v.inventoryConfig && v.inventoryConfig.currentStock !== existingVar.inventoryConfig.currentStock) {
                        v.inventoryConfig.currentStock = existingVar.inventoryConfig.currentStock;
                        changed = true;
                    }
                    if (v.isAvailable !== existingVar.isAvailable) {
                        v.isAvailable = existingVar.isAvailable;
                        changed = true;
                    }
                }
            }
            return v;
        });
    }
    
    return { product: incoming, changed };
}

// 2.4 Mass Sync Products from Cloud
app.post('/api/sync/products', async (req, res) => {
    try {
        const { products } = req.body;
        if (!products || products.length === 0) {
            return res.json({ success: true, count: 0 });
        }
        const existingProducts = await Product.find({ id: { $in: products.map(p => p.id) } });
        const existingMap = new Map(existingProducts.map(p => [p.id, p]));

        const ops = products.map(p => {
            const { _id, ...data } = p;
            const existing = existingMap.get(p.id);
            const { product: mergedData, changed } = mergeProductInventoryState(data, existing);
            return {
                updateOne: {
                    filter: { id: p.id },
                    update: { $set: { ...mergedData, isSynced: !changed } },
                    upsert: true
                }
            };
        });
        await Product.bulkWrite(ops);
        console.log(`🍔 Synced ${products.length} products`);
        res.json({ success: true, count: products.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// --- MENU SYNC ENDPOINTS ---

// 2.4.1 Batch Menu Sync (Consolidated)
app.post('/api/sync/menu', async (req, res) => {
    try {
        const { products, categories, deals, tables } = req.body;
        const results = { products: 0, categories: 0, deals: 0, tables: 0 };

        // 1. Sync Products
        if (products && products.length > 0) {
            const existingProducts = await Product.find({ id: { $in: products.map(p => p.id) } });
            const existingMap = new Map(existingProducts.map(p => [p.id, p]));

            const productOps = products.map(p => {
                const { _id, ...data } = p;
                const existing = existingMap.get(p.id);
                const { product: mergedData, changed } = mergeProductInventoryState(data, existing);
                return {
                    updateOne: {
                        filter: { id: p.id },
                        update: { $set: { ...mergedData, isSynced: !changed } },
                        upsert: true
                    }
                };
            });
            await Product.bulkWrite(productOps);
            results.products = products.length;
        }

        // 2. Sync Categories
        if (categories && categories.length > 0) {
            const categoryOps = categories.map(c => {
                const { _id, ...data } = c;
                return {
                    updateOne: {
                        filter: { id: c.id },
                        update: { $set: { ...data, isSynced: true } },
                        upsert: true
                    }
                };
            });
            await Category.bulkWrite(categoryOps);
            results.categories = categories.length;
        }

        // 3. Sync Deals
        if (deals && deals.length > 0) {
            const dealOps = deals.map(d => {
                const { _id, ...data } = d;
                return {
                    updateOne: {
                        filter: { id: d.id },
                        update: { $set: { ...data, isSynced: true } },
                        upsert: true
                    }
                };
            });
            await Deal.bulkWrite(dealOps);
            results.deals = deals.length;
        }

        // 4. Sync Tables
        if (tables && tables.length > 0) {
            const tableOps = tables.map(t => {
                const { _id, ...data } = t;
                return {
                    updateOne: {
                        filter: { id: t.id },
                        update: { $set: { ...data, isSynced: true } },
                        upsert: true
                    }
                };
            });
            await Table.bulkWrite(tableOps);
            results.tables = tables.length;
        }

        console.log(`📑 Menu Sync Complete: ${results.products} products, ${results.categories} categories, ${results.deals} deals, ${results.tables} tables`);
        res.json({ success: true, results });
    } catch (error) {
        console.error('❌ Menu Sync Error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.5 Mass Sync Categories from Cloud
app.post('/api/sync/categories', async (req, res) => {
    try {
        const { categories } = req.body;
        if (!categories || categories.length === 0) {
            return res.json({ success: true, count: 0 });
        }
        const ops = categories.map(c => {
            const { _id, ...data } = c;
            return {
                updateOne: {
                    filter: { id: c.id },
                    update: { $set: { ...data, isSynced: true } },
                    upsert: true
                }
            };
        });
        await Category.bulkWrite(ops);
        console.log(`📋 Synced ${categories.length} categories`);
        res.json({ success: true, count: categories.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.6 Mass Sync Deals from Cloud
app.post('/api/sync/deals', async (req, res) => {
    try {
        const { deals } = req.body;
        if (!deals || deals.length === 0) {
            return res.json({ success: true, count: 0 });
        }
        const ops = deals.map(d => {
            const { _id, ...data } = d;
            return {
                updateOne: {
                    filter: { id: d.id },
                    update: { $set: { ...data, isSynced: true } },
                    upsert: true
                }
            };
        });
        await Deal.bulkWrite(ops);
        console.log(`🏷️ Synced ${deals.length} deals`);
        res.json({ success: true, count: deals.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.7 Mass Sync Tables from Cloud
app.post('/api/sync/tables', async (req, res) => {
    try {
        const { tables } = req.body;
        if (!tables || tables.length === 0) {
            return res.json({ success: true, count: 0 });
        }
        // Use Table model (strict: false allows any fields)
        const ops = tables.map(t => {
            const { _id, ...data } = t;
            return {
                updateOne: {
                    filter: { id: t.id },
                    update: { $set: { ...data, isSynced: true } },
                    upsert: true
                }
            };
        });
        const result = await Table.bulkWrite(ops);
        console.log(`🪑 Synced ${tables.length} tables to Local Mongo`, result.upsertedCount ? `(Upserted: ${result.upsertedCount})` : '');
        res.json({ success: true, count: tables.length });
    } catch (error) {
        console.error('❌ Sync Tables Error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.8 Mass Sync Orders from Cloud
app.post('/api/sync/orders', async (req, res) => {
    try {
        const { orders } = req.body;
        if (!orders || orders.length === 0) {
            return res.json({ success: true, count: 0 });
        }
        const ops = orders.map(o => {
            const { _id, ...data } = o;
            return {
                updateOne: {
                    filter: { id: o.id },
                    update: { $set: { ...data, isSynced: true } },
                    upsert: true
                }
            };
        });
        await Order.bulkWrite(ops);
        console.log(`📦 Synced ${orders.length} orders from cloud`);
        res.json({ success: true, count: orders.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.8.1 Mass Sync Expenses from Cloud
app.post('/api/sync/expenses', async (req, res) => {
    try {
        const { expenses } = req.body;
        if (!expenses || expenses.length === 0) return res.json({ success: true, count: 0 });
        const ops = expenses.map(e => {
            const { _id, ...data } = e;
            return {
                updateOne: {
                    filter: { id: e.id },
                    update: { $set: { ...data, isSynced: true } },
                    upsert: true
                }
            };
        });
        await Expense.bulkWrite(ops);
        res.json({ success: true, count: expenses.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.8.2 Mass Sync Suppliers from Cloud
app.post('/api/sync/suppliers', async (req, res) => {
    try {
        const { suppliers } = req.body;
        if (!suppliers || suppliers.length === 0) return res.json({ success: true, count: 0 });
        const ops = suppliers.map(s => {
            const { _id, ...data } = s;
            return {
                updateOne: {
                    filter: { id: s.id },
                    update: { $set: { ...data, isSynced: true } },
                    upsert: true
                }
            };
        });
        await Supplier.bulkWrite(ops);
        res.json({ success: true, count: suppliers.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.8.3 Mass Sync Supplier Transactions from Cloud
app.post('/api/sync/supplier_transactions', async (req, res) => {
    try {
        const { transactions } = req.body;
        if (!transactions || transactions.length === 0) return res.json({ success: true, count: 0 });
        const ops = transactions.map(t => {
            const { _id, ...data } = t;
            return {
                updateOne: {
                    filter: { id: t.id },
                    update: { $set: { ...data, isSynced: true } },
                    upsert: true
                }
            };
        });
        await SupplierTransaction.bulkWrite(ops);
        res.json({ success: true, count: transactions.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.8.4 Mass Sync Admins (Staff) from Cloud
app.post('/api/sync/admins', async (req, res) => {
    try {
        const { admins } = req.body;
        if (!admins || admins.length === 0) return res.json({ success: true, count: 0 });
        const ops = admins.map(a => {
            const { _id, ...data } = a;
            return {
                updateOne: {
                    filter: { id: a.id },
                    update: { $set: { ...data, isSynced: true } },
                    upsert: true
                }
            };
        });
        await Admin.bulkWrite(ops);
        res.json({ success: true, count: admins.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.8.5 Mass Sync Staff Attendance from Cloud
app.post('/api/sync/staff_attendance', async (req, res) => {
    try {
        const { attendance } = req.body;
        if (!attendance || attendance.length === 0) return res.json({ success: true, count: 0 });
        const ops = attendance.map(a => {
            const { _id, ...data } = a;
            return {
                updateOne: {
                    filter: { id: a.id },
                    update: { $set: { ...data, isSynced: true } },
                    upsert: true
                }
            };
        });
        await StaffAttendance.bulkWrite(ops);
        res.json({ success: true, count: attendance.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.8.6 Mass Sync Finance Accounts from Cloud
app.post('/api/sync/finance_accounts', async (req, res) => {
    try {
        const { accounts } = req.body;
        if (!accounts || accounts.length === 0) return res.json({ success: true, count: 0 });
        const ops = accounts.map(a => {
            const { _id, ...data } = a;
            return {
                updateOne: {
                    filter: { id: a.id },
                    update: { $set: { ...data, isSynced: true } },
                    upsert: true
                }
            };
        });
        await FinanceAccount.bulkWrite(ops);
        res.json({ success: true, count: accounts.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.8.7 Mass Sync Finance Transactions from Cloud
app.post('/api/sync/finance_transactions', async (req, res) => {
    try {
        const { transactions } = req.body;
        if (!transactions || transactions.length === 0) return res.json({ success: true, count: 0 });
        const ops = transactions.map(t => {
            const { _id, ...data } = t;
            return {
                updateOne: {
                    filter: { id: t.id },
                    update: { $set: { ...data, isSynced: true } },
                    upsert: true
                }
            };
        });
        await FinanceTransaction.bulkWrite(ops);
        res.json({ success: true, count: transactions.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.8.8 Mass Sync Shifts from Cloud
app.post('/api/sync/shifts', async (req, res) => {
    try {
        const { shifts } = req.body;
        if (!shifts || shifts.length === 0) return res.json({ success: true, count: 0 });
        const ops = shifts.map(s => {
            const { _id, ...data } = s;
            return {
                updateOne: {
                    filter: { id: s.id },
                    update: { $set: { ...data, isSynced: true } },
                    upsert: true
                }
            };
        });
        await Shift.bulkWrite(ops);
        res.json({ success: true, count: shifts.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});
// 2.8.9 Mass Sync Delivery Partners from Cloud
app.post('/api/sync/delivery-partners', async (req, res) => {
    console.log('🔄 [SYNC] Delivery Partners sync request received');
    try {
        const { partners } = req.body;
        if (!partners || partners.length === 0) return res.json({ success: true, count: 0 });
        const ops = partners.map(p => {
            const { _id, ...data } = p;
            return {
                updateOne: {
                    filter: { id: p.id },
                    update: { $set: { ...data, isSynced: true } },
                    upsert: true
                }
            };
        });
        await DeliveryPartner.bulkWrite(ops);
        console.log(`🚚 [SYNC] Success: Synced ${partners.length} delivery partners to Local MongoDB`);
        res.json({ success: true, count: partners.length });
    } catch (error) {
        console.error('❌ Sync Delivery Partners Error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// --- CLIENT CONFIGS & RESTAURANT SETTINGS ---

function sanitizeFirestoreObject(obj) {
  if (!obj || typeof obj !== 'object') return obj;

  // If it's a Firestore Timestamp representation: { seconds, nanoseconds }
  if (typeof obj.seconds === 'number' && typeof obj.nanoseconds === 'number') {
    return new Date(obj.seconds * 1000 + Math.floor(obj.nanoseconds / 1000000));
  }

  if (Array.isArray(obj)) {
    return obj.map(item => sanitizeFirestoreObject(item));
  }

  const cleaned = {};
  for (const key of Object.keys(obj)) {
    cleaned[key] = sanitizeFirestoreObject(obj[key]);
  }
  return cleaned;
}

app.post('/api/sync/client_configs', async (req, res) => {
    console.log('🔄 [SYNC] Client Configs sync request received');
    try {
        const { configs } = req.body;
        if (!configs || configs.length === 0) return res.json({ success: true, count: 0 });
        const ops = configs.map(c => {
            const cleanC = sanitizeFirestoreObject(c);
            const { _id, __v, ...data } = cleanC;
            return {
                updateOne: {
                    filter: { id: c.id },
                    update: { $set: { ...data, isSynced: true } },
                    upsert: true
                }
            };
        });
        await ClientConfig.bulkWrite(ops);
        console.log(`⚙️ [SYNC] Success: Synced ${configs.length} client configs to Local MongoDB`);
        res.json({ success: true, count: configs.length });
    } catch (error) {
        console.error('❌ Sync Client Configs Error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/client_configs', async (req, res) => {
    try {
        const configs = await ClientConfig.find();
        res.json({ success: true, data: configs });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/client_configs', async (req, res) => {
    try {
        const newConfig = new ClientConfig({ ...req.body, id: req.body.id || `config_${Date.now()}`, isSynced: false });
        await newConfig.save();
        res.json({ success: true, data: newConfig });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.put('/api/client_configs/:id', async (req, res) => {
    try {
        const updated = await ClientConfig.findOneAndUpdate(
            { id: req.params.id },
            { $set: { ...req.body, isSynced: false } },
            { returnDocument: 'after', upsert: true }
        );
        res.json({ success: true, data: updated });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/sync/restaurant_settings', async (req, res) => {
    console.log('🔄 [SYNC] Restaurant Settings sync request received');
    try {
        const { settings } = req.body;
        if (!settings || settings.length === 0) return res.json({ success: true, count: 0 });
        const ops = settings.map(s => {
            const cleanS = sanitizeFirestoreObject(s);
            const { _id, __v, ...data } = cleanS;
            return {
                updateOne: {
                    filter: { id: s.id },
                    update: { $set: { ...data, isSynced: true } },
                    upsert: true
                }
            };
        });
        await RestaurantSetting.bulkWrite(ops);
        console.log(`🏨 [SYNC] Success: Synced ${settings.length} restaurant settings to Local MongoDB`);
        res.json({ success: true, count: settings.length });
    } catch (error) {
        console.error('❌ Sync Restaurant Settings Error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/restaurant_settings', async (req, res) => {
    try {
        const settings = await RestaurantSetting.find();
        res.json({ success: true, data: settings });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/restaurant_settings', async (req, res) => {
    try {
        const newSetting = new RestaurantSetting({ ...req.body, id: req.body.id || `setting_${Date.now()}`, isSynced: false });
        await newSetting.save();
        res.json({ success: true, data: newSetting });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.put('/api/restaurant_settings/:id', async (req, res) => {
    try {
        const { _id, ...bodyData } = req.body;
        const updated = await RestaurantSetting.findOneAndUpdate(
            { id: req.params.id },
            { $set: { ...bodyData, isSynced: false } },
            { new: true, upsert: true }
        );
        res.json({ success: true, data: updated });
    } catch (error) {
        console.error('❌ Error updating RestaurantSetting:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// --- RECEIPT SETTINGS ---

app.post('/api/sync/receipt_settings', async (req, res) => {
    console.log('🔄 [SYNC] Receipt Settings sync request received');
    try {
        const { settings } = req.body;
        if (!settings || settings.length === 0) return res.json({ success: true, count: 0 });
        const ops = settings.map(s => {
            const { _id, ...data } = s;
            return {
                updateOne: {
                    filter: { id: s.id || 'default' },
                    update: { $set: { ...data, isSynced: true } },
                    upsert: true
                }
            };
        });
        await ReceiptSetting.bulkWrite(ops);
        console.log(`🧾 [SYNC] Success: Synced ${settings.length} receipt settings to Local MongoDB`);
        res.json({ success: true, count: settings.length });
    } catch (error) {
        console.error('❌ Sync Receipt Settings Error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/receipt_settings', async (req, res) => {
    try {
        const settings = await ReceiptSetting.find();
        res.json({ success: true, data: settings });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/receipt_settings', async (req, res) => {
    try {
        const { _id, __v, _docId, ...bodyData } = req.body;
        const targetId = bodyData.id || 'default';
        const updated = await ReceiptSetting.findOneAndUpdate(
            { id: targetId },
            { $set: { ...bodyData, id: targetId, isSynced: false, updatedAt: new Date() } },
            { new: true, upsert: true }
        );
        res.json({ success: true, data: updated });
    } catch (error) {
        console.error('❌ Error saving ReceiptSetting:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.put('/api/receipt_settings/:id', async (req, res) => {
    try {
        const { _id, __v, _docId, ...bodyData } = req.body;
        const targetId = (req.params.id && req.params.id !== 'undefined' && req.params.id !== 'null') ? req.params.id : (bodyData.id || 'default');
        const updated = await ReceiptSetting.findOneAndUpdate(
            { id: targetId },
            { $set: { ...bodyData, id: targetId, isSynced: false, updatedAt: new Date() } },
            { new: true, upsert: true }
        );
        res.json({ success: true, data: updated });
    } catch (error) {
        console.error('❌ Error updating ReceiptSetting:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// --- SECURITY CONFIGS ---

app.post('/api/sync/security_configs', async (req, res) => {
    console.log('🔄 [SYNC] Security Configs sync request received');
    try {
        const { configs } = req.body;
        if (!configs || configs.length === 0) return res.json({ success: true, count: 0 });
        const ops = configs.map(c => {
            const { _id, ...data } = c;
            return {
                updateOne: {
                    filter: { id: c.id },
                    update: { $set: { ...data, isSynced: true } },
                    upsert: true
                }
            };
        });
        await SecurityConfig.bulkWrite(ops);
        console.log(`🛡️ [SYNC] Success: Synced ${configs.length} security configs to Local MongoDB`);
        res.json({ success: true, count: configs.length });
    } catch (error) {
        console.error('❌ Sync Security Configs Error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/security_configs', async (req, res) => {
    try {
        const configs = await SecurityConfig.find();
        res.json({ success: true, data: configs });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/security_configs', async (req, res) => {
    try {
        const newConfig = new SecurityConfig({ ...req.body, id: req.body.id || `security_${Date.now()}`, isSynced: false });
        await newConfig.save();
        res.json({ success: true, data: newConfig });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.put('/api/security_configs/:id', async (req, res) => {
    try {
        const updated = await SecurityConfig.findOneAndUpdate(
            { id: req.params.id },
            { $set: { ...req.body, isSynced: false } },
            { returnDocument: 'after', upsert: true }
        );
        res.json({ success: true, data: updated });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// --- ANALYTICS VAULT (SHIFT REPORTS) ---

app.post('/api/sync/analytics_vault', async (req, res) => {
    try {
        const reports = Array.isArray(req.body) ? req.body : (req.body.reports || []);
        if (!Array.isArray(reports)) {
            return res.status(400).json({ success: false, error: 'Data must be an array' });
        }
        const ops = reports.map(item => {
            const { _id, ...data } = item;
            return {
                updateOne: {
                    filter: { id: item.id },
                    update: { $set: { ...data, isSynced: true } },
                    upsert: true
                }
            };
        });
        if (ops.length > 0) {
            await AnalyticsVault.bulkWrite(ops);
        }
        res.json({ success: true, message: `Successfully synced ${reports.length} reports` });
    } catch (error) {
        console.error('❌ Sync Analytics Vault Error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/analytics_vault', async (req, res) => {
    try {
        const { branchId, startDate, endDate, excludeDate } = req.query;
        const query = {};
        
        if (branchId && branchId !== 'all') {
            query.branchId = branchId;
        }
        
        if (startDate || endDate) {
            query['metadata.date'] = {};
            if (startDate) query['metadata.date'].$gte = startDate;
            if (endDate) query['metadata.date'].$lte = endDate + '\uf8ff';
        }
        
        if (excludeDate) {
            if (!query['metadata.date']) query['metadata.date'] = {};
            query['metadata.date'].$ne = excludeDate;
        }
        
        const reports = await AnalyticsVault.find(query).sort({ 'metadata.date': -1 });
        res.json({ success: true, data: reports });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/analytics_vault/:id', async (req, res) => {
    try {
        const report = await AnalyticsVault.findOne({ id: req.params.id });
        if (report) {
            res.json({ success: true, data: report });
        } else {
            res.status(404).json({ success: false, message: 'Report not found' });
        }
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/analytics_vault', async (req, res) => {
    try {
        const newReport = new AnalyticsVault({ ...req.body, id: req.body.id || `${Date.now()}`, isSynced: false });
        await newReport.save();
        res.json({ success: true, data: newReport });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.put('/api/analytics_vault/:id', async (req, res) => {
    try {
        const { _id, ...bodyData } = req.body;
        const updated = await AnalyticsVault.findOneAndUpdate(
            { id: req.params.id },
            { $set: { ...bodyData, isSynced: false } },
            { new: true, upsert: true }
        );
        res.json({ success: true, data: updated });
    } catch (error) {
        console.error('❌ Error updating AnalyticsVault:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.delete('/api/analytics_vault/:id', async (req, res) => {
    try {
        const deleted = await AnalyticsVault.findOneAndDelete({ id: req.params.id });
        if (deleted) {
            await DeletionLog.create({ collectionName: 'analytics_vault', itemId: req.params.id, isSynced: false });
            res.json({ success: true, message: 'Report deleted' });
        } else {
            res.status(404).json({ success: false, message: 'Report not found' });
        }
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// --- PHASE 1: BRANCH ROUTES ---

app.get('/api/branches', async (req, res) => {
    try {
        const branches = await Branch.find().sort({ name: 1 });
        res.json({ success: true, data: branches });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/branches/:id', async (req, res) => {
    try {
        const branch = await Branch.findOne({ id: req.params.id });
        if (!branch) return res.status(404).json({ success: false, error: 'Branch not found' });
        res.json({ success: true, data: branch });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});


app.post('/api/branches', async (req, res) => {
    try {
        const data = req.body;
        if (!data.id) data.id = `branch_${Date.now()}`;
        const branch = await Branch.findOneAndUpdate(
            { id: data.id },
            { ...data, isSynced: false, updatedAt: new Date() },
            { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
        );
        console.log(`🏢 Branch Created: ${branch.name} (ID: ${branch.id})`);
        res.status(201).json({ success: true, data: branch });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.put('/api/branches/:id', async (req, res) => {
    try {
        const { _id, ...bodyData } = req.body;
        const branch = await Branch.findOneAndUpdate(
            { id: req.params.id },
            { $set: { ...bodyData, isSynced: false, updatedAt: new Date() } },
            { new: true, upsert: true }
        );
        res.json({ success: true, data: branch });
    } catch (error) {
        console.error('❌ Error updating Branch:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.delete('/api/branches/:id', async (req, res) => {
    try {
        const branch = await Branch.findOneAndDelete({ id: req.params.id });
        if (!branch) return res.status(404).json({ success: false, error: 'Branch not found' });
        await DeletionLog.create({ collectionName: 'branches', itemId: req.params.id, isSynced: false });
        res.json({ success: true, data: branch });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/sync/branches', async (req, res) => {
    try {
        const { branches } = req.body;
        if (!branches || branches.length === 0) return res.json({ success: true, count: 0 });
        const ops = branches.map(b => {
            const cleanB = sanitizeFirestoreObject(b);
            const { _id, __v, ...data } = cleanB;
            return { updateOne: { filter: { id: b.id }, update: { $set: { ...data, isSynced: true } }, upsert: true } };
        });
        await Branch.bulkWrite(ops);
        console.log(`🏢 [SYNC] Synced ${branches.length} branches`);
        res.json({ success: true, count: branches.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/sync/admins', async (req, res) => {
    try {
        const { admins } = req.body;
        if (!admins || admins.length === 0) return res.json({ success: true, count: 0 });
        const ops = admins.map(a => {
            const cleanA = sanitizeFirestoreObject(a);
            const { _id, __v, ...data } = cleanA;
            return { updateOne: { filter: { id: a.id }, update: { $set: { ...data, isSynced: true } }, upsert: true } };
        });
        await Admin.bulkWrite(ops);
        console.log(`👨‍💼 [SYNC] Synced ${admins.length} admins`);
        res.json({ success: true, count: admins.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// --- PHASE 1: COUPON ROUTES ---

app.get('/api/coupons', async (req, res) => {
    try {
        const { branchId } = req.query;
        const query = {};
        if (branchId && branchId !== 'all') {
            query.$or = [
                { branchId: branchId },
                { branchId: 'all' },
                { branchIds: branchId },
                { branchIds: 'all' }
            ];
        }
        const coupons = await Coupon.find(query).sort({ createdAt: -1 });
        res.json({ success: true, data: coupons });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/coupons', async (req, res) => {
    try {
        const data = req.body;
        if (!data.id) data.id = `coupon_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
        const coupon = await Coupon.findOneAndUpdate(
            { id: data.id },
            { ...data, isSynced: false, updatedAt: new Date() },
            { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
        );
        console.log(`🎫 Coupon Created: ${coupon.code} (ID: ${coupon.id})`);
        res.status(201).json({ success: true, data: coupon });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.put('/api/coupons/:id', async (req, res) => {
    try {
        const coupon = await Coupon.findOneAndUpdate(
            { id: req.params.id },
            { ...req.body, isSynced: false, updatedAt: new Date() },
            { returnDocument: 'after' }
        );
        if (!coupon) return res.status(404).json({ success: false, error: 'Coupon not found' });
        res.json({ success: true, data: coupon });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.delete('/api/coupons/:id', async (req, res) => {
    try {
        const coupon = await Coupon.findOneAndDelete({ id: req.params.id });
        if (!coupon) return res.status(404).json({ success: false, error: 'Coupon not found' });
        await DeletionLog.create({ collectionName: 'coupons', itemId: req.params.id, isSynced: false });
        res.json({ success: true, data: coupon });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/sync/coupons', async (req, res) => {
    try {
        const { coupons } = req.body;
        if (!coupons || coupons.length === 0) return res.json({ success: true, count: 0 });
        const ops = coupons.map(c => {
            const { _id, ...data } = c;
            return { updateOne: { filter: { id: c.id }, update: { $set: { ...data, isSynced: true } }, upsert: true } };
        });
        await Coupon.bulkWrite(ops);
        console.log(`🎫 [SYNC] Synced ${coupons.length} coupons`);
        res.json({ success: true, count: coupons.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// --- PHASE 1: KITCHEN SECTION ROUTES ---

app.get('/api/kitchen_sections', async (req, res) => {
    try {
        const sections = await KitchenSection.find().sort({ order: 1 });
        res.json({ success: true, data: sections });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/kitchen_sections', async (req, res) => {
    try {
        const data = req.body;
        if (!data.id) data.id = `ks_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
        const section = await KitchenSection.findOneAndUpdate(
            { id: data.id },
            { ...data, isSynced: false, updatedAt: new Date() },
            { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
        );
        console.log(`👨‍🍳 Kitchen Section Created: ${section.name} (ID: ${section.id})`);
        res.status(201).json({ success: true, data: section });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.put('/api/kitchen_sections/:id', async (req, res) => {
    try {
        const section = await KitchenSection.findOneAndUpdate(
            { id: req.params.id },
            { ...req.body, isSynced: false, updatedAt: new Date() },
            { returnDocument: 'after' }
        );
        if (!section) return res.status(404).json({ success: false, error: 'Kitchen section not found' });
        res.json({ success: true, data: section });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.delete('/api/kitchen_sections/:id', async (req, res) => {
    try {
        const section = await KitchenSection.findOneAndDelete({ id: req.params.id });
        if (!section) return res.status(404).json({ success: false, error: 'Kitchen section not found' });
        await DeletionLog.create({ collectionName: 'kitchen_sections', itemId: req.params.id, isSynced: false });
        res.json({ success: true, data: section });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/sync/kitchen_sections', async (req, res) => {
    try {
        const { sections } = req.body;
        if (!sections || sections.length === 0) return res.json({ success: true, count: 0 });
        const ops = sections.map(s => {
            const { _id, ...data } = s;
            return { updateOne: { filter: { id: s.id }, update: { $set: { ...data, isSynced: true } }, upsert: true } };
        });
        await KitchenSection.bulkWrite(ops);
        console.log(`👨‍🍳 [SYNC] Synced ${sections.length} kitchen sections`);
        res.json({ success: true, count: sections.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/sync/client_configs', async (req, res) => {
    try {
        const { configs } = req.body;
        if (!configs || configs.length === 0) return res.json({ success: true, count: 0 });
        const ops = configs.map(c => {
            const { _id, ...data } = c;
            return { updateOne: { filter: { id: c.id }, update: { $set: { ...data, isSynced: true } }, upsert: true } };
        });
        await ClientConfig.bulkWrite(ops);
        console.log(`⚙️ [SYNC] Synced ${configs.length} client configs`);
        res.json({ success: true, count: configs.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/sync/restaurant_settings', async (req, res) => {
    try {
        const { settings } = req.body;
        if (!settings || settings.length === 0) return res.json({ success: true, count: 0 });
        const ops = settings.map(s => {
            const { _id, ...data } = s;
            return { updateOne: { filter: { id: s.id }, update: { $set: { ...data, isSynced: true } }, upsert: true } };
        });
        await RestaurantSetting.bulkWrite(ops);
        console.log(`🏪 [SYNC] Synced ${settings.length} restaurant settings`);
        res.json({ success: true, count: settings.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/sync/security_configs', async (req, res) => {
    try {
        const { configs } = req.body;
        if (!configs || configs.length === 0) return res.json({ success: true, count: 0 });
        const ops = configs.map(c => {
            const { _id, ...data } = c;
            return { updateOne: { filter: { id: c.id }, update: { $set: { ...data, isSynced: true } }, upsert: true } };
        });
        await SecurityConfig.bulkWrite(ops);
        console.log(`🔒 [SYNC] Synced ${configs.length} security configs`);
        res.json({ success: true, count: configs.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});


// --- DELIVERY PARTNER CRUD ---

app.get('/api/delivery-partners', async (req, res) => {
    try {
        const { scope } = req.query;
        const query = {};
        if (scope && scope !== 'global' && scope !== 'all') {
            query.scope = scope;
        }
        const partners = await DeliveryPartner.find(query).sort({ name: 1 });
        res.json({ success: true, data: partners });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/delivery-partners', async (req, res) => {
    try {
        const data = req.body;
        if (!data.id) {
            data.id = `dp_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        }
        const partner = await DeliveryPartner.findOneAndUpdate(
            { id: data.id },
            { ...data, isSynced: false, lastUpdated: new Date() },
            { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
        );
        console.log(`🚚 Delivery Partner Created/Updated: ${partner.name} (ID: ${partner.id})`);
        res.status(201).json({ success: true, data: partner });
    } catch (error) {
        console.error('❌ Delivery Partner Save Error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.patch('/api/delivery-partners/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const data = req.body;
        const partner = await DeliveryPartner.findOneAndUpdate(
            { id },
            { ...data, isSynced: false, lastUpdated: new Date() },
            { returnDocument: 'after' }
        );
        if (!partner) return res.status(404).json({ success: false, error: 'Partner not found' });
        console.log(`✏️ Delivery Partner Updated: ${partner.name} (ID: ${partner.id})`);
        res.json({ success: true, data: partner });
    } catch (error) {
        console.error('❌ Delivery Partner Update Error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.delete('/api/delivery-partners/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const partner = await DeliveryPartner.findOneAndDelete({ id });
        if (!partner) return res.status(404).json({ success: false, error: 'Partner not found' });

        // Add to DeletionLog for cloud sync
        await DeletionLog.create({
            itemId: id,
            collectionName: 'delivery_partners',
            deletedAt: new Date(),
            isSynced: false
        });

        console.log(`🗑️ Delivery Partner Deleted & Logged: ${partner.name} (ID: ${partner.id})`);
        res.json({ success: true, data: partner });
    } catch (error) {
        console.error('❌ Delivery Partner Delete Error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});


// --- GET ENDPOINTS for Menu Data ---

app.get('/api/categories', async (_req, res) => {
    try {
        const categories = await Category.find().sort({ order: 1 });
        res.json({ success: true, data: categories });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/deals', async (_req, res) => {
    try {
        const deals = await Deal.find().sort({ createdAt: -1 });
        res.json({ success: true, data: deals });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/tables', async (_req, res) => {
    try {
        const tables = await Table.find().sort({ number: 1 });
        res.json({ success: true, data: tables });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/products', async (_req, res) => {
    try {
        const products = await Product.find().sort({ category: 1 });
        res.json({ success: true, data: products });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.9 Product CRUD
app.post('/api/products', async (req, res) => {
    try {
        const data = req.body;
        if (!data.id) {
            data.id = `prod_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        }
        const product = await Product.findOneAndUpdate(
            { id: data.id },
            { ...data, isSynced: false, lastUpdated: new Date() },
            { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
        );
        console.log(`🍔 Product Created/Updated: ${product.title} (ID: ${product.id})`);
        res.status(201).json({ success: true, data: product });
    } catch (error) {
        console.error('❌ Product Save Error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.put('/api/products/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const data = req.body;
        const product = await Product.findOneAndUpdate(
            { id },
            { ...data, isSynced: false, lastUpdated: new Date() },
            { returnDocument: 'after' }
        );
        if (!product) return res.status(404).json({ success: false, error: 'Product not found' });
        console.log(`✏️ Product Updated: ${product.title} (ID: ${product.id})`);
        res.json({ success: true, data: product });
    } catch (error) {
        console.error('❌ Product Update Error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.delete('/api/products/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const product = await Product.findOneAndDelete({ id });
        if (!product) return res.status(404).json({ success: false, error: 'Product not found' });
        console.log(`🗑️ Product Deleted: ${product.title} (ID: ${product.id})`);
        
        // Log deletion for sync engine
        await DeletionLog.create({ itemId: id, collectionName: 'products' });

        res.json({ success: true, data: product });
    } catch (error) {
        console.error('❌ Product Delete Error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.10 Category CRUD
app.post('/api/categories', async (req, res) => {
    try {
        const data = req.body;
        if (!data.id) {
            data.id = `cat_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        }
        const category = await Category.findOneAndUpdate(
            { id: data.id },
            { ...data, isSynced: false, lastUpdated: new Date() },
            { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
        );
        console.log(`📋 Category Created/Updated: ${category.label} (ID: ${category.id})`);
        res.status(201).json({ success: true, data: category });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.put('/api/categories/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const category = await Category.findOneAndUpdate(
            { id },
            { ...req.body, isSynced: false, lastUpdated: new Date() },
            { returnDocument: 'after' }
        );
        if (!category) return res.status(404).json({ success: false, error: 'Category not found' });
        res.json({ success: true, data: category });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.delete('/api/categories/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const category = await Category.findOneAndDelete({ id });
        if (!category) return res.status(404).json({ success: false, error: 'Category not found' });
        
        // Log deletion for sync engine
        await DeletionLog.create({ itemId: id, collectionName: 'categories' });

        res.json({ success: true, data: category });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.11 Deal CRUD
app.post('/api/deals', async (req, res) => {
    try {
        const data = req.body;
        if (!data.id) {
            data.id = `deal_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        }
        const deal = await Deal.findOneAndUpdate(
            { id: data.id },
            { ...data, isSynced: false, lastUpdated: new Date() },
            { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
        );
        res.status(201).json({ success: true, data: deal });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.put('/api/deals/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const deal = await Deal.findOneAndUpdate(
            { id },
            { ...req.body, isSynced: false, lastUpdated: new Date() },
            { returnDocument: 'after' }
        );
        if (!deal) return res.status(404).json({ success: false, error: 'Deal not found' });
        res.json({ success: true, data: deal });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.delete('/api/deals/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const deal = await Deal.findOneAndDelete({ id });
        if (!deal) return res.status(404).json({ success: false, error: 'Deal not found' });
        
        // Log deletion for sync engine
        await DeletionLog.create({ itemId: id, collectionName: 'deals' });

        res.json({ success: true, data: deal });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.12 Table CRUD
app.post('/api/tables', async (req, res) => {
    try {
        const data = req.body;
        if (!data.id) {
            data.id = `table_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        }
        const table = await Table.findOneAndUpdate(
            { id: data.id },
            { ...data, isSynced: false, lastUpdated: new Date() },
            { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
        );
        res.status(201).json({ success: true, data: table });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.put('/api/tables/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const table = await Table.findOneAndUpdate(
            { id },
            { ...req.body, isSynced: false, lastUpdated: new Date() },
            { returnDocument: 'after' }
        );
        if (!table) return res.status(404).json({ success: false, error: 'Table not found' });
        res.json({ success: true, data: table });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.delete('/api/tables/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const table = await Table.findOneAndDelete({ id });
        if (!table) return res.status(404).json({ success: false, error: 'Table not found' });
        
        // Log deletion for sync engine
        await DeletionLog.create({ itemId: id, collectionName: 'tables' });

        res.json({ success: true, data: table });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.13 Expense Management
app.get('/api/expenses', async (req, res) => {
    try {
        const { branchId } = req.query;
        const query = {};
        if (branchId && branchId !== 'all') {
            query.branchId = branchId;
        }
        const expenses = await Expense.find(query).sort({ date: -1 });
        res.json({ success: true, data: expenses });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/expenses', async (req, res) => {
    try {
        const data = req.body;
        if (!data.id) {
            data.id = `exp_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        }

        // Side-effects logic (mirroring Expenses.tsx)
        if (data.linkedInventoryId && data.unitsBought > 0) {
            const invItem = await Inventory.findOne({ id: data.linkedInventoryId });
            if (invItem) {
                const prevQty = invItem.quantity || 0;
                invItem.quantity = prevQty + Number(data.unitsBought);
                invItem.unitCost = Number(data.unitPrice);
                invItem.isSynced = false;
                invItem.lastUpdated = new Date();
                await invItem.save();

                // Log history
                await InventoryHistory.create({
                    id: `log_exp_${Date.now()}_${data.linkedInventoryId}`,
                    itemId: data.linkedInventoryId,
                    itemName: invItem.name,
                    type: 'addition',
                    quantity: Number(data.unitsBought),
                    previousQuantity: prevQty,
                    newQuantity: invItem.quantity,
                    reason: `Expense: ${data.title}`,
                    branchId: data.branchId,
                    isSynced: false
                });
            }
        }

        if (data.linkedSupplierId) {
            const supplier = await Supplier.findOne({ id: data.linkedSupplierId });
            if (supplier) {
                const currentBal = supplier.currentBalance || 0;
                const val = Number(data.amount);
                let newBal = currentBal;
                let txAmount = val;
                let txDesc = `Expense: ${data.title}`;

                if (data.supplierTransactionType === 'BILL') {
                    newBal = currentBal + val;
                } else if (data.supplierTransactionType === 'PAYMENT') {
                    newBal = currentBal - val;
                } else if (data.supplierTransactionType === 'PARTIAL') {
                    const unpaid = val - Number(data.paidAmount || 0);
                    newBal = currentBal + unpaid;
                    txAmount = unpaid;
                    txDesc += ` (Partial: Paid ${data.paidAmount})`;
                } else if (data.supplierTransactionType === 'PAID') {
                    txDesc += ` (Paid In Full)`;
                }

                supplier.currentBalance = newBal;
                supplier.isSynced = false;
                supplier.lastUpdated = new Date();
                await supplier.save();

                // Create Transaction
                await SupplierTransaction.create({
                    id: `tx_exp_${Date.now()}`,
                    supplierId: data.linkedSupplierId,
                    type: data.supplierTransactionType,
                    amount: txAmount,
                    description: txDesc,
                    date: new Date(),
                    isSynced: false
                });
            }
        }

        const expense = await Expense.findOneAndUpdate(
            { id: data.id },
            { ...data, isSynced: false, lastUpdated: new Date() },
            { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
        );
        res.status(201).json({ success: true, data: expense });
    } catch (error) {
        console.error('❌ Expense Create Error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.put('/api/expenses/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const expense = await Expense.findOneAndUpdate(
            { id },
            { ...req.body, isSynced: false, lastUpdated: new Date() },
            { returnDocument: 'after' }
        );
        if (!expense) return res.status(404).json({ success: false, error: 'Expense not found' });
        res.json({ success: true, data: expense });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.delete('/api/expenses/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const expense = await Expense.findOneAndDelete({ id });
        if (!expense) return res.status(404).json({ success: false, error: 'Expense not found' });
        
        await DeletionLog.create({ itemId: id, collectionName: 'expenses' });
        res.json({ success: true, data: expense });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.14 Supplier Management
app.get('/api/suppliers', async (req, res) => {
    try {
        const { branchId } = req.query;
        const query = {};
        if (branchId && branchId !== 'all') {
            query.$or = [
                { branchId: branchId },
                { branchId: 'all' },
                { branchIds: branchId },
                { branchIds: 'all' }
            ];
        }
        const suppliers = await Supplier.find(query).sort({ name: 1 });
        res.json({ success: true, data: suppliers });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/suppliers/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const supplier = await Supplier.findOne({ id });
        if (!supplier) return res.status(404).json({ success: false, error: 'Supplier not found' });
        res.json({ success: true, data: supplier });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.15 Admin Management
app.get('/api/admins', async (req, res) => {
    try {
        const { branchId } = req.query;
        const query = {};
        if (branchId && branchId !== 'all') {
            query.$or = [
                { branchId: branchId },
                { branchId: 'all' },
                { branchIds: branchId },
                { branchIds: 'all' }
            ];
        }
        const admins = await Admin.find(query);
        res.json({ success: true, data: admins });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/suppliers', async (req, res) => {
    try {
        const data = req.body;
        if (!data.id) {
            data.id = `sup_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        }
        const supplier = await Supplier.findOneAndUpdate(
            { id: data.id },
            { ...data, isSynced: false, lastUpdated: new Date() },
            { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
        );
        res.status(201).json({ success: true, data: supplier });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.put('/api/suppliers/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const data = req.body;
        const supplier = await Supplier.findOneAndUpdate(
            { id },
            { ...data, isSynced: false, lastUpdated: new Date() },
            { returnDocument: 'after' }
        );
        if (!supplier) return res.status(404).json({ success: false, error: 'Supplier not found' });
        console.log(`✏️ Supplier Updated: ${supplier.name} (ID: ${supplier.id})`);
        res.json({ success: true, data: supplier });
    } catch (error) {
        console.error('❌ Supplier Update Error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.delete('/api/suppliers/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const supplier = await Supplier.findOneAndDelete({ id });
        if (!supplier) return res.status(404).json({ success: false, error: 'Supplier not found' });
        console.log(`🗑️ Supplier Deleted: ${supplier.name} (ID: ${supplier.id})`);
        
        // Log deletion for sync engine
        await DeletionLog.create({ itemId: id, collectionName: 'suppliers' });

        res.json({ success: true, data: supplier });
    } catch (error) {
        console.error('❌ Supplier Delete Error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.15 Admin/Staff Management
app.get('/api/admins', async (req, res) => {
    try {
        const { branchId } = req.query;
        const query = {};
        if (branchId && branchId !== 'all') {
            query.$or = [
                { branchId: branchId },
                { branchId: 'all' },
                { branchIds: branchId },
                { branchIds: 'all' }
            ];
        }
        const admins = await Admin.find(query).sort({ displayName: 1 });
        res.json({ success: true, data: admins });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/admins', async (req, res) => {
    try {
        const data = req.body;
        if (!data.id) data.id = data.email || `adm_${Date.now()}`;
        const admin = await Admin.findOneAndUpdate(
            { id: data.id },
            { ...data, isSynced: false, lastUpdated: new Date() },
            { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
        );
        res.status(201).json({ success: true, data: admin });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/admins/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const admin = await Admin.findOne({ $or: [{ id }, { email: { $regex: new RegExp(`^${id}$`, 'i') } }] });
        if (!admin) return res.status(404).json({ success: false, error: 'Admin/Staff not found' });
        res.json({ success: true, data: admin });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.put('/api/admins/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const data = req.body;
        const admin = await Admin.findOneAndUpdate(
            { $or: [{ id }, { email: { $regex: new RegExp(`^${id}$`, 'i') } }] },
            { ...data, isSynced: false, lastUpdated: new Date() },
            { returnDocument: 'after' }
        );
        if (!admin) return res.status(404).json({ success: false, error: 'Admin/Staff not found' });
        res.json({ success: true, data: admin });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.patch('/api/admins/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { walletBalanceIncrement, ...otherData } = req.body;
        
        const update = { ...otherData, isSynced: false, lastUpdated: new Date() };
        
        // Handle atomic increment if provided
        let mongoUpdate = { $set: update };
        if (walletBalanceIncrement !== undefined) {
            mongoUpdate.$inc = { walletBalance: walletBalanceIncrement };
        }

        const admin = await Admin.findOneAndUpdate(
            { $or: [{ id }, { email: { $regex: new RegExp(`^${id}$`, 'i') } }] },
            mongoUpdate,
            { returnDocument: 'after' }
        );
        if (!admin) return res.status(404).json({ success: false, error: 'Admin/Staff not found' });
        res.json({ success: true, data: admin });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.delete('/api/admins/:id', async (req, res) => {
    try {
        const { id } = req.params;
        await Admin.deleteOne({ id });
        await DeletionLog.create({ itemId: id, collectionName: 'admins' });
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.16 Staff Attendance
app.get('/api/staff_attendance', async (req, res) => {
    try {
        const { date, staffEmail, branchId } = req.query;
        const query = {};
        if (date) query.date = date;
        if (staffEmail) query.staffEmail = staffEmail;
        if (branchId && branchId !== 'all') query.branchId = branchId;
        
        const records = await StaffAttendance.find(query);
        res.json({ success: true, data: records });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/staff_attendance', async (req, res) => {
    try {
        const data = req.body;
        if (!data.id) data.id = `${data.staffEmail}_${data.date}`;
        const record = await StaffAttendance.findOneAndUpdate(
            { id: data.id },
            { ...data, isSynced: false, lastUpdated: new Date() },
            { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
        );
        res.status(201).json({ success: true, data: record });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.patch('/api/staff_attendance/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const record = await StaffAttendance.findOneAndUpdate(
            { id },
            { ...req.body, isSynced: false, lastUpdated: new Date() },
            { returnDocument: 'after' }
        );
        if (!record) return res.status(404).json({ success: false, error: 'Record not found' });
        res.json({ success: true, data: record });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.delete('/api/staff_attendance/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const record = await StaffAttendance.findOneAndDelete({ id });
        if (!record) return res.status(404).json({ success: false, error: 'Attendance record not found' });
        
        await DeletionLog.create({ 
            itemId: id, 
            collectionName: 'staff_attendance',
            deletedAt: new Date(),
            isSynced: false
        });
        
        res.json({ success: true, message: 'Attendance record deleted' });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.delete('/api/staff_attendance/bulk_delete', async (req, res) => {
    try {
        const { staffEmail } = req.query;
        if (!staffEmail) return res.status(400).json({ success: false, error: 'staffEmail required' });
        
        const records = await StaffAttendance.find({ staffEmail });
        const ids = records.map(r => r.id);
        
        await StaffAttendance.deleteMany({ staffEmail });
        
        // Log deletions for sync engine
        const logs = ids.map(id => ({
            itemId: id,
            collectionName: 'staff_attendance',
            deletedAt: new Date(),
            isSynced: false
        }));
        if (logs.length > 0) await DeletionLog.insertMany(logs);
        
        res.json({ success: true, count: ids.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.17 Finance Accounts
app.get('/api/finance_accounts', async (req, res) => {
    try {
        const { branchId } = req.query;
        const query = {};
        if (branchId && branchId !== 'all') query.branchId = branchId;
        const accounts = await FinanceAccount.find(query);
        res.json({ success: true, data: accounts });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/finance_accounts', async (req, res) => {
    try {
        const data = req.body;
        if (!data.id) data.id = `acc_${Date.now()}`;
        const account = await FinanceAccount.findOneAndUpdate(
            { id: data.id },
            { ...data, isSynced: false, lastUpdated: new Date() },
            { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
        );
        res.status(201).json({ success: true, data: account });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.18 Finance Transactions
app.get('/api/finance_transactions', async (req, res) => {
    try {
        const { entityId, accountId, branchId } = req.query;
        const query = {};
        if (entityId) query.entityId = entityId;
        if (accountId) query.accountId = accountId;
        if (branchId && branchId !== 'all') query.branchId = branchId;
        
        const txs = await FinanceTransaction.find(query).sort({ createdAt: -1 });
        res.json({ success: true, data: txs });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/finance_transactions', async (req, res) => {
    try {
        const data = req.body;
        if (!data.id) data.id = `ftx_${Date.now()}`;
        const tx = await FinanceTransaction.findOneAndUpdate(
            { id: data.id },
            { ...data, isSynced: false, lastUpdated: new Date() },
            { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
        );
        res.status(201).json({ success: true, data: tx });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.delete('/api/finance_accounts/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const account = await FinanceAccount.findOneAndDelete({ id });
        if (!account) return res.status(404).json({ success: false, error: 'Account not found' });
        
        // Log to DeletionLog for cloud sync
        await DeletionLog.create({ itemId: id, collectionName: 'finance_accounts', isSynced: false });
        
        res.json({ success: true, message: 'Account deleted successfully' });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/finance_transactions/next-voucher', async (req, res) => {
    try {
        const txs = await FinanceTransaction.find({ voucherNo: { $exists: true } }, { voucherNo: 1 });
        let maxCount = 0;
        for (const tx of txs) {
            if (tx.voucherNo) {
                const match = tx.voucherNo.match(/V-(\d+)/);
                if (match) {
                    const val = parseInt(match[1], 10);
                    if (val > maxCount) maxCount = val;
                }
            }
        }
        const voucherNo = `V-${String(maxCount + 1).padStart(4, '0')}`;
        res.json({ success: true, voucherNo });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.delete('/api/finance_transactions/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const tx = await FinanceTransaction.findOneAndDelete({ id });
        if (!tx) return res.status(404).json({ success: false, error: 'Transaction not found' });
        
        // Log to DeletionLog for cloud sync
        await DeletionLog.create({ itemId: id, collectionName: 'finance_transactions', isSynced: false });
        
        res.json({ success: true, message: 'Transaction deleted successfully' });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.19 Shifts
app.get('/api/shifts', async (req, res) => {
    try {
        const { branchId } = req.query;
        const query = {};
        if (branchId && branchId !== 'all') query.branchId = branchId;
        const shifts = await Shift.find(query);
        res.json({ success: true, data: shifts });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/shifts', async (req, res) => {
    try {
        const data = req.body;
        if (!data.id) data.id = `shf_${Date.now()}`;
        const shift = await Shift.findOneAndUpdate(
            { id: data.id },
            { ...data, isSynced: false, lastUpdated: new Date() },
            { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
        );
        res.status(201).json({ success: true, data: shift });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.put('/api/shifts/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const shift = await Shift.findOneAndUpdate(
            { id },
            { ...req.body, isSynced: false, lastUpdated: new Date() },
            { returnDocument: 'after' }
        );
        if (!shift) return res.status(404).json({ success: false, error: 'Shift not found' });
        res.json({ success: true, data: shift });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.delete('/api/shifts/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const shift = await Shift.findOneAndDelete({ id });
        if (!shift) return res.status(404).json({ success: false, error: 'Shift not found' });
        
        // Log deletion for sync engine
        await DeletionLog.create({ 
            itemId: id, 
            collectionName: 'shifts',
            deletedAt: new Date(),
            isSynced: false
        });

        res.json({ success: true, data: shift });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.16 Supplier Transactions
app.get('/api/supplier_transactions', async (req, res) => {
    try {
        const { supplierId } = req.query;
        if (!supplierId) return res.status(400).json({ success: false, error: 'supplierId required' });
        const txs = await SupplierTransaction.find({ supplierId }).sort({ date: -1 });
        res.json({ success: true, data: txs });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/supplier_transactions', async (req, res) => {
    try {
        const data = req.body;
        if (!data.id) data.id = `tx_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
        
        const existingTx = await SupplierTransaction.findOne({ id: data.id });
        
        const tx = await SupplierTransaction.findOneAndUpdate(
            { id: data.id },
            { ...data, isSynced: false, lastUpdated: new Date() },
            { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
        );

        // Update Supplier Balance
        if (data.supplierId) {
            const supplier = await Supplier.findOne({ id: data.supplierId });
            if (supplier) {
                // 1. Reverse previous amount if editing
                if (existingTx) {
                    const oldAmount = Number(existingTx.amount) || 0;
                    if (existingTx.type === 'BILL' || existingTx.type === 'PARTIAL') {
                        supplier.currentBalance = (supplier.currentBalance || 0) - oldAmount;
                    } else if (existingTx.type === 'PAYMENT') {
                        supplier.currentBalance = (supplier.currentBalance || 0) + oldAmount;
                    }
                }

                // 2. Apply new amount
                const newAmount = Number(data.amount) || 0;
                if (data.type === 'BILL' || data.type === 'PARTIAL') {
                    supplier.currentBalance = (supplier.currentBalance || 0) + newAmount;
                } else if (data.type === 'PAYMENT') {
                    supplier.currentBalance = (supplier.currentBalance || 0) - newAmount;
                }
                
                supplier.isSynced = false;
                await supplier.save();
            }
        }

        res.status(201).json({ success: true, data: tx });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.delete('/api/supplier_transactions/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { adjustBalance, supplierId } = req.query;
        
        const tx = await SupplierTransaction.findOne({ id });
        if (!tx) return res.status(404).json({ success: false, error: 'Transaction not found' });

        if (adjustBalance === 'true' && tx.supplierId) {
            const supplier = await Supplier.findOne({ id: tx.supplierId });
            if (supplier) {
                const amount = Number(tx.amount) || 0;
                if (tx.type === 'BILL' || tx.type === 'PARTIAL') {
                    supplier.currentBalance = (supplier.currentBalance || 0) - amount;
                } else if (tx.type === 'PAYMENT') {
                    supplier.currentBalance = (supplier.currentBalance || 0) + amount;
                }
                supplier.isSynced = false;
                await supplier.save();
            }
        }

        await SupplierTransaction.deleteOne({ id });
        await DeletionLog.create({ itemId: id, collectionName: 'supplier_transactions' });
        
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// --- CORE INVENTORY PROCESSING ---
// 2.17 Cash Settlements & Wallet Logs
app.get('/api/cash_settlements', async (req, res) => {
    try {
        const { filter, limit: limitVal = 10, lastId } = req.query;
        let query = {};

        if (filter !== 'all') {
            const now = new Date();
            let start, end;
            if (filter === 'today') {
                start = new Date(now.setHours(0, 0, 0, 0));
                end = new Date(now.setHours(23, 59, 59, 999));
            } else if (filter === 'yesterday') {
                const yesterday = new Date(now);
                yesterday.setDate(yesterday.getDate() - 1);
                start = new Date(yesterday.setHours(0, 0, 0, 0));
                end = new Date(yesterday.setHours(23, 59, 59, 999));
            } else if (filter === 'week') {
                const weekAgo = new Date(now);
                weekAgo.setDate(weekAgo.getDate() - 7);
                start = new Date(weekAgo.setHours(0, 0, 0, 0));
                end = new Date();
            }
            if (start && end) {
                query.settledAt = { $gte: start, $lte: end };
            }
        }

        if (lastId) {
            const lastDoc = await CashSettlement.findOne({ id: lastId });
            if (lastDoc) {
                query.settledAt = { ...query.settledAt, $lt: lastDoc.settledAt };
            }
        }

        const settlements = await CashSettlement.find(query)
            .sort({ settledAt: -1 })
            .limit(parseInt(limitVal));

        res.json({ success: true, data: settlements });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/cash_settlements', async (req, res) => {
    try {
        console.log('💰 [Settlement] Starting processing...');
        
        const data = req.body;
        const { staffId, amount, settledBy, staffName, staffEmail } = data;
        
        if (!data.id) data.id = `csh_${Date.now()}`;
        
        // 1. Create Settlement Record
        const settlement = new CashSettlement({
            ...data,
            isSynced: false,
            lastUpdated: new Date()
        });
        await settlement.save();
        console.log(`✅ [Settlement] Record saved: ${data.id}`);

        // 2. Update Staff Wallet (Atomic $inc)
        console.log(`👤 [Settlement] Updating staff wallet: ${staffId}`);
        const staffQuery = { $or: [] };
        if (staffId) staffQuery.$or.push({ id: staffId });
        if (staffEmail) staffQuery.$or.push({ email: staffEmail });
        if (staffId && !staffEmail && staffId.includes('@')) staffQuery.$or.push({ email: staffId });
        if (mongoose.isValidObjectId(staffId)) staffQuery.$or.push({ _id: staffId });
        
        const staff = await Admin.findOneAndUpdate(
            staffQuery,
            { 
                $inc: { walletBalance: -amount },
                $set: { 
                    lastSettledAt: new Date(),
                    isSynced: false,
                    lastUpdated: new Date()
                }
            },
            { returnDocument: 'after' }
        );

        if (staff) {
            console.log(`✅ [Settlement] Staff wallet updated. New balance: ${staff.walletBalance}`);

            // 3. Create Staff Wallet Log
            await WalletLog.create({
                id: `wlog_s_${Date.now()}`,
                staffId: staffId,
                type: 'settlement',
                amount: -amount,
                settlementId: data.id,
                timestamp: new Date(),
                note: `Handed over cash to ${settledBy?.name || 'Admin'}`,
                performedBy: settledBy,
                isSynced: false,
                lastUpdated: new Date()
            });
        } else {
            console.warn(`⚠️ [Settlement] Staff not found in local DB: ${staffId}`);
        }

        // 4. Update Collector Wallet (Atomic $inc)
        const collectorId = settledBy?.uid || settledBy?.id;
        const collectorEmail = settledBy?.email;
        
        if (collectorId || collectorEmail) {
            console.log(`🏦 [Settlement] Updating collector wallet: ${collectorId || collectorEmail}`);
            const collectorQuery = { $or: [] };
            if (collectorId) collectorQuery.$or.push({ id: collectorId });
            if (collectorEmail) collectorQuery.$or.push({ email: collectorEmail });
            if (mongoose.isValidObjectId(collectorId)) collectorQuery.$or.push({ _id: collectorId });
            
            const collector = await Admin.findOneAndUpdate(
                collectorQuery,
                { 
                    $inc: { walletBalance: amount },
                    $set: { isSynced: false, lastUpdated: new Date() }
                },
                { returnDocument: 'after' }
            );

            if (collector) {
                console.log(`✅ [Settlement] Collector wallet updated. New balance: ${collector.walletBalance}`);

                // 5. Create Collector Wallet Log
                await WalletLog.create({
                    id: `wlog_c_${Date.now()}`,
                    staffId: collector.id || collectorId,
                    type: 'collection',
                    amount: amount,
                    settlementId: data.id,
                    timestamp: new Date(),
                    note: `Collected cash from ${staffName || staffEmail || staffId}`,
                    performedBy: settledBy,
                    isSynced: false,
                    lastUpdated: new Date()
                });
            } else {
                console.warn(`⚠️ [Settlement] Collector not found: ${collectorId}`);
            }
        }

        console.log('🎉 [Settlement] Process completed successfully');
        res.status(201).json({ success: true, data: settlement });
    } catch (error) {
        console.error('❌ Cash Settlement Error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.delete('/api/cash_settlements/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const settlement = await CashSettlement.findOneAndDelete({ id });
        if (!settlement) return res.status(404).json({ success: false, error: 'Record not found' });
        
        await DeletionLog.create({
            itemId: id,
            collectionName: 'cash_settlements',
            deletedAt: new Date(),
            isSynced: false
        });

        res.json({ success: true, data: settlement });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.delete('/api/cash_settlements', async (req, res) => {
    try {
        const settlements = await CashSettlement.find({});
        const ids = settlements.map(s => s.id);
        
        await CashSettlement.deleteMany({});
        
        if (ids.length > 0) {
            await DeletionLog.insertMany(ids.map(id => ({
                itemId: id,
                collectionName: 'cash_settlements',
                deletedAt: new Date(),
                isSynced: false
            })));
        }

        res.json({ success: true, message: 'History cleared' });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/wallet_logs', async (req, res) => {
    try {
        const { staffId, limit = 50 } = req.query;
        let query = {};
        if (staffId) query.staffId = staffId;
        
        const logs = await WalletLog.find(query).sort({ timestamp: -1 }).limit(parseInt(limit));
        res.json({ success: true, data: logs });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/wallet_logs', async (req, res) => {
    try {
        const data = req.body;
        if (!data.id) data.id = `wlog_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
        const log = new WalletLog({
            ...data,
            isSynced: false,
            lastUpdated: new Date()
        });
        await log.save();
        res.status(201).json({ success: true, data: log });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

const resolveInvId = async (tid, branchId) => {
    const templateItem = await Inventory.findOne({ id: tid });
    if (!templateItem) return tid;
    if (templateItem.branchId === branchId) return tid;
    const localItem = await Inventory.findOne({ name: templateItem.name, branchId: branchId });
    return localItem ? localItem.id : tid;
};

// ========================
// 2.20 CUSTOMER MANAGEMENT
// ========================

// 2.20a Get All Customers
app.get('/api/customers', async (req, res) => {
    try {
        const { limit: lim, search } = req.query;
        const maxLimit = parseInt(lim) || 100;

        let query = {};
        if (search) {
            const searchLower = search.toLowerCase();
            const escapedSearch = search.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
            query = {
                $or: [
                    { displayName: { $regex: escapedSearch, $options: 'i' } },
                    { email: { $regex: escapedSearch, $options: 'i' } },
                    { phoneNumber: { $regex: escapedSearch, $options: 'i' } },
                    { whatsappNumber: { $regex: escapedSearch, $options: 'i' } },
                    { searchKeywords: searchLower }
                ]
            };
        }

        const customers = await Customer.find(query)
            .sort({ createdAt: -1 })
            .limit(maxLimit);

        console.log(`👥 Fetched ${customers.length} customers`);
        res.json({ success: true, data: customers });
    } catch (error) {
        console.error('❌ Customer Fetch Error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.20b Get Customer by ID
app.get('/api/customers/:id', async (req, res) => {
    try {
        const customer = await Customer.findOne({ id: req.params.id });
        if (!customer) return res.status(404).json({ success: false, error: 'Customer not found' });
        res.json({ success: true, data: customer });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.20c Create Customer
app.post('/api/customers', async (req, res) => {
    try {
        const data = req.body;
        if (!data.id) {
            data.id = `cust_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        }
        const customer = await Customer.findOneAndUpdate(
            { id: data.id },
            { ...data, isSynced: false, lastUpdated: new Date() },
            { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
        );
        console.log(`➕ Customer Created: ${customer.displayName || 'Anonymous'} (${customer.id})`);
        res.status(201).json({ success: true, data: customer });
    } catch (error) {
        console.error('❌ Customer Create Error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.20d Update Customer
app.put('/api/customers/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const data = req.body;
        const customer = await Customer.findOneAndUpdate(
            { id },
            { ...data, isSynced: false, lastUpdated: new Date() },
            { returnDocument: 'after' }
        );
        if (!customer) return res.status(404).json({ success: false, error: 'Customer not found' });
        console.log(`✏️ Customer Updated: ${customer.displayName} (${customer.id})`);
        res.json({ success: true, data: customer });
    } catch (error) {
        console.error('❌ Customer Update Error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.20e Patch Customer (Quick field updates — e.g. block/unblock, ledger balance)
app.patch('/api/customers/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const data = req.body;
        const customer = await Customer.findOneAndUpdate(
            { id },
            { $set: { ...data, isSynced: false, lastUpdated: new Date() } },
            { returnDocument: 'after' }
        );
        if (!customer) return res.status(404).json({ success: false, error: 'Customer not found' });
        console.log(`🔧 Customer Patched: ${customer.displayName} — fields: ${Object.keys(data).join(', ')}`);
        res.json({ success: true, data: customer });
    } catch (error) {
        console.error('❌ Customer Patch Error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.20f Delete Customer
app.delete('/api/customers/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const customer = await Customer.findOneAndDelete({ id });
        if (!customer) return res.status(404).json({ success: false, error: 'Customer not found' });
        console.log(`🗑️ Customer Deleted: ${customer.displayName} (${customer.id})`);
        res.json({ success: true, data: customer });
    } catch (error) {
        console.error('❌ Customer Delete Error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2.20g Mass Sync Customers from Cloud
app.post('/api/sync/customers', async (req, res) => {
    try {
        const { customers } = req.body;
        if (!customers || !Array.isArray(customers)) {
            return res.status(400).json({ success: false, error: 'customers array is required' });
        }

        const operations = customers.map(c => ({
            updateOne: {
                filter: { id: c.id },
                update: { $set: { ...c, isSynced: true, lastUpdated: new Date() } },
                upsert: true
            }
        }));

        const result = await Customer.bulkWrite(operations);
        console.log(`☁️→💾 Synced ${customers.length} customers (upserted: ${result.upsertedCount}, modified: ${result.modifiedCount})`);
        res.json({ success: true, count: customers.length, upserted: result.upsertedCount, modified: result.modifiedCount });
    } catch (error) {
        console.error('❌ Customer Sync Error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ========================
// 2.20h LEDGER SETTLEMENTS
// ========================

// Get Ledger Settlements
app.get('/api/ledger_settlements', async (req, res) => {
    try {
        const { customerId, limit = 50 } = req.query;
        let query = {};
        if (customerId) query.customerId = customerId;

        const settlements = await LedgerSettlement.find(query)
            .sort({ at: -1 })
            .limit(parseInt(limit));

        res.json({ success: true, data: settlements });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Create Ledger Settlement
app.post('/api/ledger_settlements', async (req, res) => {
    try {
        const data = req.body;
        const { customerId, customerName, amount, orderIds, settledBy } = data;

        if (!data.id) data.id = `ledg_${Date.now()}`;

        // 1. Update Customer Balance
        await Customer.findOneAndUpdate(
            { id: customerId },
            { 
                $inc: { ledgerBalance: -amount },
                $set: { isSynced: false, lastUpdated: new Date() }
            }
        );

        // 2. Update Performer's Wallet (Admin) if provided & not superadmin
        if (settledBy && settledBy.email) {
            const adminEmail = settledBy.email.toLowerCase();
            const admin = await Admin.findOne({ email: adminEmail });
            if (admin && admin.role !== 'superadmin') {
                await Admin.findOneAndUpdate(
                    { email: adminEmail },
                    {
                        $inc: { walletBalance: amount },
                        $set: { isSynced: false, lastUpdated: new Date() }
                    }
                );
            }
        }

        // 3. Mark orders as paid if orderIds are provided
        if (orderIds && orderIds.length > 0) {
            await Order.updateMany(
                { id: { $in: orderIds } },
                { 
                    $set: { 
                        paymentStatus: 'paid',
                        isSynced: false,
                        lastUpdated: new Date()
                    } 
                }
            );
        }

        // 4. Create Ledger Settlement Record
        const settlement = new LedgerSettlement({
            ...data,
            at: new Date(),
            isSynced: false,
            lastUpdated: new Date()
        });
        await settlement.save();

        res.status(201).json({ success: true, data: settlement });
    } catch (error) {
        console.error('❌ Ledger Settlement Error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Delete specific ledger settlement
app.delete('/api/ledger_settlements/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const settlement = await LedgerSettlement.findOneAndDelete({ id });
        if (!settlement) return res.status(404).json({ success: false, error: 'Record not found' });

        await DeletionLog.create({
            itemId: id,
            collectionName: 'ledger_settlements',
            deletedAt: new Date(),
            isSynced: false
        });

        res.json({ success: true, data: settlement });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Clear Ledger Settlements History for a customer (Bulk Delete)
app.delete('/api/ledger_settlements', async (req, res) => {
    try {
        const { customerId } = req.query;
        let query = {};
        if (customerId) query.customerId = customerId;

        const settlements = await LedgerSettlement.find(query);
        const ids = settlements.map(s => s.id);

        await LedgerSettlement.deleteMany(query);

        if (ids.length > 0) {
            await DeletionLog.insertMany(ids.map(id => ({
                itemId: id,
                collectionName: 'ledger_settlements',
                deletedAt: new Date(),
                isSynced: false
            })));
        }

        res.json({ success: true, message: 'History cleared' });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Mass Sync Ledger Settlements from Cloud
app.post('/api/sync/ledger_settlements', async (req, res) => {
    try {
        const { settlements } = req.body;
        if (!settlements || settlements.length === 0) return res.json({ success: true, count: 0 });
        const ops = settlements.map(s => {
            const { _id, ...data } = s;
            return {
                updateOne: {
                    filter: { id: s.id },
                    update: { $set: { ...data, isSynced: true } },
                    upsert: true
                }
            };
        });
        await LedgerSettlement.bulkWrite(ops);
        console.log(`🧾 [SYNC] Synced ${settlements.length} ledger settlements`);
        res.json({ success: true, count: settlements.length });
    } catch (error) {
        console.error('❌ Sync Ledger Settlements Error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// 3. Process Order Inventory
app.post('/api/inventory/process-order', async (req, res) => {
    try {
        const { order } = req.body;
        if (!order || !order.id) return res.status(400).json({ success: false, message: "Invalid order data" });

        const localOrder = await Order.findOne({ id: order.id });
        const terminalStatuses = ['cancelled', 'void', 'refunded'];
        if (terminalStatuses.includes(order.status)) {
            return res.json({ success: true, message: "Skipping inventory for terminal status" });
        }
        // Removed early return to allow for incremental delta processing on updates
        const items = order.items || [];
        const inventoryUpdates = {}; // itemId -> totalDelta
        const productUpdates = {}; // productId -> data

        // 1. Gather all Product and Variant IDs to fetch in bulk
        const productIds = new Set();
        const variantIds = new Set();
        const recipeIngIds = new Set();

        items.forEach(item => {
            productIds.add(item.id);
            if (item.variantId || item.selectedVariant?.id) variantIds.add(item.variantId || item.selectedVariant?.id);
            if (item.subItems) {
                item.subItems.forEach(si => {
                    productIds.add(si.id);
                    if (si.variantId || si.selectedVariant?.id) variantIds.add(si.variantId || si.selectedVariant?.id);
                });
            }
        });

        // Fetch all products involved
        const allProducts = await Product.find({ id: { $in: Array.from(productIds) } });
        const productMap = {};
        allProducts.forEach(p => productMap[p.id] = p);

        // 2. Process all products and gather inventory IDs needed
        const processProductSync = async (productId, variantId, delta) => {
            const pData = productMap[productId];
            if (!pData) return;

            let config = pData.inventoryConfig;
            let activeVariant = null;

            if (variantId && pData.variants) {
                activeVariant = pData.variants.find(v => v.id === variantId);
                if (activeVariant?.inventoryConfig && activeVariant.inventoryConfig.mode !== 'none') {
                    config = activeVariant.inventoryConfig;
                }
            }

            if (!config || config.mode === 'none') return;

            if (config.mode === 'stock' || config.mode === 'ready') {
                if (config.mode === 'ready' && config.readyItemId) {
                    const finalInvId = await resolveInvId(config.readyItemId, order.branchId);
                    inventoryUpdates[finalInvId] = (inventoryUpdates[finalInvId] || 0) - delta;
                    recipeIngIds.add(finalInvId);
                } else {
                    const nextStock = Math.max(0, (config.currentStock || 0) - delta);
                    const isNowAvailable = nextStock > 0;
                    if (activeVariant) {
                        activeVariant.inventoryConfig.currentStock = nextStock;
                        activeVariant.isAvailable = isNowAvailable;
                    } else {
                        pData.inventoryConfig.currentStock = nextStock;
                        pData.isAvailable = isNowAvailable;
                    }
                    productUpdates[productId] = pData;
                }
            } else if (config.mode === 'recipe' && config.recipe) {
                for (const ing of config.recipe) {
                    const finalInvId = await resolveInvId(ing.ingredientId, order.branchId);
                    const deduction = Number(ing.quantity) * delta;
                    inventoryUpdates[finalInvId] = (inventoryUpdates[finalInvId] || 0) - deduction;
                    recipeIngIds.add(finalInvId);
                }
            }
        };

        for (const item of items) {
            const delta = (item.quantity || 0) - (item.deductedQuantity || 0);
            if (delta <= 0) continue;
            await processProductSync(item.id, item.variantId || item.selectedVariant?.id, delta);
            if (item.subItems) {
                for (const si of item.subItems) {
                    await processProductSync(si.id, si.variantId || si.selectedVariant?.id, (si.quantity || 1) * delta);
                }
            }
        }

        // Apply Inventory Changes
        const historyLogs = [];
        for (const [itemId, delta] of Object.entries(inventoryUpdates)) {
            const invItem = await Inventory.findOne({ id: itemId });
            if (!invItem) continue;
            const prevQty = invItem.quantity || 0;
            invItem.quantity = (invItem.quantity || 0) + delta;
            invItem.isSynced = false;
            await invItem.save();

            historyLogs.push({
                id: `log_loc_${Date.now()}_${itemId}`,
                itemId,
                itemName: invItem.name,
                type: delta < 0 ? 'deduction' : 'addition',
                quantity: Math.abs(delta),
                previousQuantity: prevQty,
                newQuantity: invItem.quantity,
                reason: `Local Order #${order.orderNumber} deduction`,
                orderId: order.id,
                branchId: order.branchId,
                isSynced: false
            });
        }
        if (historyLogs.length > 0) await InventoryHistory.insertMany(historyLogs);

        // Apply Product Changes
        for (const [pid, pData] of Object.entries(productUpdates)) {
            await Product.updateOne({ id: pid }, { ...pData.toObject(), isSynced: false });
        }

        // Update local order
        if (localOrder) {
            localOrder.inventoryProcessed = true;
            localOrder.isSynced = false;
            localOrder.items = items.map(it => ({ ...it, inventoryDeducted: true, deductedQuantity: it.quantity }));
            await localOrder.save();
        }

        res.json({ success: true, logsCreated: historyLogs.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});
// 4. Revert Order Inventory
app.post('/api/inventory/revert-order', async (req, res) => {
    try {
        const { order } = req.body;
        if (!order || !order.id) return res.status(400).json({ success: false, message: "Invalid order data" });

        const localOrder = await Order.findOne({ id: order.id });
        if (!localOrder?.inventoryProcessed) {
            return res.json({ success: true, alreadyReverted: true });
        }

        const items = order.items || [];
        const inventoryUpdates = {}; 
        const productUpdates = {}; 

        const revertProduct = async (productId, variantId, delta) => {
            const pData = productUpdates[productId] || await Product.findOne({ id: productId });
            if (!pData) return;

            let config = pData.inventoryConfig;
            let activeVariant = null;

            if (variantId && pData.variants) {
                activeVariant = pData.variants.find(v => v.id === variantId);
                if (activeVariant?.inventoryConfig && activeVariant.inventoryConfig.mode !== 'none') {
                    config = activeVariant.inventoryConfig;
                }
            }

            if (!config || config.mode === 'none') return;

            if (config.mode === 'stock' || config.mode === 'ready') {
                let nextStock = config.currentStock || 0;
                if (config.mode === 'ready' && config.readyItemId) {
                    const finalInvId = await resolveInvId(config.readyItemId, order.branchId);
                    inventoryUpdates[finalInvId] = (inventoryUpdates[finalInvId] || 0) + delta;
                } else {
                    nextStock = (config.currentStock || 0) + delta;
                    if (activeVariant) {
                        activeVariant.inventoryConfig.currentStock = nextStock;
                        activeVariant.isAvailable = true;
                    } else {
                        pData.inventoryConfig.currentStock = nextStock;
                        pData.isAvailable = true;
                    }
                    productUpdates[productId] = pData;
                }
            } else if (config.mode === 'recipe' && config.recipe) {
                for (const ing of config.recipe) {
                    const finalInvId = await resolveInvId(ing.ingredientId, order.branchId);
                    const addition = Number(ing.quantity) * delta;
                    inventoryUpdates[finalInvId] = (inventoryUpdates[finalInvId] || 0) + addition;
                }
            }
        };

        for (const item of items) {
            const deductedQty = item.deductedQuantity || 0;
            if (deductedQty <= 0) continue;
            await revertProduct(item.id, item.variantId || item.selectedVariant?.id, deductedQty);
            if (item.subItems) {
                for (const si of item.subItems) {
                    await revertProduct(si.id, si.variantId || si.selectedVariant?.id, (si.quantity || 1) * deductedQty);
                }
            }
        }

        // Apply Inventory Changes (Add back)
        const historyLogs = [];
        for (const [itemId, delta] of Object.entries(inventoryUpdates)) {
            const invItem = await Inventory.findOne({ id: itemId });
            if (!invItem) continue;
            const prevQty = invItem.quantity || 0;
            invItem.quantity = (invItem.quantity || 0) + delta;
            invItem.isSynced = false;
            await invItem.save();

            historyLogs.push({
                id: `log_loc_${Date.now()}_${itemId}_rev`,
                itemId,
                itemName: invItem.name,
                type: 'reversal',
                quantity: Math.abs(delta),
                previousQuantity: prevQty,
                newQuantity: invItem.quantity,
                reason: `Local Order #${order.orderNumber} REVERTED`,
                orderId: order.id,
                branchId: order.branchId,
                isSynced: false
            });
        }
        if (historyLogs.length > 0) await InventoryHistory.insertMany(historyLogs);

        // Apply Product Changes
        for (const [pid, pData] of Object.entries(productUpdates)) {
            await Product.updateOne({ id: pid }, { ...pData.toObject(), isSynced: false });
        }

        // Update local order
        if (localOrder) {
            localOrder.inventoryProcessed = false;
            localOrder.isSynced = false;
            localOrder.items = items.map(it => ({ ...it, inventoryDeducted: false, deductedQuantity: 0 }));
            await localOrder.save();
        }

        res.json({ success: true, logsCreated: historyLogs.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// 3. Get All Local Orders with Filtering
app.get('/api/orders', async (req, res) => {
  try {
    const { branchId, businessDate, since, limit, uid, skip, paymentStatus, phoneNumber } = req.query;
    const query = {};
    
    if (branchId && branchId !== 'all') {
      query.branchId = branchId;
    }
    
    if (businessDate) {
      query.businessDate = businessDate;
    }

    if (since) {
      query.createdAt = { $gte: new Date(since) };
    }

    if (uid) {
      query.uid = uid;
    }

    if (paymentStatus) {
      if (paymentStatus.includes(',')) {
        query.paymentStatus = { $in: paymentStatus.split(',') };
      } else {
        query.paymentStatus = paymentStatus;
      }
    }

    if (phoneNumber) {
      query['contactInfo.phoneNumber'] = phoneNumber;
    }

    const maxLimit = limit ? parseInt(limit) : null;
    const skipCount = parseInt(skip) || 0;
    
    let q = Order.find(query).sort({ createdAt: -1 }).skip(skipCount);
    if (maxLimit) {
      q = q.limit(maxLimit);
    }
    const orders = await q;

    // Ensure every order has an 'id' field for frontend merging
    const formattedOrders = orders.map(o => {
      const obj = o.toObject();
      return {
        ...obj,
        id: obj.id || obj._id.toString()
      };
    });

    res.json({ success: true, data: formattedOrders });
  } catch (error) {
    console.error('[GET /api/orders] Error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- GET Endpoints for Frontend ---
app.get('/api/products', async (req, res) => {
  try {
    const products = await Product.find({}).sort({ title: 1 });
    res.json({ success: true, data: products });
  } catch (error) { res.status(500).json({ error: error.message }); }
});

app.get('/api/categories', async (req, res) => {
  try {
    const categories = await Category.find({}).sort({ label: 1 });
    res.json({ success: true, data: categories });
  } catch (error) { res.status(500).json({ error: error.message }); }
});

app.get('/api/deals', async (req, res) => {
  try {
    const deals = await Deal.find({});
    res.json({ success: true, data: deals });
  } catch (error) { res.status(500).json({ error: error.message }); }
});

app.get('/api/tables', async (req, res) => {
  try {
    const tables = await Table.find({});
    res.json({ success: true, data: tables });
  } catch (error) { res.status(500).json({ error: error.message }); }
});

app.get('/api/inventory', async (req, res) => {
  try {
    const inventory = await Inventory.find({});
    res.json({ success: true, data: inventory });
  } catch (error) { res.status(500).json({ error: error.message }); }
});

// --- Company Management Endpoints ---
app.get('/api/companies', async (req, res) => {
  try {
    const companies = await Company.find({}).sort({ name: 1 });
    res.json({ success: true, data: companies });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.post('/api/companies', async (req, res) => {
  try {
    const { id, name, branchId, branchIds, businessId } = req.body;
    if (!id || !name) {
      return res.status(400).json({ success: false, error: 'id and name are required' });
    }
    const company = await Company.findOneAndUpdate(
      { id },
      { id, name, branchId, branchIds, businessId, isSynced: false },
      { upsert: true, new: true }
    );
    res.json({ success: true, data: company });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.delete('/api/companies/:id', async (req, res) => {
  try {
    const company = await Company.findOneAndDelete({ id: req.params.id });
    if (!company) {
      return res.status(404).json({ success: false, error: 'Company not found' });
    }
    await DeletionLog.create({ collectionName: 'companies', itemId: req.params.id, isSynced: false });
    res.json({ success: true, data: company });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.get('/api/admins/:email', async (req, res) => {
  try {
    logToFile(`🔍 Searching for admin: ${req.params.email}`);
    const admin = await Admin.findOne({ email: req.params.email });
    if (!admin) {
      logToFile(`⚠️ Admin not found: ${req.params.email}`);
      return res.status(404).json({ error: 'Admin not found' });
    }
    logToFile(`✅ Found admin: ${admin.email}`);
    res.json({ success: true, data: admin });
  } catch (error) { 
    logToFile(`❌ Error in /api/admins/:email: ${error.message}`);
    res.status(500).json({ error: error.message }); 
  }
});




// --- Dashboard & Config API ---
app.use(express.static(path.join(rootDir, 'public')));

app.get('/dashboard', (req, res) => {
  res.sendFile(path.join(rootDir, 'public', 'dashboard.html'));
});

app.get('/api/config', (req, res) => {
  try {
    const envPath = path.join(rootDir, '.env');
    if (!fs.existsSync(envPath)) {
      return res.json({ MONGO_URI: process.env.MONGO_URI || 'mongodb://localhost:27017/hafizsons', PORT: process.env.PORT || 3001 });
    }
    const envContent = fs.readFileSync(envPath, 'utf8');
    const config = {};
    envContent.split('\n').forEach(line => {
      const equalsIndex = line.indexOf('=');
      if (equalsIndex !== -1) {
        const key = line.substring(0, equalsIndex).trim();
        const value = line.substring(equalsIndex + 1).trim();
        if (key) config[key] = value;
      }
    });
    res.json(config);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/config', (req, res) => {
  try {
    const { MONGO_URI, PORT, BRANCH_ID } = req.body;
    const envPath = path.join(rootDir, '.env');
    let content = `MONGO_URI=${MONGO_URI}\nPORT=${PORT}\nBRANCH_ID=${BRANCH_ID || ''}`;
    fs.writeFileSync(envPath, content);
    res.json({ message: 'Config updated. Please restart server.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/status', async (req, res) => {
  const dbState = mongoose.connection.readyState;
  const isDbConnected = dbState === 1 || dbState === 2;

  // Handshake Logic
  const branchId = req.query.branchId;
  if (branchId && branchId !== 'all') {
    const currentBranchId = process.env.BRANCH_ID;
    if (branchId !== currentBranchId) {
      console.log(`🤝 [Handshake] Setting active branch ID to: ${branchId}`);
      process.env.BRANCH_ID = branchId;
      
      // Update .env file to persist across restarts
      try {
        const envPath = path.join(rootDir, '.env');
        const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/techdine_local';
        const port = process.env.PORT || 3001;
        const content = `MONGO_URI=${mongoUri}\nPORT=${port}\nBRANCH_ID=${branchId}`;
        fs.writeFileSync(envPath, content);
      } catch (err) {
        console.warn('⚠️ [Handshake] Failed to write new branchId to .env:', err.message);
      }
    }

    // Ensure activeTunnelUrl fallback from file if not set in memory
    if (!global.activeTunnelUrl && fs.existsSync(path.join(rootDir, 'tunnel-url.txt'))) {
      try {
        global.activeTunnelUrl = fs.readFileSync(path.join(rootDir, 'tunnel-url.txt'), 'utf8').trim();
      } catch (e) {}
    }

    // Update local Branch document & Firestore in real-time for branchId
    if (global.activeTunnelUrl) {
      const { updateBranchTunnelUrl } = require('./syncEngine');
      if (typeof updateBranchTunnelUrl === 'function') {
        updateBranchTunnelUrl(global.activeTunnelUrl, branchId)
          .then(() => {
            global.lastSyncedTunnelUrl = global.activeTunnelUrl;
          })
          .catch(err => console.warn('⚠️ [Handshake] Failed to update branch tunnelUrl:', err.message));
      }
    }
  }

  const serviceAccountPath = path.join(path.dirname(process.execPath), 'serviceAccountKey.json');
  const cloudSync = fs.existsSync(serviceAccountPath) ? 'Enabled' : 'Disabled (Key Missing)';
  
  res.json({
    server: 'Online',
    mongodb: isDbConnected ? 'Connected' : 'Disconnected',
    cloudSync: cloudSync,
    uptime: process.uptime(),
    tunnelUrl: global.activeTunnelUrl || "",
    branchId: process.env.BRANCH_ID || ""
  });
});

// --- Cloud to Local Sync Endpoints ---
const syncHandler = (Model, name) => async (req, res) => {
  try {
    const data = req.body;
    if (!Array.isArray(data)) return res.status(400).json({ error: 'Data must be an array' });
    
    console.log(`📥 Syncing ${data.length} ${name}...`);
    
    // Bulk upsert logic
    const operations = data.map(item => ({
      updateOne: {
        filter: { id: item.id },
        update: { $set: { ...item, isSynced: true } },
        upsert: true
      }
    }));
    
    if (operations.length > 0) {
      await Model.bulkWrite(operations);
    }
    
    res.json({ message: `Successfully synced ${data.length} ${name}` });
  } catch (error) {
    console.error(`❌ Sync error (${name}):`, error.message);
    res.status(500).json({ error: error.message });
  }
};

app.post('/sync/categories', syncHandler(Category, 'categories'));
app.post('/sync/products', syncHandler(Product, 'products'));
app.post('/sync/inventory', syncHandler(Inventory, 'inventory'));
app.post('/sync/orders', syncHandler(Order, 'orders'));
app.post('/sync/tables', syncHandler(Table, 'tables'));
app.post('/sync/deals', syncHandler(Deal, 'deals'));

app.post('/sync/reset', async (req, res) => {
  try {
    const { collection } = req.body;
    if (collection === 'all') {
      await Promise.all([
        Category.deleteMany({}),
        Product.deleteMany({}),
        Inventory.deleteMany({}),
        Order.deleteMany({}),
        Table.deleteMany({}),
        Deal.deleteMany({})
      ]);
      return res.json({ message: 'All local data cleared' });
    }
    res.status(400).json({ error: 'Invalid reset request' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});


// Root redirect to dashboard
app.get('/', (req, res) => {
  res.redirect('/dashboard.html');
});

const { startSyncEngine } = require('./syncEngine');

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Local Server running on port ${PORT} (0.0.0.0)`);
  try {
    startSyncEngine(); 
    console.log('🔄 Sync Engine Started');
  } catch (e) {
    console.error('❌ Sync Engine Failed: ' + e.message);
  }

  // Start tunnelmole
  try {
    process.env.TUNNELMOLE_QUIET_MODE = '1';
    const { tunnelmole } = require('tunnelmole');
    
    console.log(`🔗 Attempting to start tunnelmole on port ${PORT}...`);
    
    tunnelmole({ port: PORT })
      .then(async (url) => {
        console.log(`🌐 Tunnel started: ${url}`);
        global.activeTunnelUrl = url;
        
        // Save tunnel URL to file
        fs.writeFileSync(path.join(rootDir, 'tunnel-url.txt'), url);
        
        // Sync URL to cloud & local DB immediately for current branch
        const currentBranch = process.env.BRANCH_ID || 'branch_default';
        const { updateBranchTunnelUrl } = require('./syncEngine');
        if (typeof updateBranchTunnelUrl === 'function') {
          updateBranchTunnelUrl(url, currentBranch)
            .then(() => console.log(`✅ [syncEngine] Tunnel URL updated successfully in Firestore & Local DB for branch ${currentBranch}.`))
            .catch(err => console.warn('⚠️ [syncEngine] Failed to update tunnel URL:', err.message));
        }
      })
      .catch((err) => {
        console.error('❌ Tunnelmole failed to start:', err.message);
      });
  } catch (err) {
    console.warn('⚠️ Tunnelmole failed to load or start:', err.message);
  }
});

// Clean shutdown handler to terminate local server cleanly
const cleanShutdown = () => {
  console.log('\n🔌 Shutting down local server cleanly...');
  process.exit(0);
};

process.on('SIGINT', cleanShutdown);
process.on('SIGTERM', cleanShutdown);

