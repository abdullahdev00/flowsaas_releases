const admin = require('firebase-admin');
const { getModel } = require('./utils/dbAdapter');

const Order = getModel('Order');
const Inventory = getModel('Inventory');
const InventoryHistory = getModel('InventoryHistory');
const DeletionLog = getModel('DeletionLog');
const Product = getModel('Product');
const Category = getModel('Category');
const Deal = getModel('Deal');
const Table = getModel('Table');
const Expense = getModel('Expense');
const Supplier = getModel('Supplier');
const SupplierTransaction = getModel('SupplierTransaction');
const Admin = getModel('Admin');
const StaffAttendance = getModel('StaffAttendance');
const FinanceAccount = getModel('FinanceAccount');
const FinanceTransaction = getModel('FinanceTransaction');
const Shift = getModel('Shift');
const ReceiptSetting = getModel('ReceiptSetting');
const Branch = getModel('Branch');
const Counter = getModel('Counter');
const Coupon = getModel('Coupon');
const KitchenSection = getModel('KitchenSection');
const ClientConfig = getModel('ClientConfig');
const RestaurantSetting = getModel('RestaurantSetting');
const SecurityConfig = getModel('SecurityConfig');
const LedgerSettlement = getModel('LedgerSettlement');
const WalletLog = getModel('WalletLog');
const AnalyticsVault = getModel('AnalyticsVault');
const Company = getModel('Company');
const fs = require('fs');
const path = require('path');

const isPkg = typeof process.pkg !== 'undefined';
const rootDir = isPkg ? path.dirname(process.execPath) : __dirname;

const serviceAccountPath = path.join(rootDir, 'serviceAccountKey.json');
let syncEnabled = false;

// Check if Service Account Key exists
if (fs.existsSync(serviceAccountPath)) {
  try {
    const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount)
    });
    syncEnabled = true;
    console.log('☁️ Firebase Admin Initialized (Sync Enabled)');
  } catch (err) {
    console.error('❌ Failed to initialize Firebase Admin:', err.message);
  }
} else {
  console.warn('⚠️ serviceAccountKey.json not found at:', serviceAccountPath);
  console.info('💡 Local MongoDB will still work. Put the key file when ready to sync.');
}

const db = syncEnabled ? admin.firestore() : null;

const syncOrdersToCloud = async () => {
  if (!syncEnabled) return;

  try {
    const unsyncedOrders = await Order.find({ isSynced: false }).limit(10);
    if (unsyncedOrders.length === 0) return;

    for (const order of unsyncedOrders) {
      const orderData = order.toObject();
      const id = orderData.id;
      
      // Remove MongoDB specific fields before sending to Firestore
      delete orderData._id;
      delete orderData.__v;
      delete orderData.isSynced;
      
      // Use set with merge to either create or update
      await db.collection('orders').doc(id).set({
        ...orderData,
        syncedAt: admin.firestore.FieldValue.serverTimestamp()
      }, { merge: true });

      order.isSynced = true;
      await order.save();
      console.log(`✅ Synced Order: ${order.orderNumber || id}`);
    }
  } catch (error) {
    console.error('❌ Order Sync Error:', error.message);
  }
};

const syncInventoryToCloud = async () => {
  if (!syncEnabled) return;

  try {
    const unsyncedItems = await Inventory.find({ isSynced: false }).limit(10);
    for (const item of unsyncedItems) {
      const itemData = item.toObject();
      const id = itemData.id;
      
      delete itemData._id;
      delete itemData.__v;
      delete itemData.isSynced;

      await db.collection('inventory').doc(id).set({
        ...itemData,
        syncedAt: admin.firestore.FieldValue.serverTimestamp()
      }, { merge: true });

      item.isSynced = true;
      await item.save();
      console.log(`✅ Synced Inventory: ${item.name}`);
    }
  } catch (error) {
    console.error('❌ Inventory Sync Error:', error.message);
  }
};

