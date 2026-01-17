import { useState, useEffect, useMemo, useRef } from 'react';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import {
    collection,
    onSnapshot,
    query,
    doc,
    updateDoc,
    where,
    arrayUnion
} from 'firebase/firestore';
import { KitchenHeader } from '../components/kitchen/KitchenHeader';
import { KitchenSidebar } from '../components/kitchen/KitchenSidebar';
import { useConfig } from '../context/ConfigContext';
import { KitchenGrid } from '../components/kitchen/KitchenGrid';
import OrderReceipts from '../components/orders/OrderReceipts';
import { useThermalPrint } from '../hooks/useThermalPrint';
import { isPrinterActive } from '../utils/printer';
import { PrinterConnectionModal } from '../components/common/PrinterConnectionModal';
import { processOrderInventory } from '../utils/inventory_control';

export interface KitchenOrder {
    id: string;
    items: any[];
    status: 'pending' | 'cooking' | 'ready';
    createdAt: any;
    tableNumber?: string;
    deliveryMethod: string;
    contactInfo?: {
        fullName: string;
    };
    inventoryProcessed?: boolean;
    inventoryProcessedAt?: any;
}

export default function Kitchen() {
    const { user, role, categoryAccess } = useAuth();
    const { settings } = useConfig();
    const [orders, setOrders] = useState<KitchenOrder[]>([]);
    const [loading, setLoading] = useState(true);
    const [autoPrintEnabled, setAutoPrintEnabled] = useState(() => {
        return localStorage.getItem('kitchen_auto_print') === 'true';
    });
    const [soundEnabled, setSoundEnabled] = useState(() => {
        return localStorage.getItem('kitchen_sound_enabled') !== 'false'; // Default to true
    });
    const [isPrinterConnected, setIsPrinterConnected] = useState(isPrinterActive());
    const [isPrinterModalOpen, setIsPrinterModalOpen] = useState(false);
    const { printOrder, lastOrder, activePrintType } = useThermalPrint();

    // Persisted tracking of printed orders to survive refreshes
    const [printedOrders, setPrintedOrders] = useState<Record<string, boolean>>(() => {
        const saved = localStorage.getItem('kitchen_printed_orders');
        return saved ? JSON.parse(saved) : {};
    });

    // Immediate tracking to prevent race conditions during snapshot updates
    const processedIds = useRef<Set<string>>(new Set());

    // Initialize processedIds from state once
    useEffect(() => {
        Object.keys(printedOrders).forEach(id => processedIds.current.add(id));
    }, []);

    // Check printer status periodically
    useEffect(() => {
        const interval = setInterval(() => {
            setIsPrinterConnected(isPrinterActive());
        }, 2000);
        return () => clearInterval(interval);
    }, []);

    const handleConnectPrinter = async () => {
        setIsPrinterModalOpen(true);
    };

    useEffect(() => {
        setLoading(true);
        const q = query(
            collection(db, 'orders'),
            where('status', 'in', ['pending', 'cooking'])
        );

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const ordersData = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            })) as KitchenOrder[];

            // In-memory sort
            ordersData.sort((a, b) => {
                const timeA = a.createdAt?.seconds || 0;
                const timeB = b.createdAt?.seconds || 0;
                return timeA - timeB;
            });

            // 1. Detect and Handle New Arrivals
            const currentIds = new Set(ordersData.map(o => o.id));
            const newOrdersToProcess = ordersData.filter(o => !processedIds.current.has(o.id));

            if (newOrdersToProcess.length > 0) {
                // Mark as processed IMMEDIATELY to prevent double-processing from fast snapshots
                newOrdersToProcess.forEach(o => processedIds.current.add(o.id));

                // Side Effects: Sound & Print
                if (soundEnabled) {
                    const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
                    audio.play().catch(e => console.log('Audio playback blocked or failed:', e));
                }

                if (autoPrintEnabled) {
                    newOrdersToProcess.forEach(order => {
                        printOrder(order, 'kot');
                    });
                }

                // Update state & persistence
                setPrintedOrders(prev => {
                    const next = { ...prev };
                    newOrdersToProcess.forEach(o => {
                        next[o.id] = autoPrintEnabled;
                    });

                    // Cleanup: Remove orders that left the kitchen
                    Object.keys(next).forEach(id => {
                        if (!currentIds.has(id)) {
                            delete next[id];
                            processedIds.current.delete(id);
                        }
                    });

                    localStorage.setItem('kitchen_printed_orders', JSON.stringify(next));
                    return next;
                });
            } else {
                // Regular cleanup even if no new orders (e.g. an order was cancelled)
                setPrintedOrders(prev => {
                    let changed = false;
                    const next = { ...prev };
                    Object.keys(next).forEach(id => {
                        if (!currentIds.has(id)) {
                            delete next[id];
                            processedIds.current.delete(id);
                            changed = true;
                        }
                    });
                    if (changed) {
                        localStorage.setItem('kitchen_printed_orders', JSON.stringify(next));
                        return next;
                    }
                    return prev;
                });
            }

            setOrders(ordersData);
            setLoading(false);
        }, (err) => {
            console.error("Kitchen listener error:", err);
            alert("Kitchen System Offline. Check index or permissions: " + err.message);
        });

        return () => unsubscribe();
    }, []);

    const updateStatus = async (orderId: string, newStatus: string) => {
        try {
            const staffInfo = {
                uid: user?.uid || 'unknown',
                name: user?.displayName || user?.email?.split('@')[0] || 'Kitchen Staff',
                at: new Date()
            };

            const orderRef = doc(db, 'orders', orderId);
            const updateData: any = {
                status: newStatus,
                updatedAt: new Date(),
                timeline: arrayUnion({
                    status: newStatus,
                    at: new Date(),
                    user: { uid: staffInfo.uid, name: staffInfo.name }
                })
            };

            if (newStatus === 'cooking') updateData.cookingBy = staffInfo;
            if (newStatus === 'ready') updateData.readyBy = staffInfo;

            // Trigger Inventory Deduction only on COMPLETE
            const currentOrder = orders.find(o => o.id === orderId);
            if (newStatus === 'completed' && currentOrder && !currentOrder.inventoryProcessed) {
                // Run in background, don't await to keep UI fast
                processOrderInventory(currentOrder).catch(err => {
                    console.error("[Inventory] Background deduction failed:", err);
                });
            }

            await updateDoc(orderRef, updateData);
        } catch (err: any) {
            console.error("Failed to update status:", err);
            alert("Action Failed: " + err.message);
        }
    };

    const toggleItemReady = async (orderId: string, itemIdx: number) => {
        try {
            const order = orders.find((o: KitchenOrder) => o.id === orderId);
            if (!order) return;

            const newItems = [...order.items];
            newItems[itemIdx] = {
                ...newItems[itemIdx],
                isReady: !newItems[itemIdx].isReady,
                readyAt: !newItems[itemIdx].isReady ? new Date() : null,
                readyBy: !newItems[itemIdx].isReady ? {
                    uid: user?.uid || 'unknown',
                    name: user?.displayName || user?.email?.split('@')[0] || 'Kitchen Staff'
                } : null
            };

            const orderRef = doc(db, 'orders', orderId);
            const allReady = newItems.every((item: any) => item.isReady);

            const staffInfo = {
                uid: user?.uid || 'unknown',
                name: user?.displayName || user?.email?.split('@')[0] || 'Kitchen Staff',
                at: new Date()
            };

            const updateData: any = {
                items: newItems,
                status: allReady ? 'ready' : (order.status === 'pending' ? 'cooking' : order.status),
                updatedAt: new Date(),
                timeline: arrayUnion({
                    status: allReady ? 'ready' : (order.status === 'pending' ? 'cooking' : order.status),
                    at: new Date(),
                    user: { uid: staffInfo.uid, name: staffInfo.name },
                    note: `Item ${itemIdx + 1} marked as ${!newItems[itemIdx].isReady ? 'pending' : 'ready'}`
                })
            };

            if (allReady) updateData.readyBy = staffInfo;
            if (!allReady && order.status === 'pending') updateData.cookingBy = staffInfo;

            // Trigger Inventory Deduction only when ALL items are ready
            if (allReady && !order.inventoryProcessed) {
                processOrderInventory(order).catch(err => {
                    console.error("[Inventory] Background deduction failed:", err);
                });
            }

            await updateDoc(orderRef, updateData);
        } catch (err: any) {
            console.error("Failed to toggle item ready:", err);
            alert("Action Failed: " + err.message);
        }
    };

    const handleFinishAction = async (orderId: string) => {
        try {
            const masterOrder = orders.find((o: KitchenOrder) => o.id === orderId);
            if (!masterOrder) return;

            const staffInfo = {
                uid: user?.uid || 'unknown',
                name: user?.displayName || user?.email?.split('@')[0] || 'Kitchen Staff',
                at: new Date()
            };

            const hasFullAccess = role === 'superadmin' || !categoryAccess || categoryAccess.length === 0;
            const newItems = masterOrder.items.map((item: any) => {
                if (hasFullAccess || !item.category || categoryAccess.includes(item.category)) {
                    if (!item.isReady) {
                        return {
                            ...item,
                            isReady: true,
                            readyAt: new Date(),
                            readyBy: { uid: staffInfo.uid, name: staffInfo.name }
                        };
                    }
                }
                return item;
            });

            const allReady = newItems.every((item: any) => item.isReady);

            const orderRef = doc(db, 'orders', orderId);
            const updateData: any = {
                items: newItems,
                status: allReady ? 'ready' : masterOrder.status,
                updatedAt: new Date(),
                timeline: arrayUnion({
                    status: allReady ? 'ready' : masterOrder.status,
                    at: new Date(),
                    user: { uid: staffInfo.uid, name: staffInfo.name },
                    note: 'All items marked as ready (Bulk Action)'
                })
            };

            if (allReady) updateData.readyBy = staffInfo;

            // Trigger Inventory Deduction
            if (allReady && !masterOrder.inventoryProcessed) {
                processOrderInventory(masterOrder).catch(err => {
                    console.error("[Inventory] Background deduction failed:", err);
                });
            }

            await updateDoc(orderRef, updateData);
        } catch (err: any) {
            console.error("Failed to finish items:", err);
            alert("Action Failed: " + err.message);
        }
    };

    // Filtered orders based on staff category access
    const visibleOrders = useMemo(() => {
        if (role === 'superadmin' || !categoryAccess || categoryAccess.length === 0) return orders;

        return (orders.map((order: KitchenOrder) => {
            const filteredItems = order.items.filter((item: any) =>
                !item.category || categoryAccess.includes(item.category)
            );
            if (filteredItems.length === 0) return null;
            return {
                ...order,
                items: filteredItems.map(item => {
                    const originalIndex = order.items.findIndex((i: any) => i === item);
                    return { ...item, _originalIndex: originalIndex };
                }),
                _originalItemsCount: order.items.length
            };
        }).filter(Boolean) as KitchenOrder[]);
    }, [orders, role, categoryAccess]);

    const productionSummary = useMemo(() => {
        const summary: Record<string, { title: string, quantity: number }> = {};
        visibleOrders.forEach(order => {
            order.items.forEach((item: any) => {
                if (item.isReady) return;
                const key = item.id || item.title;
                if (!summary[key]) {
                    summary[key] = { title: item.title, quantity: 0 };
                }
                summary[key].quantity += (item.quantity || 1);
            });
        });
        return Object.values(summary).sort((a, b) => b.quantity - a.quantity);
    }, [visibleOrders]);

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center h-[70vh] gap-4">
                <div className="size-16 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
                <p className="text-gray-500 font-black uppercase tracking-[0.3em] animate-pulse">Initializing Kitchen Matrix...</p>
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-8 pb-20 animate-in fade-in duration-700">
            <KitchenHeader
                orderCount={orders.length}
                pendingCount={orders.filter(o => o.status === 'pending').length}
                onConnectPrinter={handleConnectPrinter}
                isPrinterConnected={isPrinterConnected}
            />

            <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
                <KitchenSidebar productionSummary={productionSummary} />

                <KitchenGrid
                    orders={visibleOrders}
                    onUpdateStatus={updateStatus}
                    onToggleItemReady={toggleItemReady}
                    onFinishAction={handleFinishAction}
                    printedOrders={printedOrders}
                />
            </div>

            {/* Hidden Print Template */}
            <OrderReceipts order={lastOrder} settings={settings} printType={activePrintType} />

            <PrinterConnectionModal
                isOpen={isPrinterModalOpen}
                onClose={() => {
                    setIsPrinterModalOpen(false);
                    setIsPrinterConnected(isPrinterActive());
                }}
                soundEnabled={soundEnabled}
                onToggleSound={() => {
                    const newValue = !soundEnabled;
                    setSoundEnabled(newValue);
                    localStorage.setItem('kitchen_sound_enabled', String(newValue));
                }}
                autoPrintEnabled={autoPrintEnabled}
                onToggleAutoPrint={() => {
                    const newValue = !autoPrintEnabled;
                    setAutoPrintEnabled(newValue);
                    localStorage.setItem('kitchen_auto_print', String(newValue));
                }}
                title="Kitchen Matrix"
            />
        </div>
    );
}
