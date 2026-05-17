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
import { encryptString } from '../../utils/encryption';
import { useAuth } from '../../context/AuthContext';
import { useNotificationStore } from '../../store/useNotificationStore';
import { BrowserDataService } from '../../services/browserDb';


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
        localServerIp, setLocalServerIp, isServerOnline, setServerOnline, 
        mongoIp, setMongoOnline, isMongoLocalEnabled, isLocalServerEnabled,
        autoSync, autoDiscover, 
        setBroadcastedIp, setLastBroadcastTime, setDetectedInterface, setDetectedIps,
        deviceRole, isLocalFirst
    } = useLocalServerStore();
    const LOCAL_API = `http://${localServerIp}:3001/api`;
    
    // Status: 'checking' | 'offline' | 'syncing' | 'synced' | 'error'
    const [status, setStatus] = useState<'checking' | 'offline' | 'syncing' | 'synced' | 'error'>('checking');
 
    const isDev = import.meta.env.MODE === 'development';
    const lastSyncHash = useRef(''); 
 
    const { activeBranchId } = useAuth();
    
    // 1. 🔍 IP Auto-Discovery Logic
    useEffect(() => {
        const { deviceRole } = useLocalServerStore.getState();
        
        // A. If we are the MAIN HOST (Server), announce our IP to Firestore
        if (deviceRole === 'server' && isElectron && window.electronAPI?.isMainHost() && activeBranchId && activeBranchId !== 'all') {
            const broadcastIp = async () => {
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
                    
                    // 1. Update Global Legacy IP (Optional but kept for compatibility)
                    const encryptedIp = encryptString(myIp);
                    const allEncryptedIps = processedInterfaces.map(i => encryptString(i.address));
                    
                    await setDoc(doc(db, 'settings', 'ip'), {
                        mainIp: encryptedIp,
                        allIps: allEncryptedIps,
                        updatedAt: serverTimestamp(),
                        hostName: 'main-pos',
                        status: 'online',
                        branchId: activeBranchId // Traceability
                    }, { merge: true });

                    // 2. Update Branch-Specific Document (The Source of Truth)
                    await setDoc(doc(db, 'branches', activeBranchId), {
                        ipAddress: myIp,
                        updatedAt: serverTimestamp()
                    }, { merge: true });
                    
                    setLastBroadcastTime(new Date().toLocaleTimeString());
                }
            };
            broadcastIp();
            const interval = setInterval(broadcastIp, 300000);
            return () => clearInterval(interval);
        }

        // B. Listen for IP updates from Firestore (Discovery Mode)
        // If we are a client, we listen to OUR branch's document for the IP
        if (activeBranchId && activeBranchId !== 'all') {
            const unsub = onSnapshot(doc(db, 'branches', activeBranchId), (snap) => {
                const { deviceRole } = useLocalServerStore.getState();
                
                if (snap.exists() && deviceRole === 'client' && autoDiscover) {
                    const data = snap.data();
                    if (data.ipAddress && data.ipAddress !== localServerIp && data.ipAddress !== '127.0.0.1') {

                        setLocalServerIp(data.ipAddress);
                        setBroadcastedIp(data.ipAddress);
                    }
                }
            });
            return () => unsub();
        }

        return () => {};
    }, [localServerIp, setLocalServerIp, autoDiscover, activeBranchId]);

    // 1.5 🧊 Real-time Inventory Sync (Cloud -> Local)
    useEffect(() => {
        const { deviceRole } = useLocalServerStore.getState();
        // Allow sync if status is checking OR synced (don't block during initial check)
        if (deviceRole !== 'server' || !activeBranchId || status === 'offline' || !autoSync) return;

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
    }, [deviceRole, status, LOCAL_API, autoSync, activeBranchId]);

    // 2. 🔌 Server Health Connection Check
    useEffect(() => {
        if (!localServerIp || (!isLocalServerEnabled && !isMongoLocalEnabled)) {
            setServerOnline(false);
            setMongoOnline(false);
            return;
        }

        const checkServer = async () => {
            try {
                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), 3000);

                const activeIp = isMongoLocalEnabled ? mongoIp : localServerIp;
                const targetIp = (activeIp === 'localhost' || activeIp === '127.0.0.1')
                    ? 'localhost'
                    : activeIp;

                const res = await fetch(`http://${targetIp}:3001/status`, { signal: controller.signal });
                clearTimeout(timeoutId);
                
                if (res.ok) {
                    const data = await res.json();
                    const mongoConnected = data.mongo === 'connected';
                    setServerOnline(true);
                    
                    if (isMongoLocalEnabled) {
                        setMongoOnline(mongoConnected);
                        if (mongoConnected) {
                            setStatus('synced');
                        } else {
                            setStatus('error');
                            console.warn('⚠️ Local server is online but MongoDB is disconnected (state:', data.mongoState, ')');
                        }
                    } else {
                        // Pure printer/bridge mode: MongoDB state is bypassed!
                        setMongoOnline(false);
                        setStatus('synced');
                    }
                } else {
                    setServerOnline(false);
                    setMongoOnline(false);
                    setStatus('offline');
                }
            } catch (_err) {
                setStatus('offline');
                setServerOnline(false);
                setMongoOnline(false);
            }
        };

        checkServer();
        const interval = setInterval(checkServer, 8000); // Check every 8s
        return () => clearInterval(interval);
    }, [localServerIp, mongoIp, isLocalServerEnabled, isMongoLocalEnabled, setServerOnline, setMongoOnline]);
    
    // 2.1 MongoDB Status is already handled in the main checkServer pulse above.
    // It updates setMongoOnline based on the server response.
    useEffect(() => {
        if (!isServerOnline) {
            setMongoOnline(false);
        }
    }, [isServerOnline, setMongoOnline]);

    // 3. 🔄 Auto-Sync Logic (Firebase -> Local PouchDB)
    useEffect(() => {
        // ONLY the server (Boss PC) should perform cloud -> local synchronization
        const { deviceRole } = useLocalServerStore.getState();
        if (deviceRole !== 'server') return;

        // Stop if auto-sync is OFF or server is unavailable
        if (!autoSync || !isSynced || status === 'offline' || status === 'checking') return;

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

    }, [products, categories, deals, tables, isSynced, status, LOCAL_API, autoSync]);
    
    // 🔄 EFFECT: Monitor Sync Queue and push Local Orders to Firestore
    useEffect(() => {
        const processSyncQueue = async () => {
            const { deviceRole } = useLocalServerStore.getState();
            if (deviceRole !== 'server' || status === 'offline' || !navigator.onLine || !autoSync) return;

            try {
                // Fetch more items in a batch (up to 500 for maximum throughput)
                const res = await fetch(`${LOCAL_API}/sync/queue?limit=500`);
                if (!res.ok) return;
                
                const data = await res.json();
                if (!data.success || !data.queue?.length) return;


                
                const batch = writeBatch(db);
                const syncIds = [];
                let maxOrderNumber = 0;

                for (const item of data.queue) {
                    try {
                        const entityType = item.entityType || 'orders';
                        
                        // Determine Target Collection
                        let collectionName = 'orders';
                        if (entityType === 'inventory') collectionName = 'inventory';
                        if (entityType === 'inventory_history') collectionName = 'inventory_history';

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
                        const dateFields = ['createdAt', 'sessionStartDate', 'updatedAt', 'lastSyncAt', 'lastResetAt', 'timestamp', 'date'];
                        dateFields.forEach(field => {
                            if (firestoreData[field]) {
                                firestoreData[field] = convertToTimestamp(firestoreData[field]);
                            }
                        });

                        // Special case: businessDate is usually just a YYYY-MM-DD string, but if it's a full ISO, convert it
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


                
                // 5. If we synced a full batch, call ourselves again immediately to clear the queue faster
                if (syncIds.length === 500) {
                    processSyncQueue();
                }

             } catch (_err) { 
                useNotificationStore.getState().addNotification({
                    id: 'batch-sync-err',
                    title: 'Cloud Uplink Error',
                    message: 'Offline orders could not be pushed to Cloud.',
                    type: 'error',
                    persistent: false
                });
            }
        };

        const interval = setInterval(processSyncQueue, 3000); // Pulse every 3s
        processSyncQueue(); 
        return () => clearInterval(interval);
    }, [status, LOCAL_API, autoSync, activeBranchId]);

    // 5. ☁️ Cloud -> Local Sync (Incoming Cloud Orders)
    // ONLY the server (Boss PC) pulls from Firestore and pushes to Local PouchDB.
    // It strictly pulls only orders matching the activeBranchId.
    useEffect(() => {
        if (deviceRole !== 'server' || !activeBranchId || activeBranchId === 'all' || status === 'offline' || !autoSync) return;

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
    }, [deviceRole, status, LOCAL_API, autoSync, activeBranchId]);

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
        if (!activeBranchId || activeBranchId === 'all' || status === 'offline' || !autoSync) return;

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

