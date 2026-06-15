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
    'counters', COUNT(*) FROM counters UNION ALL SELECT 
    'coupons', COUNT(*) FROM coupons UNION ALL SELECT 
    'customers', COUNT(*) FROM customers UNION ALL SELECT 
    'deals', COUNT(*) FROM deals UNION ALL SELECT 
    'expenses', COUNT(*) FROM expenses UNION ALL SELECT 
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

### 11. Finance Transactions
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM financetransactions LIMIT 10")
```

### 12. Inventories (Stock Levels)
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM inventories LIMIT 10")
```

### 13. Inventory Histories (Stock Logs)
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM inventoryhistories LIMIT 10")
```

### 14. Kitchen Sections
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM kitchensections LIMIT 10")
```

### 15. Ledger Settlements
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM ledgersettlements LIMIT 10")
```

### 16. Orders (Checkout Log)
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM orders LIMIT 10")
```

### 17. Products (Catalog)
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM products LIMIT 10")
```

### 18. Receipt Settings
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM receiptsettings LIMIT 10")
```

### 19. Restaurant Settings
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM restaurantsettings LIMIT 10")
```

### 20. Security Configs
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM securityconfigs LIMIT 10")
```

### 21. Staff Attendances
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM staffattendances LIMIT 10")
```

### 22. Suppliers
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM suppliers LIMIT 10")
```

### 23. Supplier Transactions
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM suppliertransactions LIMIT 10")
```

### 24. Dining Tables
```javascript
await debugSqlite("SELECT id, data, updatedAt, syncStatus FROM tables LIMIT 10")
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
