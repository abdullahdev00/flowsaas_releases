import { useState, useEffect, useMemo, useRef } from 'react';
import { db } from '../firebase';
import { useLocalServerStore } from '../store/useLocalServerStore';
import { useAuth } from '../context/AuthContext';
import {
    collection,
    onSnapshot,
    query,
    doc,
    updateDoc,
    arrayUnion,
    orderBy,
    serverTimestamp
} from 'firebase/firestore';
import { KitchenHeader } from '../components/kitchen/KitchenHeader';
import { StationCalibrationModal } from '../components/kitchen/StationCalibrationModal';
import { KitchenSidebar } from '../components/kitchen/KitchenSidebar';
import { useConfig } from '../context/ConfigContext';
import { useSearch } from '../context/SearchContext';
import { KitchenGrid } from '../components/kitchen/KitchenGrid';
import OrderReceipts from '../components/orders/OrderReceipts';
import { useThermalPrint } from '../hooks/useThermalPrint';
import { isPrinterActive } from '../utils/printer';
import { PrinterConnectionModal } from '../components/common/PrinterConnectionModal';
import { processOrderInventory } from '../utils/inventory_control';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import { monitor } from '../utils/firestore_monitor';
import { Eye } from 'lucide-react';
import { useOrderStore } from '../store/useOrderStore';
import { useNotificationStore } from '../store/useNotificationStore';

export interface KitchenOrder {
    id: string;
    orderNumber?: string;
    items: any[];
    status: 'pending' | 'cooking' | 'ready' | 'out_for_delivery';
    createdAt: any;
    tableNumber?: string;
    deliveryMethod: string;
    contactInfo?: {
        fullName: string;
    };
    inventoryProcessed?: boolean;
    inventoryProcessedAt?: any;
    categories?: string[];
    _originalItemsCount?: number;
    _globalReadyCount?: number;
    riderId?: string;
    riderName?: string;
    riderPaymentStatus?: string;
    paymentStatus?: string;
}

