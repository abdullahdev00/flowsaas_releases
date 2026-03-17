# 🚀 Hafizsons POS - Local Offline Server Architecture (Hybrid Sync)

This document outlines the step-by-step master plan to implement a fully offline-capable POS ecosystem. It ensures that 5-10 waiters, 2-3 cashiers, and 5-6 kitchen printers can all communicate seamlessly **without internet**, while still backing up to Firebase Cloud whenever internet is available.

---

## 🏗️ 1. Architecture Overview (The "Hybrid Edge")

Currently, all apps (Waiter, Cashier, Admin) connect directly to Firebase Cloud. 
In the **new architecture**, the main Cashier PC becomes the "Local Server" (Edge Node). 

```mermaid
graph TD
    subgraph Local LAN Network (No Internet Required)
        W1[📱 Waiter Tablet 1] -->|Wi-Fi| R[📶 Local Wi-Fi Router]
        W2[📱 Waiter Tablet 2] -->|Wi-Fi| R
        W3[📱 Waiter Tablet 3] -->|Wi-Fi| R
        
        R <-->|LAN/Wi-Fi| C1[💻 Cashier PC 1 - Main Server]
        R -->|LAN/Wi-Fi| C2[💻 Cashier PC 2]
        
        C1 -->|Commands| R
        R -->|LAN| P1[🖨️ Kitchen Printer 1]
        R -->|LAN| P2[🖨️ Bar Printer]
    end

    subgraph The Internet
        C1 -.->|Background Sync when online| FB[(🔥 Firebase Cloud)]
        FB -.->|Fetches Reports| A[🌍 Owner/Admin anywhere]
    end
```

### Key Concepts:
1. **The Brain (Cashier PC):** Runs a hidden local Node.js server inside the Electron App.
2. **The Database:** Uses a local NoSQL database (like PouchDB or NeDB) on the Cashier PC for instant offline reads/writes that perfectly mirrors Firebase's document structure.
3. **The Sync Engine:** A background service that watches the local database and quietly uploads everything to Firebase when internet is detected.

---

## 🗺️ 2. Step-by-Step Implementation Plan

To prevent disrupting the current working system, we will implement this in **Phases**.

### Phase 1: Standup the Local Server 🖥️
The goal of this phase is to bundle a local backend with the Electron app.
1. **Add Express.js & Local NoSQL DB:** Install `express` and a lightweight NoSQL DB like `pouchdb` or `nedb` into the `admin` app.
2. **Start Server on Boot:** Modify `electron-main.cjs` so that when the Cashier opens the POS, it automatically starts a background Node.js server on a local port (e.g., `http://192.168.1.100:3000`).
3. **Local Database Schema:** Mirror the Firebase collections (Orders, Inventory, Staff) directly into local NoSQL collections. Since both are JSON-based, this requires zero data transformation or schema mapping!
4. **Data Seeding:** When the system first connects, pull down the entire menu, staff list, and settings from Firebase and store them directly as JSON documents in the local NoSQL DB.

### Phase 2: Refactor the Waiter/Customer Apps 📱
The goal is to stop pointing Waiters to Firebase directly, and point them to the Cashier PC.
1. **Connection Setup:** Add a settings screen in the Waiter App asking for the "Server IP Address" (e.g., `192.168.x.x`).
2. **API Layer Replacement:** Replace the `getDocs(collection(db, 'orders'))` Firebase calls with standard REST/WebSocket API calls (e.g., `axios.get('http://192.168.1.100:3000/api/orders')`).
3. **Real-time Updates (Socket.io):** Implement WebSockets so that when a new order is placed, it instantly pops up on the Cashier's screen locally without refreshing.

### Phase 3: Hardware Integration (Printers) 🖨️
Because everything is now local, printing becomes completely bulletproof.
1. **Print Queues:** When the local Cashier API receives an order from a Waiter, it immediately formats the receipt and pushes it directly to the Kitchen network printers via IP.
2. **Status Acknowledgement:** If a printer runs out of paper, the local server will know and send an alert to the Waiter and Cashier screens.

### Phase 4: The Sync Engine (Cloud Backup) ☁️
This ensures the Owner can still see live reports from home.
1. **Job Queue:** Every time an order is completed, the local server saves it to the local NoSQL DB and adds an entry to a `sync_queue` collection.
2. **Connection Monitoring:** The Electron app constantly pings `8.8.8.8` to check if the internet is alive.
3. **Upload Worker:** Once internet is detected, the server starts popping items off the `sync_queue` and quietly pushing them up to Firebase using the Admin SDK.

---

## 🛠️ Required Tech Stack Adjustments

- **Frontend:** React, Zustand (Remains the same)
- **Local Desktop:** Electron + Node.js (Express)
- **Local DB:** PouchDB / NeDB (Pure NoSQL, stores data exactly like Firebase, no strict schemas, instant JSON writes)
- **Realtime Comms:** Socket.io (To replace Firebase's `onSnapshot` locally)
- **Cloud DB:** Firebase Firestore (Remains identical, just acts as a master backup now)

## 📋 The First Action Item (When you're ready to begin)
Whenever we decide to start this, the very first task will be:
**"Configure an Express.js server inside `electron-main.cjs` that hosts a simple API and can connect to a local NoSQL database collection."**
