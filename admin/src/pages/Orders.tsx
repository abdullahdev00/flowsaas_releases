import { useState, useEffect, useMemo, useRef, useCallback, memo, lazy, Suspense } from 'react';
import { db } from '../firebase';
import {
    collection,
    onSnapshot,
    query,
    orderBy,
    doc,
    updateDoc,
    where,
    limit,
    Timestamp,
    increment,

    type QuerySnapshot,
    type DocumentData,
    type FirestoreError,
    type QueryDocumentSnapshot,
    addDoc,
    getDocs,
    writeBatch,
    serverTimestamp
} from 'firebase/firestore';
import { ClipboardList, Printer, ChartPie, List, FileDown, Eye, EyeOff, SearchCode, SearchX, MoreVertical, ChevronUp, HandCoins, Check, Server } from 'lucide-react';
import { useSearch } from '../context/SearchContext';
import { useAuth } from '../context/AuthContext';
import { usePlan } from '../context/PlanContext';
import { getPageOverrides } from '../config/sidebarConfig';
import { useLocalServerStore } from '../store/useLocalServerStore';
import { isPrinterActive } from '../utils/printer';
import { PrinterConnectionModal } from '../components/common/PrinterConnectionModal';
import OrderStats from '../components/orders/OrderStats';
import OrderFilters from '../components/orders/OrderFilters';
import OrderSettingsModal from '../components/orders/OrderSettingsModal';
import OrderListItem from '../components/orders/OrderListItem';
import OrderCardMobile from '../components/orders/OrderCardMobile';
import OrderDetailsModal from '../components/orders/OrderDetailsModal';
import OrderSkeleton from '../components/orders/OrderSkeleton';
import ConfirmationModal from '../components/ui/ConfirmationModal';
import OrderReceipts from '../components/orders/OrderReceipts';
import { useConfig } from '../context/ConfigContext';

import { processOrderInventory, revertOrderInventory } from '../utils/inventory_control';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import { useBarcodeScanner } from '../hooks/useBarcodeScanner';
import { useThermalPrint } from '../hooks/useThermalPrint';
import { arrayUnion } from 'firebase/firestore';
import { useOrderStore } from '../store/useOrderStore';
import { useNotificationStore } from '../store/useNotificationStore';

const getNumeric = (val: any) => parseInt(String(val).replace(/\D/g, ''), 10) || 0;

// --- LAZY COMPONENTS ---
const OrderAnalytics = lazy(() => import('../components/orders/OrderAnalytics'));

// --- ROW COMPONENT TO ISOLATE RE-RENDERS ---
const OrderRow = memo(({ order, index, isSelected, onStatusChange, onViewDetails, onHover }: any) => (
    <div
        id={`order-row-${index}`}
        className={`w-full transition-all duration-300 ${isSelected ? 'ring-2 ring-primary ring-inset bg-primary/5' : ''}`}
        onMouseEnter={onHover}
    >
        <div className="hidden lg:block">
            <OrderListItem
                order={order}
                onStatusChange={onStatusChange}
                onViewDetails={onViewDetails}
            />
        </div>
        <div className="block lg:hidden">
            <OrderCardMobile
                order={order}
                onStatusChange={onStatusChange}
                onViewDetails={onViewDetails}
            />
        </div>
    </div>
));

// --- Memoized Local Components for Performance Optimization ---