export default function Kitchen() {
    const { user, role, categoryAccess, permissions, deliveryMethodAccess, name, activeBranchId } = useAuth();
    const { settings, features, receiptSettings, securityConfig } = useConfig();
    const { searchQuery } = useSearch();
    const sync = useOrderStore(state => state.sync);
    const unsync = useOrderStore(state => state.unsync);
    const addNotification = useNotificationStore(state => state.addNotification);
    const pulseHours = useOrderStore(state => state.pulseHours);
    const allOrders = useOrderStore(state => state.orders);
    const storeLoading = useOrderStore(state => state.loading);
    
    // --- Local Server Store Properties ---
    const isLocalFirst = useLocalServerStore(state => state.isLocalFirst);
    const isServerOnline = useLocalServerStore(state => state.isServerOnline);
    const localServerIp = useLocalServerStore(state => state.localServerIp);
    const isMongoLocalEnabled = useLocalServerStore(state => state.isMongoLocalEnabled);
    const isMongoOnline = useLocalServerStore(state => state.isMongoOnline);
    const mongoIp = useLocalServerStore(state => state.mongoIp);
    const isSqliteLocalEnabled = useLocalServerStore(state => state.isSqliteLocalEnabled);
    const isSqliteCloudSyncEnabled = useLocalServerStore(state => state.isSqliteCloudSyncEnabled);

    // Unified local mode check
    const isLocalMode = (isLocalFirst && isServerOnline && localServerIp) || (isMongoLocalEnabled && isMongoOnline);

    const [sections, setSections] = useState<any[]>([]);
    const [selectedSectionId, setSelectedSectionId] = useState<string | null>(() => {
        return localStorage.getItem('kitchen_selected_section_id');
    });
    const [isOnline, setIsOnline] = useState(navigator.onLine);
    const [loading, setLoading] = useState(true);
    const [isCalibrating, setIsCalibrating] = useState(false);
    const [isPrinterModalOpen, setIsPrinterModalOpen] = useState(false);
    const [isPrinterConnected, setIsPrinterConnected] = useState(isPrinterActive());
    const [soundEnabled, setSoundEnabled] = useState(() => localStorage.getItem('kitchen_sound_enabled') !== 'false');
    const [autoPrintEnabled, setAutoPrintEnabled] = useState(() => localStorage.getItem('kitchen_auto_print') === 'true');
    const [showSummary, setShowSummary] = useState(() => localStorage.getItem('kitchen_show_summary') !== 'false');
    const [showHeader, setShowHeader] = useState(() => localStorage.getItem('kitchen_show_header') !== 'false');
    const [ghostOrders, setGhostOrders] = useState<KitchenOrder[]>([]);
    const [printedOrders, setPrintedOrders] = useState<Record<string, boolean>>(() => {
        try {
            return JSON.parse(localStorage.getItem('kitchen_printed_orders') || '{}');
        } catch (_e) { return {}; }
    });
    const [selectedIndex, setSelectedIndex] = useState(0);
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
    const [selectedOrderType, setSelectedOrderType] = useState('all');

    const { printOrder, lastOrder, isPrinting, activePrintType } = useThermalPrint();

    useEffect(() => {
        setIsPrinterConnected(isPrinterActive());
    }, []);

    const handleConnectPrinter = async () => {
        setIsPrinterModalOpen(true);
    };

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

    const processedIds = useRef<Set<string>>(new Set());

    // GLOBAL STORE SYNC
    useEffect(() => {
        sync('kitchen', {
            user,
            role,
            permissions: permissions || [],
            categoryAccess: categoryAccess || [],
            deliveryMethodAccess: deliveryMethodAccess || [],
            activeBranchId,
            businessDate: settings?.businessDate
        });
        return () => unsync('kitchen');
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

    // Derived Categories based on Section
    const activeCategories = useMemo(() => {
        let cats = categoryAccess || [];
        if (selectedSectionId && sections.length > 0) {
            const section = sections.find(s => s.id === selectedSectionId);
            if (section) cats = section.categories || [];
        }
        return cats;
    }, [categoryAccess, selectedSectionId, sections]);

    // Memoized Filtered Orders for UI
    const orders = useMemo(() => {
        const isMasterView = !selectedSectionId;
        const hasFullAccess = (role === 'superadmin' && isMasterView) || (!selectedSectionId && (categoryAccess?.length === 0 || !categoryAccess));
        const hasSpecificTypes = deliveryMethodAccess && deliveryMethodAccess.length > 0;

        const filtered = allOrders.filter((order: any) => {
            if (order.status !== 'pending' && order.status !== 'cooking') return false;

            // Type Access Control (Dine-in, Pickup, Delivery)
            if (!hasFullAccess && hasSpecificTypes) {
                if (!deliveryMethodAccess.includes(order.deliveryMethod)) return false;
            }

            // Search Query
            if (searchQuery) {
                const q = searchQuery.toLowerCase();
                const matchesSearch =
                    order.orderNumber?.toLowerCase().includes(q) ||
                    order.id.slice(-4).toLowerCase().includes(q) ||
                    order.contactInfo?.fullName?.toLowerCase().includes(q);
                if (!matchesSearch) return false;
            }

            // Order Type Filter
            if (selectedOrderType !== 'all') {
                if (order.deliveryMethod !== selectedOrderType) return false;
            }

            if (hasFullAccess) return true;
            return order.categories?.some((cat: string) => activeCategories.includes(cat));
        });

        return filtered.sort((a, b) => {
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
    }, [allOrders, selectedSectionId, role, categoryAccess, activeCategories, searchQuery, sortOrder, deliveryMethodAccess, selectedOrderType]);

    useEffect(() => {
        if (!storeLoading) setLoading(false);
    }, [storeLoading]);

    // Initialize processedIds
    useEffect(() => {
        Object.keys(printedOrders).forEach(id => processedIds.current.add(id));
    }, []);

    // Sound & Print Processing
    useEffect(() => {
        const newOrdersToProcess = allOrders.filter(o => !processedIds.current.has(o.id));
        if (newOrdersToProcess.length === 0) return;

        const isMasterView = !selectedSectionId;
        const hasFullAccess = (role === 'superadmin' && isMasterView) || (!selectedSectionId && (categoryAccess?.length === 0 || !categoryAccess));

        const now = Date.now();
        const PRE_ORDER_THRESHOLD = 5 * 60 * 1000;
        const currentlyPrinted = JSON.parse(localStorage.getItem('kitchen_printed_orders') || '{}');

        const relevantNewOrders = newOrdersToProcess.filter(o => {
            const belongsToSection = hasFullAccess || o.categories?.some((cat: any) => activeCategories.includes(cat));
            if (!belongsToSection) return false;
            if (currentlyPrinted[o.id] || printedOrders[o.id]) return false;
            const createdAt = o.createdAt?.seconds ? o.createdAt.seconds * 1000 : new Date(o.createdAt).getTime();
            return (now - createdAt) < PRE_ORDER_THRESHOLD;
        });

        newOrdersToProcess.forEach(o => processedIds.current.add(o.id));

        if (soundEnabled && relevantNewOrders.length > 0) {
            const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
            audio.play().catch(_e => { /* Audio blocked */ });
        }

        if (autoPrintEnabled && relevantNewOrders.length > 0) {
            relevantNewOrders.forEach(order => printOrder(order, 'kot'));
        }

        if (relevantNewOrders.length > 0) {
            const newPrinted = { ...printedOrders };
            relevantNewOrders.forEach(o => newPrinted[o.id] = true);
            setPrintedOrders(newPrinted);
            localStorage.setItem('kitchen_printed_orders', JSON.stringify(newPrinted));
        }
    }, [allOrders, soundEnabled, autoPrintEnabled, selectedSectionId, activeCategories, role, categoryAccess]);

    // Listen to sections
    useEffect(() => {
        if (!features.kitchenSections) return;
        const q = query(collection(db, 'kitchen_sections'), orderBy('order', 'asc'));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            setSections(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        });
        return () => unsubscribe();
    }, [features.kitchenSections]);

    const handleSelectSection = (id: string | null) => {
        setSelectedSectionId(id);
        if (id) localStorage.setItem('kitchen_selected_section_id', id);
        else localStorage.removeItem('kitchen_selected_section_id');
    };

    const activeTargetTime = useMemo(() => {
        if (selectedSectionId && sections.length > 0) {
            const section = sections.find(s => s.id === selectedSectionId);
            if (section) return section.targetPrepTime || 15;
        }
        return 15;
    }, [selectedSectionId, sections]);

    const updateStatus = async (orderId: string, newStatus: string) => {
        const currentOrder = orders.find(o => o.id === orderId);
        if (!currentOrder) return;
        try {
            const staffInfo = { uid: user?.uid || 'unknown', name: name || user?.displayName || user?.email?.split('@')[0] || 'Kitchen Staff', at: new Date() };
            const isReadyNow = newStatus === 'ready' || newStatus === 'completed';
            const markItemAndNestedReady = (item: any, isReadyNow: boolean) => {
                if (!isReadyNow) return item;
                const updated = {
                    ...item,
                    isReady: true,
                    readyAt: new Date(),
                    readyBy: staffInfo,
                    readyQuantity: item.quantity
                };
                
                // Deep recursive ready for nested items/subitems/selections
                const nestedProps = ['subItems', 'items', 'selectedSelections'];
                nestedProps.forEach(prop => {
                    if (updated[prop] && Array.isArray(updated[prop])) {
                        updated[prop] = updated[prop].map((nested: any) => markItemAndNestedReady(nested, true));
                    }
                });
                
                return updated;
            };

            const projectedItems = currentOrder.items.map((item: any) => markItemAndNestedReady(item, isReadyNow));
            if (isReadyNow) setGhostOrders(prev => [...prev, { ...currentOrder, status: 'ready', items: projectedItems } as KitchenOrder]);
            const updateData: any = { 
                items: projectedItems, 
                status: newStatus, 
                updatedAt: new Date().toISOString() // Use ISO string for local/firebase consistency
            };

            const timelineEvent = { 
                action: 'status_change', 
                value: newStatus, 
                status: newStatus,
                at: new Date().toISOString(), 
                user: { uid: staffInfo.uid, name: staffInfo.name, email: user?.email || '', role: 'chef' } 
            };
            
            if (isReadyNow) updateData.readyBy = staffInfo;
            if (newStatus === 'cooking') updateData.cookingBy = staffInfo;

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
                    
                    // Optimistic update in store
                    useOrderStore.getState().updateLocalOrder(orderId, { 
                        ...updateData, 
                        timeline: [...(currentOrder.timeline || []), timelineEvent] 
                    });

                    let syncStatus = 'pending';
                    if (isSqliteCloudSyncEnabled && isOnline) {
                        try {
                            const fbUpdate = {
                                ...updateData,
                                updatedAt: serverTimestamp(),
                                timeline: arrayUnion(timelineEvent)
                            };
                            await updateDoc(doc(db, 'orders', orderId), fbUpdate);
                            syncStatus = 'synced';
                        } catch (fbErr) {
                            console.error('[Kitchen SQLite Sync] Firestore upload failed, leaving pending:', fbErr);
                        }
                    }
                    
                    await sqliteService.run(
                        'INSERT INTO orders (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [orderId, JSON.stringify(updatedOrder), new Date().toISOString(), syncStatus]
                    );
                } catch (sqliteErr) {
                    console.error('[Kitchen SQLite] Local save failed:', sqliteErr);
                }
            } else if (isLocalMode || orderSource === 'mongo_local' || orderSource === 'local_server') {
                try {
                    const currentTimeline = currentOrder.timeline || [];
                    const updatedTimeline = [...currentTimeline, timelineEvent];
                    
                    const response = await fetch(`http://${targetIp}:3001/api/orders/${orderId}`, {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            ...updateData,
                            timeline: updatedTimeline
                        })
                    });
                    
                    if (!response.ok) throw new Error("Local Patch Failed");
                } catch (_err) {
                    console.error("[Kitchen] Hybrid update failed, falling back to Firebase:", _err);
                    addNotification({ title: 'Sync Error', message: 'Local update failed, attempting Firebase fallback', type: 'warning' });
                    updateData.updatedAt = serverTimestamp();
                    updateData.timeline = arrayUnion(timelineEvent);
                    await updateDoc(doc(db, 'orders', orderId), updateData);
                }
            } else {
                updateData.updatedAt = serverTimestamp();
                updateData.timeline = arrayUnion(timelineEvent);
                await updateDoc(doc(db, 'orders', orderId), updateData);
            }
            monitor.log('kitchen', 'write', 1, 'orders');

            // Trigger inventory deduction on Ready or Completed
            if (isReadyNow || newStatus === 'cooking') {
                const refreshedOrder = { ...currentOrder, ...updateData, items: projectedItems };
                processOrderInventory(refreshedOrder).catch(_err => {
                    addNotification({ title: 'Inventory Error', message: 'Failed to process inventory deduction', type: 'error' });
                });
            }

            if (isReadyNow) setTimeout(() => setGhostOrders(prev => prev.filter(o => o.id !== orderId)), 1500);
        } catch (err: any) { setGhostOrders(prev => prev.filter(o => o.id !== orderId)); addNotification({ title: 'Status Update Failed', message: err.message, type: 'error' }); }
    };

    const toggleItemReady = async (orderId: string, itemIdx: number) => {
        const order = orders.find((o: KitchenOrder) => o.id === orderId);
        if (!order) return;
        try {
            const staffInfo = { uid: user?.uid || 'unknown', name: name || user?.displayName || user?.email?.split('@')[0] || 'Kitchen Staff', at: new Date() };
            const newItems = [...order.items];
            const targetItem = { ...newItems[itemIdx] };
            const newState = !targetItem.isReady;
            
            const markRecursively = (item: any, isReadyNow: boolean) => {
                const updated = {
                    ...item,
                    isReady: isReadyNow,
                    readyQuantity: isReadyNow ? (item.quantity || 1) : 0,
                    readyAt: isReadyNow ? new Date() : null,
                    readyBy: isReadyNow ? { uid: staffInfo.uid, name: staffInfo.name } : null
                };
                
                const nestedProps = ['subItems', 'items', 'selectedSelections'];
                nestedProps.forEach(prop => {
                    if (updated[prop] && Array.isArray(updated[prop])) {
                        updated[prop] = updated[prop].map((nested: any) => markRecursively(nested, isReadyNow));
                    }
                });
                
                return updated;
            };

            newItems[itemIdx] = markRecursively(targetItem, newState);
            const allReady = newItems.every((item: any) => item.isReady);
            const finalStatus = (allReady && order.riderId) ? 'out_for_delivery' : (allReady ? 'ready' : (order.status === 'pending' ? 'cooking' : order.status));
            if (allReady) setGhostOrders(prev => [...prev, { ...order, status: finalStatus, items: newItems } as KitchenOrder]);
            
            const timelineEvent = { 
                action: 'item_ready_toggle', 
                value: `${targetItem.title} - ${newState ? 'READY' : 'RECALLED'}`,
                status: finalStatus, 
                at: new Date().toISOString(), 
                user: { uid: staffInfo.uid, name: staffInfo.name },
                itemName: targetItem.title,
                itemIndex: itemIdx,
                isReady: newState
            };

            const updateData: any = { 
                items: newItems, 
                status: finalStatus, 
                updatedAt: new Date().toISOString() 
            };
            if (allReady) updateData.readyBy = staffInfo;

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
                    
                    // Optimistic update in store
                    useOrderStore.getState().updateLocalOrder(orderId, { 
                        ...updateData, 
                        timeline: [...(order.timeline || []), timelineEvent] 
                    });

                    let syncStatus = 'pending';
                    if (isSqliteCloudSyncEnabled && isOnline) {
                        try {
                            const fbUpdate = {
                                ...updateData,
                                updatedAt: serverTimestamp(),
                                timeline: arrayUnion(timelineEvent)
                            };
                            await updateDoc(doc(db, 'orders', orderId), fbUpdate);
                            syncStatus = 'synced';
                        } catch (fbErr) {
                            console.error('[Kitchen SQLite Sync] Firestore upload failed, leaving pending:', fbErr);
                        }
                    }
                    
                    await sqliteService.run(
                        'INSERT INTO orders (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [orderId, JSON.stringify(updatedOrder), new Date().toISOString(), syncStatus]
                    );
                } catch (sqliteErr) {
                    console.error('[Kitchen SQLite] Local save failed:', sqliteErr);
                }
            } else if (isLocalMode || orderSource === 'mongo_local' || orderSource === 'local_server') {
                try {
                    const currentTimeline = order.timeline || [];
                    const updatedTimeline = [...currentTimeline, timelineEvent];
                    
                    const response = await fetch(`http://${targetIp}:3001/api/orders/${orderId}`, {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            ...updateData,
                            timeline: updatedTimeline
                        })
                    });
                    
                    if (!response.ok) throw new Error("Local Patch Failed");
                } catch (_err) {
                    console.error("[Kitchen] Hybrid toggle failed, falling back to Firebase:", _err);
                    addNotification({ title: 'Sync Error', message: 'Local item toggle failed, attempting Firebase fallback', type: 'warning' });
                    updateData.updatedAt = serverTimestamp();
                    updateData.timeline = arrayUnion(timelineEvent);
                    await updateDoc(doc(db, 'orders', orderId), updateData);
                }
            } else {
                updateData.updatedAt = serverTimestamp();
                updateData.timeline = arrayUnion(timelineEvent);
                await updateDoc(doc(db, 'orders', orderId), updateData);
            }
            monitor.log('kitchen', 'write', 1, 'orders');

            // Trigger inventory deduction if anything was marked ready or order moved to cooking/ready
            processOrderInventory({ ...order, ...updateData }).catch(_err => {
                addNotification({ title: 'Inventory Error', message: 'Failed to process inventory deduction', type: 'error' });
            });

            if (allReady) setTimeout(() => setGhostOrders(prev => prev.filter(o => o.id !== orderId)), 1500);
        } catch (_err: any) { setGhostOrders(prev => prev.filter(o => o.id !== orderId)); addNotification({ title: 'Toggle Failed', message: _err.message, type: 'error' }); }
    };

    const handleFinishAction = async (orderId: string) => {
        const orderData = orders.find(o => o.id === orderId);
        if (!orderData) return;
        try {
            const staffInfo = { uid: user?.uid || 'unknown', name: name || user?.displayName || user?.email?.split('@')[0] || 'Kitchen Staff', at: new Date() };
            const isMasterView = !selectedSectionId;
            const hasFullAccess = (role === 'superadmin' && isMasterView) || (!selectedSectionId && (categoryAccess?.length === 0 || !categoryAccess));

            const markItemAndNestedReady = (item: any) => {
                const updated = {
                    ...item,
                    isReady: true,
                    readyAt: item.readyAt || new Date(),
                    readyBy: item.readyBy || staffInfo,
                    readyQuantity: item.quantity
                };

                const nestedProps = ['subItems', 'items', 'selectedSelections'];
                nestedProps.forEach(prop => {
                    if (updated[prop] && Array.isArray(updated[prop])) {
                        updated[prop] = updated[prop].map(markItemAndNestedReady);
                    }
                });

                return updated;
            };

            const newItems = orderData.items.map((item: any) => {
                if (!(hasFullAccess || activeCategories.length === 0 || activeCategories.includes(item.category))) return item;
                return markItemAndNestedReady(item);
            });
            const allReady = newItems.every((item: any) => item.isReady);
            const finalStatus = (allReady && orderData.riderId) ? 'out_for_delivery' : (allReady ? 'ready' : 'cooking');
            if (allReady) setGhostOrders(prev => [...prev, { ...orderData, status: finalStatus, items: newItems } as KitchenOrder]);
            
            const timelineEvent = { 
                action: 'section_finish', 
                value: 'Section Finished',
                status: finalStatus, 
                at: new Date().toISOString(), 
                user: { uid: staffInfo.uid, name: staffInfo.name } 
            };

            const updateData: any = { 
                items: newItems, 
                status: finalStatus, 
                updatedAt: new Date().toISOString() 
            };
            if (allReady) updateData.readyBy = staffInfo;

            // --- HYBRID UPDATE LOGIC (Source-Aware Routing) ---
            const orderSource = orderData._source;
            const targetMongoIp = mongoIp || 'localhost';
            const targetIp = (orderSource === 'mongo_local' || (isMongoLocalEnabled && isMongoOnline)) ? targetMongoIp : localServerIp;

            if (isSqliteLocalEnabled) {
                try {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();
                    
                    const updatedOrder = {
                        ...orderData,
                        ...updateData,
                        timeline: [...(orderData.timeline || []), timelineEvent]
                    };
                    
                    // Optimistic update in store
                    useOrderStore.getState().updateLocalOrder(orderId, { 
                        ...updateData, 
                        timeline: [...(orderData.timeline || []), timelineEvent] 
                    });

                    let syncStatus = 'pending';
                    if (isSqliteCloudSyncEnabled && isOnline) {
                        try {
                            const fbUpdate = {
                                ...updateData,
                                updatedAt: serverTimestamp(),
                                timeline: arrayUnion(timelineEvent)
                            };
                            await updateDoc(doc(db, 'orders', orderId), fbUpdate);
                            syncStatus = 'synced';
                        } catch (fbErr) {
                            console.error('[Kitchen SQLite Sync] Firestore upload failed, leaving pending:', fbErr);
                        }
                    }
                    
                    await sqliteService.run(
                        'INSERT INTO orders (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [orderId, JSON.stringify(updatedOrder), new Date().toISOString(), syncStatus]
                    );
                } catch (sqliteErr) {
                    console.error('[Kitchen SQLite] Local save failed:', sqliteErr);
                }
            } else if (isLocalMode || orderSource === 'mongo_local' || orderSource === 'local_server') {
                try {
                    const currentTimeline = orderData.timeline || [];
                    const updatedTimeline = [...currentTimeline, timelineEvent];
                    
                    const response = await fetch(`http://${targetIp}:3001/api/orders/${orderId}`, {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            ...updateData,
                            timeline: updatedTimeline
                        })
                    });
                    
                    if (!response.ok) throw new Error("Local Patch Failed");
                } catch (_err) {
                    console.error("[Kitchen] Hybrid finish failed, falling back to Firebase:", _err);
                    addNotification({ title: 'Sync Error', message: 'Local section finish failed, falling back to Firebase', type: 'warning' });
                    updateData.updatedAt = serverTimestamp();
                    updateData.timeline = arrayUnion(timelineEvent);
                    await updateDoc(doc(db, 'orders', orderId), updateData);
                }
            } else {
                updateData.updatedAt = serverTimestamp();
                updateData.timeline = arrayUnion(timelineEvent);
                await updateDoc(doc(db, 'orders', orderId), updateData);
            }
            monitor.log('kitchen', 'write', 1, 'orders');

            // Trigger inventory deduction
            processOrderInventory({ ...orderData, ...updateData }).catch(_err => {
                addNotification({ title: 'Inventory Error', message: 'Failed to process inventory deduction', type: 'error' });
            });

            if (allReady) setTimeout(() => setGhostOrders(prev => prev.filter(o => o.id !== orderId)), 1500);
        } catch (err: any) { setGhostOrders(prev => prev.filter(o => o.id !== orderId)); addNotification({ title: 'Finish Action Failed', message: err.message, type: 'error' }); }
    };

    const visibleOrders = useMemo(() => {
        const snapshotIds = new Set(orders.map(o => o.id));
        const combined = [...orders, ...ghostOrders.filter(o => !snapshotIds.has(o.id))];

        return combined.map((order: KitchenOrder) => {
            const isMasterView = !selectedSectionId;
            const hasFullAccess = (role === 'superadmin' && isMasterView) || (!selectedSectionId && (categoryAccess?.length === 0 || !categoryAccess));

            const filteredItems = order.items.filter((item: any) => hasFullAccess || activeCategories.includes(item.category));
            if (filteredItems.length === 0) return null;
            return { ...order, items: filteredItems.map(item => ({ ...item, _originalIndex: order.items.indexOf(item) })), _originalItemsCount: order.items.length, _globalReadyCount: order.items.filter((i: any) => i.isReady).length };
        }).filter(Boolean) as KitchenOrder[];
    }, [orders, ghostOrders, selectedSectionId, role, categoryAccess, activeCategories]);

    const productionSummary = useMemo(() => {
        const summary: Record<string, { title: string, quantity: number }> = {};
        visibleOrders.forEach(order => order.items.forEach((item: any) => {
            if (item.isReady) return;
            // Create a unique key including variant and flavor
            const variantId = item.selectedVariant?.id || 'base';
            const flavorId = item.selectedFlavor?.id || 'none';
            const key = `${item.id || item.title}_${variantId}_${flavorId}`;

            const qty = Math.max(0, (item.quantity || 1) - (item.readyQuantity || 0));
            if (qty <= 0) return;

            if (!summary[key]) {
                const fullTitle = `${item.title}${item.selectedVariant ? ` (${item.selectedVariant.label})` : ''}${item.selectedFlavor ? ` [${item.selectedFlavor.label}]` : ''}`;
                summary[key] = { title: fullTitle, quantity: 0 };
            }
            summary[key].quantity += qty;
        }));
        return Object.values(summary).sort((a, b) => b.quantity - a.quantity);
    }, [visibleOrders]);

    useKeyboardShortcuts({
        'arrowdown': () => setSelectedIndex(prev => Math.min(prev + 1, visibleOrders.length - 1)),
        'arrowup': () => setSelectedIndex(prev => Math.max(prev - 1, 0)),
        'enter': () => {
            const selected = visibleOrders[selectedIndex];
            if (selected) selected.status === 'pending' ? updateStatus(selected.id, 'cooking') : handleFinishAction(selected.id);
        },
        'alt+z': () => setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc'),
    });

    useEffect(() => { setSelectedIndex(0); }, [visibleOrders.length, selectedSectionId]);

    if (loading) return (
        <div className="fixed inset-0 z-50 bg-dark flex flex-col items-center justify-center overflow-hidden">
            {/* Background Glows */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-primary/20 blur-[120px] rounded-full animate-pulse"></div>
            <div className="absolute top-1/4 left-1/4 w-[300px] h-[300px] bg-blue-500/10 blur-[100px] rounded-full animate-bounce duration-[10000ms]"></div>
            
            <div className="relative flex flex-col items-center gap-8">
                <div className="relative">
                    {/* Ring Path */}
                    <div className="size-24 rounded-full border-[3px] border-surface-light border-t-primary animate-spin duration-1000"></div>
                    <div className="absolute inset-0 size-24 rounded-full border-[3px] border-primary/20"></div>
                    
                    {/* Pulse Center */}
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 size-12 bg-primary/10 rounded-full flex items-center justify-center">
                        <div className="size-8 bg-primary rounded-full animate-pulse"></div>
                    </div>
                </div>
                
                <div className="text-center space-y-2">
                    <h2 className="text-2xl font-black text-white uppercase tracking-[0.4em] drop-shadow-2xl">
                        Kitchen <span className="text-primary italic">Matrix</span>
                    </h2>
                    <div className="flex items-center justify-center gap-3">
                        <span className="h-px w-8 bg-gradient-to-r from-transparent to-primary/50"></span>
                        <p className="text-[10px] font-bold text-text-muted uppercase tracking-[0.3em] animate-pulse">
                            Synchronizing Local Node
                        </p>
                        <span className="h-px w-8 bg-gradient-to-l from-transparent to-primary/50"></span>
                    </div>
                </div>
            </div>

            {/* Bottom Status */}
            <div className="absolute bottom-12 left-1/2 -translate-x-1/2 flex items-center gap-4">
                <div className="flex items-center gap-2 px-4 py-2 bg-surface-light/50 border border-border-subtle/50 rounded-full backdrop-blur-md">
                    <div className={`size-2 rounded-full ${isOnline ? 'bg-green-500' : 'bg-red-500'} animate-pulse`}></div>
                    <span className="text-[9px] font-black uppercase tracking-widest text-text-muted">
                        {isOnline ? 'Network Online' : 'Offline Mode'}
                    </span>
                </div>
                {isLocalFirst && (
                    <div className="flex items-center gap-2 px-4 py-2 bg-primary/10 border border-primary/20 rounded-full backdrop-blur-md">
                        <div className="size-2 rounded-full bg-primary animate-ping"></div>
                        <span className="text-[9px] font-black uppercase tracking-widest text-primary">
                            Local Link Active
                        </span>
                    </div>
                )}
            </div>
        </div>
    );

    return (
        <div className="flex flex-col gap-8 pb-20 animate-in fade-in duration-700">
            {showHeader ? (
                <KitchenHeader
                    orderCount={allOrders.length}
                    pendingCount={allOrders.filter(o => o.status === 'pending').length}
                    onConnectPrinter={handleConnectPrinter}
                    onOpenCalibration={() => setIsCalibrating(true)}
                    isPrinterConnected={isPrinterConnected}
                    showSummary={showSummary}
                    onToggleSummary={() => {
                        const newVal = !showSummary;
                        setShowSummary(newVal);
                        localStorage.setItem('kitchen_show_summary', String(newVal));
                    }}
                    onToggleHeader={() => {
                        const newVal = !showHeader;
                        setShowHeader(newVal);
                        localStorage.setItem('kitchen_show_header', String(newVal));
                    }}
                    sortOrder={sortOrder}
                    onSortOrderChange={setSortOrder}
                    selectedOrderType={selectedOrderType}
                    onOrderTypeChange={setSelectedOrderType}
                    isOnline={isOnline}
                />
            ) : (
                <div className="flex items-center justify-between gap-4 -mb-4 bg-surface/50 backdrop-blur-sm p-2 rounded-2xl border border-border-subtle/50">
                    <div className="flex items-center gap-4 px-2">
                        <div className="flex items-center gap-2"><span className="text-sm font-black text-text-main">{orders.length}</span><span className="text-[8px] font-black uppercase tracking-widest text-text-muted">Orders</span></div>
                        <div className="h-4 w-px bg-border-subtle/50"></div>
                        <div className="flex items-center gap-2"><span className="text-sm font-black text-primary">{orders.filter(o => o.status === 'pending').length}</span><span className="text-[8px] font-black uppercase tracking-widest text-primary/60">New</span></div>
                    </div>
                    <button onClick={() => { setShowHeader(true); localStorage.setItem('kitchen_show_header', 'true'); }} className="bg-surface border border-border-subtle p-2 rounded-xl text-text-muted hover:text-primary cursor-pointer shadow-sm active:scale-95 group flex items-center gap-2">
                        <span className="text-[9px] font-black uppercase tracking-wider hidden sm:block">Show Header</span><Eye size={16} />
                    </button>
                </div>
            )}

            <StationCalibrationModal isOpen={isCalibrating} onClose={() => setIsCalibrating(false)} sections={sections} selectedSectionId={selectedSectionId} onSelectSection={handleSelectSection} masterPin={securityConfig?.pin || settings?.maintenancePin || '1234'} isHashed={securityConfig?.isHashed || false} />

            <div className="flex flex-col lg:flex-row gap-8">
                {showSummary && <div className="w-full lg:w-80 shrink-0"><KitchenSidebar productionSummary={productionSummary} /></div>}
                <div className="flex-1">
                    <KitchenGrid orders={visibleOrders} onUpdateStatus={updateStatus} onToggleItemReady={toggleItemReady} onFinishAction={handleFinishAction} targetTime={activeTargetTime} isSidebarVisible={showSummary} selectedIndex={selectedIndex} searchQuery={searchQuery} />
                </div>
            </div>

            {isPrinting && lastOrder && <OrderReceipts order={lastOrder} settings={settings} receiptSettings={receiptSettings} printType={activePrintType} />}

            <PrinterConnectionModal isOpen={isPrinterModalOpen} onClose={() => { setIsPrinterModalOpen(false); setIsPrinterConnected(isPrinterActive()); }} soundEnabled={soundEnabled} onToggleSound={() => { setSoundEnabled(!soundEnabled); localStorage.setItem('kitchen_sound_enabled', String(!soundEnabled)); }} autoPrintEnabled={autoPrintEnabled} onToggleAutoPrint={() => { setAutoPrintEnabled(!autoPrintEnabled); localStorage.setItem('kitchen_auto_print', String(!autoPrintEnabled)); }} title="Kitchen Matrix" />
        </div>
    );
}
