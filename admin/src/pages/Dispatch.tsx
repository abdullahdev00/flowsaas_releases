import { useState, useEffect, useMemo, useRef } from 'react';
import { Lock, Eye } from 'lucide-react';
import { db } from '../firebase';
import {
    doc,
    updateDoc,
    serverTimestamp,
    arrayUnion,
    getDoc,
    increment,
    runTransaction,
} from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { DispatchHeader } from '../components/dispatch/DispatchHeader';
import { DispatchGrid } from '../components/dispatch/DispatchGrid';
import { RiderLedger } from '../components/dispatch/RiderLedger';
import { useConfig } from '../context/ConfigContext';

import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import { useSearch } from '../context/SearchContext';
import { useOrderStore } from '../store/useOrderStore';
import { useStaffStore, ALL_STAFF_ROLES } from '../store/useStaffStore';

export default function Dispatch() {
    const { searchQuery } = useSearch();
    const { user, role, permissions, categoryAccess, deliveryMethodAccess, name, canAssignStaff, staffRoleAccess, activeBranchId } = useAuth();
    const { settings } = useConfig();

    const allOrders = useOrderStore(state => state.orders);
    const sync = useOrderStore(state => state.sync);
    const unsync = useOrderStore(state => state.unsync);
    const pulseHours = useOrderStore(state => state.pulseHours);
    const storeLoading = useOrderStore(state => state.loading);
    const [soundEnabled, setSoundEnabled] = useState(() => localStorage.getItem('dispatch_sound_enabled') !== 'false');
    const [isOnline, setIsOnline] = useState(navigator.onLine);
    const [dispatchSettings, setDispatchSettings] = useState<any>(null);
    const {
        staffMembers: riders,
        sync: syncStaff,
        unsync: unsyncStaff
    } = useStaffStore();
    const [activeTab, setActiveTab] = useState<'queue' | 'ledger'>('queue');
    const [soundOnLimit, setSoundOnLimit] = useState(() => localStorage.getItem('dispatch_sound_limit_enabled') === 'true');
    const [selectedIndex, setSelectedIndex] = useState(0);
    const [showHeader, setShowHeader] = useState(() => localStorage.getItem('dispatch_header_visible') !== 'false');
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

    // 1. Fetch Dispatch Settings
    useEffect(() => {
        const fetchDispatchSettings = async () => {
            try {
                const docSnap = await getDoc(doc(db, 'settings', 'restaurant'));
                if (docSnap.exists()) setDispatchSettings(docSnap.data().dispatchSettings);
            } catch (err) { console.error("Error fetching settings:", err); }
        };
        fetchDispatchSettings();
    }, []);

    useEffect(() => {
        const handleOnline = () => setIsOnline(true);
        const handleOffline = () => setIsOnline(false);
        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);
        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
        };
    }, []);

    useEffect(() => {
        if (canAssignStaff) {
            syncStaff('dispatch', ALL_STAFF_ROLES, { canAssignStaff, staffRoleAccess }, activeBranchId);
            return () => unsyncStaff('dispatch');
        } else {
            console.log("[Dispatch] Staff access denied. Skipping staff listener.");
        }
    }, [syncStaff, unsyncStaff, canAssignStaff, staffRoleAccess, activeBranchId]);

    // GLOBAL STORE SYNC
    useEffect(() => {
        sync('dispatch', {
            user,
            role,
            permissions: permissions || [],
            categoryAccess: categoryAccess || [],
            deliveryMethodAccess: deliveryMethodAccess || [],
            activeBranchId,
            businessDate: settings?.businessDate
        });
        return () => unsync('dispatch');
    }, [
        user?.uid, 
        role, 
        JSON.stringify(permissions || []), 
        JSON.stringify(categoryAccess || []), 
        JSON.stringify(deliveryMethodAccess || []), 
        sync, 
        unsync, 
        pulseHours, 
        activeBranchId, 
        settings?.businessDate
    ]);


    // 🔔 Sound Notifications Logic
    const prevOrdersRef = useRef<Record<string, any>>({});
    useEffect(() => {
        if (Object.keys(prevOrdersRef.current).length === 0) {
            allOrders.forEach(o => prevOrdersRef.current[o.id] = o);
            return;
        }
        const newOrders = allOrders.filter(o => !prevOrdersRef.current[o.id]);
        const myNewOrders = newOrders.filter((order: any) => {
            if (order.status !== 'ready' && order.status !== 'out_for_delivery') return false;
            if (role === 'superadmin' || role === 'admin' || role === 'manager') return true;
            const method = order.deliveryMethod?.toLowerCase();
            const normalizedMethod = (method === 'dine-in' || method === 'dine_in') ? 'dine_in' : (method === 'pickup' || method === 'takeaway' || method === 'kiosk') ? 'pickup' : method;
            return !deliveryMethodAccess || deliveryMethodAccess.length === 0 || deliveryMethodAccess.includes(normalizedMethod);
        });

        if (myNewOrders.length > 0 && soundEnabled) {
            const limit = dispatchSettings?.maxActiveOrders || 3;
            const myActiveCount = allOrders.filter((o: any) => o.status === 'out_for_delivery' && (o.riderId === user?.uid || o.riderId === user?.email)).length;
            const isLimitReached = (role === 'rider' || role === 'staff' || role === 'waiter') && myActiveCount >= limit;
            if (!isLimitReached || soundOnLimit) {
                const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
                audio.play().catch(e => console.log('Audio playback blocked:', e));
            }
        }
        const nextRef: any = {};
        allOrders.forEach(o => nextRef[o.id] = o);
        prevOrdersRef.current = nextRef;
    }, [allOrders, soundEnabled, soundOnLimit, role, user, dispatchSettings, deliveryMethodAccess]);

    const filteredOrders = useMemo(() => {
        const queueOrders = allOrders.filter(o => o.status === 'ready' || o.status === 'out_for_delivery');
        let results = [];
        if (role === 'superadmin' || role === 'admin' || role === 'manager') {
            results = queueOrders;
        } else {
            results = queueOrders.filter(order => {
                const isAssignedToMe = (user?.email && order.riderId === user.email) || (user?.uid && order.riderId === user.uid);
                if (isAssignedToMe) return true;
                if (order.status === 'ready' && !order.riderId) {
                    const method = order.deliveryMethod?.toLowerCase();
                    const normalizedMethod = (method === 'dine-in' || method === 'dine_in') ? 'dine_in' : (method === 'pickup' || method === 'takeaway' || method === 'kiosk') ? 'pickup' : method;
                    const hasMethodAccess = !deliveryMethodAccess || deliveryMethodAccess.length === 0 || deliveryMethodAccess.includes(normalizedMethod);
                    if (hasMethodAccess && dispatchSettings?.assignmentMode === 'rider') return true;
                }
                return false;
            });
        }
        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase().trim();
            results = results.filter(order => order.id.toLowerCase().includes(q) || order.orderNumber?.toString().includes(q) || order.contactInfo?.fullName?.toLowerCase().includes(q) || order.contactInfo?.phoneNumber?.toLowerCase().includes(q) || order.riderName?.toLowerCase().includes(q));
        }
        return results.sort((a, b) => {
            const orderA = String(a.orderNumber || '');
            const orderB = String(b.orderNumber || '');

            if (orderA && orderB && orderA !== orderB) {
                return sortOrder === 'asc'
                    ? orderA.localeCompare(orderB, undefined, { numeric: true, sensitivity: 'base' })
                    : orderB.localeCompare(orderA, undefined, { numeric: true, sensitivity: 'base' });
            }

            const timeA = a.createdAt?.seconds || 0;
            const timeB = b.createdAt?.seconds || 0;
            return sortOrder === 'asc' ? timeA - timeB : timeB - timeA;
        });
    }, [allOrders, role, user, deliveryMethodAccess, dispatchSettings, searchQuery, sortOrder]);

    const ridersActiveCounts = useMemo(() => {
        const counts: Record<string, number> = {};
        allOrders.forEach(o => { if (o.status === 'out_for_delivery' && o.riderId) counts[o.riderId] = (counts[o.riderId] || 0) + 1; });
        return counts;
    }, [allOrders]);

    const currentRiderActiveCount = useMemo(() => (ridersActiveCounts[user?.uid || ''] || 0) + (user?.email ? ridersActiveCounts[user.email] || 0 : 0), [ridersActiveCounts, user]);

    const ledgerOrders = useMemo(() => {
        let results = allOrders.filter(o => {
            // Already settled or handled by ledger integration
            if (o.paymentStatus === 'paid' || o.paymentStatus === 'ledger' || o.paymentMethod === 'ledger') return false;

            // For Cash Ledger, the order must be assigned to someone
            const isAssigned = !!o.riderId;
            if (!isAssigned) return false;

            // Managers see all assigned unpaid orders across all status levels
            if (role === 'superadmin' || role === 'admin' || role === 'manager') return true;

            // Staff (Riders/Waiters) only see their own assigned unpaid orders
            return (user?.uid && o.riderId === user.uid) || (user?.email && o.riderId === user.email);
        });
        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase().trim();
            results = results.filter(order => order.id.toLowerCase().includes(q) || order.orderNumber?.toString().includes(q) || order.contactInfo?.fullName?.toLowerCase().includes(q) || order.contactInfo?.phoneNumber?.toLowerCase().includes(q) || order.riderName?.toLowerCase().includes(q));
        }
        return results.sort((a, b) => {
            const orderA = String(a.orderNumber || '');
            const orderB = String(b.orderNumber || '');

            if (orderA && orderB && orderA !== orderB) {
                return sortOrder === 'asc'
                    ? orderA.localeCompare(orderB, undefined, { numeric: true, sensitivity: 'base' })
                    : orderB.localeCompare(orderA, undefined, { numeric: true, sensitivity: 'base' });
            }

            const timeA = a.createdAt?.seconds || 0;
            const timeB = b.createdAt?.seconds || 0;
            return sortOrder === 'asc' ? timeA - timeB : timeB - timeA;
        });
    }, [allOrders, role, user, searchQuery, sortOrder]);

    const ledgerRiders = useMemo(() => {
        if (role === 'superadmin' || role === 'admin' || role === 'manager') return riders;
        const staffName = name && name !== 'Admin' && name !== 'Superadmin' ? name : user?.displayName || user?.email?.split('@')[0] || 'Staff';
        return [{ id: user?.email, uid: user?.uid, email: user?.email, displayName: staffName, role: role }];
    }, [role, riders, user, name]);

    const stats = useMemo(() => ({ ready: filteredOrders.filter(o => o.status === 'ready').length, outForDelivery: filteredOrders.filter(o => o.status === 'out_for_delivery').length }), [filteredOrders]);

    const handleUpdateStatus = async (orderId: string, newStatus: string, assignedRider?: any) => {
        try {
            const orderRef = doc(db, 'orders', orderId);
            if (newStatus === 'out_for_delivery') {
                await runTransaction(db, async (transaction) => {
                    const freshSnap = await transaction.get(orderRef);
                    if (!freshSnap.exists()) throw "Order not found";
                    const freshData = freshSnap.data();
                    const targetRiderId = (assignedRider?.id || assignedRider?.email || assignedRider?.uid || freshData.riderId || user?.email || user?.uid || 'unknown').toLowerCase();
                    const targetRiderName = assignedRider?.displayName || assignedRider?.name || assignedRider?.email || (targetRiderId === freshData.riderId?.toLowerCase() ? freshData.riderName : null) || name || user?.displayName || user?.email?.split('@')[0] || 'Staff';
                    if (freshData.status === 'out_for_delivery') throw `Order already dispatched by ${freshData.riderName || 'another staff'}`;
                    if (freshData.riderId && freshData.riderId.toLowerCase() !== targetRiderId) throw `Order already assigned to ${freshData.riderName || 'another staff'}`;
                    if (role === 'rider' || role === 'staff') {
                        const activeDeliveries = ridersActiveCounts[targetRiderId] || 0;
                        const limit = dispatchSettings?.maxActiveOrders || 3;
                        if (activeDeliveries >= limit) throw `Limit reached! ${targetRiderId === user?.email?.toLowerCase() ? 'You' : targetRiderName} can only have ${limit} active deliveries.`;
                    }
                    const staffInfo = { uid: user?.uid || 'unknown', name: name || user?.displayName || user?.email?.split('@')[0] || 'Staff', at: new Date() };
                    transaction.update(orderRef, { status: newStatus, updatedAt: serverTimestamp(), timeline: arrayUnion({ status: newStatus, at: new Date(), user: staffInfo }), dispatchedBy: staffInfo, pickedAt: serverTimestamp(), riderPaymentStatus: freshData.paymentStatus === 'paid' ? 'settled' : 'pending', riderId: targetRiderId, riderName: targetRiderName });
                });
                return;
            }
            const docSnap = await getDoc(orderRef);
            if (!docSnap.exists()) return;
            const orderData = docSnap.data();
            const staffInfo = { uid: user?.uid || 'unknown', name: name || user?.displayName || user?.email?.split('@')[0] || 'Staff', at: new Date() };
            const updateData: any = { status: newStatus, updatedAt: serverTimestamp(), timeline: arrayUnion({ action: 'status_change', value: newStatus, at: new Date().toISOString(), user: { uid: staffInfo.uid, name: staffInfo.name, email: user?.email || '', role: 'dispatcher' } }) };
            if (newStatus === 'completed') {
                updateData.completedAt = serverTimestamp();
                updateData.completedBy = staffInfo;
                updateData.items = (orderData.items || []).map((item: any) => ({ ...item, isServed: true, servedQuantity: item.quantity || 1, servedAt: item.servedAt || new Date(), servedBy: item.servedBy || staffInfo }));
                if (orderData.riderId && orderData.paymentStatus !== 'paid') {
                    updateData.riderPaymentStatus = 'collected';
                    const riderRef = doc(db, 'admins', orderData.riderId.toLowerCase());
                    const riderSnap = await getDoc(riderRef);
                    if (riderSnap.exists()) {
                        await updateDoc(riderRef, { walletBalance: increment(orderData.total || 0) });
                    }
                } else updateData.riderPaymentStatus = 'settled';
            }
            await updateDoc(orderRef, updateData);

        } catch (error: any) { alert(error.message || "Failed to update status."); }
    };

    const handleUpdatePaymentStatus = async (orderId: string, newPaymentStatus: 'paid' | 'unpaid') => {
        try {
            const order = allOrders.find(o => o.id === orderId);
            if (!order) return;
            const staffInfo = { uid: user?.uid || 'unknown', name: name || user?.displayName || user?.email?.split('@')[0] || 'Staff' };
            const updateData: any = { paymentStatus: newPaymentStatus, updatedAt: serverTimestamp(), timeline: arrayUnion({ action: 'payment_status_change', value: newPaymentStatus, at: new Date().toISOString(), user: { uid: staffInfo.uid, name: staffInfo.name, email: user?.email || '', role: 'dispatcher' } }) };
            if (newPaymentStatus === 'paid') updateData.riderPaymentStatus = 'settled';
            await updateDoc(doc(db, 'orders', orderId), updateData);
            if (user?.email) {
                const amount = Number(order.total || 0);
                const isPaid = newPaymentStatus === 'paid';
                let targetAdminEmail = user.email.toLowerCase();
                if (!isPaid) {
                    const lastPaidEntry = [...(order.timeline || [])].reverse().find((t: any) => t.action === 'payment_status_change' && t.value === 'paid');
                    if (lastPaidEntry?.user?.email) targetAdminEmail = lastPaidEntry.user.email.toLowerCase();
                }

                const adminRef = doc(db, 'admins', targetAdminEmail);
                const adminSnap = await getDoc(adminRef);
                if (adminSnap.exists()) {
                    await updateDoc(adminRef, { walletBalance: increment(isPaid ? amount : -amount) });
                }

                if (order.riderId && order.riderId.toLowerCase() !== targetAdminEmail) {
                    const riderRef = doc(db, 'admins', order.riderId.toLowerCase());
                    const riderSnap = await getDoc(riderRef);
                    if (riderSnap.exists()) {
                        await updateDoc(riderRef, { walletBalance: increment(isPaid ? -amount : amount) });
                    }
                }
            }
        } catch (error) { console.error(error); alert("Failed to update payment."); }
    };

    const handleSettleCash = async (orderId: string) => handleUpdatePaymentStatus(orderId, 'paid');
    const handleToggleItemServed = async (orderId: string, itemIdx: number) => {
        try {
            const order = allOrders.find(o => o.id === orderId);
            if (!order) return;
            const newItems = [...order.items];
            const item = newItems[itemIdx];
            const currentServed = item.servedQuantity || (item.isServed ? item.quantity : 0);
            const nextServed = currentServed < item.quantity ? currentServed + 1 : 0;
            const isNowServed = nextServed === item.quantity;
            newItems[itemIdx] = { ...item, isServed: isNowServed, servedQuantity: nextServed, servedAt: nextServed > 0 ? new Date() : null, servedBy: nextServed > 0 ? { uid: user?.uid || 'unknown', name: name || user?.displayName || user?.email?.split('@')[0] || 'Staff' } : null };
            const updateData: any = { items: newItems, updatedAt: serverTimestamp(), timeline: arrayUnion({ action: 'item_served_toggle', at: new Date(), user: { uid: user?.uid, name: name || user?.displayName }, note: `Item ${itemIdx + 1} marked as ${isNowServed ? 'served' : 'unserved'}` }) };
            if (newItems.every((item: any) => item.isServed) && order.deliveryMethod === 'dine_in') {
                updateData.status = 'completed'; updateData.completedAt = serverTimestamp(); updateData.completedBy = { uid: user?.uid || 'unknown', name: name || user?.displayName || user?.email?.split('@')[0] || 'Staff' };
            }
            await updateDoc(doc(db, 'orders', orderId), updateData);
        } catch (error) { console.error(error); alert("Action Failed"); }
    };

    useKeyboardShortcuts({
        'alt+q': () => setActiveTab('queue'),
        'alt+c': () => setActiveTab('ledger'),
        'arrowdown': () => setSelectedIndex(prev => Math.min(prev + 1, activeTab === 'queue' ? filteredOrders.length - 1 : ledgerOrders.length - 1)),
        'arrowup': () => setSelectedIndex(prev => Math.max(prev - 1, 0)),
        'enter': () => {
            const list = activeTab === 'queue' ? filteredOrders : ledgerOrders;
            const selected = list[selectedIndex];
            if (selected) window.dispatchEvent(new CustomEvent('dispatch-open-details', { detail: selected.id }));
        },
        'alt+s': () => { const next = !soundEnabled; setSoundEnabled(next); localStorage.setItem('dispatch_sound_enabled', String(next)); },
        'alt+f': () => { const next = !soundOnLimit; setSoundOnLimit(next); localStorage.setItem('dispatch_sound_limit_enabled', String(next)); },
        'alt+z': () => setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc'),
    });

    useEffect(() => { setSelectedIndex(0); }, [activeTab, filteredOrders.length]);
    useEffect(() => { const rafId = requestAnimationFrame(() => { const el = document.getElementById(`dispatch-order-${selectedIndex}`); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }); return () => cancelAnimationFrame(rafId); }, [selectedIndex, activeTab]);

    if (role !== 'superadmin' && role !== 'admin' && role !== 'manager' && role !== 'rider' && !permissions.includes('dispatch')) return <div className="flex items-center justify-center min-h-[60vh] text-center"><Lock className="size-16 text-gray-700 mb-4 mx-auto" /><h2 className="text-xl font-black text-white uppercase tracking-widest">Access Denied</h2></div>;

    return (
        <div className="flex flex-col gap-8 pb-10 animate-in fade-in duration-700">
            {showHeader ? (
                <DispatchHeader
                    readyCount={allOrders.filter(o => o.status === 'ready').length}
                    outForDeliveryCount={allOrders.filter(o => o.status === 'out_for_delivery').length}
                    soundEnabled={soundEnabled}
                    onToggleSound={() => { setSoundEnabled(!soundEnabled); localStorage.setItem('dispatch_sound_enabled', String(!soundEnabled)); }}
                    soundOnLimit={soundOnLimit}
                    onToggleLimitSound={() => { setSoundOnLimit(!soundOnLimit); localStorage.setItem('dispatch_sound_limit_enabled', String(!soundOnLimit)); }}
                    onToggleHeader={() => { setShowHeader(!showHeader); localStorage.setItem('dispatch_header_visible', String(!showHeader)); }}
                    activeTab={activeTab}
                    onTabChange={setActiveTab}
                    showLedgerTab={permissions.includes('finance') || role === 'superadmin' || role === 'admin'}
                    sortOrder={sortOrder}
                    onSortOrderChange={setSortOrder}
                    isOnline={isOnline}
                />
            ) : (
                <div className="flex items-center justify-between p-3 bg-surface border border-border-subtle rounded-3xl animate-in slide-in-from-top-4 duration-500">
                    <div className="flex items-center gap-8 px-5">
                        <div className="flex items-center gap-3"><span className="text-xl font-black text-text-main leading-none">{stats.ready}</span><span className="text-[9px] font-black uppercase tracking-widest text-text-muted">Ready</span></div>
                        <div className="flex items-center gap-3"><span className="text-xl font-black text-blue-500 leading-none">{stats.outForDelivery}</span><span className="text-[9px] font-black uppercase tracking-widest text-blue-500/60">Dispatched</span></div>
                    </div>
                    <button onClick={() => { setShowHeader(true); localStorage.setItem('dispatch_header_visible', 'true'); }} className="flex items-center gap-2 px-6 py-3 bg-surface-light border border-border-subtle rounded-2xl text-[10px] font-black uppercase tracking-widest hover:text-primary transition-all cursor-pointer shadow-sm hover:shadow-primary/10"><Eye size={16} />Show Header</button>
                </div>
            )}
            {storeLoading ? <div className="flex items-center justify-center py-32"><div className="size-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div></div> : activeTab === 'queue' ? <DispatchGrid orders={filteredOrders} onUpdateStatus={handleUpdateStatus} onToggleItemServed={handleToggleItemServed} riders={riders} ridersActiveCounts={ridersActiveCounts} dispatchSettings={dispatchSettings} currentRiderActiveCount={currentRiderActiveCount} selectedIndex={selectedIndex} searchQuery={searchQuery} /> : <RiderLedger orders={ledgerOrders} riders={ledgerRiders} onSettle={handleSettleCash} />}
        </div>
    );
}