const OrderActionMenu = ({
    showAnalytics, setShowAnalytics,
    showStats, setShowStats,
    isDeepSearch, setIsDeepSearch,
    handleExportPDF, hasOrders
}: any) => {
    const [isOpen, setIsOpen] = useState(false);
    const menuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        if (isOpen) document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isOpen]);

    return (
        <div className="relative" ref={menuRef}>
            <button
                onClick={() => setIsOpen(!isOpen)}
                className={`flex items-center justify-center size-10 rounded-xl cursor-pointer transition-all border bg-surface-light border-border-subtle text-text-muted hover:text-primary hover:border-primary/50 ${isOpen ? 'ring-2 ring-primary/20 border-primary' : ''}`}
            >
                <MoreVertical size={20} />
            </button>

            {isOpen && (
                <div className="absolute right-0 top-full mt-2 w-61 max-w-[calc(100vw-2rem)] bg-surface-dark/95 backdrop-blur-xl border border-border-subtle rounded-2xl shadow-2xl p-2 z-[100] animate-in fade-in zoom-in-95 duration-200 shadow-primary/10">
                    <button
                        onClick={() => { setShowAnalytics(!showAnalytics); setIsOpen(false); }}
                        className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all mb-1 cursor-pointer ${showAnalytics ? 'bg-primary text-white font-bold' : 'hover:bg-surface-light text-text-muted hover:text-primary'}`}
                    >
                        {showAnalytics ? <List size={18} /> : <ChartPie size={18} />}
                        <span className="text-[11px] font-black uppercase tracking-wider">{showAnalytics ? 'View Logs' : 'Analytics Center'}</span>
                    </button>

                    <button
                        onClick={() => { handleExportPDF(); setIsOpen(false); }}
                        disabled={!hasOrders}
                        className="w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all mb-1 hover:bg-surface-light text-text-muted hover:text-primary disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                    >
                        <FileDown size={18} />
                        <span className="text-[11px] font-black uppercase tracking-wider">Export PDF Report</span>
                    </button>

                    <button
                        onClick={() => {
                            const newValue = !showStats;
                            setShowStats(newValue);
                            localStorage.setItem('orders_show_stats', String(newValue));
                            setIsOpen(false);
                        }}
                        className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all mb-1 cursor-pointer ${showStats ? 'bg-surface-light text-primary font-bold' : 'text-text-muted hover:bg-surface-light hover:text-primary'}`}
                    >
                        {showStats ? <Eye size={18} /> : <EyeOff size={18} />}
                        <span className="text-[11px] font-black uppercase tracking-wider">{showStats ? 'Hide Cards' : 'Show Cards'}</span>
                    </button>

                    <div className="h-px bg-border-subtle my-1 mx-2"></div>

                    <button
                        onClick={() => { setIsDeepSearch(!isDeepSearch); setIsOpen(false); }}
                        className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all cursor-pointer ${isDeepSearch ? 'bg-red-500/10 text-red-500 border border-red-500/20 shadow-lg shadow-red-500/5' : 'text-text-muted hover:bg-surface-light hover:text-primary'}`}
                    >
                        <SearchCode size={18} />
                        <div className="flex flex-col items-start text-left">
                            <span className="text-[11px] font-black uppercase tracking-wider">{isDeepSearch ? 'Deep Search Active' : 'Enable Deep Search'}</span>
                            <span className="text-[8px] opacity-60 font-medium leading-tight">Bypass time range limits</span>
                        </div>
                    </button>
                </div>
            )}
        </div>
    );
};

export default function Orders() {
    const { plan } = usePlan();
    const isRestaurant = !plan?.businessType || plan?.businessType.toLowerCase() === 'restaurant';
    const { settings, features, receiptSettings, branding } = useConfig();
    const pageOverrides = getPageOverrides(plan?.businessType, features?.scanCentricMode);
    const { addNotification } = useNotificationStore();
    const [isPageMounted, setIsPageMounted] = useState(false);
    const [orders, setOrders] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedMethod, setSelectedMethod] = useState('All');
    const [selectedStatus, setSelectedStatus] = useState('All');
    const sync = useOrderStore(state => state.sync);
    const unsync = useOrderStore(state => state.unsync);
    const pulseHours = useOrderStore(state => state.pulseHours);
    const setPulseHours = useOrderStore(state => state.setPulseHours);
    // Optimization: Selective store picking
    const storeOrders = useOrderStore(state => state.orders);
    const storeLoading = useOrderStore(state => state.loading);
    const sourceFilter = useOrderStore(state => state.sourceFilter);
    const sortType = useOrderStore(state => state.sortType);
    const sortDirection = useOrderStore(state => state.sortDirection);
    const setSortDirection = useOrderStore(state => state.setSortDirection);

    // --- Local Server Store Properties ---
    const isLocalFirst = useLocalServerStore(state => state.isLocalFirst);
    const isServerOnline = useLocalServerStore(state => state.isServerOnline);
    const localServerIp = useLocalServerStore(state => state.localServerIp);
    const detectedInterface = useLocalServerStore(state => state.detectedInterface);
    const isMongoLocalEnabled = useLocalServerStore(state => state.isMongoLocalEnabled);
    const isMongoOnline = useLocalServerStore(state => state.isMongoOnline);
    const mongoIp = useLocalServerStore(state => state.mongoIp);
    const isSqliteLocalEnabled = useLocalServerStore(state => state.isSqliteLocalEnabled);
    const isSqliteCloudSyncEnabled = useLocalServerStore(state => state.isSqliteCloudSyncEnabled);

    // Unified local mode check
    const isLocalMode = (isLocalFirst && isServerOnline && localServerIp) || (isMongoLocalEnabled && isMongoOnline);
    const effectiveIp = (isMongoLocalEnabled && isMongoOnline) ? (mongoIp || 'localhost') : localServerIp;
    const [selectedTimeRange, setSelectedTimeRange] = useState(() => {
        const stored = localStorage.getItem('global_pulse_hours') || '-1';
        if (stored === '-1') return 'Business Date';
        if (stored === '0') return 'Current Session';
        return 'Last 24 Hours';
    });
    const [selectedPaymentStatus, setSelectedPaymentStatus] = useState('All');
    const [selectedPaymentMethod, setSelectedPaymentMethod] = useState('All');
    const [selectedDiscountFilter, setSelectedDiscountFilter] = useState('All');
    const [selectedEditFilter, setSelectedEditFilter] = useState('All');
    const { searchQuery } = useSearch();
    const [selectedOrder, setSelectedOrder] = useState<any | null>(null);
    const [isPrinterModalOpen, setIsPrinterModalOpen] = useState(false);
    const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
    const [batchSize, setBatchSize] = useState<'30' | '50' | '100' | 'All'>(() => {
        return (localStorage.getItem('orders_batch_size') as '30' | '50' | '100' | 'All') || '50';
    });
    const [feedbackModal, setFeedbackModal] = useState<{
        isOpen: boolean;
        title: string;
        message: string;
        variant: 'primary' | 'danger' | 'warning';
        onConfirm?: () => void;
    }>({
        isOpen: false,
        title: '',
        message: '',
        variant: 'primary'
    });

    const scrollBottomRef = useRef<HTMLDivElement>(null);
    const scrollTopRef = useRef<HTMLDivElement>(null);

    const scrollToTop = () => {
        scrollTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    const scrollToBottom = () => {
        scrollBottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    };

    const [printerStatus, setPrinterStatus] = useState(isPrinterActive());
    const [isOnline, setIsOnline] = useState(navigator.onLine);
    const { user, name, role, permissions, categoryAccess, deliveryMethodAccess, canAddDiscount, activeBranchId, canDeleteOrder, websiteOrdersOnly } = useAuth();

    const handleViewDetails = useCallback((order: any) => setSelectedOrder(order), []);

    // Confirmation Modal State
    const [confirmAction, setConfirmAction] = useState<{
        isOpen: boolean;
        orderId: string;
        newStatus: string;
        isLoading: boolean;
        originalPayer?: { name: string; email: string };
        deductFromWallet: boolean;
        orderTotal?: number;
        onlineAmount?: number;
        isRestore?: boolean;
    }>({
        isOpen: false,
        orderId: '',
        newStatus: '',
        isLoading: false,
        deductFromWallet: true // Default to true for safety
    });

    const [soundEnabled, setSoundEnabled] = useState(() => {
        return localStorage.getItem('orders_sound_enabled') !== 'false'; // Default to true
    });

    const [limitCount, setLimitCount] = useState(20);
    const [hasMore, setHasMore] = useState(true);
    const [selectedIndex, setSelectedIndex] = useState(0);
    const { printOrder, lastOrder, activePrintType, isPrinting } = useThermalPrint();
    const [showAnalytics, setShowAnalytics] = useState(false);
    const [showStats, setShowStats] = useState(() => {
        return localStorage.getItem('orders_show_stats') !== 'false';
    });
    const [isDeepSearch, setIsDeepSearch] = useState(false);

    // 🚀 STAGE 1: DELAYED MOUNT (For absolute fluid navigation)
    useEffect(() => {
        const timer = setTimeout(() => setIsPageMounted(true), 50);
        return () => clearTimeout(timer);
    }, []);



    // Reset pagination when time range changes
    // 🚀 We handle Local -> Store sync directly in onTimeRangeChange now to avoid competing useEffects.

    useEffect(() => {
        // Store -> Local (Reverse Sync)
        const h = parseInt(String(pulseHours));
        const isPulse = selectedTimeRange === 'Business Date' || selectedTimeRange === 'Current Session' || selectedTimeRange === 'Last 24 Hours';
        if (isPulse) {
            const expectedRange = h === -1 ? 'Business Date' : (h === 0 ? 'Current Session' : 'Last 24 Hours');
            if (selectedTimeRange !== expectedRange) {
                setSelectedTimeRange(expectedRange);
            }
        }
    }, [pulseHours, selectedTimeRange]);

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

    // Reset pagination when criteria change
    useEffect(() => {
        setLimitCount(20);
        setHasMore(true);
        setSelectedIndex(0);
    }, [selectedTimeRange, selectedMethod, selectedStatus, selectedPaymentStatus, selectedPaymentMethod, activeBranchId]);

    // 🌐 GLOBAL STORE CONNECTION (For Current / 12H / 16H / 24H)
    const isWithinPulseRange = useMemo(() => {
        return selectedTimeRange === 'Business Date' ||
            selectedTimeRange === 'Current Session' ||
            selectedTimeRange === 'Last 24 Hours';
    }, [selectedTimeRange]);

    // Stable individual values for effect dependencies
    const userUid = user?.uid;
    const permissionsStr = JSON.stringify(permissions || []);
    const categoriesStr = JSON.stringify(categoryAccess || []);
    const deliveryMethodsStr = JSON.stringify(deliveryMethodAccess || []);
    const businessDate = settings?.businessDate;

    useEffect(() => {
        if (isWithinPulseRange && user && role && isPageMounted) {
            sync('orders-page', {
                user,
                role,
                permissions: permissions || [],
                categoryAccess: categoryAccess || [],
                deliveryMethodAccess: deliveryMethodAccess || [],
                activeBranchId,
                businessDate
            });
            return () => {
                unsync('orders-page');
            };
        }
    }, [
        isWithinPulseRange, 
        userUid, 
        role, 
        permissionsStr, 
        categoriesStr, 
        deliveryMethodsStr, 
        activeBranchId, 
        businessDate,
        pulseHours,
        isPageMounted,
        sync,
        unsync
    ]);

    const effectiveOrders = isWithinPulseRange ? storeOrders : orders;
    const effectiveLoading = isWithinPulseRange ? storeLoading : loading;

    // --- Global New Order Detection (Sound & Auto Print) ---
    const knownOrderIds = useRef<Set<string>>(new Set());
    const initialLoadDone = useRef(false);

    useEffect(() => {
        if (!isPageMounted) return;

        if (!initialLoadDone.current && effectiveOrders.length > 0) {
            initialLoadDone.current = true;
            effectiveOrders.forEach((o: any) => knownOrderIds.current.add(o.id));
            return;
        }

        if (initialLoadDone.current) {
            let newlyArrived: any[] = [];
            effectiveOrders.forEach((o: any) => {
                if (!knownOrderIds.current.has(o.id)) {
                    knownOrderIds.current.add(o.id);
                    newlyArrived.push(o);
                }
            });

            if (newlyArrived.length > 0) {
                // Play sound safely
                if (soundEnabled) {
                    try {
                        const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
                        audio.play().catch(() => { });
                    } catch (e) {}
                }

                // Auto Print KOT (Restaurant Only)
                const autoPrintKOTEnabled = localStorage.getItem('orders_auto_print_kot') === 'true';
                if (autoPrintKOTEnabled && isRestaurant) {
                    // Print the first newest available order
                    printOrder(newlyArrived[0], 'kot');
                }
            }
        }
    }, [effectiveOrders, isPageMounted, soundEnabled, printOrder]);

    // --- Dynamic Source Stats for Hybrid View ---
    const sourceStats = useMemo(() => {
        return effectiveOrders.reduce((acc, order) => {
            const src = order._source || 'cloud';
            acc[src] = (acc[src] || 0) + 1;
            return acc;
        }, { local: 0, cloud: 0, both: 0 } as Record<string, number>);
    }, [effectiveOrders]);

    useEffect(() => {
        if (isWithinPulseRange || !isPageMounted) return; // Managed by Global Store or Waiting for mount
        setLoading(true);
        let startDate = new Date();
        let q;

        const isLikelyId = searchQuery.trim().length >= 15;
        const shouldDoRemoteSearch = isDeepSearch && isLikelyId;

        const applyRestrictions = (baseQuery: any) => {
            let resQ = baseQuery;
            if (role !== 'superadmin' && role !== 'admin' && deliveryMethodAccess?.length > 0) {
                resQ = query(resQ, where('deliveryMethod', 'in', deliveryMethodAccess));
            }
            if (activeBranchId && activeBranchId !== 'all') {
                resQ = query(resQ, where('branchId', '==', activeBranchId));
            }
            return resQ;
        };

        if (shouldDoRemoteSearch) {
            // When searching for a specific ID, fetch it directly (bypassing time filters)
            q = query(
                collection(db, 'orders'),
                where('__name__', '==', searchQuery.trim())
            );
        } else if (selectedTimeRange === 'Business Date') {
            const bizDate = settings?.businessDate || new Date().toISOString().split('T')[0];
            q = applyRestrictions(query(
                collection(db, 'orders'),
                where('businessDate', '==', bizDate),
                limit(limitCount)
            ));
        } else if (selectedTimeRange === 'Yesterday') {
            startDate.setHours(0, 0, 0, 0);
            startDate.setDate(startDate.getDate() - 1); // Start of yesterday
            const endDate = new Date(startDate);
            endDate.setHours(23, 59, 59, 999); // End of yesterday

            q = applyRestrictions(query(
                collection(db, 'orders'),
                where('createdAt', '>=', Timestamp.fromDate(startDate)),
                where('createdAt', '<=', Timestamp.fromDate(endDate)),
                orderBy('createdAt', 'desc'),
                limit(limitCount)
            ));
        } else if (selectedTimeRange === 'Last 7 Days') {
            startDate.setDate(startDate.getDate() - 7);
            q = applyRestrictions(query(
                collection(db, 'orders'),
                where('createdAt', '>=', Timestamp.fromDate(startDate)),
                orderBy('createdAt', 'desc'),
                limit(limitCount)
            ));
        } else if (selectedTimeRange === 'Last 30 Days') {
            startDate.setDate(startDate.getDate() - 30);
            q = applyRestrictions(query(
                collection(db, 'orders'),
                where('createdAt', '>=', Timestamp.fromDate(startDate)),
                orderBy('createdAt', 'desc'),
                limit(limitCount)
            ));
        } else if (selectedTimeRange === 'All Time') {
            startDate = new Date(2000, 0, 1); // A very old date to fetch all
            q = applyRestrictions(query(
                collection(db, 'orders'),
                where('createdAt', '>=', Timestamp.fromDate(startDate)),
                orderBy('createdAt', 'desc'),
                limit(limitCount)
            ));
        } else {
            // Default Fallback
            startDate.setHours(startDate.getHours() - 24);
            q = applyRestrictions(query(
                collection(db, 'orders'),
                where('createdAt', '>=', Timestamp.fromDate(startDate)),
                orderBy('createdAt', 'desc'),
                limit(limitCount)
            ));
        }

        const unsubscribe = onSnapshot(q, (snapshot: QuerySnapshot<DocumentData>) => {
            const ordersData = snapshot.docs.map((doc: QueryDocumentSnapshot<DocumentData>) => ({
                id: doc.id,
                ...doc.data()
            }));

            setOrders(ordersData);

            setHasMore(snapshot.docs.length === limitCount);
            setLoading(false);
        }, (err: FirestoreError) => {
            addNotification({ title: 'Error', type: 'error', message: `Firestore error: ${err.message}` });
            setLoading(false);
        });

        return () => unsubscribe();
    }, [selectedTimeRange, limitCount, isDeepSearch ? searchQuery : '', activeBranchId]);

    const handleLoadMore = () => {
        if (!loading && hasMore) {
            const increment = batchSize === 'All' ? 500 : Number(batchSize);
            setLimitCount(prev => prev + increment);
        }
    };

    const filteredOrders = useMemo(() => {
        // Optimization: Handle sorting-only path correctly with sourceFilter
        if (!searchQuery && sourceFilter === 'all' && selectedMethod === 'All' && selectedStatus === 'All' && selectedPaymentStatus === 'All' && selectedPaymentMethod === 'All' && selectedDiscountFilter === 'All' && selectedEditFilter === 'All') {
            return [...effectiveOrders].sort((a, b) => {
                if (sortType === 'number') {
                    const orderA = getNumeric(a.orderNumber);
                    const orderB = getNumeric(b.orderNumber);
                    if (orderA !== orderB) {
                        return sortDirection === 'asc' ? orderA - orderB : orderB - orderA;
                    }
                }

                const extractTime = (order: any) => {
                    if (order.createdAt?.toMillis) return order.createdAt.toMillis();
                    if (order.createdAt?.seconds) return order.createdAt.seconds * 1000;
                    return new Date(order.createdAt).getTime() || 0;
                };
                return sortDirection === 'asc' ? extractTime(a) - extractTime(b) : extractTime(b) - extractTime(a);
            });
        }

        const query = searchQuery.toLowerCase().trim();
        return effectiveOrders.filter(order => {
            // Source Filter
            const src = order._source || 'cloud';
            if (sourceFilter === 'cloud' && src === 'local') return false;
            if (sourceFilter === 'local' && src === 'cloud') return false;

            // Platform Restriction: Website Orders Only
            if (role !== 'superadmin' && websiteOrdersOnly) {
                if (order.source !== 'website') return false;
            }

            const methodKey = order.deliveryMethod?.toLowerCase() || '';
            const filterMethod = selectedMethod === 'Dine In' ? 'dine_in' : selectedMethod.toLowerCase();
            const matchesMethod = selectedMethod === 'All' || methodKey === filterMethod;

            // Security: Restricted methods check
            if (role !== 'superadmin' && role !== 'admin' && deliveryMethodAccess?.length > 0) {
                if (!deliveryMethodAccess.includes(methodKey)) return false;
            }

            const orderStatus = order.status?.toLowerCase() || '';
            const filterStatus = selectedStatus?.toLowerCase() || '';
            const matchesStatus = selectedStatus === 'All' || orderStatus === filterStatus;

            const orderPaymentStatus = (order.paymentStatus || 'unpaid').toLowerCase();
            const filterPaymentStatus = selectedPaymentStatus.toLowerCase();
            let matchesPayment = selectedPaymentStatus === 'All' || orderPaymentStatus === filterPaymentStatus;

            if (matchesPayment && selectedPaymentStatus === 'Paid' && selectedPaymentMethod !== 'All') {
                const method = (order.paymentMethod || 'cash').toLowerCase();
                const filterMethod = selectedPaymentMethod.toLowerCase();
                const splits = order.paymentSplits || order.partialAmounts || {};
                const splitCash = Number(splits.cash) || 0;
                const splitCard = Number(splits.card) || 0;

                if (filterMethod === 'cash') {
                    matchesPayment = method === 'cash' || (method === 'split' && splitCash > 0);
                } else if (filterMethod === 'online') {
                    matchesPayment = method === 'card' || (method === 'split' && splitCard > 0);
                } else if (filterMethod === 'split') {
                    matchesPayment = method === 'split';
                }
            }

            const dVal = typeof order.discount === 'number' ? order.discount :
                (typeof order.discount === 'object' ? (Number(order.discount?.calculatedValue) || 0) : Number(order.discount || 0));

            const manualDVal = Number(order.manualDiscount?.amount || 0);
            const hasDiscount = dVal > 0 || manualDVal > 0 || !!order.appliedCoupon;

            const matchesDiscount = selectedDiscountFilter === 'All' ||
                (selectedDiscountFilter === 'Applied' && hasDiscount) ||
                (selectedDiscountFilter === 'No Discount' && !hasDiscount);

            const isEdited = Array.isArray(order.timeline) && order.timeline.some((item: any) => item.action === 'order_updated');
            const matchesEdit = selectedEditFilter === 'All' ||
                (selectedEditFilter === 'Edited' && isEdited) ||
                (selectedEditFilter === 'Not Edited' && !isEdited);

            if (!matchesMethod || !matchesStatus || !matchesPayment || !matchesDiscount || !matchesEdit) {
                if (order.id !== searchQuery.trim()) return false;
            }

            if (!query) return true;

            if (order.id === searchQuery.trim()) return true;

            const cleanQuery = query.startsWith('#') ? query.slice(1) : query;
            const orderNum = order.orderNumber?.toString() || '';
            const customerName = order.contactInfo?.fullName?.toLowerCase() || '';
            const phoneNumber = order.contactInfo?.phoneNumber || '';
            const whatsappNumber = order.contactInfo?.whatsappNumber || '';
            const address = order.shippingAddress?.toLowerCase() || '';

            if (orderNum.includes(cleanQuery)) return true;
            if (customerName.includes(query)) return true;
            if (phoneNumber.includes(cleanQuery) || whatsappNumber.includes(cleanQuery)) return true;
            if (address.includes(query)) return true;

            return order.items?.some((item: any) =>
                item.title?.toLowerCase().includes(query)
            );
        }).sort((a, b) => {
            if (sortType === 'number') {
                const orderA = getNumeric(a.orderNumber);
                const orderB = getNumeric(b.orderNumber);

                if (orderA !== orderB) {
                    return sortDirection === 'asc' ? orderA - orderB : orderB - orderA;
                }
            }

            // Fallback to Timestamps
            const extractTime = (order: any) => {
                if (order.createdAt?.toMillis) return order.createdAt.toMillis();
                if (order.createdAt?.seconds) return order.createdAt.seconds * 1000;
                return new Date(order.createdAt).getTime() || 0;
            };

            const timeA = extractTime(a);
            const timeB = extractTime(b);
            return sortDirection === 'asc' ? timeA - timeB : timeB - timeA;
        });
    }, [effectiveOrders, selectedMethod, selectedStatus, selectedPaymentStatus, selectedPaymentMethod, selectedDiscountFilter, selectedEditFilter, searchQuery, sortDirection, sortType, sourceFilter]);

    const filteredTotalAmount = useMemo(() => {
        return filteredOrders.reduce((sum, order) => {
            const total = Number(order.total) || 0;
            if (selectedPaymentStatus === 'Paid') {
                const method = (order.paymentMethod || 'cash').toLowerCase();
                const filterMethod = selectedPaymentMethod.toLowerCase();
                const splits = order.paymentSplits || order.partialAmounts || {};

                if (filterMethod === 'cash' && method === 'split') {
                    return sum + (Number(splits.cash) || 0);
                }
                if (filterMethod === 'online' && method === 'split') {
                    return sum + (Number(splits.card) || 0);
                }
            }
            return sum + total;
        }, 0);
    }, [filteredOrders, selectedPaymentStatus, selectedPaymentMethod]);

    // --- RENDER PAGINATION (Virtualization alternative for 400+ orders) ---
    const [renderLimit, setRenderLimit] = useState(() => {
        const saved = localStorage.getItem('orders_batch_size');
        if (saved === 'All') return 1000;
        return Number(saved) || 50;
    });
    const visibleOrdersInDOM = useMemo(() => filteredOrders.slice(0, renderLimit), [filteredOrders, renderLimit]);

    useEffect(() => {
        if (batchSize === 'All') setRenderLimit(1000);
        else setRenderLimit(Number(batchSize));
    }, [selectedMethod, selectedStatus, selectedPaymentStatus, selectedPaymentMethod, searchQuery, selectedTimeRange, batchSize]);

    const handleInitialLoadMore = useCallback(() => {
        if (renderLimit < filteredOrders.length) {
            const increment = batchSize === 'All' ? filteredOrders.length : Number(batchSize);
            setRenderLimit(prev => prev + increment);
        }
    }, [renderLimit, filteredOrders.length, batchSize]);

    // Keyboard Shortcuts - Memoized Actions to prevent listener churn
    const shortcutActions = useMemo(() => ({
        'arrowdown': () => setSelectedIndex(prev => Math.min(prev + 1, filteredOrders.length - 1)),
        'arrowup': () => setSelectedIndex(prev => Math.max(prev - 1, 0)),
        'enter': () => {
            const selected = filteredOrders[selectedIndex];
            if (selected) setSelectedOrder(selected);
        },
        'ctrl+p': () => {
            const selected = filteredOrders[selectedIndex];
            if (selected) printOrder(selected, 'customer');
        },
        'ctrl+k': () => {
            const selected = filteredOrders[selectedIndex];
            if (selected && isRestaurant) printOrder(selected, 'kot');
        },
        'alt+1': () => setSelectedMethod('All'),
        'alt+2': () => setSelectedMethod('Delivery'),
        'alt+3': () => setSelectedMethod('Pickup'),
        'alt+4': () => setSelectedMethod('Dine In'),
        'alt+5': () => setSelectedMethod('Kiosk'),
        'alt+z': () => setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc'),
        'ctrl+f': () => {
            const searchInput = document.querySelector('input[placeholder*="Search"]') as HTMLInputElement;
            searchInput?.focus();
        },
        'escape': () => {
            if (selectedOrder) setSelectedOrder(null);
            if (confirmAction.isOpen) setConfirmAction(prev => ({ ...prev, isOpen: false }));
        }
    }), [filteredOrders, selectedIndex, printOrder, selectedOrder, confirmAction.isOpen, setSelectedOrder, setSelectedMethod, sortDirection, setSortDirection]);

    useKeyboardShortcuts(shortcutActions);

    useBarcodeScanner((barcode) => {
        const cleanedBarcode = barcode.trim();
        if (!cleanedBarcode) return;

        const foundOrder = effectiveOrders.find(
            o => o.id === cleanedBarcode || 
            String(o.orderNumber).toLowerCase().trim() === cleanedBarcode.toLowerCase()
        );

        if (foundOrder) {
            setSelectedOrder(foundOrder);
            addNotification({
                title: 'Order Found',
                message: `Opened order details for #${foundOrder.orderNumber}`,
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

    // Auto-scroll to selected index with a small delay or rAF to avoid stutter
    useEffect(() => {
        const selectedElement = document.getElementById(`order-row-${selectedIndex}`);
        if (selectedElement) {
            const timeoutId = setTimeout(() => {
                selectedElement.scrollIntoView({
                    behavior: 'smooth',
                    block: 'nearest',
                });
            }, 50); // Small debounce
            return () => clearTimeout(timeoutId);
        }
    }, [selectedIndex]);

    const stats = useMemo(() => {
        if (!isPageMounted || !showStats || effectiveOrders.length === 0) return { waitingPayment: 0, newOrders: 0, inKitchen: 0, ready: 0, returned: 0 };
        return effectiveOrders.reduce((acc, order) => {
            if (order.status === 'waiting_payment') acc.waitingPayment++;
            if (order.status === 'pending' || order.status === 'verifying') acc.newOrders++;
            if (order.status === 'cooking') acc.inKitchen++;
            if (order.status === 'ready') acc.ready++;
            if (order.status === 'returned') acc.returned++;

            return acc;
        }, { waitingPayment: 0, newOrders: 0, inKitchen: 0, ready: 0, returned: 0 });
    }, [effectiveOrders, showStats, isPageMounted]);

    const updateOrderStatus = useCallback(async (orderId: string, newStatus: string, deductInfo?: { email: string; amount: number; shouldDeduct: boolean; isRestore?: boolean }) => {
        const previousOrders = [...effectiveOrders]; // Create backup for rollback

        try {
            const orderIndex = effectiveOrders.findIndex(o => o.id === orderId);
            if (orderIndex === -1) return;
            const currentOrder = effectiveOrders[orderIndex];

            const updateData: any = {
                status: newStatus,
                updatedAt: serverTimestamp(),
                timeline: [] // We'll build the timeline array
            };

            const timelineEntries: any[] = [];

            const statusTimelineEntry = {
                action: 'status_change',
                value: newStatus,
                at: new Date().toISOString(),
                user: {
                    name: name || user?.displayName || user?.email || 'Admin',
                    email: user?.email || '',
                    role: role || 'admin'
                }
            };
            timelineEntries.push(statusTimelineEntry);

            // 1. OPTIMISTIC UPDATE: Update UI immediately
            const activeStatuses = ['pending', 'cooking', 'ready', 'out_for_delivery', 'completed'];
            setOrders(prev => prev.map(o => {
                if (o.id === orderId) {
                    const updated = { ...o, status: newStatus };
                    if (o.status === 'waiting_payment' && activeStatuses.includes(newStatus) && o.paymentMethod !== 'ledger') {
                        updated.paymentStatus = 'paid';
                    }
                    return updated;
                }
                return o;
            }));

            // 2. Perform Firebase Operations
            if (currentOrder.status === 'waiting_payment' && activeStatuses.includes(newStatus) && currentOrder.paymentMethod !== 'ledger') {
                updateData.paymentStatus = 'paid';
                timelineEntries.push({
                    action: 'payment_status_change',
                    value: 'paid',
                    at: new Date().toISOString(),
                    user: {
                        name: name || user?.displayName || user?.email || 'Admin',
                        email: user?.email || '',
                        role: role || 'admin'
                    }
                });

                // Track cash handover to current staff
                if (user?.email) {
                    try {
                        const staffId = user.email.toLowerCase();
                        if (isSqliteLocalEnabled) {
                            const { sqliteService } = await import('../services/sqliteService');
                            await sqliteService.initialize();

                            const walletLogId = `log_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                            const walletLogData = {
                                id: walletLogId,
                                staffId: staffId,
                                type: 'order_collection',
                                amount: currentOrder.total || 0,
                                orderId: orderId,
                                orderNumber: currentOrder.orderNumber,
                                timestamp: new Date().toISOString(),
                                note: `Quick pay collection for order #${currentOrder.orderNumber}`,
                                performedBy: {
                                    uid: user?.uid || 'unknown',
                                    name: name || user?.displayName || user?.email || 'Admin'
                                }
                            };

                            const initialSyncStatus = isSqliteCloudSyncEnabled ? 'pending' : 'synced';

                            await sqliteService.transaction(async (dbInstance) => {
                                const staffRes = await dbInstance.query('SELECT data FROM admins WHERE id = ?', [staffId]);
                                const staffRows = staffRes.values || [];
                                if (staffRows.length > 0) {
                                    const staffData = JSON.parse(staffRows[0].data);
                                    staffData.walletBalance = (Number(staffData.walletBalance) || 0) + (currentOrder.total || 0);
                                    staffData.updatedAt = new Date().toISOString();

                                    await dbInstance.run(
                                        'UPDATE admins SET data = ?, updatedAt = ? WHERE id = ?',
                                        [JSON.stringify(staffData), new Date().toISOString(), staffId]
                                    );

                                    await dbInstance.run(
                                        'INSERT INTO walletlogs (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?)',
                                        [walletLogId, JSON.stringify(walletLogData), new Date().toISOString(), initialSyncStatus]
                                    );
                                }
                            });

                            if (isSqliteCloudSyncEnabled && navigator.onLine) {
                                try {
                                    const { doc, updateDoc, setDoc, serverTimestamp } = await import('firebase/firestore');
                                    await updateDoc(doc(db, 'admins', staffId), {
                                        walletBalance: increment(currentOrder.total || 0),
                                        updatedAt: serverTimestamp()
                                    });
                                    await setDoc(doc(db, 'wallet_logs', walletLogId), {
                                        ...walletLogData,
                                        timestamp: serverTimestamp()
                                    });

                                    await sqliteService.run('UPDATE admins SET syncStatus = ? WHERE id = ?', ['synced', staffId]);
                                    await sqliteService.run('UPDATE walletlogs SET syncStatus = ? WHERE id = ?', ['synced', walletLogId]);
                                } catch (syncErr) {
                                    console.error('[Orders SQLite QuickPay Sync failed]', syncErr);
                                }
                            }
                        } else if (isLocalMode) {
                            // Update local staff wallet balance
                            await fetch(`http://${effectiveIp}:3001/api/admins/${staffId}`, {
                                method: 'PATCH',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ 
                                    walletBalanceIncrement: currentOrder.total || 0 
                                })
                            });

                            // Log to local wallet_logs
                            await fetch(`http://${effectiveIp}:3001/api/wallet_logs`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                    staffId: staffId,
                                    type: 'order_collection',
                                    amount: currentOrder.total || 0,
                                    orderId: orderId,
                                    orderNumber: currentOrder.orderNumber,
                                    timestamp: new Date().toISOString(),
                                    note: `Quick pay collection for order #${currentOrder.orderNumber}`,
                                    performedBy: {
                                        uid: user?.uid || 'unknown',
                                        name: name || user?.displayName || user?.email || 'Admin'
                                    }
                                })
                            });
                        } else {
                            const staffRef = doc(db, 'admins', staffId);
                            await updateDoc(staffRef, {
                                walletBalance: increment(currentOrder.total || 0)
                            });
                        }
                    } catch (wErr: any) {
                        addNotification({ title: 'Error', type: 'error', message: `[Wallet] Quick pay balance update failed: ${wErr.message}` });
                    }
                }
            }

            // Wallet Deduction/Addition Logic (for Reversals or Restores)
            if (deductInfo?.shouldDeduct && deductInfo.email) {
                const targetEmail = deductInfo.email.toLowerCase();
                const amount = deductInfo.amount;
                const isRestore = deductInfo.isRestore;

                try {
                    if (isSqliteLocalEnabled) {
                        const { sqliteService } = await import('../services/sqliteService');
                        await sqliteService.initialize();

                        const walletLogId = `log_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                        const walletLogData = {
                            id: walletLogId,
                            staffId: targetEmail,
                            type: isRestore ? 'order_collection' : 'reversal',
                            amount: isRestore ? amount : -amount,
                            orderId: orderId,
                            orderNumber: currentOrder.orderNumber,
                            timestamp: new Date().toISOString(),
                            note: isRestore ? `Refund added back for restored order #${currentOrder.orderNumber}` : `Deduction for ${newStatus} order #${currentOrder.orderNumber}`,
                            performedBy: {
                                uid: user?.uid || 'unknown',
                                name: name || user?.displayName || user?.email || 'Admin'
                            }
                        };

                        const initialSyncStatus = isSqliteCloudSyncEnabled ? 'pending' : 'synced';

                        await sqliteService.transaction(async (dbInstance) => {
                            const staffRes = await dbInstance.query('SELECT data FROM admins WHERE id = ?', [targetEmail]);
                            const staffRows = staffRes.values || [];
                            if (staffRows.length > 0) {
                                const staffData = JSON.parse(staffRows[0].data);
                                staffData.walletBalance = (Number(staffData.walletBalance) || 0) + (isRestore ? amount : -amount);
                                staffData.updatedAt = new Date().toISOString();

                                await dbInstance.run(
                                    'UPDATE admins SET data = ?, updatedAt = ? WHERE id = ?',
                                    [JSON.stringify(staffData), new Date().toISOString(), targetEmail]
                                );

                                await dbInstance.run(
                                    'INSERT INTO walletlogs (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?)',
                                    [walletLogId, JSON.stringify(walletLogData), new Date().toISOString(), initialSyncStatus]
                                );
                            }
                        });

                        if (isSqliteCloudSyncEnabled && navigator.onLine) {
                            try {
                                const { doc, updateDoc, serverTimestamp, setDoc } = await import('firebase/firestore');
                                await updateDoc(doc(db, 'admins', targetEmail), {
                                    walletBalance: increment(isRestore ? amount : -amount),
                                    updatedAt: serverTimestamp()
                                });
                                await setDoc(doc(db, 'wallet_logs', walletLogId), {
                                    ...walletLogData,
                                    timestamp: serverTimestamp()
                                });

                                await sqliteService.run('UPDATE admins SET syncStatus = ? WHERE id = ?', ['synced', targetEmail]);
                                await sqliteService.run('UPDATE walletlogs SET syncStatus = ? WHERE id = ?', ['synced', walletLogId]);
                            } catch (syncErr) {
                                console.error('[Orders SQLite Reversal Sync failed]', syncErr);
                            }
                        }
                    } else if (isLocalMode) {
                        // Update local staff wallet balance
                        await fetch(`http://${effectiveIp}:3001/api/admins/${targetEmail}`, {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ 
                                walletBalanceIncrement: isRestore ? amount : -amount 
                            })
                        });

                        // Log to local wallet_logs
                        await fetch(`http://${effectiveIp}:3001/api/wallet_logs`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                staffId: targetEmail,
                                type: isRestore ? 'order_collection' : 'reversal',
                                amount: isRestore ? amount : -amount,
                                orderId: orderId,
                                orderNumber: currentOrder.orderNumber,
                                timestamp: new Date().toISOString(),
                                note: isRestore ? `Refund added back for restored order #${currentOrder.orderNumber}` : `Deduction for ${newStatus} order #${currentOrder.orderNumber}`,
                                performedBy: {
                                    uid: user?.uid || 'unknown',
                                    name: name || user?.displayName || user?.email || 'Admin'
                                }
                            })
                        });
                    } else {
                        // Update original payer's wallet balance
                        const staffRef = doc(db, 'admins', targetEmail);
                        await updateDoc(staffRef, {
                            walletBalance: increment(isRestore ? amount : -amount)
                        });

                        // Log the transaction
                        await addDoc(collection(db, 'wallet_logs'), {
                            staffId: targetEmail,
                            type: isRestore ? 'order_collection' : 'reversal',
                            amount: isRestore ? amount : -amount,
                            orderId: orderId,
                            orderNumber: currentOrder.orderNumber,
                            timestamp: serverTimestamp(),
                            note: isRestore ? `Refund added back for restored order #${currentOrder.orderNumber}` : `Deduction for ${newStatus} order #${currentOrder.orderNumber}`,
                            performedBy: {
                                uid: user?.uid || 'unknown',
                                name: name || user?.displayName || user?.email || 'Admin'
                            }
                        });
                    }

                    // Add wallet action to timeline
                    timelineEntries.push({
                        action: 'wallet_action',
                        value: isRestore ? 'payment_restored' : 'payment_deducted',
                        at: new Date().toISOString(),
                        user: {
                            name: name || 'Admin',
                            email: user?.email || '',
                            role: role || 'admin'
                        },
                        note: isRestore ? `Amount Rs. ${amount} added back to ${targetEmail}` : `Amount Rs. ${amount} deducted from ${targetEmail}`
                    });
                } catch (walletErr: any) {
                    addNotification({ title: 'Error', type: 'error', message: `[Wallet] update failed: ${walletErr.message}` });
                }

                // Mark order as unpaid after wallet deduction (payment reversed)
                if (!isRestore) {
                    updateData.paymentStatus = 'unpaid';
                    timelineEntries.push({
                        action: 'payment_status_change',
                        value: 'unpaid',
                        at: new Date().toISOString(),
                        user: {
                            name: name || 'Admin',
                            email: user?.email || '',
                            role: role || 'admin'
                        },
                        note: `Payment reversed — Rs. ${amount} deducted from ${targetEmail}'s wallet`
                    });
                    // Update optimistic UI
                    setOrders(prev => prev.map(o => o.id === orderId ? { ...o, paymentStatus: 'unpaid' } : o));
                }
            }

            // Inventory Logic: Revert or Deduct based on status transition
            const terminalStatuses = ['cancelled', 'refunded', 'void'];
            const nonTerminalStatuses = ['pending', 'cooking', 'ready', 'out_for_delivery', 'completed'];
            
            if (terminalStatuses.includes(newStatus) && !terminalStatuses.includes(currentOrder.status)) {
                // Moving from Active to Terminal: REVERT Inventory & Reverse Finance Transactions
                try {
                    await revertOrderInventory(currentOrder);
                    timelineEntries.push({
                        action: 'inventory_action',
                        value: 'inventory_reverted',
                        at: new Date().toISOString(),
                        user: { name: name || 'Admin', email: user?.email || '', role: role || 'admin' },
                        note: `Inventory deductions reverted due to ${newStatus} status.`
                    });
                } catch (invErr: any) {
                    addNotification({ title: 'Error', type: 'error', message: `[Inventory] Reversion failed: ${invErr.message}` });
                }

                try {
                    // Reverse online payments
                    const ftQuery = query(collection(db, 'finance_transactions'), where('relatedOrderId', '==', orderId));
                    const ftSnapshot = await getDocs(ftQuery);
                    
                    if (!ftSnapshot.empty) {
                        const batch = writeBatch(db);
                        ftSnapshot.forEach(docSnap => {
                            const data = docSnap.data();
                            if (data.status === 'pending_verification') {
                                batch.update(docSnap.ref, {
                                    status: 'cancelled',
                                    note: (data.note || '') + `\nCancelled due to Order Status change: ${newStatus}`
                                });
                            } else if (data.status === 'posted' && data.type === 'income') {
                                const newDocRef = doc(collection(db, 'finance_transactions'));
                                batch.set(newDocRef, {
                                    date: serverTimestamp(),
                                    description: `Reversal for Order #${currentOrder.orderNumber} (${newStatus})`,
                                    amount: data.amount,
                                    type: 'expense',
                                    category: 'Refunds/Reversals',
                                    accountId: data.accountId,
                                    status: 'posted',
                                    recordedBy: {
                                        uid: user?.uid || 'system',
                                        name: name || user?.displayName || 'System',
                                        email: user?.email || 'system'
                                    },
                                    relatedOrderId: orderId,
                                    note: `Auto-generated reversal for voucher ${docSnap.id}`
                                });
                                // Update account balance
                                if (data.accountId) {
                                    batch.update(doc(db, 'finance_accounts', data.accountId), {
                                        balance: increment(-data.amount)
                                    });
                                }
                            }
                        });
                        await batch.commit();
                    }
                } catch (ftErr: any) {
                    addNotification({ title: 'Error', type: 'error', message: `Failed to auto-reverse finance transactions: ${ftErr.message}` });
                }
            } else if (nonTerminalStatuses.includes(newStatus) && terminalStatuses.includes(currentOrder.status)) {
                // Moving from Terminal back to Active: RE-DEDUCT Inventory
                try {
                    // We call processOrderInventory which will see deductedQuantity is 0 (reset by revert earlier)
                    // and rededuct the items.
                    await processOrderInventory(currentOrder);
                    timelineEntries.push({
                        action: 'inventory_action',
                        value: 'deducted',
                        at: new Date().toISOString(),
                        user: {
                            name: name || user?.displayName || user?.email || 'Admin',
                            email: user?.email || '',
                            role: role || 'admin'
                        },
                        note: `Inventory items re-deducted due to status restoration to ${newStatus}`
                    });
                } catch (invErr: any) {
                    addNotification({ title: 'Error', type: 'error', message: `[Inventory] Re-deduction failed during status restoration: ${invErr.message}` });
                }
            }

            // --- HYBRID UPDATE LOGIC (Electron + Mongo / SQLite) ---
            const orderSource = currentOrder._source || 'cloud';
            const isActuallyLocal = orderSource === 'local_server' || orderSource === 'mongo_local' || orderSource === 'browser_fallback';
            
            if (isSqliteLocalEnabled) {
                try {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();

                    const localUpdateData = {
                        ...updateData,
                        updatedAt: new Date().toISOString()
                    };

                    const updatedOrder = {
                        ...currentOrder,
                        ...localUpdateData,
                        timeline: [...(currentOrder.timeline || []), ...timelineEntries]
                    };

                    // Optimistic update in Zustand store
                    useOrderStore.getState().updateLocalOrder(orderId, {
                        ...localUpdateData,
                        timeline: [...(currentOrder.timeline || []), ...timelineEntries]
                    });

                    let syncStatus = 'pending';
                    if (isSqliteCloudSyncEnabled && isOnline) {
                        try {
                            const fbUpdate = {
                                ...updateData,
                                updatedAt: serverTimestamp(),
                                timeline: arrayUnion(...timelineEntries)
                            };
                            await updateDoc(doc(db, 'orders', orderId), fbUpdate);
                            syncStatus = 'synced';
                        } catch (fbErr) {
                            console.error('[Orders SQLite Sync] Firestore upload failed, leaving pending:', fbErr);
                        }
                    }

                    await sqliteService.run(
                        'INSERT INTO orders (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [orderId, JSON.stringify(updatedOrder), new Date().toISOString(), syncStatus]
                    );
                } catch (sqliteErr) {
                    console.error('[Orders SQLite] Local save failed:', sqliteErr);
                }
            } else if (isLocalMode || isActuallyLocal) {
                try {
                    const currentTimeline = currentOrder.timeline || [];
                    const updatedTimeline = [...currentTimeline, ...timelineEntries];
                    
                    // Priority: If order is Mongo, use Mongo IP. If Local Server, use Local IP.
                    let targetIp = effectiveIp;
                    if (orderSource === 'mongo_local' && mongoIp) targetIp = mongoIp;
                    if (orderSource === 'local_server' && localServerIp) targetIp = localServerIp;

                    // [Fix] Normalize localhost to 127.0.0.1 for Windows compatibility
                    if (targetIp === 'localhost') targetIp = '127.0.0.1';

                    console.log(`[OrderSync] Routing update to: ${targetIp} (Source: ${orderSource}) ID: ${orderId}`);
                    
                    const response = await fetch(`http://${targetIp}:3001/api/orders/${orderId}`, {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            ...updateData,
                            timeline: updatedTimeline,
                            updatedAt: new Date().toISOString()
                        })
                    });
                    
                    if (!response.ok) {
                        const errorText = await response.text();
                        throw new Error(`Local Patch Failed (${response.status}): ${errorText}`);
                    }
                    
                    console.log(`[OrderSync] Local update success for #${currentOrder.orderNumber}`);
                } catch (err: any) {
                    console.warn(`[OrderSync] Local update failed for #${currentOrder.orderNumber}:`, err);
                    addNotification({ 
                        title: 'Sync Warning', 
                        type: 'warning', 
                        message: `Local update failed for #${currentOrder.orderNumber}. Attempting Cloud fallback...` 
                    });
                    
                    // Fallback to Firebase
                    updateData.timeline = arrayUnion(...timelineEntries);
                    await updateDoc(doc(db, 'orders', orderId), updateData);
                }
            } else {
                // Direct Firebase Update (Cloud Mode)
                if (newStatus === 'completed' && currentOrder.status !== 'completed' && currentOrder.uid) {
                    try {
                        const userRef = doc(db, 'users', currentOrder.uid);
                        await updateDoc(userRef, {
                            totalSpent: increment(currentOrder.total || 0)
                        });
                    } catch (uErr: any) {
                        addNotification({ title: 'Error', type: 'error', message: `Failed to update user spend stats: ${uErr.message}` });
                    }
                }
                updateData.timeline = arrayUnion(...timelineEntries);
                await updateDoc(doc(db, 'orders', orderId), updateData);
            }

            // 3. Post-Update Operations (Analytics & Inventory)

            // Analytics - Fail silently if error
            try {
                const updatedOrder = { ...currentOrder, status: newStatus };
                // Mirror the paid status logic used in the optimistic update
                const activeStatusList = ['pending', 'cooking', 'ready', 'out_for_delivery', 'completed'];
                if (currentOrder.status === 'waiting_payment' && activeStatusList.includes(newStatus) && currentOrder.paymentMethod !== 'ledger') {
                    updatedOrder.paymentStatus = 'paid';
                }

            } catch (analyticsErr: any) {
                addNotification({ title: 'Error', type: 'error', message: `Analytics update failed: ${analyticsErr.message}` });
            }



            /* 
            // --- TAX COMPLIANCE SYNC (Temporarily Disabled) ---
            const canSyncTax = newStatus === 'completed' &&
                features?.taxIntegration &&
                settings?.taxConfig?.authority &&
                settings.taxConfig.authority !== 'NONE' &&
                settings.taxConfig.autoSync &&
                !currentOrder.taxRegistration &&
                permissions?.includes('tax-management');

            if (canSyncTax) {
                syncOrderWithTaxAuthority(currentOrder, settings.taxConfig).catch((taxErr: any) => {
                    // addNotification({ title: 'Error', type: 'error', message: `[TaxSync] Background trigger failed: ${taxErr.message}` });
                    console.error("[TaxSync] Background trigger failed:", taxErr);
                });
            }
            */

            // TABLE STATUS LOGIC removed based on request
        } catch (err: any) {
            addNotification({ title: 'Error', type: 'error', message: `Failed to update status: ${err.message}` });
            // ROLLBACK: Revert to previous state on failure
            setOrders(previousOrders);
            setFeedbackModal({
                isOpen: true,
                title: 'Action Failed',
                message: `Failed to update order status. Error: ${err.message}. Changes have been reverted.`,
                variant: 'danger',
                onConfirm: () => setFeedbackModal(prev => ({ ...prev, isOpen: false }))
            });
        }
    }, [
        effectiveOrders, 
        name, 
        user, 
        role, 
        permissions, 
        settings, 
        features, 
        isLocalMode, 
        effectiveIp, 
        isMongoLocalEnabled, 
        isMongoOnline, 
        mongoIp, 
        localServerIp, 
        isLocalFirst, 
        isServerOnline
    ]);

    const handleStatusChangeClick = useCallback((orderId: string, newStatus: string) => {
        const statusesToConfirm = ['cancelled', 'refunded', 'void'];
        const orderIndex = effectiveOrders.findIndex(o => o.id === orderId);
        const currentOrder = effectiveOrders[orderIndex];

        if (statusesToConfirm.includes(newStatus)) {
            // 🛡️ SECURITY: Only Superadmins can manually move orders to terminal/destructive statuses
            if (!canDeleteOrder) {
                addNotification({
                    title: 'Access Denied',
                    message: `Manual ${newStatus.toUpperCase()} is restricted to Superadmins only.`,
                    type: 'error',
                    persistent: true
                });
                return;
            }

            // SCENARIO 1: Moving TO terminal status (already implemented)
            let originalPayer = undefined;
            let cashAmount = 0;
            let onlineAmount = 0;

            if (currentOrder?.paymentStatus === 'paid') {
                const total = currentOrder.total || 0;
                if (currentOrder.paymentMethod === 'cash') cashAmount = total;
                else if (currentOrder.paymentMethod === 'card') onlineAmount = total;
                else if (currentOrder.paymentMethod === 'split') {
                    cashAmount = currentOrder.paymentSplits?.cash || 0;
                    onlineAmount = currentOrder.paymentSplits?.card || 0;
                }

                const lastPaidEntry = [...(currentOrder.timeline || [])]
                    .reverse()
                    .find((t: any) => (t.action === 'payment_status_change' && t.value === 'paid') || (t.action === 'order_placed' && currentOrder.paymentStatus === 'paid'));

                if (lastPaidEntry?.user?.email) {
                    originalPayer = {
                        name: lastPaidEntry.user.name,
                        email: lastPaidEntry.user.email
                    };
                }

                // Check if already deducted
                const lastWalletAction = [...(currentOrder.timeline || [])]
                    .reverse()
                    .find((t: any) => t.action === 'wallet_action' && (t.value === 'payment_deducted' || t.value === 'payment_restored'));

                if (lastWalletAction?.value === 'payment_deducted') {
                    cashAmount = 0; // Already deducted, don't prompt again
                }
            }

            setConfirmAction({
                isOpen: true,
                orderId,
                newStatus,
                isLoading: false,
                originalPayer,
                deductFromWallet: cashAmount > 0,
                orderTotal: cashAmount,
                onlineAmount: onlineAmount,
                isRestore: false
            });
        } else if (currentOrder && statusesToConfirm.includes(currentOrder.status) && !statusesToConfirm.includes(newStatus)) {
            // SCENARIO 2: Moving FROM terminal status BACK to active (Restore)
            const lastDeduction = [...(currentOrder.timeline || [])]
                .reverse()
                .find((t: any) => t.action === 'wallet_action' && t.value === 'payment_deducted');

            if (lastDeduction) {
                let cashAmount = currentOrder.total || 0;
                if (currentOrder.paymentMethod === 'card') cashAmount = 0;
                else if (currentOrder.paymentMethod === 'split') cashAmount = currentOrder.paymentSplits?.cash || 0;

                setConfirmAction({
                    isOpen: true,
                    orderId,
                    newStatus,
                    isLoading: false,
                    originalPayer: {
                        name: lastDeduction.user.name,
                        email: lastDeduction.user.email
                    },
                    deductFromWallet: cashAmount > 0,
                    orderTotal: cashAmount,
                    isRestore: true
                });
            } else {
                updateOrderStatus(orderId, newStatus);
            }
        } else {
            updateOrderStatus(orderId, newStatus);
        }
    }, [updateOrderStatus, effectiveOrders]);

    const handleExportPDF = async () => {
        if (filteredOrders.length === 0) return;
        try {
            const { generateOrderLogPDF } = await import('../services/pdf/orderLogReport');
            generateOrderLogPDF(filteredOrders, {
                restaurantName: branding?.restaurantName || 'Our Restaurant',
                primaryColor: branding?.primaryColor || '#D4AF37',
                filterMethod: selectedMethod,
                filterStatus: selectedStatus,
                timeRange: selectedTimeRange
            });
        } catch (err: any) {
            addNotification({ title: 'Error', type: 'error', message: `PDF generation failed: ${err.message}` });
        }
    };

    return (
        <div className="flex flex-col gap-4 md:gap-8 pb-10 w-full max-w-full overflow-x-hidden animate-in fade-in slide-in-from-bottom-4 duration-700">
            {/* Page Header - Compact & Responsive */}
            <div className="px-1 flex flex-col sm:flex-row sm:items-end justify-between gap-4 sm:gap-4">
                <div className="flex items-start sm:items-center justify-between sm:justify-start gap-3 w-full sm:w-auto">
                    <div>
                        <h1 className="text-2xl md:text-3xl font-black text-text-main uppercase tracking-tight">{pageOverrides.orders.title}</h1>
                        <p className="text-text-muted text-xs md:text-sm">{pageOverrides.orders.description}</p>
                    </div>
                    <div className={`mt-1 px-2 py-0.5 rounded-md border text-[8px] font-black uppercase tracking-widest flex items-center gap-1.5 shrink-0 ${isOnline ? 'bg-green-500/10 border-green-500/20 text-green-500' : 'bg-red-500/10 border-red-500/20 text-red-500 animate-pulse'}`}>
                        <div className={`size-1.5 rounded-full ${isOnline ? 'bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.5)]' : 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.5)]'}`}></div>
                        {isOnline ? 'Online' : 'Offline'}
                    </div>
                </div>


                {/* Action Buttons */}
                <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                    {/* Printer Setup Button - Always Visible */}
                    <button
                        onClick={() => setIsPrinterModalOpen(true)}
                        className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-3 py-2 rounded-xl cursor-pointer transition-all border ${printerStatus ? 'bg-green-500/10 border-green-500/20 text-green-500 shadow-[0_0_15px_rgba(34,197,94,0.1)]' : 'bg-primary/10 border-primary/20 text-primary'}`}
                    >
                        <Printer className="w-5 h-5 md:w-6 md:h-6" />
                        <span className="text-[10px] font-black uppercase inline sm:inline">
                            {printerStatus ? 'Printer Ready' : 'Setup Printer'}
                        </span>
                    </button>

                    {/* More Actions Dropdown */}
                    <OrderActionMenu
                        showAnalytics={showAnalytics}
                        setShowAnalytics={setShowAnalytics}
                        showStats={showStats}
                        setShowStats={setShowStats}
                        isDeepSearch={isDeepSearch}
                        setIsDeepSearch={setIsDeepSearch}
                        handleExportPDF={handleExportPDF}
                        hasOrders={filteredOrders.length > 0}
                    />
                </div>
            </div>

            {/* Hybrid Mode / Local First Indicator */}
            {isLocalFirst && showStats && (
                <div className="px-1 animate-in slide-in-from-top-4 duration-500">
                    <div className="bg-surface/40 backdrop-blur-xl border border-border-subtle rounded-3xl p-4 md:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6 shadow-[0_8px_32px_rgba(0,0,0,0.12)] border-t-primary/20">
                        <div className="flex items-center gap-4 sm:gap-5 min-w-0">
                            <div className={`size-11 sm:size-14 rounded-[18px] sm:rounded-[22px] flex items-center justify-center shadow-2xl transition-all duration-500 transform hover:scale-105 shrink-0 ${isServerOnline ? 'bg-amber-500/20 text-amber-500 shadow-amber-500/20 ring-1 ring-amber-500/30' : 'bg-red-500/20 text-red-500 shadow-red-500/20 ring-1 ring-red-500/30'}`}>
                                <Server className={`w-5 h-5 sm:w-7 sm:h-7 ${isServerOnline && 'animate-[pulse_2s_infinite]'}`} />
                            </div>
                            <div className="flex flex-col gap-1 min-w-0 overflow-hidden">
                                <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
                                    <h2 className="text-text-main font-black text-lg sm:text-xl tracking-tight uppercase leading-none truncate">Hybrid POS Mode</h2>
                                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                        <div className={`px-2 py-0.5 rounded-md text-[7px] sm:text-[8px] font-black uppercase tracking-wider flex items-center gap-1 whitespace-nowrap ${isServerOnline ? 'bg-amber-500/10 text-amber-500 border border-amber-500/20' : 'bg-red-500/10 text-red-500 border border-red-500/20'}`}>
                                            <div className={`size-1 sm:size-1.5 rounded-full ${isServerOnline ? 'bg-amber-500 animate-pulse' : 'bg-red-500'}`}></div>
                                            Local: {isServerOnline ? 'Online' : 'Off'}
                                        </div>
                                        <div className={`px-2 py-0.5 rounded-md text-[7px] sm:text-[8px] font-black uppercase tracking-wider flex items-center gap-1 whitespace-nowrap ${isOnline ? 'bg-blue-500/10 text-blue-500 border border-blue-500/20' : 'bg-slate-500/10 text-slate-500 border border-slate-500/20'}`}>
                                            <div className={`size-1 sm:size-1.5 rounded-full ${isOnline ? 'bg-blue-500 animate-pulse' : 'bg-slate-500'}`}></div>
                                            Cloud: {isOnline ? 'Live' : 'Off'}
                                        </div>
                                    </div>
                                </div>
                                <p className="text-text-muted text-[10px] sm:text-[11px] font-medium tracking-tight opacity-70 flex flex-wrap items-center gap-2 pr-2">
                                    <span className="shrink-0">Terminal IP:</span> 
                                    <span className="text-amber-500 font-bold bg-amber-500/5 px-1.5 rounded border border-amber-500/10 truncate max-w-[120px] sm:max-w-none">
                                        {localServerIp || 'Discovering...'}
                                    </span>
                                    {detectedInterface && <span className="text-[8px] sm:text-[9px] opacity-40 italic shrink-0 hidden md:inline ml-auto">({detectedInterface})</span>}
                                </p>
                            </div>
                        </div>

                        <div className="grid grid-cols-3 sm:flex items-center gap-2 sm:gap-3 w-full lg:w-auto shrink-0">
                            <div className="flex flex-col items-center px-1.5 sm:px-5 py-2 sm:py-3 bg-surface-light/50 border border-border-subtle rounded-[15px] sm:rounded-[20px] backdrop-blur-sm group hover:border-amber-500/30 transition-all">
                                <span className="text-[6px] sm:text-[9px] text-text-muted font-black uppercase tracking-widest mb-1 opacity-60 text-center">Local</span>
                                <span className="text-lg sm:text-2xl font-black text-amber-500 leading-none tracking-tighter">{sourceStats.local}</span>
                            </div>
                            <div className="flex flex-col items-center px-1.5 sm:px-5 py-2 sm:py-3 bg-surface-light/50 border border-border-subtle rounded-[15px] sm:rounded-[20px] backdrop-blur-sm group hover:border-blue-500/30 transition-all">
                                <span className="text-[6px] sm:text-[9px] text-text-muted font-black uppercase tracking-widest mb-1 opacity-60 text-center">Cloud</span>
                                <span className="text-lg sm:text-2xl font-black text-blue-500 leading-none tracking-tighter">{sourceStats.cloud}</span>
                            </div>
                            <div className="flex flex-col items-center px-1.5 sm:px-5 py-2 sm:py-3 bg-surface-light/50 border border-border-subtle rounded-[15px] sm:rounded-[20px] backdrop-blur-sm group hover:border-primary/30 transition-all">
                                <span className="text-[6px] sm:text-[9px] text-text-muted font-black uppercase tracking-widest mb-1 opacity-60 text-center">Synced</span>
                                <span className="text-lg sm:text-2xl font-black text-primary leading-none tracking-tighter">{sourceStats.both}</span>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Stats Header */}
            {showStats ? (
                <div className="no-print animate-in fade-in slide-in-from-top-4 duration-300">
                    <OrderStats {...stats} />
                </div>
            ) : (
                <div
                    onClick={() => {
                        setShowStats(true);
                        localStorage.setItem('orders_show_stats', 'true');
                    }}
                    className="mb-6 py-4 bg-surface-lighter border border-border-subtle border-dashed rounded-3xl flex items-center justify-center gap-3 cursor-pointer hover:bg-surface-light transition-all group no-print"
                >
                    <EyeOff size={16} className="text-text-muted group-hover:text-primary transition-colors" />
                    <span className="text-[10px] font-black uppercase tracking-widest text-text-muted group-hover:text-primary transition-colors">Statistical Matrix Hidden — Click to Reveal</span>
                </div>
            )}

            {/* Main Content Area */}
            <div className={`lg:bg-surface lg:border lg:border-border-subtle lg:shadow-2xl overflow-hidden flex flex-col no-print relative w-full min-w-0 ${showAnalytics ? 'lg:border-none lg:bg-transparent lg:shadow-none' : ''}`}>
                <div className="absolute top-0 left-0 w-1 h-full bg-primary opacity-5"></div>

                {!showAnalytics && <OrderFilters
                    selectedMethod={selectedMethod}
                    onMethodChange={setSelectedMethod}
                    selectedStatus={selectedStatus}
                    onStatusChange={setSelectedStatus}
                    selectedTimeRange={selectedTimeRange}
                    onTimeRangeChange={(val) => {
                        setSelectedTimeRange(val);
                        if (val === 'Business Date') setPulseHours(-1);
                        else if (val === 'Current Session') setPulseHours(0);
                        else if (val === 'Last 24 Hours') setPulseHours(24);
                    }}
                    selectedPaymentStatus={selectedPaymentStatus}
                    onPaymentStatusChange={(val) => {
                        setSelectedPaymentStatus(val);
                        if (val !== 'Paid') {
                            setSelectedPaymentMethod('All');
                        }
                    }}
                    selectedPaymentMethod={selectedPaymentMethod}
                    onPaymentMethodChange={setSelectedPaymentMethod}
                    selectedDiscountFilter={selectedDiscountFilter}
                    onDiscountFilterChange={setSelectedDiscountFilter}
                    selectedEditFilter={selectedEditFilter}
                    onEditFilterChange={setSelectedEditFilter}
                    onScrollToBottom={scrollToBottom}
                    onOpenSettings={() => setIsSettingsModalOpen(true)}
                />}

                {/* Filter Summary / Total Bar */}
                {!showAnalytics && filteredOrders.length > 0 && (
                    <div className="mx-3 lg:mx-8 my-3 p-3.5 bg-primary/5 border border-primary/20 rounded-2xl flex items-center justify-between gap-4 animate-in fade-in slide-in-from-top-2 duration-300">
                        <div className="flex items-center gap-2">
                            <div className="size-2 rounded-full bg-primary animate-pulse" />
                            <span className="text-[9px] font-black uppercase tracking-wider text-text-main">
                                Filtered Result Matrix
                            </span>
                            <span className="px-2 py-0.5 bg-dark/40 text-text-muted rounded-md text-[8px] font-black border border-border-subtle tracking-normal">
                                {filteredOrders.length} {filteredOrders.length === 1 ? 'Order' : 'Orders'}
                            </span>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="text-[8px] font-black text-text-muted uppercase tracking-widest">
                                Total Valuation:
                            </span>
                            <span className="text-xs md:text-sm font-black text-primary tracking-tight">
                                {filteredTotalAmount.toLocaleString()}
                            </span>
                        </div>
                    </div>
                )}

                {showAnalytics ? (
                    <div className="flex-1 min-w-0 overflow-hidden">
                        <Suspense fallback={<div className="p-20 text-center uppercase font-black text-[10px] tracking-widest opacity-30">Initializing Intelligence...</div>}>
                            <OrderAnalytics
                                orders={effectiveOrders}
                                onOrderClick={handleViewDetails}
                            />
                        </Suspense>
                    </div>
                ) : (
                    <div className="flex flex-col h-full overflow-hidden">
                        <div ref={scrollTopRef} className="hidden lg:grid grid-cols-12 gap-4 px-8 py-5 bg-surface-lighter border-b border-border-subtle text-[9px] font-black uppercase tracking-[0.2em] text-text-muted">
                            <div className="lg:col-span-1">ID</div>
                            <div className="lg:col-span-3">Entity Profile</div>
                            <div className="lg:col-span-2">Protocol</div>
                            <div className="lg:col-span-2">Timestamp</div>
                            <div className="lg:col-span-2">Valuation</div>
                            <div className="lg:col-span-2 text-right">Fulfillment</div>
                        </div>

                        {/* Table Body */}
                        <div className="lg:divide-y lg:divide-border-subtle min-h-[400px] flex flex-col gap-4 lg:gap-0 p-3 lg:p-0">
                            {(effectiveLoading && effectiveOrders.length === 0) ? (
                                <OrderSkeleton />
                            ) : filteredOrders.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-20 opacity-30 grayscale">
                                    {searchQuery ? (
                                        <>
                                            <SearchX className="w-12 h-12 mb-3 text-red-500" />
                                            <p className="text-[10px] font-black uppercase tracking-[0.2em] mb-1">No Orders Found</p>
                                            <p className="text-[8px] font-medium italic">Searching for "{searchQuery}"</p>
                                        </>
                                    ) : (
                                        <>
                                            <ClipboardList className="w-12 h-12 mb-3" />
                                            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-text-muted">Zero Transactions Found</p>
                                        </>
                                    )}
                                </div>
                            ) : (
                                visibleOrdersInDOM.map((order, index) => (
                                    <OrderRow
                                        key={order.id}
                                        order={order}
                                        index={index}
                                        isSelected={index === selectedIndex}
                                        onStatusChange={handleStatusChangeClick}
                                        onViewDetails={handleViewDetails}
                                        onHover={() => setSelectedIndex(index)}
                                    />
                                ))
                            )}
                            <div ref={scrollBottomRef} />
                        </div>

                        {/* Record Counter & Pagination */}
                        <div className="px-4 md:px-8 py-4 md:py-6 border-t border-border-subtle flex flex-col md:flex-row justify-between items-center gap-4 bg-surface-lighter">
                            <div className="flex items-center gap-4">
                                <p className="text-[10px] font-black uppercase tracking-widest text-text-muted italic">
                                    Indexing <span className="text-primary">{filteredOrders.length}</span> active records
                                </p>
                                <button
                                    onClick={scrollToTop}
                                    className="p-2 bg-surface-light border border-border-subtle hover:border-primary/50 text-text-muted hover:text-primary rounded-lg transition-all cursor-pointer group flex items-center gap-2"
                                    title="Go to Top"
                                >
                                    <ChevronUp size={14} className="group-hover:-translate-y-0.5 transition-transform" />
                                    <span className="text-[9px] font-black uppercase tracking-tighter">Back to Top</span>
                                </button>
                            </div>


                            {(hasMore || renderLimit < filteredOrders.length) && (
                                <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto justify-center">
                                    <div className="flex items-center gap-2 bg-surface p-1 rounded-xl border border-border-subtle group hover:border-primary/30 transition-all">
                                        <span className="text-[9px] font-black uppercase tracking-widest text-text-muted px-2 py-1">Batch:</span>
                                        {(['30', '50', '100', 'All'] as const).map((size) => (
                                            <button
                                                key={size}
                                                onClick={() => {
                                                    setBatchSize(size);
                                                    localStorage.setItem('orders_batch_size', size);
                                                    if (size === 'All') setRenderLimit(filteredOrders.length);
                                                }}
                                                className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-tighter transition-all cursor-pointer ${batchSize === size ? 'bg-primary text-black' : 'text-text-muted hover:bg-surface-light hover:text-primary'}`}
                                            >
                                                {size}
                                            </button>
                                        ))}
                                    </div>
                                    <button
                                        onClick={() => {
                                            if (isWithinPulseRange) {
                                                handleInitialLoadMore();
                                            } else {
                                                handleLoadMore();
                                            }
                                        }}
                                        disabled={effectiveLoading}
                                        className="px-6 py-2.5 bg-primary text-black font-black hover:scale-105 border border-primary/20 rounded-xl text-[10px] uppercase tracking-[0.15em] transition-all active:scale-95 disabled:opacity-50 shadow-lg shadow-primary/10"
                                    >
                                        {effectiveLoading ? 'Processing...' : 'Load More'}
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* Details Modal */}
            {selectedOrder && (
                <OrderDetailsModal
                    order={selectedOrder}
                    onClose={() => setSelectedOrder(null)}
                    canAddDiscount={canAddDiscount}
                />
            )}

            <OrderSettingsModal
                isOpen={isSettingsModalOpen}
                onClose={() => setIsSettingsModalOpen(false)}
            />

            {/* Analytics has been moved inside the main content area for better layout control */}

            {isPrinting && (
                <OrderReceipts
                    order={lastOrder}
                    settings={settings}
                    receiptSettings={receiptSettings}
                    printType={activePrintType}
                />
            )}

            {/* Cancel Confirmation */}
            <ConfirmationModal
                isOpen={confirmAction.isOpen}
                onClose={() => setConfirmAction(prev => ({ ...prev, isOpen: false }))}
                isLoading={confirmAction.isLoading}
                onConfirm={async () => {
                    setConfirmAction(prev => ({ ...prev, isLoading: true }));
                    await updateOrderStatus(
                        confirmAction.orderId,
                        confirmAction.newStatus,
                        confirmAction.originalPayer ? {
                            email: confirmAction.originalPayer.email,
                            amount: confirmAction.orderTotal || 0,
                            shouldDeduct: confirmAction.deductFromWallet,
                            isRestore: confirmAction.isRestore
                        } : undefined
                    );
                    setConfirmAction(prev => ({ ...prev, isOpen: false, isLoading: false }));
                }}
                title={`${confirmAction.newStatus.charAt(0).toUpperCase() + confirmAction.newStatus.slice(1)} Order`}
                message={`Are you sure you want to change this order status to ${confirmAction.newStatus}?`}
                confirmText={`Confirm ${confirmAction.newStatus.charAt(0).toUpperCase() + confirmAction.newStatus.slice(1)}`}
                variant="danger"
            >
                {confirmAction.originalPayer && (
                    <div className={`mt-6 rounded-2xl overflow-hidden border ${confirmAction.isRestore ? 'bg-green-500/5 border-green-500/20' : 'bg-orange-500/5 border-orange-500/20'}`}>
                        {/* Header Section */}
                        <div className={`px-4 py-3 flex items-center justify-between border-b ${confirmAction.isRestore ? 'border-green-500/10' : 'border-orange-500/10'}`}>
                            <div className="flex items-center gap-3">
                                <div className={`size-10 rounded-xl flex items-center justify-center ${confirmAction.isRestore ? 'bg-green-500/20 text-green-600' : 'bg-orange-500/20 text-orange-500'}`}>
                                    <HandCoins size={20} className={confirmAction.isRestore ? "opacity-90" : "opacity-90"} />
                                </div>
                                <div className="text-left">
                                    <p className={`text-[10px] font-black uppercase tracking-widest leading-none mb-1.5 ${confirmAction.isRestore ? 'text-green-600' : 'text-orange-500'}`}>
                                        Payer Found
                                    </p>
                                    <p className="text-sm font-bold text-text-main leading-none">
                                        {confirmAction.originalPayer.name}
                                    </p>
                                </div>
                            </div>
                            <div className={`text-right ${confirmAction.isRestore ? 'text-green-600' : 'text-orange-500'}`}>
                                <p className="text-[10px] font-black uppercase tracking-widest mb-1.5 leading-none">Amount</p>
                                <p className="text-sm font-black leading-none">{confirmAction.isRestore ? '+' : '-'}Rs. {confirmAction.orderTotal?.toFixed(0)}</p>
                            </div>
                        </div>

                        {/* Action Section */}
                        {confirmAction.orderTotal !== undefined && confirmAction.orderTotal > 0 && (
                            <label className={`flex items-start gap-3 px-4 py-4 cursor-pointer group transition-colors ${confirmAction.isRestore ? 'hover:bg-green-500/10' : 'hover:bg-orange-500/5'}`}>
                                <div className="relative flex items-center justify-center mt-0.5">
                                    <input
                                        type="checkbox"
                                        checked={confirmAction.deductFromWallet}
                                        onChange={(e) => setConfirmAction(prev => ({ ...prev, deductFromWallet: e.target.checked }))}
                                        className="peer sr-only"
                                    />
                                    <div className={`size-6 rounded-xl border-2 flex items-center justify-center transition-all ${
                                        confirmAction.deductFromWallet 
                                            ? (confirmAction.isRestore ? 'bg-green-600 border-green-600 shadow-[0_0_15px_rgba(22,163,74,0.4)]' : 'bg-orange-600 border-orange-600 shadow-[0_0_15px_rgba(234,88,12,0.4)]') 
                                            : 'bg-surface border-border-strong group-hover:border-text-muted'
                                    }`}>
                                        {confirmAction.deductFromWallet && <Check size={14} className="text-white" strokeWidth={3} />}
                                    </div>
                                </div>
                                <div className="flex-1">
                                    <p className={`text-sm font-black uppercase tracking-tight transition-colors leading-none mb-1.5 ${
                                        confirmAction.deductFromWallet ? 'text-text-main' : 'text-text-muted'
                                    }`}>
                                        {confirmAction.isRestore ? 'Refund Staff Wallet' : 'Deduct Staff Wallet'}
                                    </p>
                                    <p className="text-xs text-text-muted font-medium italic">
                                        {confirmAction.isRestore ? 'Return ' : 'Subtract '} Rs. {confirmAction.orderTotal?.toFixed(0)} {confirmAction.isRestore ? 'to' : 'from'} balance
                                    </p>
                                </div>
                            </label>
                        )}
                        {!confirmAction.isRestore && confirmAction.onlineAmount !== undefined && confirmAction.onlineAmount > 0 && (
                            <div className="px-4 py-3 bg-blue-500/5 border-t border-blue-500/10 flex items-center gap-3">
                                <div className="size-8 rounded-lg bg-blue-500/20 text-blue-500 flex items-center justify-center shrink-0">
                                    <HandCoins size={16} />
                                </div>
                                <div>
                                    <p className="text-xs font-bold text-text-main mb-0.5">Online Payment Reversal</p>
                                    <p className="text-[11px] text-text-muted">Rs. {confirmAction.onlineAmount.toFixed(0)} online payment will be auto-reversed in Finance.</p>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </ConfirmationModal>

            <PrinterConnectionModal
                isOpen={isPrinterModalOpen}
                onClose={() => {
                    setIsPrinterModalOpen(false);
                    setPrinterStatus(isPrinterActive());
                }}
                soundEnabled={soundEnabled}
                onToggleSound={() => {
                    const newValue = !soundEnabled;
                    setSoundEnabled(newValue);
                    localStorage.setItem('orders_sound_enabled', String(newValue));
                    if (newValue) {
                        const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
                        audio.play().catch(e => console.log('Audio playback blocked:', e));
                    }
                }}
                title="Orders Matrix"
            />
            <ConfirmationModal
                isOpen={feedbackModal.isOpen}
                onClose={() => setFeedbackModal(prev => ({ ...prev, isOpen: false }))}
                onConfirm={feedbackModal.onConfirm || (() => setFeedbackModal(prev => ({ ...prev, isOpen: false })))}
                title={feedbackModal.title}
                message={feedbackModal.message}
                variant={feedbackModal.variant}
                confirmText="Okay"
                cancelText="Close"
            />
        </div>
    );
}

