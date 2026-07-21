const sqlite3 = require('sqlite3').verbose();
const { open } = require('sqlite');
const path = require('path');

const isPkg = typeof process.pkg !== 'undefined';
const rootDir = isPkg ? path.dirname(process.execPath) : path.join(__dirname, '..');
const dbPath = path.join(rootDir, 'flowsaas_pos_db.db');

let db = null;

const TABLES = [
  'admins',
  'analyticsvaults',
  'branches',
  'cashsettlements',
  'categories',
  'clientconfigs',
  'companies',
  'counters',
  'coupons',
  'customers',
  'deals',
  'deletionlogs',
  'deliverypartners',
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
  'riders_locations',
  'securityconfigs',
  'shifts',
  'staffattendances',
  'suppliers',
  'suppliertransactions',
  'tables',
  'walletlogs'
];

async function initSqlite() {
  if (db) return db;
  try {
    console.log(`📂 Initializing SQLite database at: ${dbPath}`);
    db = await open({
      filename: dbPath,
      driver: sqlite3.Database
    });

    // Create tables one by one
    for (const table of TABLES) {
      await db.exec(`
        CREATE TABLE IF NOT EXISTS ${table} (
          id TEXT PRIMARY KEY NOT NULL, 
          data TEXT NOT NULL, 
          updatedAt TEXT, 
          syncStatus TEXT DEFAULT 'pending'
        );
      `);
    }

    console.log('✅ SQLite database initialized and tables verified on local server!');
    return db;
  } catch (err) {
    console.error('❌ Failed to initialize SQLite database:', err.message);
    throw err;
  }
}

function getSqliteDb() {
  if (!db) {
    throw new Error('SQLite database not initialized. Call initSqlite() first.');
  }
  return db;
}

async function clearSqliteDb() {
  if (!db) await initSqlite();
  for (const table of TABLES) {
    await db.exec(`DELETE FROM ${table};`);
  }
  console.log('🗑️ All tables cleared in local server SQLite database.');
}

module.exports = {
  initSqlite,
  getSqliteDb,
  clearSqliteDb,
  dbPath
};
