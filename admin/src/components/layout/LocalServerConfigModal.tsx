import { useState } from 'react';
import { Database, X, Zap, Cloud, Monitor, Wifi, RefreshCcw, CloudDownload, DatabaseBackup } from 'lucide-react';
import { collection, getDocs, query, where, orderBy, limit, doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase';
import { encryptString } from '../../utils/encryption';
import { useNotificationStore } from '../../store/useNotificationStore';
import { useLocalServerStore } from '../../store/useLocalServerStore';

interface LocalServerConfigModalProps {
    isOpen: boolean;
    onClose: () => void;
    isLocalServerOnline: boolean;
    isMongoOnline: boolean;
    isLocalServerEnabled: boolean;
    setLocalServerEnabled: (val: boolean) => void;
    isLocalFirst: boolean;
    handleModeToggle: (val: boolean) => void;
    isElectron: boolean;
    tempIp: string;
    setTempIp: (val: string) => void;
    setLocalServerIp: (val: string) => void;
    autoSync: boolean;
    setAutoSync: (val: boolean) => void;
    isMongoLocalEnabled: boolean;
    setMongoLocalEnabled: (val: boolean) => void;
    mongoIp: string;
    setMongoIp: (val: string) => void;
    storeDetectedIps: Array<{ name: string, address: string }>;
    setBroadcastedIp: (val: string) => void;
    setLastBroadcastTime: (val: string) => void;
    activeBranchId: string;
}

export default function LocalServerConfigModal({
    isOpen,
    onClose,
    isLocalServerOnline,
    isMongoOnline,
    isLocalServerEnabled,
    setLocalServerEnabled,
    isLocalFirst,
    handleModeToggle,
    isElectron,
    tempIp,
    setTempIp,
    setLocalServerIp,
    autoSync,
    setAutoSync,
    isMongoLocalEnabled,
    setMongoLocalEnabled,
    mongoIp,
    setMongoIp,
    storeDetectedIps,
    setBroadcastedIp,
    setLastBroadcastTime,
    activeBranchId
}: LocalServerConfigModalProps) {
    const [isSyncingIp, setIsSyncingIp] = useState(false);
    const [isPerformingFullSync, setIsPerformingFullSync] = useState(false);
    const [syncProgress, setSyncProgress] = useState({ current: 0, total: 0, stage: '' });
    const [tempMongoIp, setTempMongoIp] = useState(mongoIp);
    const { addNotification } = useNotificationStore();

    const handleFullSync = async () => {
        if (isPerformingFullSync) return;

        const activeIp = isMongoLocalEnabled ? mongoIp : useLocalServerStore.getState().localServerIp;
        if (!activeIp) {
            addNotification({ title: 'Error', message: 'Set an IP first!', type: 'error' });
            return;
        }

        const LOCAL_API = `http://${activeIp}:3001/api`;
        setIsPerformingFullSync(true);

        try {
            const totalSteps = 16;

            // 1. Sync Inventory Items
            setSyncProgress({ current: 0, total: totalSteps, stage: 'Fetching Inventory...' });
            const q = activeBranchId === 'all'
                ? query(collection(db, 'inventory'))
                : query(collection(db, 'inventory'),
                    where('branchId', 'in', [activeBranchId, 'global', 'all', ''])
                );

            const snap = await getDocs(q);
            const { Timestamp } = await import('firebase/firestore');

            // Reusable timestamp cleaner
            const processData = (obj: any) => {
                const newObj: any = { ...obj };
                for (const key in newObj) {
                    if (newObj[key] instanceof Timestamp) {
                        newObj[key] = newObj[key].toDate().toISOString();
                    } else if (newObj[key] && typeof newObj[key] === 'object' && newObj[key].seconds && typeof newObj[key].seconds === 'number') {
                        newObj[key] = new Date(newObj[key].seconds * 1000).toISOString();
                    }
                }
                return newObj;
            };

            const items = snap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));

            console.log("📥 Sync Step 1: Inventory", items.length);
            if (items.length > 0) {
                const res = await fetch(`${LOCAL_API}/sync/inventory`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ items })
                });
                if (!res.ok) throw new Error(`Inventory sync failed: ${res.statusText}`);
                console.log("✅ Inventory Synced");
            }

            // 2. Sync Recent Inventory History (Last 200 logs)
            setSyncProgress({ current: 1, total: totalSteps, stage: 'Syncing History...' });
            const hq = activeBranchId === 'all'
                ? query(collection(db, 'inventory_history'), orderBy('timestamp', 'desc'), limit(200))
                : query(collection(db, 'inventory_history'),
                    where('branchId', 'in', [activeBranchId, 'global', 'all', '']),
                    orderBy('timestamp', 'desc'),
                    limit(200)
                );

            const hSnap = await getDocs(hq);
            const logs = hSnap.docs.map(doc => {
                const data = doc.data();
                return {
                    id: doc.id,
                    ...data,
                    timestamp: data.timestamp instanceof Timestamp ? data.timestamp.toDate().toISOString() : data.timestamp
                };
            });

            console.log("📥 Sync Step 2: History", logs.length);
            if (logs.length > 0) {
                const res = await fetch(`${LOCAL_API}/sync/history`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ logs })
                });
                if (!res.ok) throw new Error(`History sync failed: ${res.statusText}`);
                console.log("✅ History Synced");
            }

            // 3. Sync Products (needed for recipes) — fetch ALL, menu uses branchIds (array) not branchId
            setSyncProgress({ current: 2, total: totalSteps, stage: 'Pushing Products...' });
            const pq = query(collection(db, 'products'));

            const pSnap = await getDocs(pq);
            const products = pSnap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));

            console.log("📥 Sync Step 3: Products", products.length);
            if (products.length > 0) {
                const res = await fetch(`${LOCAL_API}/sync/products`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ products })
                });
                if (!res.ok) throw new Error(`Product sync failed: ${res.statusText}`);
                console.log("✅ Products Synced");
            }

            // 4. Sync Categories
            setSyncProgress({ current: 3, total: totalSteps, stage: 'Syncing Categories...' });
            const cq = query(collection(db, 'categories'), orderBy('order', 'asc'));
            const cSnap = await getDocs(cq);
            const categories = cSnap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));

            console.log("📥 Sync Step 4: Categories", categories.length);
            if (categories.length > 0) {
                const res = await fetch(`${LOCAL_API}/sync/categories`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ categories })
                });
                if (!res.ok) throw new Error(`Category sync failed: ${res.statusText}`);
                console.log("✅ Categories Synced");
            }

            // 5. Sync Deals
            setSyncProgress({ current: 4, total: totalSteps, stage: 'Syncing Deals...' });
            const dq = query(collection(db, 'deals'), orderBy('createdAt', 'desc'));
            const dSnap = await getDocs(dq);
            const deals = dSnap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));

            console.log("📥 Sync Step 5: Deals", deals.length);
            if (deals.length > 0) {
                const res = await fetch(`${LOCAL_API}/sync/deals`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ deals })
                });
                if (!res.ok) throw new Error(`Deals sync failed: ${res.statusText}`);
                console.log("✅ Deals Synced");
            }

            // 6. Sync Tables
            setSyncProgress({ current: 5, total: totalSteps, stage: 'Syncing Tables...' });
            const tq = activeBranchId === 'all'
                ? query(collection(db, 'tables'))
                : query(collection(db, 'tables'), where('branchId', '==', activeBranchId));
            const tSnap = await getDocs(tq);
            const tables = tSnap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));

            console.log("📥 Sync Step 6: Tables", tables.length);
            if (tables.length > 0) {
                const res = await fetch(`${LOCAL_API}/sync/tables`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ tables })
                });
                if (!res.ok) throw new Error(`Tables sync failed: ${res.statusText}`);
                console.log("✅ Tables Synced");
            }

            // 7. Sync Old Orders from Firebase
            setSyncProgress({ current: 6, total: totalSteps, stage: 'Syncing Old Orders...' });
            try {
                const oq = activeBranchId === 'all'
                    ? query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(500))
                    : query(collection(db, 'orders'),
                        where('branchId', '==', activeBranchId),
                        orderBy('createdAt', 'desc'),
                        limit(500)
                    );
                const oSnap = await getDocs(oq);
                const orders = oSnap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));

                if (orders.length > 0) {
                    // Send in chunks of 100 to avoid payload size issues
                    const chunkSize = 100;
                    for (let i = 0; i < orders.length; i += chunkSize) {
                        const chunk = orders.slice(i, i + chunkSize);
                        await fetch(`${LOCAL_API}/sync/orders`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ orders: chunk })
                        });
                        setSyncProgress({ current: 6, total: totalSteps, stage: `Syncing Orders... (${Math.min(i + chunkSize, orders.length)}/${orders.length})` });
                    }
                }
            } catch (orderErr) {
                console.warn("Orders sync skipped or failed:", orderErr);
            }

            // 8. Sync Order Counter
            setSyncProgress({ current: 7, total: totalSteps, stage: 'Aligning Counters...' });
            try {
                const counterPath = activeBranchId && activeBranchId !== 'all'
                    ? ['branch_counters', activeBranchId]
                    : ['settings', 'counters'];

                const { getDoc } = await import('firebase/firestore');
                const counterRef = doc(db, counterPath[0], counterPath[1] || 'default');
                const counterSnap = await getDoc(counterRef);

                if (counterSnap.exists()) {
                    const cloudVal = counterSnap.data().lastOrderNumber || 0;
                    await fetch(`${LOCAL_API}/orders/counter/sync`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ branchId: activeBranchId || 'default', lastOrderNumber: cloudVal })
                    });
                }
            } catch (cErr) {
                console.warn("Counter sync skipped or failed:", cErr);
            }

            // 9. Sync Suppliers
            setSyncProgress({ current: 8, total: totalSteps, stage: 'Syncing Suppliers...' });
            const supQ = activeBranchId === 'all'
                ? query(collection(db, 'suppliers'))
                : query(collection(db, 'suppliers'),
                    where('branchId', 'in', [activeBranchId, 'global', 'all', ''])
                );
            const supSnap = await getDocs(supQ);
            const suppliers = supSnap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));

            if (suppliers.length > 0) {
                const res = await fetch(`${LOCAL_API}/sync/suppliers`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ suppliers })
                });
                if (!res.ok) throw new Error(`Suppliers sync failed: ${res.statusText}`);
            }

            // 10. Sync Supplier Transactions (Mirroring ledger)
            setSyncProgress({ current: 9, total: totalSteps, stage: 'Syncing Ledger Transactions...' });
            const txQ = query(collection(db, 'supplier_transactions'), orderBy('date', 'desc'), limit(500));
            const txSnap = await getDocs(txQ);
            const transactions = txSnap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));

            if (transactions.length > 0) {
                const res = await fetch(`${LOCAL_API}/sync/supplier_transactions`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ transactions })
                });
                if (!res.ok) throw new Error(`Supplier transactions sync failed: ${res.statusText}`);
            }

            // 11. Sync Expenses
            setSyncProgress({ current: 10, total: totalSteps, stage: 'Syncing Expenses...' });
            const expQ = activeBranchId === 'all'
                ? query(collection(db, 'expenses'), orderBy('date', 'desc'), limit(500))
                : query(collection(db, 'expenses'),
                    where('branchId', '==', activeBranchId),
                    orderBy('date', 'desc'),
                    limit(500)
                );
            const expSnap = await getDocs(expQ);
            const expenses = expSnap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));

            if (expenses.length > 0) {
                const res = await fetch(`${LOCAL_API}/sync/expenses`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ expenses })
                });
                if (!res.ok) throw new Error(`Expenses sync failed: ${res.statusText}`);
            }

            // 12. Sync Staff (Admins)
            setSyncProgress({ current: 11, total: totalSteps, stage: 'Syncing Staff...' });
            const adminSnap = await getDocs(collection(db, 'admins'));
            const admins = adminSnap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));

            if (admins.length > 0) {
                const res = await fetch(`${LOCAL_API}/sync/admins`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ admins })
                });
                if (!res.ok) throw new Error(`Staff sync failed: ${res.statusText}`);
            }

            // 13. Sync Staff Attendance
            setSyncProgress({ current: 12, total: totalSteps, stage: 'Syncing Attendance...' });
            const attQ = activeBranchId === 'all'
                ? query(collection(db, 'staff_attendance'), orderBy('date', 'desc'), limit(500))
                : query(collection(db, 'staff_attendance'),
                    where('branchId', '==', activeBranchId),
                    orderBy('date', 'desc'),
                    limit(500)
                );
            const attSnap = await getDocs(attQ);
            const attendance = attSnap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));

            if (attendance.length > 0) {
                const res = await fetch(`${LOCAL_API}/sync/staff_attendance`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ attendance })
                });
                if (!res.ok) throw new Error(`Attendance sync failed: ${res.statusText}`);
            }

            // 14. Sync Finance Accounts
            setSyncProgress({ current: 13, total: totalSteps, stage: 'Syncing Accounts...' });
            const accQ = activeBranchId === 'all'
                ? query(collection(db, 'finance_accounts'))
                : query(collection(db, 'finance_accounts'), where('branchId', '==', activeBranchId));
            const accSnap = await getDocs(accQ);
            const accounts = accSnap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));

            if (accounts.length > 0) {
                const res = await fetch(`${LOCAL_API}/sync/finance_accounts`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ accounts })
                });
                if (!res.ok) throw new Error(`Finance accounts sync failed: ${res.statusText}`);
            }

            // 15. Sync Finance Transactions
            setSyncProgress({ current: 14, total: totalSteps, stage: 'Syncing Transactions...' });
            const ftxQ = activeBranchId === 'all'
                ? query(collection(db, 'finance_transactions'), orderBy('date', 'desc'), limit(500))
                : query(collection(db, 'finance_transactions'),
                    where('branchId', '==', activeBranchId),
                    orderBy('date', 'desc'),
                    limit(500)
                );
            const ftxSnap = await getDocs(ftxQ);
            const finance_transactions = ftxSnap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));

            if (finance_transactions.length > 0) {
                const res = await fetch(`${LOCAL_API}/sync/finance_transactions`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ transactions: finance_transactions })
                });
                if (!res.ok) throw new Error(`Finance transactions sync failed: ${res.statusText}`);
            }

            // 16. Sync Shifts
            setSyncProgress({ current: 15, total: totalSteps, stage: 'Syncing Shifts...' });
            const shiftQ = activeBranchId === 'all'
                ? query(collection(db, 'shifts'))
                : query(collection(db, 'shifts'), where('branchId', '==', activeBranchId));
            const shiftSnap = await getDocs(shiftQ);
            const shifts = shiftSnap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));

            if (shifts.length > 0) {
                const res = await fetch(`${LOCAL_API}/sync/shifts`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ shifts })
                });
                if (!res.ok) throw new Error(`Shifts sync failed: ${res.statusText}`);
            }

            addNotification({
                title: 'Full Sync Complete ✅',
                message: `Mirrored: ${items.length} inventory, ${products.length} products, ${suppliers.length} suppliers, ${expenses.length} expenses, ${admins.length} staff, attendance & finance data to local.`,
                type: 'success'
            });
        } catch (err) {
            console.error("Full Sync Error:", err);
            addNotification({ title: 'Sync Failed', message: (err as any).message, type: 'error' });
        } finally {
            setIsPerformingFullSync(false);
            setSyncProgress({ current: 0, total: 0, stage: '' });
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-in fade-in duration-300">
            <div className="w-full max-w-md max-h-[90vh] bg-surface border border-border-subtle rounded-[2.5rem] shadow-[0_32px_128px_-32px_rgba(0,0,0,0.4)] overflow-hidden animate-in zoom-in-95 duration-300 flex flex-col">
                {/* Glass Header */}
                <div className="px-6 py-5 border-b border-border-subtle flex items-center justify-between bg-surface-lighter/50">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary ring-1 ring-primary/20">
                            <Database size={20} />
                        </div>
                        <div>
                            <h3 className="text-xs font-black uppercase tracking-widest text-text-main">Data Protocol</h3>
                            <div className="flex items-center gap-1.5 mt-0.5">
                                <div className={`size-1.5 rounded-full ${(isMongoLocalEnabled ? isMongoOnline : isLocalServerOnline) ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
                                <span className={`text-[8px] font-black uppercase tracking-widest ${(isMongoLocalEnabled ? isMongoOnline : isLocalServerOnline) ? 'text-green-500' : 'text-red-500'}`}>
                                    {(isMongoLocalEnabled ? isMongoOnline : isLocalServerOnline) ? 'Server Active' : 'Offline Mode'}
                                </span>
                            </div>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 hover:bg-surface-light rounded-full transition-colors text-text-muted hover:text-text-main"
                    >
                        <X size={18} />
                    </button>
                </div>
                <div className="p-6 space-y-6 flex-1 overflow-y-auto custom-scrollbar">
                    {/* Protocol Selector - The "Brain" */}
                    <div className="space-y-4">
                        <div className="flex items-center justify-between px-2">
                            <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">Active Protocols</span>
                            <div className="flex items-center gap-2">
                                {isMongoLocalEnabled && (
                                    <div className="flex items-center gap-1">
                                        <div className={`size-1.5 rounded-full ${isMongoOnline ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
                                        <span className="text-[8px] font-black uppercase text-text-muted">Mongo</span>
                                    </div>
                                )}
                                {isLocalServerEnabled && (
                                    <div className="flex items-center gap-1 border-l border-border-subtle pl-2">
                                        <div className={`size-1.5 rounded-full ${isLocalServerOnline ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
                                        <span className="text-[8px] font-black uppercase text-text-muted">Electron</span>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Mode Cards - Compact Style */}
                        <div className="grid gap-2">
                            {/* 1. Dedicated MongoDB Mode */}
                            <div className={`p-3 rounded-2xl border transition-all ${isMongoLocalEnabled ? 'bg-primary/5 border-primary/20' : 'bg-surface border-border-subtle'}`}>
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className={`size-8 rounded-xl flex items-center justify-center ${isMongoLocalEnabled ? 'bg-primary text-black' : 'bg-surface-light text-text-muted'}`}>
                                            <Database size={16} />
                                        </div>
                                        <div>
                                            <h4 className="text-xs font-black uppercase tracking-tight text-text-main">Mongoose Protocol</h4>
                                            <p className="text-[9px] font-medium text-text-muted">Direct MongoDB Integration</p>
                                        </div>
                                    </div>
                                    <button
                                        onClick={() => setMongoLocalEnabled(!isMongoLocalEnabled)}
                                        className={`relative w-8 h-4 rounded-full transition-all ${isMongoLocalEnabled ? 'bg-primary' : 'bg-surface-light border border-border-subtle'}`}
                                    >
                                        <div className={`absolute top-[2px] transition-all size-3 rounded-full ${isMongoLocalEnabled ? 'left-[1.1rem] bg-black' : 'left-[2px] bg-text-muted'}`} />
                                    </button>
                                </div>

                                {isMongoLocalEnabled && (
                                    <div className="mt-3 pl-11 flex items-center gap-2">
                                        <div className="flex-1 space-y-1">
                                            <div className="bg-surface-lighter rounded-lg border border-border-subtle px-3 py-1.5 flex items-center gap-2">
                                                <Monitor size={10} className="text-text-muted" />
                                                <input
                                                    type="text"
                                                    value={tempMongoIp}
                                                    onChange={(e) => setTempMongoIp(e.target.value)}
                                                    className="bg-transparent border-none outline-none text-[10px] font-mono font-bold text-text-main w-full"
                                                    placeholder="localhost"
                                                />
                                            </div>
                                            <p className="text-[8px] text-text-muted px-1 font-bold">Protocol targeting port <span className="text-primary">3001</span></p>
                                        </div>
                                        <button
                                            onClick={() => {
                                                setMongoIp(tempMongoIp || 'localhost');
                                                addNotification({ title: 'Protocol Linked', message: `Mongo targeting: ${tempMongoIp || 'localhost'}`, type: 'success' });
                                            }}
                                            className="px-3 py-1.5 bg-primary text-black text-[9px] font-black uppercase rounded-lg hover:scale-105 active:scale-95 transition-all"
                                        >
                                            Save
                                        </button>
                                    </div>
                                )}
                            </div>

                            {/* 2. Electron Local Server Mode */}
                            <div className={`p-3 rounded-2xl border transition-all ${isLocalServerEnabled ? 'bg-primary/5 border-primary/20' : 'bg-surface border-border-subtle'}`}>
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className={`size-8 rounded-xl flex items-center justify-center ${isLocalServerEnabled ? 'bg-primary text-black' : 'bg-surface-light text-text-muted'}`}>
                                            <Monitor size={16} />
                                        </div>
                                        <div>
                                            <h4 className="text-xs font-black uppercase tracking-tight text-text-main">Electron Bridge</h4>
                                            <p className="text-[9px] font-medium text-text-muted">Local Server & Cloud Sync</p>
                                        </div>
                                    </div>
                                    <button
                                        onClick={() => setLocalServerEnabled(!isLocalServerEnabled)}
                                        className={`relative w-8 h-4 rounded-full transition-all ${isLocalServerEnabled ? 'bg-primary' : 'bg-surface-light border border-border-subtle'}`}
                                    >
                                        <div className={`absolute top-[2px] transition-all size-3 rounded-full ${isLocalServerEnabled ? 'left-[1.1rem] bg-black' : 'left-[2px] bg-text-muted'}`} />
                                    </button>
                                </div>

                                {isLocalServerEnabled && (
                                    <div className="mt-3 pl-11 space-y-2">
                                        <div className="flex items-center gap-2">
                                            <div className="flex-1 bg-surface-lighter rounded-lg border border-border-subtle px-3 py-1.5 flex items-center gap-2">
                                                <Wifi size={10} className="text-text-muted" />
                                                <input
                                                    type="text"
                                                    value={tempIp}
                                                    onChange={(e) => setTempIp(e.target.value)}
                                                    className="bg-transparent border-none outline-none text-[10px] font-mono font-bold text-text-main w-full"
                                                    placeholder="Server IP..."
                                                />
                                            </div>
                                            <button
                                                onClick={() => setLocalServerIp(tempIp)}
                                                className="px-3 py-1.5 bg-primary text-black text-[9px] font-black uppercase rounded-lg hover:scale-105 active:scale-95 transition-all"
                                            >
                                                Save
                                            </button>
                                        </div>

                                        <div className="flex items-center justify-between px-1">
                                            <div className="flex items-center gap-2">
                                                <div className={`size-1.5 rounded-full ${autoSync ? 'bg-primary' : 'bg-text-muted'}`} />
                                                <span className="text-[8px] font-black uppercase text-text-muted tracking-widest">Auto Sync</span>
                                            </div>
                                            <button
                                                onClick={() => setAutoSync(!autoSync)}
                                                className={`relative w-6 h-3 rounded-full transition-all ${autoSync ? 'bg-primary' : 'bg-surface-light border border-border-subtle'}`}
                                            >
                                                <div className={`absolute top-[1px] transition-all size-2 rounded-full ${autoSync ? 'left-[0.8rem] bg-black' : 'left-[1px] bg-text-muted'}`} />
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* 3. Cloud Mode Fallback */}
                            <div className={`p-3 rounded-2xl border transition-all ${!isLocalFirst ? 'bg-primary/5 border-primary/20' : 'bg-surface border-border-subtle'}`}>
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className={`size-8 rounded-xl flex items-center justify-center ${!isLocalFirst ? 'bg-primary text-black' : 'bg-surface-light text-text-muted'}`}>
                                            <Cloud size={16} />
                                        </div>
                                        <div>
                                            <h4 className="text-xs font-black uppercase tracking-tight text-text-main">Cloud-Direct</h4>
                                            <p className="text-[9px] font-medium text-text-muted">Prefer Firebase Connection</p>
                                        </div>
                                    </div>
                                    <button
                                        onClick={() => handleModeToggle(!isLocalFirst)}
                                        className={`relative w-8 h-4 rounded-full transition-all ${!isLocalFirst ? 'bg-primary' : 'bg-surface-light border border-border-subtle'}`}
                                    >
                                        <div className={`absolute top-[2px] transition-all size-3 rounded-full ${!isLocalFirst ? 'left-[1.1rem] bg-black' : 'left-[2px] bg-text-muted'}`} />
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Broadcast Tools (Only for Main Host) */}
                    {isElectron && (window as any).electronAPI?.isMainHost() && tempIp === 'localhost' && storeDetectedIps.length > 0 && (
                        <div className="pt-2 border-t border-border-subtle space-y-3">
                            <div className="px-2">
                                <span className="text-[9px] font-black text-text-muted uppercase tracking-widest">Host IP Discovery</span>
                            </div>
                            <div className="grid grid-cols-1 gap-2 max-h-[100px] overflow-y-auto no-scrollbar pr-1">
                                {storeDetectedIps.map((iface, idx) => (
                                    <button
                                        key={idx}
                                        disabled={isSyncingIp}
                                        onClick={async () => {
                                            try {
                                                setIsSyncingIp(true);
                                                const encryptedIp = encryptString(iface.address);
                                                const allEncryptedIps = storeDetectedIps.map(i => encryptString(i.address));
                                                await setDoc(doc(db, 'settings', 'ip'), {
                                                    mainIp: encryptedIp,
                                                    allIps: allEncryptedIps,
                                                    updatedAt: serverTimestamp(),
                                                    hostName: 'main-pos',
                                                    status: 'online'
                                                }, { merge: true });
                                                setBroadcastedIp(iface.address);
                                                setLastBroadcastTime(new Date().toLocaleTimeString());
                                                addNotification({ title: 'Bridge Active', message: `Syncing IP: ${iface.address}`, type: 'success' });
                                            } catch (err) {
                                                console.error("Broadcast fail:", err);
                                            } finally {
                                                setIsSyncingIp(false);
                                            }
                                        }}
                                        className="w-full flex items-center justify-between p-2.5 rounded-xl bg-surface border border-border-subtle hover:border-primary transition-all group"
                                    >
                                        <div className="flex items-center gap-2">
                                            <div className="size-6 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                                                <Wifi size={12} />
                                            </div>
                                            <div className="text-left">
                                                <p className="text-[9px] font-black text-text-main uppercase leading-none">{iface.name}</p>
                                                <p className="text-[8px] font-mono font-bold text-text-muted">{iface.address}</p>
                                            </div>
                                        </div>
                                        <Zap size={10} className="text-primary opacity-0 group-hover:opacity-100 transition-all" />
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Protocol Operations - THE SYNC BRAIN */}
                    {(isMongoLocalEnabled || isLocalServerEnabled) && (
                        <div className="pt-2 border-t border-border-subtle space-y-3">
                            <div className="px-2 flex items-center justify-between">
                                <span className="text-[9px] font-black text-text-muted uppercase tracking-widest">Protocol Operations</span>
                                {isPerformingFullSync && (
                                    <span className="text-[8px] font-black text-primary uppercase animate-pulse">
                                        {syncProgress.stage}
                                    </span>
                                )}
                            </div>

                            <div className="grid grid-cols-1 gap-2">
                                <button
                                    disabled={isPerformingFullSync}
                                    onClick={handleFullSync}
                                    className={`w-full flex items-center justify-between p-3 rounded-2xl transition-all group border ${isPerformingFullSync
                                            ? 'bg-primary/10 border-primary/20 cursor-wait'
                                            : 'bg-surface-lighter border-border-subtle hover:border-primary/50'
                                        }`}
                                >
                                    <div className="flex items-center gap-3">
                                        <div className={`size-8 rounded-xl flex items-center justify-center transition-all ${isPerformingFullSync ? 'bg-primary text-black animate-spin' : 'bg-primary/10 text-primary'
                                            }`}>
                                            {isPerformingFullSync ? <RefreshCcw size={16} /> : <CloudDownload size={16} />}
                                        </div>
                                        <div className="text-left">
                                            <h4 className="text-xs font-black uppercase tracking-tight text-text-main">Push Cloud to Local</h4>
                                            <p className="text-[9px] font-medium text-text-muted">
                                                {isPerformingFullSync ? `Step ${syncProgress.current + 1} of ${syncProgress.total}...` : 'Full Mirror: Menu, Orders, Inventory & more'}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        {!isPerformingFullSync && (
                                            <div className="text-[10px] font-black text-primary opacity-0 group-hover:opacity-100 transition-all">
                                                START SYNC
                                            </div>
                                        )}
                                        <DatabaseBackup size={12} className="text-primary opacity-50" />
                                    </div>
                                </button>
                            </div>
                        </div>
                    )}
                    {/* 4. Reset to Cloud Mode (Proper OFF) */}
                    <div className="pt-2 border-t border-border-subtle">
                        <button
                            onClick={() => {
                                setLocalServerEnabled(false);
                                setMongoLocalEnabled(false);
                                handleModeToggle(false);
                                setLocalServerIp('');
                                setMongoIp('');
                                addNotification({
                                    title: 'Proper OFF',
                                    message: 'All local protocols disabled. System shifted to Pure Cloud Mode.',
                                    type: 'info'
                                });
                            }}
                            className="w-full flex items-center justify-between p-3 rounded-2xl bg-red-500/5 border border-red-500/10 hover:bg-red-500/10 transition-all group"
                        >
                            <div className="flex items-center gap-3">
                                <div className="size-8 rounded-xl bg-red-500/20 text-red-500 flex items-center justify-center">
                                    <Database size={16} />
                                </div>
                                <div className="text-left">
                                    <h4 className="text-xs font-black uppercase tracking-tight text-red-500">Reset to Cloud Only</h4>
                                    <p className="text-[9px] font-medium text-text-muted">Properly disable all local & hybrid modes</p>
                                </div>
                            </div>
                            <Zap size={10} className="text-red-500 opacity-50 group-hover:opacity-100 transition-all" />
                        </button>
                    </div>
                </div>


                {/* Action Footer */}
                <div className="p-6 bg-surface-lighter/50 border-t border-border-subtle flex gap-3">
                    <button
                        onClick={onClose}
                        className="flex-1 py-3.5 rounded-2xl bg-surface-light border border-border-subtle text-[10px] font-black uppercase tracking-widest text-text-muted hover:text-text-main transition-all"
                    >
                        Discard
                    </button>
                    <button
                        onClick={() => {
                            setLocalServerIp(tempIp);
                            setMongoIp(tempMongoIp || 'localhost');
                            onClose();
                        }}
                        className="flex-[1.5] py-3.5 rounded-2xl bg-primary text-black text-[10px] font-black uppercase tracking-widest hover:scale-105 active:scale-95 transition-all shadow-lg shadow-primary/20"
                    >
                        Establish Link
                    </button>
                </div>
            </div>
        </div>
    );
}
