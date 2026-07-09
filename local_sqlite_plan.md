# Local Server SQLite Integration Plan

This document outlines the proposal, architecture, and step-by-step implementation plan for integrating SQLite database support directly into the local Node.js Express server (`local-server`).

---

## 📐 Current Architecture vs. Proposed Architecture

### 1. Current Workflow (MongoDB Local Cache)
Currently, the local Express server ([server.js](file:///d:/hafizsons/local-server/server.js)) uses MongoDB (via Mongoose) as the local database cache. SQLite is managed entirely on the client side (Capacitor/IndexedDB) for offline operations.

```mermaid
graph TD
    ReactApp[React/TypeScript Frontend] -->|API Requests| LocalExpress[Local Express Server]
    LocalExpress -->|Mongoose queries| MongoDB[(Local MongoDB Service)]
    ReactApp -->|Capacitor SQLite| IndexedDB[(Browser IndexedDB / Native Sandbox)]
```

### 2. Proposed Workflow (Direct SQLite on Local Server)
With this update, the local Express server can directly read/write from the local SQLite `.db` file (e.g. `flowsaas_pos_db.db` stored on the laptop). The frontend queries the local server via REST API endpoints, and the server executes SQL statements against SQLite.

```mermaid
graph TD
    ReactApp[React/TypeScript Frontend] -->|HTTP GET/POST| LocalExpress[Local Express Server]
    LocalExpress -->|sqlite3 driver| LocalSQLite[(SQLite Database File .db)]
```

---

## 🛠️ Step-by-Step Implementation Details

### Step 1: Install Dependencies
We need to add the SQLite runtime and wrapper libraries inside the local-server project ([package.json](file:///d:/hafizsons/local-server/package.json)).
- **`sqlite3`**: The binary-wrapped Node.js SQLite client.
- **`sqlite`**: A clean, promise-based wrapper for `sqlite3` to allow `async/await`.

```bash
cd local-server
pnpm add sqlite3 sqlite
```

---

### Step 2: Initialize Database Connection in `server.js`
Inside [server.js](file:///d:/hafizsons/local-server/server.js), add the database connection pool setup and run table verification scripts on launch.

```javascript
const sqlite3 = require('sqlite3').verbose();
const { open } = require('sqlite');
const path = require('path');

let sqliteDb;

async function initSqlite() {
    try {
        // Points to the local file stored in the application directory
        sqliteDb = await open({
            filename: path.join(__dirname, 'flowsaas_pos_db.db'),
            driver: sqlite3.Database
        });
        console.log('✅ SQLite database connected on local server!');

        // Ensure schemas exist on startup (id, json data, and metadata fields)
        await sqliteDb.exec(`
            CREATE TABLE IF NOT EXISTS orders (
                id TEXT PRIMARY KEY NOT NULL, 
                data TEXT NOT NULL, 
                updatedAt TEXT, 
                syncStatus TEXT DEFAULT 'pending'
            );
            CREATE TABLE IF NOT EXISTS products (
                id TEXT PRIMARY KEY NOT NULL, 
                data TEXT NOT NULL, 
                updatedAt TEXT, 
                syncStatus TEXT DEFAULT 'synced'
            );
        `);
    } catch (err) {
        console.error('❌ Failed to initialize SQLite database:', err.message);
    }
}

initSqlite();
```

---

### Step 3: Create Express REST Endpoints
We expose HTTP endpoints that execute SQL queries and return the rows in standard JSON format:

#### 1. Fetch Records (GET)
```javascript
app.get('/api/sqlite/orders', async (req, res) => {
    try {
        if (!sqliteDb) return res.status(500).json({ success: false, error: 'Database not initialized' });

        const rows = await sqliteDb.all('SELECT * FROM orders');
        
        // Parse JSON strings back into objects
        const parsedRows = rows.map(row => ({
            id: row.id,
            updatedAt: row.updatedAt,
            syncStatus: row.syncStatus,
            data: JSON.parse(row.data)
        }));

        res.json({ success: true, data: parsedRows });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});
```

#### 2. Insert/Upsert Records (POST)
```javascript
app.post('/api/sqlite/orders', async (req, res) => {
    try {
        if (!sqliteDb) return res.status(500).json({ success: false, error: 'Database not initialized' });

        const { id, data, updatedAt, syncStatus } = req.body;
        
        await sqliteDb.run(
            `INSERT INTO orders (id, data, updatedAt, syncStatus) 
             VALUES (?, ?, ?, ?) 
             ON CONFLICT(id) DO UPDATE SET 
                data = excluded.data, 
                updatedAt = excluded.updatedAt, 
                syncStatus = excluded.syncStatus`,
            [id, JSON.stringify(data), updatedAt, syncStatus || 'pending']
        );

        res.json({ success: true, message: 'Order successfully saved to SQLite' });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});
```

---

### Step 4: Frontend API Call Integration
On the client side (React App), you can fetch or push data directly to these routes:

```typescript
// Fetching orders
const response = await fetch('http://localhost:3001/api/sqlite/orders');
const json = await response.json();
if (json.success) {
    const orders = json.data;
    console.log("Local SQLite Orders:", orders);
}
```

---

## 🎨 Feature Toggle (White-Label / Client Config)

According to white-labeling rules, this integration should be toggleable at runtime. We will protect this feature using the `clientConfig` toggle.

```typescript
// Example: Checking if feature is enabled in ClientConfig context
const { config } = useConfig();

if (config?.features?.useLocalServerSqlite) {
    // Call server API endpoints
    await saveOrderToLocalServerSqlite(orderData);
} else {
    // Fallback to IndexedDB (Client SQLite) or default local Mongo Cache
    await sqliteService.run('INSERT INTO orders...');
}
```

---

## ⏳ Estimated Timeline (1.5 - 2 Hours)

| Task | Description | Est. Time |
| :--- | :--- | :--- |
| **Dependencies & Setup** | Install npm packages and configure basic environment parameters. | 15 mins |
| **DB Initialization Setup** | Create database connection initialization wrapper inside [server.js](file:///d:/hafizsons/local-server/server.js). | 20 mins |
| **Express Route Handlers** | Build REST APIs for CRUD operations on crucial tables (Orders, Products, Branches, etc.). | 45 mins |
| **Feature Configuration** | Integrate the dynamic `clientConfig` toggle checks. | 15 mins |
| **Verification & Testing** | Run tests, execute raw SQL calls, and check database files using DB Browser for SQLite. | 25 mins |
