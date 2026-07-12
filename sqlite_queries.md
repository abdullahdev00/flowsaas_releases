# SQLite Local Database Debugging Cheatsheet

This cheatsheet contains ready-to-run queries you can copy and paste directly into your browser console to inspect the local SQLite database.

> [!NOTE]
> Make sure the **SQLite Protocol** is toggled **ON** in the configuration modal and you have synced or placed some orders before running these queries.

---

## 🛠️ Global & Metadata Queries

### List All Tables
```javascript
await debugSqlite("SELECT name FROM sqlite_master WHERE type='table'")
```

### Table Counts (Check Data Distribution)
```javascript
await debugSqlite(`
  SELECT 
    'admins' as name, COUNT(*) as count FROM admins UNION ALL SELECT 
    'analyticsvaults', COUNT(*) FROM analyticsvaults UNION ALL SELECT 
    'branches', COUNT(*) FROM branches UNION ALL SELECT 
    'categories', COUNT(*) FROM categories UNION ALL SELECT 
    'clientconfigs', COUNT(*) FROM clientconfigs UNION ALL SELECT 
    'companies', COUNT(*) FROM companies UNION ALL SELECT 
    'counters', COUNT(*) FROM counters UNION ALL SELECT 
    'coupons', COUNT(*) FROM coupons UNION ALL SELECT 
    'customers', COUNT(*) FROM customers UNION ALL SELECT 
    'deals', COUNT(*) FROM deals UNION ALL SELECT 
    'expenses', COUNT(*) FROM expenses UNION ALL SELECT 
    'financeaccounts', COUNT(*) FROM financeaccounts UNION ALL SELECT 
    'financetransactions', COUNT(*) FROM financetransactions UNION ALL SELECT 
    'inventories', COUNT(*) FROM inventories UNION ALL SELECT 
    'inventoryhistories', COUNT(*) FROM inventoryhistories UNION ALL SELECT 
    'kitchensections', COUNT(*) FROM kitchensections UNION ALL SELECT 
    'ledgersettlements', COUNT(*) FROM ledgersettlements UNION ALL SELECT 
    'orders', COUNT(*) FROM orders UNION ALL SELECT 
    'products', COUNT(*) FROM products UNION ALL SELECT 
    'receiptsettings', COUNT(*) FROM receiptsettings UNION ALL SELECT 
    'restaurantsettings', COUNT(*) FROM restaurantsettings UNION ALL SELECT 
    'securityconfigs', COUNT(*) FROM securityconfigs UNION ALL SELECT 
    'staffattendances', COUNT(*) FROM staffattendances UNION ALL SELECT 
    'suppliers', COUNT(*) FROM suppliers UNION ALL SELECT 
    'suppliertransactions', COUNT(*) FROM suppliertransactions UNION ALL SELECT 
    'tables', COUNT(*) FROM tables
`)
```

### Check Pending Offline Records (Unsynced Transactions)
```javascript
await debugSqlite("SELECT 'orders' as tbl, COUNT(*) as pending FROM orders WHERE syncStatus = 'pending' UNION ALL SELECT 'inventoryhistories', COUNT(*) FROM inventoryhistories WHERE syncStatus = 'pending'")
```

---

## 📋 Collection-Specific Queries

Copy and run any of these snippets in your browser console to view the first 10 records of a collection.

### 1. Admins / Staff Users
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM admins LIMIT 10")
```

### 2. Analytics Vaults
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM analyticsvaults LIMIT 10")
```

### 3. Branches
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM branches LIMIT 10")
```

### 4. Categories
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM categories LIMIT 10")
```

### 5. Client Configs
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM clientconfigs LIMIT 10")
```

### 6. Counters & Order Sequences
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM counters LIMIT 10")
```

### 7. Coupons
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM coupons LIMIT 10")
```

### 8. Customers
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM customers LIMIT 10")
```

