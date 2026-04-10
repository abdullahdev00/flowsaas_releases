const express = require('express');
const router = express.Router();
const OrderService = require('./services/orderService.cjs');
const InventoryService = require('./services/inventoryService.cjs');
const CounterService = require('./services/counterService.cjs');

/**
 * 🛒 ORDERS API
 */

// GET: Current Local Counter
router.get('/orders/counter/current', async (req, res) => {
    try {
        const { branchId } = req.query;
        const counter = await CounterService.getCurrentOrderNumber(branchId);
        res.json({ 
            success: true, 
            orderNumber: counter.lastNumber || 0,
            updatedAt: counter.updatedAt,
            counter: counter 
        });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// GET: Generate next Order Number
router.get('/orders/next-number', async (req, res) => {
    try {
        const { branchId } = req.query;
        const nextNumber = await CounterService.getNextOrderNumber(branchId);
        res.json({ success: true, orderNumber: nextNumber });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// POST: Reset Local Counter
router.post('/orders/counter/reset', async (req, res) => {
    try {
        const { branchId } = req.body;
        await CounterService.resetCounter(branchId);
        res.json({ success: true, message: 'Counter reset successfully' });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// POST: Sync Local Counter with Cloud
router.post('/orders/counter/sync', async (req, res) => {
    try {
        const { branchId, lastOrderNumber } = req.body;
        const currentLocal = await CounterService.syncCounter(branchId, lastOrderNumber);
        res.json({ success: true, currentLocal });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// GET: All Local Orders with Filters
router.get('/orders', async (req, res) => {
    try {
        const { branchId, businessDate, since, limit } = req.query;
        const orders = await OrderService.getAllOrders({ 
            branchId, 
            businessDate, 
            since,
            limit: limit ? parseInt(limit) : 100 
        });
        res.json({ success: true, data: orders });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// POST: Place Order Locally
router.post('/orders', async (req, res) => {
    try {
        const orderData = req.body;
        if (!orderData || !orderData.id) {
            return res.status(400).json({ success: false, error: 'Invalid Order Data' });
        }

        const result = await OrderService.saveOrder(orderData);
        res.json({ success: true, result });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// POST: Save Cloud-Originated Order (No Sync Queue)
router.post('/orders/cloud-sync', async (req, res) => {
    try {
        const result = await OrderService.saveCloudOrder(req.body);
        res.json({ success: true, result });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.post('/orders/cloud-sync-batch', async (req, res) => {
    try {
        const { orders } = req.body;
        const result = await OrderService.saveCloudOrdersBatch(orders);
        res.json({ success: true, result });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.patch('/orders/:id', async (req, res) => {
    try {
        const result = await OrderService.patchOrder(req.params.id, req.body);
        res.json({ success: true, result });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

/**
 * 📦 INVENTORY / MENU API
 */

// GET: Fetch Local Inventory
router.get('/inventory', async (req, res) => {
    try {
        const items = await InventoryService.getInventory();
        res.json({ success: true, data: items });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// POST: Sync Menu from Firebase
router.post('/sync/menu', async (req, res) => {
    try {
        const { products, categories, deals } = req.body;
        
        // Combine all items into a single searchable inventory collection
        const allItems = [
            ...(products || []).map(p => ({ ...p, type: 'product' })),
            ...(categories || []).map(c => ({ ...c, type: 'category' })),
            ...(deals || []).map(d => ({ ...d, type: 'deal' }))
        ];

        await InventoryService.bulkSyncMenu(allItems);
        res.json({ success: true, message: 'Menu synced successfully' });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

/**
 * 🔄 SYNC STATUS & QUEUE API
 */

// GET: Fetch unsynced items from the queue
router.get('/sync/queue', async (req, res) => {
    try {
        const { limit, branchId } = req.query;
        const result = await OrderService.getUnsyncedQueue(limit ? parseInt(limit) : 100, branchId);
        res.json({ success: true, queue: result });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// POST: Mark multiple items as synced
router.post('/sync/done-batch', async (req, res) => {
    try {
        const { syncIds } = req.body;
        const result = await OrderService.markBatchAsSynced(syncIds);
        res.json({ success: true, count: result.count });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.post('/sync/purge', async (req, res) => {
    try {
        const { branchId } = req.query;
        const result = await OrderService.purgeSyncedOrders(branchId);
        res.json({ success: true, ...result });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/sync/status', async (req, res) => {
    try {
        const { branchId } = req.query;
        const result = await OrderService.getSyncStatus(branchId);
        res.json({ success: true, ...result });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

module.exports = router;
