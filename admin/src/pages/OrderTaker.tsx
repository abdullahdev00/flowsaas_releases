import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { db } from '../firebase';
import {
    collection,
    doc,
    setDoc,
    updateDoc,
    onSnapshot,
    query,
    where,
    getDoc,
    serverTimestamp,
    increment,
    runTransaction,
    limit,
    getDocs,
    arrayUnion,
    addDoc
} from 'firebase/firestore';
import { useSearch } from '../context/SearchContext';
import { useAuth } from '../context/AuthContext';
import { AlertTriangle, Info, CheckCircle2, Settings as SettingsIcon } from 'lucide-react';
import ConfirmationModal from '../components/ui/ConfirmationModal';

// Components
import MobileTabSwitcher from '../components/ordertaker/MobileTabSwitcher';
import PosHeader from '../components/ordertaker/PosHeader';
import ProductMenu from '../components/ordertaker/ProductMenu';
import CartSection from '../components/ordertaker/CartSection';
import ActiveOrdersModal from '../components/ordertaker/ActiveOrdersModal';
import ServeQueueModal from '../components/ordertaker/ServeQueueModal';
import VariantSelectionModal from '../components/ordertaker/VariantSelectionModal';
import { PrintSettingsModal } from '../components/ordertaker/PrintSettingsModal';
import AssignStaffModal from '../components/ordertaker/AssignStaffModal';
import StationSettingsModal from '../components/ordertaker/StationSettingsModal';
import { ChargeAdjustmentModal } from '../components/ordertaker/ChargeAdjustmentModal';
import OrderReceipts from '../components/orders/OrderReceipts';
import { useThermalPrint } from '../hooks/useThermalPrint';
import { useConfig } from '../context/ConfigContext';

import { useNotificationStore } from '../store/useNotificationStore';
import { generateSearchKeywords } from '../utils/search_utils';

import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import { ShortcutsHelpModal } from '../components/ordertaker/ShortcutsHelpModal';
import WalletModal from '../components/ordertaker/WalletModal';
import { useOrderStore } from '../store/useOrderStore';
import { useMenuStore } from '../store/useMenuStore';
import { useStaffStore, ALL_STAFF_ROLES } from '../store/useStaffStore';
import { BrowserDataService } from '../services/browserDb';
import { useLocalServerStore } from '../store/useLocalServerStore';

// Types
import type { FinanceAccount } from '../types/finance';
import type { MenuItem, Customer, CartItem, OrderType, Variant, Flavor } from '../components/ordertaker/types';

