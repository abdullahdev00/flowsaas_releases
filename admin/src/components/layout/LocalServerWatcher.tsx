import { useEffect, useState, useRef } from 'react';
import { useMenuStore } from '../../store/useMenuStore';
import { useLocalServerStore } from '../../store/useLocalServerStore';
import { db } from '../../firebase';
import {
    doc,
    setDoc,
    serverTimestamp,
    Timestamp,
    onSnapshot,
    query,
    collection,
    where,
    orderBy,
    runTransaction,
    writeBatch,
    type QuerySnapshot,
} from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';
import { useNotificationStore } from '../../store/useNotificationStore';
import { BrowserDataService } from '../../services/browserDb';
import { useConfig } from '../../context/ConfigContext';


declare global {
    interface Window {
        electronAPI?: {
            getLocalIP: () => Promise<any[]>;
            isMainHost: () => boolean;
        };
        isElectron?: boolean;
    }
}

const isElectron = !!window.isElectron;

/**
 * 📡 LocalServerWatcher 
 * Automatically seeds the local PouchDB NoSQL instance from Firebase whenever the menu updates.
 * Also handles IP Discovery and Synchronization state.
 */
export default function LocalServerWatcher() {
    const { products, categories, deals, tables, isSynced } = useMenuStore();
    const { 
        localServerIp, isServerOnline, setServerOnline, 
        mongoIp, setMongoOnline, isMongoLocalEnabled, isLocalServerEnabled,
        autoSync,
        setBroadcastedIp, setLastBroadcastTime, setDetectedInterface, setDetectedIps,
        deviceRole, isLocalFirst,
        printBridgeIp, isPrintBridgeEnabled, setPrintBridgeOnline
    } = useLocalServerStore();
    const activeLocalIp = isMongoLocalEnabled 
        ? (mongoIp || 'localhost')
        : (localServerIp || 'localhost');
    const LOCAL_API = `http://${activeLocalIp}:3001/api`;
    
    // Status: 'checking' | 'offline' | 'syncing' | 'synced' | 'error'
    const [status, setStatus] = useState<'checking' | 'offline' | 'syncing' | 'synced' | 'error'>('checking');
 
    const isDev = import.meta.env.MODE === 'development';
    const lastSyncHash = useRef(''); 
 
    const { activeBranchId } = useAuth();
    const { features } = useConfig();

    // 1. 🔍 Local IP Discovery Logic (Electron Only - No Firebase)
    useEffect(() => {
        const { deviceRole } = useLocalServerStore.getState();
        
        // A. If we are the MAIN HOST (Server), discover our local IP for UI purposes
        if (deviceRole === 'server' && isElectron && window.electronAPI?.isMainHost()) {
            const discoverLocalIp = async () => {
                const rawInterfaces = await window.electronAPI!.getLocalIP() as any;
                const interfacesArray = Array.isArray(rawInterfaces) ? rawInterfaces : typeof rawInterfaces === 'string' ? [{ address: rawInterfaces, name: 'Local' }] : [];
                
                const processedInterfaces = interfacesArray.map((i: any) => {
                    const addr = i?.address || '';
                    let name = i?.name || 'Local';
                    
                    if (name.toLowerCase().includes('wi-fi') || name.toLowerCase().includes('wlan')) name = 'Wi-Fi';
                    else if (name.toLowerCase().includes('ethernet')) name = 'Ethernet';
                    else if (name.toLowerCase().includes('local')) name = 'Local';
                    
                    return { address: addr, name };
                }).filter(i => i.address && i.address !== '127.0.0.1' && i.address !== 'localhost');

                setDetectedIps(processedInterfaces);
                
                if (processedInterfaces.length > 0) {
                    const bestIface = processedInterfaces[0];
                    const myIp = bestIface.address;
                    
                    setDetectedInterface(bestIface.name);
                    setBroadcastedIp(myIp);
                    setLastBroadcastTime(new Date().toLocaleTimeString());
                }
            };
            discoverLocalIp();
            const interval = setInterval(discoverLocalIp, 300000); // Check every 5 mins
            return () => clearInterval(interval);
        }

        return () => {};
    }, []);
    


    // 1.5 🧊 Real-time Inventory Sync (Cloud -> Local)
    useEffect(() => {
        const { deviceRole } = useLocalServerStore.getState();
        // Allow sync if status is checking OR synced (don't block during initial check)
        if (!features?.cloudBackup || deviceRole !== 'server' || !activeBranchId || status === 'offline' || !autoSync) return;

        const q = activeBranchId === 'all'
            ? query(collection(db, 'inventory'))
            : query(
                collection(db, 'inventory'),
                where('branchId', 'in', [activeBranchId, 'global', 'all', ''])
            );

        let hasInitialSynced = false;
        
        const unsub = onSnapshot(q, async (snap) => {
            const changes = snap.docChanges();
            if (changes.length === 0 && hasInitialSynced) return;

            const items = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            if (items.length === 0) return;

            try {
                // Determine if this is a heavy initial sync or a small update
                const isInitial = !hasInitialSynced;
                
                await fetch(`${LOCAL_API}/sync/inventory`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ items, isInitial })
                });
                hasInitialSynced = true;
            } catch (_err) { 
                console.error("Local inventory sync failed:", _err);
            }
        });

        return () => unsub();
    }, [deviceRole, status, LOCAL_API, autoSync, activeBranchId, features]);

    // 2. 🔌 Server & Service Health Connection Check (Mongoose, Electron, Print Bridge)
    useEffect(() => {
        if (!isLocalServerEnabled && !isMongoLocalEnabled && !isPrintBridgeEnabled) {
            setServerOnline(false);
            setMongoOnline(false);
            setPrintBridgeOnline(false);
            return;
        }

        const checkHealth = async () => {
            let serverReachable = false;

            // A. Electron Bridge
            if (isLocalServerEnabled && localServerIp) {
                try {
                    const controller = new AbortController();
                    const timeoutId = setTimeout(() => controller.abort(), 3000);
                    const targetIp = (localServerIp === 'localhost' || localServerIp === '127.0.0.1')
                        ? 'localhost'
                        : localServerIp;
                    const res = await fetch(`http://${targetIp}:3001/status`, { signal: controller.signal });
                    clearTimeout(timeoutId);
                    if (res.ok) {
                        serverReachable = true;
                        if (!isMongoLocalEnabled) {
                            setStatus('synced');
                        }
                    } else {
                        if (!isMongoLocalEnabled) {
                            setStatus('offline');
                        }
                    }
                } catch (_) {
                    if (!isMongoLocalEnabled) {
                        setStatus('offline');
                    }
                }
            }

            // B. MongoDB
            if (isMongoLocalEnabled && mongoIp) {
                try {
                    const controller = new AbortController();
                    const timeoutId = setTimeout(() => controller.abort(), 3000);
                    const targetIp = (mongoIp === 'localhost' || mongoIp === '127.0.0.1')
                        ? 'localhost'
                        : mongoIp;
                    const res = await fetch(`http://${targetIp}:3001/status`, { signal: controller.signal });
                    clearTimeout(timeoutId);
                    if (res.ok) {
                        serverReachable = true;
                        const data = await res.json();
                        const mongoConnected = data.mongo === 'connected';
                        setMongoOnline(mongoConnected);
                        if (mongoConnected) {
                            setStatus('synced');
                        } else {
                            setStatus('error');
                        }
                    } else {
                        setMongoOnline(false);
                        setStatus('offline');
                    }
                } catch (_) {
                    setMongoOnline(false);
                    setStatus('offline');
                }
            } else {
                setMongoOnline(false);
            }

            // C. Print Bridge
            if (isPrintBridgeEnabled && printBridgeIp) {
                try {
                    const controller = new AbortController();
                    const timeoutId = setTimeout(() => controller.abort(), 3000);
                    const targetIp = (printBridgeIp === 'localhost' || printBridgeIp === '127.0.0.1')
                        ? 'localhost'
                        : printBridgeIp;
                    const res = await fetch(`http://${targetIp}:3001/api/system/info`, { signal: controller.signal });
                    clearTimeout(timeoutId);
                    if (res.ok) {
                        serverReachable = true;
                        setPrintBridgeOnline(true);
                    } else {
                        setPrintBridgeOnline(false);
                    }
                } catch (_) {
                    setPrintBridgeOnline(false);
                }
            } else {
                setPrintBridgeOnline(false);
            }

            // D. Set overall Server Online status
            setServerOnline(serverReachable);
        };

        checkHealth();
        const interval = setInterval(checkHealth, 8000); // Check every 8s
        return () => clearInterval(interval);
    }, [
        localServerIp,
        mongoIp,
        printBridgeIp,
        isLocalServerEnabled,
        isMongoLocalEnabled,
        isPrintBridgeEnabled,
        setServerOnline,
        setMongoOnline,
        setPrintBridgeOnline
    ]);

    // 3. 🔄 Auto-Sync Logic (Firebase -> Local PouchDB)
    useEffect(() => {
        // ONLY the server (Boss PC) should perform cloud -> local synchronization
        const { deviceRole } = useLocalServerStore.getState();
        if (deviceRole !== 'server') return;

        // Stop if auto-sync is OFF or server is unavailable
        if (!features?.cloudBackup || !autoSync || !isSynced || status === 'offline' || status === 'checking') return;

        const currentHash = `${products.length}-${categories.length}-${deals.length}-${tables.length}`;
        if (currentHash === '0-0-0-0' || lastSyncHash.current === currentHash) return;

        const syncToLocal = async () => {
            setStatus('syncing');
            try {
                const response = await fetch(`${LOCAL_API}/sync/menu`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ products, categories, deals, tables })
                });

                if (response.ok) {
                    lastSyncHash.current = currentHash;
                    setTimeout(() => setStatus('synced'), 500); 
                } else {
                    setStatus('error');
                }
             } catch (_err) {
                setStatus('error');
                useNotificationStore.getState().addNotification({
                    id: 'local-sync-fail',
                    title: 'Sync Error',
                    message: 'Menu failed to sync to local server. Check server status.',
                    type: 'error'
                });
            }
        };

        syncToLocal();

    }, [products, categories, deals, tables, isSynced, status, LOCAL_API, autoSync, features]);
    
    // 🔄 EFFECT: Monitor Sync Queue and push Local Orders to Firestore
    // SSE EventSource connection to listen for real-time local DB updates
    useEffect(() => {
        const { isMongoLocalEnabled, isLocalServerEnabled, isPrintBridgeEnabled } = useLocalServerStore.getState();
        const hasLocalServer = isMongoLocalEnabled || isLocalServerEnabled || isPrintBridgeEnabled;
        console.warn('[SSE-GUARD] cloudBackup:', features?.cloudBackup, '| hasLocalServer:', hasLocalServer, '| status:', status, '| autoSync:', autoSync);
        if (!features?.cloudBackup || !hasLocalServer || status === 'offline' || !autoSync) {
            console.warn('[SSE-GUARD] ❌ BLOCKED — one of the conditions failed');
            return;
        }
        console.warn('[SSE-GUARD] ✅ PASSED — connecting SSE');

        let eventSource: EventSource | null = null;
        let reconnectTimeout: any = null;

        const connectSSE = () => {
            if (eventSource) {
                eventSource.close();
            }

            console.log(`[SSE] Connecting to ${LOCAL_API}/sync/events...`);
            eventSource = new EventSource(`${LOCAL_API}/sync/events`);

            eventSource.addEventListener('message', (event) => {
                try {
                    const data = JSON.parse(event.data);
                    if (data.type === 'sync-needed') {
                        console.log('[SSE] Database updated, dispatching sync-needed event');
                        window.dispatchEvent(new CustomEvent('mongo-sync-needed'));
                    }
                } catch (e) {
                    // Ignore parse errors
                }
            });

            eventSource.onerror = (err) => {
                console.warn('[SSE] EventSource error, reconnecting in 5s...', err);
                eventSource?.close();
                eventSource = null;
                
                if (reconnectTimeout) clearTimeout(reconnectTimeout);
                reconnectTimeout = setTimeout(connectSSE, 5000);
            };
        };

        connectSSE();

        return () => {
            if (eventSource) {
                eventSource.close();
            }
            if (reconnectTimeout) {
                clearTimeout(reconnectTimeout);
            }
        };
    }, [deviceRole, status, LOCAL_API, autoSync, features]);

    // 🔄 EFFECT: Monitor Sync Queue and push Local Orders to Firestore
    useEffect(() => {
        let isSyncing = false;

        const processSyncQueue = async () => {
            const { isMongoLocalEnabled, isLocalServerEnabled, isPrintBridgeEnabled } = useLocalServerStore.getState();
            const hasLocalServer = isMongoLocalEnabled || isLocalServerEnabled || isPrintBridgeEnabled;
            console.warn('[SYNC-QUEUE-GUARD] cloudBackup:', features?.cloudBackup, '| hasLocalServer:', hasLocalServer, '| status:', status, '| online:', navigator.onLine, '| autoSync:', autoSync);
            if (!features?.cloudBackup || !hasLocalServer || status === 'offline' || !navigator.onLine || !autoSync) {
                console.warn('[SYNC-QUEUE-GUARD] ❌ BLOCKED');
                return;
            }
            if (isSyncing) return;
            isSyncing = true;

            try {
                // Fetch more items in a batch (up to 500 for maximum throughput)
                const res = await fetch(`${LOCAL_API}/sync/queue?limit=500`);
                if (!res.ok) {
                    isSyncing = false;
                    return;
                }
                
                const data = await res.json();
                if (!data.success || !data.queue?.length) {
                    isSyncing = false;
                    return;
                }


                
                const batch = writeBatch(db);
                const syncIds = [];
                let maxOrderNumber = 0;

                for (const item of data.queue) {
                    try {
                        const entityType = item.entityType || 'orders';
                        
                        // A. Special Case: Deletion sync
                        if (entityType === 'deletions') {
                            const deleteRef = doc(db, item.data.collectionName, item.data.itemId);
                            batch.delete(deleteRef);
                            syncIds.push(item._id);
                            continue;
                        }

                        // B. Determine Target Firestore Collection
                        let collectionName = entityType;
                        if (entityType === 'counter') collectionName = 'branch_counters';

                        const targetRef = doc(db, collectionName, item.entityId);
                        const { _id, _rev, ...firestoreData } = item.data;
                        
                        const convertToTimestamp = (val: any) => {
                            if (!val) return val;
                            if (typeof val === 'string') {
                                try { return Timestamp.fromDate(new Date(val)); } catch (_e) { return val; }
                            }
                            if (typeof val === 'object' && 'seconds' in val && 'nanoseconds' in val) {
                                try { return new Timestamp(val.seconds, val.nanoseconds); } catch (_e) { return val; }
                            }
                            return val;
                        };

                        // 🔥 CONVERT ALL DATE FIELDS TO FIRESTORE TIMESTAMPS
                        const dateFields = ['createdAt', 'sessionStartDate', 'updatedAt', 'lastSyncAt', 'lastResetAt', 'timestamp', 'date', 'settledAt'];
                        dateFields.forEach(field => {
                            if (firestoreData[field]) {
                                firestoreData[field] = convertToTimestamp(firestoreData[field]);
                            }
                        });

                        // Special case: businessDate is usually just a YYYY-MM-DD string, but if it's a full ISO date, convert it
                        if (firestoreData.businessDate && typeof firestoreData.businessDate === 'string' && firestoreData.businessDate.includes('T')) {
                            firestoreData.businessDate = convertToTimestamp(firestoreData.businessDate);
                        }

                        // 1. Add to Firestore Batch
                        batch.set(targetRef, { ...firestoreData, updatedAt: serverTimestamp() }, { merge: true });
                        
                        // 2. Track maximum counter for orders (to prevent sequence gaps)
                        if (entityType === 'orders' && firestoreData.orderNumber) {
                            const numericCounter = parseInt(String(firestoreData.orderNumber).replace(/\D/g, ''), 10);
                            if (!isNaN(numericCounter) && numericCounter > maxOrderNumber) {
                                maxOrderNumber = numericCounter;
                            }
                        }

                        syncIds.push(item._id);
                    } catch (_err) {  }
                }

                await batch.commit();

                // 3. Update Cloud Counter
                if (maxOrderNumber > 0 && activeBranchId && activeBranchId !== 'all') {
                    const counterRef = doc(db, 'branch_counters', activeBranchId);
                    await runTransaction(db, async (t) => {
                        const snap = await t.get(counterRef);
                        const current = snap.exists() ? (snap.data().lastOrderNumber || 0) : 0;
                        if (maxOrderNumber > current) {
                            t.update(counterRef, {
                                lastOrderNumber: maxOrderNumber,
                                lastSyncAt: serverTimestamp() // Use lastSyncAt instead of updatedAt for routine syncs
                            });
                         }
                    }).catch(_e => {
                        useNotificationStore.getState().addNotification({
                            title: 'Counter Sync Failed',
                            message: 'Could not sync order sequences to cloud.',
                            type: 'warning'
                        });
                    });
                }

                // 4. Mark all as synced
                await fetch(`${LOCAL_API}/sync/done-batch`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ syncIds })
                });

                isSyncing = false;

                // 5. If we synced a full batch, call ourselves again immediately to clear the queue faster
                if (syncIds.length === 500) {
                    processSyncQueue();
                }

             } catch (_err) { 
                isSyncing = false;
                useNotificationStore.getState().addNotification({
                    id: 'batch-sync-err',
                    title: 'Cloud Uplink Error',
                    message: 'Offline orders could not be pushed to Cloud.',
                    type: 'error',
                    persistent: false
                });
            }
        };

        const handleSyncNeeded = () => {
            console.log('[Watcher] Triggering manual sync queue process from SSE event');
            processSyncQueue();
        };

        window.addEventListener('mongo-sync-needed', handleSyncNeeded);

        const interval = setInterval(processSyncQueue, 3000); // Pulse every 3s as fallback
        processSyncQueue(); 
        
        return () => {
            clearInterval(interval);
            window.removeEventListener('mongo-sync-needed', handleSyncNeeded);
        };
    }, [status, LOCAL_API, autoSync, activeBranchId, features]);

    // 5. ☁️ Cloud -> Local Sync (Incoming Cloud Orders)
    // ONLY the server (Boss PC) pulls from Firestore and pushes to Local PouchDB.
    // It strictly pulls only orders matching the activeBranchId.
    useEffect(() => {
        if (!features?.cloudBackup || deviceRole !== 'server' || !activeBranchId || activeBranchId === 'all' || status === 'offline' || !autoSync) return;

        // Pull orders from the last 2 days to catch up with any gaps
        const twoDaysAgo = new Date();
        twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);
        
        const cloudQuery = query(
            collection(db, 'orders'),
            where('branchId', '==', activeBranchId),
            where('createdAt', '>=', Timestamp.fromDate(twoDaysAgo)),
            orderBy('createdAt', 'desc')
        );

        const unsub = onSnapshot(cloudQuery, async (snapshot: QuerySnapshot) => {
            const changes = snapshot.docChanges();
            if (changes.length === 0) return;

            const ordersToSync = [];
            
            for (const change of changes) {
                if (change.type === 'added' || change.type === 'modified') {
                    const orderData = change.doc.data();
                    ordersToSync.push({ id: change.doc.id, ...orderData });
                }
            }

            if (ordersToSync.length > 0) {
                try {
                    // Batch push to local server for efficiency
                    await fetch(`${LOCAL_API}/orders/cloud-sync-batch`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ orders: ordersToSync })
                    });
                } catch (_err) { }
            }
         }, (_err: Error) => {
            useNotificationStore.getState().addNotification({
                title: 'Live Sync Error',
                message: 'Lost connection to cloud order stream.',
                type: 'error'
            });
        });

        return () => unsub();
    }, [deviceRole, status, LOCAL_API, autoSync, activeBranchId, features]);

    // 5c. 🖥️ Browser -> Cloud/Local Sync (Fallback Recovery)
    // Periodically checks for orders stuck in Browser Storage and pushes them to Firestore/Local Server
    useEffect(() => {
        const processBrowserSync = async () => {
            if (!autoSync || !navigator.onLine) return;

            try {
                const unsynced = await BrowserDataService.getUnsyncedOrders();
                if (!unsynced.length) return;

                for (const orderDoc of unsynced) {
                    const order = orderDoc as any;
                    
                    // 1. Try to push to Firestore first if online
                    try {
                        const { _id, _rev, syncedToLocalServer, syncedToCloud, storedAt, ...orderData } = order;
                        const orderRef = doc(db, 'orders', orderData.id);
                        
                        // Convert string dates back to timestamps for Firestore
                        const firestoreData = { ...orderData };
                        const dateFields = ['createdAt', 'sessionStartDate', 'updatedAt', 'timestamp', 'date'];
                        dateFields.forEach(f => {
                            if (firestoreData[f] && typeof firestoreData[f] === 'string') {
                                firestoreData[f] = Timestamp.fromDate(new Date(firestoreData[f]));
                            }
                        });

                        await setDoc(orderRef, { 
                            ...firestoreData, 
                            updatedAt: serverTimestamp(),
                            syncSource: 'browser_fallback'
                        }, { merge: true });

                        await BrowserDataService.markAsSyncedToCloud(order.id);
                    } catch (err) {
                        console.error("Browser-to-Cloud sync failed for order:", order.id, err);
                    }

                    // 2. Also try to push to Local Server if it's back up
                    if (isServerOnline && localServerIp) {
                        try {
                            const { _id, _rev, ...cleanData } = order;
                            const res = await fetch(`${LOCAL_API}/orders`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify(cleanData)
                            });
                            if (res.ok) {
                                await BrowserDataService.markAsSyncedToLocal(order.id);
                            }
                        } catch (err) {
                            console.error("Browser-to-Local sync failed for order:", order.id, err);
                        }
                    }
                }
            } catch (err) {
                console.error("Error in processBrowserSync:", err);
            }
        };

        const interval = setInterval(processBrowserSync, 10000); // Check every 10s
        processBrowserSync();
        return () => clearInterval(interval);
    }, [autoSync, isServerOnline, localServerIp, LOCAL_API]);



    // 6. 🕒 Cloud -> Local Counter Sync
    useEffect(() => {
        // We check role inside the listener to be reactive to store changes
        if (!features?.cloudBackup || !activeBranchId || activeBranchId === 'all' || status === 'offline' || !autoSync) return;

        const counterRef = doc(db, 'branch_counters', activeBranchId);
        // FORCE Firestore to check metadata changes to bypass stale local cache
        const unsub = onSnapshot(counterRef, { includeMetadataChanges: true }, async (snap) => {
            // CRITICAL: Only the primary server (Boss PC) should perform this sync
            const currentRole = useLocalServerStore.getState().deviceRole;
            const isServer = isElectron || currentRole === 'server';
            if (!isServer) return;

            if (snap.exists()) {
                const data = snap.data();
                const cloudVal = data.lastOrderNumber || 0;

                try {
                    // 1. Send cloud value to local server.
                    // The server will update PouchDB if cloudVal > localVal
                    const res = await fetch(`${LOCAL_API}/orders/counter/sync`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ 
                            branchId: activeBranchId, 
                            lastOrderNumber: cloudVal 
                        })
                    });

                    if (res.ok) {
                        const result = await res.json();
                        const localCounter = result.counter; // Full counter doc from PouchDB
                        
                        // 2. DETECT SYNC DIRECTION:
                        const getTsMillis = (val: any) => {
                            if (!val) return 0;
                            if (typeof val === 'string') return new Date(val).getTime();
                            if (typeof val.toDate === 'function') return val.toDate().getTime();
                            if (val.seconds) return val.seconds * 1000;
                            return new Date(val).getTime();
                        };

                        const cloudLocalSessionMillis = getTsMillis(data.localSessionStartDate);
                        const localUpdateDate = new Date(localCounter.updatedAt || 0);
                        const isReset = (localCounter.lastNumber === 0 && cloudVal > 0);
                        const cloudHasField = !!data.localSessionStartDate;
                        const sessionDateChanged = localUpdateDate.getTime() > cloudLocalSessionMillis + 1000;

                        if (result.success && (result.currentLocal > cloudVal || isReset || sessionDateChanged || !cloudHasField)) {
                            await runTransaction(db, async (transaction) => {
                                const counterDoc = await transaction.get(counterRef);
                                const cData = counterDoc.exists() ? counterDoc.data() : {};
                                const currentCloudVal = cData.lastOrderNumber || 0;
                                const cloudLocalSessionMillis = getTsMillis(cData.localSessionStartDate);
                                const localStartIso = localCounter.updatedAt; // Assuming it's ISO already from PouchDB
                                const localStartMillis = new Date(localStartIso).getTime();

                                const isLocalAhead = result.currentLocal > currentCloudVal;
                                const isFullReset = (localCounter.lastNumber === 0 && currentCloudVal > 0);
                                const isNewerSession = localStartMillis > cloudLocalSessionMillis + 1000;

                                const updateObj: any = {
                                    updatedAt: serverTimestamp()
                                };

                                if (isFullReset || isLocalAhead) {
                                    updateObj.lastOrderNumber = localCounter.lastNumber || 0;
                                }

                                // ONLY update localSessionStartDate if it's NEWER than what cloud has
                                if (isNewerSession) {
                                    updateObj.localSessionStartDate = localStartIso;
                                    // If this is a local reset, sync the main cloud reset timestamp too
                                    if (isFullReset) {
                                        updateObj.lastResetAt = serverTimestamp();
                                    }
                                }

                                if (Object.keys(updateObj).length > 1) { // More than just updatedAt
                                    transaction.set(counterRef, updateObj, { merge: true });
                                }
                            });
                        }
                    }
                 } catch (_err) {
                    useNotificationStore.getState().addNotification({
                        title: 'Sequence Error',
                        message: 'Local and Cloud order numbers are out of sync.',
                        type: 'warning'
                    });
                }
            }
        });

        return () => unsub();
    }, [deviceRole, status, LOCAL_API, autoSync, activeBranchId]);

    // 7. Render a small indicator/toggle for Force Local Mode
    if (!isElectron && !isLocalFirst && !isDev) return null;

    return null;
}