### 9. Deals & Bundles
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM deals LIMIT 10")
```

### 10. Expenses
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM expenses LIMIT 10")
```

### 11. Finance Accounts
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM financeaccounts LIMIT 10")
```

### 12. Finance Transactions
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM financetransactions LIMIT 10")
```

### 13. Inventories (Stock Levels)
```javascript
// Get all inventories (limit 10)
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM inventories LIMIT 10")

// Get only unsynced/pending inventories
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM inventories WHERE syncStatus = 'pending'")
```

### 14. Inventory Histories (Stock Logs)
```javascript
// Get all inventory history logs (limit 10)
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM inventoryhistories LIMIT 10")

// Get only unsynced/pending inventory history logs
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM inventoryhistories WHERE syncStatus = 'pending'")
```

### 15. Kitchen Sections
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM kitchensections LIMIT 10")
```

### 16. Ledger Settlements
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM ledgersettlements LIMIT 10")
```

### 17. Orders (Checkout Log)
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM orders LIMIT 10")
```

### 18. Products (Catalog)
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM products LIMIT 10")
```

### 19. Receipt Settings
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM receiptsettings LIMIT 10")
```

### 20. Restaurant Settings
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM restaurantsettings LIMIT 10")
```

### 21. Security Configs
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM securityconfigs LIMIT 10")
```

### 22. Staff Attendances
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM staffattendances LIMIT 10")
```

### 23. Suppliers
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM suppliers LIMIT 10")
```

### 24. Supplier Transactions
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM suppliertransactions LIMIT 10")
```

### 25. Dining Tables
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM tables LIMIT 10")
```

### 26. Companies
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM companies LIMIT 10")
```

---

## 🔍 Useful Diagnostic Queries

### Find a Specific Product by ID or Name
```javascript
// Query raw JSON content in SQLite using ->> operator
await debugSqlite("SELECT id, data->>'name' as name, data->>'price' as price FROM products WHERE data->>'name' LIKE '%burger%'")
```

### Find Pending Orders and Render Details
```javascript
const pending = await window.debugSqlite("SELECT id, data FROM orders WHERE syncStatus = 'pending'");
console.table(pending.map(row => {
    const o = JSON.parse(row.data);
    return {
        ID: row.id,
        "Order No": o.orderNumber,
        Total: o.total,
        Items: o.items.map(i => `${i.name} (x${i.quantity})`).join(', ')
    };
}));
```

### Reset / Clear a Table (e.g. Orders Table for Testing)
```javascript
await debugSqlite("DELETE FROM orders")
```

---

## 💾 How to Download / Export the .db Database File

Depending on which environment you are using the app in, you can download the local SQLite database file (`flowsaas_pos_db.db`) using the following methods:

### 1. Directly from the UI (Web / PWA / Electron)
1. Open the **Server Configuration** modal (click the database gear/icon).
2. Ensure **SQLite Protocol** is toggled **ON**.
3. Under the **SQLite Protocol** card, click the **Download Database (.db)** button.
4. The file will be compiled from IndexedDB and downloaded directly by your browser.

### 2. From Chrome DevTools Console (Web / PWA / Electron)
If you prefer using the browser console:
1. Open Chrome DevTools (`F12` or right-click -> `Inspect`).
2. Go to the **Console** tab.
3. Execute the following command:
   ```javascript
   await downloadDatabase()
   ```
4. The file `flowsaas_pos_db.db` will download immediately.

### 3. On Android (APK / Device / Emulator)
Since Android stores native SQLite databases inside the application's private sandbox, you can extract it via ADB/Android Studio:
1. Connect your Android device to your PC with **USB Debugging** enabled.
2. Open **Android Studio**.
3. Open the **Device File Explorer** panel (located in the bottom-right sidebar, or go to `View -> Tool Windows -> Device File Explorer`).
4. Navigate to the following directory:
   `/data/data/com.techdine.pos/databases/`  *(or matching package name, e.g. `com.techdine.flowsaas`)*