const syncHistoryToCloud = async () => {
  if (!syncEnabled) return;

  try {
    const unsyncedLogs = await InventoryHistory.find({ isSynced: false }).limit(10);
    for (const log of unsyncedLogs) {
      const logData = log.toObject();
      const id = logData.id;
      
      delete logData._id;
      delete logData.__v;
      delete logData.isSynced;

      await db.collection('inventory_history').doc(id).set({
        ...logData,
        syncedAt: admin.firestore.FieldValue.serverTimestamp()
      }, { merge: true });

      log.isSynced = true;
      await log.save();
      console.log(`✅ Synced History Log: ${id}`);
    }
  } catch (error) {
    console.error('❌ History Sync Error:', error.message);
  }
};

const syncProductsToCloud = async () => {
  if (!syncEnabled) return;

  try {
    const unsyncedProducts = await Product.find({ isSynced: false }).limit(10);
    for (const product of unsyncedProducts) {
      const productData = product.toObject();
      const id = productData.id;
      
      delete productData._id;
      delete productData.__v;
      delete productData.isSynced;

      // Ensure 'title' is present for Firebase if it was stored as 'name'
      if (productData.name && !productData.title) {
        productData.title = productData.name;
      }

      await db.collection('products').doc(id).set({
        ...productData,
        syncedAt: admin.firestore.FieldValue.serverTimestamp()
      }, { merge: true });

      product.isSynced = true;
      await product.save();
      console.log(`✅ Synced Product: ${productData.title || id}`);
    }
  } catch (error) {
    console.error('❌ Product Sync Error:', error.message);
  }
};

const syncCategoriesToCloud = async () => {
  if (!syncEnabled) return;

  try {
    const unsyncedCategories = await Category.find({ isSynced: false }).limit(10);
    for (const category of unsyncedCategories) {
      const categoryData = category.toObject();
      const id = categoryData.id;
      
      delete categoryData._id;
      delete categoryData.__v;
      delete categoryData.isSynced;

      await db.collection('categories').doc(id).set({
        ...categoryData,
        syncedAt: admin.firestore.FieldValue.serverTimestamp()
      }, { merge: true });

      category.isSynced = true;
      await category.save();
      console.log(`✅ Synced Category: ${categoryData.label || id}`);
    }
  } catch (error) {
    console.error('❌ Category Sync Error:', error.message);
  }
};

const syncCompaniesToCloud = async () => {
  if (!syncEnabled) return;

  try {
    const unsyncedCompanies = await Company.find({ isSynced: false }).limit(10);
    for (const company of unsyncedCompanies) {
      const companyData = company.toObject();
      const id = companyData.id;
      
      delete companyData._id;
      delete companyData.__v;
      delete companyData.isSynced;

      await db.collection('companies').doc(id).set({
        ...companyData,
        syncedAt: admin.firestore.FieldValue.serverTimestamp()
      }, { merge: true });

      company.isSynced = true;
      await company.save();
      console.log(`✅ Synced Company: ${companyData.name || id}`);
    }
  } catch (error) {
    console.error('❌ Company Sync Error:', error.message);
  }
};

const syncDealsToCloud = async () => {
  if (!syncEnabled) return;

  try {
    const unsyncedDeals = await Deal.find({ isSynced: false }).limit(10);
    for (const deal of unsyncedDeals) {
      const dealData = deal.toObject();
      const id = dealData.id;
      
      delete dealData._id;
      delete dealData.__v;
      delete dealData.isSynced;

      await db.collection('deals').doc(id).set({
        ...dealData,
        syncedAt: admin.firestore.FieldValue.serverTimestamp()
      }, { merge: true });

      deal.isSynced = true;
      await deal.save();
      console.log(`✅ Synced Deal: ${dealData.name || id}`);
    }
  } catch (error) {
    console.error('❌ Deal Sync Error:', error.message);
  }
};

const syncTablesToCloud = async () => {
  if (!syncEnabled) return;

  try {
    const unsyncedTables = await Table.find({ isSynced: false }).limit(10);
    for (const table of unsyncedTables) {
      const tableData = table.toObject();
      const id = tableData.id;
      
      delete tableData._id;
      delete tableData.__v;
      delete tableData.isSynced;

      await db.collection('tables').doc(id).set({
        ...tableData,
        syncedAt: admin.firestore.FieldValue.serverTimestamp()
      }, { merge: true });

      table.isSynced = true;
      await table.save();
      console.log(`✅ Synced Table: ${tableData.number || id}`);
    }
  } catch (error) {
    console.error('❌ Table Sync Error:', error.message);
  }
};

