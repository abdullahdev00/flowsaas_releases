import { useEffect, useState, useRef } from 'react';
import { useMenuStore } from '../../store/useMenuStore';
import { useLocalServerStore } from '../../store/useLocalServerStore';
import { db } from '../../firebase';
import { doc, setDoc, serverTimestamp, onSnapshot, query, collection, where, orderBy, limit } from 'firebase/firestore';
import type { QuerySnapshot, DocumentChange } from 'firebase/firestore';
import { encryptString } from '../../utils/encryption';
import { useAuth } from '../../context/AuthContext';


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
    const { products, categories, deals, isSynced } = useMenuStore();
    const { 
        localServerIp, setLocalServerIp, setServerOnline, autoSync, autoDiscover, 
        setBroadcastedIp, setLastBroadcastTime, setDetectedInterface, setDetectedIps 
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
                        console.log(`📡 [${activeBranchId}] Branch POS IP Discovered:`, data.ipAddress);
                        setLocalServerIp(data.ipAddress);
                        setBroadcastedIp(data.ipAddress);
                    }
                }
            });
            return () => unsub();
        }

        return () => {};
    }, [localServerIp, setLocalServerIp, autoDiscover, activeBranchId]);

    // 2. 🔌 Server Health Connection Check
    useEffect(() => {
        // If there's no IP, we can't check
        if (!localServerIp || localServerIp === 'localhost' || localServerIp === '127.0.0.1') {
            if (isElectron) {
                // Main host is always "online" if it's the server
                setServerOnline(true);
            } else {
                setServerOnline(false);
            }
            return;
        }

        const checkServer = async () => {
            try {
                // Short timeout for health check
                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), 2000);

                const res = await fetch(`http://${localServerIp}:3001/status`, { signal: controller.signal });
                clearTimeout(timeoutId);
                
                if (res.ok) {
                    setStatus(prev => prev === 'checking' ? 'synced' : prev);
                    setServerOnline(true);
                } else {
                    setServerOnline(false);
                }
            } catch (err) {
                // If we were syncing and it failed, maybe server went down
                if (status !== 'checking') setStatus('offline');
                setServerOnline(false);
            }
        };

        checkServer();
        const interval = setInterval(checkServer, 10000); // Check every 10s
        return () => clearInterval(interval);
    }, [localServerIp, setServerOnline]);

    // 3. 🔄 Auto-Sync Logic (Firebase -> Local PouchDB)
    useEffect(() => {
        // ONLY the server (Boss PC) should perform cloud -> local synchronization
        const { deviceRole } = useLocalServerStore.getState();
        if (deviceRole !== 'server') return;

        // Stop if auto-sync is OFF or server is unavailable
        if (!autoSync || !isSynced || status === 'offline' || status === 'checking') return;

        const currentHash = `${products.length}-${categories.length}-${deals.length}`;
        if (currentHash === '0-0-0' || lastSyncHash.current === currentHash) return;

        const syncToLocal = async () => {
            setStatus('syncing');
            try {
                const response = await fetch(`${LOCAL_API}/sync/menu`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ products, categories, deals })
                });

                if (response.ok) {
                    lastSyncHash.current = currentHash;
                    setTimeout(() => setStatus('synced'), 500); 
                } else {
                    setStatus('error');
                }
            } catch (err) {
                setStatus('error');
                console.error("Local Server Sync Failed", err);
            }
        };

        syncToLocal();

    }, [products, categories, deals, isSynced, status, LOCAL_API, autoSync]);
    
    // 🔄 EFFECT: Monitor Sync Queue and push Local Orders to Firestore
    useEffect(() => {
        const { deviceRole } = useLocalServerStore.getState();
        if (deviceRole !== 'server' || status === 'offline' || !navigator.onLine || !autoSync) return;

        const processSyncQueue = async () => {
            try {
                const res = await fetch(`${LOCAL_API}/sync/queue`);
                if (!res.ok) return;
                
                const data = await res.json();
                if (!data.success || !data.queue?.length) {
                    return;
                }

                for (const item of data.queue) {
                    try {
                        const orderRef = doc(db, 'orders', item.entityId);
                        const { _id, _rev, ...firestoreData } = item.data;
                        await setDoc(orderRef, { ...firestoreData, updatedAt: serverTimestamp() }, { merge: true });
                        await fetch(`${LOCAL_API}/sync/done`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ syncId: item._id })
                        });
                    } catch (err) { console.error(err); }
                }
                // 🧹 NEW: Trigger automatic purge of synced terminal orders
                await fetch(`${LOCAL_API}/sync/purge`, { method: 'POST' });
            } catch (err) { }
        };

        const interval = setInterval(processSyncQueue, 15000);
        processSyncQueue(); 
        return () => clearInterval(interval);
    }, [status, LOCAL_API, autoSync]);

    // 5. ☁️ Cloud -> Local Sync (Incoming Cloud Orders)
    // ONLY the server (Boss PC) pulls from Firestore and pushes to Local PouchDB.
    // It strictly pulls only orders matching the activeBranchId.
    useEffect(() => {
        const { deviceRole, isLocalFirst } = useLocalServerStore.getState();
        if (deviceRole !== 'server' || !isLocalFirst || !activeBranchId || activeBranchId === 'all' || status === 'offline' || !autoSync) return;

        console.log(`[Sync] Starting Cloud -> Local branch-aware listener for: ${activeBranchId}`);

        const cloudQuery = query(
            collection(db, 'orders'),
            where('branchId', '==', activeBranchId),
            orderBy('updatedAt', 'desc'),
            limit(50)
        );

        const unsub = onSnapshot(cloudQuery, (snapshot: QuerySnapshot) => {
            snapshot.docChanges().forEach(async (change: DocumentChange) => {
                if (change.type === 'added' || change.type === 'modified') {
                    const order = { id: change.doc.id, ...change.doc.data() } as any;
                    
                    // Optimization: Only push to local if cloud was updated more recently
                    try {
                        await fetch(`${LOCAL_API}/orders/cloud-sync`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(order)
                        });
                    } catch (err) {
                        console.error("[LocalServerWatcher] Cloud-sync push failed:", err);
                    }
                }
            });
        }, (err: Error) => {
            console.error("[LocalServerWatcher] Cloud-sync listener error:", err);
        });

        return () => unsub();
    }, [status, LOCAL_API, autoSync, activeBranchId]);

    // Only hide if we are in pure cloud mode (not local-first) and not in electron
    const { isLocalFirst } = useLocalServerStore.getState();
    if (!isElectron && !isLocalFirst && !isDev) return null;

    return null;
}

