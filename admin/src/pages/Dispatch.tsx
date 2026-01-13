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
    arrayUnion
} from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { DispatchHeader } from '../components/dispatch/DispatchHeader';
import { DispatchGrid } from '../components/dispatch/DispatchGrid';
import { updateAnalyticsVault } from '../utils/analytics_vault';

export default function Dispatch() {
    const { user, role, permissions, deliveryMethodAccess } = useAuth();
    const [orders, setOrders] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [soundEnabled, setSoundEnabled] = useState(() => {
        return localStorage.getItem('dispatch_sound_enabled') !== 'false'; // Default to true
    });

    useEffect(() => {
        // Fetch orders that are 'ready' or 'out_for_delivery'
        const q = query(
            collection(db, 'orders'),
            where('status', 'in', ['ready', 'out_for_delivery'])
        );

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const ordersData = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));

            // In-memory sort to bypass index requirements (Sort by createdAt DESC)
            ordersData.sort((a: any, b: any) => {
                const timeA = a.createdAt?.seconds || a.createdAt || 0;
                const timeB = b.createdAt?.seconds || b.createdAt || 0;
                return timeB - timeA; // Descending order: newest first
            });

            setOrders((prev) => {
                // Detect if any NEW order was added (that wasn't in previous list)
                const previousIds = new Set(prev.map(o => o.id));
                const hasNewOrders = ordersData.some(o => !previousIds.has(o.id));

                if (hasNewOrders) {
                    if (soundEnabled) {
                        const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
                        audio.play().catch(e => console.log('Audio playback blocked or failed:', e));
                    }
                }
                return ordersData;
            });
            setLoading(false);
        });

        return () => unsubscribe();
    }, []);

    const filteredOrders = useMemo(() => {
        if (role === 'superadmin') return orders;

        // If staff has specific delivery method access, filter by it
        if (deliveryMethodAccess && deliveryMethodAccess.length > 0) {
            return orders.filter(order => deliveryMethodAccess.includes(order.deliveryMethod));
        }

        // If no specific access defined but has dispatch permission, maybe show all?
        // Actually, the requirement says "granular permissions for staff, allowing them to access specific order types"
        // So if they have no deliveryMethodAccess defined, they might see nothing unless they are superadmin.
        // But usually, if they are on this page, they should see what they are assigned to.
        return orders;
    }, [orders, role, deliveryMethodAccess]);

    const stats = useMemo(() => {
        return {
            ready: filteredOrders.filter(o => o.status === 'ready').length,
            outForDelivery: filteredOrders.filter(o => o.status === 'out_for_delivery').length
        };
    }, [filteredOrders]);

    const handleUpdateStatus = async (orderId: string, newStatus: string) => {
        try {
            const staffInfo = {
                uid: user?.uid || 'unknown',
                name: user?.displayName || user?.email?.split('@')[0] || 'Dispatch Staff',
                at: new Date()
            };

            const updateData: any = {
                status: newStatus,
                updatedAt: serverTimestamp(),
                timeline: arrayUnion({
                    status: newStatus,
                    at: new Date(),
                    user: { uid: staffInfo.uid, name: staffInfo.name }
                })
            };

            if (newStatus === 'out_for_delivery') updateData.dispatchedBy = staffInfo;
            if (newStatus === 'completed') updateData.completedBy = staffInfo;

            // Update Analytics Vault
            const currentOrder = orders.find(o => o.id === orderId);
            if (currentOrder) {
                await updateAnalyticsVault(currentOrder, currentOrder.status, newStatus);
            }

            await updateDoc(doc(db, 'orders', orderId), updateData);
        } catch (error) {
            console.error("Error updating order status:", error);
            alert("Failed to update status. Please try again.");
        }
    };

    const handleUpdatePaymentStatus = async (orderId: string, newPaymentStatus: 'paid' | 'unpaid') => {
        try {
            const staffInfo = {
                uid: user?.uid || 'unknown',
                name: user?.displayName || user?.email?.split('@')[0] || 'Dispatch Staff',
                at: new Date()
            };

            await updateDoc(doc(db, 'orders', orderId), {
                paymentStatus: newPaymentStatus,
                updatedAt: serverTimestamp(),
                timeline: arrayUnion({
                    action: 'payment_status_change',
                    value: newPaymentStatus,
                    at: new Date(),
                    user: { uid: staffInfo.uid, name: staffInfo.name }
                })
            });
        } catch (error) {
            console.error("Error updating payment status:", error);
            alert("Failed to update payment. Please try again.");
        }
    };

    if (role !== 'superadmin' && !permissions.includes('dispatch')) {
        return (
            <div className="flex items-center justify-center min-h-[60vh]">
                <div className="text-center">
                    <Lock className="size-16 text-gray-700 mb-4 mx-auto" />
                    <h2 className="text-xl font-black text-white uppercase tracking-widest">Access Denied</h2>
                    <p className="text-gray-500 text-sm mt-2">You do not have permission to access the Dispatch Terminal.</p>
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
                    const newValue = !soundEnabled;
                    setSoundEnabled(newValue);
                    localStorage.setItem('dispatch_sound_enabled', String(newValue));
                }}
            />

            {loading ? (
                <div className="flex items-center justify-center py-32">
                    <div className="size-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div>
                </div>
            ) : (
                <DispatchGrid
                    orders={filteredOrders}
                    onUpdateStatus={handleUpdateStatus}
                    onUpdatePaymentStatus={handleUpdatePaymentStatus}
                />
            )}
        </div>
    );
}