5. Find the file named **`flowsaas_pos_db`** (and companion files `-wal`/`-journal` if they exist).
6. Right-click the file, select **Save As...**, and save it to your computer.
7. Open the saved file using any SQLite browser (e.g. **DB Browser for SQLite**).


// run this in console 
```javascript
(async () => {
  const service = window.sqliteService;
  if (!service) {
    console.error("sqliteService available nahi hai. SQLite Protocol toggled ON hona chahiye!");
    return;
  }
  
  console.log("Fetching mock products...");
  const res = await fetch('/mock_products_1000.json');
  const { categories, products } = await res.json();
  
  console.log(`Loaded ${categories.length} categories and ${products.length} products. Seeding into SQLite...`);
  
  const now = new Date().toISOString();
  
  // 1. Categories Seed Karein
  await service.transaction(async (dbInstance) => {
    for (const cat of categories) {
      const dataStr = JSON.stringify(cat);
      await dbInstance.run(
        'INSERT INTO categories (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
        [cat.id, dataStr, now, 'synced']
      );
    }
    console.log("✅ Categories successfully seed ho gayin.");
  });

  // 2. Products Seed Karein
  await service.transaction(async (dbInstance) => {
    for (const prod of products) {
      const dataStr = JSON.stringify(prod);
      await dbInstance.run(
        'INSERT INTO products (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
        [prod.id, dataStr, now, 'synced']
      );
    }
    console.log("✅ Products successfully seed ho gaye.");
  });
  
  console.log("🎉 SQLite seeding complete! Page refresh karlein taa-ke new menu items render ho jayein.");
})();
```
```javascript
await sqliteService.execute(`
  DELETE FROM admins;
  DELETE FROM analyticsvaults;
  DELETE FROM branches;
  DELETE FROM categories;
  DELETE FROM clientconfigs;
  DELETE FROM companies;
  DELETE FROM counters;
  DELETE FROM coupons;
  DELETE FROM customers;
  DELETE FROM deals;
  DELETE FROM expenses;
  DELETE FROM financeaccounts;
  DELETE FROM financetransactions;
  DELETE FROM inventories;
  DELETE FROM inventoryhistories;
  DELETE FROM kitchensections;
  DELETE FROM ledgersettlements;
  DELETE FROM orders;
  DELETE FROM products;
  DELETE FROM receiptsettings;
  DELETE FROM restaurantsettings;
  DELETE FROM securityconfigs;
  DELETE FROM staffattendances;
  DELETE FROM suppliers;
  DELETE FROM suppliertransactions;
  DELETE FROM tables;
