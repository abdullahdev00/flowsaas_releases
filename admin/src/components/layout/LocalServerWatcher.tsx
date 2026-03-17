import { useEffect, useState, useRef } from 'react';
import { useMenuStore } from '../../store/useMenuStore';
import { useLocalServerStore } from '../../store/useLocalServerStore';
import { CheckCircle2, ServerOff, Loader2, CloudUpload } from 'lucide-react';
import { db } from '../../firebase';
import { doc, setDoc, serverTimestamp, onSnapshot } from 'firebase/firestore';
import { encryptString, decryptString } from '../../utils/encryption';

declare global {
    interface Window {
        electronAPI?: {
            getLocalIP: () => Promise<string>;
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
    const { localServerIp, setLocalServerIp, setServerOnline, autoSync } = useLocalServerStore();
    const LOCAL_API = `http://${localServerIp}:3001/api`;
    
    // Status: 'checking' | 'offline' | 'syncing' | 'synced' | 'error'
    const [status, setStatus] = useState<'checking' | 'offline' | 'syncing' | 'synced' | 'error'>('checking');
    const [pendingSyncCount, setPendingSyncCount] = useState(0);
    const [isUploading, setIsUploading] = useState(false);

    const isDev = import.meta.env.MODE === 'development';
    const lastSyncHash = useRef(''); 

    // 1. 🔍 IP Auto-Discovery Logic
    useEffect(() => {
        // A. If we are the MAIN HOST in Electron, announce our IP to Firestore
        if (isElectron && window.electronAPI?.isMainHost()) {
            const broadcastIp = async () => {
                const myIp = await window.electronAPI!.getLocalIP();
                if (myIp && myIp !== '127.0.0.1') {
                    const encryptedIp = encryptString(myIp);
                    await setDoc(doc(db, 'settings', 'ip'), {
                        mainIp: encryptedIp,
                        updatedAt: serverTimestamp(),
                        hostName: 'main-pos',
                        status: 'online'
                    }, { merge: true });
                    console.log("📢 Main POS IP Broadcasted to settings/ip (Encrypted)");
                }
            };
            broadcastIp();
            // Also broadcast occasionally to keep it fresh
            const interval = setInterval(broadcastIp, 300000); // 5 minutes
            return () => clearInterval(interval);
        }

        // B. Listen for IP updates from Firestore (Discovery Mode)
        const unsub = onSnapshot(doc(db, 'settings', 'ip'), (snap) => {
            // ONLY clients (non-main hosts) should auto-update their IP from discovery
            const isMainHost = isElectron && window.electronAPI?.isMainHost();
            
            if (snap.exists() && !isMainHost) {
                const data = snap.data();
                if (data.mainIp) {
                    try {
                        const decryptedIp = decryptString(data.mainIp);
                        if (decryptedIp && decryptedIp !== localServerIp && decryptedIp !== '127.0.0.1') {
                            console.log("📡 Remote POS IP Discovered:", decryptedIp);
                            setLocalServerIp(decryptedIp);
                        }
                    } catch (err) {
                        console.error("Failed to decrypt discovered IP:", err);
                    }
                }
            }
        });

        return () => unsub();
    }, [localServerIp, setLocalServerIp]);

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
    }, [localServerIp, setServerOnline, isElectron]);

    // 3. 🔄 Auto-Sync Logic (Firebase -> Local PouchDB)
    useEffect(() => {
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
        if (status === 'offline' || !navigator.onLine || !autoSync) return;

        const processSyncQueue = async () => {
            try {
                const res = await fetch(`${LOCAL_API}/sync/queue`);
                if (!res.ok) return;
                
                const data = await res.json();
                if (!data.success || !data.queue?.length) {
                    setPendingSyncCount(0);
                    return;
                }

                setPendingSyncCount(data.queue.length);
                setIsUploading(true);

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
                
                setIsUploading(false);
            } catch (err) { setIsUploading(false); }
        };

        const interval = setInterval(processSyncQueue, 15000);
        processSyncQueue(); 
        return () => clearInterval(interval);
    }, [status, LOCAL_API, autoSync]);

    const manualSync = async () => {
        if (isUploading) return;
        setIsUploading(true);
        // We just call the processSyncQueue logic once here
        try {
            const res = await fetch(`${LOCAL_API}/sync/queue`);
            const data = await res.json();
            if (data.success && data.queue?.length) {
                for (const item of data.queue) {
                    const orderRef = doc(db, 'orders', item.entityId);
                    const { _id, _rev, ...firestoreData } = item.data;
                    await setDoc(orderRef, { ...firestoreData, updatedAt: serverTimestamp() }, { merge: true });
                    await fetch(`${LOCAL_API}/sync/done`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ syncId: item._id })
                    });
                }
            }
        } catch (e) { console.error(e); }
        setIsUploading(false);
    };

    if (!isDev && !isElectron) return null;
    if (status === 'offline') return null; 

    return (
        <div className="fixed bottom-4 left-24 z-[60] flex items-center space-x-2 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold shadow-sm dark:border-zinc-800 dark:bg-zinc-900 transition-all duration-300">
            {status === 'checking' && <span className="flex items-center gap-1.5 text-zinc-500"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Local Server...</span>}
            {status === 'syncing' && <span className="flex items-center gap-1.5 text-blue-500"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Pushing to PouchDB...</span>}
            {status === 'synced' && (
                <div className="flex items-center gap-3">
                    <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Local Ready
                    </span>
                    {pendingSyncCount > 0 && (
                        <div className="flex items-center gap-2">
                            <span className={`flex items-center gap-1.5 ${isUploading ? 'text-amber-500 animate-pulse' : 'text-amber-500'}`}>
                                <CloudUpload className="h-3.5 w-3.5" /> {pendingSyncCount} {isUploading ? 'Syncing...' : 'Pending'}
                            </span>
                            {!autoSync && !isUploading && (
                                <button 
                                    onClick={manualSync}
                                    className="px-2 py-0.5 bg-primary text-black rounded text-[10px] font-bold hover:bg-primary/80"
                                >
                                    Sync Now
                                </button>
                            )}
                        </div>
                    )}
                </div>
            )}
            {status === 'error' && <span className="flex items-center gap-1.5 text-red-500"><ServerOff className="h-3.5 w-3.5" /> Failed</span>}
        </div>
    );
}
