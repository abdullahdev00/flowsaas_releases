const PouchDB = require('pouchdb');
const PouchFind = require('pouchdb-find');
const path = require('path');
const { app } = require('electron');

// Add the find plugin for MongoDB-style queries
PouchDB.plugin(PouchFind);

// Create the DB directory inside Electron's AppData directory
const dbBaseDir = path.join(app.getPath('userData'), 'local_storage');
const fs = require('fs');
if (!fs.existsSync(dbBaseDir)) {
    fs.mkdirSync(dbBaseDir, { recursive: true });
}

/**
 * Helper to create a database instance with the correct storage path
 */
const createDB = (name) => {
    return new PouchDB(path.join(dbBaseDir, name));
};

// Professional PouchDB Instances
const db = {
    orders: createDB('orders'),
    inventory: createDB('inventory'),
    staff: createDB('staff'),
    sync_queue: createDB('sync_queue'),
    inventory_history: createDB('inventory_history'),
    settings: createDB('settings')
};

/**
 * Initialize Indexes
 * This makes searching (e.g., by orderNumber or category) much faster.
 */
async function initIndexes() {
    try {
        await db.orders.createIndex({ index: { fields: ['orderNumber'] } });
        await db.orders.createIndex({ index: { fields: ['createdAt'] } });
        await db.inventory.createIndex({ index: { fields: ['category'] } });
        await db.inventory.createIndex({ index: { fields: ['type'] } });
        await db.sync_queue.createIndex({ index: { fields: ['synced'] } });
        await db.orders.createIndex({ index: { fields: ['syncedToCloud', 'status', 'branchId'] } });
        await db.inventory_history.createIndex({ index: { fields: ['timestamp'] } });
        await db.inventory_history.createIndex({ index: { fields: ['itemId'] } });
        await db.inventory_history.createIndex({ index: { fields: ['branchId'] } });
        await db.inventory_history.createIndex({ index: { fields: ['businessDate'] } });
        await db.inventory.createIndex({ index: { fields: ['branchId'] } });
        
        console.log('✅ PouchDB Indexes Initialized');
    } catch (err) {
        console.error('❌ Error initializing PouchDB indexes:', err);
    }
}

initIndexes();

console.log('💎 Local Professional NoSQL (PouchDB) Initialized at:', dbBaseDir);

module.exports = db;