`);
```
console.log("Alhumdullilah, all local tables cleared successfully!");
```

---

## 💻 Ready-to-Run Node CLI Commands for Every Table

You can run these commands directly in your Windows Terminal / PowerShell (inside the `local-server` directory) to query the database tables instantly.

### 1. Admins / Staff Users
```bash
node -e "const { open } = require('sqlite'); const sqlite3 = require('sqlite3'); open({ filename: 'flowsaas_pos_db.db', driver: sqlite3.Database }).then(async db => { console.table(await db.all('SELECT id, updatedAt, syncStatus FROM admins LIMIT 10')); })"
```

### 2. Analytics Vaults
```bash
node -e "const { open } = require('sqlite'); const sqlite3 = require('sqlite3'); open({ filename: 'flowsaas_pos_db.db', driver: sqlite3.Database }).then(async db => { console.table(await db.all('SELECT id, updatedAt, syncStatus FROM analyticsvaults LIMIT 10')); })"
```

### 3. Branches
```bash
node -e "const { open } = require('sqlite'); const sqlite3 = require('sqlite3'); open({ filename: 'flowsaas_pos_db.db', driver: sqlite3.Database }).then(async db => { console.table(await db.all('SELECT id, updatedAt, syncStatus FROM branches LIMIT 10')); })"
```

### 4. Categories
```bash
node -e "const { open } = require('sqlite'); const sqlite3 = require('sqlite3'); open({ filename: 'flowsaas_pos_db.db', driver: sqlite3.Database }).then(async db => { console.table(await db.all('SELECT id, updatedAt, syncStatus FROM categories LIMIT 10')); })"
```

### 5. Client Configs
```bash
node -e "const { open } = require('sqlite'); const sqlite3 = require('sqlite3'); open({ filename: 'flowsaas_pos_db.db', driver: sqlite3.Database }).then(async db => { console.table(await db.all('SELECT id, updatedAt, syncStatus FROM clientconfigs LIMIT 10')); })"
```

### 6. Companies
```bash
node -e "const { open } = require('sqlite'); const sqlite3 = require('sqlite3'); open({ filename: 'flowsaas_pos_db.db', driver: sqlite3.Database }).then(async db => { console.table(await db.all('SELECT id, updatedAt, syncStatus FROM companies LIMIT 10')); })"
```

### 7. Counters
```bash
node -e "const { open } = require('sqlite'); const sqlite3 = require('sqlite3'); open({ filename: 'flowsaas_pos_db.db', driver: sqlite3.Database }).then(async db => { console.table(await db.all('SELECT id, updatedAt, syncStatus FROM counters LIMIT 10')); })"
```

### 8. Coupons
```bash
node -e "const { open } = require('sqlite'); const sqlite3 = require('sqlite3'); open({ filename: 'flowsaas_pos_db.db', driver: sqlite3.Database }).then(async db => { console.table(await db.all('SELECT id, updatedAt, syncStatus FROM coupons LIMIT 10')); })"
```

### 9. Customers
```bash
node -e "const { open } = require('sqlite'); const sqlite3 = require('sqlite3'); open({ filename: 'flowsaas_pos_db.db', driver: sqlite3.Database }).then(async db => { console.table(await db.all('SELECT id, updatedAt, syncStatus FROM customers LIMIT 10')); })"
```

### 10. Deals
```bash
node -e "const { open } = require('sqlite'); const sqlite3 = require('sqlite3'); open({ filename: 'flowsaas_pos_db.db', driver: sqlite3.Database }).then(async db => { console.table(await db.all('SELECT id, updatedAt, syncStatus FROM deals LIMIT 10')); })"
```

### 11. Expenses
```bash
node -e "const { open } = require('sqlite'); const sqlite3 = require('sqlite3'); open({ filename: 'flowsaas_pos_db.db', driver: sqlite3.Database }).then(async db => { console.table(await db.all('SELECT id, updatedAt, syncStatus FROM expenses LIMIT 10')); })"
```

### 12. Finance Accounts
```bash
node -e "const { open } = require('sqlite'); const sqlite3 = require('sqlite3'); open({ filename: 'flowsaas_pos_db.db', driver: sqlite3.Database }).then(async db => { console.table(await db.all('SELECT id, updatedAt, syncStatus FROM financeaccounts LIMIT 10')); })"
```

### 13. Finance Transactions
```bash
node -e "const { open } = require('sqlite'); const sqlite3 = require('sqlite3'); open({ filename: 'flowsaas_pos_db.db', driver: sqlite3.Database }).then(async db => { console.table(await db.all('SELECT id, updatedAt, syncStatus FROM financetransactions LIMIT 10')); })"
```

### 14. Inventories
```bash
node -e "const { open } = require('sqlite'); const sqlite3 = require('sqlite3'); open({ filename: 'flowsaas_pos_db.db', driver: sqlite3.Database }).then(async db => { console.table(await db.all('SELECT id, updatedAt, syncStatus FROM inventories LIMIT 10')); })"
```

### 15. Inventory Histories
```bash
node -e "const { open } = require('sqlite'); const sqlite3 = require('sqlite3'); open({ filename: 'flowsaas_pos_db.db', driver: sqlite3.Database }).then(async db => { console.table(await db.all('SELECT id, updatedAt, syncStatus FROM inventoryhistories LIMIT 10')); })"
```

### 16. Kitchen Sections
```bash
node -e "const { open } = require('sqlite'); const sqlite3 = require('sqlite3'); open({ filename: 'flowsaas_pos_db.db', driver: sqlite3.Database }).then(async db => { console.table(await db.all('SELECT id, updatedAt, syncStatus FROM kitchensections LIMIT 10')); })"
```

### 17. Ledger Settlements
```bash
node -e "const { open } = require('sqlite'); const sqlite3 = require('sqlite3'); open({ filename: 'flowsaas_pos_db.db', driver: sqlite3.Database }).then(async db => { console.table(await db.all('SELECT id, updatedAt, syncStatus FROM ledgersettlements LIMIT 10')); })"
```

### 18. Orders
```bash
node -e "const { open } = require('sqlite'); const sqlite3 = require('sqlite3'); open({ filename: 'flowsaas_pos_db.db', driver: sqlite3.Database }).then(async db => { console.table(await db.all('SELECT id, updatedAt, syncStatus FROM orders LIMIT 10')); })"
```

### 19. Products
```bash
node -e "const { open } = require('sqlite'); const sqlite3 = require('sqlite3'); open({ filename: 'flowsaas_pos_db.db', driver: sqlite3.Database }).then(async db => { console.table(await db.all('SELECT id, updatedAt, syncStatus FROM products LIMIT 10')); })"
```

### 20. Receipt Settings
```bash
node -e "const { open } = require('sqlite'); const sqlite3 = require('sqlite3'); open({ filename: 'flowsaas_pos_db.db', driver: sqlite3.Database }).then(async db => { console.table(await db.all('SELECT id, updatedAt, syncStatus FROM receiptsettings LIMIT 10')); })"
```

### 21. Restaurant Settings
```bash
node -e "const { open } = require('sqlite'); const sqlite3 = require('sqlite3'); open({ filename: 'flowsaas_pos_db.db', driver: sqlite3.Database }).then(async db => { console.table(await db.all('SELECT id, updatedAt, syncStatus FROM restaurantsettings LIMIT 10')); })"
```

### 22. Security Configs
```bash
node -e "const { open } = require('sqlite'); const sqlite3 = require('sqlite3'); open({ filename: 'flowsaas_pos_db.db', driver: sqlite3.Database }).then(async db => { console.table(await db.all('SELECT id, updatedAt, syncStatus FROM securityconfigs LIMIT 10')); })"
```

### 23. Staff Attendances
```bash
node -e "const { open } = require('sqlite'); const sqlite3 = require('sqlite3'); open({ filename: 'flowsaas_pos_db.db', driver: sqlite3.Database }).then(async db => { console.table(await db.all('SELECT id, updatedAt, syncStatus FROM staffattendances LIMIT 10')); })"
```

### 24. Suppliers
```bash
node -e "const { open } = require('sqlite'); const sqlite3 = require('sqlite3'); open({ filename: 'flowsaas_pos_db.db', driver: sqlite3.Database }).then(async db => { console.table(await db.all('SELECT id, updatedAt, syncStatus FROM suppliers LIMIT 10')); })"
```

### 25. Supplier Transactions
```bash
node -e "const { open } = require('sqlite'); const sqlite3 = require('sqlite3'); open({ filename: 'flowsaas_pos_db.db', driver: sqlite3.Database }).then(async db => { console.table(await db.all('SELECT id, updatedAt, syncStatus FROM suppliertransactions LIMIT 10')); })"
```

### 26. Dining Tables
```bash
node -e "const { open } = require('sqlite'); const sqlite3 = require('sqlite3'); open({ filename: 'flowsaas_pos_db.db', driver: sqlite3.Database }).then(async db => { console.table(await db.all('SELECT id, updatedAt, syncStatus FROM tables LIMIT 10')); })"
```