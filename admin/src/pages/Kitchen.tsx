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
import { Eye } from 'lucide-react';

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
    const { user, role, categoryAccess, name } = useAuth();
    const { settings, features, receiptSettings } = useConfig();
    const { searchQuery } = useSearch();
    const [orders, setOrders] = useState<KitchenOrder[]>([]);
    const [sections, setSections] = useState<any[]>([]);
    const [selectedSectionId, setSelectedSectionId] = useState<string | null>(() => {
        return localStorage.getItem('kitchen_selected_section_id');
    });
    const [loading, setLoading] = useState(true);
    const [isCalibrating, setIsCalibrating] = useState(false);
    const [autoPrintEnabled, setAutoPrintEnabled] = useState(() => {
        return localStorage.getItem('kitchen_auto_print') === 'true';
    });
    const [soundEnabled, setSoundEnabled] = useState(() => {
        return localStorage.getItem('kitchen_sound_enabled') !== 'false'; // Default to true
    });
    const [isPrinterConnected, setIsPrinterConnected] = useState(isPrinterActive());
    const [isPrinterModalOpen, setIsPrinterModalOpen] = useState(false);
    const [showSummary, setShowSummary] = useState(() => {
        return localStorage.getItem('kitchen_show_summary') !== 'false'; // Default to true
    });
    const [showHeader, setShowHeader] = useState(() => {
        return localStorage.getItem('kitchen_show_header') !== 'false'; // Default to true
    });
    const [ghostOrders, setGhostOrders] = useState<KitchenOrder[]>([]);
    const [selectedIndex, setSelectedIndex] = useState(0);
    const { printOrder, lastOrder, activePrintType, isPrinting } = useThermalPrint();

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
        const buildQuery = () => {
            let activeCategories: string[] = [];
            if (selectedSectionId && sections.length > 0) {
                const section = sections.find(s => s.id === selectedSectionId);
                if (section) activeCategories = section.categories || [];
            }

            let baseQuery = query(
                collection(db, 'orders'),
                where('status', 'in', ['pending', 'cooking'])
            );

            // Optimization: Filter by categories at query level if possible
            // Firestore limit is 10 for array-contains-any
            if (activeCategories.length > 0 && activeCategories.length <= 10) {
                baseQuery = query(baseQuery, where('categories', 'array-contains-any', activeCategories));
            }

            return baseQuery;
        };

        const q = buildQuery();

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

            setOrders(ordersData);
            setLoading(false);

            // Process New Orders for Audio/Print
            const newOrdersToProcess = ordersData.filter(o => !processedIds.current.has(o.id));

            if (newOrdersToProcess.length > 0) {
                // Determine which new orders actually belong to THIS section
                const sectionItems = (order: KitchenOrder) => {
                    let activeCategories = categoryAccess || [];
                    if (selectedSectionId && sections.length > 0) {
                        const section = sections.find(s => s.id === selectedSectionId);
                        if (section) activeCategories = section.categories || [];
                    }

                    const isMasterView = !selectedSectionId;
                    const hasFullAccess = (role === 'superadmin' && isMasterView) || (!selectedSectionId && activeCategories.length === 0);

                    if (hasFullAccess) return order.items;
                    return order.items.filter(item => !item.category || activeCategories.includes(item.category));
                };

                const now = Date.now();
                const PRE_ORDER_THRESHOLD = 5 * 60 * 1000; // 5 minutes

                // Re-read current printed orders from localStorage for best cross-tab accuracy
                const currentlyPrinted = JSON.parse(localStorage.getItem('kitchen_printed_orders') || '{}');

                const relevantNewOrders = newOrdersToProcess.filter(o => {
                    // 1. Must have items for this section
                    if (sectionItems(o).length === 0) return false;

                    // 2. Must not have been printed in THIS browser session (or other tabs)
                    if (currentlyPrinted[o.id] || printedOrders[o.id]) return false;

                    // 3. Must be "fresh" (created in the last 5 minutes)
                    const createdAt = o.createdAt?.seconds ? o.createdAt.seconds * 1000 : new Date(o.createdAt).getTime();
                    const isFresh = (now - createdAt) < PRE_ORDER_THRESHOLD;

                    return isFresh;
                });

                // Mark as processed IMMEDIATELY
                newOrdersToProcess.forEach(o => processedIds.current.add(o.id));

                // Side Effects: Sound & Print (Only for relevant orders)
                if (soundEnabled && relevantNewOrders.length > 0) {
                    const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
                    audio.play().catch(e => console.log('Audio playback blocked or failed:', e));
                }

                if (autoPrintEnabled && relevantNewOrders.length > 0) {
                    relevantNewOrders.forEach(order => {
                        printOrder(order, 'kot');
                    });
                }

                // Update printed orders state
                setPrintedOrders(prev => {
                    const next = { ...prev };
                    relevantNewOrders.forEach(o => {
                        next[o.id] = true;
                    });
                    localStorage.setItem('kitchen_printed_orders', JSON.stringify(next));
                    return next;
                });
            }

            // Regular cleanup for processedIds
            const currentIds = new Set(ordersData.map(o => o.id));
            processedIds.current.forEach(id => {
                if (!currentIds.has(id)) {
                    processedIds.current.delete(id);
                }
            });
        }, (error) => {
            console.error("Orders listener error:", error);
            setLoading(false);
        });

        return () => unsubscribe();
    }, [selectedSectionId, sections, role, categoryAccess, soundEnabled, autoPrintEnabled, printedOrders]);

    // Listen to sections
    useEffect(() => {
        if (!features.kitchenSections) return;

        const q = query(collection(db, 'kitchen_sections'), orderBy('order', 'asc'));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            setSections(data);
        });

        return () => unsubscribe();
    }, [features.kitchenSections]);

    const activeCategories = useMemo(() => {
        let cats = categoryAccess || [];
        if (selectedSectionId && sections.length > 0) {
            const section = sections.find(s => s.id === selectedSectionId);
            if (section) cats = section.categories || [];
        }
        return cats;
    }, [categoryAccess, selectedSectionId, sections]);

    const handleSelectSection = (id: string | null) => {
        setSelectedSectionId(id);
        if (id) {
            localStorage.setItem('kitchen_selected_section_id', id);
        } else {
            localStorage.removeItem('kitchen_selected_section_id');
        }
    };

    const activeTargetTime = useMemo(() => {
        if (selectedSectionId && sections.length > 0) {
            const section = sections.find(s => s.id === selectedSectionId);
            if (section) return section.targetPrepTime || 15;
        }
        return 15; // Default master view time
    }, [selectedSectionId, sections]);

    const updateStatus = async (orderId: string, newStatus: string) => {
        const currentOrder = orders.find(o => o.id === orderId);
        if (!currentOrder) return;

        try {
            const staffInfo = {
                uid: user?.uid || 'unknown',
                name: name || user?.displayName || user?.email?.split('@')[0] || 'Kitchen Staff',
                at: new Date()
            };

            const orderRef = doc(db, 'orders', orderId);

            // Project the new state immediately
            const isReadyNow = newStatus === 'ready' || newStatus === 'completed';
            let projectedItems = [...currentOrder.items];
            if (isReadyNow) {
                projectedItems = projectedItems.map(item => ({
                    ...item,
                    isReady: true,
                    readyAt: new Date(),
                    readyBy: staffInfo
                }));
            }

            // ADD TO GHOSTS BEFORE NETWORK CALL TO PREVENT DISAPPEARING
            if (isReadyNow) {
                setGhostOrders(prev => [...prev, { ...currentOrder, status: 'ready', items: projectedItems } as KitchenOrder]);
            }

            const updateData: any = {
                items: projectedItems,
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
                        role: 'chef'
                    }
                })
            };

            if (isReadyNow) updateData.readyBy = staffInfo;
            if (newStatus === 'cooking') updateData.cookingBy = staffInfo;

            // Trigger Inventory Deduction only on COMPLETE
            const hasPendingInventory = projectedItems.some((i: any) => !i.inventoryDeducted);
            if (newStatus === 'completed' && hasPendingInventory) {
                processOrderInventory(currentOrder).catch(err => {
                    console.error("[Inventory] Background deduction failed:", err);
                });
            }

            // PERFORM SYNC
            await updateDoc(orderRef, updateData);

            // CLEAR GHOST AFTER SUCCESS
            if (isReadyNow) {
                setTimeout(() => {
                    setGhostOrders(prev => prev.filter(o => o.id !== orderId));
                }, 1500);
            }
        } catch (err: any) {
            setGhostOrders(prev => prev.filter(o => o.id !== orderId));
            console.error("Failed to update status:", err);
            alert("Action Failed: " + err.message);
        }
    };

    const toggleItemReady = async (orderId: string, itemIdx: number) => {
        const order = orders.find((o: KitchenOrder) => o.id === orderId);
        if (!order) return;

        try {
            const staffInfo = {
                uid: user?.uid || 'unknown',
                name: name || user?.displayName || user?.email?.split('@')[0] || 'Kitchen Staff',
                at: new Date()
            };

            const newItems = [...order.items];
            newItems[itemIdx] = {
                ...newItems[itemIdx],
                isReady: !newItems[itemIdx].isReady,
                readyQuantity: !newItems[itemIdx].isReady ? newItems[itemIdx].quantity : 0, // Set readyQuantity to total quantity when marking as ready
                readyAt: !newItems[itemIdx].isReady ? new Date() : null,
                readyBy: !newItems[itemIdx].isReady ? {
                    uid: staffInfo.uid,
                    name: staffInfo.name
                } : null
            };

            const allReady = newItems.every((item: any) => item.isReady);

            const isAutoDispatched = allReady && order.riderId;
            const finalStatus = isAutoDispatched ? 'out_for_delivery' : (allReady ? 'ready' : (order.status === 'pending' ? 'cooking' : order.status));

            // PROJECT AND GHOST BEFORE NETWORK CALL IF BECOMING READY
            if (allReady) {
                setGhostOrders(prev => [...prev, { ...order, status: finalStatus, items: newItems } as KitchenOrder]);
            }

            const orderRef = doc(db, 'orders', orderId);
            const updateData: any = {
                items: newItems,
                status: finalStatus,
                updatedAt: serverTimestamp(),
                timeline: arrayUnion({
                    status: finalStatus,
                    at: new Date(),
                    user: { uid: staffInfo.uid, name: staffInfo.name },
                    note: isAutoDispatched
                        ? 'Order items ready & auto-dispatched to assigned staff'
                        : `Item ${itemIdx + 1} marked as ${!newItems[itemIdx].isReady ? 'pending' : 'ready'}`
                })
            };

            if (isAutoDispatched) {
                updateData.dispatchedBy = staffInfo;
                updateData.pickedAt = serverTimestamp();
                updateData.riderPaymentStatus = order.paymentStatus === 'paid' ? 'settled' : 'pending';
            }

            if (allReady) updateData.readyBy = staffInfo;
            if (!allReady && order.status === 'pending') updateData.cookingBy = staffInfo;

            if (allReady && newItems.some((i: any) => !i.inventoryDeducted)) {
                processOrderInventory({ ...order, items: newItems } as any).catch(err => {
                    console.error("[Inventory] Background deduction failed:", err);
                });
            }

            // WAIT FOR FIREBASE RESPONSE
            await updateDoc(orderRef, updateData);

            // DISMISS AFTER SUCCESS + DELAY
            if (allReady) {
                setTimeout(() => {
                    setGhostOrders(prev => prev.filter(o => o.id !== orderId));
                }, 1500);
            }
        } catch (err: any) {
            setGhostOrders(prev => prev.filter(o => o.id !== orderId));
            console.error("Failed to toggle item ready:", err);
            alert("Action Failed: " + err.message);
        }
    };

    const handleFinishAction = async (orderId: string) => {
        const orderData = orders.find(o => o.id === orderId);
        if (!orderData) return;

        try {
            const staffInfo = {
                uid: user?.uid || 'unknown',
                name: name || user?.displayName || user?.email?.split('@')[0] || 'Kitchen Staff',
                at: new Date()
            };

            const currentItems = orderData.items || [];
            const newItems = currentItems.map((item: any) => {
                const itemCategory = item.category || '';
                const belongsToThisSection = activeCategories.length === 0 || activeCategories.includes(itemCategory);
                if (belongsToThisSection) {
                    return {
                        ...item,
                        isReady: true,
                        readyQuantity: item.quantity, // Set readyQuantity to total quantity when marking as ready
                        readyAt: item.readyAt || new Date(),
                        readyBy: item.readyBy || staffInfo
                    };
                }
                return item;
            });

            const isFinishedGlobally = newItems.every((item: any) => item.isReady);

            const isAutoDispatched = isFinishedGlobally && orderData.riderId;
            const finalStatus = isAutoDispatched ? 'out_for_delivery' : (isFinishedGlobally ? 'ready' : 'cooking');

            // PROJECT AND GHOST BEFORE NETWORK CALL IF BECOMING READY
            if (isFinishedGlobally) {
                setGhostOrders(prev => [...prev, { ...orderData, status: finalStatus, items: newItems } as KitchenOrder]);
            }

            const orderRef = doc(db, 'orders', orderId);
            const updateData: any = {
                items: newItems,
                status: finalStatus,
                updatedAt: serverTimestamp(),
                timeline: arrayUnion({
                    action: 'section_finish',
                    status: finalStatus,
                    at: new Date(),
                    user: { uid: staffInfo.uid, name: staffInfo.name },
                    note: isAutoDispatched
                        ? 'Items completed & auto-dispatched to assigned staff'
                        : isFinishedGlobally
                            ? 'All items marked as ready (Order Completed)'
                            : `Section items completed (${activeCategories.join(', ') || 'All'})`
                })
            };

            if (isAutoDispatched) {
                updateData.dispatchedBy = staffInfo;
                updateData.pickedAt = serverTimestamp();
                updateData.riderPaymentStatus = orderData.paymentStatus === 'paid' ? 'settled' : 'pending';
            }

            if (isFinishedGlobally) updateData.readyBy = staffInfo;

            // UPDATE DB AND WAIT
            await updateDoc(orderRef, updateData);

            if (isFinishedGlobally) {
                setTimeout(() => {
                    setGhostOrders(prev => prev.filter(o => o.id !== orderId));
                }, 1500);
            }

            if (isFinishedGlobally && newItems.some((i: any) => !i.inventoryDeducted)) {
                processOrderInventory({ ...orderData, items: newItems } as any).catch(err => {
                    console.error("[Inventory] Background deduction failed:", err);
                });
            }
        } catch (err: any) {
            setGhostOrders(prev => prev.filter(o => o.id !== orderId));
            console.error("Failed to finish items:", err);
            alert("Action Failed: " + err.message);
        }
    };

    const visibleOrders = useMemo(() => {
        const isMasterView = !selectedSectionId;
        const hasFullAccess = (role === 'superadmin' && isMasterView) || (!selectedSectionId && activeCategories.length === 0);

        // 1. Combine snapshot orders and ghost orders (handling sync transition)
        const snapshotIds = new Set(orders.map(o => o.id));
        const uniqueGhosts = ghostOrders.filter(o => !snapshotIds.has(o.id));
        const combinedOrders = [...orders, ...uniqueGhosts];

        let filteredResults: KitchenOrder[] = [];

        // 2. Apply Section Filtering to ALL combined orders
        if (hasFullAccess) {
            filteredResults = combinedOrders.map(o => ({
                ...o,
                _originalItemsCount: o.items.length,
                _globalReadyCount: o.items.filter((i: any) => i.isReady).length
            }));
        } else {
            filteredResults = combinedOrders.map((order: KitchenOrder) => {
                const filteredItems = order.items.filter((item: any) =>
                    !item.category || activeCategories.includes(item.category)
                );

                if (filteredItems.length === 0) return null;

                const globalReadyCount = order.items.filter((i: any) => i.isReady).length;
                return {
                    ...order,
                    items: filteredItems.map(item => {
                        const originalIndex = order.items.findIndex((i: any) => i === item);
                        return { ...item, _originalIndex: originalIndex };
                    }),
                    _originalItemsCount: order.items.length,
                    _globalReadyCount: globalReadyCount
                };
            }).filter(Boolean) as KitchenOrder[];
        }

        // 3. Apply Search Filter
        if (searchQuery.trim()) {
            const queryVal = searchQuery.toLowerCase().trim();
            return filteredResults.filter(o =>
                o.id === searchQuery || // Exact match for QR scan/ID
                o.id.toLowerCase().includes(queryVal) ||
                (o as any).orderNumber?.toString().toLowerCase().includes(queryVal)
            );
        }

        return filteredResults;
    }, [orders, role, activeCategories, selectedSectionId, searchQuery, ghostOrders]);

    const productionSummary = useMemo(() => {
        const summary: Record<string, { title: string, quantity: number }> = {};
        visibleOrders.forEach(order => {
            order.items.forEach((item: any) => {
                if (item.isReady) return;
                const key = item.id || item.title;
                const readyQty = item.readyQuantity || 0;
                const remainingQty = Math.max(0, (item.quantity || 1) - readyQty);

                if (remainingQty <= 0) return;

                if (!summary[key]) {
                    summary[key] = { title: item.title, quantity: 0 };
                }
                summary[key].quantity += remainingQty;
            });
        });
        return Object.values(summary).sort((a, b) => b.quantity - a.quantity);
    }, [visibleOrders]);

    // Keyboard Shortcuts
    useKeyboardShortcuts({
        'arrowdown': () => setSelectedIndex(prev => Math.min(prev + 1, visibleOrders.length - 1)),
        'arrowup': () => setSelectedIndex(prev => Math.max(prev - 1, 0)),
        'enter': () => {
            const selected = visibleOrders[selectedIndex];
            if (selected) {
                if (selected.status === 'pending') {
                    updateStatus(selected.id, 'cooking');
                } else {
                    handleFinishAction(selected.id);
                }
            }
        }
    });

    // Reset index when orders change
    useEffect(() => {
        setSelectedIndex(0);
    }, [visibleOrders.length, selectedSectionId]);

    // Auto-scroll to selected index
    useEffect(() => {
        const selectedElement = document.getElementById(`kitchen-order-${selectedIndex}`);
        if (selectedElement) {
            selectedElement.scrollIntoView({
                behavior: 'smooth',
                block: 'nearest',
            });
        }
    }, [selectedIndex]);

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
            {showHeader ? (
                <KitchenHeader
                    orderCount={orders.length}
                    pendingCount={orders.filter(o => o.status === 'pending').length}
                    onConnectPrinter={handleConnectPrinter}
                    onOpenCalibration={() => setIsCalibrating(true)}
                    isPrinterConnected={isPrinterConnected}
                    showSummary={showSummary}
                    onToggleSummary={() => {
                        const newValue = !showSummary;
                        setShowSummary(newValue);
                        localStorage.setItem('kitchen_show_summary', String(newValue));
                    }}
                    onToggleHeader={() => {
                        const newValue = !showHeader;
                        setShowHeader(newValue);
                        localStorage.setItem('kitchen_show_header', String(newValue));
                    }}
                />
            ) : (
                <div className="flex items-center justify-between gap-4 -mb-4 bg-surface/50 backdrop-blur-sm p-2 rounded-2xl border border-border-subtle/50">
                    <div className="flex items-center gap-4 px-2">
                        <div className="flex items-center gap-2">
                            <span className="text-sm font-black text-text-main">{orders.length}</span>
                            <span className="text-[8px] font-black uppercase tracking-widest text-text-muted">All Orders</span>
                        </div>
                        <div className="h-4 w-px bg-border-subtle/50"></div>
                        <div className="flex items-center gap-2">
                            <span className="text-sm font-black text-primary">{orders.filter(o => o.status === 'pending').length}</span>
                            <span className="text-[8px] font-black uppercase tracking-widest text-primary/60">New Orders</span>
                        </div>
                    </div>
                    <button
                        onClick={() => {
                            setShowHeader(true);
                            localStorage.setItem('kitchen_show_header', 'true');
                        }}
                        className="bg-surface border border-border-subtle p-2 rounded-xl text-text-muted hover:text-primary transition-all cursor-pointer shadow-sm active:scale-95 group flex items-center gap-2"
                        title="Show Header"
                    >
                        <span className="text-[9px] font-black uppercase tracking-wider hidden sm:block">Show Header</span>
                        <Eye size={16} className="group-hover:scale-110 transition-transform" />
                    </button>
                </div>
            )}

            <StationCalibrationModal
                isOpen={isCalibrating}
                onClose={() => setIsCalibrating(false)}
                sections={sections}
                selectedSectionId={selectedSectionId}
                onSelectSection={handleSelectSection}
                masterPin={settings?.maintenancePin || '1234'}
            />

            <div className="flex flex-col lg:flex-row gap-8">
                {showSummary && (
                    <div className="w-full lg:w-80 shrink-0">
                        <KitchenSidebar productionSummary={productionSummary} />
                    </div>
                )}

                <div className="flex-1">
                    <KitchenGrid
                        orders={visibleOrders}
                        onUpdateStatus={updateStatus}
                        onToggleItemReady={toggleItemReady}
                        onFinishAction={handleFinishAction}
                        targetTime={activeTargetTime}
                        isSidebarVisible={showSummary}
                        selectedIndex={selectedIndex}
                        searchQuery={searchQuery}
                    />
                </div>
            </div>

            {isPrinting && lastOrder && (
                <OrderReceipts
                    order={lastOrder}
                    settings={settings}
                    receiptSettings={receiptSettings}
                    printType={activePrintType}
                />
            )}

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
