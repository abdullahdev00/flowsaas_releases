import { useState, useEffect, useMemo, useRef } from 'react';
import { Lock, Eye } from 'lucide-react';
import { db } from '../firebase';
import {
    collection,
    onSnapshot,
    query,
    where,
    doc,
    updateDoc,
    serverTimestamp,
    arrayUnion,
    getDoc,
    or,
    and,
    increment,
    runTransaction
} from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { DispatchHeader } from '../components/dispatch/DispatchHeader';
import { DispatchGrid } from '../components/dispatch/DispatchGrid';
import { RiderLedger } from '../components/dispatch/RiderLedger';
import { updateAnalyticsVault } from '../utils/analytics_vault';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import { useSearch } from '../context/SearchContext';


export default function Dispatch() {
    const { searchQuery } = useSearch();
    const { user, role, permissions, deliveryMethodAccess, name } = useAuth();

    const [orders, setOrders] = useState<any[]>(() => {
        const cache = localStorage.getItem('dispatch_orders_cache');
        return cache ? JSON.parse(cache) : [];
    });
    const [riders, setRiders] = useState<any[]>(() => {
        const cache = localStorage.getItem('dispatch_riders_cache');
        return cache ? JSON.parse(cache) : [];
    });
    const [loading, setLoading] = useState(orders.length === 0 && riders.length === 0);
    const [soundEnabled, setSoundEnabled] = useState(() => {
        return localStorage.getItem('dispatch_sound_enabled') !== 'false';
    });
    const [dispatchSettings, setDispatchSettings] = useState<any>(null);
    const [activeTab, setActiveTab] = useState<'queue' | 'ledger'>('queue');
    const [soundOnLimit, setSoundOnLimit] = useState(() => {
        return localStorage.getItem('dispatch_sound_limit_enabled') === 'true';
    });
    const [selectedIndex, setSelectedIndex] = useState(0);
    const [showHeader, setShowHeader] = useState(() => {
        return localStorage.getItem('dispatch_header_visible') !== 'false';
    });
    const isFirstLoad = useRef(true);

    // 1. Fetch Dispatch Settings
    useEffect(() => {
        const fetchDispatchSettings = async () => {
            try {
                const docSnap = await getDoc(doc(db, 'settings', 'restaurant'));
                if (docSnap.exists()) {
                    setDispatchSettings(docSnap.data().dispatchSettings);
                }
            } catch (err) {
                console.error("Error fetching settings:", err);
            }
        };
        fetchDispatchSettings();
    }, []);

    // 2. Fetch Riders/Staff
    useEffect(() => {
        const qRiders = collection(db, 'admins');
        const unsubscribeRiders = onSnapshot(qRiders, (snapshot) => {
            const ridersData = snapshot.docs.map(doc => ({
                id: doc.id,
                uid: doc.id,
                ...doc.data()
            }));
            setRiders(ridersData);
            localStorage.setItem('dispatch_riders_cache', JSON.stringify(ridersData));
        }, (err) => {
            console.error("Riders Fetch Error:", err);
        });
        return () => unsubscribeRiders();
    }, []);

    // 3. Main Orders Subscription
    useEffect(() => {
        // 48 hour time limit to drastically reduce reads and keep performance high
        const timeLimit = new Date();
        timeLimit.setHours(timeLimit.getHours() - 48);

        const isManagement = role === 'superadmin' || role === 'admin' || role === 'manager';
        const myUid = user?.uid;
        const myEmail = user?.email;

        // Base constraints for everyone
        const commonConstraints = [where('createdAt', '>=', timeLimit)];

        let queryPart;

        if (isManagement) {
            // Management sees everything in the active flow
            queryPart = or(
                where('status', 'in', ['ready', 'out_for_delivery']),
                where('riderPaymentStatus', 'in', ['pending', 'collected'])
            );
        } else {
            // Riders/Staff see:
            // 1. Their own assignments
            // 2. Unassigned ready orders
            const myIdentities = [];
            if (myUid) myIdentities.push(where('riderId', '==', myUid));
            if (myEmail) myIdentities.push(where('riderId', '==', myEmail));

            const poolConditions = [
                and(where('status', '==', 'ready'), where('riderId', '==', null))
            ];

            queryPart = or(
                ...myIdentities,
                ...poolConditions
            );
        }

        const q = query(
            collection(db, 'orders'),
            and(
                ...commonConstraints as any[],
                queryPart as any
            )
        );

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const ordersData = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));

            ordersData.sort((a: any, b: any) => {
                const timeA = a.createdAt?.seconds || a.createdAt || 0;
                const timeB = b.createdAt?.seconds || b.createdAt || 0;
                return timeB - timeA;
            });

            setOrders((prev) => {
                if (isFirstLoad.current) {
                    isFirstLoad.current = false;
                    localStorage.setItem('dispatch_orders_cache', JSON.stringify(ordersData));
                    return ordersData;
                }

                const previousIds = new Set(prev.map(o => o.id));
                const newOrders = ordersData.filter(o => !previousIds.has(o.id));

                const myNewOrders = newOrders.filter((order: any) => {
                    const isQueueOrder = order.status === 'ready' || order.status === 'out_for_delivery';
                    if (!isQueueOrder) return false;

                    if (role === 'superadmin' || role === 'admin' || role === 'manager') return true;

                    const method = order.deliveryMethod?.toLowerCase();
                    let normalizedMethod = method;
                    if (method === 'dine-in' || method === 'dine_in') normalizedMethod = 'dine_in';
                    if (method === 'pickup' || method === 'takeaway') normalizedMethod = 'pickup';
                    if (method === 'kiosk') normalizedMethod = 'pickup';

                    return !deliveryMethodAccess ||
                        deliveryMethodAccess.length === 0 ||
                        deliveryMethodAccess.includes(normalizedMethod);
                });

                if (myNewOrders.length > 0 && soundEnabled) {
                    const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
                    const playSound = () => {
                        const limit = dispatchSettings?.maxActiveOrders || 3;
                        const myActiveCount = ordersData.filter((o: any) =>
                            o.status === 'out_for_delivery' &&
                            (o.riderId === user?.uid || o.riderId === user?.email)
                        ).length;

                        const isLimitReached = (role === 'rider' || role === 'staff' || role === 'waiter') && myActiveCount >= limit;
                        if (!isLimitReached || soundOnLimit) {
                            audio.play().catch(e => console.log('Audio playback blocked:', e));
                        }
                    };
                    playSound();
                }
                localStorage.setItem('dispatch_orders_cache', JSON.stringify(ordersData));
                return ordersData;
            });
            setLoading(false);
        }, (err) => {
            console.error("Orders Fetch Error:", err);
            setLoading(false);
        });

        return () => unsubscribe();
    }, [soundEnabled, soundOnLimit, role, user?.uid, user?.email, dispatchSettings, deliveryMethodAccess]);

    const filteredOrders = useMemo(() => {
        const queueOrders = orders.filter(o => o.status === 'ready' || o.status === 'out_for_delivery');

        // 1. Base Visibility Filtering (Strict Isolation)
        let results = [];
        if (role === 'superadmin' || role === 'admin' || role === 'manager') {
            results = queueOrders;
        } else {
            const myEmail = user?.email;
            const myUid = user?.uid;

            results = queueOrders.filter(order => {
                const isAssignedToMe = (myEmail && order.riderId === myEmail) || (myUid && order.riderId === myUid);
                if (isAssignedToMe) return true;

                if (order.status === 'ready' && !order.riderId) {
                    const method = order.deliveryMethod?.toLowerCase();
                    let normalizedMethod = method;
                    if (method === 'dine-in' || method === 'dine_in') normalizedMethod = 'dine_in';
                    if (method === 'pickup' || method === 'takeaway') normalizedMethod = 'pickup';
                    if (method === 'kiosk') normalizedMethod = 'pickup';

                    const hasMethodAccess = !deliveryMethodAccess ||
                        deliveryMethodAccess.length === 0 ||
                        deliveryMethodAccess.includes(normalizedMethod);

                    if (hasMethodAccess && dispatchSettings?.assignmentMode === 'rider') {
                        return true;
                    }
                }
                return false;
            });
        }

        // 2. Search Filtering Logic
        if (searchQuery.trim()) {
            const query = searchQuery.toLowerCase().trim();
            results = results.filter(order => {
                const orderNum = order.orderNumber?.toString() || '';
                const customerName = order.contactInfo?.fullName?.toLowerCase() || '';
                const phone = order.contactInfo?.phoneNumber?.toLowerCase() || '';
                const rider = order.riderName?.toLowerCase() || '';

                return order.id.toLowerCase().includes(query) ||
                    orderNum.includes(query) ||
                    customerName.includes(query) ||
                    phone.includes(query) ||
                    rider.includes(query);
            });
        }

        return results;
    }, [orders, role, user?.email, user?.uid, deliveryMethodAccess, dispatchSettings, searchQuery]);



    // Reset index when tab or filtered orders change
    useEffect(() => {
        setSelectedIndex(0);
    }, [activeTab, filteredOrders.length]);

    // Keyboard Shortcuts
    useKeyboardShortcuts({
        'alt+q': () => setActiveTab('queue'),
        'alt+c': () => setActiveTab('ledger'),
        'arrowdown': () => setSelectedIndex(prev => Math.min(prev + 1, activeTab === 'queue' ? filteredOrders.length - 1 : ledgerOrders.length - 1)),
        'arrowup': () => setSelectedIndex(prev => Math.max(prev - 1, 0)),
        'enter': () => {
            const list = activeTab === 'queue' ? filteredOrders : ledgerOrders;
            const selected = list[selectedIndex];
            if (selected) {
                // We'll rely on the card to handle its own focus if we pass props, 
                // but for Enter we want to open something.
                // For simplified UX, let's just trigger detail view
                const event = new CustomEvent('dispatch-open-details', { detail: selected.id });
                window.dispatchEvent(event);
            }
        },
        'alt+s': () => {
            const next = !soundEnabled;
            setSoundEnabled(next);
            localStorage.setItem('dispatch_sound_enabled', String(next));
        },
        'alt+f': () => {
            const next = !soundOnLimit;
            setSoundOnLimit(next);
            localStorage.setItem('dispatch_sound_limit_enabled', String(next));
        }
    });

    // Auto-scroll to selected index with Raf to prevent forced reflows
    useEffect(() => {
        const rafId = requestAnimationFrame(() => {
            const selectedElement = document.getElementById(`dispatch-order-${selectedIndex}`);
            if (selectedElement) {
                selectedElement.scrollIntoView({
                    behavior: 'smooth',
                    block: 'nearest',
                });
            }
        });
        return () => cancelAnimationFrame(rafId);
    }, [selectedIndex, activeTab]);

    const ridersActiveCounts = useMemo(() => {
        const counts: Record<string, number> = {};
        orders.forEach(o => {
            if (o.status === 'out_for_delivery' && o.riderId) {
                counts[o.riderId] = (counts[o.riderId] || 0) + 1;
            }
        });
        return counts;
    }, [orders]);

    const currentRiderActiveCount = useMemo(() => {
        const byUid = ridersActiveCounts[user?.uid || ''] || 0;
        const byEmail = (user?.email && ridersActiveCounts[user.email]) || 0;
        return byUid + byEmail;
    }, [ridersActiveCounts, user?.uid, user?.email]);

    const ledgerOrders = useMemo(() => {
        const myUid = user?.uid;
        const myEmail = user?.email;

        let results = orders.filter(o => {
            // CRITICAL: If the order is already marked as PAID or is a LEDGER (Khata) order, it is not a cash-in-hand debt
            if (o.paymentStatus === 'paid' || o.paymentStatus === 'ledger' || o.paymentMethod === 'ledger') return false;

            const hasDebt = o.riderPaymentStatus === 'collected' || o.riderPaymentStatus === 'pending';
            if (!hasDebt) return false;

            // Admin/Manager see all debt
            if (role === 'superadmin' || role === 'admin' || role === 'manager') return true;

            // Staff see their own debt (Match by UID or Email)
            const isMyDebt = (myUid && o.riderId === myUid) || (myEmail && o.riderId === myEmail);
            return isMyDebt;
        });

        if (searchQuery.trim()) {
            const query = searchQuery.toLowerCase().trim();
            results = results.filter(order => {
                const orderNum = order.orderNumber?.toString() || '';
                const customerName = order.contactInfo?.fullName?.toLowerCase() || '';
                const phone = order.contactInfo?.phoneNumber?.toLowerCase() || '';
                const rider = order.riderName?.toLowerCase() || '';

                return order.id.toLowerCase().includes(query) ||
                    orderNum.includes(query) ||
                    customerName.includes(query) ||
                    phone.includes(query) ||
                    rider.includes(query);
            });
        }

        return results;
    }, [orders, role, user, searchQuery]);



    const ledgerRiders = useMemo(() => {
        if (role === 'superadmin' || role === 'admin' || role === 'manager') return riders;

        const staffName = name && name !== 'Admin' && name !== 'Superadmin'
            ? name
            : user?.displayName && user.displayName !== 'Admin'
                ? user.displayName
                : user?.email?.split('@')[0] || 'Staff Member';

        // For riders or staff, they only see their own wallet
        // IMPORTANT: Must include both email AND uid to catch all orders (Manual claims + Admin assignments)
        const currentUserAsRider = {
            id: user?.email, // Match logic for Email assignments
            uid: user?.uid,   // Match logic for UID claims
            email: user?.email,
            displayName: staffName,
            role: role
        };
        return [currentUserAsRider];
    }, [role, riders, user, name]);

    const stats = useMemo(() => {
        return {
            ready: filteredOrders.filter(o => o.status === 'ready').length,
            outForDelivery: filteredOrders.filter(o => o.status === 'out_for_delivery').length
        };
    }, [filteredOrders]);

    const handleUpdateStatus = async (orderId: string, newStatus: string, assignedRider?: any) => {
        try {
            const orderRef = doc(db, 'orders', orderId);

            // Use Transaction for Out for Delivery to prevent race conditions
            if (newStatus === 'out_for_delivery') {
                await runTransaction(db, async (transaction) => {
                    const freshSnap = await transaction.get(orderRef);
                    if (!freshSnap.exists()) throw "Order not found";
                    const freshData = freshSnap.data();

                    // Determine who is taking/being assigned the order
                    const targetRiderId = (assignedRider?.id || assignedRider?.email || assignedRider?.uid || freshData.riderId || user?.email || user?.uid || 'unknown').toLowerCase();
                    const targetRiderName = assignedRider?.displayName || assignedRider?.name || assignedRider?.email || (targetRiderId === freshData.riderId?.toLowerCase() ? freshData.riderName : null) || name || user?.displayName || user?.email?.split('@')[0] || 'Staff';

                    // 1. Check if already dispatched
                    if (freshData.status === 'out_for_delivery') {
                        throw `Order already dispatched by ${freshData.riderName || 'another staff'}`;
                    }

                    // 2. Check for rider conflict (Only if a rider is already assigned and it's NOT the target rider)
                    if (freshData.riderId && freshData.riderId.toLowerCase() !== targetRiderId) {
                        throw `Order already assigned to ${freshData.riderName || 'another staff'}`;
                    }

                    // 3. Check limits for riders (Only if they are claiming it themselves or being assigned)
                    if (role === 'rider' || role === 'staff') {
                        const activeDeliveries = ridersActiveCounts[targetRiderId] || 0;
                        const limit = dispatchSettings?.maxActiveOrders || 3;
                        if (activeDeliveries >= limit) {
                            throw `Limit reached! ${targetRiderId === user?.email?.toLowerCase() ? 'You' : targetRiderName} can only have ${limit} active deliveries.`;
                        }
                    }

                    const staffInfo = {
                        uid: user?.uid || 'unknown',
                        name: name || user?.displayName || user?.email?.split('@')[0] || 'Staff',
                        at: new Date()
                    };

                    const updateData: any = {
                        status: newStatus,
                        updatedAt: serverTimestamp(),
                        timeline: arrayUnion({
                            status: newStatus,
                            at: new Date(),
                            user: staffInfo
                        }),
                        dispatchedBy: staffInfo,
                        pickedAt: serverTimestamp(),
                        riderPaymentStatus: freshData.paymentStatus === 'paid' ? 'settled' : 'pending'
                    };

                    updateData.riderId = targetRiderId;
                    updateData.riderName = targetRiderName;

                    transaction.update(orderRef, updateData);
                });
                return; // End of transaction logic
            }

            // Normal update for other statuses (Ready, Completed, etc)
            const docSnap = await getDoc(orderRef);
            if (!docSnap.exists()) return;
            const orderData = docSnap.data();

            const staffInfo = {
                uid: user?.uid || 'unknown',
                name: name || user?.displayName || user?.email?.split('@')[0] || 'Staff',
                at: new Date()
            };

            const updateData: any = {
                status: newStatus,
                updatedAt: serverTimestamp(),
                timeline: arrayUnion({
                    action: 'status_change',
                    value: newStatus,
                    at: new Date().toISOString(),
                    user: {
                        uid: staffInfo.uid,
                        name: staffInfo.name,
                        email: user?.email || '',
                        role: 'dispatcher'
                    }
                })
            };

            if (newStatus === 'completed') {
                updateData.completedAt = serverTimestamp();
                updateData.completedBy = staffInfo;

                const currentItems = orderData.items || [];
                updateData.items = currentItems.map((item: any) => {
                    return {
                        ...item,
                        isServed: true,
                        servedQuantity: item.quantity || 1, // Set to full quantity
                        servedAt: item.servedAt || new Date(),
                        servedBy: item.servedBy || staffInfo
                    };
                });

                if (orderData.riderId && orderData.paymentStatus !== 'paid') {
                    updateData.riderPaymentStatus = 'collected';
                    try {
                        const riderRef = doc(db, 'admins', orderData.riderId.toLowerCase());
                        await updateDoc(riderRef, {
                            walletBalance: increment(orderData.total || 0)
                        });
                    } catch (err) {
                        console.error("[Wallet] Failed to increment rider wallet:", err);
                    }
                } else {
                    updateData.riderPaymentStatus = 'settled';
                }
            }

            await updateDoc(orderRef, updateData);

            if (orderData) {
                updateAnalyticsVault({ id: orderId, ...orderData, status: newStatus }, orderData.status, newStatus).catch(err => {
                    console.error("[Analytics] Vault update failed:", err);
                });
            }
        } catch (error) {
            console.error(error);
            alert("Failed to update status.");
        }
    };

    const handleUpdatePaymentStatus = async (orderId: string, newPaymentStatus: 'paid' | 'unpaid') => {
        try {
            const staffInfo = {
                uid: user?.uid || 'unknown',
                name: name || user?.displayName || user?.email?.split('@')[0] || 'Staff'
            };

            const order = orders.find(o => o.id === orderId);
            if (!order) return;

            const updateData: any = {
                paymentStatus: newPaymentStatus,
                updatedAt: serverTimestamp(),
                timeline: arrayUnion({
                    action: 'payment_status_change',
                    value: newPaymentStatus,
                    at: new Date().toISOString(),
                    user: {
                        uid: staffInfo.uid,
                        name: staffInfo.name,
                        email: user?.email || '',
                        role: 'dispatcher'
                    }
                })
            };

            if (newPaymentStatus === 'paid') {
                updateData.riderPaymentStatus = 'settled';
            }

            await updateDoc(doc(db, 'orders', orderId), updateData);

            // Wallet Allocation & Handover Logic
            if (user?.email) {
                const amount = Number(order.total || 0);
                const isPaid = newPaymentStatus === 'paid';

                let targetAdminEmail = user.email.toLowerCase();

                if (!isPaid) {
                    // Intelligent Reversal: Find who last marked it as paid
                    const lastPaidEntry = [...(order.timeline || [])]
                        .reverse()
                        .find((t: any) => t.action === 'payment_status_change' && t.value === 'paid');

                    if (lastPaidEntry?.user?.email) {
                        targetAdminEmail = lastPaidEntry.user.email.toLowerCase();
                    }
                }

                const adminRef = doc(db, 'admins', targetAdminEmail);

                // 1. Mark Admin's hand as carrying the cash (+ on Paid, - on Unpaid)
                await updateDoc(adminRef, {
                    walletBalance: increment(isPaid ? amount : -amount)
                });

                // 2. Clear Staff/Rider debt automatically (Handover)
                // If a rider exists and is NOT the admin doing the marking
                if (order.riderId && order.riderId.toLowerCase() !== targetAdminEmail) {
                    const riderRef = doc(db, 'admins', order.riderId.toLowerCase());
                    await updateDoc(riderRef, {
                        walletBalance: increment(isPaid ? -amount : amount)
                    });
                }
            }
        } catch (error) {
            console.error(error);
            alert("Failed to update payment.");
        }
    };

    const handleSettleCash = async (orderId: string) => {
        await handleUpdatePaymentStatus(orderId, 'paid');
    };

    const handleToggleItemServed = async (orderId: string, itemIdx: number) => {
        try {
            const order = orders.find(o => o.id === orderId);
            if (!order) return;

            const newItems = [...order.items];
            const item = newItems[itemIdx];
            const currentServed = item.servedQuantity || (item.isServed ? item.quantity : 0);
            const nextServed = currentServed < item.quantity ? currentServed + 1 : 0;
            const isNowServed = nextServed === item.quantity;

            newItems[itemIdx] = {
                ...item,
                isServed: isNowServed,
                servedQuantity: nextServed,
                servedAt: nextServed > 0 ? new Date() : null,
                servedBy: nextServed > 0 ? {
                    uid: user?.uid || 'unknown',
                    name: name || user?.displayName || user?.email?.split('@')[0] || 'Staff'
                } : null
            };

            const orderRef = doc(db, 'orders', orderId);
            const allServed = newItems.every((item: any) => item.isServed);

            const updateData: any = {
                items: newItems,
                updatedAt: serverTimestamp(),
                timeline: arrayUnion({
                    action: 'item_served_toggle',
                    at: new Date(),
                    user: { uid: user?.uid, name: name || user?.displayName },
                    note: `Item ${itemIdx + 1} marked as ${isNowServed ? 'served' : 'unserved'}`
                })
            };

            // If all items are served, we might want to auto-complete the order for dine-in
            if (allServed && order.deliveryMethod === 'dine_in') {
                updateData.status = 'completed';
                updateData.completedAt = serverTimestamp();
                updateData.completedBy = {
                    uid: user?.uid || 'unknown',
                    name: name || user?.displayName || user?.email?.split('@')[0] || 'Staff'
                };
            }

            await updateDoc(orderRef, updateData);
        } catch (error) {
            console.error("Failed to toggle item served:", error);
            alert("Action Failed");
        }
    };

    if (role !== 'superadmin' && role !== 'admin' && role !== 'manager' && role !== 'rider' && !permissions.includes('dispatch')) {
        return (
            <div className="flex items-center justify-center min-h-[60vh]">
                <div className="text-center">
                    <Lock className="size-16 text-gray-700 mb-4 mx-auto" />
                    <h2 className="text-xl font-black text-white uppercase tracking-widest">Access Denied</h2>
                </div>
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-8 pb-10 animate-in fade-in duration-700">
            {showHeader ? (
                <DispatchHeader
                    readyCount={stats.ready}
                    outForDeliveryCount={stats.outForDelivery}
                    soundEnabled={soundEnabled}
                    onToggleSound={() => {
                        const next = !soundEnabled;
                        setSoundEnabled(next);
                        localStorage.setItem('dispatch_sound_enabled', String(next));
                    }}
                    soundOnLimit={soundOnLimit}
                    onToggleLimitSound={() => {
                        const next = !soundOnLimit;
                        setSoundOnLimit(next);
                        localStorage.setItem('dispatch_sound_limit_enabled', String(next));
                    }}
                    onToggleHeader={() => {
                        setShowHeader(false);
                        localStorage.setItem('dispatch_header_visible', 'false');
                    }}
                    activeTab={activeTab}
                    onTabChange={setActiveTab}
                    showLedgerTab={true}
                />
            ) : (
                <div className="flex items-center justify-between p-3 bg-surface border border-border-subtle rounded-3xl animate-in slide-in-from-top-4 duration-500">
                    <div className="flex items-center gap-8 px-5">
                        <div className="flex items-center gap-3">
                            <span className="text-xl font-black text-text-main leading-none">{stats.ready}</span>
                            <span className="text-[9px] font-black uppercase tracking-widest text-text-muted">Ready</span>
                        </div>
                        <div className="flex items-center gap-3">
                            <span className="text-xl font-black text-blue-500 leading-none">{stats.outForDelivery}</span>
                            <span className="text-[9px] font-black uppercase tracking-widest text-blue-500/60">Dispatched</span>
                        </div>
                    </div>
                    <button
                        onClick={() => {
                            setShowHeader(true);
                            localStorage.setItem('dispatch_header_visible', 'true');
                        }}
                        className="flex items-center gap-2 px-6 py-3 bg-surface-light border border-border-subtle rounded-2xl text-[10px] font-black uppercase tracking-widest hover:text-primary transition-all cursor-pointer shadow-sm hover:shadow-primary/10"
                    >
                        <Eye size={16} />
                        Show Header
                    </button>
                </div>
            )}

            {loading ? (
                <div className="flex items-center justify-center py-32">
                    <div className="size-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div>
                </div>
            ) : activeTab === 'queue' ? (
                <DispatchGrid
                    orders={filteredOrders}
                    onUpdateStatus={handleUpdateStatus}
                    onToggleItemServed={handleToggleItemServed}
                    riders={riders}
                    ridersActiveCounts={ridersActiveCounts}
                    dispatchSettings={dispatchSettings}
                    currentRiderActiveCount={currentRiderActiveCount}
                    selectedIndex={selectedIndex}
                    searchQuery={searchQuery}
                />
            ) : (
                <RiderLedger
                    orders={ledgerOrders}
                    riders={ledgerRiders}
                    onSettle={handleSettleCash}
                />
            )}
        </div>
    );
}
