import { useState, useEffect, useMemo } from 'react';
import { Lock } from 'lucide-react';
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
    or
} from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { DispatchHeader } from '../components/dispatch/DispatchHeader';
import { DispatchGrid } from '../components/dispatch/DispatchGrid';
import { RiderLedger } from '../components/dispatch/RiderLedger';
import { updateAnalyticsVault } from '../utils/analytics_vault';

export default function Dispatch() {
    const { user, role, permissions, deliveryMethodAccess, name } = useAuth();
    const [orders, setOrders] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [soundEnabled, setSoundEnabled] = useState(() => {
        return localStorage.getItem('dispatch_sound_enabled') !== 'false';
    });
    const [dispatchSettings, setDispatchSettings] = useState<any>(null);
    const [riders, setRiders] = useState<any[]>([]);
    const [activeTab, setActiveTab] = useState<'queue' | 'ledger'>('queue');

    useEffect(() => {
        // Fetch orders for queue OR ledger
        // status in [ready, out_for_delivery] OR riderPaymentStatus == 'collected'
        const q = query(
            collection(db, 'orders'),
            or(
                // Orders actively in the queue (Ready or Out for Delivery)
                where('status', 'in', ['ready', 'out_for_delivery']),
                // Orders where rider has collected cash but not yet deposited
                where('riderPaymentStatus', 'in', ['pending', 'collected'])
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
                const previousIds = new Set(prev.map(o => o.id));
                const hasNewOrders = ordersData.some((o: any) =>
                    !previousIds.has(o.id) && (o.status === 'ready' || o.status === 'out_for_delivery')
                );

                if (hasNewOrders && soundEnabled) {
                    const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
                    audio.play().catch(e => console.log('Audio playback blocked:', e));
                }
                return ordersData;
            });
            setLoading(false);
        });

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

        const fetchRiders = () => {
            // Fetch both riders and staff/waiters for assignment
            const qRiders = query(
                collection(db, 'admins'),
                where('role', 'in', ['rider', 'staff', 'waiter'])
            );
            return onSnapshot(qRiders, (snapshot) => {
                const ridersData = snapshot.docs.map(doc => ({
                    id: doc.id,
                    uid: doc.id,
                    ...doc.data()
                }));
                setRiders(ridersData);
            });
        };

        fetchDispatchSettings();
        const unsubscribeRiders = fetchRiders();

        return () => {
            unsubscribe();
            unsubscribeRiders();
        };
    }, [soundEnabled]);

    const filteredOrders = useMemo(() => {
        const queueOrders = orders.filter(o => o.status === 'ready' || o.status === 'out_for_delivery');

        // Admins and Managers see everything in the queue
        if (role === 'superadmin' || role === 'manager') return queueOrders;

        // Staff/Riders level filtering - STRICT ISOLATION
        const myEmail = user?.email;
        const myUid = user?.uid;

        return queueOrders.filter(order => {
            // 1. If explicitly assigned to ME (Check both Email and UID for safety)
            const isAssignedToMe = (myEmail && order.riderId === myEmail) || (myUid && order.riderId === myUid);
            if (isAssignedToMe) return true;

            // 2. Unassigned 'ready' orders (Global Queue - available for anyone to claim)
            if (order.status === 'ready' && !order.riderId) {
                const hasMethodAccess = !deliveryMethodAccess ||
                    deliveryMethodAccess.length === 0 ||
                    deliveryMethodAccess.includes(order.deliveryMethod);

                if (hasMethodAccess && dispatchSettings?.assignmentMode === 'rider') {
                    return true;
                }
            }

            return false;
        });
    }, [orders, role, user?.email, user?.uid, deliveryMethodAccess, dispatchSettings]);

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

        return orders.filter(o => {
            const hasDebt = o.riderPaymentStatus === 'collected' || o.riderPaymentStatus === 'pending';
            if (!hasDebt) return false;

            // Admin/Manager see all debt
            if (role === 'superadmin' || role === 'manager') return true;

            // Staff see their own debt (Match by UID or Email)
            const isMyDebt = (myUid && o.riderId === myUid) || (myEmail && o.riderId === myEmail);
            return isMyDebt;
        });
    }, [orders, role, user]);

    const ledgerRiders = useMemo(() => {
        if (role === 'superadmin' || role === 'manager') return riders;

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
            const currentOrder = orders.find(o => o.id === orderId);
            if (!currentOrder) return;

            if (role === 'rider' && newStatus === 'out_for_delivery') {
                const activeDeliveries = ridersActiveCounts[user?.uid || ''] || 0;
                const limit = dispatchSettings?.maxActiveOrders || 3;
                if (activeDeliveries >= limit) {
                    alert(`Limit reached! You can only have ${limit} active deliveries at a time.`);
                    return;
                }
            }

            const staffInfo = {
                uid: user?.uid || 'unknown',
                name: user?.displayName || user?.email?.split('@')[0] || 'Staff',
                at: new Date()
            };

            const updateData: any = {
                status: newStatus,
                updatedAt: serverTimestamp(),
                timeline: arrayUnion({
                    status: newStatus,
                    at: new Date(),
                    user: staffInfo
                })
            };

            if (newStatus === 'out_for_delivery') {
                updateData.dispatchedBy = staffInfo;
                if (assignedRider) {
                    // Admin assignment: riderId is the rider email (from riders list)
                    updateData.riderId = assignedRider.uid || assignedRider.id;
                    updateData.riderName = assignedRider.displayName || assignedRider.name || assignedRider.email;
                } else {
                    // Manual claim: Use user email as the primary key for identification
                    updateData.riderId = user?.email || staffInfo.uid;
                    updateData.riderName = name || staffInfo.name;
                }
                updateData.pickedAt = serverTimestamp();
                updateData.riderPaymentStatus = 'pending';
            }

            if (newStatus === 'completed') {
                updateData.completedAt = serverTimestamp();
                updateData.completedBy = staffInfo;

                // Simple Logic: If there is an assigned rider and order is unpaid, it's a debt to the restaurant
                if (currentOrder.riderId && currentOrder.paymentStatus !== 'paid') {
                    updateData.riderPaymentStatus = 'collected';
                } else {
                    updateData.riderPaymentStatus = 'settled';
                }
            }

            if (currentOrder) {
                await updateAnalyticsVault(currentOrder, currentOrder.status, newStatus);
            }

            await updateDoc(doc(db, 'orders', orderId), updateData);
        } catch (error) {
            console.error(error);
            alert("Failed to update status.");
        }
    };

    const handleUpdatePaymentStatus = async (orderId: string, newPaymentStatus: 'paid' | 'unpaid') => {
        try {
            const staffInfo = {
                uid: user?.uid || 'unknown',
                name: user?.displayName || user?.email?.split('@')[0] || 'Staff'
            };

            const updateData: any = {
                paymentStatus: newPaymentStatus,
                updatedAt: serverTimestamp(),
                timeline: arrayUnion({
                    action: 'payment_status_change',
                    at: new Date(),
                    user: staffInfo,
                    value: newPaymentStatus
                })
            };

            if (newPaymentStatus === 'paid') {
                updateData.riderPaymentStatus = 'settled';
            }

            await updateDoc(doc(db, 'orders', orderId), updateData);
        } catch (error) {
            console.error(error);
            alert("Failed to update payment.");
        }
    };

    const handleSettleCash = async (orderId: string) => {
        await handleUpdatePaymentStatus(orderId, 'paid');
    };

    if (role !== 'superadmin' && role !== 'manager' && role !== 'rider' && !permissions.includes('dispatch')) {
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
            <DispatchHeader
                readyCount={stats.ready}
                outForDeliveryCount={stats.outForDelivery}
                soundEnabled={soundEnabled}
                onToggleSound={() => {
                    const next = !soundEnabled;
                    setSoundEnabled(next);
                    localStorage.setItem('dispatch_sound_enabled', String(next));
                }}
                activeTab={activeTab}
                onTabChange={setActiveTab}
                showLedgerTab={true}
            />

            {loading ? (
                <div className="flex items-center justify-center py-32">
                    <div className="size-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div>
                </div>
            ) : activeTab === 'queue' ? (
                <DispatchGrid
                    orders={filteredOrders}
                    onUpdateStatus={handleUpdateStatus}
                    onUpdatePaymentStatus={handleUpdatePaymentStatus}
                    riders={riders}
                    dispatchSettings={dispatchSettings}
                    currentRiderActiveCount={currentRiderActiveCount}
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