export default function OrderTaker() {
    const { searchQuery } = useSearch();
    const { user, deliveryMethodAccess, categoryAccess, permissions, role, name, canAssignStaff, canEditOrder, canUpdateOrderStatus, canAddDiscount, staffRoleAccess, financeAccountAccess, defaultFinanceAccount, requireOnlineVerification, activeBranchId, stationId, allowedStatusUpdates, allowedQuantityReductionStatuses } = useAuth();
    const { settings: globalSettings, receiptSettings } = useConfig();
    const {
        products: storeProducts,
        deals: storeDeals,
        categories: storeCategories,
        tables: storeTables,
        restaurantSettings: storeSettings,
        sync: syncMenu,
        unsync: unsyncMenu
    } = useMenuStore();

    const { isLocalFirst, localServerIp, isServerOnline } = useLocalServerStore();


    const [allCustomers, setAllCustomers] = useState<Customer[]>([]);
    const [isCustomerLoading, setIsCustomerLoading] = useState(false);
    const [searchCache, setSearchCache] = useState<Record<string, Customer[]>>({});
    const addNotification = useNotificationStore(state => state.addNotification);
    const [selectedCategory, setSelectedCategory] = useState('all');

    const [cart, setCart] = useState<CartItem[]>([]);
    const [orderType, setOrderType] = useState<OrderType>('dine_in');
    const [tableNumber, setTableNumber] = useState('');
    const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
    const [assignToMe, setAssignToMe] = useState(false);
    const [isPlacing, setIsPlacing] = useState(false);
    const [orderSuccess, setOrderSuccess] = useState(false);
    const [showCustomerSearch, setShowCustomerSearch] = useState(false);
    const [customerSearchQuery, setCustomerSearchQuery] = useState('');
    const [isPaid, setIsPaid] = useState(false);
    const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card' | 'ledger'>('cash');

    const [isPartial, setIsPartial] = useState(false);
    const [partialAmounts, setPartialAmounts] = useState({ cash: 0, card: 0, ledger: 0 });

    // Reset payment method if permission is revoked
    useEffect(() => {
        const canOnline = permissions?.includes('online_payment') || role === 'superadmin';
        if (!canOnline) {
            if (paymentMethod === 'card') {
                setPaymentMethod('cash');
                setIsPaid(true); // Default to paid cash
            }
            if (partialAmounts.card > 0) {
                setPartialAmounts(prev => ({ ...prev, card: 0 }));
            }
        }
    }, [permissions, role, paymentMethod, partialAmounts.card]);
    const [financeAccounts, setFinanceAccounts] = useState<FinanceAccount[]>([]);
    const [onlineAccountId, setOnlineAccountId] = useState<string>(defaultFinanceAccount || '');

    useEffect(() => {
        if (defaultFinanceAccount && !onlineAccountId) {
            setOnlineAccountId(defaultFinanceAccount);
        }
    }, [defaultFinanceAccount]);

    const allOrders = useOrderStore(state => state.orders);
    const sync = useOrderStore(state => state.sync);
    const unsync = useOrderStore(state => state.unsync);
    const pulseHours = useOrderStore(state => state.pulseHours);
    const currentResetTimestamp = useOrderStore(state => state.currentResetTimestamp);

    const [showActiveOrdersModal, setShowActiveOrdersModal] = useState(false);
    const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
    const [originalOrder, setOriginalOrder] = useState<any>(null);
    const [variantSelectionItem, setVariantSelectionItem] = useState<MenuItem | null>(null);
    const [showStationSettings, setShowStationSettings] = useState(false);
    const [showServeQueue, setShowServeQueue] = useState(false);
    const [showWalletModal, setShowWalletModal] = useState(false);
    const [tempStatus, setTempStatus] = useState<string | null>(null);

    const staffMembers = useStaffStore(state => state.staffMembers);
    const syncStaff = useStaffStore(state => state.sync);
    const unsyncStaff = useStaffStore(state => state.unsync);

    const [alertModal, setAlertModal] = useState<{ isOpen: boolean; title: string; message: string; type?: 'error' | 'warning' | 'success' }>({
        isOpen: false, title: '', message: '', type: 'warning'
    });
    const [showClosedShopConfirm, setShowClosedShopConfirm] = useState(false);

    const [stationConfig, setStationConfig] = useState({
        requireTableForDineIn: true,
        defaultPaymentPaid: false,
        defaultOrderType: 'dine_in' as OrderType,
        hideHeader: false,
        hideCategories: false,
        defaultPaymentMethod: 'cash' as 'cash' | 'card' | 'ledger',
        enabledPaymentMethods: ['cash', 'card', 'ledger'] as ('cash' | 'card' | 'ledger')[],
        fetchActiveOrders: true,
        activeOrderTypes: ['dine_in'] as string[],
        activeOrdersTimeRange: '24h' as '24h' | 'all',
        defaultAssignToMe: false,
        hideAssignToMe: false,
        readyNotifications: false,
        showReadyToasts: true,
        autoFocusActiveOrders: false,
        autoVoiceActiveOrders: false,
        assignStaffDineIn: false,
        assignStaffPickup: false,
        assignStaffDelivery: false,
        visibleStaffRoles: ['waiter', 'rider', 'cashier', 'admin', 'superadmin'],
        itemCardDesign: 'modern' as 'classic' | 'modern',
        showCartImages: true,
        showWallet: !!canAssignStaff,
        showServeQueue: true,
        showOutOfStockItems: false,
        showActiveOrdersPrint: true,
        onlinePaymentAllowed: !!(permissions?.includes('online_payment') || permissions?.includes('order-taker') || role === 'superadmin' || role === 'admin' || role === 'manager'),
        stationId: stationId || 'S1'
    });

    const [manualAdjustments, setManualAdjustments] = useState<{
        tax: number | null,
        deliveryFee: number | null,
        packagingCharges: number | null,
        discountAmount: number | null,
        discountType: 'percentage' | 'fixed'
    }>({
        tax: null,
        deliveryFee: null,
        packagingCharges: null,
        discountAmount: null,
        discountType: 'fixed'
    });
    const [persistentAdjustments, setPersistentAdjustments] = useState(false);

    const handleEditOrder = useCallback((o: any) => {
        const isPrivileged = role === 'superadmin' || role === 'admin' || role === 'manager';

        if (!canEditOrder && !isPrivileged) {
            addNotification({ title: 'Access Denied', message: 'You do not have permission to edit orders.', type: 'error' });
            return;
        }
        setEditingOrderId(o.id);
        setOriginalOrder(o);
        setCart(o.items.map((i: any) => ({ ...i, id: i.id || i.productId || Math.random().toString() })));
        setOrderType(o.deliveryMethod);
        setTableNumber(o.tableNumber || '');
        setFormData({ fullName: o.contactInfo.fullName, phoneNumber: o.contactInfo.phoneNumber, whatsappNumber: o.contactInfo.whatsappNumber || '', address: o.shippingAddress || '' });
        setIsPaid(o.paymentStatus === 'paid');
        setPaymentMethod(o.paymentMethod || 'cash');
        setIsPartial(!!o.paymentSplits);
        setPartialAmounts(o.paymentSplits || { cash: 0, card: 0, ledger: 0 });

        //  LOAD ADJUSTMENTS & DISCOUNTS
        setManualAdjustments({
            tax: o.tax !== undefined ? o.tax : null,
            deliveryFee: o.deliveryFee !== undefined ? o.deliveryFee : null,
            packagingCharges: o.packagingCharges !== undefined ? o.packagingCharges : null,
            discountAmount: o.manualDiscount?.amount !== undefined ? o.manualDiscount.amount : (o.discount > 0 ? o.discount : null),
            discountType: o.manualDiscount?.type || 'fixed'
        });

        // 🟢 SYNC CUSTOMER DATA
        // If order has a uid, fetch the full customer object to enable Khata/Update Profile
        if (o.uid) {
            getDoc(doc(db, 'users', o.uid)).then(snap => {
                if (snap.exists()) {
                    setSelectedCustomer({ id: snap.id, ...snap.data() } as Customer);
                }
            }).catch(err => console.error("Error fetching customer during edit:", err));
        } else {
            setSelectedCustomer(null);
        }

        // 🔵 SYNC STAFF ASSIGNMENT
        if (o.riderId) {
            const currentStaff = {
                id: o.riderId,
                uid: o.riderId,
                displayName: o.riderName,
                name: o.riderName,
                role: o.riderRole || 'waiter'
            };
            setPendingStaffAssignment(currentStaff);

            // If the order is already assigned to the current user, set 'Assign to Me' to true
            if (o.riderId === user?.uid) {
                setAssignToMe(true);
            } else {
                setAssignToMe(false);
            }
        setPendingStaffAssignment(null);
            setAssignToMe(stationConfig.defaultAssignToMe);
        }

        setTempStatus(o.status);
        setShowActiveOrdersModal(false);
        setActiveTab('cart');
    }, [canEditOrder, addNotification, user?.uid, stationConfig.defaultAssignToMe]);

    const clearManualAdjustments = useCallback(() => {
        if (!persistentAdjustments) {
            setManualAdjustments({ tax: null, deliveryFee: null, packagingCharges: null, discountAmount: null, discountType: 'percentage' });
        }
    }, [persistentAdjustments]);

    const handleCancelEdit = useCallback(() => {
        setEditingOrderId(null);
        setOriginalOrder(null);
        setCart([]);
        setTableNumber('');
        setSelectedCustomer(null); // Reset customer
        setCustomerSearchQuery(''); // Clear search query
        setFormData({ fullName: '', phoneNumber: '', whatsappNumber: '', address: '' });
        setIsPaid(stationConfig.defaultPaymentPaid);
        setPaymentMethod(stationConfig.defaultPaymentMethod);
        setIsPartial(false);
        setPartialAmounts({ cash: 0, card: 0, ledger: 0 });
        setPendingStaffAssignment(null);
        setTempStatus(null);
        clearManualAdjustments();
    }, [stationConfig.defaultPaymentPaid, stationConfig.defaultPaymentMethod, clearManualAdjustments]);

    // SYNC FINANCE ACCOUNTS
    useEffect(() => {
        if (!user) return;
        const q = query(
            collection(db, 'finance_accounts')
        );
        const unsub = onSnapshot(q, (snap) => {
            const accs = snap.docs.map(d => ({ id: d.id, ...d.data() } as FinanceAccount));
            const filtered = accs.filter(acc => {
                const isOnlineAcc = acc.type === 'bank' || (acc.type === 'cash' && (
                    acc.name.toLowerCase().includes('online') ||
                    acc.name.toLowerCase().includes('jazz') ||
                    acc.name.toLowerCase().includes('paisa') ||
                    acc.name.toLowerCase().includes('bank') ||
                    acc.name.toLowerCase().includes('card')
                ));

                // Superadmins bypass all filters and see all accounts
                if (role === 'superadmin') {
                    return true;
                }

                // Admins see all online-compatible accounts
                if (role === 'admin') {
                    return isOnlineAcc;
                }

                // Others see ONLY the accounts they have been explicitly granted access to
                return financeAccountAccess && financeAccountAccess.includes(acc.id);
            });
            setFinanceAccounts(filtered);
        });
        return () => unsub();
    }, [user, db, role, financeAccountAccess]);

    // Auto-select first/default account if none selected
    useEffect(() => {
        if (financeAccounts.length > 0 && !onlineAccountId) {
            // Priority 1: Default account set in Staff settings
            if (defaultFinanceAccount) {
                const defaultAcc = financeAccounts.find(a => a.id === defaultFinanceAccount);
                if (defaultAcc) {
                    setOnlineAccountId(defaultAcc.id);
                    return;
                }
            }
            // Priority 2: First available account
            setOnlineAccountId(financeAccounts[0].id);
        }
    }, [financeAccounts, onlineAccountId, defaultFinanceAccount]);
    const handleClearCart = useCallback(() => {
        const isManagement = role === 'superadmin' || role === 'admin' || role === 'manager';
        if (editingOrderId && originalOrder && !isManagement) {
            const hasOriginalItems = cart.some(i => {
                const itemKey = `${i.id}-${i.selectedVariant?.id || 'base'}-${i.selectedFlavor?.id || 'base'}`;
                return originalOrder.items?.some((oi: any) =>
                    `${oi.id || oi.productId}-${oi.selectedVariant?.id || 'base'}-${oi.selectedFlavor?.id || 'base'}` === itemKey
                );
            });

            if (hasOriginalItems) {
                const currentStatus = originalOrder?.status || 'pending';
                const isStatusAllowed = (allowedQuantityReductionStatuses || []).includes(currentStatus);

                if (!isStatusAllowed) {
                    addNotification({
                        title: 'Action Restricted',
                        message: `Cannot clear cart. Original items cannot be removed in "${currentStatus}" status.`,
                        type: 'warning'
                    });
                    return;
                }
            }
        }
        setCart([]);
    }, [cart, editingOrderId, originalOrder, addNotification, role, allowedQuantityReductionStatuses]);

    const prevOrdersRef = useRef<Record<string, any>>({});
    const configRef = useRef(stationConfig);

    useEffect(() => {
        configRef.current = stationConfig;
    }, [stationConfig]);

    const playReadySound = useCallback(() => {
        if (!configRef.current.readyNotifications) return;
        const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
        audio.play().catch(e => console.log('Audio playback blocked:', e));
    }, []);

    const menuItems = useMemo(() => {
        // If showOutOfStockItems is true, we show all products regardless of isAvailable
        const products = stationConfig.showOutOfStockItems
            ? storeProducts
            : storeProducts.filter(i => i.isAvailable);

        const deals = storeDeals.filter(i => i.isActive);
        return [...products, ...deals];
    }, [storeProducts, storeDeals, stationConfig.showOutOfStockItems]);

    const categories = storeCategories;
    const tables = storeTables;
    const settings = storeSettings;

    const [printSettings, setPrintSettings] = useState<any>({
        receipt: { dine_in: true, pickup: true, delivery: true, kiosk: true },
        kot: { dine_in: false, pickup: false, delivery: false, kiosk: false },
        printOnUpdate: true
    });
    const [showPrintSettings, setShowPrintSettings] = useState(false);
    const [showShortcutsHelp, setShowShortcutsHelp] = useState(false);
    const { lastOrder: lastPlacedOrder, printOrder: handlePrint, activePrintType, isPrinting } = useThermalPrint();
    const [showChargeAdjustmentModal, setShowChargeAdjustmentModal] = useState(false);

    const [formData, setFormData] = useState({ fullName: '', phoneNumber: '', whatsappNumber: '', address: '' });
    const [isCreatingCustomer, setIsCreatingCustomer] = useState(false);
    const [isUpdatingCustomer, setIsUpdatingCustomer] = useState(false);
    const [customerActionStatus, setCustomerActionStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
    const searchRef = useRef<HTMLDivElement>(null);
    const [activeTab, setActiveTab] = useState<'menu' | 'cart'>('menu');
    const [isFullScreen, setIsFullScreen] = useState(false);
    const [isDetailsHidden, setIsDetailsHidden] = useState(() => localStorage.getItem('pos_details_hidden') !== 'false');

    // Memoized filtering from Global Store
    const activeOrders = useMemo(() => {
        if (!stationConfig.fetchActiveOrders || !stationConfig.activeOrderTypes) return [];

        const allowedTypes = (role === 'superadmin' || !deliveryMethodAccess)
            ? stationConfig.activeOrderTypes
            : stationConfig.activeOrderTypes.filter(type => deliveryMethodAccess.includes(type));

        return allOrders.filter((o: any) => {
            const badStatuses = ['cancelled', 'rejected', 'returned', 'returned_to_kitchen'];
            if (badStatuses.includes(o.status)) return false;

            const matchesStatus = o.status !== 'completed' || o.paymentStatus === 'unpaid';
            const matchesType = allowedTypes.includes(o.deliveryMethod);
            return matchesStatus && matchesType;
        }).sort((a: any, b: any) => {
            // Prioritize provisional (offline) orders at the top
            if (a.isProvisional && !b.isProvisional) return -1;
            if (!a.isProvisional && b.isProvisional) return 1;

            // Alphanumeric sorting for order numbers (S1-1, 1, 2, etc.)
            const orderA = String(a.orderNumber || '');
            const orderB = String(b.orderNumber || '');
            if (orderA && orderB && orderA !== orderB) {
                return orderB.localeCompare(orderA, undefined, { numeric: true, sensitivity: 'base' });
            }

            // Fallback to timestamp (descending)
            const timeA = a.createdAt?.seconds || 0;
            const timeB = b.createdAt?.seconds || 0;
            return timeB - timeA;
        });
    }, [allOrders, stationConfig.fetchActiveOrders, stationConfig.activeOrderTypes, role, deliveryMethodAccess]);

    const walletOrders = useMemo(() => {
        // Wallet should show ALL orders where payment is pending AND it's assigned to staff
        // It should NOT be restricted by the terminal's active order types
        return allOrders.filter((o: any) => {
            const isUnpaid = o.paymentStatus === 'unpaid';
            const hasRiderDebt = (o.riderPaymentStatus === 'collected' || o.riderPaymentStatus === 'pending');
            const isAssigned = !!o.riderId;
            return (isUnpaid || hasRiderDebt) && isAssigned;
        });
    }, [allOrders]);

    // Waiter-Pilot: Count of orders ready to be served by current user
    const readyOrdersCount = useMemo(() => {
        return activeOrders.filter(o => {
            const isAssignedToMe = (o.riderId === user?.uid || o.riderId === user?.email) && o.riderId;
            if (!isAssignedToMe) return false;

            // Only count if there's something left to serve
            const isFullyServed = o.items?.every((i: any) => i.isServed === true);
            if (isFullyServed) return false;

            // Count if entire order is ready OR if any unserved item is ready
            const isOrderReady = (o.status === 'ready' || o.status === 'out_for_delivery');
            const hasUnservedReadyItems = o.items?.some((i: any) => {
                const total = i.quantity || 1;
                const served = i.servedQuantity || 0;
                const ready = i.isReady ? total : (i.readyQuantity || 0);
                return ready > served;
            });

            return isOrderReady || hasUnservedReadyItems;
        }).length;
    }, [activeOrders, user, stationConfig.readyNotifications, activeBranchId]);

    // KEYBOARD SHORTCUTS IMPLEMENTATION
    useKeyboardShortcuts({
        '/': () => document.getElementById('customer-search-input')?.focus(),
        'ctrl+enter': () => !isPlacing && cart.length > 0 && handlePlaceOrder(),
        'escape': () => {
            if (showActiveOrdersModal) setShowActiveOrdersModal(false);
            else if (showStationSettings) setShowStationSettings(false);
            else if (showPrintSettings) setShowPrintSettings(false);
            else if (showShortcutsHelp) setShowShortcutsHelp(false);
            else if (variantSelectionItem) setVariantSelectionItem(null);
            else if (cart.length > 0) {
                setCart([]);
            }
        },
        'alt+1': () => {
            if (!deliveryMethodAccess || deliveryMethodAccess.length === 0 || deliveryMethodAccess.includes('dine_in')) {
                setOrderType('dine_in');
            }
        },
        'alt+2': () => {
            if (!deliveryMethodAccess || deliveryMethodAccess.length === 0 || deliveryMethodAccess.includes('pickup')) {
                setOrderType('pickup');
            }
        },
        'alt+3': () => {
            if (!deliveryMethodAccess || deliveryMethodAccess.length === 0 || deliveryMethodAccess.includes('delivery')) {
                setOrderType('delivery');
            }
        },
        'alt+f': () => setIsFullScreen(!isFullScreen),
        'alt+h': () => setIsDetailsHidden(!isDetailsHidden),
        'alt+s': () => setShowStationSettings(true),
        'alt+a': () => setShowActiveOrdersModal(true),
        'alt+n': () => document.getElementById('customer-fullname')?.focus(),
        'alt+m': () => document.getElementById('customer-phone')?.focus(),
        'alt+d': () => document.getElementById('delivery-address')?.focus(),
        'alt+e': () => {
            if (activeOrders.length > 0) {
                handleEditOrder(activeOrders[0]);
            }
        },
        '?': () => setShowShortcutsHelp(true),
        'ctrl+p': () => {
            if (lastPlacedOrder) {
                handleManualPrint(lastPlacedOrder, 'customer');
            } else if (activeOrders.length > 0) {
                // Focus on the most recent order but check if it's fresh
                handleManualPrint(activeOrders[0], 'customer');
            }
        },
        'ctrl+k': () => {
            if (lastPlacedOrder) {
                handleManualPrint(lastPlacedOrder, 'kot');
            } else if (activeOrders.length > 0) {
                handleManualPrint(activeOrders[0], 'kot');
            }
        }
    });

    useEffect(() => {
        document.body.style.overflow = isFullScreen ? 'hidden' : 'unset';
        return () => { document.body.style.overflow = 'unset'; };
    }, [isFullScreen]);

    useEffect(() => {
        localStorage.setItem('pos_details_hidden', isDetailsHidden.toString());
    }, [isDetailsHidden]);

    useEffect(() => {
        syncMenu('order-taker', activeBranchId);
        return () => unsyncMenu('order-taker');
    }, [syncMenu, unsyncMenu, activeBranchId]);

    useEffect(() => {
        const handleOnline = () => {
            addNotification({
                title: 'Back Online',
                message: 'Your connection has been restored. Syncing orders...',
                type: 'success'
            });
        };
        const handleOffline = () => {
            addNotification({
                title: 'Working Offline',
                message: 'Connection lost. Orders will be saved locally and sync later.',
                type: 'warning',
                persistent: true
            });
        };
        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);
        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
        };
    }, [addNotification]);

    useEffect(() => {
        const savedPrintSettings = localStorage.getItem('pos_print_settings');
        if (savedPrintSettings) { try { setPrintSettings(JSON.parse(savedPrintSettings)); } catch (e) { } }

        const handleClickOutside = (e: MouseEvent) => { if (searchRef.current && !searchRef.current.contains(e.target as Node)) setShowCustomerSearch(false); };
        document.addEventListener('mousedown', handleClickOutside);

        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, []);

    useEffect(() => {
        localStorage.setItem('pos_assign_to_me', assignToMe.toString());
    }, [assignToMe]);

    // Station Config Lifecycle
    useEffect(() => {
        const stored = localStorage.getItem('pos_station_config');
        if (stored) {
            try {
                const parsed = JSON.parse(stored);
                const mergedConfig = { ...stationConfig, ...parsed };
                setStationConfig(mergedConfig);

                // Set initial operational states based on config
                if (mergedConfig.defaultOrderType) setOrderType(mergedConfig.defaultOrderType);
                if (mergedConfig.defaultPaymentMethod) setPaymentMethod(mergedConfig.defaultPaymentMethod);
                if (mergedConfig.defaultPaymentPaid !== undefined) setIsPaid(mergedConfig.defaultPaymentPaid);

                // Important: Initialize assignment based on config
                if (mergedConfig.defaultAssignToMe !== undefined) {
                    setAssignToMe(mergedConfig.defaultAssignToMe);
                }
            } catch (e) {
                console.error("Config Initialization Error:", e);
            }
        }
    }, []);

    // Sync stationId from profile if changed
    useEffect(() => {
        if (stationId && stationId !== stationConfig.stationId) {
            setStationConfig(prev => ({ ...prev, stationId }));
        }
    }, [stationId]);


    const handleSaveStationConfig = useCallback((newConfig: any) => {
        setStationConfig(newConfig);
        localStorage.setItem('pos_station_config', JSON.stringify(newConfig));

        // Proactive update: If default assignment was changed in settings, update current cart state
        if (newConfig.defaultAssignToMe !== undefined) {
            setAssignToMe(newConfig.defaultAssignToMe);
        }
    }, [stationConfig]);

    const handleSavePrintSettings = useCallback((s: any) => { setPrintSettings(s); localStorage.setItem('pos_print_settings', JSON.stringify(s)); }, []);

    const handleManualPrint = useCallback((o: any, forceTarget?: 'customer' | 'kot' | 'all') => {
        if (forceTarget) {
            handlePrint(o, forceTarget);
            return;
        }
        const type = o.deliveryMethod || o.orderType || 'dine_in';
        const sR = printSettings.receipt[type as keyof typeof printSettings.receipt];
        const sK = printSettings.kot[type as keyof typeof printSettings.kot];
        handlePrint(o, sR && sK ? 'all' : sR ? 'customer' : 'kot');
    }, [handlePrint, printSettings]);

    const handleSettleCash = useCallback(async (orderId: string) => {
        try {
            const order = activeOrders.find(o => o.id === orderId);
            if (!order) return;

            const staffInfo = {
                uid: user?.uid || 'unknown',
                name: name || user?.displayName || user?.email?.split('@')[0] || 'Staff'
            };

            const amount = Number(order.total || 0);

            // 1. Update Order Status
            const orderRef = doc(db, 'orders', orderId);
            await updateDoc(orderRef, {
                paymentStatus: 'paid',
                riderPaymentStatus: 'settled',
                updatedAt: serverTimestamp(),
                timeline: arrayUnion({
                    action: 'payment_status_change',
                    value: 'paid',
                    at: new Date().toISOString(),
                    user: { ...staffInfo, role: 'ledger-settler' },
                    note: 'Settled at Order Taker Wallet'
                })
            });

            // 2. Adjust Wallets
            if (user?.email) {
                const targetAdminEmail = user.email.toLowerCase();
                const adminRef = doc(db, 'admins', targetAdminEmail);

                // Admin gets the cash
                const adminSnap = await getDoc(adminRef);
                if (adminSnap.exists()) {
                    await updateDoc(adminRef, {
                        walletBalance: increment(amount)
                    });
                } else {
                    console.warn(`Admin document for ${targetAdminEmail} not found. Skipping wallet balance update.`);
                }

                // Clear staff debt
                if (order.riderId && order.riderId.toLowerCase() !== targetAdminEmail) {
                    const riderRef = doc(db, 'admins', order.riderId.toLowerCase());
                    const riderSnap = await getDoc(riderRef);
                    if (riderSnap.exists()) {
                        await updateDoc(riderRef, {
                            walletBalance: increment(-amount)
                        });
                    } else {
                        console.warn(`Rider document for ${order.riderId} not found. Skipping wallet balance adjustment.`);
                    }
                }
            }
            // 3. Update Analytics Vault
            try {
                // We pass the updated state (paid) and the previous state (order)

            } catch (aErr) {
                console.error("Analytics update failed during settlement:", aErr);
            }

            addNotification({ title: 'Payment Settled', message: `${amount.toLocaleString()} received.`, type: 'success' });
        } catch (error) {
            console.error("Settlement failed:", error);
            addNotification({ title: 'Error', message: 'Failed to settle payment.', type: 'error' });
        }
    }, [activeOrders, user, name, addNotification]);


    // GLOBAL STORE SYNC
    useEffect(() => {
        sync('order-taker', {
            user,
            role,
            permissions: permissions || [],
            categoryAccess: categoryAccess || [],
            deliveryMethodAccess: deliveryMethodAccess || [],
            activeBranchId,
            businessDate: globalSettings?.businessDate
        });
        return () => unsync('order-taker');
    }, [user, role, permissions, categoryAccess, deliveryMethodAccess, sync, unsync, pulseHours, activeBranchId, globalSettings?.businessDate]);

    // 🌐 Staff Sync Logic
    useEffect(() => {
        const anyAssignmentEnabled = stationConfig.assignStaffDineIn || stationConfig.assignStaffPickup || stationConfig.assignStaffDelivery;

        if (canAssignStaff && anyAssignmentEnabled) {
            syncStaff('order-taker', ALL_STAFF_ROLES, { canAssignStaff, staffRoleAccess: staffRoleAccess || [] }, activeBranchId);
            return () => unsyncStaff('order-taker');
        } else {
            unsyncStaff('order-taker');
        }
    }, [
        canAssignStaff,
        staffRoleAccess,
        syncStaff,
        unsyncStaff,
        stationConfig.assignStaffDineIn,
        stationConfig.assignStaffPickup,
        stationConfig.assignStaffDelivery,
        activeBranchId
    ]);

    // 🔔 Notification Logic
    useEffect(() => {
        if (Object.keys(prevOrdersRef.current).length === 0) {
            activeOrders.forEach(o => prevOrdersRef.current[o.id] = o);
            return;
        }

        activeOrders.forEach((order: any) => {
            const prevOrder = prevOrdersRef.current[order.id];
            if (!prevOrder) {
                prevOrdersRef.current[order.id] = { ...order };
                return;
            }

            const isNewReady = (order.status === 'ready' || order.status === 'out_for_delivery') &&
                (prevOrder.status !== 'ready' && prevOrder.status !== 'out_for_delivery');

            if (isNewReady) {
                const isAuto = order.status === 'out_for_delivery';
                if (configRef.current.showReadyToasts) {
                    addNotification({
                        title: `Order #${order.orderNumber || order.id.slice(-4)} ${isAuto ? 'Dispatched' : 'Ready'}`,
                        message: `Order for ${order.contactInfo?.fullName || 'Walk-in'} is ${isAuto ? 'ready & auto-dispatched!' : 'ready to serve!'}`,
                        type: 'success',
                        persistent: true
                    });
                }
                if (configRef.current.readyNotifications) playReadySound();
            } else {
                order.items?.forEach((item: any, idx: number) => {
                    const prevItem = prevOrder.items?.[idx];
                    if (item.isReady && !prevItem?.isReady) {
                        if (configRef.current.showReadyToasts) {
                            addNotification({
                                title: `Ready: ${item.title}`,
                                message: `Item in Order #${order.orderNumber || order.id.slice(-4)} is ready.`,
                                type: 'info',
                                persistent: false
                            });
                        }
                        if (configRef.current.readyNotifications) playReadySound();
                    }
                });
            }
            prevOrdersRef.current[order.id] = { ...order };
        });
    }, [activeOrders, addNotification]);



    // Reactive Permission Check for Order Type
    // Automatically adjusts active order type and station defaults if permissions change
    useEffect(() => {
        const checkAccess = (type: string) => !deliveryMethodAccess || deliveryMethodAccess.length === 0 || deliveryMethodAccess.includes(type);

        // 1. Validate Active Order Type
        if (!checkAccess(orderType)) {
            let nextType: OrderType = 'dine_in';
            if (!checkAccess('dine_in')) {
                if (deliveryMethodAccess && deliveryMethodAccess.length > 0) {
                    nextType = deliveryMethodAccess[0] as OrderType;
                } else {
                    nextType = 'pickup'; // Absolute fallback
                }
            }
            setOrderType(nextType);
        }

        // 2. Validate Station Config Default
        if (!checkAccess(stationConfig.defaultOrderType)) {
            let nextDefault: OrderType = 'dine_in';
            if (!checkAccess('dine_in')) {
                if (deliveryMethodAccess && deliveryMethodAccess.length > 0) {
                    nextDefault = deliveryMethodAccess[0] as OrderType;
                } else {
                    nextDefault = 'pickup';
                }
            }
            setStationConfig(prev => ({ ...prev, defaultOrderType: nextDefault }));
        }

        // 3. Validate Active Payment Method
        if (stationConfig.enabledPaymentMethods) {
            if (!stationConfig.enabledPaymentMethods.includes(paymentMethod)) {
                setPaymentMethod('cash');
                setIsPaid(stationConfig.defaultPaymentPaid);
            }
        }
    }, [deliveryMethodAccess, orderType, stationConfig.defaultOrderType, stationConfig.enabledPaymentMethods, paymentMethod]);

    const [showAssignStaffModal, setShowAssignStaffModal] = useState(false);
    const [pendingStaffAssignment, setPendingStaffAssignment] = useState<any | null>(null);

    const filteredCategories = useMemo(() => {
        // Superadmins always see all categories
        if (role === 'superadmin' || !categoryAccess || categoryAccess.length === 0) return categories;
        return categories.filter(cat =>
            cat.id === 'deals' ||
            cat.label.toLowerCase() === 'deals' ||
            categoryAccess.includes(cat.id) ||
            categoryAccess.includes(cat.label)
        );
    }, [categories, categoryAccess, role]);

    const filteredItems = useMemo(() => {
        return menuItems
            .filter(item => {
                // Security & Category Access Check (Deals are always public)
                if (item.category !== 'deals' && role !== 'superadmin') {
                    const hasCategoryAccess = !categoryAccess || categoryAccess.length === 0 ||
                        categoryAccess.includes(item.category) ||
                        categories.find(c => c.label === item.category && categoryAccess.includes(c.id));
                    if (!hasCategoryAccess) return false;
                }

                // 2. Category Filter
                if (selectedCategory !== 'all') {
                    const selectedCatObj = categories.find(c => c.id === selectedCategory);
                    const matchesId = item.category === selectedCategory;
                    const matchesLabel = selectedCatObj && item.category === selectedCatObj.label;

                    if (!matchesId && !matchesLabel) return false;
                }

                // 3. Search Query match
                return item.title.toLowerCase().includes(searchQuery.toLowerCase());
            })
            .sort((a, b) => {
                // Always put deals at the end
                if (a.category === 'deals' && b.category !== 'deals') return 1;
                if (a.category !== 'deals' && b.category === 'deals') return -1;

                // Sort by order number (default to 999 if missing so they appear last)
                const orderA = a.order !== undefined && a.order !== null ? a.order : 999;
                const orderB = b.order !== undefined && b.order !== null ? b.order : 999;

                if (orderA !== orderB) return orderA - orderB;

                // Secondary sort by title
                return a.title.localeCompare(b.title);
            });
    }, [menuItems, selectedCategory, searchQuery, categoryAccess, categories, role]);

    const handleSearchCustomers = useCallback(async (qs: string) => {
        const q = qs.trim(); if (!q) { setAllCustomers([]); return; }

        // 2. REMOTE CUSTOMER SEARCH
        if (searchCache[q]) { setAllCustomers(searchCache[q]); setShowCustomerSearch(true); return; }

        setIsCustomerLoading(true);
        try {
            let res: Customer[] = [];
            const isNum = /^\+?[\d\s-]+$/.test(q);
            if (isNum) {
                let c = q.replace(/[\s-+]/g, ''); if (c.startsWith('92')) c = c.slice(2); if (c.startsWith('0')) c = c.slice(1);
                const searchValues = ['0' + c, '+92' + c, '92' + c, c];

                const [phoneSnap, whatsappSnap] = await Promise.all([
                    getDocs(query(collection(db, 'users'), where('phoneNumber', 'in', searchValues), limit(5))),
                    getDocs(query(collection(db, 'users'), where('whatsappNumber', 'in', searchValues), limit(5)))
                ]);

                const resultsMap = new Map();
                phoneSnap.docs.forEach(d => resultsMap.set(d.id, { id: d.id, ...d.data() }));
                whatsappSnap.docs.forEach(d => resultsMap.set(d.id, { id: d.id, ...d.data() }));
                res = Array.from(resultsMap.values()) as Customer[];
            } else {
                if (q.length < 1) return;
                const queryLower = q.toLowerCase();
                const snap = await getDocs(query(collection(db, 'users'), where('searchKeywords', 'array-contains', queryLower), limit(10)));
                res = snap.docs.map(d => ({ id: d.id, ...d.data() } as Customer));

                if (res.length === 0) {
                    const cap = q.charAt(0).toUpperCase() + q.slice(1).toLowerCase();
                    const snapPrefix = await getDocs(query(collection(db, 'users'), where('displayName', '>=', cap), where('displayName', '<=', cap + '\uf8ff'), limit(5)));
                    res = snapPrefix.docs.map(d => ({ id: d.id, ...d.data() } as Customer));
                }
            }
            setAllCustomers(res);
            setSearchCache(p => ({ ...p, [q]: res }));
            setShowCustomerSearch(true);
        } catch (error) {
            console.error(error);
        } finally {
            setIsCustomerLoading(false);
        }
    }, [searchCache]);

    const addToCart = useCallback((item: MenuItem, variant?: Variant, flavor?: Flavor, quantity: number = 1) => {
        if (!variant && item.variants && item.variants.length > 0) { setVariantSelectionItem(item); return; }
        if (!flavor && item.flavors && item.flavors.length > 0) { setVariantSelectionItem(item); return; }
        const config = variant?.inventoryConfig || item.inventoryConfig;
        const tracked = config?.mode === 'stock' || config?.mode === 'ready';
        const stock = config?.currentStock ?? 999;
        setCart(prev => {
            const key = `${item.id}-${variant?.id || 'base'}-${flavor?.id || 'base'}`;
            const existing = prev.find(i => `${i.id}-${i.selectedVariant?.id || 'base'}-${i.selectedFlavor?.id || 'base'}` === key);

            // Holistic Stock Check (Aggregate all flavors if variant or base item stock is tracked)
            if (tracked) {
                const totalInCartForConfig = prev
                    .filter(i => i.id === item.id && (variant ? i.selectedVariant?.id === variant.id : !i.selectedVariant))
                    .reduce((acc, i) => acc + i.quantity, 0);

                if (totalInCartForConfig >= stock) {
                    setAlertModal({
                        isOpen: true,
                        title: 'Stock Limit',
                        message: `Total units available for this ${variant ? 'variant' : 'item'} is ${stock}.`,
                        type: 'warning'
                    });
                    return prev;
                }
            }

            if (existing) {
                return prev.map(i => `${i.id}-${i.selectedVariant?.id || 'base'}-${i.selectedFlavor?.id || 'base'}` === key ? { ...i, quantity: i.quantity + quantity } : i);
            }

            return [...prev, {
                ...item,
                price: variant ? variant.price : item.price,
                selectedVariant: variant,
                selectedFlavor: flavor,
                quantity: quantity,
                costPrice: variant ? (variant.costPrice || item.costPrice || 0) : (item.costPrice || 0)
        } as CartItem];
        });
    }, [role, variantSelectionItem]);


    const updateQuantity = useCallback((key: string, delta: number) => {
        const item = cart.find(i => `${i.id}-${i.selectedVariant?.id || 'base'}-${i.selectedFlavor?.id || 'base'}` === key);
        if (!item) return;

        // [EDIT RESTRICTION LOGIC] - Management can override, others cannot decrease quantity of saved items unless order status is allowed
        const isManagement = role === 'superadmin' || role === 'admin' || role === 'manager';
        if (editingOrderId && originalOrder && !isManagement) {
            const originalItem = originalOrder.items?.find((oi: any) =>
                `${oi.id || oi.productId}-${oi.selectedVariant?.id || 'base'}-${oi.selectedFlavor?.id || 'base'}` === key
            );

            if (originalItem && delta < 0) {
                const originalQty = originalItem.quantity || 0;
                const newQty = item.quantity + delta;

                // Restriction check:
                // 1. If trying to decrease below original quantity
                // 2. AND current order status is NOT in the allowed list for this staff
                if (newQty < originalQty) {
                    const currentStatus = originalOrder?.status || 'pending';
                    const isStatusAllowed = (allowedQuantityReductionStatuses || []).includes(currentStatus);

                    if (!isStatusAllowed) {
                        addNotification({
                            title: 'Action Restricted',
                            message: `Quantity reduction is not allowed for orders in "${currentStatus}" status.`,
                            type: 'warning'
                        });
                        return;
                    }
                }
            }
        }

        setCart(prev => {
            return prev.map(i => {
                if (`${i.id}-${i.selectedVariant?.id || 'base'}-${i.selectedFlavor?.id || 'base'}` === key) {
                    const config = i.selectedVariant?.inventoryConfig || i.inventoryConfig;
                    const stock = config?.currentStock ?? 999;
                    const isTracked = config?.mode === 'stock' || config?.mode === 'ready';

                    if (delta > 0 && isTracked) {
                        const totalInCartForConfig = prev
                            .filter(itemInCart => itemInCart.id === i.id && (i.selectedVariant ? itemInCart.selectedVariant?.id === i.selectedVariant.id : !itemInCart.selectedVariant))
                            .reduce((acc, itemInCart) => acc + itemInCart.quantity, 0);

                        if (totalInCartForConfig + delta > stock) {
                            setAlertModal({
                                isOpen: true,
                                title: 'Limit Exceeded',
                                message: `Total available for this ${i.selectedVariant ? 'variant' : 'item'} is ${stock}!`,
                                type: 'warning'
                            });
                            return i;
                        }
                    }
                    return { ...i, quantity: Math.max(0, i.quantity + delta) };
                }
                return i;
            }).filter(i => i.quantity > 0);
        });
    }, [cart, editingOrderId, originalOrder, addNotification]);


    const subtotal = useMemo(() => cart.reduce((acc, i) => acc + (i.price * i.quantity), 0), [cart]);

    const calculatedTax = (settings?.taxEnabled ?? false) ? subtotal * ((settings?.taxPercentage ?? 0) / 100) : 0;
    const calculatedDeliveryFee = (orderType === 'delivery' && subtotal < (settings?.freeDeliveryMinOrder ?? 0)) ? (settings?.deliveryCharges ?? 0) : 0;
    const calculatedPackagingCharges = settings?.packagingCharges ?? 0;

    const tax = manualAdjustments.tax !== null ? manualAdjustments.tax : calculatedTax;
    const deliveryFee = manualAdjustments.deliveryFee !== null ? manualAdjustments.deliveryFee : calculatedDeliveryFee;
    const packagingCharges = manualAdjustments.packagingCharges !== null ? manualAdjustments.packagingCharges : calculatedPackagingCharges;

    const discountAmount = manualAdjustments.discountAmount || 0;
    const discount = manualAdjustments.discountType === 'percentage'
        ? (subtotal * (discountAmount / 100))
        : discountAmount;

    const total = subtotal + tax + deliveryFee + packagingCharges - discount;


    const handleCreateCustomer = useCallback(async () => {
        if (!formData.phoneNumber || !formData.fullName) {
            setAlertModal({ isOpen: true, title: 'Missing Data', message: "Name and Phone are required to create a profile.", type: 'warning' });
            return;
        }
        setIsCreatingCustomer(true);
        setCustomerActionStatus('loading');
        try {
            // Clean numbers
            let cleanPhone = formData.phoneNumber.replace(/[\s-+]/g, '');
            if (cleanPhone.startsWith('92')) cleanPhone = '0' + cleanPhone.slice(2);

            let cleanWhatsapp = (formData.whatsappNumber || formData.phoneNumber).replace(/[\s-+]/g, '');
            if (cleanWhatsapp.startsWith('92')) cleanWhatsapp = '0' + cleanWhatsapp.slice(2);

            // Check if ANY user has this phone OR whatsapp
            const searchValues = [cleanPhone, cleanWhatsapp];
            const [phoneSnap, whatsappSnap] = await Promise.all([
                getDocs(query(collection(db, 'users'), where('phoneNumber', 'in', searchValues), limit(1))),
                getDocs(query(collection(db, 'users'), where('whatsappNumber', 'in', searchValues), limit(1)))
            ]);

            if (!phoneSnap.empty || !whatsappSnap.empty) {
                const conflict = phoneSnap.docs[0] || whatsappSnap.docs[0];
                setAlertModal({ isOpen: true, title: 'Already Exists', message: `Number belongs to ${conflict.data().displayName || 'another user'}.`, type: 'warning' });
                const existing = { id: conflict.id, ...conflict.data() } as Customer;
                setSelectedCustomer(existing);
                setCustomerActionStatus('error');
                setTimeout(() => setCustomerActionStatus('idle'), 2000);
                return;
            }

            const newUserRef = doc(collection(db, 'users'));
            const customerData = {
                id: newUserRef.id,
                displayName: formData.fullName,
                phoneNumber: cleanPhone,
                whatsappNumber: formData.whatsappNumber || cleanPhone,
                addresses: formData.address ? [{ address: formData.address, isDefault: true }] : [],
                searchKeywords: generateSearchKeywords(formData.fullName, cleanPhone, formData.whatsappNumber),
                createdAt: serverTimestamp(),
                role: 'customer',
                source: 'order-taker-pos'
            };


            await setDoc(newUserRef, customerData);
            setSelectedCustomer(customerData as Customer);
            setCustomerActionStatus('success');
            setTimeout(() => setCustomerActionStatus('idle'), 3000);
            setSearchCache({});
        } catch (e) {
            console.error(e);
            setCustomerActionStatus('error');
            setTimeout(() => setCustomerActionStatus('idle'), 3000);
        } finally {
            setIsCreatingCustomer(false);
        }
    }, [formData, db, setSelectedCustomer, setCustomerActionStatus, setSearchCache, setIsCreatingCustomer]);

    const handleUpdateCustomer = useCallback(async () => {
        if (!selectedCustomer) return;
        if (!formData.phoneNumber || !formData.fullName) {
            setAlertModal({ isOpen: true, title: 'Missing Data', message: "Name and Phone are required to update a profile.", type: 'warning' });
            return;
        }
        setIsUpdatingCustomer(true);
        setCustomerActionStatus('loading');
        try {
            // Clean numbers
            let cleanPhone = formData.phoneNumber.replace(/[\s-+]/g, '');
            if (cleanPhone.startsWith('92')) cleanPhone = '0' + cleanPhone.slice(2);

            let cleanWhatsapp = (formData.whatsappNumber || formData.phoneNumber).replace(/[\s-+]/g, '');
            if (cleanWhatsapp.startsWith('92')) cleanWhatsapp = '0' + cleanWhatsapp.slice(2);

            // Check for uniqueness if changed
            if (cleanPhone !== selectedCustomer.phoneNumber || cleanWhatsapp !== selectedCustomer.whatsappNumber) {
                const validations = [];
                if (cleanPhone !== selectedCustomer.phoneNumber) validations.push({ val: cleanPhone, field: 'phoneNumber', label: 'Phone' });
                if (cleanWhatsapp !== selectedCustomer.whatsappNumber) validations.push({ val: cleanWhatsapp, field: 'whatsappNumber', label: 'WhatsApp' });

                for (const validation of validations) {
                    const qField = query(collection(db, 'users'), where(validation.field, '==', validation.val), limit(1));
                    const snap = await getDocs(qField);
                    const conflict = snap.docs.find(d => d.id !== selectedCustomer.id);

                    if (conflict) {
                        const name = (conflict.data() as any).displayName || 'another user';
                        setAlertModal({
                            isOpen: true,
                            title: 'Conflict',
                            message: `${validation.label} Number (${validation.val}) is already used by "${name}".`,
                            type: 'error'
                        });
                        setCustomerActionStatus('error');
                        setTimeout(() => setCustomerActionStatus('idle'), 2000);
                        return;
                    }
                }
            }

            const userRef = doc(db, 'users', selectedCustomer.id);
            const updateData: any = {
                displayName: formData.fullName,
                phoneNumber: cleanPhone,
                whatsappNumber: cleanWhatsapp,
                searchKeywords: generateSearchKeywords(formData.fullName, cleanPhone, cleanWhatsapp),
                updatedAt: serverTimestamp(),
            };


            // Handle address update
            if (formData.address) {
                const currentAddresses = selectedCustomer.addresses || [];
                const addressIndex = currentAddresses.findIndex((a: any) => a.address === formData.address);
                if (addressIndex === -1) {
                    updateData.addresses = [{ address: formData.address, isDefault: true }, ...currentAddresses.slice(0, 4)];
                }
            }

            await updateDoc(userRef, updateData);
            setSelectedCustomer(prev => prev ? ({ ...prev, ...updateData }) : null);
            setCustomerActionStatus('success');
            setTimeout(() => setCustomerActionStatus('idle'), 3000);
            setSearchCache({});
        } catch (e) {
            console.error(e);
            setCustomerActionStatus('error');
            setTimeout(() => setCustomerActionStatus('idle'), 3000);
        } finally {
            setIsUpdatingCustomer(false);
        }
    }, [selectedCustomer, formData, db, setSelectedCustomer, setCustomerActionStatus, setSearchCache, setIsUpdatingCustomer]);

    const handlePlaceOrder = useCallback(async (confirmedStaff?: any, skipShopCheck = false) => {
        if (cart.length === 0) return;

        // Shop Status Check: Block non-superadmins if shop is closed
        if (!settings?.isOpen && !skipShopCheck) {
            if (role === 'superadmin') {
                setShowClosedShopConfirm(true);
                return;
            } else {
                setAlertModal({
                    isOpen: true,
                    title: 'Shop is Closed',
                    message: "Orders cannot be placed right now because the shop is marked as CLOSED in settings. Please contact the administrator.",
                    type: 'error'
                });
                return;
            }
        }
        const startTime = performance.now();
        console.log("%c🛡️ [Safe-Hybrid Mode] Starting Order Process...", "color: #3b82f6; font-weight: bold;");

        if (orderType === 'dine_in' && stationConfig.requireTableForDineIn && tables.length > 0 && !tableNumber) { setAlertModal({ isOpen: true, title: 'Table Required', message: "Enter Table Number" }); return; }
        if (orderType === 'delivery' && !formData.address) { setAlertModal({ isOpen: true, title: 'Address Required', message: "Enter Address" }); return; }
        if (subtotal < (settings?.minimumOrderAmount ?? 0)) { setAlertModal({ isOpen: true, title: 'Minimum Order', message: `Min ${settings?.minimumOrderAmount} required.` }); return; }

        // Manual Staff Assignment Check
        const requiresAssignment = (
            (orderType === 'dine_in' && stationConfig.assignStaffDineIn) ||
            (orderType === 'pickup' && stationConfig.assignStaffPickup) ||
            (orderType === 'delivery' && stationConfig.assignStaffDelivery)
        );

        // Safeguard: Ensure confirmedStaff is not a React event object
        const isEvent = confirmedStaff && (confirmedStaff.nativeEvent || confirmedStaff.target);
        const validatedStaff = isEvent ? undefined : confirmedStaff;

        if (requiresAssignment && canAssignStaff && !pendingStaffAssignment && !validatedStaff && !assignToMe) {
            setShowAssignStaffModal(true);
            return; // Pause order placement until staff is assigned or skipped
        }

        const activeStaff = confirmedStaff || pendingStaffAssignment;

        // Permission Validation for Order Type
        if (deliveryMethodAccess && deliveryMethodAccess.length > 0 && !deliveryMethodAccess.includes(orderType)) {
            setAlertModal({
                isOpen: true,
                title: 'Access Denied',
                message: `You do not have permission to place ${orderType.replace('_', ' ')} orders.`,
                type: 'error'
            });
            return;
        }

        setIsPlacing(true);

        try {
            const staff = {
                uid: user?.email?.toLowerCase() || user?.uid || 'unknown', // Use email as primary key for admins collection compatibility
                name: name || user?.displayName || user?.email?.split('@')[0] || 'Staff',
                email: user?.email || 'N/A',
                role: role || 'waiter'
            };
            const finalFullName = selectedCustomer ? selectedCustomer.displayName : (formData.fullName || 'Counter Customer');
            const finalPhone = selectedCustomer ? selectedCustomer.phoneNumber : (formData.phoneNumber || '0000000000');
            const finalWhatsapp = selectedCustomer ? selectedCustomer.whatsappNumber : (formData.whatsappNumber || '0000000000');

            // SECURITY: Get REAL number (Local or Cloud)
            const getFinalNumber = async () => {
                const sId = stationConfig.stationId || 'S0';

                // If Local First Mode is active, fetch from Local Server Counter
                if (isLocalFirst && isServerOnline) {
                    try {
                        const res = await fetch(`http://${localServerIp}:3001/api/orders/next-number`);
                        const data = await res.json();
                        if (data.success) return data.orderNumber;
                    } catch (err) {
                        console.error("Local Counter Fetch Failed:", err);
                    }
                }

                if (!navigator.onLine) {
                    const localCount = parseInt(localStorage.getItem('pos_local_counter') || '0') + 1;
                    localStorage.setItem('pos_local_counter', localCount.toString());
                    return `${sId}-${localCount}`;
                }
                try {
                    const counterRef = doc(db, 'settings', 'counters');
                    return await runTransaction(db, async (t) => {
                        const snap = await t.get(counterRef);
                        let n = 1; if (snap.exists()) n = (snap.data().lastOrderNumber || 0) + 1;
                        t.set(counterRef, { lastOrderNumber: n }, { merge: true });
                        return n.toString();
                    });
                } catch (err) {
                    const localCount = parseInt(localStorage.getItem('pos_local_counter') || '0') + 1;
                    localStorage.setItem('pos_local_counter', localCount.toString());
                    return `${sId}-${localCount}`;
                }
            };

            const orderRef = editingOrderId ? doc(db, 'orders', editingOrderId) : doc(collection(db, 'orders'));
            const finalId = orderRef.id;
            const confirmedNumber = editingOrderId ? originalOrder?.orderNumber : await getFinalNumber();

            const baseOrderData = {
                id: finalId,
                contactInfo: { fullName: finalFullName, phoneNumber: finalPhone, whatsappNumber: finalWhatsapp },
                shippingAddress: orderType === 'delivery' ? formData.address : (orderType === 'dine_in' ? `Table No: ${tableNumber}` : 'Pickup at Counter'),
                uid: selectedCustomer?.id || originalOrder?.uid || null,
                items: cart.map(i => {
                    const originalItem = originalOrder?.items?.find((oi: any) =>
                        oi.id === i.id &&
                        (oi.selectedVariant?.id === i.selectedVariant?.id) &&
                        (oi.selectedFlavor?.id === i.selectedFlavor?.id)
                    );

                    const newQty = i.quantity;
                    const oldQty = originalItem?.quantity || 0;
                    const wasReady = originalItem?.isReady === true;
                    const wasServed = originalItem?.isServed === true;

                    const finalIsReady = newQty > oldQty ? false : (i.isReady || false);
                    const finalIsServed = newQty > oldQty ? false : (i.isServed || false);

                    const alreadyReady = originalItem?.readyQuantity || (wasReady ? oldQty : 0);
                    const alreadyServed = originalItem?.servedQuantity || (wasServed ? oldQty : 0);

                    return {
                        id: i.id,
                        title: i.title,
                        price: i.price,
                        quantity: newQty,
                        costPrice: i.costPrice || 0,
                        imageUrl: i.imageUrl || "",
                        category: i.category || "",
                        selectedVariant: i.selectedVariant || null,
                        selectedFlavor: i.selectedFlavor || null,
                        isReady: finalIsReady,
                        readyQuantity: alreadyReady,
                        inventoryDeducted: i.inventoryDeducted || false,
                        deductedQuantity: i.deductedQuantity || oldQty,
                        isServed: finalIsServed,
                        servedQuantity: alreadyServed
                    };
                }),
                categories: Array.from(new Set(cart.map(i => i.category).filter(Boolean))),
                subtotal,
                tax,
                deliveryFee,
                packagingCharges,
                discount,
                total,
                manualDiscount: {
                    amount: manualAdjustments.discountAmount,
                    type: manualAdjustments.discountType
                },
                paymentStatus: isPaid ? 'paid' : (paymentMethod === 'ledger' ? 'ledger' : (isPartial && partialAmounts.ledger > 0 ? 'partial_ledger' : 'unpaid')),
                paymentTiming: originalOrder?.paymentTiming || 'after',
                sessionStartDate: currentResetTimestamp || null,
                createdAt: editingOrderId ? originalOrder?.createdAt : serverTimestamp(),
                paymentMethod: isPartial ? 'split' : paymentMethod,
                paymentSplits: isPartial ? partialAmounts : null,
                deliveryMethod: orderType,
                tableNumber: orderType === 'dine_in' ? tableNumber : null,
                updatedAt: serverTimestamp(),
                orderNumber: confirmedNumber,
                isProvisional: String(confirmedNumber).includes('-'),
                offlineRef: String(confirmedNumber).includes('-') ? confirmedNumber : null,
                branchId: activeBranchId,
                businessDate: globalSettings?.businessDate || new Date().toISOString().split('T')[0],
                isPrinted: !!printSettings.receipt[orderType as keyof typeof printSettings.receipt],
                isKotPrinted: !!printSettings.kot[orderType as keyof typeof printSettings.kot]
            };

            // Staff Assignment (Automatic or Manual)
            if (assignToMe) {
                (baseOrderData as any).riderId = staff.uid;
                (baseOrderData as any).riderName = staff.name;
                (baseOrderData as any).riderRole = staff.role;
            } else if (activeStaff && activeStaff.id) {
                (baseOrderData as any).riderId = activeStaff.id;
                (baseOrderData as any).riderName = activeStaff.displayName || activeStaff.name;
                (baseOrderData as any).riderRole = activeStaff.role;
            }

            // [Assignment Tracking] Track who actually processed/assigned this order
            (baseOrderData as any).assignedById = staff.uid;
            (baseOrderData as any).assignedByName = staff.name;
            (baseOrderData as any).assignedByEmail = staff.email;

            // Trigger Print & Clear UI (After confirmed number)
            const sR = printSettings.receipt[orderType as keyof typeof printSettings.receipt];
            const sK = printSettings.kot[orderType as keyof typeof printSettings.kot];
            const printObj = { ...baseOrderData, orderNumber: confirmedNumber, createdAt: new Date() };

            // Check if we should print (Always on new, Conditional on update)
            const shouldPrint = !editingOrderId || printSettings.printOnUpdate;
            if (shouldPrint && (sR || sK)) {
                handlePrint(printObj, sR && sK ? 'all' : sR ? 'customer' : 'kot');
            }

            // --- LOCAL FIRST LOGIC INTERCEPTION ---
            if (isLocalFirst) {
                // Prepare common local data structure used by both server and browser fallback
                const localOrderData = {
                    ...baseOrderData,
                    orderNumber: confirmedNumber,
                    status: editingOrderId && originalOrder ? (tempStatus || originalOrder.status) : (settings?.orderVerification?.staff ? 'verifying' : 'pending'),
                    source: 'local_pos',
                    processedBy: staff,
                    isProvisional: true, // Mark as local/offline
                    createdAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString(),
                    timeline: [{
                        action: 'order_placed',
                        value: 'pending',
                        at: new Date().toISOString(),
                        user: { uid: staff.uid, name: staff.name, email: user?.email || '', role: role || 'staff' }
                    }]
                };

                const tryBrowserFallback = async () => {
                    try {
                        const browserOrderData = {
                            ...localOrderData,
                            isFallback: true,
                            storedAt: new Date().toISOString()
                        };
                        await BrowserDataService.saveOrder(browserOrderData);
                        addNotification({
                            title: "Saved in Browser",
                            message: `Server unreachable. Order #${confirmedNumber} saved in browser storage.`,
                            type: 'warning',
                            persistent: true
                        });
                        return true;
                    } catch (fallbackErr) {
                        console.error("❌ Browser Storage fallback failed:", fallbackErr);
                        return false;
                    }
                };

                let savedLocally = false;

                if (isServerOnline && localServerIp) {
                    try {
                        console.log("%c📡 [Local First] Sending Order to PouchDB...", "color: #10b981; font-weight: bold;");
                        const response = await fetch(`http://${localServerIp}:3001/api/orders`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(localOrderData)
                        });

                        if (response.ok) {
                            addNotification({
                                title: "Order Placed (Local)",
                                message: `Order #${confirmedNumber} saved on server.`,
                                type: 'success'
                            });
                            savedLocally = true;
                        } else {
                            throw new Error("Server response not OK");
                        }
                    } catch (err) {
                        console.error("❌ Local Server unreachable, trying browser storage:", err);
                        savedLocally = await tryBrowserFallback();
                    }
                } else {
                    // IP not provided or explicitly offline
                    console.warn("⚠️ Local Server IP not set or offline, trying browser storage...");
                    savedLocally = await tryBrowserFallback();
                }

                if (savedLocally) {
                    // UI Reset & Clean-up
                    setCart([]); setOrderSuccess(true); setTimeout(() => setOrderSuccess(false), 2000);
                    setEditingOrderId(null); setOriginalOrder(null); setTableNumber('');
                    setTempStatus(null);
                    setSelectedCustomer(null); setFormData({ fullName: '', phoneNumber: '', whatsappNumber: '', address: '' });
                    setIsPlacing(false); setActiveTab('menu');
                    setPendingStaffAssignment(null);
                    setIsPaid(stationConfig.defaultPaymentPaid);
                    setPaymentMethod(stationConfig.defaultPaymentMethod);
                    setIsPartial(false);
                    setPartialAmounts({ cash: 0, card: 0, ledger: 0 });
                    setOrderType(stationConfig.defaultOrderType);
                    clearManualAdjustments();
                    return; 
                }
                
                // If we reach here, local saving failed completely, fall through to Cloud
                addNotification({
                    title: "Local Sync Unavailable",
                    message: "Could not save locally. Attempting cloud backup...",
                    type: 'error'
                });
            }
            // --- END LOCAL FIRST LOGIC ---

            // 🏁 6. FINALIZE BALANCES (Atomic/Sync before Reset)
            const oldUid = originalOrder?.uid;
            const newUid = baseOrderData.uid;

            // Definition of Ledger Liability: Method is ledger AND Status is NOT paid
            const wasLedgerLiability = originalOrder?.paymentMethod === 'ledger' && originalOrder?.paymentStatus !== 'paid';
            const isNowLedgerLiability = baseOrderData.paymentMethod === 'ledger' && baseOrderData.paymentStatus !== 'paid';

            if (oldUid === newUid) {
                // Case 1: Same Customer
                if (newUid) {
                    const oldLedgerAmount = wasLedgerLiability ? (originalOrder?.total || 0) : (originalOrder?.paymentSplits?.ledger || 0);
                    const newLedgerAmount = isNowLedgerLiability ? baseOrderData.total : (isPartial ? partialAmounts.ledger : 0);
                    const ledgerDiff = Number(newLedgerAmount) - Number(oldLedgerAmount);

                    if (ledgerDiff !== 0) {
                        updateDoc(doc(db, 'users', newUid), {
                            ledgerBalance: increment(ledgerDiff)
                        }).catch(err => console.error("[Ledger Sync] Error:", err));
                    }

                    // If it's a NEW order (not editing), increment totalOrders
                    if (!editingOrderId) {
                        updateDoc(doc(db, 'users', newUid), {
                            totalOrders: increment(1)
                        }).catch(err => console.error("[Order Count] Error:", err));
                    }
                }
            } else {
                // Case 2: Customer Swapped during Edit
                // 2a. Revert old customer if they had a liability or order count
                if (oldUid) {
                    const updatePayload: any = {};
                    if (wasLedgerLiability) updatePayload.ledgerBalance = increment(-(originalOrder?.total || 0));
                    else if (originalOrder?.paymentSplits?.ledger) updatePayload.ledgerBalance = increment(-originalOrder.paymentSplits.ledger);

                    // Since the order is being moved AWAY from this user, decrement their count
                    updatePayload.totalOrders = increment(-1);

                    updateDoc(doc(db, 'users', oldUid), updatePayload).catch(err => console.error("[User Revert] Error:", err));
                }

                // 2b. Add to new customer
                if (newUid) {
                    const updatePayload: any = { totalOrders: increment(1) };
                    if (isNowLedgerLiability) updatePayload.ledgerBalance = increment(baseOrderData.total || 0);
                    else if (isPartial && partialAmounts.ledger > 0) updatePayload.ledgerBalance = increment(partialAmounts.ledger);

                    updateDoc(doc(db, 'users', newUid), updatePayload).catch(err => console.error("[User Sync] Error:", err));
                }
            }

            // Wallet Balance (Cash drawer)
            if (user?.email) {
                // Determine if the order counts as 'Cash in Hand'
                // We exclude 'card' payments as they don't hit the physical cash wallet
                const wasCashPaid = originalOrder?.paymentStatus === 'paid' && originalOrder?.paymentMethod === 'cash';
                const wasCashSplits = originalOrder?.paymentMethod === 'split' && (originalOrder?.paymentSplits?.cash || 0);

                const isNowCashPaid = baseOrderData.paymentStatus === 'paid' && baseOrderData.paymentMethod === 'cash';
                const isNowCashSplits = isPartial && partialAmounts.cash > 0;

                const oldWalletAmount = wasCashPaid ? (originalOrder?.total || 0) : (wasCashSplits || 0);
                const newWalletAmount = isNowCashPaid ? baseOrderData.total : (isNowCashSplits ? partialAmounts.cash : 0);
                const walletDiff = Number(newWalletAmount) - Number(oldWalletAmount);

                if (walletDiff !== 0) {
                    const targetEmail = user.email.toLowerCase();
                    updateDoc(doc(db, 'admins', targetEmail), {
                        walletBalance: increment(walletDiff)
                    }).catch(err => console.error("[Wallet Sync] Failed:", err));

                    // LOG WALLET UPDATE
                    addDoc(collection(db, 'wallet_logs'), {
                        staffId: targetEmail,
                        type: walletDiff > 0 ? 'order_collection' : 'reversal',
                        amount: walletDiff,
                        orderId: finalId,
                        orderNumber: confirmedNumber,
                        timestamp: serverTimestamp(),
                        note: walletDiff > 0 ? `Payment received for order #${confirmedNumber}` : `Reversal of order #${confirmedNumber}`,
                        performedBy: { uid: staff.uid, name: staff.name }
                    }).catch(err => console.error("[Wallet Log] Error:", err));
                }
            }

            // UI Reset & Clean-up
            setCart([]); setOrderSuccess(true); setTimeout(() => setOrderSuccess(false), 2000);
            setEditingOrderId(null); setOriginalOrder(null); setTableNumber('');
            setTempStatus(null);
            setSelectedCustomer(null); setFormData({ fullName: '', phoneNumber: '', whatsappNumber: '', address: '' });
            setIsPlacing(false); setActiveTab('menu');
            setPendingStaffAssignment(null);
            setIsPaid(stationConfig.defaultPaymentPaid);
            setPaymentMethod(stationConfig.defaultPaymentMethod);
            setIsPartial(false);
            setPartialAmounts({ cash: 0, card: 0, ledger: 0 });
            setOrderType(stationConfig.defaultOrderType);
            clearManualAdjustments();

            console.log(`%c🏁 Order Safe-Processed in ${((performance.now() - startTime) / 1000).toFixed(2)}s`, "color: #10b981; font-weight: bold;");

            // Save to DB in background
            const saveToDb = async () => {
                try {
                    const orderSnapshot = orderRef;

                    // SMART STATUS LOGIC: 
                    // If editing and items haven't changed, keep the previous status.
                    let targetStatus = settings?.orderVerification?.staff ? 'verifying' : 'pending';

                    if (editingOrderId && originalOrder) {
                        targetStatus = tempStatus || originalOrder.status;
                        
                        // If user didn't manually change status, check if items changed to potentially reset status
                        if (!tempStatus) {
                            const itemsStructure = (list: any[]) => JSON.stringify(list.map(i => ({ id: i.id, q: i.quantity, v: i.selectedVariant?.id, f: i.selectedFlavor?.id })));
                            const itemsChanged = itemsStructure(baseOrderData.items) !== itemsStructure(originalOrder.items || []);
                            
                            if (itemsChanged) {
                                targetStatus = settings?.orderVerification?.staff ? 'verifying' : 'pending';
                            }
                        }
                    }

                    const finalOrderData: any = { ...baseOrderData, orderNumber: confirmedNumber, status: targetStatus, source: 'order-taker-pos', processedBy: staff };

                    // Online Receiving Account Info
                    if (onlineAccountId) {
                        const selectedAcc = financeAccounts.find(a => a.id === onlineAccountId);
                        if (selectedAcc) {
                            finalOrderData.receivingAccountId = onlineAccountId;
                            finalOrderData.receivingAccountName = selectedAcc.name;
                        }
                    }

                    const timelineUser = {
                        uid: staff.uid,
                        name: staff.name,
                        email: user?.email || '',
                        role: role || 'staff'
                    };

                    const initialTimeline: any[] = [{
                        action: 'order_placed',
                        value: finalOrderData.status,
                        at: new Date().toISOString(),
                        user: timelineUser
                    }];

                    if (editingOrderId) {
                        const currentPaymentStatus = isPaid ? 'paid' : 'unpaid';
                        const paymentChanged = currentPaymentStatus !== originalOrder?.paymentStatus;
                        const targetActionNote = [];
                        if (paymentChanged) targetActionNote.push(isPaid ? 'Paid at Counter' : 'Reversed to Unpaid');
                        if (tempStatus && tempStatus !== originalOrder?.status) targetActionNote.push(`Status changed to ${tempStatus}`);

                        const timelineEntries: any[] = [{
                            action: 'order_updated',
                            value: paymentChanged ? `Modified & Marked ${isPaid ? 'Paid' : 'Unpaid'}` : 'Order Modified',
                            at: new Date().toISOString(),
                            user: timelineUser,
                            note: targetActionNote.join(' | ')
                        }];
                        await updateDoc(orderSnapshot, { ...finalOrderData, timeline: arrayUnion(...timelineEntries) });

                    } else {
                        await setDoc(orderSnapshot, { ...finalOrderData, createdAt: serverTimestamp(), timeline: initialTimeline });
                    }

                    // FINANCE INTEGRATION: Create Pending Voucher for Online Payments
                    const cardAmount = isPartial ? partialAmounts.card : (paymentMethod === 'card' && isPaid ? total : 0);
                    if (cardAmount > 0 && onlineAccountId) {
                        const voucherRef = doc(collection(db, 'finance_transactions'));
                        const selectedAcc = financeAccounts.find(a => a.id === onlineAccountId);

                        // Calculate target business date from counter reset timestamp
                        const targetBusinessDate = currentResetTimestamp
                            ? currentResetTimestamp.toDate().toISOString().split('T')[0]
                            : new Date().toISOString().split('T')[0];

                        await setDoc(voucherRef, {
                            id: voucherRef.id,
                            type: 'income',
                            voucherNo: `OP-${confirmedNumber}`,
                            category: 'Order Payment (Online)',
                            amount: cardAmount,
                            toAccountId: onlineAccountId,
                            accountName: selectedAcc?.name || 'Unknown',
                            date: serverTimestamp(),
                            businessDate: targetBusinessDate,
                            description: `Online payment for Order #${confirmedNumber}`,
                            reference: `ORDER-${confirmedNumber} | ${finalId}`,
                            relatedOrderId: finalId,
                            orderNumber: confirmedNumber,
                            customerName: finalFullName,
                            status: requireOnlineVerification ? 'pending_verification' : 'posted',
                            createdBy: name || 'POS System',
                            source: 'pos',
                            branchId: activeBranchId || 'all',
                            branchIds: activeBranchId ? [activeBranchId] : ['all']
                        });

                        if (requireOnlineVerification) {
                            addNotification({
                                title: 'Finance Notification',
                                message: `Online payment of Rs. ${cardAmount} sent to Finance for verification.`,
                                type: 'info'
                            });
                        } else {
                            // If auto-verified, update account balance immediately
                            await updateDoc(doc(db, 'finance_accounts', onlineAccountId), {
                                balance: increment(cardAmount)
                            }).catch(err => console.error("[Account Sync] Failed:", err));

                            addNotification({
                                title: 'Payment Verified',
                                message: `Online payment of Rs. ${cardAmount} recorded and ledger updated.`,
                                type: 'success'
                            });
                        }
                    }

                    addNotification({
                        title: `Order #${confirmedNumber} Synced`,
                        message: `Order successfully saved to cloud. Total: ${baseOrderData.total}`,
                        type: 'success'
                    });
                } catch (e) {
                    console.error("BG Save Error:", e);
                    addNotification({ title: `Sync Failed: #${confirmedNumber}`, message: `Check your internet.`, type: 'error', persistent: true });
                }
            };
            saveToDb();

        } catch (err) {
            setIsPlacing(false);
            console.error(err);
            alert("Order placement failed. Check connection.");
        }
    }, [cart, settings, role, orderType, stationConfig, tables, tableNumber, formData, subtotal, canAssignStaff, pendingStaffAssignment, assignToMe, deliveryMethodAccess, user, name, selectedCustomer, editingOrderId, originalOrder, db, tax, deliveryFee, packagingCharges, total, isPaid, paymentMethod, printSettings, handlePrint, addNotification, clearManualAdjustments, defaultFinanceAccount, requireOnlineVerification]);

    const handleUpdateOrderStatus = useCallback((newStatus: string) => {
        setTempStatus(newStatus);
    }, []);

    return (
        <>
            <MobileTabSwitcher activeTab={activeTab} setActiveTab={setActiveTab} cartCount={cart.length} />

            <div className={`
                ${isFullScreen
                    ? 'fixed inset-0 z-[100] bg-dark p-2 lg:p-6 flex flex-col lg:grid lg:grid-cols-[1fr_350px] xxl:grid-cols-[1fr_450px] h-[100dvh] w-screen overflow-hidden'
                    : 'flex flex-col lg:grid lg:grid-cols-[1fr_350px] xxl:grid-cols-[1fr_400px] h-full lg:h-[calc(100vh-120px)] pb-10 lg:pb-0'
                }
                gap-2 lg:gap-6 animate-in fade-in slide-in-from-bottom-4 duration-700 w-full max-w-full overflow-hidden no-scrollbar no-print
            `}>

                {/* Products Side */}
                <div className={`flex-1 lg:flex-none flex flex-col gap-2 lg:gap-6 overflow-hidden px-2 lg:px-0 min-w-0 ${activeTab === 'cart' ? 'hidden lg:flex' : 'flex'} relative`}>
                    {!stationConfig.hideHeader ? (
                        <PosHeader
                            orderType={orderType}
                            setOrderType={setOrderType}
                            tableNumber={tableNumber}
                            setTableNumber={setTableNumber}
                            tables={tables}
                            selectedCustomer={selectedCustomer}
                            setSelectedCustomer={setSelectedCustomer}
                            customerSearchQuery={customerSearchQuery}
                            setCustomerSearchQuery={setCustomerSearchQuery}
                            onSearchCustomers={handleSearchCustomers}
                            isCustomerLoading={isCustomerLoading}
                            showCustomerSearch={showCustomerSearch}
                            setShowCustomerSearch={setShowCustomerSearch}
                            filteredCustomers={allCustomers}
                            formData={formData}
                            setFormData={setFormData}
                            searchRef={searchRef as React.RefObject<HTMLDivElement>}
                            onShowActiveOrders={() => setShowActiveOrdersModal(true)}
                            activeOrdersCount={activeOrders.length}
                            onShowServeQueue={() => setShowServeQueue(true)}
                            readyOrdersCount={readyOrdersCount}
                            isFullScreen={isFullScreen}
                            setIsFullScreen={setIsFullScreen}
                            isDetailsHidden={isDetailsHidden}
                            setIsDetailsHidden={setIsDetailsHidden}
                            stationConfig={stationConfig}
                            onOpenSettings={() => setShowStationSettings(true)}
                            restaurantSettings={settings}
                            deliveryMethodAccess={deliveryMethodAccess}
                            onCreateCustomer={handleCreateCustomer}
                            isCreatingCustomer={isCreatingCustomer}
                            onUpdateCustomer={handleUpdateCustomer}
                            isUpdatingCustomer={isUpdatingCustomer}
                            customerActionStatus={customerActionStatus}
                            onShowWallet={() => setShowWalletModal(true)}
                            canAssignStaff={canAssignStaff}
                        />
                    ) : (
                        <button onClick={() => setShowStationSettings(true)} className="absolute top-2 right-2 z-50 size-10 bg-primary/20 backdrop-blur-md border border-primary/20 rounded-full flex items-center justify-center text-primary hover:bg-primary/30 transition-all cursor-pointer shadow-xl shadow-primary/10" title="Open Station Settings (Header Hidden)"><SettingsIcon size={20} className="animate-pulse" /></button>
                    )}
                    <ProductMenu categories={filteredCategories} selectedCategory={selectedCategory} setSelectedCategory={setSelectedCategory} filteredItems={filteredItems} addToCart={addToCart} hideCategories={stationConfig.hideCategories} itemCardDesign={stationConfig.itemCardDesign || 'classic'} />
                </div>
                <div className={`flex-1 lg:flex-none w-full lg:w-auto bg-surface rounded-2xl lg:rounded-[2.5rem] border border-border-subtle flex flex-col overflow-hidden shadow-2xl relative ${activeTab === 'menu' ? 'hidden lg:flex' : 'flex'}`}>
                    <CartSection
                        cart={cart}
                        onClearCart={handleClearCart}
                        updateQuantity={updateQuantity}
                        addToCart={addToCart}
                        orderType={orderType}
                        tableNumber={tableNumber}
                        subtotal={subtotal}
                        tax={tax}
                        taxPercentage={settings?.taxPercentage ?? 0}
                        deliveryFee={deliveryFee}
                        packagingCharges={packagingCharges}
                        total={total}
                        handlePlaceOrder={handlePlaceOrder}
                        isPlacing={isPlacing}
                        orderSuccess={orderSuccess}
                        isPaid={isPaid}
                        setIsPaid={setIsPaid}
                        paymentMethod={paymentMethod}
                        setPaymentMethod={setPaymentMethod}
                        isPartial={isPartial}
                        setIsPartial={setIsPartial}
                        partialAmounts={partialAmounts}
                        setPartialAmounts={setPartialAmounts}
                        selectedCustomer={selectedCustomer}
                        isEditing={!!editingOrderId}
                        onCancelEdit={handleCancelEdit}
                        onOpenPrintSettings={() => setShowPrintSettings(true)}
                        stationConfig={stationConfig}
                        assignToMe={assignToMe}
                        setAssignToMe={setAssignToMe}
                        pendingStaffAssignment={pendingStaffAssignment}
                        onChangeStaff={() => setShowAssignStaffModal(true)}
                        onOpenAdjustments={() => setShowChargeAdjustmentModal(true)}
                        isManualTax={manualAdjustments.tax !== null}
                        isManualDelivery={manualAdjustments.deliveryFee !== null}
                        isManualPackaging={manualAdjustments.packagingCharges !== null}
                        discount={discount}
                        discountAmount={manualAdjustments.discountAmount}
                        discountType={manualAdjustments.discountType}
                        financeAccounts={financeAccounts}
                        onlineAccountId={onlineAccountId}
                        setOnlineAccountId={setOnlineAccountId}
                        canProcessOnlinePayments={permissions?.includes('online_payment') || role === 'superadmin'}
                        canUpdateOrderStatus={canUpdateOrderStatus}
                        originalOrderStatus={tempStatus || originalOrder?.status}
                        onUpdateOrderStatus={handleUpdateOrderStatus}
                        allowedStatusUpdates={allowedStatusUpdates}
                        allowedQuantityReductionStatuses={allowedQuantityReductionStatuses}
                        originalOrderItems={originalOrder?.items}
                    />
                </div>
            </div>
            {isPrinting && lastPlacedOrder && (
                <OrderReceipts
                    order={lastPlacedOrder}
                    settings={settings || globalSettings}
                    receiptSettings={receiptSettings}
                    printType={activePrintType}
                    printSettings={printSettings}
                />
            )}
            <PrintSettingsModal isOpen={showPrintSettings} onClose={() => setShowPrintSettings(false)} settings={printSettings} onSave={handleSavePrintSettings} />
            {showActiveOrdersModal && (
                <ActiveOrdersModal
                    orders={activeOrders}
                    onClose={() => setShowActiveOrdersModal(false)}
                    onEdit={handleEditOrder}
                    onPrint={handleManualPrint}
                    config={stationConfig}
                    onUpdateConfig={handleSaveStationConfig}
                    canEditOrder={canEditOrder}
                />
            )}
            {showServeQueue && (
                <ServeQueueModal
                    orders={activeOrders}
                    onClose={() => setShowServeQueue(false)}
                    currentUser={{ uid: user?.uid, email: user?.email, displayName: name || user?.displayName }}
                    config={stationConfig}
                    onUpdateConfig={handleSaveStationConfig}
                />
            )}
            <WalletModal
                isOpen={showWalletModal}
                onClose={() => setShowWalletModal(false)}
                orders={walletOrders}
                staff={staffMembers}
                onSettle={handleSettleCash}
            />
            <ConfirmationModal
                isOpen={showClosedShopConfirm}
                onClose={() => setShowClosedShopConfirm(false)}
                onConfirm={() => {
                    setShowClosedShopConfirm(false);
                    handlePlaceOrder(undefined, true);
                }}
                title="Shop is Closed"
                message="The shop is currently marked as CLOSED. As a Superadmin, do you want to override this and place the order anyway?"
                confirmText="Yes, Place Order"
                cancelText="Cancel"
                variant="warning"
            />
            <StationSettingsModal isOpen={showStationSettings} onClose={() => setShowStationSettings(false)} config={stationConfig} onSave={handleSaveStationConfig} deliveryMethodAccess={deliveryMethodAccess} />
            <ShortcutsHelpModal isOpen={showShortcutsHelp} onClose={() => setShowShortcutsHelp(false)} />
            {variantSelectionItem && <VariantSelectionModal item={variantSelectionItem} onClose={() => setVariantSelectionItem(null)} onSelect={(v, f, q) => variantSelectionItem && addToCart(variantSelectionItem, v, f, q)} cart={cart} />}
            {alertModal.isOpen && (
                <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-dark/95 backdrop-blur-xl animate-in fade-in duration-300">
                    <div className="w-full max-w-sm bg-surface border border-border-subtle rounded-3xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300">
                        <div className="p-8 text-center">
                            <div className={`size-20 mx-auto rounded-full flex items-center justify-center mb-6 ${alertModal.type === 'error' ? 'bg-red-500/10 text-red-500' : alertModal.type === 'success' ? 'bg-green-500/10 text-green-500' : 'bg-primary/10 text-primary'}`}>
                                {alertModal.type === 'error' ? <AlertTriangle size={40} /> : alertModal.type === 'success' ? <CheckCircle2 size={40} /> : <Info size={40} />}
                            </div>
                            <h3 className="text-xl font-black text-text-main mb-2 uppercase tracking-tight">{alertModal.title}</h3>
                            <p className="text-sm text-text-muted font-bold leading-relaxed">{alertModal.message}</p>
                        </div>
                        <div className="p-6 bg-dark/40 border-t border-border-subtle"><button onClick={() => setAlertModal(prev => ({ ...prev, isOpen: false }))} className="w-full py-4 bg-primary text-black font-black uppercase text-xs tracking-[0.2em] rounded-2xl hover:bg-primary-dark transition-all shadow-xl shadow-primary/20 cursor-pointer">Got it</button></div>
                    </div>
                </div>
            )}
            {/* Staff Assignment Modal */}
            <AssignStaffModal
                isOpen={showAssignStaffModal}
                orderType={orderType}
                staffList={staffMembers}
                activeOrders={allOrders}
                autoFocus={stationConfig.autoFocusActiveOrders}
                onClose={() => {
                    setShowAssignStaffModal(false);
                    setPendingStaffAssignment(null); // If modal is closed without assignment, clear pending
                }}
                onAssign={(staff) => {
                    setShowAssignStaffModal(false);
                    setPendingStaffAssignment(staff);
                    handlePlaceOrder(staff || { skip: true });
                }}
            />
            <ChargeAdjustmentModal
                isOpen={showChargeAdjustmentModal}
                onClose={() => setShowChargeAdjustmentModal(false)}
                currentAdjustments={manualAdjustments}
                calculatedValues={{
                    subtotal,
                    tax: calculatedTax,
                    deliveryFee: calculatedDeliveryFee,
                    packagingCharges: calculatedPackagingCharges,
                    taxPercentage: settings?.taxPercentage ?? 0
                }}
                onSave={setManualAdjustments}
                isPersistent={persistentAdjustments}
                setIsPersistent={setPersistentAdjustments}
                orderType={orderType}
                canAddDiscount={canAddDiscount}
            />
        </>
    );
}
