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
import { usePlan } from '../../context/PlanContext';
import { isTauriEnvironment } from '../../utils/tauriUtils';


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
        printBridgeIp, isPrintBridgeEnabled, setPrintBridgeOnline,
        databaseType
    } = useLocalServerStore();
    const activeLocalIp = isMongoLocalEnabled 
        ? (mongoIp || 'localhost')
        : (localServerIp || 'localhost');
    const LOCAL_API = `http://${activeLocalIp}:3001/api`;
    
    // Status: 'checking' | 'offline' | 'syncing' | 'synced' | 'error'
    const [status, setStatus] = useState<'checking' | 'offline' | 'syncing' | 'synced' | 'error'>('checking');
    const [configuredBranches, setConfiguredBranches] = useState<string[]>([]);
 
    const isDev = import.meta.env.MODE === 'development';
    const lastSyncHash = useRef(''); 
 
    const { user, activeBranchId, businessId, role, permissions, isDeveloper } = useAuth();
    const { features, loading: configLoading } = useConfig();
    const { plan } = usePlan();
    const hasCloudBackupPermission = !!plan?.features?.cloudBackup;

    // 0.5 🚀 Tauri Desktop Environment Auto-Init
    useEffect(() => {
        if (!isTauriEnvironment()) return;
        const configuredProtocol = localStorage.getItem(`protocol_mode_configured_${businessId || 'default'}`);
        if (!configuredProtocol && !localStorage.getItem('tauri_sqlite_enabled')) {
            console.log('[Tauri Auto-Init] Auto-enabling Tauri SQLite Mode on desktop environment.');
            useLocalServerStore.getState().setTauriSqliteEnabled(true);
        }
    }, [businessId]);

    // 0. 🎯 Plan-based Default Protocol Initialization and Migration
    useEffect(() => {
        if (configLoading || !businessId) return;

        // Resolve default protocol from features
        let defaultProtocol = features.defaultProtocol;
        if (!defaultProtocol) {
            if (features.defaultSqlite) defaultProtocol = 'sqlite';
            else if (features.defaultMongoose || features.defaultMongo) defaultProtocol = 'mongoose';
            else if (features.defaultElectron) defaultProtocol = 'electron';
            else if (features.defaultPrintBridge) defaultProtocol = 'print_bridge';
            else if (features.defaultCloud) defaultProtocol = 'cloud';
        }

        if (!defaultProtocol) return;

        const storageKey = `protocol_mode_configured_${businessId}`;
        const configuredProtocol = localStorage.getItem(storageKey);
        const lockMode = !!features.lockProtocolMode;

        // Enforce the default protocol:
        // A. If lockProtocolMode is true (always force on start/refresh)
        // B. If no protocol was configured yet, or the plan's default changed
        if (lockMode || configuredProtocol !== defaultProtocol) {
            console.log(`[Plan Default Protocol] Enforcing default protocol '${defaultProtocol}' (Locked: ${lockMode}) for business: ${businessId}`);
            
            const targetSqliteEmbedded = defaultProtocol === 'sqlite';
            const targetSqliteServer = defaultProtocol === 'sqlite_server' || defaultProtocol === 'sqlite_local';
            const targetMongo = defaultProtocol === 'mongoose';
            const targetElectron = defaultProtocol === 'electron';
            const targetPrintBridge = defaultProtocol === 'print_bridge';
            const targetLocalFirst = defaultProtocol !== 'cloud';

            // Set states on store
            useLocalServerStore.getState().setSqliteLocalEnabled(targetSqliteEmbedded);
            
            if (targetSqliteServer) {
                useLocalServerStore.getState().setMongoLocalEnabled(true);
                useLocalServerStore.getState().setDatabaseType('sqlite');
            } else if (targetMongo) {
                useLocalServerStore.getState().setMongoLocalEnabled(true);
                useLocalServerStore.getState().setDatabaseType('mongodb');
            } else {
                useLocalServerStore.getState().setMongoLocalEnabled(false);
            }

            useLocalServerStore.getState().setLocalServerEnabled(targetElectron);
            useLocalServerStore.getState().setPrintBridgeEnabled(targetPrintBridge);
            useLocalServerStore.getState().setLocalFirst(targetLocalFirst);

            // Record this default as applied in localStorage
            localStorage.setItem(storageKey, defaultProtocol);
        }
    }, [
        configLoading, 
        businessId, 
        features.defaultProtocol, 
        features.defaultSqlite, 
        features.defaultMongoose, 
        features.defaultMongo, 
        features.defaultElectron, 
        features.defaultPrintBridge, 
        features.defaultCloud,
        features.lockProtocolMode
    ]);

    // 1. 🔍 Local IP Discovery Logic (Electron Only - No Firebase)
    useEffect(() => {
        const { deviceRole } = useLocalServerStore.getState();
        
        if (deviceRole === 'server') {
            const discoverLocalIp = async () => {
                try {
                    const res = await fetch(`${LOCAL_API}/system/info`);
                    if (res.ok) {
                        const data = await res.json();
                        const rawInterfaces = data.interfaces || [];
                        const interfacesArray = Array.isArray(rawInterfaces) ? rawInterfaces : [];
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
                            setDetectedInterface(bestIface.name);
                            setBroadcastedIp(bestIface.address);
                            setLastBroadcastTime(new Date().toLocaleTimeString());
                        }
                    }
                } catch (_e) {}
            };
            discoverLocalIp();
            const interval = setInterval(discoverLocalIp, 300000);
            return () => clearInterval(interval);
        }

        return () => {};
    }, [LOCAL_API]);
    
    // 1.2 📋 Fetch Configured Branches from Local Server
    useEffect(() => {
        if (!isServerOnline || !activeLocalIp) return;
        const fetchConfig = async () => {
            try {
                const res = await fetch(`${LOCAL_API}/config`);
                if (res.ok) {
                    const data = await res.json();
                    const branchIdStr = data.BRANCH_ID || '';
                    if (branchIdStr && branchIdStr.toLowerCase() !== 'all') {
                        const ids = branchIdStr.split(',').map((id: string) => id.trim()).filter((id: string) => id);
                        setConfiguredBranches(ids);
                    } else {
                        setConfiguredBranches(['all']);
                    }
                }
            } catch (_err) {
                console.error("Failed to fetch local server config:", _err);
            }
        };
        fetchConfig();
    }, [isServerOnline, activeLocalIp, LOCAL_API]);
    


    // 1.5 🧊 Real-time Inventory Sync (Cloud -> Local)
    useEffect(() => {
        const { deviceRole } = useLocalServerStore.getState();
        // Allow sync if status is checking OR synced (don't block during initial check)
        if (!hasCloudBackupPermission || deviceRole !== 'server' || status === 'offline' || !autoSync) return;

        const targetBranches = configuredBranches.length > 0
            ? configuredBranches
            : (activeBranchId && activeBranchId !== 'all' ? [activeBranchId] : []);

        if (targetBranches.length === 0) return;

        const branchesToListen = targetBranches.includes('all')
            ? ['all']
            : [...targetBranches, 'global', 'all', ''];

        const q = branchesToListen.includes('all')
            ? query(collection(db, 'inventory'))
            : query(
                collection(db, 'inventory'),
                where('branchId', 'in', branchesToListen)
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
    }, [deviceRole, status, LOCAL_API, autoSync, activeBranchId, configuredBranches, features]);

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
                    const res = await fetch(`http://${targetIp}:3001/status?branchId=${activeBranchId || ''}&databaseType=${databaseType}`, { signal: controller.signal });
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
            if (isMongoLocalEnabled) {
                try {
                    const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                    if (isTauri) {
                        const { mongoService } = await import('../../services/mongoService');
                        await mongoService.connect(`mongodb://${mongoIp || '127.0.0.1'}:27017`, 'techdine_local');
                        setMongoOnline(true);
                        setStatus('synced');
                    } else {
                        const controller = new AbortController();
                        const timeoutId = setTimeout(() => controller.abort(), 3000);
                        const targetIp = (mongoIp === 'localhost' || mongoIp === '127.0.0.1' || !mongoIp)
                            ? 'localhost'
                            : mongoIp;
                        const res = await fetch(`http://${targetIp}:3001/status?branchId=${activeBranchId || ''}&databaseType=${databaseType}`, { signal: controller.signal });
                        clearTimeout(timeoutId);
                        if (res.ok) {
                            serverReachable = true;
                            const data = await res.json();
                            const mongoConnected = data.mongo === 'connected' || data.mongo === 'connected (sqlite)' || data.mongodb === 'connected' || data.status === 'online';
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
        if (!hasCloudBackupPermission || !autoSync || !isSynced || status === 'offline' || status === 'checking') return;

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
        console.warn('[SSE-GUARD] cloudBackup:', hasCloudBackupPermission, '| hasLocalServer:', hasLocalServer, '| status:', status, '| autoSync:', autoSync);
        if (!hasCloudBackupPermission || !hasLocalServer || status === 'offline' || !autoSync) {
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
                } catch (_e) {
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

    // Dedicated SSE EventSource connection for Caller ID Detection (Unblocked by sync filters)
    useEffect(() => {
        const { isMongoLocalEnabled, isLocalServerEnabled, isPrintBridgeEnabled } = useLocalServerStore.getState();
        const hasLocalServer = isMongoLocalEnabled || isLocalServerEnabled || isPrintBridgeEnabled;
        if (!hasLocalServer || !plan?.features?.callerIdDetection) return;

        let eventSource: EventSource | null = null;
        let reconnectTimeout: any = null;

        let unsubTauriCall: (() => void) | null = null;

        if (isTauriEnvironment()) {
            import('@tauri-apps/api/event').then(({ listen }) => {
                listen('tauri_incoming_call', (event: any) => {
                    const data = event.payload;
                    const currentToken = localStorage.getItem('caller_id_terminal_token');
                    
                    const isDevAccount = isDeveloper 
                        || role?.toLowerCase() === 'superadmin' 
                        || role?.toLowerCase() === 'developer'
                        || role?.toLowerCase() === 'owner'
                        || (user?.email && user.email.toLowerCase().includes('abdullah'));

                    if (!currentToken && data.terminalToken) {
                        localStorage.setItem('caller_id_terminal_token', data.terminalToken);
                    }

                    if (!isDevAccount && currentToken && data.terminalToken && data.terminalToken !== currentToken) {
                        return;
                    }

                    const hasCallerIdPermission = isDevAccount || permissions?.includes('caller-id');
                    if (!hasCallerIdPermission) {
                        return;
                    }
                    window.dispatchEvent(new CustomEvent('incoming-call-detected', { detail: data }));
                }).then(unsub => {
                    unsubTauriCall = unsub;
                });
            }).catch(() => {});
        }

        const connectCallerSSE = () => {
            if (eventSource) {
                eventSource.close();
            }

            eventSource = new EventSource(`${LOCAL_API}/sync/events`);

            eventSource.onmessage = (event) => {
                try {
                    const data = JSON.parse(event.data);
                    if (data.type === 'incoming-call') {
                        const currentToken = localStorage.getItem('caller_id_terminal_token');
                        
                        const isDevAccount = isDeveloper 
                            || role?.toLowerCase() === 'superadmin' 
                            || role?.toLowerCase() === 'developer'
                            || role?.toLowerCase() === 'owner'
                            || (user?.email && user.email.toLowerCase().includes('abdullah'));

                        if (!currentToken && data.terminalToken) {
                            localStorage.setItem('caller_id_terminal_token', data.terminalToken);
                        }

                        if (!isDevAccount && currentToken && data.terminalToken && data.terminalToken !== currentToken) {
                            return;
                        }

                        const hasCallerIdPermission = isDevAccount || permissions?.includes('caller-id');
                        if (!hasCallerIdPermission) {
                            return;
                        }

                        window.dispatchEvent(new CustomEvent('incoming-call-detected', { detail: data }));
                    }
                } catch (_e) {
                    console.error('[CallerID SSE] Failed to parse SSE data:', _e);
                }
            };

            eventSource.onerror = (err) => {
                console.warn('[CallerID SSE] EventSource error, reconnecting in 5s...', err);
                eventSource?.close();
                eventSource = null;
                
                if (reconnectTimeout) clearTimeout(reconnectTimeout);
                reconnectTimeout = setTimeout(connectCallerSSE, 5000);
            };
        };

        connectCallerSSE();

        return () => {
            if (unsubTauriCall) {
                unsubTauriCall();
            }
            if (eventSource) {
                eventSource.close();
            }
            if (reconnectTimeout) {
                clearTimeout(reconnectTimeout);
            }
        };
    }, [LOCAL_API, plan?.features?.callerIdDetection, role, permissions]);

    // 🔄 EFFECT: Monitor Sync Queue and push Local Orders to Firestore
    useEffect(() => {
        let isSyncing = false;

        const processSyncQueue = async () => {
            const { isMongoLocalEnabled, isLocalServerEnabled, isPrintBridgeEnabled, autoSync: localAutoSync } = useLocalServerStore.getState();
            const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);

            // In native Tauri desktop app or when local server Express port 3001 is not running, skip Express HTTP sync queue polling.
            if (isTauri) return;

            const hasLocalServer = isMongoLocalEnabled || isLocalServerEnabled || isPrintBridgeEnabled;
            if (!hasCloudBackupPermission || !hasLocalServer || status === 'offline' || !navigator.onLine || !autoSync || !localAutoSync) {
                return;
            }
            if (isSyncing) return;
            isSyncing = true;

            try {
                // Fetch more items in a batch (up to 500 for maximum throughput)
                const res = await Promise.race([
                    fetch(`${LOCAL_API}/sync/queue?limit=500`),
                    new Promise<Response>((_, reject) => setTimeout(() => reject(new Error('TIMEOUT')), 4000))
                ]).catch(() => null);

                if (!res || !res.ok) {
                    isSyncing = false;
                    return;
                }
                
                const data = await res.json().catch(() => null);
                if (!data || !data.success || !data.queue?.length) {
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
                            let targetCol = item.data.collectionName;
                            if (targetCol === 'customers') targetCol = 'users';
                            const deleteRef = doc(db, targetCol, item.data.itemId);
                            batch.delete(deleteRef);
                            syncIds.push(item._id);
                            continue;
                        }

                        // B. Determine Target Firestore Collection
                        let collectionName = entityType;
                        if (entityType === 'counter') collectionName = 'branch_counters';
                        else if (entityType === 'customers') collectionName = 'users';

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
                        if (maxOrderNumber > current || !snap.exists()) {
                            t.set(counterRef, {
                                lastOrderNumber: maxOrderNumber,
                                updatedAt: serverTimestamp()
                            }, { merge: true });
                         }
                    }).catch(_e => {
                        console.warn('[Watcher] Counter sync failed silently:', _e);
                    });
                }

                // 4. Mark all as synced
                await fetch(`${LOCAL_API}/sync/done-batch`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ syncIds })
                }).catch(() => null);

                isSyncing = false;

                // 5. If we synced a full batch, call ourselves again immediately to clear the queue faster
                if (syncIds.length === 500) {
                    processSyncQueue();
                }

             } catch (_err) { 
                isSyncing = false;
                console.warn('[Watcher] Batch sync queue process failed silently:', _err);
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
    }, [status, LOCAL_API, autoSync, activeBranchId, configuredBranches, features]);

    // 5. ☁️ Cloud -> Local Sync (Incoming Cloud Orders)
    // ONLY the server (Boss PC) pulls from Firestore and pushes to Local MongoDB.
    useEffect(() => {
        if (!hasCloudBackupPermission || deviceRole !== 'server' || status === 'offline' || !autoSync) return;

        const targetBranches = configuredBranches.length > 0
            ? configuredBranches
            : (activeBranchId && activeBranchId !== 'all' ? [activeBranchId] : []);

        if (targetBranches.length === 0) return;

        // Pull orders from the last 2 days to catch up with any gaps
        const twoDaysAgo = new Date();
        twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);
        
        const cloudQuery = targetBranches.includes('all')
            ? query(
                collection(db, 'orders'),
                where('createdAt', '>=', Timestamp.fromDate(twoDaysAgo)),
                orderBy('createdAt', 'desc')
              )
            : query(
                collection(db, 'orders'),
                where('branchId', 'in', targetBranches),
                where('createdAt', '>=', Timestamp.fromDate(twoDaysAgo)),
                orderBy('createdAt', 'desc')
              );

        const unsub = onSnapshot(cloudQuery, async (snapshot: QuerySnapshot) => {
            const changes = snapshot.docChanges();
            if (changes.length === 0) return;

            const ordersToSync = [];
            
            for (const change of snapshot.docChanges()) {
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
    }, [deviceRole, status, LOCAL_API, autoSync, activeBranchId, configuredBranches, features]);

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
                    } catch (_err) {
                        console.error("Browser-to-Cloud sync failed for order:", order.id, _err);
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
                        } catch (_err) {
                            console.error("Browser-to-Local sync failed for order:", order.id, _err);
                        }
                    }
                }
            } catch (_err) {
                console.error("Error in processBrowserSync:", _err);
            }
        };

        const interval = setInterval(processBrowserSync, 10000); // Check every 10s
        processBrowserSync();
        return () => clearInterval(interval);
    }, [autoSync, isServerOnline, localServerIp, LOCAL_API]);



    // 6. 🕒 Cloud -> Local Counter Sync
    useEffect(() => {
        if (!features?.cloudBackup || status === 'offline' || !autoSync) return;

        const targetBranches = configuredBranches.length > 0
            ? configuredBranches
            : (activeBranchId && activeBranchId !== 'all' ? [activeBranchId] : []);

        if (targetBranches.length === 0) return;

        const syncSingleCounter = async (bId: string, cloudVal: number, data: any) => {
            try {
                const res = await fetch(`${LOCAL_API}/orders/counter/sync`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ 
                        branchId: bId, 
                        lastOrderNumber: cloudVal 
                    })
                });

                if (res.ok) {
                    const result = await res.json();
                    const localCounter = result.counter;
                    if (!localCounter) return;
                    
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
                        const counterRef = doc(db, 'branch_counters', bId);
                        await runTransaction(db, async (transaction) => {
                            const counterDoc = await transaction.get(counterRef);
                            const cData = counterDoc.exists() ? counterDoc.data() : {};
                            const currentCloudVal = cData.lastOrderNumber || 0;
                            const cloudLocalSessionMillis = getTsMillis(cData.localSessionStartDate);
                            const localStartIso = localCounter.updatedAt;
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

                            if (isNewerSession) {
                                updateObj.localSessionStartDate = localStartIso;
                                if (isFullReset) {
                                    updateObj.lastResetAt = serverTimestamp();
                                }
                            }

                            if (Object.keys(updateObj).length > 1) {
                                transaction.set(counterRef, updateObj, { merge: true });
                            }
                        });
                    }
                }
            } catch (_err) {
                console.error("Error in syncSingleCounter for branch", bId, _err);
            }
        };

        const unsubs: (() => void)[] = [];

        if (targetBranches.includes('all')) {
            const countersCol = collection(db, 'branch_counters');
            const unsub = onSnapshot(countersCol, { includeMetadataChanges: true }, async (snapshot) => {
                const currentRole = useLocalServerStore.getState().deviceRole;
                const isServer = currentRole === 'server';
                if (!isServer) return;

                for (const change of snapshot.docChanges()) {
                    if (change.type === 'added' || change.type === 'modified') {
                        const data = change.doc.data();
                        const branchId = change.doc.id;
                        const cloudVal = data.lastOrderNumber || 0;
                        await syncSingleCounter(branchId, cloudVal, data);
                    }
                }
            });
            unsubs.push(unsub);
        } else {
            targetBranches.forEach(bId => {
                const counterRef = doc(db, 'branch_counters', bId);
                const unsub = onSnapshot(counterRef, { includeMetadataChanges: true }, async (snap) => {
                    const currentRole = useLocalServerStore.getState().deviceRole;
                    const isServer = currentRole === 'server';
                    if (!isServer) return;

                    if (snap.exists()) {
                        const data = snap.data();
                        const cloudVal = data.lastOrderNumber || 0;
                        await syncSingleCounter(bId, cloudVal, data);
                    }
                });
                unsubs.push(unsub);
            });
        }

        return () => {
            unsubs.forEach(unsub => unsub());
        };
    }, [deviceRole, status, LOCAL_API, autoSync, activeBranchId, configuredBranches, features]);

    // 7. Render a small indicator/toggle for Force Local Mode
    if (!isLocalFirst && !isDev) return null;

    return null;
}