const syncExpensesToCloud = async () => {
  if (!syncEnabled) return;
  try {
    const unsynced = await Expense.find({ isSynced: false }).limit(10);
    for (const item of unsynced) {
      const data = item.toObject();
      const id = data.id;
      delete data._id; delete data.__v; delete data.isSynced;
      await db.collection('expenses').doc(id).set({ ...data, syncedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
      item.isSynced = true;
      await item.save();
      console.log(`✅ Synced Expense: ${data.title}`);
    }
  } catch (error) { console.error('❌ Expense Sync Error:', error.message); }
};

const syncSuppliersToCloud = async () => {
  if (!syncEnabled) return;
  try {
    const unsynced = await Supplier.find({ isSynced: false }).limit(10);
    for (const item of unsynced) {
      const data = item.toObject();
      const id = data.id;
      delete data._id; delete data.__v; delete data.isSynced;
      await db.collection('suppliers').doc(id).set({ ...data, syncedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
      item.isSynced = true;
      await item.save();
      console.log(`✅ Synced Supplier: ${data.name}`);
    }
  } catch (error) { console.error('❌ Supplier Sync Error:', error.message); }
};

const syncSupplierTransactionsToCloud = async () => {
  if (!syncEnabled) return;
  try {
    const unsynced = await SupplierTransaction.find({ isSynced: false }).limit(10);
    for (const item of unsynced) {
      const data = item.toObject();
      const id = data.id;
      delete data._id; delete data.__v; delete data.isSynced;
      await db.collection('supplier_transactions').doc(id).set({ ...data, syncedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
      item.isSynced = true;
      await item.save();
      console.log(`✅ Synced Supplier Transaction: ${id}`);
    }
  } catch (error) { console.error('❌ Supplier Transaction Sync Error:', error.message); }
};

const syncStaffToCloud = async () => {
  if (!syncEnabled) return;
  try {
    const unsynced = await Admin.find({ isSynced: false }).limit(10);
    for (const item of unsynced) {
      const data = item.toObject();
      const id = data.id;
      delete data._id; delete data.__v; delete data.isSynced;
      await db.collection('admins').doc(id).set({ ...data, syncedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
      item.isSynced = true;
      await item.save();
      console.log(`✅ Synced Staff/Admin: ${data.displayName || data.name || id}`);
    }
  } catch (error) { console.error('❌ Staff Sync Error:', error.message); }
};

const syncAttendanceToCloud = async () => {
  if (!syncEnabled) return;
  try {
    const unsynced = await StaffAttendance.find({ isSynced: false }).limit(10);
    for (const item of unsynced) {
      const data = item.toObject();
      const id = data.id;
      delete data._id; delete data.__v; delete data.isSynced;
      await db.collection('staff_attendance').doc(id).set({ ...data, syncedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
      item.isSynced = true;
      await item.save();
      console.log(`✅ Synced Attendance: ${id}`);
    }
  } catch (error) { console.error('❌ Attendance Sync Error:', error.message); }
};

const syncFinanceAccountsToCloud = async () => {
  if (!syncEnabled) return;
  try {
    const unsynced = await FinanceAccount.find({ isSynced: false }).limit(10);
    for (const item of unsynced) {
      const data = item.toObject();
      const id = data.id;
      delete data._id; delete data.__v; delete data.isSynced;
      await db.collection('finance_accounts').doc(id).set({ ...data, syncedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
      item.isSynced = true;
      await item.save();
      console.log(`✅ Synced Finance Account: ${data.name}`);
    }
  } catch (error) { console.error('❌ Finance Account Sync Error:', error.message); }
};

const syncFinanceTransactionsToCloud = async () => {
  if (!syncEnabled) return;
  try {
    const unsynced = await FinanceTransaction.find({ isSynced: false }).limit(10);
    for (const item of unsynced) {
      const data = item.toObject();
      const id = data.id;
      delete data._id; delete data.__v; delete data.isSynced;
      await db.collection('finance_transactions').doc(id).set({ ...data, syncedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
      item.isSynced = true;
      await item.save();
      console.log(`✅ Synced Finance Transaction: ${id}`);
    }
  } catch (error) { console.error('❌ Finance Transaction Sync Error:', error.message); }
};

const syncShiftsToCloud = async () => {
  if (!syncEnabled) return;
  try {
    const unsynced = await Shift.find({ isSynced: false }).limit(10);
    for (const item of unsynced) {
      const data = item.toObject();
      const id = data.id;
      delete data._id; delete data.__v; delete data.isSynced;
      await db.collection('shifts').doc(id).set({ ...data, syncedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
      item.isSynced = true;
      await item.save();
      console.log(`✅ Synced Shift: ${data.name}`);
    }
  } catch (error) { console.error('❌ Shift Sync Error:', error.message); }
};

const syncReceiptSettingsToCloud = async () => {
  if (!syncEnabled) return;
  try {
    const unsynced = await ReceiptSetting.find({ isSynced: false }).limit(10);
    for (const item of unsynced) {
      const data = item.toObject();
      const id = data.id || 'default';
      delete data._id; delete data.__v; delete data.isSynced;
      await db.collection('receiptSettings').doc(id).set({ ...data, syncedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
      item.isSynced = true;
      await item.save();
      console.log(`✅ Synced Receipt Setting: ${id}`);
    }
  } catch (error) { console.error('❌ Receipt Setting Sync Error:', error.message); }
};

const processDeletions = async () => {
  if (!syncEnabled) return;

  try {
    const pendingDeletions = await DeletionLog.find({ isSynced: false }).limit(20);
    if (pendingDeletions.length === 0) return;

    for (const log of pendingDeletions) {
      console.log(`🗑️ Syncing deletion for ${log.collectionName}/${log.itemId}...`);
      
      try {
        await db.collection(log.collectionName).doc(log.itemId).delete();
        log.isSynced = true;
        await log.save();
        console.log(`✅ Deleted from Cloud: ${log.collectionName}/${log.itemId}`);
      } catch (error) {
        if (error.code === 5 || error.message.includes('NOT_FOUND')) {
          log.isSynced = true;
          await log.save();
        } else {
          throw error;
        }
      }
    }
  } catch (error) {
    console.error('❌ Deletion Sync Error:', error.message);
  }
};

// ========== PHASE 1: New Collection Sync Functions ==========

const syncBranchesToCloud = async () => {
  if (!syncEnabled) return;
  try {
    const unsynced = await Branch.find({ isSynced: false }).limit(10);
    for (const item of unsynced) {
      const data = item.toObject();
      const id = data.id;
      delete data._id; delete data.__v; delete data.isSynced;
      await db.collection('branches').doc(id).set({ ...data, syncedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
      item.isSynced = true;
      await item.save();
      console.log(`✅ Synced Branch: ${data.name || id}`);
    }
  } catch (error) { console.error('❌ Branch Sync Error:', error.message); }
};

const syncBranchCountersToCloud = async () => {
  if (!syncEnabled) return;
  try {
    const unsynced = await Counter.find({ isSynced: false }).limit(10);
    for (const item of unsynced) {
      const data = item.toObject();
      const id = data.id || data.branchId;
      delete data._id; delete data.__v; delete data.isSynced;
      await db.collection('branch_counters').doc(id).set({ ...data, syncedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
      item.isSynced = true;
      await item.save();
      console.log(`✅ Synced Branch Counter: ${id}`);
    }
  } catch (error) { console.error('❌ Branch Counter Sync Error:', error.message); }
};

const syncCouponsToCloud = async () => {
  if (!syncEnabled) return;
  try {
    const unsynced = await Coupon.find({ isSynced: false }).limit(10);
    for (const item of unsynced) {
      const data = item.toObject();
      const id = data.id;
      delete data._id; delete data.__v; delete data.isSynced;
      await db.collection('coupons').doc(id).set({ ...data, syncedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
      item.isSynced = true;
      await item.save();
      console.log(`✅ Synced Coupon: ${data.code || id}`);
    }
  } catch (error) { console.error('❌ Coupon Sync Error:', error.message); }
};

const syncKitchenSectionsToCloud = async () => {
  if (!syncEnabled) return;
  try {
    const unsynced = await KitchenSection.find({ isSynced: false }).limit(10);
    for (const item of unsynced) {
      const data = item.toObject();
      const id = data.id;
      delete data._id; delete data.__v; delete data.isSynced;
      await db.collection('kitchen_sections').doc(id).set({ ...data, syncedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
      item.isSynced = true;
      await item.save();
      console.log(`✅ Synced Kitchen Section: ${data.name || id}`);
    }
  } catch (error) { console.error('❌ Kitchen Section Sync Error:', error.message); }
};

const syncClientConfigsToCloud = async () => {
  if (!syncEnabled) return;
  try {
    const unsynced = await ClientConfig.find({ isSynced: false }).limit(10);
    for (const item of unsynced) {
      const data = item.toObject();
      const id = data.id;
      delete data._id; delete data.__v; delete data.isSynced;
      await db.collection('clientConfigs').doc(id).set({ ...data, syncedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
      item.isSynced = true;
      await item.save();
      console.log(`✅ Synced Client Config: ${id}`);
    }
  } catch (error) { console.error('❌ Client Config Sync Error:', error.message); }
};

const syncRestaurantSettingsToCloud = async () => {
  if (!syncEnabled) return;
  try {
    const unsynced = await RestaurantSetting.find({ isSynced: false }).limit(10);
    for (const item of unsynced) {
      const data = item.toObject();
      const id = data.id;
      delete data._id; delete data.__v; delete data.isSynced;
      await db.collection('restaurantSettings').doc(id).set({ ...data, syncedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
      item.isSynced = true;
      await item.save();
      console.log(`✅ Synced Restaurant Setting: ${id}`);
    }
  } catch (error) { console.error('❌ Restaurant Setting Sync Error:', error.message); }
};

const syncSecurityConfigsToCloud = async () => {
  if (!syncEnabled) return;
  try {
    const unsynced = await SecurityConfig.find({ isSynced: false }).limit(10);
    for (const item of unsynced) {
      const data = item.toObject();
      const id = data.id;
      delete data._id; delete data.__v; delete data.isSynced;
      await db.collection('securityConfigs').doc(id).set({ ...data, syncedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
      item.isSynced = true;
      await item.save();
      console.log(`✅ Synced Security Config: ${id}`);
    }
  } catch (error) { console.error('❌ Security Config Sync Error:', error.message); }
};

const syncLedgerSettlementsToCloud = async () => {
  if (!syncEnabled) return;
  try {
    const unsynced = await LedgerSettlement.find({ isSynced: false }).limit(10);
    for (const item of unsynced) {
      const data = item.toObject();
      const id = data.id;
      delete data._id; delete data.__v; delete data.isSynced;
      await db.collection('ledger_settlements').doc(id).set({ ...data, syncedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
      item.isSynced = true;
      await item.save();
      console.log(`✅ Synced Ledger Settlement: ${id}`);
    }
  } catch (error) { console.error('❌ Ledger Settlement Sync Error:', error.message); }
};

const syncWalletLogsToCloud = async () => {
  if (!syncEnabled) return;
  try {
    const unsynced = await WalletLog.find({ isSynced: false }).limit(10);
    for (const item of unsynced) {
      const data = item.toObject();
      const id = data.id || `wlog_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
      delete data._id; delete data.__v; delete data.isSynced;
      // Convert timestamp to Date object if it is a string/number
      if (data.timestamp) data.timestamp = new Date(data.timestamp);
      await db.collection('wallet_logs').doc(id).set({ ...data, syncedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
      item.isSynced = true;
      await item.save();
      console.log(`✅ Synced Wallet Log: ${id}`);
    }
  } catch (error) { console.error('❌ Wallet Log Sync Error:', error.message); }
};


const syncAnalyticsVaultToCloud = async () => {
  if (!syncEnabled) return;
  try {
    const unsynced = await AnalyticsVault.find({ isSynced: false }).limit(10);
    for (const item of unsynced) {
      const data = item.toObject();
      const id = data.id;
      delete data._id; delete data.__v; delete data.isSynced;
      await db.collection('analytics_vault').doc(id).set({ ...data, syncedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
      item.isSynced = true;
      await item.save();
      console.log(`✅ Synced Analytics Vault: ${id}`);
    }
  } catch (error) { console.error('❌ Analytics Vault Sync Error:', error.message); }
};

let activeListeners = [];

const startCloudToLocalSync = async () => {
  if (!syncEnabled || !db) return;

  // Unsubscribe existing listeners
  activeListeners.forEach(unsub => {
    try { unsub(); } catch (e) {}
  });
  activeListeners = [];

  try {
    let branchIds = [];
    const branchIdConfig = process.env.BRANCH_ID || '';
    
    if (branchIdConfig && branchIdConfig.toLowerCase() !== 'all') {
      branchIds = branchIdConfig.split(',').map(id => id.trim()).filter(id => id);
    } else {
      // Fetch all branch IDs from Firestore
      const branchesSnapshot = await db.collection('branches').get();
      branchIds = branchesSnapshot.docs.map(doc => doc.id);
    }

    if (branchIds.length === 0) {
      console.warn('⚠️ No branches found/configured for Cloud-to-Local sync.');
      return;
    }

    console.log(`📡 Cloud-to-Local background sync active for branches: ${branchIds.join(', ')}`);

    // 1. Listen to branch_counters in Firestore
    const countersListener = db.collection('branch_counters')
      .onSnapshot(async (snapshot) => {
        for (const change of snapshot.docChanges()) {
          if (change.type === 'added' || change.type === 'modified') {
            const data = change.doc.data();
            const branchId = change.doc.id;
            
            if (branchIds.includes(branchId)) {
              const cloudVal = data.lastOrderNumber || 0;
              try {
                const localCounter = await Counter.findOne({ branchId });
                const localVal = localCounter ? (localCounter.lastOrderNumber || 0) : 0;
                
                if (cloudVal > localVal || !localCounter) {
                  await Counter.findOneAndUpdate(
                    { branchId },
                    { 
                      $set: { 
                        id: branchId,
                        branchId: branchId,
                        lastOrderNumber: cloudVal,
                        lastResetAt: data.lastResetAt ? (data.lastResetAt.toDate ? data.lastResetAt.toDate() : new Date(data.lastResetAt)) : null,
                        localSessionStartDate: data.localSessionStartDate || '',
                        updatedAt: new Date(),
                        isSynced: true
                      } 
                    },
                    { upsert: true, returnDocument: 'after' }
                  );
                  console.log(`📥 [syncEngine] Synced counter for branch ${branchId} = ${cloudVal}`);
                }
              } catch (err) {
                console.error(`❌ [syncEngine] Counter Sync Error for branch ${branchId}:`, err.message);
              }
            }
          }
        }
      }, (err) => {
        console.error('❌ Firestore counters background listener error:', err.message);
      });

    activeListeners.push(countersListener);

    // 2. Listen to orders in Firestore (only last 2 days)
    const twoDaysAgo = new Date();
    twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);

    const chunkSize = 10;
    for (let i = 0; i < branchIds.length; i += chunkSize) {
      const chunk = branchIds.slice(i, i + chunkSize);
      
      const ordersListener = db.collection('orders')
        .where('branchId', 'in', chunk)
        .where('createdAt', '>=', twoDaysAgo.toISOString())
        .onSnapshot(async (snapshot) => {
          const ordersToSync = [];
          for (const change of snapshot.docChanges()) {
            if (change.type === 'added' || change.type === 'modified') {
              ordersToSync.push({ id: change.doc.id, ...change.doc.data() });
            }
          }

          if (ordersToSync.length > 0) {
            const operations = ordersToSync.map(order => ({
              updateOne: {
                filter: { id: order.id },
                update: { $set: { ...order, isSynced: true } },
                upsert: true
              }
            }));

            try {
              await Order.bulkWrite(operations);
              console.log(`📥 [syncEngine] Synced ${ordersToSync.length} orders for branches: ${chunk.join(', ')}`);
            } catch (err) {
              console.error('❌ [syncEngine] Orders BulkWrite Error:', err.message);
            }
          }
        }, (err) => {
          console.error(`❌ Firestore orders background listener error for chunk ${chunk.join(',')}:`, err.message);
        });

      activeListeners.push(ordersListener);
    }

  } catch (error) {
    console.error('❌ Cloud-to-Local sync setup failed:', error.message);
  }
};

const syncSqliteToCloud = async () => {
  if (!syncEnabled || !db) return;
  
  let sqliteDb;
  try {
    const { getSqliteDb } = require('./utils/sqliteDb');
    sqliteDb = getSqliteDb();
  } catch (e) {
    return; // SQLite not initialized yet
  }

  // Table to Firestore collection mappings
  const syncMappings = [
    { table: 'deletionlogs', coll: 'deletions', isDeletion: true },
    { table: 'orders', coll: 'orders' },
    { table: 'inventories', coll: 'inventory' },
    { table: 'inventoryhistories', coll: 'inventory_history' },
    { table: 'products', coll: 'products' },
    { table: 'categories', coll: 'categories' },
    { table: 'deals', coll: 'deals' },
    { table: 'tables', coll: 'tables' },
    { table: 'expenses', coll: 'expenses' },
    { table: 'suppliers', coll: 'suppliers' },
    { table: 'suppliertransactions', coll: 'supplier_transactions' },
    { table: 'admins', coll: 'admins' },
    { table: 'staffattendances', coll: 'staff_attendance' },
    { table: 'financeaccounts', coll: 'finance_accounts' },
    { table: 'financetransactions', coll: 'finance_transactions' },
    { table: 'shifts', coll: 'shifts' },
    { table: 'cashsettlements', coll: 'cash_settlements' },
    { table: 'walletlogs', coll: 'wallet_logs' },
    { table: 'customers', coll: 'customers' },
    { table: 'deliverypartners', coll: 'delivery-partners' },
    { table: 'receiptsettings', coll: 'receiptSettings' },
    { table: 'branches', coll: 'branches' },
    { table: 'counters', coll: 'branch_counters' },
    { table: 'coupons', coll: 'coupons' },
    { table: 'kitchensections', coll: 'kitchen_sections' },
    { table: 'clientconfigs', coll: 'clientConfigs' },
    { table: 'restaurantsettings', coll: 'restaurantSettings' },
    { table: 'securityconfigs', coll: 'securityConfigs' },
    { table: 'ledgersettlements', coll: 'ledger_settlements' },
    { table: 'analyticsvaults', coll: 'analytics_vault' },
    { table: 'companies', coll: 'companies' }
  ];

  for (const mapping of syncMappings) {
    try {
      if (mapping.isDeletion) {
        const rows = await sqliteDb.all(`SELECT * FROM deletionlogs WHERE syncStatus = 'pending' LIMIT 10`);
        for (const row of rows) {
          const logData = JSON.parse(row.data);
          console.log(`🗑️ Syncing SQLite deletion for ${logData.collectionName}/${logData.itemId}...`);
          try {
            await db.collection(logData.collectionName).doc(logData.itemId).delete();
            await sqliteDb.run(`UPDATE deletionlogs SET syncStatus = 'synced' WHERE id = ?`, [row.id]);
            console.log(`✅ Deleted from Cloud (SQLite path): ${logData.collectionName}/${logData.itemId}`);
          } catch (error) {
            if (error.code === 5 || error.message.includes('NOT_FOUND')) {
              await sqliteDb.run(`UPDATE deletionlogs SET syncStatus = 'synced' WHERE id = ?`, [row.id]);
            } else {
              throw error;
            }
          }
        }
        continue;
      }

      const rows = await sqliteDb.all(
        `SELECT * FROM ${mapping.table} WHERE syncStatus = 'pending' LIMIT 10`
      );
      if (rows.length === 0) continue;

      for (const row of rows) {
        const id = row.id;
        const dataObj = JSON.parse(row.data);

        // Remove local/mongo fields
        delete dataObj._id;
        delete dataObj.__v;
        delete dataObj.isSynced;

        if (mapping.table === 'products' && dataObj.name && !dataObj.title) {
          dataObj.title = dataObj.name;
        }
        if (mapping.table === 'walletlogs' && dataObj.timestamp) {
          dataObj.timestamp = new Date(dataObj.timestamp);
        }

        await db.collection(mapping.coll).doc(id).set({
          ...dataObj,
          syncedAt: admin.firestore.FieldValue.serverTimestamp()
        }, { merge: true });

        await sqliteDb.run(
          `UPDATE ${mapping.table} SET syncStatus = 'synced' WHERE id = ?`,
          [id]
        );
        console.log(`✅ Synced SQLite ${mapping.table} record: ${id}`);
      }
    } catch (err) {
      console.error(`❌ SQLite Sync Error for ${mapping.table}:`, err.message);
    }
  }
};

const startSyncEngine = () => {
  console.log('⚡ Sync Engine Monitor Started...');
  
  if (syncEnabled) {
    startCloudToLocalSync().catch(err => {
      console.error('❌ Cloud-to-Local background sync initial setup failed:', err.message);
    });
  }

  setInterval(async () => {
    const dbType = process.env.DATABASE_TYPE || 'mongodb';
    if (dbType === 'sqlite') {
      await syncSqliteToCloud();
    } else {
      await syncOrdersToCloud();
      await syncInventoryToCloud();
      await syncHistoryToCloud();
      await syncProductsToCloud();
      await syncCategoriesToCloud();
      await syncCompaniesToCloud();
      await syncDealsToCloud();
      await syncTablesToCloud();
      await syncExpensesToCloud();
      await syncSuppliersToCloud();
      await syncSupplierTransactionsToCloud();
      await syncStaffToCloud();
      await syncAttendanceToCloud();
      await syncFinanceAccountsToCloud();
      await syncFinanceTransactionsToCloud();
      await syncShiftsToCloud();
      await syncReceiptSettingsToCloud();
      await syncBranchesToCloud();
      await syncBranchCountersToCloud();
      await syncCouponsToCloud();
      await syncKitchenSectionsToCloud();
      await syncClientConfigsToCloud();
      await syncRestaurantSettingsToCloud();
      await syncSecurityConfigsToCloud();
      await syncLedgerSettlementsToCloud();
      await syncWalletLogsToCloud();
      await syncAnalyticsVaultToCloud();
      await processDeletions();
    }
  }, 10000); // 10 seconds interval
};

const updateBranchTunnelUrl = async (tunnelUrl, explicitBranchId = null) => {
  try {
    const branchId = explicitBranchId || process.env.BRANCH_ID || 'branch_default';
    if (!branchId || !tunnelUrl) return;

    // 1. Update local DB (MongoDB or SQLite) Branch document
    try {
      await Branch.updateOne(
        { id: branchId },
        { $set: { tunnelUrl: tunnelUrl, isSynced: false } },
        { upsert: true }
      );
      
      console.log(`✅ [local-server] Local Branch ${branchId} tunnelUrl updated to: ${tunnelUrl}`);
    } catch (localErr) {
      console.warn(`⚠️ [local-server] Failed to update local DB branch tunnelUrl:`, localErr.message);
    }

    // 2. Direct real-time sync to Firestore if Cloud Sync is enabled
    if (syncEnabled && db) {
      await db.collection('branches').doc(branchId).set({
        id: branchId,
        tunnelUrl: tunnelUrl,
        lastUpdated: admin.firestore.FieldValue.serverTimestamp()
      }, { merge: true });
      console.log(`✅ [local-server] Firestore Branch ${branchId} tunnelUrl updated directly to: ${tunnelUrl}`);
    }
  } catch (error) {
    console.error('❌ [local-server] Error updating branch tunnelUrl:', error.message);
  }
};

module.exports = { startSyncEngine, updateBranchTunnelUrl };

