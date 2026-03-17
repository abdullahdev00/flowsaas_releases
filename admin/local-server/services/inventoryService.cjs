const db = require('../db.cjs');

/**
 * Professional Inventory & Menu Service for PouchDB
 */
const InventoryService = {
    /**
     * Bulk Sync Menu from Firebase
     * Clears local items and inserts new ones
     */
    async bulkSyncMenu(items) {
        try {
            console.log(`📦 Bulk Syncing ${items.length} items to PouchDB...`);
            
            // 1. Get all current docs to get their _rev for deletion or just clear
            // For PouchDB, it's often cleaner to delete the DB or use bulkDocs with _deleted: true
            const currentDocs = await db.inventory.allDocs();
            const deleteDocs = currentDocs.rows.map(row => ({
                _id: row.id,
                _rev: row.value.rev,
                _deleted: true
            }));

            if (deleteDocs.length > 0) {
                await db.inventory.bulkDocs(deleteDocs);
            }

            // 2. Insert new items
            const newDocs = items.map(item => ({
                _id: item.id || `item_${Math.random().toString(36).substr(2, 9)}`,
                ...item
            }));

            const result = await db.inventory.bulkDocs(newDocs);
            console.log('✅ Menu Sync Complete');
            return result;
        } catch (err) {
            console.error('Inventory Sync Error:', err);
            throw err;
        }
    },

    /**
     * Get Local Inventory
     */
    async getInventory() {
        try {
            const result = await db.inventory.allDocs({ include_docs: true });
            return result.rows.map(row => row.doc);
        } catch (err) {
            console.error('Fetch Inventory Error:', err);
            throw err;
        }
    }
};

module.exports = InventoryService;
