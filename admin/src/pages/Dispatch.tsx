import { useState, useEffect, useMemo, useRef } from 'react';
import { Lock, Eye } from 'lucide-react';
import { db } from '../firebase';
import {
    doc,
    updateDoc,
    serverTimestamp,
    arrayUnion,
    increment,
    collection,
    query,
    where,
    getDocs,
    limit
} from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { DispatchHeader } from '../components/dispatch/DispatchHeader';
import { DispatchGrid } from '../components/dispatch/DispatchGrid';
import { RiderLedger } from '../components/dispatch/RiderLedger';
import { RiderLiveMap } from '../components/dispatch/RiderLiveMap';
import { RiderDutyHeader } from '../components/dispatch/RiderDutyHeader';
import { riderNotificationService } from '../services/riderNotificationService';
import { useConfig } from '../context/ConfigContext';

import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import { useBarcodeScanner } from '../hooks/useBarcodeScanner';
import { useNotificationStore } from '../store/useNotificationStore';
import { useSearch } from '../context/SearchContext';
import { useOrderStore } from '../store/useOrderStore';
import { useStaffStore, ALL_STAFF_ROLES } from '../store/useStaffStore';
import { useLocalServerStore } from '../store/useLocalServerStore';

export default function Dispatch() {
    const { searchQuery } = useSearch();
    const addNotification = useNotificationStore(state => state.addNotification);
    const { user, role, permissions, categoryAccess, deliveryMethodAccess, name, canAssignStaff, staffRoleAccess, activeBranchId } = useAuth();
    const { settings } = useConfig();
    const { isLocalFirst, localServerIp, isMongoLocalEnabled, isMongoOnline, mongoIp, isSqliteLocalEnabled, isSqliteCloudSyncEnabled } = useLocalServerStore();

    // Unified local mode check
    const isLocalMode = isLocalFirst || isMongoLocalEnabled || isSqliteLocalEnabled;

    const allOrders = useOrderStore(state => state.orders);
    const sync = useOrderStore(state => state.sync);
    const unsync = useOrderStore(state => state.unsync);
    const pulseHours = useOrderStore(state => state.pulseHours);
    const storeLoading = useOrderStore(state => state.loading);
    const [soundEnabled, setSoundEnabled] = useState(() => localStorage.getItem('dispatch_sound_enabled') !== 'false');
    const [isOnline, setIsOnline] = useState(navigator.onLine);
    const {
        staffMembers: riders,
        sync: syncStaff,
        unsync: unsyncStaff
    } = useStaffStore();
    const [activeTab, setActiveTab] = useState<'queue' | 'ledger'>('queue');
    const [viewMode, setViewMode] = useState<'grid' | 'map'>('grid');
    const [soundOnLimit, setSoundOnLimit] = useState(() => localStorage.getItem('dispatch_sound_limit_enabled') === 'true');
    const [selectedIndex, setSelectedIndex] = useState(0);
    const [showHeader, setShowHeader] = useState(() => localStorage.getItem('dispatch_header_visible') !== 'false');
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

    const dispatchSettings = settings?.dispatchSettings;

    useEffect(() => {
        riderNotificationService.initialize();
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
        }
    }, [syncStaff, unsyncStaff, canAssignStaff, JSON.stringify(staffRoleAccess || []), activeBranchId]);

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
                audio.play().catch(() => {});
            }
        }

        // Trigger Rider Notification Beep for new assigned orders
        newOrders.forEach((o: any) => {
            const isMyAssignedOrder = (user?.email && o.riderId?.toLowerCase() === user.email.toLowerCase()) || 
                                     (user?.uid && o.riderId?.toLowerCase() === user.uid.toLowerCase());
            if (isMyAssignedOrder) {
                riderNotificationService.notifyNewOrderAssigned({
                    id: o.id,
                    orderNumber: o.orderNumber,
                    customerName: o.contactInfo?.fullName,
                    deliveryAddress: o.contactInfo?.address || o.deliveryAddress,
                    total: o.total
                });
            }
        });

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
            const currentOrder = allOrders.find(o => o.id === orderId);
            if (!currentOrder) return;

            const orderRef = doc(db, 'orders', orderId);
            const staffInfo = { uid: user?.uid || 'unknown', name: name || user?.displayName || user?.email?.split('@')[0] || 'Staff', at: new Date() };
            
            if (newStatus === 'out_for_delivery') {
                // Out for delivery logic (Assignment)
                const targetRiderId = (assignedRider?.id || assignedRider?.email || assignedRider?.uid || currentOrder.riderId || user?.email || user?.uid || 'unknown').toLowerCase();
                const targetRiderName = assignedRider?.displayName || assignedRider?.name || assignedRider?.email || (targetRiderId === currentOrder.riderId?.toLowerCase() ? currentOrder.riderName : null) || name || user?.displayName || user?.email?.split('@')[0] || 'Staff';
                
                if (currentOrder.status === 'out_for_delivery') throw new Error(`Order already dispatched by ${currentOrder.riderName || 'another staff'}`);
                
                if (role === 'rider' || role === 'staff') {
                    const activeDeliveries = ridersActiveCounts[targetRiderId] || 0;
                    const limit = dispatchSettings?.maxActiveOrders || 3;
                    if (activeDeliveries >= limit) throw new Error(`Limit reached! ${targetRiderId === user?.email?.toLowerCase() ? 'You' : targetRiderName} can only have ${limit} active deliveries.`);
                }

                const updateData: any = { 
                    status: newStatus, 
                    updatedAt: new Date().toISOString(),
                    dispatchedBy: staffInfo, 
                    pickedAt: new Date().toISOString(), 
                    riderPaymentStatus: currentOrder.paymentStatus === 'paid' ? 'settled' : 'pending', 
                    riderId: targetRiderId, 
                    riderName: targetRiderName 
                };

                const timelineEvent = { 
                    action: 'status_change',
                    value: newStatus,
                    status: newStatus,
                    at: new Date().toISOString(), 
                    user: { ...staffInfo, email: user?.email || '', role: 'dispatcher' } 
                };

                // Optimistic Update
                useOrderStore.getState().updateLocalOrder(orderId, { ...updateData, timeline: [...(currentOrder.timeline || []), timelineEvent] });

                // --- HYBRID UPDATE LOGIC (Source-Aware Routing) ---
                const orderSource = currentOrder._source;
                const targetMongoIp = mongoIp || 'localhost';
                const targetIp = (orderSource === 'mongo_local' || (isMongoLocalEnabled && isMongoOnline)) ? targetMongoIp : localServerIp;

                if (isSqliteLocalEnabled) {
                    try {
                        const { sqliteService } = await import('../services/sqliteService');
                        await sqliteService.initialize();
                        const updatedOrder = {
                            ...currentOrder,
                            ...updateData,
                            timeline: [...(currentOrder.timeline || []), timelineEvent]
                        };
                        let syncStatus = 'pending';
                        if (isSqliteCloudSyncEnabled && isOnline) {
                            try {
                                await updateDoc(orderRef, { ...updateData, updatedAt: serverTimestamp(), pickedAt: serverTimestamp(), timeline: arrayUnion(timelineEvent) });
                                syncStatus = 'synced';
                            } catch (fbErr) {
                                console.error('[Dispatch SQLite Sync] Firestore upload failed:', fbErr);
                            }
                        }
                        await sqliteService.run(
                            'INSERT INTO orders (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                            [orderId, JSON.stringify(updatedOrder), new Date().toISOString(), syncStatus]
                        );
                    } catch (sqliteErr) {
                        console.error('[Dispatch SQLite] Local save failed:', sqliteErr);
                    }
                } else if (isLocalMode || orderSource === 'mongo_local' || orderSource === 'local_server') {
                    try {
                        const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                        if (isTauri) {
                            const { mongoService } = await import('../services/mongoService');
                            await mongoService.updateOne('orders', { id: orderId }, {
                                ...currentOrder,
                                ...updateData,
                                timeline: [...(currentOrder.timeline || []), timelineEvent],
                                updatedAt: new Date().toISOString()
                            }, true);
                        } else {
                            await fetch(`http://${targetIp}:3001/api/orders/${orderId}`, {
                                method: 'PATCH',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ ...updateData, timeline: [...(currentOrder.timeline || []), timelineEvent] })
                            });
                        }
                    } catch (err) {
                        console.error("[Dispatch] Local assign failed:", err);
                    }
                } else {
                    await updateDoc(orderRef, { ...updateData, updatedAt: serverTimestamp(), pickedAt: serverTimestamp(), timeline: arrayUnion(timelineEvent) });
                }
                return;
            }

            // Other status updates (Ready -> Completed etc)
            const timelineEvent = { 
                action: 'status_change', 
                value: newStatus, 
                status: newStatus,
                at: new Date().toISOString(), 
                user: { uid: staffInfo.uid, name: staffInfo.name, email: user?.email || '', role: 'dispatcher' } 
            };

            const updateData: any = { 
                status: newStatus, 
                updatedAt: new Date().toISOString() 
            };

            if (newStatus === 'completed') {
                updateData.completedAt = new Date().toISOString();
                updateData.completedBy = staffInfo;
                updateData.items = (currentOrder.items || []).map((item: any) => ({ 
                    ...item, 
                    isServed: true, 
                    servedQuantity: item.quantity || 1, 
                    servedAt: item.servedAt || new Date().toISOString(), 
                    servedBy: item.servedBy || staffInfo 
                }));
                
                if (currentOrder.riderId && currentOrder.paymentStatus !== 'paid') {
                    updateData.riderPaymentStatus = 'collected';
                    if (isSqliteLocalEnabled) {
                        try {
                            const { sqliteService } = await import('../services/sqliteService');
                            await sqliteService.initialize();
                            const riderEmailKey = currentOrder.riderId.toLowerCase().trim();
                            const riderRows = await sqliteService.query('SELECT data FROM admins WHERE id = ?', [riderEmailKey]);
                            if (riderRows.length > 0) {
                                const riderData = typeof riderRows[0].data === 'string' ? JSON.parse(riderRows[0].data) : riderRows[0].data;
                                const currentBalance = riderData.walletBalance || 0;
                                riderData.walletBalance = Number(currentBalance) + Number(currentOrder.total || 0);
                                riderData.updatedAt = new Date().toISOString();

                                await sqliteService.run(
                                    'INSERT INTO admins (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                                    [riderEmailKey, JSON.stringify(riderData), riderData.updatedAt, 'pending']
                                );
                            }
                        } catch (sqliteErr) {
                            console.error('[Dispatch SQLite Wallet] Rider wallet update failed on complete:', sqliteErr);
                        }
                    } else {
                        // Wallet updates only work in Firebase for now, but we'll try/catch
                        try {
                            const riderRef = doc(db, 'admins', currentOrder.riderId.toLowerCase());
                            await updateDoc(riderRef, { walletBalance: increment(currentOrder.total || 0) });
                        } catch (e) { console.warn("Wallet update failed in hybrid mode", e); }
                    }
                } else {
                    updateData.riderPaymentStatus = 'settled';
                }
            }

            // Optimistic Update
            useOrderStore.getState().updateLocalOrder(orderId, { ...updateData, timeline: [...(currentOrder.timeline || []), timelineEvent] });

            // --- HYBRID UPDATE LOGIC (Source-Aware Routing) ---
            const orderSource = currentOrder._source;
            const targetMongoIp = mongoIp || 'localhost';
            const targetIp = (orderSource === 'mongo_local' || (isMongoLocalEnabled && isMongoOnline)) ? targetMongoIp : localServerIp;

            if (isSqliteLocalEnabled) {
                try {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();
                    const updatedOrder = {
                        ...currentOrder,
                        ...updateData,
                        timeline: [...(currentOrder.timeline || []), timelineEvent]
                    };
                    let syncStatus = 'pending';
                    if (isSqliteCloudSyncEnabled && isOnline) {
                        try {
                            await updateDoc(orderRef, { ...updateData, updatedAt: serverTimestamp(), timeline: arrayUnion(timelineEvent) });
                            syncStatus = 'synced';
                        } catch (fbErr) {
                            console.error('[Dispatch SQLite Sync] Firestore upload failed:', fbErr);
                        }
                    }
                    await sqliteService.run(
                        'INSERT INTO orders (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [orderId, JSON.stringify(updatedOrder), new Date().toISOString(), syncStatus]
                    );
                } catch (sqliteErr) {
                    console.error('[Dispatch SQLite] Local save failed:', sqliteErr);
                }
            } else if (isLocalMode || orderSource === 'mongo_local' || orderSource === 'local_server') {
                try {
                    const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                    if (isTauri) {
                        const { mongoService } = await import('../services/mongoService');
                        await mongoService.updateOne('orders', { id: orderId }, {
                            ...currentOrder,
                            ...updateData,
                            timeline: [...(currentOrder.timeline || []), timelineEvent],
                            updatedAt: new Date().toISOString()
                        }, true);
                    } else {
                        await fetch(`http://${targetIp}:3001/api/orders/${orderId}`, {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ ...updateData, timeline: [...(currentOrder.timeline || []), timelineEvent] })
                        });
                    }
                } catch (err) {
                    console.error("[Dispatch] Local status update failed:", err);
                }
            } else {
                await updateDoc(orderRef, { ...updateData, updatedAt: serverTimestamp(), timeline: arrayUnion(timelineEvent) });
            }

        } catch (error: any) { alert(error.message || "Failed to update status."); }
    };

    const handleUpdateCustomerLocation = async (orderId: string, customerUid: string | undefined, customerPhone: string | undefined, coordinates: { lat: number; lng: number }) => {
        try {
            const currentOrder = allOrders.find(o => o.id === orderId);
            if (!currentOrder) return;

            const orderRef = doc(db, 'orders', orderId);
            const staffInfo = { uid: user?.uid || 'unknown', name: name || user?.displayName || user?.email?.split('@')[0] || 'Staff', at: new Date() };

            const timelineEvent = { 
                action: 'location_pin',
                value: `${coordinates.lat.toFixed(6)}, ${coordinates.lng.toFixed(6)}`,
                at: new Date().toISOString(), 
                user: { ...staffInfo, email: user?.email || '', role: 'rider' } 
            };

            // Optimistic Update order locally in Zustand
            useOrderStore.getState().updateLocalOrder(orderId, { 
                coordinates, 
                timeline: [...(currentOrder.timeline || []), timelineEvent] 
            });

            // --- 1. Cloud Firestore / Firebase Update ---
            const orderSource = currentOrder._source;
            const targetMongoIp = mongoIp || 'localhost';
            const targetIp = (orderSource === 'mongo_local' || (isMongoLocalEnabled && isMongoOnline)) ? targetMongoIp : localServerIp;

            if (isSqliteLocalEnabled) {
                try {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();
                    
                    // Update Order in SQLite
                    const updatedOrder = {
                        ...currentOrder,
                        coordinates,
                        timeline: [...(currentOrder.timeline || []), timelineEvent]
                    };
                    let syncStatus = 'pending';
                    if (isSqliteCloudSyncEnabled && isOnline) {
                        try {
                            await updateDoc(orderRef, { 
                                coordinates, 
                                updatedAt: serverTimestamp(), 
                                timeline: arrayUnion(timelineEvent) 
                            });
                            syncStatus = 'synced';
                        } catch (fbErr) {
                            console.error('[Location SQLite Sync] Firestore Order upload failed:', fbErr);
                        }
                    }
                    await sqliteService.run(
                        'INSERT INTO orders (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [orderId, JSON.stringify(updatedOrder), new Date().toISOString(), syncStatus]
                    );

                    // Update Customer in SQLite
                    let targetCustId = customerUid;
                    if (!targetCustId && customerPhone) {
                        const cleanPhone = customerPhone.replace(/\D/g, '');
                        const custRows = await sqliteService.query('SELECT id, data FROM customers');
                        const foundCust = custRows.find((r: any) => {
                            const cData = JSON.parse(r.data);
                            const p1 = String(cData.phoneNumber || '').replace(/\D/g, '');
                            const p2 = String(cData.whatsappNumber || '').replace(/\D/g, '');
                            return (p1 && p1.includes(cleanPhone)) || (p2 && p2.includes(cleanPhone)) || (cleanPhone && (p1.includes(cleanPhone) || p2.includes(cleanPhone)));
                        });
                        if (foundCust) {
                            targetCustId = foundCust.id;
                        }
                    }

                    if (targetCustId) {
                        const custRows = await sqliteService.query('SELECT data FROM customers WHERE id = ?', [targetCustId]);
                        if (custRows.length > 0) {
                            const custData = JSON.parse(custRows[0].data);
                            custData.coordinates = coordinates;
                            custData.updatedAt = new Date().toISOString();
                            
                            let custSync = 'pending';
                            if (isSqliteCloudSyncEnabled && isOnline) {
                                try {
                                    const custRef = doc(db, 'users', targetCustId);
                                    await updateDoc(custRef, { coordinates, updatedAt: serverTimestamp() });
                                    custSync = 'synced';
                                } catch (fbErr) {
                                    console.error('[Location SQLite Sync] Firestore Customer upload failed:', fbErr);
                                }
                            }
                            await sqliteService.run(
                                'INSERT INTO customers (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                                [targetCustId, JSON.stringify(custData), custData.updatedAt, custSync]
                            );
                        }
                    }

                } catch (sqliteErr) {
                    console.error('[Location SQLite] Local save failed:', sqliteErr);
                }
            } else if (isLocalMode || orderSource === 'mongo_local' || orderSource === 'local_server') {
                try {
                    const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                    if (isTauri) {
                        const { mongoService } = await import('../services/mongoService');
                        await mongoService.updateOne('orders', { id: orderId }, {
                            ...currentOrder,
                            coordinates,
                            timeline: [...(currentOrder.timeline || []), timelineEvent],
                            updatedAt: new Date().toISOString()
                        }, true);
                    } else {
                        // Update Order in Mongo/Local Server
                        await fetch(`http://${targetIp}:3001/api/orders/${orderId}`, {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ coordinates, timeline: [...(currentOrder.timeline || []), timelineEvent] })
                        });
                    }

                    // Update Customer in Mongo/Local Server
                    let targetCustId = customerUid;
                    if (!targetCustId && customerPhone) {
                        const cleanPhone = customerPhone.replace(/\D/g, '');
                        const res = await fetch(`http://${targetIp}:3001/api/customers`);
                        if (res.ok) {
                            const { data: customers } = await res.json();
                            const found = customers.find((c: any) => {
                                const p1 = String(c.phoneNumber || '').replace(/\D/g, '');
                                const p2 = String(c.whatsappNumber || '').replace(/\D/g, '');
                                return p1.includes(cleanPhone) || p2.includes(cleanPhone);
                            });
                            if (found) targetCustId = found.id || found._id;
                        }
                    }

                    if (targetCustId) {
                        await fetch(`http://${targetIp}:3001/api/customers/${targetCustId}`, {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ coordinates })
                        });
                    }

                } catch (err) {
                    console.error("[Location] Hybrid update failed, falling back to Firebase:", err);
                    await updateFirebaseLocation(orderId, customerUid, customerPhone, coordinates, timelineEvent);
                }
            } else {
                await updateFirebaseLocation(orderId, customerUid, customerPhone, coordinates, timelineEvent);
            }

            addNotification({
                title: 'Location Saved',
                message: `GPS Coordinates pinned for customer profile & order #${currentOrder.orderNumber || orderId.slice(-6).toUpperCase()}`,
                type: 'success'
            });
        } catch (error: any) {
            console.error('Failed to update location:', error);
            alert(error.message || "Failed to update location.");
        }
    };

    const updateFirebaseLocation = async (orderId: string, customerUid: string | undefined, customerPhone: string | undefined, coordinates: { lat: number; lng: number }, timelineEvent: any) => {
        const orderRef = doc(db, 'orders', orderId);
        await updateDoc(orderRef, { 
            coordinates, 
            updatedAt: serverTimestamp(), 
            timeline: arrayUnion(timelineEvent) 
        });

        let targetCustId = customerUid;
        if (!targetCustId && customerPhone) {
            const cleanPhone = customerPhone.replace(/\D/g, '');
            // Query Firestore users collection for matching phone number variations
            const variations = [cleanPhone, '0' + cleanPhone, '+92' + cleanPhone, '92' + cleanPhone];
            const q = query(collection(db, 'users'), where('phoneNumber', 'in', variations), limit(1));
            const snap = await getDocs(q);
            if (!snap.empty) {
                targetCustId = snap.docs[0].id;
            }
        }

        if (targetCustId) {
            const userRef = doc(db, 'users', targetCustId);
            await updateDoc(userRef, {
                coordinates,
                updatedAt: serverTimestamp()
            });
        }
    };

    const handleUpdatePaymentStatus = async (orderId: string, newPaymentStatus: 'paid' | 'unpaid') => {
        try {
            const order = allOrders.find(o => o.id === orderId);
            if (!order) return;
            
            const staffInfo = { uid: user?.uid || 'unknown', name: name || user?.displayName || user?.email?.split('@')[0] || 'Staff' };
            const timelineEvent = { 
                action: 'payment_status_change', 
                value: newPaymentStatus, 
                at: new Date().toISOString(), 
                user: { uid: staffInfo.uid, name: staffInfo.name, email: user?.email || '', role: 'dispatcher' } 
            };
            
            const updateData: any = { 
                paymentStatus: newPaymentStatus, 
                updatedAt: new Date().toISOString() 
            };
            if (newPaymentStatus === 'paid') updateData.riderPaymentStatus = 'settled';

            // Optimistic Update
            useOrderStore.getState().updateLocalOrder(orderId, { ...updateData, timeline: [...(order.timeline || []), timelineEvent] });

            // --- HYBRID UPDATE LOGIC (Source-Aware Routing) ---
            const orderSource = order._source;
            const targetMongoIp = mongoIp || 'localhost';
            const targetIp = (orderSource === 'mongo_local' || (isMongoLocalEnabled && isMongoOnline)) ? targetMongoIp : localServerIp;

            if (isSqliteLocalEnabled) {
                try {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();
                    const updatedOrder = {
                        ...order,
                        ...updateData,
                        timeline: [...(order.timeline || []), timelineEvent]
                    };
                    let syncStatus = 'pending';
                    if (isSqliteCloudSyncEnabled && isOnline) {
                        try {
                            await updateDoc(doc(db, 'orders', orderId), { ...updateData, updatedAt: serverTimestamp(), timeline: arrayUnion(timelineEvent) });
                            syncStatus = 'synced';
                        } catch (fbErr) {
                            console.error('[Dispatch SQLite Sync] Firestore upload failed:', fbErr);
                        }
                    }
                    await sqliteService.run(
                        'INSERT INTO orders (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [orderId, JSON.stringify(updatedOrder), new Date().toISOString(), syncStatus]
                    );
                } catch (sqliteErr) {
                    console.error('[Dispatch SQLite] Local save failed:', sqliteErr);
                }
            } else if (isLocalMode || orderSource === 'mongo_local' || orderSource === 'local_server') {
                try {
                    const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                    if (isTauri) {
                        const { mongoService } = await import('../services/mongoService');
                        await mongoService.updateOne('orders', { id: orderId }, {
                            ...order,
                            ...updateData,
                            timeline: [...(order.timeline || []), timelineEvent],
                            updatedAt: new Date().toISOString()
                        }, true);
                    } else {
                        await fetch(`http://${targetIp}:3001/api/orders/${orderId}`, {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ ...updateData, timeline: [...(order.timeline || []), timelineEvent] })
                        });
                    }
                } catch (err) {
                    console.error("[Dispatch] Local payment update failed:", err);
                }
            } else {
                await updateDoc(doc(db, 'orders', orderId), { ...updateData, updatedAt: serverTimestamp(), timeline: arrayUnion(timelineEvent) });
            }


            // Wallet Balance Update (Best effort connection to Firebase)
            if (user?.email) {
                try {
                    const amount = Number(order.total || 0);
                    const isPaid = newPaymentStatus === 'paid';
                    let targetAdminEmail = user.email.toLowerCase();
                    if (!isPaid) {
                        const lastPaidEntry = [...(order.timeline || [])].reverse().find((t: any) => t.action === 'payment_status_change' && t.value === 'paid');
                        if (lastPaidEntry?.user?.email) targetAdminEmail = lastPaidEntry.user.email.toLowerCase();
                    }

                    if (isSqliteLocalEnabled) {
                        try {
                            const { sqliteService } = await import('../services/sqliteService');
                            await sqliteService.initialize();

                            // 1. Admin Wallet Update
                            const adminEmailKey = targetAdminEmail.toLowerCase().trim();
                            const adminRows = await sqliteService.query('SELECT data FROM admins WHERE id = ?', [adminEmailKey]);
                            if (adminRows.length > 0) {
                                const adminData = typeof adminRows[0].data === 'string' ? JSON.parse(adminRows[0].data) : adminRows[0].data;
                                const currentBalance = adminData.walletBalance || 0;
                                adminData.walletBalance = Number(currentBalance) + Number(isPaid ? amount : -amount);
                                adminData.updatedAt = new Date().toISOString();

                                await sqliteService.run(
                                    'INSERT INTO admins (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                                    [adminEmailKey, JSON.stringify(adminData), adminData.updatedAt, 'pending']
                                );
                            }

                            // 2. Rider Wallet Update (Handover)
                            if (order.riderId && order.riderId.toLowerCase() !== targetAdminEmail) {
                                const riderEmailKey = order.riderId.toLowerCase().trim();
                                const riderRows = await sqliteService.query('SELECT data FROM admins WHERE id = ?', [riderEmailKey]);
                                if (riderRows.length > 0) {
                                    const riderData = typeof riderRows[0].data === 'string' ? JSON.parse(riderRows[0].data) : riderRows[0].data;
                                    const currentBalance = riderData.walletBalance || 0;
                                    riderData.walletBalance = Number(currentBalance) + Number(isPaid ? -amount : amount);
                                    riderData.updatedAt = new Date().toISOString();

                                    await sqliteService.run(
                                        'INSERT INTO admins (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                                        [riderEmailKey, JSON.stringify(riderData), riderData.updatedAt, 'pending']
                                    );
                                }
                            }
                        } catch (err) {
                            console.error('Local SQLite wallet update failed in Dispatch:', err);
                        }
                    } else {
                        const adminRef = doc(db, 'admins', targetAdminEmail);
                        await updateDoc(adminRef, { walletBalance: increment(isPaid ? amount : -amount) });

                        if (order.riderId && order.riderId.toLowerCase() !== targetAdminEmail) {
                            const riderRef = doc(db, 'admins', order.riderId.toLowerCase());
                            await updateDoc(riderRef, { walletBalance: increment(isPaid ? -amount : amount) });
                        }
                    }
                } catch (e) { console.warn("Syncing wallet balance failed", e); }
            }
        } catch (error) { console.error(error); alert("Failed to update payment."); }
    };

    const handleSettleCash = async (orderId: string) => handleUpdatePaymentStatus(orderId, 'paid');
    const handleToggleItemServed = async (orderId: string, itemIdx: number) => {
        try {
            const order = allOrders.find(o => o.id === orderId);
            if (!order) return;
            const newItems = [...order.items];
            const item = { ...newItems[itemIdx] };
            const currentServed = item.servedQuantity || (item.isServed ? item.quantity : 0);
            const nextServed = currentServed < item.quantity ? currentServed + 1 : 0;
            const isNowServed = nextServed === item.quantity;
            
            newItems[itemIdx] = { 
                ...item, 
                isServed: isNowServed, 
                servedQuantity: nextServed, 
                servedAt: nextServed > 0 ? new Date().toISOString() : null, 
                servedBy: nextServed > 0 ? { uid: user?.uid || 'unknown', name: name || user?.displayName || user?.email?.split('@')[0] || 'Staff' } : null 
            };

            const timelineEvent = { 
                action: 'item_served_toggle', 
                at: new Date().toISOString(), 
                user: { uid: user?.uid, name: name || user?.displayName }, 
                note: `Item ${item.title || itemIdx + 1} marked as ${isNowServed ? 'fully served' : `served (${nextServed}/${item.quantity})`}`,
                itemName: item.title,
                isServed: isNowServed,
                servedQuantity: nextServed
            };

            const updateData: any = { 
                items: newItems, 
                updatedAt: new Date().toISOString() 
            };

            if (newItems.every((item: any) => item.isServed) && (order.deliveryMethod === 'dine_in' || order.deliveryMethod === 'dine-in')) {
                updateData.status = 'completed'; 
                updateData.completedAt = new Date().toISOString(); 
                updateData.completedBy = { uid: user?.uid || 'unknown', name: name || user?.displayName || user?.email?.split('@')[0] || 'Staff' };
            }

            // Optimistic Update
            useOrderStore.getState().updateLocalOrder(orderId, { ...updateData, timeline: [...(order.timeline || []), timelineEvent] });

            // --- HYBRID UPDATE LOGIC (Source-Aware Routing) ---
            const orderSource = order._source;
            const targetMongoIp = mongoIp || 'localhost';
            const targetIp = (orderSource === 'mongo_local' || (isMongoLocalEnabled && isMongoOnline)) ? targetMongoIp : localServerIp;

            if (isSqliteLocalEnabled) {
                try {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();
                    const updatedOrder = {
                        ...order,
                        ...updateData,
                        timeline: [...(order.timeline || []), timelineEvent]
                    };
                    let syncStatus = 'pending';
                    if (isSqliteCloudSyncEnabled && isOnline) {
                        try {
                            await updateDoc(doc(db, 'orders', orderId), { ...updateData, updatedAt: serverTimestamp(), timeline: arrayUnion(timelineEvent) });
                            syncStatus = 'synced';
                        } catch (fbErr) {
                            console.error('[Dispatch SQLite Sync] Firestore upload failed:', fbErr);
                        }
                    }
                    await sqliteService.run(
                        'INSERT INTO orders (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [orderId, JSON.stringify(updatedOrder), new Date().toISOString(), syncStatus]
                    );
                } catch (sqliteErr) {
                    console.error('[Dispatch SQLite] Local save failed:', sqliteErr);
                }
            } else if (isLocalMode || orderSource === 'mongo_local' || orderSource === 'local_server') {
                try {
                    const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                    if (isTauri) {
                        const { mongoService } = await import('../services/mongoService');
                        await mongoService.updateOne('orders', { id: orderId }, {
                            ...order,
                            ...updateData,
                            timeline: [...(order.timeline || []), timelineEvent],
                            updatedAt: new Date().toISOString()
                        }, true);
                    } else {
                        await fetch(`http://${targetIp}:3001/api/orders/${orderId}`, {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ ...updateData, timeline: [...(order.timeline || []), timelineEvent] })
                        });
                    }
                } catch (err) {
                    console.error("[Dispatch] Local toggle served failed:", err);
                }
            } else {
                await updateDoc(doc(db, 'orders', orderId), { ...updateData, updatedAt: serverTimestamp(), timeline: arrayUnion(timelineEvent) });
            }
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

    useBarcodeScanner((barcode) => {
        const cleanedBarcode = barcode.trim();
        if (!cleanedBarcode) return;

        const foundOrder = allOrders.find(
            o => o.id === cleanedBarcode || 
            String(o.orderNumber).toLowerCase().trim() === cleanedBarcode.toLowerCase()
        );

        if (foundOrder) {
            window.dispatchEvent(new CustomEvent('dispatch-open-details', { detail: foundOrder.id }));
            addNotification({
                title: 'Order Found',
                message: `Opened dispatch details for #${foundOrder.orderNumber}`,
                type: 'success'
            });
        } else {
            addNotification({
                title: 'Order Not Found',
                message: `No order found with number or ID "${cleanedBarcode}" in this view.`,
                type: 'info'
            });
        }
    });

    useEffect(() => { setSelectedIndex(0); }, [activeTab, filteredOrders.length]);
    useEffect(() => { const rafId = requestAnimationFrame(() => { const el = document.getElementById(`dispatch-order-${selectedIndex}`); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }); return () => cancelAnimationFrame(rafId); }, [selectedIndex, activeTab]);

    if (role !== 'superadmin' && role !== 'admin' && role !== 'manager' && role !== 'rider' && !permissions.includes('dispatch')) return <div className="flex items-center justify-center min-h-[60vh] text-center"><Lock className="size-16 text-gray-700 mb-4 mx-auto" /><h2 className="text-xl font-black text-white uppercase tracking-widest">Access Denied</h2></div>;

    const isRiderRole = role === 'rider' || role === 'staff' || (permissions && permissions.includes('rider'));
    const activeAssignedOrders = filteredOrders.filter(o => o.status === 'out_for_delivery' && ((user?.uid && o.riderId === user.uid) || (user?.email && o.riderId === user.email)));
    const latestAssigned = activeAssignedOrders[0];
    const hasLiveLocationPermission = role === 'superadmin' || role === 'admin' || permissions?.includes('live_location') || permissions?.includes('live-location');

    return (
        <div className="flex flex-col gap-6 pb-10 animate-in fade-in duration-700">
            {/* Full-Screen Immersive Live Rider Map Mode */}
            {viewMode === 'map' && hasLiveLocationPermission && activeTab === 'queue' ? (
                <RiderLiveMap
                    orders={filteredOrders}
                    activeBranchCoordinates={(settings as any)?.activeBranchCoordinates}
                    enabled={true}
                    onCloseMap={() => setViewMode('grid')}
                />
            ) : (
                <>
                    {/* Rider Duty & Go Online Banner */}
                    {(isRiderRole || role === 'superadmin' || role === 'admin') && (
                        <RiderDutyHeader
                            riderId={user?.uid || user?.email || 'rider'}
                            riderName={name || user?.displayName || user?.email?.split('@')[0] || 'Rider'}
                            activeOrdersCount={activeAssignedOrders.length}
                            latestAssignedOrder={latestAssigned}
                        />
                    )}

                    {/* Header / View Controls */}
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
                            showMapToggle={hasLiveLocationPermission}
                            onToggleMapMode={() => setViewMode(viewMode === 'map' ? 'grid' : 'map')}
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

                    {/* Main Content Area */}
                    {storeLoading ? (
                        <div className="flex items-center justify-center py-32">
                            <div className="size-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div>
                        </div>
                    ) : activeTab === 'queue' ? (
                        <DispatchGrid orders={filteredOrders} onUpdateStatus={handleUpdateStatus} onToggleItemServed={handleToggleItemServed} riders={riders} ridersActiveCounts={ridersActiveCounts} dispatchSettings={dispatchSettings} currentRiderActiveCount={currentRiderActiveCount} selectedIndex={selectedIndex} searchQuery={searchQuery} onUpdateCustomerLocation={handleUpdateCustomerLocation} />
                    ) : (
                        <RiderLedger orders={ledgerOrders} riders={ledgerRiders} onSettle={handleSettleCash} />
                    )}
                </>
            )}
        </div>
    );
}
