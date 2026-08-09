import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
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
    addDoc,
    writeBatch
} from 'firebase/firestore';
import { useSearch } from '../context/SearchContext';
import { useAuth } from '../context/AuthContext';
import { AlertTriangle, Info, CheckCircle2, Settings as SettingsIcon, HandCoins, Check, X, Globe, Plus, ChevronLeft, ChevronRight, Utensils, Tag } from 'lucide-react';
import ConfirmationModal from '../components/ui/ConfirmationModal';

// Components
import MobileTabSwitcher from '../components/ordertaker/MobileTabSwitcher';
import PosHeader from '../components/ordertaker/PosHeader';
import ProductMenu from '../components/ordertaker/ProductMenu';
import ScanCentricProductMenu from '../components/ordertaker/ScanCentricProductMenu';
import CartSection from '../components/ordertaker/CartSection';
import ActiveOrdersModal from '../components/ordertaker/ActiveOrdersModal';
import ServeQueueModal from '../components/ordertaker/ServeQueueModal';
import VariantSelectionModal from '../components/ordertaker/VariantSelectionModal';
import { PrintSettingsModal } from '../components/ordertaker/PrintSettingsModal';
import { PrintSelectionModal } from '../components/ordertaker/PrintSelectionModal';
import AssignStaffModal from '../components/ordertaker/AssignStaffModal';
import StationSettingsModal from '../components/ordertaker/StationSettingsModal';
import { ChargeAdjustmentModal } from '../components/ordertaker/ChargeAdjustmentModal';
import { WebsiteOrderAlertModal } from '../components/ordertaker/WebsiteOrderAlertModal';
import OrderDetailsModal from '../components/orders/OrderDetailsModal';
import OrderReceipts from '../components/orders/OrderReceipts';
import { useThermalPrint } from '../hooks/useThermalPrint';
import { useConfig } from '../context/ConfigContext';
import { usePlan } from '../context/PlanContext';

import { useNotificationStore } from '../store/useNotificationStore';
import { generateSearchKeywords } from '../utils/search_utils';
import { processOrderInventory, revertOrderInventory } from '../utils/inventory_control';

import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import { useBarcodeScanner } from '../hooks/useBarcodeScanner';
import { ShortcutsHelpModal } from '../components/ordertaker/ShortcutsHelpModal';
import WalletModal from '../components/ordertaker/WalletModal';
import CustomerEditModal from '../components/customers/CustomerEditModal';
import LedgerSettlementModal from '../components/customers/LedgerSettlementModal';
import { useOrderStore } from '../store/useOrderStore';
import { useMenuStore } from '../store/useMenuStore';
import { useStaffStore, ALL_STAFF_ROLES } from '../store/useStaffStore';
import { BrowserDataService } from '../services/browserDb';
import { useLocalServerStore } from '../store/useLocalServerStore';
import { isTauriEnvironment } from '../utils/tauriUtils';

// Types
import type { FinanceAccount } from '../types/finance';
import type { MenuItem, Customer, CartItem, OrderType, Variant, Flavor } from '../components/ordertaker/types';
import DealConfigurationModal from '../components/ordertaker/DealConfigurationModal';

export default function OrderTaker() {
    const { plan } = usePlan();
    const isRestaurant = !plan?.businessType || plan?.businessType.toLowerCase() === 'restaurant';
    const [searchParams, setSearchParams] = useSearchParams();
    const callerPhone = searchParams.get('callerPhone');
    const callerName = searchParams.get('callerName');
    const processedCallRef = useRef<string | null>(null);
    const { searchQuery, setSearchQuery } = useSearch();
    const { user, deliveryMethodAccess, categoryAccess, permissions, role, name, canAssignStaff, canEditOrder, canUpdateOrderStatus, canAddDiscount, staffRoleAccess, financeAccountAccess, defaultFinanceAccount, requireOnlineVerification, activeBranchId, stationId, allowedStatusUpdates, allowedQuantityReductionStatuses, businessId, websiteOrdersOnly } = useAuth();
    const { features, settings: globalSettings, receiptSettings } = useConfig();
    const {
        products: storeProducts,
        deals: storeDeals,
        categories: storeCategories,
        tables: storeTables,
        restaurantSettings: storeSettings,
        sync: syncMenu,
        unsync: unsyncMenu
    } = useMenuStore();

    const { isLocalFirst: storeIsLocalFirst, localServerIp, isServerOnline, isLocalServerEnabled: storeIsLocalServerEnabled, isMongoLocalEnabled: storeIsMongoLocalEnabled, mongoIp, isMongoOnline, isSqliteLocalEnabled: storeIsSqliteLocalEnabled, isSqliteCloudSyncEnabled: storeIsSqliteCloudSyncEnabled } = useLocalServerStore();
    
    // Force disable local features if the global feature flag is off
    const isLocalFirst = features.localServer && storeIsLocalFirst;
    const isLocalServerEnabled = features.localServer && storeIsLocalServerEnabled;
    const isMongoLocalEnabled = features.localServer && storeIsMongoLocalEnabled;
    const isSqliteLocalEnabled = features.localServer && storeIsSqliteLocalEnabled;
    const isSqliteCloudSyncEnabled = storeIsSqliteCloudSyncEnabled;

    const [isOnline, setIsOnline] = useState(navigator.onLine);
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

    const updateLocalStaffWallet = useCallback(async (staffEmail: string, incrementValue: number, type: string, orderId: string, orderNumber: string, note: string) => {
        if (incrementValue === 0) return;

        // --- SQLITE MODE ---
        if (isSqliteLocalEnabled) {
            try {
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.initialize();

                const emailKey = staffEmail.toLowerCase().trim();
                const rows = await sqliteService.query('SELECT data FROM admins WHERE id = ?', [emailKey]);
                if (rows.length > 0) {
                    const staffData = JSON.parse(rows[0].data);
                    const currentBalance = staffData.walletBalance || 0;
                    staffData.walletBalance = Number(currentBalance) + Number(incrementValue);
                    staffData.updatedAt = new Date().toISOString();

                    const walletLogId = `log_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                    const walletLogData = {
                        id: walletLogId,
                        staffId: emailKey,
                        type,
                        amount: Number(incrementValue),
                        orderId,
                        orderNumber,
                        timestamp: new Date().toISOString(),
                        note,
                        performedBy: {
                            uid: user?.uid || 'unknown',
                            name: name || user?.displayName || user?.email?.split('@')[0] || 'admin'
                        }
                    };

                    let syncStatus = isSqliteCloudSyncEnabled ? 'pending' : 'synced';
                    if (isSqliteCloudSyncEnabled && isOnline) {
                        try {
                            const { doc, updateDoc, serverTimestamp, setDoc } = await import('firebase/firestore');
                            await updateDoc(doc(db, 'admins', emailKey), {
                                walletBalance: staffData.walletBalance,
                                updatedAt: serverTimestamp()
                            });
                            
                            // Immediately sync the log
                            await setDoc(doc(db, 'wallet_logs', walletLogId), {
                                ...walletLogData,
                                timestamp: serverTimestamp()
                            });
                            
                            syncStatus = 'synced';
                        } catch (fbErr) {
                            console.error('[updateLocalStaffWallet SQLite Cloud Sync failed]', fbErr);
                        }
                    }

                    // Save staff balance update
                    await sqliteService.run(
                        'INSERT INTO admins (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [emailKey, JSON.stringify(staffData), staffData.updatedAt, syncStatus]
                    );

                    // Save wallet log to local SQLite
                    await sqliteService.run(
                        'INSERT INTO walletlogs (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?)',
                        [walletLogId, JSON.stringify(walletLogData), new Date().toISOString(), syncStatus]
                    );

                    console.log(`Successfully updated SQLite staff wallet balance and log for ${emailKey}`);
                } else {
                    console.warn('Staff member not found in SQLite:', emailKey);
                }
            } catch (_err) {
                console.error('Failed to update SQLite staff wallet:', _err);
            }
            return;
        }

        // --- MONGO MODE ---
        if (!isMongoLocalEnabled) return;
        
        try {
            const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
            if (isTauri) {
                const { mongoService } = await import('../services/mongoService');
                const staffList = await mongoService.find('admins', { email: staffEmail.toLowerCase() }).catch(() => []);
                const staffObj = staffList.length > 0 ? staffList[0] : null;
                const newBalance = Number(staffObj?.walletBalance || 0) + Number(incrementValue);
                if (staffObj) {
                    await mongoService.updateOne('admins', { email: staffEmail.toLowerCase() }, { ...staffObj, walletBalance: newBalance, updatedAt: new Date().toISOString() }, true);
                }
                const walletLogId = `log_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                const walletLogData = {
                    id: walletLogId,
                    staffId: staffEmail.toLowerCase(),
                    type,
                    amount: Number(incrementValue),
                    orderId,
                    orderNumber,
                    timestamp: new Date().toISOString(),
                    note,
                    performedBy: {
                        uid: user?.uid || 'unknown',
                        name: name || user?.displayName || user?.email?.split('@')[0] || 'admin'
                    }
                };
                await mongoService.updateOne('walletlogs', { id: walletLogId }, walletLogData, true);
                return;
            }

            const activeIp = mongoIp || localServerIp || '127.0.0.1';
            const targetIp = (activeIp === 'localhost' || activeIp === '127.0.0.1') ? '127.0.0.1' : activeIp;
            const baseUrl = `http://${targetIp}:3001`;
            
            // 1. Update Balance
            await fetch(`${baseUrl}/api/admins/${staffEmail}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ walletBalanceIncrement: incrementValue })
            });

            // 2. Log Transaction
            await fetch(`${baseUrl}/api/wallet_logs`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    staffId: staffEmail,
                    type,
                    amount: incrementValue,
                    orderId,
                    orderNumber,
                    timestamp: new Date().toISOString(),
                    note,
                    performedBy: { uid: user?.uid || 'unknown', name: name || user?.displayName || user?.email?.split('@')[0] }
                })
            });
        } catch (_err) {
            console.error('Local wallet update failed:', _err);
        }
    }, [isSqliteLocalEnabled, isSqliteCloudSyncEnabled, isOnline, db, isMongoLocalEnabled, mongoIp, localServerIp, user, name]);

    const [allCustomers, setAllCustomers] = useState<Customer[]>([]);
    const [isCustomerLoading, setIsCustomerLoading] = useState(false);
    const [searchCache, setSearchCache] = useState<Record<string, Customer[]>>({});
    const addNotification = useNotificationStore(state => state.addNotification);
    const removeNotification = useNotificationStore(state => state.removeNotification);
    const [selectedCategory, setSelectedCategory] = useState('all');
    const [tabs, setTabs] = useState<{ id: string }[]>([{ id: '1' }]);
    const [activeTabId, setActiveTabId] = useState<string>('1');
    const [tabData, setTabData] = useState<Record<string, any>>({});

    const tabsScrollRef = useRef<HTMLDivElement>(null);
    const cashInputRef = useRef<HTMLInputElement>(null);
    const doneButtonRef = useRef<HTMLButtonElement>(null);
    const [showTabsLeftArrow, setShowTabsLeftArrow] = useState(false);
    const [showTabsRightArrow, setShowTabsRightArrow] = useState(false);

    const checkTabsScroll = useCallback(() => {
        if (tabsScrollRef.current) {
            const { scrollLeft, scrollWidth, clientWidth } = tabsScrollRef.current;
            setShowTabsLeftArrow(scrollLeft > 10);
            setShowTabsRightArrow(scrollLeft < scrollWidth - clientWidth - 10);
        }
    }, []);

    useEffect(() => {
        const scrollEl = tabsScrollRef.current;
        if (scrollEl) {
            checkTabsScroll();
            scrollEl.addEventListener('scroll', checkTabsScroll);
            window.addEventListener('resize', checkTabsScroll);
            return () => {
                scrollEl.removeEventListener('scroll', checkTabsScroll);
                window.removeEventListener('resize', checkTabsScroll);
            };
        }
    }, [checkTabsScroll, tabs, activeTabId, tabData]);

    const scrollTabs = (direction: 'left' | 'right') => {
        if (tabsScrollRef.current) {
            const scrollAmount = 200;
            tabsScrollRef.current.scrollBy({
                left: direction === 'left' ? -scrollAmount : scrollAmount,
                behavior: 'smooth'
            });
        }
    };

    const [cart, setCart] = useState<CartItem[]>([]);
    const [globalPriceMode, setGlobalPriceMode] = useState<'retail' | 'wholesale' | 'cost' | 'company'>('retail');
    const [orderType, setOrderType] = useState<OrderType>('dine_in');
    const [tableNumber, setTableNumber] = useState('');
    const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
    const [showCustomerEditModal, setShowCustomerEditModal] = useState(false);
    const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
    const [showLedgerModal, setShowLedgerModal] = useState(false);
    const [assignToMe, setAssignToMe] = useState(false);
    const [isPlacing, setIsPlacing] = useState(false);
    const [orderSuccess, setOrderSuccess] = useState(false);
    const [showCustomerSearch, setShowCustomerSearch] = useState(false);
    const [customerSearchQuery, setCustomerSearchQuery] = useState('');
    const [isPaid, setIsPaid] = useState(false);
    const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card' | 'ledger'>('cash');
    const [generalNote, setGeneralNote] = useState('');

    const [isPartial, setIsPartial] = useState(false);
    const [partialAmounts, setPartialAmounts] = useState({ cash: 0, card: 0, ledger: 0 });
    const [localBusinessDate, setLocalBusinessDate] = useState<string | null>(null);

    // 💵 Cash Calculator Checkout States
    const [showCheckoutModal, setShowCheckoutModal] = useState(false);
    const [checkoutPhase, setCheckoutPhase] = useState<'input' | 'success'>('input');
    const [cashReceived, setCashReceived] = useState<string>('');
    const [calculatedChange, setCalculatedChange] = useState<number>(0);
    const [checkoutParams, setCheckoutParams] = useState<{ confirmedStaff?: any; skipShopCheck?: boolean; overridePrintTarget?: 'customer' | 'kot' | 'all' | 'none' } | null>(null);

    // Fetch Local Branch Business Date from MongoDB local server
    useEffect(() => {
        if (!isMongoLocalEnabled || !mongoIp || !activeBranchId || activeBranchId === 'all') {
            setLocalBusinessDate(null);
            return;
        }

        let active = true;
        const fetchBranchSettings = async () => {
            try {
                const targetIp = (mongoIp === 'localhost' || mongoIp === '127.0.0.1') ? '127.0.0.1' : mongoIp;
                const response = await fetch(`http://${targetIp}:3001/api/branches`);
                const data = await response.json();
                if (data.success && active) {
                    const currentBranch = data.data.find((b: any) => b.id === activeBranchId);
                    if (currentBranch && currentBranch.businessDate) {
                        setLocalBusinessDate(currentBranch.businessDate);
                    }
                }
            } catch (_err) {
                console.error('Failed to fetch local branch settings:', _err);
            }
        };

        fetchBranchSettings();
        const intervalId = setInterval(fetchBranchSettings, 1500);
        return () => {
            active = false;
            clearInterval(intervalId);
        };
    }, [activeBranchId, isMongoLocalEnabled, mongoIp]);

    // Switch default orderType to 'pickup' in scan-centric mode on load
    useEffect(() => {
        if (features.scanCentricMode) {
            setOrderType(prev => prev === 'dine_in' ? 'pickup' : prev);
        }
    }, [features.scanCentricMode]);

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

    const [deliveryPartners, setDeliveryPartners] = useState<any[]>([]);
    const [selectedPartner, setSelectedPartner] = useState<any | null>(null);

    useEffect(() => {
        if (defaultFinanceAccount && !onlineAccountId) {
            setOnlineAccountId(defaultFinanceAccount);
        }
    }, [defaultFinanceAccount]);

    const allOrders = useOrderStore(state => state.orders);
    const sync = useOrderStore(state => state.sync);
    const unsync = useOrderStore(state => state.unsync);
    const currentResetTimestamp = useOrderStore(state => state.currentResetTimestamp);
    const localResetTimestamp = useOrderStore(state => state.localResetTimestamp);

    const [showActiveOrdersModal, setShowActiveOrdersModal] = useState(false);
    const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
    const [originalOrder, setOriginalOrder] = useState<any>(null);
    const [selectedOrder, setSelectedOrder] = useState<any | null>(null);
    const [variantSelectionItem, setVariantSelectionItem] = useState<MenuItem | null>(null);
    const [showStationSettings, setShowStationSettings] = useState(false);
    const [showServeQueue, setShowServeQueue] = useState(false);
    const [showWalletModal, setShowWalletModal] = useState(false);
    const [tempStatus, setTempStatus] = useState<string | null>(null);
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
        deductFromWallet: true
    });

    const [deductInfo, setDeductInfo] = useState<{ email: string, amount: number, shouldDeduct: boolean, isRestore?: boolean } | null>(null);

    const staffMembers = useStaffStore(state => state.staffMembers);
    const syncStaff = useStaffStore(state => state.sync);
    const unsyncStaff = useStaffStore(state => state.unsync);

    const [alertModal, setAlertModal] = useState<{ isOpen: boolean; title: string; message: string; type?: 'error' | 'warning' | 'success' }>({
        isOpen: false, title: '', message: '', type: 'warning'
    });
    const [showClosedShopConfirm, setShowClosedShopConfirm] = useState(false);
    const [customizingItem, setCustomizingItem] = useState<CartItem | null>(null);
    const [openPriceItem, setOpenPriceItem] = useState<{
        item: MenuItem;
        variant?: Variant;
        flavor?: Flavor;
        quantity: number;
        clearSearch: boolean;
    } | null>(null);
    const [customPriceVal, setCustomPriceVal] = useState<string>('');
    const [configuringDeal, setConfiguringDeal] = useState<{
        deal: MenuItem,
        currentStep: number,
        selections: any[]
    } | null>(null);

    const [swappingItem, setSwappingItem] = useState<{
        cartItemKey: string;
        itemIndex: number;
        originalProductTitle: string;
        originalPrice: number;
    } | null>(null);

    const [discountingCartItem, setDiscountingCartItem] = useState<{
        key: string;
        item: CartItem;
    } | null>(null);

    const [discountModalType, setDiscountModalType] = useState<'percentage' | 'fixed'>('fixed');
    const [discountModalVal, setDiscountModalVal] = useState<string>('');

    useEffect(() => {
        if (discountingCartItem) {
            setDiscountModalType(discountingCartItem.item.cartDiscountType || 'fixed');
            setDiscountModalVal(
                discountingCartItem.item.cartDiscountValue !== undefined && discountingCartItem.item.cartDiscountValue > 0
                    ? discountingCartItem.item.cartDiscountValue.toString()
                    : ''
            );
        }
    }, [discountingCartItem]);

    const isDynamicDeal = (item: MenuItem) => {
        return item.items?.some(i => i.selectionType === 'category' || i.isFlavorDynamic);
    };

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
        itemCardDesign: 'modern' as 'classic' | 'modern' | 'compact' | 'text',
        gridColumns: 4 as number,
        showCartImages: true,
        showWallet: !!canAssignStaff,
        showServeQueue: true,
        showOutOfStockItems: false,
        showPartnerDropdown: true,
        showActiveOrdersPrint: true,
        onlinePaymentAllowed: !!(permissions?.includes('online_payment') || permissions?.includes('order-taker') || role === 'superadmin' || role === 'admin' || role === 'manager'),
        stationId: stationId || 'S1',
        useCheckoutCalculator: true
    });
    // Website Order Notification Management
    // Using simple status checks instead of local ack for better sync across devices

    // Auto-sync active order types with staff permissions by default
    useEffect(() => {
        const defaultAll = ['dine_in', 'pickup', 'delivery', 'kiosk'];
        const isSuper = role === 'superadmin' || role === 'admin';
        
        setStationConfig(prev => {
            // Only auto-initialize if it's currently at the hardcoded default ['dine_in']
            if (prev.activeOrderTypes.length === 1 && prev.activeOrderTypes[0] === 'dine_in') {
                if (isSuper || !deliveryMethodAccess || deliveryMethodAccess.length === 0) {
                    return { ...prev, activeOrderTypes: defaultAll };
                } else {
                    return { ...prev, activeOrderTypes: deliveryMethodAccess };
                }
            }
            return prev;
        });
    }, [deliveryMethodAccess, role]);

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
        setGeneralNote(o.kitchenInstructions || o.deliveryInstructions || o.instructions || '');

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
            }).catch(_err => addNotification({ title: 'Error', message: 'Error fetching customer during edit.', type: 'error' }));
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
        } else {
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
        setGeneralNote('');
        clearManualAdjustments();
    }, [stationConfig.defaultPaymentPaid, stationConfig.defaultPaymentMethod, clearManualAdjustments]);

    // SYNC FINANCE ACCOUNTS
    useEffect(() => {
        if (!user) return;

        let active = true;

        if (isSqliteLocalEnabled) {
            const fetchSqliteAccounts = async () => {
                try {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();
                    const rows = await sqliteService.query('SELECT data FROM financeaccounts');
                    const rawAccounts = rows.map(r => JSON.parse(r.data));
                    const mappedAccounts = rawAccounts.map((acc: any) => ({
                        id: acc.id || acc._id,
                        name: acc.name,
                        type: acc.type,
                        category: acc.category,
                        balance: acc.balance || 0,
                        status: acc.status || 'active',
                        branchId: acc.branchId,
                        businessId: acc.businessId
                    } as FinanceAccount));

                    const filtered = mappedAccounts.filter((acc: FinanceAccount) => {
                        const matchesBranch = !activeBranchId || activeBranchId === 'all' || acc.branchId === activeBranchId || (acc.branchIds && acc.branchIds.includes(activeBranchId));
                        if (!matchesBranch) return false;

                        const isOnlineAcc = acc.type === 'bank' || (acc.type === 'cash' && (
                            acc.name.toLowerCase().includes('online') ||
                            acc.name.toLowerCase().includes('jazz') ||
                            acc.name.toLowerCase().includes('paisa') ||
                            acc.name.toLowerCase().includes('bank') ||
                            acc.name.toLowerCase().includes('card')
                        ));

                        if (role === 'superadmin') return true;
                        if (role === 'admin') return isOnlineAcc;
                        return financeAccountAccess && financeAccountAccess.includes(acc.id);
                    });

                    if (active) setFinanceAccounts(filtered);
                } catch (_err) {
                    console.error('SQLite accounts fetch failed:', _err);
                }
            };

            fetchSqliteAccounts();
            const intervalId = setInterval(fetchSqliteAccounts, 3000);
            return () => {
                active = false;
                clearInterval(intervalId);
            };
        } else if (isMongoLocalEnabled) {
            const fetchLocalAccounts = async () => {
                try {
                    const targetIp = (mongoIp === 'localhost' || mongoIp === '127.0.0.1' || !mongoIp) ? (localServerIp || '127.0.0.1') : mongoIp;
                    const response = await fetch(`http://${targetIp}:3001/api/finance_accounts`);
                    const data = await response.json();
                    if (data.success && active) {
                        const rawAccounts = data.data || [];
                        const mappedAccounts = rawAccounts.map((acc: any) => ({
                            id: acc.id || acc._id,
                            name: acc.name,
                            type: acc.type,
                            category: acc.category,
                            balance: acc.balance || 0,
                            status: acc.status || 'active',
                            branchId: acc.branchId,
                            businessId: acc.businessId
                        } as FinanceAccount));

                        const filtered = mappedAccounts.filter((acc: FinanceAccount) => {
                            // 1. Branch Filter (strictly match selected branch)
                            const matchesBranch = !activeBranchId || activeBranchId === 'all' || acc.branchId === activeBranchId || (acc.branchIds && acc.branchIds.includes(activeBranchId));
                            if (!matchesBranch) return false;

                            // 2. Role / Access Filter
                            const isOnlineAcc = acc.type === 'bank' || (acc.type === 'cash' && (
                                acc.name.toLowerCase().includes('online') ||
                                acc.name.toLowerCase().includes('jazz') ||
                                acc.name.toLowerCase().includes('paisa') ||
                                acc.name.toLowerCase().includes('bank') ||
                                acc.name.toLowerCase().includes('card')
                            ));

                            if (role === 'superadmin') return true;
                            if (role === 'admin') return isOnlineAcc;
                            return financeAccountAccess && financeAccountAccess.includes(acc.id);
                        });

                        setFinanceAccounts(filtered);
                    }
                } catch (_err) {
                    console.error('Local accounts fetch failed:', _err);
                }
            };

            fetchLocalAccounts();
            
            // Set up a 1.5-second polling for local mode
            const intervalId = setInterval(fetchLocalAccounts, 1500);
            return () => {
                active = false;
                clearInterval(intervalId);
            };
        } else {
            const q = query(
                collection(db, 'finance_accounts')
            );
            const unsub = onSnapshot(q, (snap) => {
                if (!active) return;
                const accs = snap.docs.map(d => ({ id: d.id, ...d.data() } as FinanceAccount));
                const filtered = accs.filter(acc => {
                    // 1. Branch Filter (strictly match selected branch)
                    const matchesBranch = !activeBranchId || activeBranchId === 'all' || acc.branchId === activeBranchId || (acc.branchIds && acc.branchIds.includes(activeBranchId));
                    if (!matchesBranch) return false;

                    // 2. Role / Access Filter
                    const isOnlineAcc = acc.type === 'bank' || (acc.type === 'cash' && (
                        acc.name.toLowerCase().includes('online') ||
                        acc.name.toLowerCase().includes('jazz') ||
                        acc.name.toLowerCase().includes('paisa') ||
                        acc.name.toLowerCase().includes('bank') ||
                        acc.name.toLowerCase().includes('card')
                    ));

                    if (role === 'superadmin') return true;
                    if (role === 'admin') return isOnlineAcc;
                    return financeAccountAccess && financeAccountAccess.includes(acc.id);
                });
                setFinanceAccounts(filtered);
            });
            return () => {
                active = false;
                unsub();
            };
        }
    }, [user, db, role, JSON.stringify(financeAccountAccess || []), isMongoLocalEnabled, isSqliteLocalEnabled, mongoIp, localServerIp, activeBranchId]);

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
        audio.play().catch(() => {});
    }, []);

    const menuItems = useMemo(() => {
        // If showOutOfStockItems is true, we show all products regardless of isAvailable
        const products = stationConfig.showOutOfStockItems
            ? storeProducts
            : storeProducts.filter(i => i.isAvailable);

        const deals = storeDeals.filter(i => i.isActive);
        return [...products, ...deals];
    }, [storeProducts, storeDeals, stationConfig.showOutOfStockItems]);
    
    const hasCustomizableItems = useMemo(() => {
        return menuItems.some(item => item.isCustomizable);
    }, [menuItems]);

    const categories = storeCategories;
    const tables = storeTables;
    const settings = storeSettings;

    const [printSettings, setPrintSettings] = useState<any>({
        receipt: { dine_in: true, pickup: true, delivery: true, kiosk: true },
        kot: { dine_in: false, pickup: false, delivery: false, kiosk: false },
        printOnUpdate: true,
        askEverytime: false
    });
    const [showPrintSettings, setShowPrintSettings] = useState(false);
    const [showPrintSelectionModal, setShowPrintSelectionModal] = useState(false);
    const [pendingOrderParams, setPendingOrderParams] = useState<{ confirmedStaff?: any; skipShopCheck?: boolean } | null>(null);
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

        const isSuper = role === 'superadmin' || role === 'admin';
        const allowedTypes = (isSuper || !deliveryMethodAccess || deliveryMethodAccess.length === 0)
            ? stationConfig.activeOrderTypes
            : stationConfig.activeOrderTypes.filter(type => deliveryMethodAccess.includes(type));

        return allOrders.filter((o: any) => {
            const badStatuses = ['cancelled', 'rejected', 'returned', 'returned_to_kitchen'];
            if (badStatuses.includes(o.status)) return false;

            // Show if it's NOT completed OR if it's completed but unpaid (ledger/credit)
            const matchesStatus = o.status !== 'completed' || o.paymentStatus === 'unpaid';
            
            // Branch Check (Critical for Modal consistency)
            const matchesBranch = !activeBranchId || activeBranchId === 'all' || o.branchId === activeBranchId;
            
            const isWebsiteStaff = permissions?.includes('website_orders_only');
            if (isWebsiteStaff && o.source !== 'website' && o.source !== 'qr') return false;

            const matchesType = allowedTypes.includes(o.deliveryMethod || 'dine_in');

            return matchesStatus && matchesType && matchesBranch;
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

    // Website Orders: Pending orders from the website or QR for authorized staff
    const pendingWebsiteOrders = useMemo(() => {
        const allowedRoles = ['superadmin', 'admin', 'manager', 'general_manager', 'cashier'];
        const isAuthorizedRole = allowedRoles.includes(role || '');
        const hasSpecificPermission = permissions?.includes('website_orders_only');
        
        if (!isAuthorizedRole && !hasSpecificPermission) return [];

        return allOrders.filter(o => 
            (o.source === 'website' || o.source === 'qr') && 
            o.status === 'verifying' &&
            (!activeBranchId || activeBranchId === 'all' || o.branchId === activeBranchId)
        );
    }, [allOrders, permissions, activeBranchId, role]);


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
    }, [syncMenu, unsyncMenu, activeBranchId, isLocalFirst, isServerOnline, isMongoLocalEnabled, isMongoOnline]);

    // SYNC DELIVERY PARTNERS
    useEffect(() => {
        if (!activeBranchId || activeBranchId === 'all') {
            setDeliveryPartners([]);
            return;
        }

        if (isMongoLocalEnabled && mongoIp) {
            const fetchLocalPartners = async () => {
                try {
                    const targetIp = (mongoIp === 'localhost' || mongoIp === '127.0.0.1') ? '127.0.0.1' : mongoIp;
                    const response = await fetch(`http://${targetIp}:3001/api/delivery-partners?scope=${activeBranchId}`);
                    const data = await response.json();
                    if (data.success) {
                        setDeliveryPartners(data.data);
                    }
                } catch (_err) {
                    console.error('Local partners fetch failed:', _err);
                }
            };
            fetchLocalPartners();
        } else {
            const q = query(
                collection(db, 'delivery_partners'),
                where('scope', '==', activeBranchId)
            );

            const unsub = onSnapshot(q, (snap) => {
                const partners = snap.docs.map(d => ({ id: d.id, ...d.data() }));
                setDeliveryPartners(partners);
            });

            return () => unsub();
        }
    }, [activeBranchId, isMongoLocalEnabled, mongoIp]);

    // Clear cart when branch changes to prevent cross-branch ordering or "All Branches" data contamination
    useEffect(() => {
        if (cart.length > 0) {
            setCart([]);
            setTableNumber('');
            setSelectedCustomer(null);
            setFormData({ fullName: '', phoneNumber: '', whatsappNumber: '', address: '' });
            setSelectedPartner(null);
        }
    }, [activeBranchId]);

    // RECALCULATE CART PRICES WHEN PARTNER CHANGES
    useEffect(() => {
        setCart(prev => prev.map(item => {
            const updateItemPrice = (i: any) => {
                const platformPrices = i.selectedVariant ? i.selectedVariant.platformPrices : i.platformPrices;
                const partnerPrice = (selectedPartner && platformPrices) ? platformPrices[selectedPartner.name] : null;
                
                const newPrice = partnerPrice !== null && partnerPrice !== undefined ? Number(partnerPrice) : (i.basePrice || i.price);
                
                const updatedSubItems = i.subItems?.map((si: any) => {
                    const sPlatformPrices = si.platformPrices;
                    const sPartnerPrice = (selectedPartner && sPlatformPrices) ? sPlatformPrices[selectedPartner.name] : null;
                    return {
                        ...si,
                        price: sPartnerPrice !== null && sPartnerPrice !== undefined ? Number(sPartnerPrice) : (si.basePrice || si.price)
                    };
                });

                return {
                    ...i,
                    price: newPrice,
                    subItems: updatedSubItems
                };
            };
            return updateItemPrice(item);
        }));
    }, [selectedPartner]);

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
                persistent: false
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
                addNotification({ title: 'Config Error', message: 'Failed to initialize config.', type: 'error' });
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

    const handleViewWebsiteOrderDetails = useCallback((orderId: string) => {
        const fullOrder = allOrders.find(o => o.id === orderId);
        if (fullOrder) {
            setSelectedOrder(fullOrder);
        }
    }, [allOrders]);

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
                    if (!isMongoLocalEnabled && !isSqliteLocalEnabled) {
                        await updateDoc(adminRef, {
                            walletBalance: increment(amount)
                        });
                    }
                    
                    // LOCAL SYNC
                    if (isMongoLocalEnabled || isSqliteLocalEnabled) {
                        updateLocalStaffWallet(targetAdminEmail, amount, 'order_collection', orderId, order.orderNumber || orderId, 'Payment settled at Order Taker');
                    }
                } else {
                    console.warn(`Admin document for ${targetAdminEmail} not found. Skipping wallet balance update.`);
                }

                // Clear staff debt
                if (order.riderId && order.riderId.toLowerCase() !== targetAdminEmail) {
                    const riderRef = doc(db, 'admins', order.riderId.toLowerCase());
                    const riderSnap = await getDoc(riderRef);
                    if (riderSnap.exists()) {
                        if (!isMongoLocalEnabled && !isSqliteLocalEnabled) {
                            await updateDoc(riderRef, {
                                walletBalance: increment(-amount)
                            });
                        }
                        
                        // LOCAL SYNC
                        if (isMongoLocalEnabled || isSqliteLocalEnabled) {
                            updateLocalStaffWallet(order.riderId.toLowerCase(), -amount, 'reversal', orderId, order.orderNumber || orderId, 'Payment settled by Order Taker (Rider Debt Cleared)');
                        }
                    } else {
                        console.warn(`Rider document for ${order.riderId} not found. Skipping wallet balance adjustment.`);
                    }
                }
            }
            // 3. Update Analytics Vault
            try {
                // We pass the updated state (paid) and the previous state (order)

            } catch (aErr) {
                addNotification({ title: 'Analytics Error', message: 'Failed to update analytics during settlement.', type: 'error' });
            }

            addNotification({ title: 'Payment Settled', message: `${amount.toLocaleString()} received.`, type: 'success' });
        } catch (error) {
            // Settlement failed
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
            businessDate: globalSettings?.businessDate,
            businessId,
            websiteOrdersOnly
        }); // FORCE Business Date pulse for POS terminal consistency
        return () => unsync('order-taker');
    }, [user?.uid, role, JSON.stringify(permissions || []), JSON.stringify(categoryAccess || []), JSON.stringify(deliveryMethodAccess || []), sync, unsync, activeBranchId, globalSettings?.businessDate, businessId, websiteOrdersOnly]);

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
        JSON.stringify(staffRoleAccess || []),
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
                        persistent: false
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


    // ⚡ Notification Action Listener
    useEffect(() => {
        const handleAction = async (e: any) => {
            const { type, payload, notificationId } = e.detail;
            const order = allOrders.find(o => o.id === payload.orderId);
            
            if (!order) {
                console.warn('Action target order not found in current sync:', payload.orderId);
                return;
            }

            if (type === 'print_order') {
                handleManualPrint(order, payload.target || 'all');
                // Optional: Auto-dismiss on print? Usually good to keep it open until accepted.
            } else if (type === 'accept_order') {
                const timelineEntry = {
                    action: 'status_change',
                    value: 'pending',
                    at: new Date().toISOString(),
                    user: { 
                        uid: user?.uid, 
                        name: name || user?.displayName || user?.email?.split('@')[0],
                        email: user?.email || '',
                        role: role || 'staff'
                    },
                    note: 'Accepted via Website Notification Action'
                };

                let syncStatus = 'pending';
                try {
                    const orderRef = doc(db, 'orders', order.id);
                    await updateDoc(orderRef, {
                        status: 'pending',
                        updatedAt: serverTimestamp(),
                        timeline: arrayUnion(timelineEntry)
                    });
                    syncStatus = 'synced';
                } catch (error) {
                    console.error('Failed to accept order in Firestore:', error);
                }

                // Write locally in SQLite/Mongo modes
                if (isSqliteLocalEnabled) {
                    try {
                        const { sqliteService } = await import('../services/sqliteService');
                        await sqliteService.initialize();
                        const updatedOrder = {
                            ...order,
                            status: 'pending',
                            updatedAt: new Date().toISOString(),
                            timeline: [...(order.timeline || []), timelineEntry]
                        };
                        await sqliteService.run(
                            'INSERT INTO orders (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                            [order.id, JSON.stringify(updatedOrder), new Date().toISOString(), syncStatus]
                        );
                    } catch (sqliteErr) {
                        console.error('[SQLite Alert Action] Local save failed:', sqliteErr);
                    }
                } else if (isMongoLocalEnabled) {
                    try {
                        let targetIp = mongoIp || '127.0.0.1';
                        if (targetIp === 'localhost') targetIp = '127.0.0.1';

                        const updatedOrder = {
                            ...order,
                            status: 'pending',
                            timeline: [...(order.timeline || []), timelineEntry],
                            updatedAt: new Date().toISOString()
                        };

                        await fetch(`http://${targetIp}:3001/api/orders`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(updatedOrder)
                        });
                    } catch (mongoErr) {
                        console.warn('[Mongo Alert Action] Local update failed:', mongoErr);
                    }
                }

                addNotification({
                    title: 'Success',
                    message: `Order #${order.orderNumber} has been accepted.`,
                    type: 'success'
                });

                // Dismiss the original notification
                if (notificationId) {
                    removeNotification(notificationId);
                }
            } else if (type === 'cancel_order') {
                const timelineEntry = {
                    action: 'status_change',
                    value: 'cancelled',
                    at: new Date().toISOString(),
                    user: { 
                        uid: user?.uid, 
                        name: name || user?.displayName || user?.email?.split('@')[0],
                        email: user?.email || '',
                        role: role || 'staff'
                    },
                    note: 'Cancelled via Website Notification Action'
                };

                let syncStatus = 'pending';
                try {
                    const orderRef = doc(db, 'orders', order.id);
                    await updateDoc(orderRef, {
                        status: 'cancelled',
                        updatedAt: serverTimestamp(),
                        timeline: arrayUnion(timelineEntry)
                    });
                    syncStatus = 'synced';
                } catch (error) {
                    console.error('Failed to cancel order in Firestore:', error);
                }

                // Write locally in SQLite/Mongo modes
                if (isSqliteLocalEnabled) {
                    try {
                        const { sqliteService } = await import('../services/sqliteService');
                        await sqliteService.initialize();
                        const updatedOrder = {
                            ...order,
                            status: 'cancelled',
                            updatedAt: new Date().toISOString(),
                            timeline: [...(order.timeline || []), timelineEntry]
                        };
                        await sqliteService.run(
                            'INSERT INTO orders (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                            [order.id, JSON.stringify(updatedOrder), new Date().toISOString(), syncStatus]
                        );
                    } catch (sqliteErr) {
                        console.error('[SQLite Alert Action] Local cancel failed:', sqliteErr);
                    }
                } else if (isMongoLocalEnabled) {
                    try {
                        const updatedOrder = {
                            ...order,
                            status: 'cancelled',
                            timeline: [...(order.timeline || []), timelineEntry],
                            updatedAt: new Date().toISOString()
                        };

                        const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                        if (isTauri) {
                            const { mongoService } = await import('../services/mongoService');
                            await mongoService.updateOne('orders', { id: order.id }, updatedOrder, true);
                        } else {
                            let activeIp = mongoIp || localServerIp || '127.0.0.1';
                            let targetIp = (activeIp === 'localhost' || activeIp === '127.0.0.1') ? '127.0.0.1' : activeIp;
                            await fetch(`http://${targetIp}:3001/api/orders`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify(updatedOrder)
                            });
                        }
                    } catch (mongoErr) {
                        console.warn('[Mongo Alert Action] Local cancel failed:', mongoErr);
                    }
                }

                addNotification({
                    title: 'Cancelled',
                    message: `Order #${order.orderNumber} has been cancelled.`,
                    type: 'info'
                });
            }
        };

        window.addEventListener('notification-action', handleAction);
        return () => window.removeEventListener('notification-action', handleAction);
    }, [allOrders, handleManualPrint, user, name, role, addNotification]);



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

    const formatPrice = (price: number) => {
        return new Intl.NumberFormat('en-PK', {
            minimumFractionDigits: 0,
            maximumFractionDigits: 2
        }).format(price);
    };

    const getTabInfo = useCallback((tabId: string, index: number) => {
        if (tabId === activeTabId) {
            const custName = selectedCustomer ? selectedCustomer.displayName : `Order ${index + 1}`;
            const count = cart.reduce((acc, i) => acc + i.quantity, 0);
            const cartTotal = cart.reduce((acc, i) => {
                const unitPrice = i.price + (i.subItems?.reduce((sum: number, s: any) => sum + s.price, 0) || 0);
                return acc + (unitPrice * i.quantity);
            }, 0);
            return { name: custName, count, total: cartTotal };
        } else {
            const data = tabData[tabId] || {};
            const custName = data.selectedCustomer ? data.selectedCustomer.displayName : `Order ${index + 1}`;
            const count = data.cart?.reduce((acc: number, i: any) => acc + i.quantity, 0) || 0;
            const cartTotal = data.cart?.reduce((acc: number, i: any) => {
                const unitPrice = i.price + (i.subItems?.reduce((sum: number, s: any) => sum + s.price, 0) || 0);
                return acc + (unitPrice * i.quantity);
            }, 0) || 0;
            return { name: custName, count, total: cartTotal };
        }
    }, [activeTabId, selectedCustomer, cart, tabData]);

    const switchTab = useCallback((targetTabId: string) => {
        if (targetTabId === activeTabId) return;

        // Save current states into active tab's data
        const currentActiveData = {
            cart,
            orderType,
            tableNumber,
            selectedCustomer,
            formData,
            isPaid,
            paymentMethod,
            generalNote,
            isPartial,
            partialAmounts,
            manualAdjustments,
            editingOrderId,
            originalOrder,
            tempStatus,
            pendingStaffAssignment
        };

        setTabData(prev => ({
            ...prev,
            [activeTabId]: currentActiveData
        }));

        // Load target tab's data or load defaults
        const targetData = tabData[targetTabId] || {};
        
        setCart(targetData.cart || []);
        setOrderType(targetData.orderType || stationConfig.defaultOrderType);
        setTableNumber(targetData.tableNumber || '');
        setSelectedCustomer(targetData.selectedCustomer || null);
        setFormData(targetData.formData || { fullName: '', phoneNumber: '', whatsappNumber: '', address: '' });
        setIsPaid(targetData.isPaid !== undefined ? targetData.isPaid : stationConfig.defaultPaymentPaid);
        setPaymentMethod(targetData.paymentMethod || stationConfig.defaultPaymentMethod);
        setGeneralNote(targetData.generalNote || '');
        setIsPartial(targetData.isPartial || false);
        setPartialAmounts(targetData.partialAmounts || { cash: 0, card: 0, ledger: 0 });
        setManualAdjustments(targetData.manualAdjustments || {
            tax: null,
            deliveryFee: null,
            packagingCharges: null,
            discountAmount: null,
            discountType: 'fixed'
        });
        setEditingOrderId(targetData.editingOrderId || null);
        setOriginalOrder(targetData.originalOrder || null);
        setTempStatus(targetData.tempStatus || null);
        setPendingStaffAssignment(targetData.pendingStaffAssignment || null);

        setActiveTabId(targetTabId);
    }, [
        activeTabId, tabData, stationConfig,
        cart, orderType, tableNumber, selectedCustomer, formData, isPaid, paymentMethod, generalNote, isPartial, partialAmounts, manualAdjustments, editingOrderId, originalOrder, tempStatus, pendingStaffAssignment
    ]);

    const handleAddTab = useCallback(() => {
        if (tabs.length >= 10) {
            addNotification({ title: 'Limit Reached', message: 'You can have at most 10 active orders at the same time.', type: 'warning' });
            return;
        }
        const newId = Date.now().toString();

        // Save current states into active tab's data
        const currentActiveData = {
            cart,
            orderType,
            tableNumber,
            selectedCustomer,
            formData,
            isPaid,
            paymentMethod,
            generalNote,
            isPartial,
            partialAmounts,
            manualAdjustments,
            editingOrderId,
            originalOrder,
            tempStatus,
            pendingStaffAssignment
        };

        setTabData(prev => ({
            ...prev,
            [activeTabId]: currentActiveData
        }));

        setTabs(prev => [...prev, { id: newId }]);

        // Reset states
        setCart([]);
        setOrderType(stationConfig.defaultOrderType);
        setTableNumber('');
        setSelectedCustomer(null);
        setFormData({ fullName: '', phoneNumber: '', whatsappNumber: '', address: '' });
        setIsPaid(stationConfig.defaultPaymentPaid);
        setPaymentMethod(stationConfig.defaultPaymentMethod);
        setGeneralNote('');
        setIsPartial(false);
        setPartialAmounts({ cash: 0, card: 0, ledger: 0 });
        setManualAdjustments({
            tax: null,
            deliveryFee: null,
            packagingCharges: null,
            discountAmount: null,
            discountType: 'fixed'
        });
        setEditingOrderId(null);
        setOriginalOrder(null);
        setTempStatus(null);
        setPendingStaffAssignment(null);

        setActiveTabId(newId);
    }, [
        activeTabId, tabs.length, stationConfig, addNotification,
        cart, orderType, tableNumber, selectedCustomer, formData, isPaid, paymentMethod, generalNote, isPartial, partialAmounts, manualAdjustments, editingOrderId, originalOrder, tempStatus, pendingStaffAssignment
    ]);

    const handleAddTabWithCustomer = useCallback((phone: string, name: string, matchedCust: any) => {
        if (tabs.length >= 10) {
            addNotification({ title: 'Limit Reached', message: 'You can have at most 10 active orders at the same time.', type: 'warning' });
            return;
        }
        const newId = Date.now().toString();

        // Save current states into active tab's data
        const currentActiveData = {
            cart,
            orderType,
            tableNumber,
            selectedCustomer,
            formData,
            isPaid,
            paymentMethod,
            generalNote,
            isPartial,
            partialAmounts,
            manualAdjustments,
            editingOrderId,
            originalOrder,
            tempStatus,
            pendingStaffAssignment
        };

        setTabData(prev => ({
            ...prev,
            [activeTabId]: currentActiveData
        }));

        setTabs(prev => [...prev, { id: newId }]);

        // Reset states and pre-fill caller info
        setCart([]);
        setOrderType('delivery');
        setTableNumber('');
        
        if (matchedCust) {
            setSelectedCustomer(matchedCust);
            setFormData({
                fullName: matchedCust.displayName || '',
                phoneNumber: matchedCust.phoneNumber || '',
                whatsappNumber: matchedCust.whatsappNumber || matchedCust.phoneNumber || '',
                address: (matchedCust.addresses && matchedCust.addresses.length > 0)
                    ? (matchedCust.addresses[0].address || matchedCust.addresses[0])
                    : ''
            });
            setIsCustomerModalOpen(false);
            setShowCustomerSearch(false);
        } else {
            setSelectedCustomer(null);
            setCustomerSearchQuery('');
            const formattedCallPhone = (() => {
                let clean = phone.replace(/[\s-+]/g, '');
                if (clean.startsWith('92')) {
                    clean = '0' + clean.slice(2);
                } else if (clean.length === 10 && !clean.startsWith('0')) {
                    clean = '0' + clean;
                }
                return clean;
            })();
            setFormData({
                fullName: name || '',
                phoneNumber: formattedCallPhone,
                whatsappNumber: formattedCallPhone,
                address: ''
            });
            setIsCustomerModalOpen(true);
            setShowCustomerSearch(false);
        }

        setIsPaid(stationConfig.defaultPaymentPaid);
        setPaymentMethod(stationConfig.defaultPaymentMethod);
        setGeneralNote('');
        setIsPartial(false);
        setPartialAmounts({ cash: 0, card: 0, ledger: 0 });
        setManualAdjustments({
            tax: null,
            deliveryFee: null,
            packagingCharges: null,
            discountAmount: null,
            discountType: 'fixed'
        });
        setEditingOrderId(null);
        setOriginalOrder(null);
        setTempStatus(null);
        setPendingStaffAssignment(null);

        setActiveTabId(newId);
    }, [
        activeTabId, tabs.length, stationConfig, addNotification,
        cart, orderType, tableNumber, selectedCustomer, formData, isPaid, paymentMethod, generalNote, isPartial, partialAmounts, manualAdjustments, editingOrderId, originalOrder, tempStatus, pendingStaffAssignment, setIsCustomerModalOpen, setShowCustomerSearch, setSelectedCustomer, setFormData, setCustomerSearchQuery
    ]);

    const handleCloseTab = useCallback((tabId: string, e: React.MouseEvent) => {
        e.stopPropagation();

        if (tabs.length === 1) return;

        const index = tabs.findIndex(t => t.id === tabId);
        if (index === -1) return;

        const updatedTabs = tabs.filter(t => t.id !== tabId);
        setTabs(updatedTabs);

        setTabData(prev => {
            const copy = { ...prev };
            delete copy[tabId];
            return copy;
        });

        if (tabId === activeTabId) {
            const newActiveIndex = index > 0 ? index - 1 : 0;
            const nextActiveTab = updatedTabs[newActiveIndex];

            if (nextActiveTab) {
                const targetData = tabData[nextActiveTab.id] || {};
                setCart(targetData.cart || []);
                setOrderType(targetData.orderType || stationConfig.defaultOrderType);
                setTableNumber(targetData.tableNumber || '');
                setSelectedCustomer(targetData.selectedCustomer || null);
                setFormData(targetData.formData || { fullName: '', phoneNumber: '', whatsappNumber: '', address: '' });
                setIsPaid(targetData.isPaid !== undefined ? targetData.isPaid : stationConfig.defaultPaymentPaid);
                setPaymentMethod(targetData.paymentMethod || stationConfig.defaultPaymentMethod);
                setGeneralNote(targetData.generalNote || '');
                setIsPartial(targetData.isPartial || false);
                setPartialAmounts(targetData.partialAmounts || { cash: 0, card: 0, ledger: 0 });
                setManualAdjustments(targetData.manualAdjustments || {
                    tax: null,
                    deliveryFee: null,
                    packagingCharges: null,
                    discountAmount: null,
                    discountType: 'fixed'
                });
                setEditingOrderId(targetData.editingOrderId || null);
                setOriginalOrder(targetData.originalOrder || null);
                setTempStatus(targetData.tempStatus || null);
                setPendingStaffAssignment(targetData.pendingStaffAssignment || null);

                setActiveTabId(nextActiveTab.id);
            }
        }
    }, [activeTabId, tabs, tabData, stationConfig]);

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
                if (selectedCategory === 'customizable') {
                    if (!item.isCustomizable) return false;
                } else if (selectedCategory !== 'all') {
                    const selectedCatObj = categories.find(c => c.id === selectedCategory);
                    const matchesId = item.category === selectedCategory;
                    const matchesLabel = selectedCatObj && item.category === selectedCatObj.label;

                    if (!matchesId && !matchesLabel) return false;
                }

                // 3. Search Query match
                const queryLower = searchQuery.toLowerCase();
                const matchTitle = item.title.toLowerCase().includes(queryLower);
                const matchBarcode = (item.barcode && String(item.barcode).toLowerCase().includes(queryLower)) ||
                    (item.barcodes && Array.isArray(item.barcodes) && item.barcodes.some((bc: string) => String(bc).toLowerCase().includes(queryLower)));
                const matchQrcode = (item.qrcode && String(item.qrcode).toLowerCase().includes(queryLower)) ||
                    (item.qrcodes && Array.isArray(item.qrcodes) && item.qrcodes.some((qr: string) => String(qr).toLowerCase().includes(queryLower)));
                const matchOrder = (item.order !== undefined && item.order !== null && String(item.order).toLowerCase().trim() === queryLower) ||
                    (item.order !== undefined && item.order !== null && String(item.order).toLowerCase().includes(queryLower));
                const matchModel = (item.models && Array.isArray(item.models) && item.models.some((m: string) => String(m).toLowerCase().includes(queryLower))) ||
                    (typeof (item as any).model === 'string' && (item as any).model.toLowerCase().includes(queryLower));
                const matchFormula = (item.formulas && Array.isArray(item.formulas) && item.formulas.some((f: string) => String(f).toLowerCase().includes(queryLower))) ||
                    (typeof (item as any).formula === 'string' && (item as any).formula.toLowerCase().includes(queryLower));
                return !!(matchTitle || matchBarcode || matchQrcode || matchOrder || matchModel || matchFormula);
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
        const q = qs.trim(); if (!q) { setAllCustomers([]); return []; }

        // 2. REMOTE CUSTOMER SEARCH
        if (searchCache[q]) { setAllCustomers(searchCache[q]); setShowCustomerSearch(true); return searchCache[q]; }

        setIsCustomerLoading(true);
        try {
            let res: Customer[] = [];

            // 2a. TAURI DESKTOP MODE SEARCH
            if (isTauriEnvironment()) {
                const { mongoService } = await import('../services/mongoService');
                const results = await mongoService.find('customers', {
                    $or: [
                        { displayName: { $regex: q, $options: 'i' } },
                        { phoneNumber: { $regex: q, $options: 'i' } },
                        { whatsappNumber: { $regex: q, $options: 'i' } },
                        { email: { $regex: q, $options: 'i' } },
                        { searchKeywords: q.toLowerCase() }
                    ]
                }, 20);
                res = results.map((c: any) => ({
                    ...c,
                    id: c.id || c._id
                }));
            } else if (isSqliteLocalEnabled) {
                try {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();
                    const wild = `%${q}%`;
                    const rows = await sqliteService.query(
                        "SELECT id, data FROM customers WHERE id LIKE ? OR data LIKE ? LIMIT 20",
                        [wild, wild]
                    );
                    res = rows.map((row: any) => {
                        const parsed = JSON.parse(row.data);
                        return {
                            ...parsed,
                            id: parsed.id || row.id
                        };
                    });
                } catch (sqliteErr) {
                    console.error('SQLite customer search failed:', sqliteErr);
                }
            } else if (isMongoLocalEnabled && mongoIp) {
                try {
                    const targetIp = (mongoIp === 'localhost' || mongoIp === '127.0.0.1') ? '127.0.0.1' : mongoIp;
                    const response = await fetch(`http://${targetIp}:3001/api/customers?search=${encodeURIComponent(q)}&limit=10`);
                    const data = await response.json();
                    if (data.success && data.data) {
                        res = data.data.map((c: any) => ({
                            ...c,
                            id: c.id || c._id
                        }));
                    }
                } catch (mongoErr) {
                    console.error('Mongo customer search failed:', mongoErr);
                }
            }

            // 2c. FIREBASE SEARCH (Primary if not Mongo or SQLite)
            if (!isMongoLocalEnabled && !isSqliteLocalEnabled && res.length === 0) {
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
            }

            setAllCustomers(res);
            setSearchCache(p => ({ ...p, [q]: res }));
            setShowCustomerSearch(true);
            return res;
        } catch (error) {
            console.error('Customer search error:', error);
            addNotification({ title: 'Search Failed', message: 'Failed to search customers. Please check your connection.', type: 'error' });
            return [];
        } finally {
            setIsCustomerLoading(false);
        }
    }, [searchCache, addNotification, isMongoLocalEnabled, mongoIp]);

    // Automatically search and display customer details if redirection came from a Caller ID notification
    useEffect(() => {
        const autoProcessCall = async () => {
            if (callerPhone) {
                const callTime = searchParams.get('callTime') || '';
                const callId = `${callerPhone}_${callTime}`;
                
                if (processedCallRef.current !== callId) {
                    processedCallRef.current = callId;
                    console.log('[OrderTaker] Pre-filling customer search from call parameter:', callerPhone);
                    
                    // Fetch results
                    const results = await handleSearchCustomers(callerPhone);
                    
                    // Try to find an exact phone match
                    const cleanCall = callerPhone.replace(/[\s-+]/g, '');
                    const match = results && results.length > 0 ? results.find(c => {
                        const cPhone = (c.phoneNumber || '').replace(/[\s-+]/g, '');
                        const cWhatsapp = (c.whatsappNumber || '').replace(/[\s-+]/g, '');
                        return cPhone.endsWith(cleanCall) || cWhatsapp.endsWith(cleanCall) || cleanCall.endsWith(cPhone);
                    }) : null;

                    if (cart.length > 0) {
                        // Open in new tab if current order is building
                        handleAddTabWithCustomer(callerPhone, callerName || '', match);
                    } else {
                        if (match) {
                            console.log('[OrderTaker] Exact customer matched for caller phone! Selecting:', match);
                            setSelectedCustomer(match);
                            setFormData((prev: any) => ({
                                ...prev,
                                fullName: match.displayName || '',
                                phoneNumber: match.phoneNumber || '',
                                whatsappNumber: match.whatsappNumber || match.phoneNumber || '',
                                address: (match.addresses && match.addresses.length > 0)
                                    ? (match.addresses[0].address || match.addresses[0])
                                    : ''
                            }));
                            setOrderType('delivery'); // Switch to delivery since they called
                            setShowCustomerSearch(false); // Close dropdown
                        } else {
                            // Multiple results or no exact match, show dropdown so they can pick
                            setSelectedCustomer(null);
                            setCustomerSearchQuery(''); // Clear search input to keep the search bar clean
                            const formattedCallPhone = (() => {
                                let clean = callerPhone.replace(/[\s-+]/g, '');
                                if (clean.startsWith('92')) {
                                    clean = '0' + clean.slice(2);
                                } else if (clean.length === 10 && !clean.startsWith('0')) {
                                    clean = '0' + clean;
                                }
                                return clean;
                            })();
                            setFormData(prev => ({
                                ...prev,
                                phoneNumber: formattedCallPhone,
                                whatsappNumber: formattedCallPhone,
                                fullName: callerName || '',
                                address: ''
                            }));
                            setOrderType('delivery');
                            setIsCustomerModalOpen(true);
                            setShowCustomerSearch(false);
                        }
                    }
                }
                
                // Clear URL search parameters to prevent looping/duplicate runs on screen refresh
                setSearchParams({}, { replace: true });
            }
        };

        autoProcessCall();
    }, [callerPhone, searchParams, setSearchParams, handleSearchCustomers, setSelectedCustomer, setOrderType, setShowCustomerSearch, setFormData, setIsCustomerModalOpen, cart, handleAddTabWithCustomer, callerName]);

    const getCartItemKey = useCallback((i: any) => {
        const isOpenPriceItem = i.isOpenPrice || i.selectedVariant?.isOpenPrice;
        const priceSuffix = isOpenPriceItem ? `-price-${i.price}` : '';
        const base = `${i.id}-${i.selectedVariant?.id || 'base'}-${i.selectedFlavor?.id || 'base'}${priceSuffix}`;
        if (i.subItems && i.subItems.length > 0) {
            // Create a stable key based on sub-items (sorted by id)
            const subKey = i.subItems.map((si: any) => si.id).sort().join(',');
            return `${base}-bundle-[${subKey}]`;
        }
        if (i.selectedSelections && i.selectedSelections.length > 0) {
            // Create a stable key based on selections
            const selKey = i.selectedSelections.map((s: any) => `${s.itemIndex}-${s.productId}-${s.variantId || ''}-${s.flavorId || ''}`).sort().join(',');
            return `${base}-selections-[${selKey}]`;
        }
        return base;
    }, []);

    const updateCartItemNote = useCallback((cartItemKey: string, note: string) => {
        setCart(prev => prev.map(item => {
            if (getCartItemKey(item) === cartItemKey) {
                return { ...item, notes: note, instructions: note };
            }
            return item;
        }));
    }, [getCartItemKey]);

    const updateCartItemDiscount = useCallback((cartItemKey: string, discountType: 'percentage' | 'fixed' | null, discountValue: number) => {
        setCart(prev => prev.map(item => {
            if (getCartItemKey(item) === cartItemKey) {
                const menuPrice = item.menuPrice !== undefined ? item.menuPrice : item.price;
                let newPrice = menuPrice;
                if (discountType === 'percentage') {
                    newPrice = menuPrice - (menuPrice * (discountValue / 100));
                } else if (discountType === 'fixed') {
                    newPrice = Math.max(0, menuPrice - discountValue);
                }
                const originalPrice = item.originalPrice !== undefined ? item.originalPrice : menuPrice;

                return { 
                    ...item, 
                    price: newPrice, 
                    originalPrice,
                    menuPrice,
                    cartDiscountType: discountType,
                    cartDiscountValue: discountValue
                };
            }
            return item;
        }));
    }, [getCartItemKey]);

    const handleApplyGlobalPriceMode = useCallback((mode: 'retail' | 'wholesale' | 'cost' | 'company') => {
        setGlobalPriceMode(mode);
        setCart(prev => prev.map(item => {
            const variant = item.selectedVariant;
            const retailPrice = item.basePrice || item.originalPrice || item.menuPrice || item.price;
            let targetPrice = retailPrice;

            if (mode === 'wholesale') {
                const ws = variant ? (variant.wholesalePrice || item.wholesalePrice || 0) : (item.wholesalePrice || 0);
                targetPrice = ws > 0 ? ws : retailPrice;
            } else if (mode === 'cost') {
                const cost = variant ? (variant.costPrice || item.costPrice || 0) : (item.costPrice || 0);
                targetPrice = cost > 0 ? cost : retailPrice;
            } else if (mode === 'company') {
                const cp = variant ? (variant.companyPrice || item.companyPrice || 0) : (item.companyPrice || 0);
                targetPrice = cp > 0 ? cp : retailPrice;
            } else {
                targetPrice = retailPrice;
            }

            return {
                ...item,
                price: targetPrice,
                priceMode: mode
            };
        }));

        const modeLabels = { retail: 'Retail Rate', wholesale: 'Wholesale Rate', cost: 'Cost Rate', company: 'Company Rate' };
        addNotification({
            title: 'Rate Mode Changed',
            message: `Applied ${modeLabels[mode]} to all items in cart.`,
            type: 'info'
        });
    }, [addNotification]);

    const handleUpdateItemPriceMode = useCallback((cartItemKey: string, mode: 'retail' | 'wholesale' | 'cost' | 'company') => {
        setCart(prev => prev.map(item => {
            if (getCartItemKey(item) !== cartItemKey) return item;

            const variant = item.selectedVariant;
            const retailPrice = item.basePrice || item.originalPrice || item.price;
            let targetPrice = retailPrice;

            if (mode === 'wholesale') {
                const ws = variant ? (variant.wholesalePrice || item.wholesalePrice || 0) : (item.wholesalePrice || 0);
                targetPrice = ws > 0 ? ws : retailPrice;
            } else if (mode === 'cost') {
                const cost = variant ? (variant.costPrice || item.costPrice || 0) : (item.costPrice || 0);
                targetPrice = cost > 0 ? cost : retailPrice;
            } else if (mode === 'company') {
                const cp = variant ? (variant.companyPrice || item.companyPrice || 0) : (item.companyPrice || 0);
                targetPrice = cp > 0 ? cp : retailPrice;
            } else {
                targetPrice = retailPrice;
            }

            return {
                ...item,
                price: targetPrice,
                originalPrice: targetPrice,
                priceMode: mode,
                cartDiscountValue: 0,
                cartDiscountType: undefined
            };
        }));
    }, [getCartItemKey]);

    const handleDealConfigComplete = useCallback((selections: any[]) => {
        if (!configuringDeal) return;
        
        const dealItem = configuringDeal.deal;

        const getPrice = () => {
            if (selectedPartner && dealItem.platformPrices && dealItem.platformPrices[selectedPartner.name]) {
                return Number(dealItem.platformPrices[selectedPartner.name]);
            }
            return dealItem.price;
        };

        const cartItem = {
            ...dealItem,
            price: getPrice(),
            originalPrice: getPrice(),
            basePrice: dealItem.price,
            quantity: 1,
            selectedSelections: selections,
            costPrice: dealItem.costPrice || 0
        } as CartItem;

        setCart(prev => {
            const key = getCartItemKey(cartItem);
            const existing = prev.find(i => getCartItemKey(i) === key);

            if (existing) {
                return prev.map(i => getCartItemKey(i) === key ? { ...i, quantity: i.quantity + 1 } : i);
            }
            return [...prev, cartItem];
        });

        setConfiguringDeal(null);
    }, [configuringDeal, getCartItemKey, addNotification, selectedPartner]);

    const addToCart = useCallback((item: MenuItem, variant?: Variant, flavor?: Flavor, quantity: number = 1, clearSearch: boolean = true, overridePrice?: number) => {
        // Enforce branch selection: Cannot add items if "All" branch is selected
        if (!activeBranchId || activeBranchId === 'all') {
            setAlertModal({
                isOpen: true,
                title: 'Branch Required',
                message: 'Please select a specific branch from the header before adding items to the cart. "All Branches" is for viewing only.',
                type: 'warning'
            });
            return;
        }

        // Check if this needs open price input
        const targetIsOpenPrice = variant ? variant.isOpenPrice : item.isOpenPrice;
        if (targetIsOpenPrice && overridePrice === undefined) {
            setOpenPriceItem({ item, variant, flavor, quantity, clearSearch });
            setCustomPriceVal('');
            return;
        }

        // 1. Initial Customizable Click (If not already in customization mode)
        if (item.isCustomizable && !customizingItem) {
            setCustomizingItem({
                ...item,
                quantity: 1,
                subItems: [],
                price: 0 // Base price for customizable parent is 0 as requested
            } as CartItem);
            return;
        }
        
        // 1b. Dynamic Deal Configuration
        if (isDynamicDeal(item) && !configuringDeal) {
            // Find the first dynamic step
            const dynamicItemIndex = item.items?.findIndex(i => i.selectionType === 'category' || i.isFlavorDynamic);
            
            if (dynamicItemIndex !== undefined && dynamicItemIndex !== -1) {
                setConfiguringDeal({
                    deal: item,
                    currentStep: dynamicItemIndex,
                    selections: []
                });
                return;
            }
        }

        // 2. Selection Requirements (Check variants/flavors before adding)
        if (!variant && item.variants && item.variants.length > 0) { 
            setVariantSelectionItem(item); 
            return; 
        }
        if (!flavor && item.flavors && item.flavors.length > 0) { 
            setVariantSelectionItem(item); 
            return; 
        }

        // Swap Interception
        if (swappingItem) {
            const selectedPrice = variant 
                ? (selectedPartner && variant.platformPrices && variant.platformPrices[selectedPartner.name] ? Number(variant.platformPrices[selectedPartner.name]) : variant.price)
                : (selectedPartner && item.platformPrices && item.platformPrices[selectedPartner.name] ? Number(item.platformPrices[selectedPartner.name]) : item.price);

            const selectedCostPrice = variant ? (variant.costPrice || 0) : (item.costPrice || 0);

            setCart(prev => {
                return prev.map(cartItem => {
                    if (getCartItemKey(cartItem) !== swappingItem.cartItemKey) return cartItem;

                    const selections = [...(cartItem.selectedSelections || [])];
                    const existingIndex = selections.findIndex(s => s && s.itemIndex === swappingItem.itemIndex);

                    const newSelection = {
                        itemIndex: swappingItem.itemIndex,
                        productId: item.id,
                        productTitle: item.title,
                        price: selectedPrice,
                        costPrice: selectedCostPrice,
                        variantLabel: variant?.label,
                        variantId: variant?.id,
                        flavorLabel: flavor?.label,
                        flavorId: flavor?.id,
                        isSwapped: true
                    };

                    if (existingIndex !== -1) {
                        selections[existingIndex] = newSelection;
                    } else {
                        selections.push(newSelection);
                    }

                    // Recalculate price:
                    // Base price + sum(selection.price - step.price) (only for swapped items)
                    let adjustment = 0;
                    selections.forEach(sel => {
                        if (sel && sel.isSwapped) {
                            const step = cartItem.items?.[sel.itemIndex];
                            if (step) {
                                adjustment += (sel.price - step.price);
                            }
                        }
                    });

                    const getBasePrice = () => {
                        if (selectedPartner && cartItem.platformPrices && cartItem.platformPrices[selectedPartner.name]) {
                            return Number(cartItem.platformPrices[selectedPartner.name]);
                        }
                        return cartItem.basePrice || cartItem.price;
                    };

                    const newPrice = Math.max(0, getBasePrice() + adjustment);

                    return {
                        ...cartItem,
                        price: newPrice,
                        originalPrice: newPrice,
                        selectedSelections: selections
                    };
                });
            });

            setSwappingItem(null);
            addNotification({
                title: 'Item Swapped',
                message: `Swapped "${swappingItem.originalProductTitle}" with "${item.title}".`,
                type: 'success'
            });

            if (clearSearch) {
                setSearchQuery('');
            }
            return;
        }

        // 3. Sub-item Logic (Add to existing bundle)
        if (customizingItem) {
            // Check limit before state update to prevent double notification in StrictMode
            if (customizingItem.maxItems && (customizingItem.subItems?.length || 0) >= customizingItem.maxItems) {
                addNotification({
                    title: 'Limit Reached',
                    message: `Maximum ${customizingItem.maxItems} items allowed in this bundle.`,
                    type: 'warning'
                });
                return;
            }

            setCustomizingItem(prev => {
                if (!prev) return null;
                const newSubItem = {
                    id: item.id,
                    title: item.title + (variant ? ` (${variant.label})` : '') + (flavor ? ` (${flavor.label})` : ''),
                    price: variant 
                        ? (selectedPartner && variant.platformPrices && variant.platformPrices[selectedPartner.name] ? Number(variant.platformPrices[selectedPartner.name]) : variant.price)
                        : (selectedPartner && item.platformPrices && item.platformPrices[selectedPartner.name] ? Number(item.platformPrices[selectedPartner.name]) : item.price),
                    basePrice: variant ? variant.price : item.price,
                    platformPrices: variant ? variant.platformPrices : item.platformPrices,
                    costPrice: variant ? (variant.costPrice || 0) : (item.costPrice || 0),
                    category: item.category
                };

                return {
                    ...prev,
                    subItems: [...(prev.subItems || []), newSubItem]
                };
            });
            return;
        }
        const config = variant?.inventoryConfig || item.inventoryConfig;
        const tracked = config?.mode === 'stock' || config?.mode === 'ready';
        const stock = config?.currentStock ?? 999;

        setCart(prev => {
            const getPrice = () => {
                if (overridePrice !== undefined) {
                    return overridePrice;
                }
                const platformPrices = variant ? variant.platformPrices : item.platformPrices;
                if (selectedPartner && platformPrices && platformPrices[selectedPartner.name]) {
                    return Number(platformPrices[selectedPartner.name]);
                }
                return variant ? variant.price : item.price;
            };

            const basePrice = getPrice();
            let discountedPrice = basePrice;
            if (overridePrice === undefined && item.discountValue && item.discountValue > 0) {
                if (item.discountType === 'percentage') {
                    discountedPrice = basePrice - (basePrice * (item.discountValue / 100));
                } else if (item.discountType === 'fixed') {
                    discountedPrice = Math.max(0, basePrice - item.discountValue);
                }
            }

            let initialPrice = discountedPrice;
            let initialPriceMode: 'retail' | 'wholesale' | 'cost' | 'company' = 'retail';
            if (overridePrice === undefined) {
                if (globalPriceMode === 'wholesale') {
                    const ws = variant ? (variant.wholesalePrice || item.wholesalePrice || 0) : (item.wholesalePrice || 0);
                    if (ws > 0) {
                        initialPrice = ws;
                        initialPriceMode = 'wholesale';
                    }
                } else if (globalPriceMode === 'cost') {
                    const cost = variant ? (variant.costPrice || item.costPrice || 0) : (item.costPrice || 0);
                    if (cost > 0) {
                        initialPrice = cost;
                        initialPriceMode = 'cost';
                    }
                } else if (globalPriceMode === 'company') {
                    const cp = variant ? (variant.companyPrice || item.companyPrice || 0) : (item.companyPrice || 0);
                    if (cp > 0) {
                        initialPrice = cp;
                        initialPriceMode = 'company';
                    }
                }
            }

            const isNonRetail = overridePrice !== undefined || initialPriceMode !== 'retail';
            const newItem = {
                ...item,
                price: initialPrice,
                originalPrice: isNonRetail ? initialPrice : basePrice,
                retailPrice: basePrice,
                basePrice: overridePrice !== undefined ? overridePrice : (variant ? variant.price : item.price),
                wholesalePrice: variant ? (variant.wholesalePrice || item.wholesalePrice || 0) : (item.wholesalePrice || 0),
                companyPrice: variant ? (variant.companyPrice || item.companyPrice || 0) : (item.companyPrice || 0),
                selectedVariant: variant,
                selectedFlavor: flavor,
                quantity: quantity,
                costPrice: variant ? (variant.costPrice || item.costPrice || 0) : (item.costPrice || 0),
                priceMode: initialPriceMode
            } as CartItem;
            
            const key = getCartItemKey(newItem);
            const existing = prev.find(i => getCartItemKey(i) === key);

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
                return prev.map(i => getCartItemKey(i) === key ? { ...i, quantity: i.quantity + quantity } : i);
            }

            return [...prev, newItem];
        });

        if (features.scanCentricMode && clearSearch) {
            setSearchQuery('');
        }
    }, [role, variantSelectionItem, customizingItem, configuringDeal, isDynamicDeal, getCartItemKey, addNotification, selectedPartner, activeBranchId, stationConfig, features.scanCentricMode, setSearchQuery]);


    const updateQuantity = useCallback((key: string, delta: number) => {

        const item = cart.find(i => getCartItemKey(i) === key);
        if (!item) return;

        // [EDIT RESTRICTION LOGIC] - Management can override, others cannot decrease quantity of saved items unless order status is allowed
        const isManagement = role === 'superadmin' || role === 'admin' || role === 'manager';
        if (editingOrderId && originalOrder && !isManagement) {
            const originalItem = originalOrder.items?.find((oi: any) =>
                getCartItemKey(oi) === key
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
                if (getCartItemKey(i) === key) {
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
    }, [cart, editingOrderId, originalOrder, role, allowedQuantityReductionStatuses, getCartItemKey, addNotification]);

    const adjustLastCartItemQuantity = useCallback((delta: number) => {
        if (cart.length === 0) return;
        const lastItem = cart[cart.length - 1];
        const key = getCartItemKey(lastItem);
        updateQuantity(key, delta);
    }, [cart, getCartItemKey, updateQuantity]);

    const deleteLastCartItem = useCallback(() => {
        if (cart.length === 0) return;
        const lastItem = cart[cart.length - 1];
        const key = getCartItemKey(lastItem);
        setCart(prev => prev.filter(i => getCartItemKey(i) !== key));
    }, [cart, getCartItemKey]);

    const cyclePaymentMethod = useCallback(() => {
        const canOnline = permissions?.includes('online_payment') || role === 'superadmin';
        setPaymentMethod(prev => {
            if (prev === 'cash') {
                return canOnline ? 'card' : 'ledger';
            } else if (prev === 'card') {
                return 'ledger';
            } else {
                return 'cash';
            }
        });
    }, [permissions, role]);

    const togglePaidStatus = useCallback(() => {
        setIsPaid(prev => !prev);
    }, []);

    useEffect(() => {
        const handleCartKeys = (e: KeyboardEvent) => {
            const active = document.activeElement;
            if (!active || !active.classList.contains('pos-cart-item')) return;

            const cartItems = Array.from(document.querySelectorAll('.pos-cart-item')) as HTMLElement[];
            const idx = cartItems.indexOf(active as HTMLElement);
            if (idx === -1) return;

            const itemKey = active.getAttribute('data-itemkey');
            if (!itemKey) return;

            switch (e.key) {
                case 'ArrowDown':
                    e.preventDefault();
                    if (idx < cartItems.length - 1) {
                        cartItems[idx + 1].focus();
                    } else {
                        const paidBtn = document.getElementById('cart-btn-paid');
                        if (paidBtn) {
                            paidBtn.focus();
                        }
                    }
                    break;
                case 'ArrowUp':
                    e.preventDefault();
                    if (idx > 0) {
                        cartItems[idx - 1].focus();
                    }
                    break;
                case '+':
                    e.preventDefault();
                    updateQuantity(itemKey, 1);
                    break;
                case '-':
                    e.preventDefault();
                    updateQuantity(itemKey, -1);
                    break;
                case 'Delete':
                case 'Backspace':
                    e.preventDefault();
                    setCart(prev => prev.filter(i => getCartItemKey(i) !== itemKey));
                    break;
            }
        };

        window.addEventListener('keydown', handleCartKeys);
        return () => window.removeEventListener('keydown', handleCartKeys);
    }, [updateQuantity, getCartItemKey]);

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
                handleManualPrint(activeOrders[0], 'customer');
            }
        },
        'ctrl+k': () => {
            if (!isRestaurant) return;
            if (lastPlacedOrder) {
                handleManualPrint(lastPlacedOrder, 'kot');
            } else if (activeOrders.length > 0) {
                handleManualPrint(activeOrders[0], 'kot');
            }
        },
        '+': () => adjustLastCartItemQuantity(1),
        '-': () => adjustLastCartItemQuantity(-1),
        'delete': deleteLastCartItem,
        'alt+backspace': deleteLastCartItem,
        'alt+p': cyclePaymentMethod,
        'alt+y': togglePaidStatus,
        'alt+c': () => {
            const firstCartItem = document.querySelector('.pos-cart-item') as HTMLElement;
            if (firstCartItem) {
                firstCartItem.focus();
            }
        },
        'alt+o': () => {
            const paidBtn = document.getElementById('cart-btn-paid');
            if (paidBtn) {
                paidBtn.focus();
            }
        },
        'alt+i': () => {
            const splitBtn = document.getElementById('cart-btn-split');
            if (splitBtn) {
                splitBtn.click();
            }
        },
        'alt+j': () => {
            const adjustBtn = document.getElementById('cart-btn-adjust');
            if (adjustBtn) {
                adjustBtn.click();
            }
        }
    });

    useBarcodeScanner((barcode) => {
        const cleanedBarcode = barcode.trim();
        if (!cleanedBarcode) return;

        // 1. Search for order match in activeOrders or allOrders
        const foundOrder = allOrders.find(
            o => o.id === cleanedBarcode || 
            String(o.orderNumber).toLowerCase().trim() === cleanedBarcode.toLowerCase()
        );
        if (foundOrder) {
            handleEditOrder(foundOrder);
            addNotification({
                title: 'Order Loaded',
                message: `Order #${foundOrder.orderNumber} loaded for editing`,
                type: 'success'
            });
            return;
        }

        // 2. Search for product/deal match in menuItems
        const foundItem = menuItems.find(
            item => item.id === cleanedBarcode ||
            (item.barcode && String(item.barcode).toLowerCase().trim() === cleanedBarcode.toLowerCase()) ||
            (item.barcodes && Array.isArray(item.barcodes) && item.barcodes.some((bc: string) => String(bc).toLowerCase().trim() === cleanedBarcode.toLowerCase())) ||
            (item.qrcode && String(item.qrcode).toLowerCase().trim() === cleanedBarcode.toLowerCase()) ||
            (item.qrcodes && Array.isArray(item.qrcodes) && item.qrcodes.some((qr: string) => String(qr).toLowerCase().trim() === cleanedBarcode.toLowerCase())) ||
            (item.order !== undefined && item.order !== null && String(item.order).toLowerCase().trim() === cleanedBarcode.toLowerCase())
        );

        if (foundItem) {
            addToCart(foundItem);
            addNotification({
                title: 'Item Added',
                message: `${foundItem.title} added to cart`,
                type: 'success'
            });
            return;
        }

        addNotification({
            title: 'Scan Unrecognized',
            message: `Scanned code "${cleanedBarcode}" did not match any order or product.`,
            type: 'info'
        });
    });

    const grossSubtotal = useMemo(() => {
        const cartTotal = cart.reduce((acc, i) => {
            const origPrice = (i.originalPrice !== undefined && i.originalPrice !== null && i.originalPrice > 0) ? i.originalPrice : i.price;
            const itemBasePrice = origPrice * i.quantity;
            const subItemsPrice = (i.subItems?.reduce((sAcc, s) => sAcc + s.price, 0) || 0) * i.quantity;
            return acc + itemBasePrice + subItemsPrice;
        }, 0);
        return cartTotal;
    }, [cart]);

    const itemDiscount = useMemo(() => {
        return cart.reduce((acc, i) => {
            const origPrice = (i.originalPrice !== undefined && i.originalPrice !== null && i.originalPrice > 0) ? i.originalPrice : i.price;
            const diff = origPrice - i.price;
            return acc + (diff > 0 ? diff * i.quantity : 0);
        }, 0);
    }, [cart]);

    const netSubtotal = grossSubtotal - itemDiscount;

    const calculatedTax = (settings?.taxEnabled ?? false) ? netSubtotal * ((settings?.taxPercentage ?? 0) / 100) : 0;
    const calculatedDeliveryFee = (orderType === 'delivery' && netSubtotal < (settings?.freeDeliveryMinOrder ?? 0)) ? (settings?.deliveryCharges ?? 0) : 0;
    const calculatedPackagingCharges = settings?.packagingCharges ?? 0;

    const tax = manualAdjustments.tax !== null ? manualAdjustments.tax : calculatedTax;
    const deliveryFee = manualAdjustments.deliveryFee !== null ? manualAdjustments.deliveryFee : calculatedDeliveryFee;
    const packagingCharges = manualAdjustments.packagingCharges !== null ? manualAdjustments.packagingCharges : calculatedPackagingCharges;

    const discountAmount = manualAdjustments.discountAmount || 0;
    const manualDiscount = manualAdjustments.discountType === 'percentage'
        ? (netSubtotal * (discountAmount / 100))
        : discountAmount;

    const discount = itemDiscount + manualDiscount;
    const subtotal = grossSubtotal;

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

            // ⚡ TAURI DESKTOP MODE FLOW
            if (isTauriEnvironment()) {
                const { mongoService } = await import('../services/mongoService');
                const existingPhone = await mongoService.find('customers', { phoneNumber: cleanPhone }, 1).catch(() => []);
                const existingWhatsapp = await mongoService.find('customers', { whatsappNumber: cleanWhatsapp }, 1).catch(() => []);
                const conflict = (existingPhone && existingPhone[0]) || (existingWhatsapp && existingWhatsapp[0]);

                if (conflict) {
                    setAlertModal({ isOpen: true, title: 'Already Exists', message: `Number belongs to ${conflict.displayName || 'another user'}.`, type: 'warning' });
                    setSelectedCustomer({ id: conflict.id || conflict._id, ...conflict } as Customer);
                    setCustomerActionStatus('error');
                    setTimeout(() => setCustomerActionStatus('idle'), 2000);
                    return;
                }

                const generatedId = `cust_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                const customerData = {
                    id: generatedId,
                    displayName: formData.fullName,
                    phoneNumber: cleanPhone,
                    whatsappNumber: formData.whatsappNumber || cleanPhone,
                    addresses: formData.address ? [{ address: formData.address, isDefault: true }] : [],
                    searchKeywords: generateSearchKeywords(formData.fullName, cleanPhone, formData.whatsappNumber),
                    createdAt: new Date().toISOString(),
                    role: 'customer',
                    source: 'order-taker-pos'
                };

                await mongoService.updateOne('customers', { id: generatedId }, customerData, true);
                setSelectedCustomer(customerData as Customer);
                setCustomerActionStatus('success');
                setTimeout(() => setCustomerActionStatus('idle'), 3000);
                setSearchCache({});
                return;
            }

            if (isSqliteLocalEnabled) {
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.initialize();

                // Check for uniqueness in SQLite
                const checkRows = await sqliteService.query(
                    "SELECT id, data FROM customers WHERE data LIKE ? OR data LIKE ?",
                    [`%${cleanPhone}%`, `%${cleanWhatsapp}%`]
                );
                
                let conflict: any = null;
                for (const row of checkRows) {
                    const c = JSON.parse(row.data);
                    if (
                        c.phoneNumber === cleanPhone || c.whatsappNumber === cleanPhone ||
                        c.phoneNumber === cleanWhatsapp || c.whatsappNumber === cleanWhatsapp
                    ) {
                        conflict = { id: row.id, ...c };
                        break;
                    }
                }

                if (conflict) {
                    setAlertModal({ isOpen: true, title: 'Already Exists', message: `Number belongs to ${conflict.displayName || 'another user'}.`, type: 'warning' });
                    setSelectedCustomer(conflict as Customer);
                    setCustomerActionStatus('error');
                    setTimeout(() => setCustomerActionStatus('idle'), 2000);
                    return;
                }

                const generatedId = `cust_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                const customerData = {
                    id: generatedId,
                    displayName: formData.fullName,
                    phoneNumber: cleanPhone,
                    whatsappNumber: formData.whatsappNumber || cleanPhone,
                    addresses: formData.address ? [{ address: formData.address, isDefault: true }] : [],
                    searchKeywords: generateSearchKeywords(formData.fullName, cleanPhone, formData.whatsappNumber),
                    createdAt: new Date().toISOString(),
                    role: 'customer',
                    source: 'order-taker-pos'
                };

                await sqliteService.run(
                    'INSERT INTO customers (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?)',
                    [generatedId, JSON.stringify(customerData), new Date().toISOString(), 'pending']
                );

                setSelectedCustomer(customerData as Customer);
                setCustomerActionStatus('success');
                setTimeout(() => setCustomerActionStatus('idle'), 3000);
                setSearchCache({});
            } else if (isMongoLocalEnabled) {
                // ⚡ LOCAL-FIRST: MongoDB flow
                const targetIp = (mongoIp === 'localhost' || mongoIp === '127.0.0.1') ? '127.0.0.1' : mongoIp;
                const baseUrl = `http://${targetIp}:3001`;

                // Check for uniqueness in Mongo
                const searchValues = [cleanPhone, cleanWhatsapp];
                let conflict: any = null;

                for (const phoneVal of searchValues) {
                    const response = await fetch(`${baseUrl}/api/customers?search=${encodeURIComponent(phoneVal)}&limit=5`);
                    const data = await response.json();
                    if (data.success && data.data && data.data.length > 0) {
                        const exactMatch = data.data.find((c: any) => 
                            c.phoneNumber === phoneVal || c.whatsappNumber === phoneVal ||
                            c.phoneNumber === cleanPhone || c.whatsappNumber === cleanPhone ||
                            c.phoneNumber === cleanWhatsapp || c.whatsappNumber === cleanWhatsapp
                        );
                        if (exactMatch) {
                            conflict = exactMatch;
                            break;
                        }
                    }
                }

                if (conflict) {
                    setAlertModal({ isOpen: true, title: 'Already Exists', message: `Number belongs to ${conflict.displayName || 'another user'}.`, type: 'warning' });
                    const existing = { id: conflict.id || conflict._id, ...conflict } as Customer;
                    setSelectedCustomer(existing);
                    setCustomerActionStatus('error');
                    setTimeout(() => setCustomerActionStatus('idle'), 2000);
                    return;
                }

                const generatedId = `cust_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                const customerData = {
                    id: generatedId,
                    displayName: formData.fullName,
                    phoneNumber: cleanPhone,
                    whatsappNumber: formData.whatsappNumber || cleanPhone,
                    addresses: formData.address ? [{ address: formData.address, isDefault: true }] : [],
                    searchKeywords: generateSearchKeywords(formData.fullName, cleanPhone, formData.whatsappNumber),
                    createdAt: new Date().toISOString(),
                    role: 'customer',
                    source: 'order-taker-pos'
                };

                const createRes = await fetch(`${baseUrl}/api/customers`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(customerData)
                });
                const createData = await createRes.json();
                if (createData.success) {
                    const finalCustomer = { ...customerData, id: createData.data.id || createData.data._id || customerData.id };
                    setSelectedCustomer(finalCustomer as Customer);
                    setCustomerActionStatus('success');
                    setTimeout(() => setCustomerActionStatus('idle'), 3000);
                    setSearchCache({});
                } else {
                    throw new Error(createData.error || 'Failed to create customer in local server');
                }
            } else {
                // ☁️ FIREBASE PATH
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
            }
        } catch (e: any) {
            console.error('Customer create error:', e);
            addNotification({ title: 'Error', message: 'Failed to create customer: ' + (e.message || ''), type: 'error' });
            setCustomerActionStatus('error');
            setTimeout(() => setCustomerActionStatus('idle'), 3000);
        } finally {
            setIsCreatingCustomer(false);
        }
    }, [formData, db, setSelectedCustomer, setCustomerActionStatus, setSearchCache, setIsCreatingCustomer, isMongoLocalEnabled, mongoIp, addNotification]);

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

            // ⚡ TAURI DESKTOP MODE FLOW
            if (isTauriEnvironment()) {
                const { mongoService } = await import('../services/mongoService');
                if (cleanPhone !== selectedCustomer.phoneNumber || cleanWhatsapp !== selectedCustomer.whatsappNumber) {
                    const existingPhone = await mongoService.find('customers', { phoneNumber: cleanPhone }, 5).catch(() => []);
                    const conflict = existingPhone.find((c: any) => (c.id !== selectedCustomer.id && c._id !== selectedCustomer.id));
                    if (conflict) {
                        setAlertModal({ isOpen: true, title: 'Conflict', message: `Number is already used by "${conflict.displayName || 'another user'}".`, type: 'error' });
                        setCustomerActionStatus('error');
                        setTimeout(() => setCustomerActionStatus('idle'), 2000);
                        return;
                    }
                }

                const currentAddresses = selectedCustomer.addresses || [];
                let finalAddresses = [...currentAddresses];
                if (formData.address) {
                    const addressIndex = currentAddresses.findIndex((a: any) => a.address === formData.address);
                    if (addressIndex === -1) {
                        finalAddresses = [{ address: formData.address, isDefault: true }, ...currentAddresses.slice(0, 4)];
                    }
                }

                const updateData: any = {
                    displayName: formData.fullName,
                    phoneNumber: cleanPhone,
                    whatsappNumber: cleanWhatsapp,
                    addresses: finalAddresses,
                    searchKeywords: generateSearchKeywords(formData.fullName, cleanPhone, cleanWhatsapp),
                    updatedAt: new Date().toISOString(),
                };

                await mongoService.updateOne('customers', { id: selectedCustomer.id }, updateData, true);
                setSelectedCustomer(prev => prev ? ({ ...prev, ...updateData }) : null);
                setCustomerActionStatus('success');
                setTimeout(() => setCustomerActionStatus('idle'), 3000);
                setSearchCache({});
                return;
            }

            if (isSqliteLocalEnabled) {
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.initialize();

                // Check for uniqueness if changed
                if (cleanPhone !== selectedCustomer.phoneNumber || cleanWhatsapp !== selectedCustomer.whatsappNumber) {
                    const validations = [];
                    if (cleanPhone !== selectedCustomer.phoneNumber) validations.push({ val: cleanPhone, label: 'Phone' });
                    if (cleanWhatsapp !== selectedCustomer.whatsappNumber) validations.push({ val: cleanWhatsapp, label: 'WhatsApp' });

                    for (const validation of validations) {
                        const checkRows = await sqliteService.query(
                            "SELECT id, data FROM customers WHERE data LIKE ?",
                            [`%${validation.val}%`]
                        );
                        
                        const conflict = checkRows.find((row: any) => {
                            const c = JSON.parse(row.data);
                            return (row.id !== selectedCustomer.id && c.id !== selectedCustomer.id) &&
                                   (c.phoneNumber === validation.val || c.whatsappNumber === validation.val);
                        });

                        if (conflict) {
                            const cData = JSON.parse(conflict.data);
                            const name = cData.displayName || 'another user';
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

                const currentAddresses = selectedCustomer.addresses || [];
                let finalAddresses = [...currentAddresses];
                if (formData.address) {
                    const addressIndex = currentAddresses.findIndex((a: any) => a.address === formData.address);
                    if (addressIndex === -1) {
                        finalAddresses = [{ address: formData.address, isDefault: true }, ...currentAddresses.slice(0, 4)];
                    }
                }

                const updateData: any = {
                    ...selectedCustomer,
                    displayName: formData.fullName,
                    phoneNumber: cleanPhone,
                    whatsappNumber: cleanWhatsapp,
                    addresses: finalAddresses,
                    searchKeywords: generateSearchKeywords(formData.fullName, cleanPhone, cleanWhatsapp),
                    updatedAt: new Date().toISOString(),
                };

                await sqliteService.run(
                    'INSERT INTO customers (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                    [selectedCustomer.id, JSON.stringify(updateData), new Date().toISOString(), 'pending']
                );

                setSelectedCustomer(prev => prev ? ({ ...prev, ...updateData }) : null);
                setCustomerActionStatus('success');
                setTimeout(() => setCustomerActionStatus('idle'), 3000);
                setSearchCache({});
            } else if (isMongoLocalEnabled) {
                // ⚡ LOCAL-FIRST: MongoDB flow
                const targetIp = (mongoIp === 'localhost' || mongoIp === '127.0.0.1') ? '127.0.0.1' : mongoIp;
                const baseUrl = `http://${targetIp}:3001`;

                // Check for uniqueness if changed
                if (cleanPhone !== selectedCustomer.phoneNumber || cleanWhatsapp !== selectedCustomer.whatsappNumber) {
                    const validations = [];
                    if (cleanPhone !== selectedCustomer.phoneNumber) validations.push({ val: cleanPhone, label: 'Phone' });
                    if (cleanWhatsapp !== selectedCustomer.whatsappNumber) validations.push({ val: cleanWhatsapp, label: 'WhatsApp' });

                    for (const validation of validations) {
                        const response = await fetch(`${baseUrl}/api/customers?search=${encodeURIComponent(validation.val)}&limit=5`);
                        const data = await response.json();
                        if (data.success && data.data && data.data.length > 0) {
                            const conflict = data.data.find((d: any) => 
                                (d.id !== selectedCustomer.id && d._id !== selectedCustomer.id) &&
                                (d.phoneNumber === validation.val || d.whatsappNumber === validation.val)
                            );

                            if (conflict) {
                                const name = conflict.displayName || 'another user';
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
                }

                const updateData: any = {
                    displayName: formData.fullName,
                    phoneNumber: cleanPhone,
                    whatsappNumber: cleanWhatsapp,
                    searchKeywords: generateSearchKeywords(formData.fullName, cleanPhone, cleanWhatsapp),
                    updatedAt: new Date().toISOString(),
                };

                // Handle address update
                if (formData.address) {
                    const currentAddresses = selectedCustomer.addresses || [];
                    const addressIndex = currentAddresses.findIndex((a: any) => a.address === formData.address);
                    if (addressIndex === -1) {
                        updateData.addresses = [{ address: formData.address, isDefault: true }, ...currentAddresses.slice(0, 4)];
                    }
                }

                const updateRes = await fetch(`${baseUrl}/api/customers/${selectedCustomer.id}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(updateData)
                });
                const updateResData = await updateRes.json();
                if (updateResData.success) {
                    setSelectedCustomer(prev => prev ? ({ ...prev, ...updateData }) : null);
                    setCustomerActionStatus('success');
                    setTimeout(() => setCustomerActionStatus('idle'), 3000);
                    setSearchCache({});
                } else {
                    throw new Error(updateResData.error || 'Failed to update customer on local server');
                }
            } else {
                // ☁️ FIREBASE PATH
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
            }
        } catch (e: any) {
            console.error('Customer update error:', e);
            addNotification({ title: 'Error', message: 'Failed to update customer: ' + (e.message || ''), type: 'error' });
            setCustomerActionStatus('error');
            setTimeout(() => setCustomerActionStatus('idle'), 3000);
        } finally {
            setIsUpdatingCustomer(false);
        }
    }, [selectedCustomer, formData, db, setSelectedCustomer, setCustomerActionStatus, setSearchCache, setIsUpdatingCustomer, isMongoLocalEnabled, mongoIp, addNotification]);

    const handlePlaceOrder = useCallback(async (
        confirmedStaff?: any, 
        skipShopCheck = false, 
        overridePrintTarget?: 'customer' | 'kot' | 'all' | 'none',
        bypassCheckout = false,
        isPaidOverride?: boolean
    ) => {
        if (cart.length === 0) return;
        const finalIsPaid = isPaidOverride !== undefined ? isPaidOverride : isPaid;

        // Enforce branch selection: Cannot place order if "All" branch is selected
        if (!activeBranchId || activeBranchId === 'all') {
            setAlertModal({
                isOpen: true,
                title: 'Branch Required',
                message: 'Please select a specific branch from the header before placing an order.',
                type: 'warning'
            });
            return;
        }

        // Shop Status Check: Block non-superadmins if shop is closed
        if (!globalSettings?.isOpen && !skipShopCheck) {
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
        // // const startTime = performance.now();

        if (orderType === 'dine_in' && stationConfig.requireTableForDineIn && tables.length > 0 && !tableNumber) { setAlertModal({ isOpen: true, title: 'Table Required', message: "Enter Table Number" }); return; }
        if (orderType === 'delivery' && !formData.address) { setAlertModal({ isOpen: true, title: 'Address Required', message: "Enter Address" }); return; }
        if (netSubtotal < (settings?.minimumOrderAmount ?? 0)) { setAlertModal({ isOpen: true, title: 'Minimum Order', message: `Min ${settings?.minimumOrderAmount} required.` }); return; }

        const cardAmountToCheck = isPartial ? Number(partialAmounts.card) : (paymentMethod === 'card' ? total : 0);
        if (cardAmountToCheck > 0 && !onlineAccountId) { setAlertModal({ isOpen: true, title: 'Receiving Account Required', message: "For online payments, please select the receiving bank account." }); return; }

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

        // "Ask Everytime" Print Dispatcher Interception
        if (printSettings.askEverytime && overridePrintTarget === undefined) {
            setPendingOrderParams({ confirmedStaff: validatedStaff, skipShopCheck });
            setShowPrintSelectionModal(true);
            return;
        }

        // 💵 Cash Calculator Interception
        const cashToReceive = isPartial ? Number(partialAmounts.cash) : (paymentMethod === 'cash' ? total : 0);
        if (cashToReceive > 0 && !bypassCheckout && stationConfig.useCheckoutCalculator !== false) {
            setCheckoutParams({ confirmedStaff: validatedStaff, skipShopCheck, overridePrintTarget });
            setCashReceived('');
            setCalculatedChange(0);
            setCheckoutPhase('input');
            setShowCheckoutModal(true);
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

            // 🔢 Get Order Number (Local or Cloud)
            const getFinalNumber = async (): Promise<string> => {
                const sId = stationConfig?.stationId || 'POS';
                const branchIdForLocal = (activeBranchId && activeBranchId !== 'all') ? activeBranchId : 'default';

                // Helper to try fetching from Local Servers (Mongoose or PouchDB)
                const tryLocalServer = async () => {
                    const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                    if (isMongoLocalEnabled && isTauri) {
                        try {
                            const { mongoService } = await import('../services/mongoService');
                            const counterList = await mongoService.find('counters', { id: branchIdForLocal }).catch(() => []);
                            let nextNum = 1;
                            if (counterList.length > 0) {
                                const currentCounter = counterList[0];
                                nextNum = (currentCounter.lastOrderNumber || currentCounter.orderNumber || 0) + 1;
                                await mongoService.updateOne('counters', { id: branchIdForLocal }, { ...currentCounter, id: branchIdForLocal, lastOrderNumber: nextNum, updatedAt: new Date().toISOString() }, true);
                            } else {
                                await mongoService.updateOne('counters', { id: branchIdForLocal }, { id: branchIdForLocal, lastOrderNumber: 1, updatedAt: new Date().toISOString() }, true);
                            }
                            return String(nextNum);
                        } catch (_err) {
                            console.warn('Tauri native mongo counter fetch failed:', _err);
                        }
                    }

                    // Try Mongoose Mode (Port 3001)
                    if (isMongoLocalEnabled) {
                        try {
                            const activeIp = mongoIp || localServerIp || '127.0.0.1';
                            const targetIp = (activeIp === 'localhost' || activeIp === '127.0.0.1') ? '127.0.0.1' : activeIp;
                            const res = await Promise.race([
                                fetch(`http://${targetIp}:3001/api/orders/next-number?branchId=${branchIdForLocal}`),
                                new Promise<Response>((_, reject) => setTimeout(() => reject(new Error('TIMEOUT')), 4000))
                            ]);
                            if (res.ok) {
                                const data = await res.json();
                                if (data.success) return String(data.orderNumber);
                            }
                        } catch (_err) {
                            console.warn('Mongoose counter fetch failed:', _err);
                        }
                    }

                    // Try Electron/PouchDB Mode (Port 3001)
                    if (isLocalServerEnabled && localServerIp) {
                        try {
                            const targetIp = (localServerIp === 'localhost' || localServerIp === '127.0.0.1') ? '127.0.0.1' : localServerIp;
                            const res = await Promise.race([
                                fetch(`http://${targetIp}:3001/api/orders/next-number?branchId=${branchIdForLocal}`),
                                new Promise<Response>((_, reject) => setTimeout(() => reject(new Error('TIMEOUT')), 4000))
                            ]);
                            if (res.ok) {
                                const data = await res.json();
                                if (data.success) return String(data.orderNumber);
                            }
                        } catch (_err) {
                            addNotification({ title: 'Local Server Error', message: 'Failed to fetch the next order number from local server.', type: 'warning' });
                        }
                    }
                    return null;
                };

                // Try SQLite Counter offline first
                const trySqliteCounter = async (): Promise<string | null> => {
                    try {
                        const { sqliteService } = await import('../services/sqliteService');
                        await sqliteService.initialize();
                        const branchKey = branchIdForLocal;
                        
                        const rows = await sqliteService.query('SELECT data FROM counters WHERE id = ?', [branchKey]);
                        let nextNum = 1;
                        let lastResetAt = new Date().toISOString();
                        let existingData: any = {};
                        
                        if (rows.length > 0) {
                            existingData = JSON.parse(rows[0].data);
                            const lastNum = typeof existingData.lastOrderNumber === 'number'
                                ? existingData.lastOrderNumber
                                : (typeof existingData.counter === 'number' ? existingData.counter : 0);
                            nextNum = lastNum + 1;
                            lastResetAt = existingData.lastResetAt || existingData.updatedAt || new Date().toISOString();
                        } else {
                            const localKey = `pos_local_counter_${branchKey}`;
                            const localVal = parseInt(localStorage.getItem(localKey) || '0');
                            if (localVal > 0) {
                                nextNum = localVal + 1;
                            }
                        }
                        
                        // Dual safety update to localStorage
                        const localKey = `pos_local_counter_${branchKey}`;
                        localStorage.setItem(localKey, nextNum.toString());
                        
                        const updatedData = {
                            ...existingData,
                            id: branchKey,
                            lastOrderNumber: nextNum,
                            lastResetAt,
                            updatedAt: new Date().toISOString()
                        };
                        
                        await sqliteService.run(
                            'INSERT INTO counters (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                            [branchKey, JSON.stringify(updatedData), new Date().toISOString(), 'synced']
                        );
                        
                        return nextNum.toString();
                    } catch (_err) {
                        console.error('Failed to get/increment SQLite counter:', _err);
                        return null;
                    }
                };

                // Fallback to localStorage if everything else fails
                const tryLocalStorage = () => {
                    const localKey = `pos_local_counter_${branchIdForLocal}`;
                    const nextVal = (parseInt(localStorage.getItem(localKey) || '0')) + 1;
                    localStorage.setItem(localKey, nextVal.toString());
                    return `${sId}-${nextVal}`;
                };

                // Scenario 1: Local First, Mongo Local, or SQLite Local Mode -> Local Server/SQLite is primary
                if (isLocalFirst || isMongoLocalEnabled || isSqliteLocalEnabled) {
                    if (isSqliteLocalEnabled) {
                        const sqliteNum = await trySqliteCounter();
                        if (sqliteNum) return sqliteNum;
                        return tryLocalStorage();
                    }
                    const localNum = await tryLocalServer();
                    if (localNum) return localNum;
                    
                    // Fallback to browser storage directly, avoiding cloud entirely in local mode
                    return tryLocalStorage();
                }

                // Scenario 2: Cloud Mode but Offline -> Prefer Local Server, then LocalStorage
                if (!navigator.onLine && !isLocalFirst) {
                    const localNum = await tryLocalServer();
                    if (localNum) return localNum;
                    return tryLocalStorage();
                }

                // Scenario 3: Regular Cloud (Firebase) with Atomic Transaction
                try {
                    const targetBranchId = (activeBranchId && activeBranchId !== 'all') 
                        ? activeBranchId 
                        : 'default';
                    
                    const counterRef = doc(db, 'branch_counters', targetBranchId);
                    
                    return await Promise.race([
                        runTransaction(db, async (t) => {
                            const snap = await t.get(counterRef);
                            let n = 1; 
                            if (snap.exists()) {
                                n = (snap.data().lastOrderNumber || 0) + 1;
                            }
                            t.set(counterRef, { 
                                lastOrderNumber: n,
                                lastResetAt: snap.exists() ? snap.data().lastResetAt : serverTimestamp(),
                                updatedAt: serverTimestamp() 
                            }, { merge: true });
                            return n.toString();
                        }),
                        new Promise<string>((_, reject) => setTimeout(() => reject(new Error('TIMEOUT')), 15000))
                    ]);
                } catch (_err: any) {
                    console.error('Cloud counter transaction failed:', _err);
                    addNotification({ 
                        title: 'Cloud Sync Issue', 
                        message: `Cloud counter failed: ${_err?.message || String(_err)}. Falling back to local server for order numbering.`, 
                        type: 'warning' 
                    });
                    const localNum = await tryLocalServer();
                    if (localNum) return localNum;
                    
                    return tryLocalStorage();
                }
            };

            // Generate finalId and confirmedNumber without hitting Cloud if Force Local is active
            const confirmedNumber = editingOrderId ? originalOrder?.orderNumber : await getFinalNumber();
            const finalId = editingOrderId 
                ? editingOrderId 
                : (false 
                    ? `local_${Date.now()}_${Math.random().toString(36).substr(2, 9)}` 
                    : doc(collection(db, 'orders')).id);
            
            const cloudTimestamp = serverTimestamp();
            const finalTimestamp = cloudTimestamp;

            // Calculate editHistory if we are editing an order
            let editHistory: any[] = originalOrder?.editHistory ? [...originalOrder.editHistory] : [];
            if (editingOrderId && originalOrder) {
                // If it's the first edit (editHistory is empty), add the original state first
                if (editHistory.length === 0) {
                    editHistory.push({
                        editedAt: originalOrder.createdAt 
                            ? (typeof originalOrder.createdAt === 'string' ? originalOrder.createdAt : ((originalOrder.createdAt as any).toDate?.()?.toISOString() || new Date(((originalOrder.createdAt as any).seconds || Date.now() / 1000) * 1000).toISOString()))
                            : new Date().toISOString(),
                        editedBy: originalOrder.processedBy || { name: 'Original Order' },
                        items: JSON.parse(JSON.stringify(originalOrder.items || [])),
                        total: originalOrder.total || 0,
                        subtotal: originalOrder.subtotal || 0,
                        discount: originalOrder.discount || 0
                    });
                }
                
                // Add the current edit state
                const currentMappedItems = cart.map(i => {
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
                        costPrice: (i.costPrice || 0) + (i.subItems?.reduce((sum, si) => sum + (si.costPrice || 0), 0) || 0),
                        imageUrl: i.imageUrl || "",
                        category: i.category || "",
                        selectedVariant: i.selectedVariant || null,
                        selectedFlavor: i.selectedFlavor || null,
                        sentToKitchenQty: originalItem?.sentToKitchenQty || 0,
                        isReady: finalIsReady,
                        readyQuantity: alreadyReady,
                        inventoryDeducted: false,
                        deductedQuantity: 0,
                        isServed: finalIsServed,
                        servedQuantity: alreadyServed,
                        subItems: i.subItems ? JSON.parse(JSON.stringify(i.subItems)) : null,
                        items: i.items ? JSON.parse(JSON.stringify(i.items)) : null,
                        selectedSelections: i.selectedSelections ? JSON.parse(JSON.stringify(i.selectedSelections)) : null,
                        notes: i.notes || i.instructions || "",
                        instructions: i.instructions || i.notes || ""
                    };
                });

                editHistory.push({
                    editedAt: new Date().toISOString(),
                    editedBy: {
                        uid: staff.uid,
                        name: staff.name,
                        email: user?.email || '',
                        role: role || 'staff'
                    },
                    items: currentMappedItems,
                    total: total,
                    subtotal: subtotal,
                    discount: discount
                });
            }

            const calculatedLedgerBalance = (function() {
                if (!selectedCustomer) return undefined;
                const newLedgerAmount = (paymentMethod === 'ledger' && !['cancelled', 'refunded', 'void'].includes(tempStatus || 'pending')) 
                    ? total 
                    : (isPartial ? (partialAmounts.ledger || 0) : 0);
                if (editingOrderId && originalOrder) {
                    const wasLedgerLiability = originalOrder.paymentMethod === 'ledger' && originalOrder.paymentStatus !== 'paid' && !['cancelled', 'refunded', 'void'].includes(originalOrder.status || '');
                    const oldLedgerAmount = wasLedgerLiability ? (originalOrder.total || 0) : (originalOrder.paymentSplits?.ledger || 0);
                    return (selectedCustomer.ledgerBalance || 0) + newLedgerAmount - oldLedgerAmount;
                }
                return (selectedCustomer.ledgerBalance || 0) + newLedgerAmount;
            })();

            const baseOrderData = {
                id: finalId,
                contactInfo: { fullName: finalFullName, phoneNumber: finalPhone, whatsappNumber: finalWhatsapp },
                shippingAddress: orderType === 'delivery' ? formData.address : (orderType === 'dine_in' ? `Table No: ${tableNumber}` : 'Pickup at Counter'),
                uid: selectedCustomer?.id || originalOrder?.uid || null,
                customerLedgerBalance: calculatedLedgerBalance,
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
                        costPrice: (i.costPrice || 0) + (i.subItems?.reduce((sum, si) => sum + (si.costPrice || 0), 0) || 0),
                        imageUrl: i.imageUrl || "",
                        category: i.category || "",
                        selectedVariant: i.selectedVariant || null,
                        selectedFlavor: i.selectedFlavor || null,
                        sentToKitchenQty: originalItem?.sentToKitchenQty || 0,
                        isReady: finalIsReady,
                        readyQuantity: alreadyReady,
                        inventoryDeducted: false,
                        deductedQuantity: 0,
                        isServed: finalIsServed,
                        servedQuantity: alreadyServed,
                        subItems: i.subItems ? JSON.parse(JSON.stringify(i.subItems)) : null,
                        items: i.items ? JSON.parse(JSON.stringify(i.items)) : null,
                        selectedSelections: i.selectedSelections ? JSON.parse(JSON.stringify(i.selectedSelections)) : null,
                        notes: i.notes || i.instructions || "",
                        instructions: i.instructions || i.notes || "",
                        originalPrice: i.originalPrice !== undefined ? i.originalPrice : i.price,
                        menuPrice: i.menuPrice !== undefined ? i.menuPrice : (i.originalPrice || i.price),
                        cartDiscountType: i.cartDiscountType || null,
                        cartDiscountValue: i.cartDiscountValue || 0
                    };
                }),
                categories: Array.from(new Set(cart.map(i => i.category).filter(Boolean))),
                subtotal,
                tax,
                deliveryFee,
                packagingCharges,
                discount,
                total,
                kitchenInstructions: generalNote,
                deliveryInstructions: generalNote,
                manualDiscount: {
                    amount: manualAdjustments.discountAmount,
                    type: manualAdjustments.discountType
                },
                paymentStatus: (tempStatus && ['cancelled', 'refunded', 'void'].includes(tempStatus)) ? 'unpaid' : (finalIsPaid ? 'paid' : (paymentMethod === 'ledger' ? 'ledger' : (isPartial && partialAmounts.ledger > 0 ? 'partial_ledger' : 'unpaid'))),
                paymentTiming: originalOrder?.paymentTiming || 'after',
                sessionStartDate: (function() {
                    const globalTs = currentResetTimestamp;
                    const localTs = localResetTimestamp;
                    const getTsMillis = (o: any) => {
                        if (!o) return 0;
                        if (o.toMillis) return o.toMillis();
                        if (o.seconds) return o.seconds * 1000;
                        if (typeof o === 'string') return new Date(o).getTime();
                        return new Date(o).getTime() || 0;
                    };
                    const gMillis = getTsMillis(globalTs);
                    const lMillis = getTsMillis(localTs);
                    
                    if (gMillis > 0 && lMillis > 0) {
                        return gMillis < lMillis ? globalTs : localTs;
                    }
                    return globalTs || localTs || null;
                })(),
                createdAt: editingOrderId ? originalOrder?.createdAt : finalTimestamp,
                paymentMethod: isPartial ? 'split' : paymentMethod,
                paymentSplits: isPartial ? partialAmounts : null,
                deliveryMethod: orderType,
                tableNumber: orderType === 'dine_in' ? tableNumber : null,
                updatedAt: finalTimestamp,
                orderNumber: confirmedNumber,
                invoiceNumber: (function() {
                    if (editingOrderId && originalOrder?.invoiceNumber) return originalOrder.invoiceNumber;
                    const todayStr = new Date().toISOString().split('T')[0].replace(/-/g, '');
                    const cleanNum = String(confirmedNumber || '000').split('-').pop()?.padStart(3, '0') || '000';
                    return `${todayStr}${cleanNum}`;
                })(),
                isProvisional: String(confirmedNumber).includes('-'),
                offlineRef: String(confirmedNumber).includes('-') ? confirmedNumber : null,
                branchId: activeBranchId,
                businessId: businessId || null,
                businessDate: localBusinessDate || globalSettings?.businessDate || new Date().toISOString().split('T')[0],
                isPrinted: overridePrintTarget !== undefined 
                    ? (overridePrintTarget === 'customer' || overridePrintTarget === 'all')
                    : !!printSettings.receipt[orderType as keyof typeof printSettings.receipt],
                isKotPrinted: overridePrintTarget !== undefined 
                    ? (overridePrintTarget === 'kot' || overridePrintTarget === 'all')
                    : !!printSettings.kot[orderType as keyof typeof printSettings.kot],
                deliveryPartnerId: selectedPartner?.id || null,
                deliveryPartnerName: selectedPartner?.name || null,
                status: tempStatus || originalOrder?.status || 'pending',
                editHistory: editingOrderId ? editHistory : (originalOrder?.editHistory || null)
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
            const sR = overridePrintTarget !== undefined 
                ? (overridePrintTarget === 'customer' || overridePrintTarget === 'all')
                : printSettings.receipt[orderType as keyof typeof printSettings.receipt];
            const sK = overridePrintTarget !== undefined 
                ? (overridePrintTarget === 'kot' || overridePrintTarget === 'all')
                : printSettings.kot[orderType as keyof typeof printSettings.kot];
            const printObj = { ...baseOrderData, orderNumber: confirmedNumber, createdAt: new Date() };

            // Check if we should print (Always on new, Conditional on update)
            const shouldPrint = !editingOrderId || printSettings.printOnUpdate;
            if (shouldPrint && (sR || sK)) {
                handlePrint(printObj, sR && sK ? 'all' : sR ? 'customer' : 'kot');
            }

            // --- LOCAL FIRST / MONGO HYBRID LOGIC INTERCEPTION ---
            if (isLocalFirst || isMongoLocalEnabled || isSqliteLocalEnabled) {
                // Prepare common local data structure
                const localOrderData = {
                    ...baseOrderData,
                    businessId: globalSettings?.businessId || activeBranchId,
                    orderNumber: confirmedNumber,
                    status: editingOrderId && originalOrder ? (tempStatus || originalOrder.status) : (globalSettings?.defaultOrderStatus || (globalSettings?.orderVerification?.staff ? 'verifying' : 'pending')),
                    source: 'order-taker-pos',
                    _source: isSqliteLocalEnabled ? 'sqlite_local' : 'mongo_local',
                    processedBy: staff,
                    isProvisional: String(confirmedNumber).includes('-'),
                    sessionStartDate: baseOrderData.sessionStartDate 
                        ? (typeof baseOrderData.sessionStartDate === 'string' ? baseOrderData.sessionStartDate : ((baseOrderData.sessionStartDate as any).toDate?.()?.toISOString() || new Date(((baseOrderData.sessionStartDate as any).seconds || Date.now() / 1000) * 1000).toISOString()))
                        : new Date().toISOString(),
                    createdAt: editingOrderId && originalOrder && originalOrder.createdAt 
                        ? (typeof originalOrder.createdAt === 'string' ? originalOrder.createdAt : ((originalOrder.createdAt as any).toDate?.()?.toISOString() || new Date(((originalOrder.createdAt as any).seconds || Date.now() / 1000) * 1000).toISOString()))
                        : new Date().toISOString(),
                    updatedAt: new Date().toISOString(),
                    timeline: editingOrderId && originalOrder
                        ? [
                            ...(Array.isArray(originalOrder.timeline) ? originalOrder.timeline : []),
                            {
                                action: 'order_updated',
                                value: 'Order Modified',
                                at: new Date().toISOString(),
                                user: { uid: staff.uid, name: staff.name, email: user?.email || '', role: role || 'staff' },
                                note: tempStatus && tempStatus !== originalOrder.status ? `Status changed to ${tempStatus}` : 'Updated via Local POS'
                            }
                        ]
                        : [{
                            action: 'order_placed',
                            value: globalSettings?.defaultOrderStatus || (globalSettings?.orderVerification?.staff ? 'verifying' : 'pending'),
                            at: new Date().toISOString(),
                            user: { uid: staff.uid, name: staff.name, email: user?.email || '', role: role || 'staff' }
                        }]
                };

                const trySqliteSave = async () => {
                    if (isSqliteLocalEnabled) {
                        try {
                            const { sqliteService } = await import('../services/sqliteService');
                            await sqliteService.initialize();
                            const now = new Date().toISOString();
                            const dataStr = JSON.stringify(localOrderData);
                            await sqliteService.run(
                                'INSERT INTO orders (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                                [localOrderData.id, dataStr, now, 'pending']
                            );
                            return 'sqlite';
                        } catch (_err) {
                            console.error('[SQLite Mode] Save Failed:', _err);
                        }
                    }
                    return null;
                };



                const processFinanceSqlite = async () => {
                    try {
                        const { sqliteService } = await import('../services/sqliteService');
                        await sqliteService.initialize();

                        const cardAmount = isPartial ? partialAmounts.card : (paymentMethod === 'card' && finalIsPaid ? baseOrderData.total : 0);
                        const paymentChanged = originalOrder
                            ? (originalOrder.paymentMethod !== baseOrderData.paymentMethod ||
                               originalOrder.paymentStatus !== baseOrderData.paymentStatus ||
                               originalOrder.total !== baseOrderData.total ||
                               JSON.stringify(originalOrder.paymentSplits) !== JSON.stringify(baseOrderData.paymentSplits))
                            : true;
                        
                        const isTerminalNow = (tempStatus || baseOrderData.status || localOrderData.status) === 'cancelled' || (tempStatus || baseOrderData.status || localOrderData.status) === 'void';

                        // 1. Reversal logic if editing and payment changed, or if moving to terminal status
                        if (editingOrderId && originalOrder) {
                            const wasCard = originalOrder.paymentMethod === 'card';
                            const wasPartial = originalOrder.isPartial === true;
                            const wasCardAmount = wasPartial ? (originalOrder.paymentSplits?.card || 0) : (wasCard && originalOrder.paymentStatus === 'paid' ? (originalOrder.total || 0) : 0);

                            if (wasCardAmount > 0 && (paymentChanged || isTerminalNow)) {
                                // Find any income transactions associated with this order
                                const txRows = await sqliteService.query('SELECT id, data FROM financetransactions');
                                for (const row of txRows) {
                                    const txData = JSON.parse(row.data);
                                    if (txData.relatedOrderId === originalOrder.id && txData.type === 'income') {
                                        if (txData.status === 'pending_verification') {
                                            // Cancel transaction
                                            const updatedTx = {
                                                ...txData,
                                                status: 'cancelled',
                                                description: `[WASTED] ${txData.description} (Order #${originalOrder.orderNumber} ${isTerminalNow ? 'TERMINAL' : 'MODIFIED'})`
                                            };
                                            await sqliteService.run(
                                                'UPDATE financetransactions SET data = ?, updatedAt = ?, syncStatus = ? WHERE id = ?',
                                                [JSON.stringify(updatedTx), new Date().toISOString(), 'pending', row.id]
                                            );
                                        } else if (txData.status === 'posted') {
                                            // Mark original transaction as reversed
                                            const updatedTx = {
                                                ...txData,
                                                description: `${txData.description} [REVERSED/WASTED - ORDER MODIFIED/CANCELLED]`
                                            };
                                            await sqliteService.run(
                                                'UPDATE financetransactions SET data = ?, updatedAt = ?, syncStatus = ? WHERE id = ?',
                                                [JSON.stringify(updatedTx), new Date().toISOString(), 'pending', row.id]
                                            );

                                            // Create reversing expense transaction
                                            const revId = `ftx_rev_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
                                            const revTx = {
                                                id: revId,
                                                type: 'expense',
                                                voucherNo: `REV-EDIT-${Math.floor(Date.now() / 1000)}`,
                                                category: 'Order Edit/Cancellation Reversal',
                                                amount: txData.amount,
                                                fromAccountId: txData.toAccountId,
                                                accountName: txData.accountName,
                                                date: new Date().toISOString(),
                                                businessDate: localBusinessDate || globalSettings?.businessDate || new Date().toISOString().split('T')[0],
                                                description: `[Order Incomplete - Voucher Wasted] Auto-reversal for Order #${originalOrder.orderNumber} (${isTerminalNow ? 'TERMINAL' : 'MODIFIED'})`,
                                                reference: `REV-ORDER-${originalOrder.orderNumber}`,
                                                relatedOrderId: originalOrder.id,
                                                status: 'posted',
                                                createdBy: name || 'System (Auto)',
                                                source: 'pos',
                                                branchId: txData.branchId || 'all',
                                                branchIds: txData.branchIds || ['all']
                                            };

                                            await sqliteService.run(
                                                'INSERT INTO financetransactions (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?)',
                                                [revId, JSON.stringify(revTx), new Date().toISOString(), 'pending']
                                            );

                                            // Revert account balance
                                            if (txData.toAccountId) {
                                                const accRows = await sqliteService.query('SELECT data FROM financeaccounts WHERE id = ?', [txData.toAccountId]);
                                                if (accRows.length > 0) {
                                                    const accData = JSON.parse(accRows[0].data);
                                                    accData.balance = Number(accData.balance || 0) - Number(txData.amount);
                                                    accData.updatedAt = new Date().toISOString();
                                                    await sqliteService.run(
                                                        'UPDATE financeaccounts SET data = ?, updatedAt = ?, syncStatus = ? WHERE id = ?',
                                                        [JSON.stringify(accData), new Date().toISOString(), 'pending', txData.toAccountId]
                                                    );
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        // 2. Add new transaction & update account balance
                        if ((!editingOrderId || paymentChanged) && cardAmount > 0 && onlineAccountId && !isTerminalNow) {
                            const selectedAccRows = await sqliteService.query('SELECT data FROM financeaccounts WHERE id = ?', [onlineAccountId]);
                            let selectedAccName = 'Unknown';
                            let selectedAcc = null;
                            if (selectedAccRows.length > 0) {
                                selectedAcc = JSON.parse(selectedAccRows[0].data);
                                selectedAccName = selectedAcc.name || 'Unknown';
                            }

                            const targetBusinessDate = localBusinessDate || globalSettings?.businessDate || (currentResetTimestamp
                                ? (typeof (currentResetTimestamp as any).toDate === 'function'
                                    ? (currentResetTimestamp as any).toDate().toISOString().split('T')[0]
                                    : new Date(currentResetTimestamp as any).toISOString().split('T')[0])
                                : new Date().toISOString().split('T')[0]);

                            const localTxId = `ftx_op_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
                            const txPayload = {
                                id: localTxId,
                                type: 'income',
                                voucherNo: `OP-${confirmedNumber}`,
                                category: 'Order Payment (Online)',
                                amount: cardAmount,
                                toAccountId: onlineAccountId,
                                accountName: selectedAccName,
                                date: new Date().toISOString(),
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
                            };

                            // Save transaction locally to SQLite
                            await sqliteService.run(
                                'INSERT INTO financetransactions (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?)',
                                [localTxId, JSON.stringify(txPayload), new Date().toISOString(), 'pending']
                            );

                            if (requireOnlineVerification) {
                                addNotification({
                                    title: 'Finance Notification',
                                    message: `Online payment of Rs. ${cardAmount} sent to Finance for verification.`,
                                    type: 'info'
                                });
                            } else {
                                // Update account balance locally in SQLite
                                if (selectedAcc) {
                                    selectedAcc.balance = Number(selectedAcc.balance || 0) + Number(cardAmount);
                                    selectedAcc.updatedAt = new Date().toISOString();
                                    await sqliteService.run(
                                        'UPDATE financeaccounts SET data = ?, updatedAt = ?, syncStatus = ? WHERE id = ?',
                                        [JSON.stringify(selectedAcc), new Date().toISOString(), 'pending', onlineAccountId]
                                    );
                                }

                                addNotification({
                                    title: 'Payment Verified',
                                    message: `Online payment of Rs. ${cardAmount} recorded and ledger updated.`,
                                    type: 'success'
                                });
                            }
                        }
                    } catch (financeErr) {
                        console.error('[Finance] SQLite Transaction Process Failed:', financeErr);
                    }
                };

                const tryServerSave = async () => {
                    // --- Try MongoDB mode first (independent protocol) ---
                    if (isMongoLocalEnabled) {
                        const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                        if (isTauri) {
                            try {
                                console.log('[Mongo Mode] Attempting save via Tauri native mongoService');
                                const { mongoService } = await import('../services/mongoService');
                                await mongoService.updateOne('orders', { id: localOrderData.id }, localOrderData, true);
                                console.log('[Mongo Mode] Tauri Native Save Successful');
                                return 'tauri_mongo';
                            } catch (e) {
                                console.error('[Mongo Mode] Tauri Native Save Failed:', e);
                            }
                        }

                        try {
                            const activeIp = mongoIp || localServerIp || '127.0.0.1';
                            const targetIp = (activeIp === 'localhost' || activeIp === '127.0.0.1') ? '127.0.0.1' : activeIp;
                            console.log(`[Mongo Mode] Attempting save to: http://${targetIp}:3001/api/orders`);
                            const res = await Promise.race([
                                fetch(`http://${targetIp}:3001/api/orders`, {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify(localOrderData)
                                }),
                                new Promise<Response>((_, reject) => setTimeout(() => reject(new Error('TIMEOUT')), 5000))
                            ]);
                            if (res.ok) {
                                console.log('[Mongo Mode] Save Successful');
                                return 'mongo';
                            }
                            const errData = await res.json().catch(() => ({}));
                            console.error('[Mongo Mode] Server Error:', errData);
                        } catch (e) {
                            console.error('[Mongo Mode] Fetch Failed:', e);
                        }
                    }

                    // --- Fallback to Electron/Local Server mode ---
                    if ((isLocalFirst || isLocalServerEnabled) && isServerOnline && localServerIp) {
                        try {
                            const res = await Promise.race([
                                fetch(`http://${localServerIp}:3001/api/orders`, {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify(localOrderData)
                                }),
                                new Promise<Response>((_, reject) => setTimeout(() => reject(new Error('TIMEOUT')), 5000))
                            ]);
                            if (res.ok) return 'local';
                        } catch (e) {
                            console.error('[Local Server] Save Failed:', e);
                        }
                    }

                    return null;
                };

                const tryBrowserFallback = async () => {
                    try {
                        const browserOrderData = {
                            ...localOrderData,
                            isFallback: true,
                            storedAt: new Date().toISOString()
                        };
                        await BrowserDataService.saveOrder(browserOrderData);
                        return true;
                    } catch (fallbackErr) {
                        return false;
                    }
                };

                // --- OPTIMISTIC LOCAL SAVING ---
                const sqliteSaveResult = await trySqliteSave();
                const serverSaveResult = sqliteSaveResult || await tryServerSave();
                let saved: boolean = !!serverSaveResult;
                let usedFallback = false;
                // Track which IP was used for inventory processing
                const rawIp = serverSaveResult === 'mongo' ? (mongoIp || localServerIp || '127.0.0.1') : (serverSaveResult === 'local' ? localServerIp : null);
                const savedViaIp = (rawIp === 'localhost' || rawIp === '127.0.0.1') ? '127.0.0.1' : rawIp;

                if (!saved) {
                    saved = await tryBrowserFallback();
                    usedFallback = true;
                }
                
                if (saved) {
                    if (serverSaveResult === 'sqlite') {
                        const runSqliteInventory = async () => {
                            try {
                                if (editingOrderId && originalOrder) {
                                    await revertOrderInventory(originalOrder, true);
                                }
                                await processOrderInventory(localOrderData);
                            } catch (_err) {
                                console.error('SQLite inventory processing failed:', _err);
                            }
                        };
                        runSqliteInventory();
                        // Process finance transaction in SQLite locally
                        processFinanceSqlite();
                    } else if (serverSaveResult === 'tauri_mongo') {
                        const runTauriInventory = async () => {
                            try {
                                if (editingOrderId && originalOrder) {
                                    await revertOrderInventory(originalOrder, true);
                                }
                                await processOrderInventory(localOrderData);
                            } catch (_err) {
                                console.error('Tauri Mongo inventory processing failed:', _err);
                            }
                        };
                        runTauriInventory();

                        const cardAmount = isPartial ? partialAmounts.card : (paymentMethod === 'card' && finalIsPaid ? baseOrderData.total : 0);
                        const paymentChanged = originalOrder
                            ? (originalOrder.paymentMethod !== baseOrderData.paymentMethod ||
                               originalOrder.paymentStatus !== baseOrderData.paymentStatus ||
                               originalOrder.total !== baseOrderData.total ||
                               JSON.stringify(originalOrder.paymentSplits) !== JSON.stringify(baseOrderData.paymentSplits))
                            : true;
                        const isTerminalNow = (tempStatus || baseOrderData.status || localOrderData.status) === 'cancelled' || (tempStatus || baseOrderData.status || localOrderData.status) === 'void';

                        if ((!editingOrderId || paymentChanged) && cardAmount > 0 && onlineAccountId && !isTerminalNow) {
                            const runTauriFinance = async () => {
                                try {
                                    const { mongoService } = await import('../services/mongoService');
                                    const accounts = await mongoService.find('financeaccounts', { id: onlineAccountId }).catch(() => []);
                                    const selectedAcc = accounts[0];
                                    const targetBusinessDate = localBusinessDate || globalSettings?.businessDate || new Date().toISOString().split('T')[0];

                                    const localTxId = `ftx_op_${Date.now()}`;
                                    const txPayload = {
                                        id: localTxId,
                                        type: 'income',
                                        voucherNo: `OP-${confirmedNumber}`,
                                        category: 'Order Payment (Online)',
                                        amount: cardAmount,
                                        toAccountId: onlineAccountId,
                                        accountName: selectedAcc?.name || 'Unknown',
                                        date: new Date().toISOString(),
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
                                    };

                                    await mongoService.updateOne('financetransactions', { id: localTxId }, txPayload, true);
                                    if (!requireOnlineVerification && selectedAcc) {
                                        const updatedBalance = (selectedAcc.balance || 0) + cardAmount;
                                        await mongoService.updateOne('financeaccounts', { id: onlineAccountId }, { ...selectedAcc, balance: updatedBalance, updatedAt: new Date().toISOString() }, true);
                                    }
                                } catch (txErr) {
                                    console.error('Tauri Mongo finance process failed:', txErr);
                                }
                            };
                            runTauriFinance();
                        }
                    } else if (savedViaIp && !usedFallback) {
                        const runInventoryProcess = async () => {
                            try {
                                const invPort = serverSaveResult === 'mongo' ? 3001 : 3001;
                                
                                // 1. If editing, revert old order items first
                                if (editingOrderId && originalOrder) {
                                    await fetch(`http://${savedViaIp}:${invPort}/api/inventory/revert-order`, {
                                        method: 'POST',
                                        headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({ order: originalOrder, force: true })
                                    });
                                }

                                // 2. Process new order items (Server checks if terminal status)
                                await fetch(`http://${savedViaIp}:${invPort}/api/inventory/process-order`, {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ order: localOrderData })
                                });
                            } catch (invErr) {
                                console.error(`[${serverSaveResult}] Inventory Sync Failed:`, invErr);
                            }
                        };
                        runInventoryProcess(); // Execute without await

                        // --- NEW: Process Finance/Voucher locally (Background/Non-blocking) ---
                        const cardAmount = isPartial ? partialAmounts.card : (paymentMethod === 'card' && finalIsPaid ? baseOrderData.total : 0);
                        const paymentChanged = originalOrder
                            ? (originalOrder.paymentMethod !== baseOrderData.paymentMethod ||
                               originalOrder.paymentStatus !== baseOrderData.paymentStatus ||
                               originalOrder.total !== baseOrderData.total ||
                               JSON.stringify(originalOrder.paymentSplits) !== JSON.stringify(baseOrderData.paymentSplits))
                            : true;
                        const isTerminalNow = (tempStatus || baseOrderData.status || localOrderData.status) === 'cancelled' || (tempStatus || baseOrderData.status || localOrderData.status) === 'void';

                        if ((!editingOrderId || paymentChanged) && cardAmount > 0 && onlineAccountId && !isTerminalNow) {
                            const runFinanceProcess = async () => {
                                try {
                                    const selectedAcc = financeAccounts.find(a => a.id === onlineAccountId);
                                    
                                    // Calculate target business date (prioritize active business date from config)
                                    const targetBusinessDate = localBusinessDate || globalSettings?.businessDate || (currentResetTimestamp
                                        ? (typeof (currentResetTimestamp as any).toDate === 'function'
                                            ? (currentResetTimestamp as any).toDate().toISOString().split('T')[0]
                                            : new Date(currentResetTimestamp as any).toISOString().split('T')[0])
                                        : new Date().toISOString().split('T')[0]);

                                    const localTxId = `ftx_op_${Date.now()}`;
                                    const txPayload = {
                                        id: localTxId,
                                        type: 'income',
                                        voucherNo: `OP-${confirmedNumber}`,
                                        category: 'Order Payment (Online)',
                                        amount: cardAmount,
                                        toAccountId: onlineAccountId,
                                        accountName: selectedAcc?.name || 'Unknown',
                                        date: new Date().toISOString(),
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
                                    };

                                    // Save transaction locally to MongoDB
                                    await fetch(`http://${savedViaIp}:3001/api/finance_transactions`, {
                                        method: 'POST',
                                        headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify(txPayload)
                                    });

                                    if (requireOnlineVerification) {
                                        addNotification({
                                            title: 'Finance Notification',
                                            message: `Online payment of Rs. ${cardAmount} sent to Finance for verification.`,
                                            type: 'info'
                                        });
                                    } else {
                                        // Update account balance locally in MongoDB
                                        try {
                                            const accRes = await fetch(`http://${savedViaIp}:3001/api/finance_accounts`);
                                            const accData = await accRes.json();
                                            if (accData.success) {
                                                const currentAcc = accData.data.find((a: any) => (a.id || a._id) === onlineAccountId);
                                                if (currentAcc) {
                                                    const updatedBalance = (currentAcc.balance || 0) + cardAmount;
                                                    await fetch(`http://${savedViaIp}:3001/api/finance_accounts`, {
                                                        method: 'POST',
                                                        headers: { 'Content-Type': 'application/json' },
                                                        body: JSON.stringify({
                                                            ...currentAcc,
                                                            id: onlineAccountId,
                                                            balance: updatedBalance,
                                                            updatedAt: new Date().toISOString()
                                                        })
                                                    });
                                                }
                                            }
                                        } catch (accErr) {
                                            console.error('Failed to update local finance account balance:', accErr);
                                        }

                                        addNotification({
                                            title: 'Payment Verified',
                                            message: `Online payment of Rs. ${cardAmount} recorded and ledger updated.`,
                                            type: 'success'
                                        });
                                    }
                                } catch (financeErr) {
                                    console.error('[Finance] Local Transaction Process Failed:', financeErr);
                                }
                            };
                            runFinanceProcess(); // Execute without await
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
                    setGeneralNote('');
                    setOrderType(stationConfig.defaultOrderType);
                    clearManualAdjustments();
                    setDeductInfo(null);

                    addNotification({
                        title: usedFallback ? "Saved in Browser" : (isMongoLocalEnabled && !isLocalFirst ? "Mongo Hybrid: Processed" : "Order Processed"),
                        message: usedFallback 
                            ? `Server unreachable. Order #${confirmedNumber} saved in browser storage.` 
                            : (isMongoLocalEnabled && !isLocalFirst 
                                ? `Order #${confirmedNumber} processed via local MongoDB (Hybrid Mode).`
                                : `Order #${confirmedNumber} saved to local server.`),
                        type: usedFallback ? 'warning' : 'success'
                    });
                } else {
                    throw new Error("Critical: Local storage failed.");
                }
            }
            // --- END OPTIMISTIC LOCAL SAVING ---

            // 🏁 6. FINALIZE BALANCES (Atomic/Sync before Reset)
            const oldUid = originalOrder?.uid;
            const newUid = baseOrderData.uid;

            const updateLocalCustomerStats = async (customerId: string, ledgerDiff: number, orderCountDiff: number) => {
                // --- SQLITE MODE ---
                if (isSqliteLocalEnabled) {
                    try {
                        const { sqliteService } = await import('../services/sqliteService');
                        await sqliteService.initialize();

                        const rows = await sqliteService.query('SELECT data FROM customers WHERE id = ?', [customerId]);
                        if (rows && rows.length > 0) {
                            const customerData = JSON.parse(rows[0].data);
                            if (ledgerDiff !== 0) {
                                customerData.ledgerBalance = Number(customerData.ledgerBalance || 0) + Number(ledgerDiff);
                            }
                            if (orderCountDiff !== 0) {
                                customerData.totalOrders = Number(customerData.totalOrders || 0) + Number(orderCountDiff);
                            }
                            customerData.updatedAt = new Date().toISOString();

                            let syncStatus = 'pending';
                            if (isSqliteCloudSyncEnabled && isOnline) {
                                try {
                                    const { doc, updateDoc, serverTimestamp } = await import('firebase/firestore');
                                    const updatePayload: any = { updatedAt: serverTimestamp() };
                                    if (ledgerDiff !== 0) {
                                        updatePayload.ledgerBalance = increment(ledgerDiff);
                                    }
                                    if (orderCountDiff !== 0) {
                                        updatePayload.totalOrders = increment(orderCountDiff);
                                    }
                                    await updateDoc(doc(db, 'users', customerId), updatePayload);
                                    syncStatus = 'synced';
                                } catch (fbErr) {
                                    console.error('[updateLocalCustomerStats SQLite Cloud Sync failed]', fbErr);
                                }
                            }

                            await sqliteService.run(
                                'INSERT INTO customers (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                                [customerId, JSON.stringify(customerData), customerData.updatedAt, syncStatus]
                            );
                            console.log(`Successfully updated local SQLite customer balance/count for ${customerId}`);
                        } else {
                            console.warn('Customer not found in local SQLite database:', customerId);
                        }
                    } catch (_err) {
                        console.error('Failed to update local customer stats in SQLite:', _err);
                    }
                    return;
                }

                // --- MONGO MODE ---
                if (!isMongoLocalEnabled && !isTauriEnvironment()) return;
                try {
                    const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                    if (isTauri) {
                        const { mongoService } = await import('../services/mongoService');
                        const customers = await mongoService.find('customers', { id: customerId }).catch(() => []);
                        if (customers.length > 0) {
                            const customer = customers[0];
                            const updatedPayload: any = { ...customer };
                            if (ledgerDiff !== 0) {
                                updatedPayload.ledgerBalance = Number(customer.ledgerBalance || 0) + Number(ledgerDiff);
                            }
                            if (orderCountDiff !== 0) {
                                updatedPayload.totalOrders = Number(customer.totalOrders || 0) + Number(orderCountDiff);
                            }
                            updatedPayload.updatedAt = new Date().toISOString();
                            await mongoService.updateOne('customers', { id: customerId }, updatedPayload, true);
                            console.log(`Successfully updated local Tauri Mongo customer balance/count for ${customerId}`);
                        }
                        return;
                    }
                    const activeLocalIp = mongoIp || localServerIp || '127.0.0.1';
                    const targetIp = (activeLocalIp === 'localhost' || activeLocalIp === '127.0.0.1') ? '127.0.0.1' : activeLocalIp;
                    const res = await fetch(`http://${targetIp}:3001/api/customers/${customerId}`);
                    if (!res.ok) {
                        console.warn('Customer not found on local MongoDB server:', customerId);
                        return;
                    }
                    const data = await res.json();
                    if (data.success && data.data) {
                        const customer = data.data;
                        const updatedPayload: any = {};
                        if (ledgerDiff !== 0) {
                            updatedPayload.ledgerBalance = Number(customer.ledgerBalance || 0) + Number(ledgerDiff);
                        }
                        if (orderCountDiff !== 0) {
                            updatedPayload.totalOrders = Number(customer.totalOrders || 0) + Number(orderCountDiff);
                        }
                        
                        if (Object.keys(updatedPayload).length > 0) {
                            await fetch(`http://${targetIp}:3001/api/customers/${customerId}`, {
                                method: 'PATCH',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify(updatedPayload)
                            });
                            console.log(`Successfully updated local MongoDB customer balance/count for ${customerId}`);
                        }
                    }
                } catch (_err) {
                    console.error('Failed to update local customer stats in MongoDB:', _err);
                }
            };

            // Definition of Ledger Liability: Method is ledger AND Status is NOT paid AND Status is NOT terminal
            const TERMINAL_STATUSES = ['cancelled', 'refunded', 'void'];
            const wasLedgerLiability = originalOrder?.paymentMethod === 'ledger' && originalOrder?.paymentStatus !== 'paid' && !TERMINAL_STATUSES.includes(originalOrder?.status || '');
            const isNowLedgerLiability = baseOrderData.paymentMethod === 'ledger' && baseOrderData.paymentStatus !== 'paid' && !TERMINAL_STATUSES.includes(baseOrderData.status);

            if (oldUid === newUid) {
                // Case 1: Same Customer
                if (newUid) {
                    const oldLedgerAmount = wasLedgerLiability ? (originalOrder?.total || 0) : (originalOrder?.paymentSplits?.ledger || 0);
                    const newLedgerAmount = isNowLedgerLiability ? baseOrderData.total : (isPartial ? partialAmounts.ledger : 0);
                    const ledgerDiff = Number(newLedgerAmount) - Number(oldLedgerAmount);

                    if (ledgerDiff !== 0) {
                        if (isMongoLocalEnabled || isSqliteLocalEnabled) {
                            updateLocalCustomerStats(newUid, ledgerDiff, 0);
                        } else {
                            updateDoc(doc(db, 'users', newUid), {
                                ledgerBalance: increment(ledgerDiff)
                            }).catch(() => addNotification({ title: 'Ledger Update Failed', message: 'Failed to sync ledger balance for the customer.', type: 'error' }));
                        }
                    }

                    // If it's a NEW order (not editing), increment totalOrders
                    if (!editingOrderId) {
                        if (isMongoLocalEnabled || isSqliteLocalEnabled) {
                            updateLocalCustomerStats(newUid, 0, 1);
                        } else {
                            updateDoc(doc(db, 'users', newUid), {
                                totalOrders: increment(1)
                            }).catch(() => addNotification({ title: 'Stats Sync Failed', message: 'Failed to update order count for the customer.', type: 'warning' }));
                        }
                    }
                }
            } else {
                // Case 2: Customer Swapped during Edit
                // 2a. Revert old customer if they had a liability or order count
                if (oldUid) {
                    const ledgerDiff = wasLedgerLiability ? -(originalOrder?.total || 0) : (originalOrder?.paymentSplits?.ledger ? -originalOrder.paymentSplits.ledger : 0);
                    if (isMongoLocalEnabled || isSqliteLocalEnabled) {
                        updateLocalCustomerStats(oldUid, ledgerDiff, -1);
                    } else {
                        const updatePayload: any = {};
                        if (wasLedgerLiability) updatePayload.ledgerBalance = increment(-(originalOrder?.total || 0));
                        else if (originalOrder?.paymentSplits?.ledger) updatePayload.ledgerBalance = increment(-originalOrder.paymentSplits.ledger);
                        updatePayload.totalOrders = increment(-1);
                        updateDoc(doc(db, 'users', oldUid), updatePayload).catch(() => addNotification({ title: 'Reversion Failed', message: 'Failed to revert balance for the previous customer.', type: 'error' }));
                    }
                }

                // 2b. Add to new customer
                if (newUid) {
                    const ledgerDiff = isNowLedgerLiability ? (baseOrderData.total || 0) : (isPartial && partialAmounts.ledger > 0 ? partialAmounts.ledger : 0);
                    if (isMongoLocalEnabled || isSqliteLocalEnabled) {
                        updateLocalCustomerStats(newUid, ledgerDiff, 1);
                    } else {
                        const updatePayload: any = { totalOrders: increment(1) };
                        if (isNowLedgerLiability) updatePayload.ledgerBalance = increment(baseOrderData.total || 0);
                        else if (isPartial && partialAmounts.ledger > 0) updatePayload.ledgerBalance = increment(partialAmounts.ledger);
                        updateDoc(doc(db, 'users', newUid), updatePayload).catch(() => addNotification({ title: 'Balance Sync Failed', message: 'Failed to update ledger balance for the new customer.', type: 'error' }));
                    }
                }
            }

            // Wallet Balance (Cash drawer)
            if (user?.email) {
                const wasCashPaid = originalOrder?.paymentStatus === 'paid' && originalOrder?.paymentMethod === 'cash';
                const wasCashSplits = originalOrder?.paymentMethod === 'split' && (originalOrder?.paymentSplits?.cash || 0);

                const isNowCashPaid = baseOrderData.paymentStatus === 'paid' && baseOrderData.paymentMethod === 'cash';
                const isNowCashSplits = isPartial && partialAmounts.cash > 0;

                const oldWalletAmount = wasCashPaid ? (originalOrder?.total || 0) : (wasCashSplits || 0);
                const newWalletAmount = isNowCashPaid ? baseOrderData.total : (isNowCashSplits ? partialAmounts.cash : 0);
                const walletDiff = Number(newWalletAmount) - Number(oldWalletAmount);

                if (walletDiff !== 0 && !deductInfo?.shouldDeduct && !deductInfo?.isRestore) {
                    const targetEmail = user.email.toLowerCase();
                    if (!isMongoLocalEnabled && !isSqliteLocalEnabled) {
                        updateDoc(doc(db, 'admins', targetEmail), {
                            walletBalance: increment(walletDiff)
                        }).catch(() => addNotification({ title: 'Wallet Sync Failed', message: 'Failed to update staff wallet balance.', type: 'error' }));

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
                        }).catch(() => addNotification({ title: 'Log Error', message: 'Failed to create wallet transaction log.', type: 'warning' }));
                    }

                    // LOCAL SYNC
                    if (isMongoLocalEnabled || isSqliteLocalEnabled) {
                        updateLocalStaffWallet(targetEmail, walletDiff, walletDiff > 0 ? 'order_collection' : 'reversal', finalId, confirmedNumber, walletDiff > 0 ? `Payment received for order #${confirmedNumber}` : `Reversal of order #${confirmedNumber}`);
                    }
                }
            }

            // --- WALLET DEDUCTION/RESTORE LOGIC ---
            let walletTimelineEntry: any = null;
            if (deductInfo?.shouldDeduct && deductInfo.email) {
                const targetEmail = deductInfo.email.toLowerCase();
                const amount = deductInfo.amount;
                const isRestore = deductInfo.isRestore;

                try {
                    // Update original payer's wallet balance
                    if (!isMongoLocalEnabled && !isSqliteLocalEnabled) {
                        const staffRef = doc(db, 'admins', targetEmail);
                        updateDoc(staffRef, {
                            walletBalance: increment(isRestore ? amount : -amount)
                        }).catch(() => addNotification({ title: 'Transaction Failed', message: 'Failed to update staff wallet during reversal.', type: 'error' }));

                        // Log the transaction
                        addDoc(collection(db, 'wallet_logs'), {
                            staffId: targetEmail,
                            type: isRestore ? 'order_collection' : 'reversal',
                            amount: isRestore ? amount : -amount,
                            orderId: finalId,
                            orderNumber: confirmedNumber,
                            timestamp: serverTimestamp(),
                            note: isRestore ? `Refund added back for restored order #${confirmedNumber}` : `Deduction for ${tempStatus || 'updated'} order #${confirmedNumber}`,
                            performedBy: { uid: staff.uid || 'unknown', name: staff.name || 'Admin' }
                        }).catch(() => addNotification({ title: 'Log Error', message: 'Failed to create wallet transaction log.', type: 'warning' }));
                    }

                    // LOCAL SYNC
                    if (isMongoLocalEnabled || isSqliteLocalEnabled) {
                        updateLocalStaffWallet(targetEmail, isRestore ? amount : -amount, isRestore ? 'order_collection' : 'reversal', finalId, confirmedNumber, isRestore ? `Refund added back for restored order #${confirmedNumber}` : `Deduction for ${tempStatus || 'updated'} order #${confirmedNumber}`);
                    }

                    walletTimelineEntry = {
                        action: 'wallet_action',
                        value: isRestore ? 'payment_restored' : 'payment_deducted',
                        at: new Date().toISOString(),
                        user: {
                            name: staff.name || 'Admin',
                            email: user?.email || '',
                            role: role || 'staff'
                        },
                        note: isRestore ? `Amount Rs. ${amount} added back to ${targetEmail}` : `Amount Rs. ${amount} deducted from ${targetEmail}`
                    };
                } catch (deductErr) {
                    addNotification({ title: 'Operation Failed', message: 'Wallet deduction/restoration failed.', type: 'error' });
                }
            }

            // SMART STATUS LOGIC: 
            // If editing and items haven't changed, keep the previous status.
            let targetStatus = settings?.defaultOrderStatus || (settings?.orderVerification?.staff ? 'verifying' : 'pending');

            if (editingOrderId && originalOrder) {
                targetStatus = tempStatus || originalOrder.status;
                
                // If user didn't manually change status, check if items changed to potentially reset status
                if (!tempStatus) {
                    const itemsStructure = (list: any[]) => JSON.stringify(list.map(i => ({ id: i.id, q: i.quantity, v: i.selectedVariant?.id, f: i.selectedFlavor?.id })));
                    const itemsChanged = itemsStructure(baseOrderData.items) !== itemsStructure(originalOrder.items || []);
                    
                    if (itemsChanged) {
                        targetStatus = settings?.defaultOrderStatus || (settings?.orderVerification?.staff ? 'verifying' : 'pending');
                    }
                }
            }

            // Write local backup for Cloud Mode (to prevent losing orders if page is refreshed/closed)
            if (!isLocalFirst && !isMongoLocalEnabled) {
                try {
                    const cleanDate = (val: any) => {
                        if (!val) return new Date().toISOString();
                        if (typeof val === 'string') return val;
                        if (typeof val.toDate === 'function') return val.toDate().toISOString();
                        if (val.seconds) return new Date(val.seconds * 1000).toISOString();
                        return new Date(val).toISOString();
                    };
                    const backupOrderData = {
                        ...baseOrderData,
                        orderNumber: confirmedNumber,
                        status: targetStatus,
                        source: 'order-taker-pos',
                        processedBy: staff,
                        createdAt: cleanDate(editingOrderId ? originalOrder?.createdAt : null),
                        sessionStartDate: baseOrderData.sessionStartDate ? cleanDate(baseOrderData.sessionStartDate) : null,
                        updatedAt: new Date().toISOString(),
                        isFallback: true,
                        syncedToCloud: false,
                        storedAt: new Date().toISOString()
                    };
                    if (onlineAccountId) {
                        const selectedAcc = financeAccounts.find(a => a.id === onlineAccountId);
                        if (selectedAcc) {
                            (backupOrderData as any).receivingAccountId = onlineAccountId;
                            (backupOrderData as any).receivingAccountName = selectedAcc.name;
                        }
                    }
                    await BrowserDataService.saveOrder(backupOrderData);
                } catch (_err) {
                    console.warn('Cloud mode local PouchDB backup failed:', _err);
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
            setGeneralNote('');
            setOrderType(stationConfig.defaultOrderType);
            clearManualAdjustments();
            setDeductInfo(null);


            // Save to DB in background
            const saveToDb = async () => {
                if (isLocalFirst || isMongoLocalEnabled) return; // Node server handles sync in local/hybrid mode
                if (isSqliteLocalEnabled && !isSqliteCloudSyncEnabled) {
                    console.log("[SQLite Mode] Cloud sync is disabled. Saving order locally only.");
                    return;
                }
                try {
                    const orderRef = doc(db, 'orders', finalId);
                    const orderSnapshot = orderRef;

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

                    const currentPaymentStatus = finalIsPaid ? 'paid' : (paymentMethod === 'ledger' ? 'ledger' : (isPartial && partialAmounts.ledger > 0 ? 'partial_ledger' : 'unpaid'));
                    const currentPaymentMethod = isPartial ? 'split' : paymentMethod;
                    
                    const paymentChanged = editingOrderId ? (
                        currentPaymentStatus !== originalOrder?.paymentStatus ||
                        currentPaymentMethod !== originalOrder?.paymentMethod ||
                        (currentPaymentMethod === 'split' && (
                            Number(partialAmounts.cash || 0) !== Number(originalOrder?.paymentSplits?.cash || 0) ||
                            Number(partialAmounts.card || 0) !== Number(originalOrder?.paymentSplits?.card || 0) ||
                            Number(partialAmounts.ledger || 0) !== Number(originalOrder?.paymentSplits?.ledger || 0)
                        )) ||
                        (currentPaymentMethod === 'card' && finalIsPaid && Number(finalOrderData.total || 0) !== Number(originalOrder?.total || 0))
                    ) : false;

                    if (editingOrderId) {
                        const targetActionNote = [];
                        if (paymentChanged) targetActionNote.push(currentPaymentMethod === 'split' ? `Split Paid (Cash: ${partialAmounts.cash}, Card: ${partialAmounts.card})` : (finalIsPaid ? `Paid via ${currentPaymentMethod}` : 'Reversed to Unpaid'));
                        if (tempStatus && tempStatus !== originalOrder?.status) targetActionNote.push(`Status changed to ${tempStatus}`);

                        const timelineEntries: any[] = [{
                            action: 'order_updated',
                            value: paymentChanged ? `Payment Updated` : 'Order Modified',
                            at: new Date().toISOString(),
                            user: timelineUser,
                            note: targetActionNote.join(' | ')
                        }];
                        if (walletTimelineEntry) timelineEntries.push(walletTimelineEntry);

                        // Inventory Logic: Revert or Deduct based on status transition
                        const terminalStatuses = ['cancelled', 'refunded', 'void'];
                        const nonTerminalStatuses = ['pending', 'cooking', 'ready', 'out_for_delivery', 'completed'];
                        const nextStatus = tempStatus || originalOrder?.status;

                        if (terminalStatuses.includes(nextStatus) && !terminalStatuses.includes(originalOrder?.status)) {
                            // Moving to Terminal: REVERT Inventory & Reverse Finance
                            try {
                                await revertOrderInventory(originalOrder);
                                timelineEntries.push({
                                    action: 'inventory_action',
                                    value: 'reverted',
                                    at: new Date().toISOString(),
                                    user: timelineUser,
                                    note: `Inventory reverted due to status change to ${nextStatus}`
                                });
                            } catch (invErr) {
                                addNotification({ title: 'Inventory Error', message: 'Failed to revert item inventory.', type: 'error' });
                            }

                            // Auto-reverse online payments if payment method was card
                            const wasCard = originalOrder?.paymentMethod === 'card';
                            const wasPartial = originalOrder?.isPartial === true;
                            const isFinanceTerminal = nextStatus === 'cancelled' || nextStatus === 'void' || nextStatus === 'refunded';

                            if ((wasCard || wasPartial) && isFinanceTerminal) {
                                try {
                                    const batch = writeBatch(db);
                                    let hasReversals = false;
                                    const financeQ = query(
                                        collection(db, 'finance_transactions'),
                                        where('relatedOrderId', '==', originalOrder?.id)
                                    );
                                    const financeSnap = await getDocs(financeQ);

                                    financeSnap.forEach(docSnap => {
                                        const tData = docSnap.data();
                                        if (tData.type === 'income') {
                                            if (tData.status === 'pending_verification') {
                                                batch.update(docSnap.ref, { 
                                                    status: 'cancelled',
                                                    description: `[WASTED] ${tData.description} (Order #${originalOrder?.orderNumber} ${nextStatus.toUpperCase()})`
                                                });
                                                hasReversals = true;
                                            } else if (tData.status === 'posted') {
                                                // Mark original as wasted
                                                batch.update(docSnap.ref, {
                                                    description: `${tData.description} [REVERSED/WASTED ORDER INCOMPLETE]`
                                                });
                                                const newVoucherRef = doc(collection(db, 'finance_transactions'));
                                                batch.set(newVoucherRef, {
                                                    id: newVoucherRef.id,
                                                    type: 'expense',
                                                    voucherNo: `AUTO-REV-${Math.floor(Date.now() / 1000)}`,
                                                    category: 'Order Cancellation Reversal',
                                                    amount: tData.amount,
                                                    fromAccountId: tData.toAccountId,
                                                    accountName: tData.accountName,
                                                    date: serverTimestamp(),
                                                    businessDate: localBusinessDate || globalSettings?.businessDate || new Date().toISOString().split('T')[0],
                                                    description: `[Order Incomplete - Voucher Wasted] Auto-reversal for Order #${originalOrder?.orderNumber} (${nextStatus.toUpperCase()})`,
                                                    reference: `REV-ORDER-${originalOrder?.orderNumber}`,
                                                    relatedOrderId: originalOrder?.id,
                                                    status: 'posted',
                                                    createdBy: 'System (Auto)',
                                                    source: 'pos',
                                                    branchId: tData.branchId || 'all',
                                                    branchIds: tData.branchIds || ['all']
                                                });
                                                
                                                if (tData.toAccountId) {
                                                    const accountRef = doc(db, 'finance_accounts', tData.toAccountId);
                                                    batch.update(accountRef, {
                                                        balance: increment(-tData.amount)
                                                    });
                                                }
                                                hasReversals = true;
                                            }
                                        }
                                    });

                                    if (hasReversals) {
                                        await batch.commit();
                                        timelineEntries.push({
                                            action: 'finance_action',
                                            value: 'reversed',
                                            at: new Date().toISOString(),
                                            user: timelineUser,
                                            note: `Online payment reversed due to order ${nextStatus}`
                                        });
                                    }
                                } catch (fErr) {
                                    addNotification({ title: 'Finance Error', message: 'Failed to auto-reverse online payment entries.', type: 'error' });
                                }
                            }
                        } else if (nonTerminalStatuses.includes(nextStatus) && terminalStatuses.includes(originalOrder?.status)) {
                            // Moving from Terminal back to Active: RE-DEDUCT Inventory
                            try {
                                await processOrderInventory(originalOrder);
                                timelineEntries.push({
                                    action: 'inventory_action',
                                    value: 'deducted',
                                    at: new Date().toISOString(),
                                    user: timelineUser,
                                    note: `Inventory re-deducted due to status restoration to ${nextStatus}`
                                });
                            } catch (invErr) {
                                addNotification({ title: 'Inventory Error', message: 'Failed to re-deduct item inventory.', type: 'error' });
                            }
                        }

                        await updateDoc(orderSnapshot, { ...finalOrderData, updatedAt: serverTimestamp(), timeline: arrayUnion(...timelineEntries) });
                        
                        // Immediately update inventory for cloud edited order
                        try {
                            const cloudOrderData = { ...finalOrderData, id: finalId };
                            await revertOrderInventory(originalOrder, true);
                            await processOrderInventory(cloudOrderData);
                        } catch (invErr) {
                            console.error('Failed to update cloud inventory on edit:', invErr);
                        }
                    } else {
                        await setDoc(orderSnapshot, { ...finalOrderData, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), timeline: initialTimeline });
                        
                        // Immediately deduct inventory for cloud new order
                        try {
                            const cloudOrderData = { ...finalOrderData, id: finalId };
                            await processOrderInventory(cloudOrderData);
                        } catch (invErr) {
                            console.error('Failed to deduct cloud inventory on order punch:', invErr);
                        }
                    }

                    // FINANCE INTEGRATION: Re-evaluate and Create Pending Voucher for Online Payments
                    const cardAmount = isPartial ? partialAmounts.card : (paymentMethod === 'card' && finalIsPaid ? finalOrderData.total : 0);
                    const isTerminalNow = ['cancelled', 'refunded', 'void'].includes(tempStatus || (editingOrderId ? originalOrder?.status : null) || finalOrderData.status);

                    if (editingOrderId && paymentChanged && !isTerminalNow) {
                        try {
                            const wasCard = originalOrder?.paymentMethod === 'card';
                            const wasPartial = originalOrder?.isPartial === true;
                            
                            if (wasCard || wasPartial) {
                                const revBatch = writeBatch(db);
                                let hasReversals = false;
                                const financeQ = query(
                                    collection(db, 'finance_transactions'),
                                    where('relatedOrderId', '==', originalOrder?.id)
                                );
                                const financeSnap = await getDocs(financeQ);

                                financeSnap.forEach(docSnap => {
                                    const tData = docSnap.data();
                                    if (tData.type === 'income') {
                                        if (tData.status === 'pending_verification') {
                                            revBatch.update(docSnap.ref, { 
                                                status: 'cancelled',
                                                description: `[WASTED] ${tData.description} (Original Order #${originalOrder?.orderNumber} Modified)`
                                            });
                                            hasReversals = true;
                                        } else if (tData.status === 'posted') {
                                            // Mark original as wasted/reversed
                                            revBatch.update(docSnap.ref, {
                                                description: `${tData.description} [REVERSED/WASTED - ORDER MODIFIED]`
                                            });
                                            const newVoucherRef = doc(collection(db, 'finance_transactions'));
                                            revBatch.set(newVoucherRef, {
                                                id: newVoucherRef.id,
                                                type: 'expense',
                                                voucherNo: `REV-EDIT-${Math.floor(Date.now() / 1000)}`,
                                                category: 'Order Edit Reversal',
                                                amount: tData.amount,
                                                fromAccountId: tData.toAccountId,
                                                accountName: tData.accountName,
                                                date: serverTimestamp(),
                                                businessDate: localBusinessDate || globalSettings?.businessDate || new Date().toISOString().split('T')[0],
                                                description: `[Order Incomplete - Voucher Wasted] Auto-reversal for Order #${originalOrder?.orderNumber} (Modified)`,
                                                reference: `REV-ORDER-${originalOrder?.orderNumber}`,
                                                relatedOrderId: originalOrder?.id,
                                                status: 'posted',
                                                createdBy: 'System (Auto)',
                                                source: 'pos',
                                                branchId: tData.branchId || 'all',
                                                branchIds: tData.branchIds || ['all']
                                            });
                                            
                                            if (tData.toAccountId) {
                                                const accountRef = doc(db, 'finance_accounts', tData.toAccountId);
                                                revBatch.update(accountRef, {
                                                    balance: increment(-tData.amount)
                                                });
                                            }
                                            hasReversals = true;
                                        }
                                    }
                                });

                                if (hasReversals) {
                                    await revBatch.commit();
                                }
                            }
                        } catch (fErr) {
                            addNotification({ title: 'Finance Error', message: 'Failed to reverse previous finance entries during edit.', type: 'error' });
                        }
                    }

                    if ((!editingOrderId || paymentChanged) && cardAmount > 0 && onlineAccountId && !isTerminalNow) {
                        const voucherRef = doc(collection(db, 'finance_transactions'));
                        const selectedAcc = financeAccounts.find(a => a.id === onlineAccountId);

                        // Calculate target business date (prioritize active business date from config)
                        const targetBusinessDate = localBusinessDate || globalSettings?.businessDate || (currentResetTimestamp
                            ? (typeof (currentResetTimestamp as any).toDate === 'function'
                                ? (currentResetTimestamp as any).toDate().toISOString().split('T')[0]
                                : new Date(currentResetTimestamp as any).toISOString().split('T')[0])
                            : new Date().toISOString().split('T')[0]);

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
                            }).catch(() => addNotification({ title: 'Account Sync Failed', message: 'Failed to update finance account balance.', type: 'error' }));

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

                    // Mark as synced in local browser storage
                    await BrowserDataService.markAsSyncedToCloud(finalId);

                    // Mark as synced in SQLite database if active
                    if (isSqliteLocalEnabled) {
                        try {
                            const { sqliteService } = await import('../services/sqliteService');
                            await sqliteService.initialize();
                            await sqliteService.run(
                                'UPDATE orders SET syncStatus = ? WHERE id = ?',
                                ['synced', finalId]
                            );
                        } catch (sqliteErr) {
                            console.error('Failed to update SQLite syncStatus to synced:', sqliteErr);
                        }
                    }

                    // 🛰️ DUAL-SYNC: Push to Local Server in background if online
                    if (isServerOnline && localServerIp) {
                        fetch(`http://${localServerIp}:3001/api/orders/cloud-sync`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ ...finalOrderData, id: finalId, createdAt: baseOrderData.createdAt })
                        }).then(() => BrowserDataService.markAsSyncedToLocal(finalId))
                          .catch(() => console.warn('Local Server sync delayed.'));
                    }
                } catch (e) {
                    // Background save failed
                    addNotification({ title: `Sync Pending: #${confirmedNumber}`, message: `Saved locally. Will sync to cloud when online.`, type: 'warning' });
                }
            };
            saveToDb();

        } catch (_err) {
            setIsPlacing(false);
            addNotification({ title: 'Order Failed', message: 'Order placement failed. Please check your connection.', type: 'error', persistent: false });
        }
    }, [cart, settings, role, orderType, stationConfig, tables, tableNumber, formData, subtotal, canAssignStaff, pendingStaffAssignment, assignToMe, deliveryMethodAccess, user, name, selectedCustomer, editingOrderId, originalOrder, db, tax, deliveryFee, packagingCharges, total, isPaid, paymentMethod, printSettings, handlePrint, addNotification, clearManualAdjustments, defaultFinanceAccount, requireOnlineVerification, showPrintSelectionModal, pendingOrderParams, generalNote, activeBranchId, globalSettings, localBusinessDate, currentResetTimestamp, onlineAccountId, isPartial, partialAmounts]);

    const getQuickCashSuggestions = useCallback((totalVal: number) => {
        const suggestions = new Set<number>();
        suggestions.add(Math.ceil(totalVal));

        const roundToNearest = (val: number, round: number) => Math.ceil(val / round) * round;
        
        if (totalVal > 0) {
            if (totalVal < 50) suggestions.add(50);
            if (totalVal < 100) suggestions.add(100);
            if (totalVal < 500) suggestions.add(500);
            if (totalVal < 1000) suggestions.add(1000);
            if (totalVal < 5000) suggestions.add(5000);

            const next100 = roundToNearest(totalVal, 100);
            if (next100 > totalVal) suggestions.add(next100);

            const next500 = roundToNearest(totalVal, 500);
            if (next500 > totalVal) suggestions.add(next500);

            const next1000 = roundToNearest(totalVal, 1000);
            if (next1000 > totalVal) suggestions.add(next1000);
        }
        
        return Array.from(suggestions)
            .filter(val => val >= totalVal)
            .sort((a, b) => a - b)
            .slice(0, 5);
    }, []);

    const handleCloseCheckout = useCallback(() => {
        setShowCheckoutModal(false);
        setCheckoutPhase('input');
        setCashReceived('');
        setCalculatedChange(0);
        setCheckoutParams(null);
    }, []);

    const handleConfirmCheckout = useCallback(() => {
        const cashToReceive = isPartial ? Number(partialAmounts.cash) : (paymentMethod === 'cash' ? total : 0);
        
        // If cashReceived is empty/blank, place order as UNPAID
        if (cashReceived.trim() === '') {
            setIsPaid(false);
            handleCloseCheckout();
            handlePlaceOrder(
                checkoutParams?.confirmedStaff,
                checkoutParams?.skipShopCheck,
                checkoutParams?.overridePrintTarget,
                true, // bypassCheckout
                false // isPaidOverride = false
            );
            return;
        }

        const cashVal = Number(cashReceived);
        if (isNaN(cashVal) || cashVal < cashToReceive) {
            return;
        }

        // Place order as PAID
        setIsPaid(true);
        setCalculatedChange(cashVal - cashToReceive);
        setCheckoutPhase('success');
        
        handlePlaceOrder(
            checkoutParams?.confirmedStaff,
            checkoutParams?.skipShopCheck,
            checkoutParams?.overridePrintTarget,
            true, // bypassCheckout
            true // isPaidOverride = true
        );
    }, [isPartial, partialAmounts, paymentMethod, total, cashReceived, checkoutParams, handlePlaceOrder, handleCloseCheckout]);

    const handleNumpadPress = useCallback((value: string) => {
        if (value === 'C') {
            setCashReceived('');
        } else if (value === 'back') {
            setCashReceived(prev => prev.slice(0, -1));
        } else {
            setCashReceived(prev => {
                if (prev === '0' && value === '0') return prev;
                if (prev === '0') return value;
                return prev + value;
            });
        }
    }, []);

    useEffect(() => {
        if (showCheckoutModal) {
            if (checkoutPhase === 'input') {
                const timer = setTimeout(() => {
                    cashInputRef.current?.focus();
                    cashInputRef.current?.select();
                }, 150);
                return () => clearTimeout(timer);
            } else if (checkoutPhase === 'success') {
                const timer = setTimeout(() => {
                    doneButtonRef.current?.focus();
                }, 150);
                return () => clearTimeout(timer);
            }
        }
    }, [showCheckoutModal, checkoutPhase]);

    const handleUpdateOrderStatus = useCallback((newStatus: string) => {
        const statusesToConfirm = ['cancelled', 'refunded', 'void'];
        if (statusesToConfirm.includes(newStatus) && editingOrderId && originalOrder) {
            // SCENARIO 1: Moving TO terminal status
            let originalPayer = undefined;
            if (originalOrder?.paymentStatus === 'paid') {
                const lastPaidEntry = [...(originalOrder.timeline || [])]
                    .reverse()
                    .find((t: any) => (t.action === 'payment_status_change' && t.value === 'paid') || (t.action === 'order_placed' && originalOrder.paymentStatus === 'paid'));

                if (lastPaidEntry?.user?.email) {
                    originalPayer = {
                        name: lastPaidEntry.user.name,
                        email: lastPaidEntry.user.email
                    };
                }
            }

            const isCard = originalOrder.paymentMethod === 'card';
            const isPartial = originalOrder.paymentMethod === 'split';
            let onlineAmount = 0;
            let cashAmount = originalOrder.total || 0;

            if (isPartial && originalOrder.paymentSplits) {
                onlineAmount = originalOrder.paymentSplits.card || 0;
                cashAmount = originalOrder.paymentSplits.cash || 0;
            } else if (isCard) {
                onlineAmount = originalOrder.total || 0;
                cashAmount = 0;
            }

            setConfirmAction({
                isOpen: true,
                orderId: editingOrderId,
                newStatus,
                isLoading: false,
                originalPayer,
                deductFromWallet: cashAmount > 0, // Only pre-check if there's cash
                orderTotal: cashAmount,
                onlineAmount: onlineAmount,
                isRestore: false
            });
        } else if (editingOrderId && originalOrder && statusesToConfirm.includes(originalOrder.status) && !statusesToConfirm.includes(newStatus)) {
            // SCENARIO 2: Moving FROM terminal status BACK to active (Restore)
            const lastDeduction = [...(originalOrder.timeline || [])]
                .reverse()
                .find((t: any) => t.action === 'wallet_action' && t.value === 'payment_deducted');

            if (lastDeduction) {
                const isCard = originalOrder.paymentMethod === 'card';
                const isPartial = originalOrder.paymentMethod === 'split';
                let cashAmount = originalOrder.total || 0;

                if (isPartial && originalOrder.paymentSplits) {
                    cashAmount = originalOrder.paymentSplits.cash || 0;
                } else if (isCard) {
                    cashAmount = 0;
                }

                setConfirmAction({
                    isOpen: true,
                    orderId: editingOrderId,
                    newStatus,
                    isLoading: false,
                    originalPayer: {
                        name: lastDeduction.user.name,
                        email: lastDeduction.user.email
                    },
                    deductFromWallet: cashAmount > 0,
                    orderTotal: cashAmount,
                    onlineAmount: 0, // No online reversal on restore usually
                    isRestore: true
                });
            } else {
                setTempStatus(newStatus);
                setDeductInfo(null);
            }
        } else {
            setTempStatus(newStatus);
            setDeductInfo(null);
        }
    }, [editingOrderId, originalOrder]);

    const finishCustomization = useCallback(() => {
        if (!customizingItem) return;
        
        if (customizingItem.isCustomizable && (!customizingItem.subItems || customizingItem.subItems.length === 0)) {
            addNotification({
                title: 'Empty Customization',
                message: 'Please add at least 1 item to finish.',
                type: 'warning'
            });
            return;
        }

        const getCartItemKey = (i: any) => {
            const isOpenPriceItem = i.isOpenPrice || i.selectedVariant?.isOpenPrice;
            const priceSuffix = isOpenPriceItem ? `-price-${i.price}` : '';
            const base = `${i.id}-${i.selectedVariant?.id || 'base'}-${i.selectedFlavor?.id || 'base'}${priceSuffix}`;
            if (i.subItems && i.subItems.length > 0) {
                const subKey = i.subItems.map((si: any) => si.id).sort().join(',');
                return `${base}-bundle-[${subKey}]`;
            }
            return base;
        };

        const bundleKey = getCartItemKey(customizingItem);

        setCart(prev => {
            const existing = prev.find(i => getCartItemKey(i) === bundleKey);
            if (existing) {
                return prev.map(i => getCartItemKey(i) === bundleKey ? { ...i, quantity: i.quantity + 1 } : i);
            }
            return [...prev, customizingItem];
        });
        
        setCustomizingItem(null);
    }, [customizingItem, addNotification]);

    const cancelCustomization = useCallback(() => {
        setCustomizingItem(null);
    }, []);

    const removeSubItemFromBuilding = useCallback((index: number) => {
        setCustomizingItem(prev => {
            if (!prev) return null;
            const newSubItems = [...(prev.subItems || [])];
            newSubItems.splice(index, 1);
            return { ...prev, subItems: newSubItems };
        });
    }, []);

    const editCartBundle = useCallback((cartItemKey: string) => {
        setCart(prev => {
            const itemToEdit = prev.find(i => getCartItemKey(i) === cartItemKey);
            if (itemToEdit) {
                // When editing, we bring it back to the customizer with quantity 1
                setCustomizingItem({ ...itemToEdit, quantity: 1 });
                return prev.filter(i => getCartItemKey(i) !== cartItemKey);
            }
            return prev;
        });
    }, [getCartItemKey]);

    const editCartDeal = useCallback((cartItemKey: string) => {
        setCart(prev => {
            const itemToEdit = prev.find(i => getCartItemKey(i) === cartItemKey);
            if (itemToEdit && itemToEdit.selectedSelections) {
                setConfiguringDeal({
                    deal: itemToEdit,
                    currentStep: 0,
                    selections: itemToEdit.selectedSelections
                });
                return prev.filter(i => getCartItemKey(i) !== cartItemKey);
            }
            return prev;
        });
    }, [getCartItemKey]);

    const removeSubItemFromCart = useCallback((cartItemKey: string, subItemIndex: number) => {
        const getCartItemKey = (i: any) => {
            const isOpenPriceItem = i.isOpenPrice || i.selectedVariant?.isOpenPrice;
            const priceSuffix = isOpenPriceItem ? `-price-${i.price}` : '';
            const base = `${i.id}-${i.selectedVariant?.id || 'base'}-${i.selectedFlavor?.id || 'base'}${priceSuffix}`;
            if (i.subItems && i.subItems.length > 0) {
                const subKey = i.subItems.map((si: any) => si.id).sort().join(',');
                return `${base}-bundle-[${subKey}]`;
            }
            return base;
        };

        setCart(prev => prev.map(item => {
            if (getCartItemKey(item) === cartItemKey) {
                const newSubItems = [...(item.subItems || [])];
                newSubItems.splice(subItemIndex, 1);
                return { ...item, subItems: newSubItems };
            }
            return item;
        }));
    }, []);

    return (
        <>
            <MobileTabSwitcher activeTab={activeTab} setActiveTab={setActiveTab} cartCount={cart.length} />

            <div className={`
                ${isFullScreen
                    ? `fixed inset-0 z-[100] bg-dark p-2 lg:p-6 flex flex-col ${features.scanCentricMode ? 'w-full' : 'lg:grid lg:grid-cols-[1fr_350px] xxl:grid-cols-[1fr_450px]'} h-[100dvh] w-screen overflow-hidden`
                    : `flex flex-col ${features.scanCentricMode ? 'w-full' : 'lg:grid lg:grid-cols-[1fr_350px] xxl:grid-cols-[1fr_400px]'} h-full lg:h-[calc(100vh-120px)] pb-10 lg:pb-0`
                }
                gap-2 lg:gap-6 animate-in fade-in slide-in-from-bottom-4 duration-700 w-full max-w-full overflow-hidden no-scrollbar no-print
            `}>

                {/* Products Side */}
                <div className={`flex-1 ${features.scanCentricMode ? 'h-full min-h-0 overflow-hidden' : 'lg:flex-none overflow-x-hidden overflow-y-auto'} flex flex-col gap-2 lg:gap-6 px-2 lg:px-0 min-w-0 max-w-full ${activeTab === 'cart' ? 'hidden lg:flex' : 'flex'} relative`}>
                    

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
                            onOpenCustomerEditModal={() => setShowCustomerEditModal(true)}
                            onOpenLedgerModal={() => setShowLedgerModal(true)}
                            onShowWallet={() => setShowWalletModal(true)}
                            isCustomerModalOpen={isCustomerModalOpen}
                            setIsCustomerModalOpen={setIsCustomerModalOpen}
                            canAssignStaff={canAssignStaff}
                            deliveryPartners={deliveryPartners}
                            selectedPartner={selectedPartner}
                            setSelectedPartner={setSelectedPartner}
                        />
                    ) : (
                        <button onClick={() => setShowStationSettings(true)} className="absolute top-2 right-2 z-50 size-10 bg-primary/20 backdrop-blur-md border border-primary/20 rounded-full flex items-center justify-center text-primary hover:bg-primary/30 transition-all cursor-pointer shadow-xl shadow-primary/10" title="Open Station Settings (Header Hidden)"><SettingsIcon size={20} className="animate-pulse" /></button>
                    )}
                    {/* Multiple Order Windows (Tabs) */}
                    <div className="flex items-center gap-2 w-full overflow-hidden">
                        <div className="grid grid-cols-[minmax(0,1fr)] flex-1 overflow-hidden relative group">
                            {/* Left Scroll Arrow */}
                            {showTabsLeftArrow && (
                                <div className="absolute left-0 inset-y-0 z-10 hidden lg:flex items-center">
                                    <div className="absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-surface to-transparent pointer-events-none" />
                                    <button
                                        onClick={() => scrollTabs('left')}
                                        className="relative size-6 lg:size-8 bg-surface border border-border-subtle rounded-full flex items-center justify-center text-text-muted hover:text-primary hover:border-primary shadow-xl transition-all cursor-pointer ml-1"
                                    >
                                        <ChevronLeft className="w-3.5 h-3.5 lg:w-4 lg:h-4" />
                                    </button>
                                </div>
                            )}

                            <div
                                ref={tabsScrollRef}
                                className="w-full flex items-center gap-1 lg:gap-2 overflow-x-auto pb-1 lg:pb-1.5 shrink-0 select-none no-scrollbar bg-dark/20 p-1 lg:p-2 rounded-xl lg:rounded-2xl border border-border-subtle/50 touch-pan-x scroll-smooth"
                            >
                                {tabs.map((tab, idx) => {
                                    const isActive = tab.id === activeTabId;
                                    const info = getTabInfo(tab.id, idx);
                                    return (
                                        <div
                                            key={tab.id}
                                            onClick={() => switchTab(tab.id)}
                                            className={`flex items-center gap-1 lg:gap-2 px-2 py-0.5 lg:px-3.5 lg:py-2 rounded-lg lg:rounded-xl border transition-all text-[9px] lg:text-xs font-bold cursor-pointer select-none shrink-0 whitespace-nowrap ${
                                                isActive
                                                    ? 'bg-primary text-black border-primary shadow-lg shadow-primary/10'
                                                    : 'bg-surface border-border-subtle text-text-muted hover:text-text-main hover:border-border-hover hover:bg-surface-lighter'
                                            }`}
                                        >
                                            <span className="tracking-tight uppercase truncate max-w-[80px] lg:max-w-none">
                                                {info.name}
                                                {info.total > 0 && ` (${formatPrice(info.total)})`}
                                            </span>
                                            {info.count > 0 && (
                                                <span className={`size-3 lg:size-4.5 rounded-full flex items-center justify-center text-[7px] lg:text-[9px] font-black leading-none ${
                                                    isActive ? 'bg-black text-primary' : 'bg-primary text-black'
                                                }`}>
                                                    {info.count}
                                                </span>
                                            )}
                                            {tabs.length > 1 && (
                                                <button
                                                    onClick={(e) => handleCloseTab(tab.id, e)}
                                                    className={`size-3 lg:size-4 rounded flex items-center justify-center transition-all text-[9px] lg:text-xs font-bold cursor-pointer ${
                                                        isActive 
                                                            ? 'hover:bg-black/20 text-black/60 hover:text-black' 
                                                            : 'hover:bg-surface-light text-text-muted hover:text-red-500'
                                                    }`}
                                                    title="Close Order Window"
                                                >
                                                    &times;
                                                </button>
                                            )}
                                        </div>
                                    );
                                })}
                                <button
                                    onClick={handleAddTab}
                                    className="flex items-center justify-center size-6 lg:size-8 rounded-lg lg:rounded-xl bg-surface-light hover:bg-surface-lighter border border-border-subtle text-text-main hover:text-primary transition-all cursor-pointer active:scale-95 shrink-0"
                                    title="New Order Window"
                                >
                                    <Plus size={10} className="lg:w-3.5 lg:h-3.5" />
                                </button>
                            </div>

                            {/* Right Scroll Arrow */}
                            {showTabsRightArrow && (
                                <div className="absolute right-0 inset-y-0 z-10 hidden lg:flex items-center">
                                    <div className="absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-surface to-transparent pointer-events-none" />
                                    <button
                                        onClick={() => scrollTabs('right')}
                                        className="relative size-6 lg:size-8 bg-surface border border-border-subtle rounded-full flex items-center justify-center text-text-muted hover:text-primary hover:border-primary shadow-xl transition-all cursor-pointer mr-1"
                                    >
                                        <ChevronRight className="w-3.5 h-3.5 lg:w-4 lg:h-4" />
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>

                    {swappingItem && (
                        <div className="bg-green-500/10 border-2 border-green-500/30 rounded-2xl p-3 sm:p-4 flex items-center justify-between animate-pulse">
                            <div className="flex items-center gap-2.5">
                                <div className="size-8 rounded-lg bg-green-500/20 flex items-center justify-center text-green-500">
                                    <Utensils size={16} />
                                </div>
                                <div>
                                    <p className="text-xs sm:text-sm font-bold text-text-main">
                                        Swapping item <span className="text-primary font-mono font-black">"{swappingItem.originalProductTitle}"</span>
                                    </p>
                                    <p className="text-[10px] text-text-muted">
                                        Select any item from the menu categories below to replace it.
                                    </p>
                                </div>
                            </div>
                            <button
                                onClick={() => setSwappingItem(null)}
                                className="px-3 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-500 border border-red-500/30 rounded-xl text-[10px] font-black uppercase tracking-wider cursor-pointer transition-all"
                            >
                                Cancel Swap
                            </button>
                        </div>
                    )}

                    {features.scanCentricMode ? (
                        <ScanCentricProductMenu
                            filteredItems={filteredItems}
                            addToCart={addToCart}
                            selectedPartner={selectedPartner}
                            cart={cart}
                            updateQuantity={updateQuantity}
                            onOpenItemDiscountModal={(key) => {
                                const item = cart.find(i => getCartItemKey(i) === key);
                                if (item) setDiscountingCartItem({ key, item });
                            }}
                            canAddDiscount={canAddDiscount}
                            onUpdateItemPriceMode={handleUpdateItemPriceMode}

                            // Checkout & Bottom Bar Props
                            onClearCart={handleClearCart}
                            subtotal={subtotal}
                            tax={tax}
                            taxPercentage={settings?.taxPercentage ?? 0}
                            deliveryFee={deliveryFee}
                            packagingCharges={packagingCharges}
                            discount={discount}
                            discountAmount={manualAdjustments.discountAmount}
                            discountType={manualAdjustments.discountType}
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
                            financeAccounts={financeAccounts}
                            onlineAccountId={onlineAccountId}
                            setOnlineAccountId={setOnlineAccountId}
                            canProcessOnlinePayments={permissions?.includes('online_payment') || role === 'superadmin'}
                            originalOrderStatus={tempStatus || originalOrder?.status}
                            onUpdateOrderStatus={handleUpdateOrderStatus}
                            canUpdateOrderStatus={canUpdateOrderStatus}
                            allowedStatusUpdates={allowedStatusUpdates}
                            generalNote={generalNote}
                            onChangeGeneralNote={setGeneralNote}
                        />
                    ) : (
                        <ProductMenu
                            categories={filteredCategories}
                            selectedCategory={selectedCategory}
                            setSelectedCategory={setSelectedCategory}
                            filteredItems={filteredItems}
                            addToCart={addToCart}
                            hideCategories={stationConfig.hideCategories}
                            gridColumns={stationConfig.gridColumns}
                            itemCardDesign={stationConfig.itemCardDesign || 'classic'}
                            hasCustomizableItems={hasCustomizableItems}
                            selectedPartner={selectedPartner}
                        />
                    )}
                </div>

                {!features.scanCentricMode && (
                    <div className={`flex-1 lg:flex-none w-full lg:w-auto bg-surface rounded-2xl lg:rounded-[2.5rem] border border-border-subtle flex flex-col overflow-hidden shadow-2xl relative ${activeTab === 'menu' ? 'hidden lg:flex' : 'flex'}`}>
                        <CartSection
                            cart={cart}
                            onClearCart={handleClearCart}
                            updateQuantity={updateQuantity}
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
                            updateCartItemNote={updateCartItemNote}
                            generalNote={generalNote}
                            onChangeGeneralNote={setGeneralNote}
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
                            customizingItem={customizingItem}
                            onFinishCustomization={finishCustomization}
                            onCancelCustomization={cancelCustomization}
                            onRemoveBuildingSubItem={removeSubItemFromBuilding}
                            onEditBundle={editCartBundle}
                            onRemoveSubItem={removeSubItemFromCart}
                            onEditDeal={editCartDeal}
                            onSwapItem={(cartItemKey, itemIndex, originalProductTitle, originalPrice) => {
                                setSwappingItem({ cartItemKey, itemIndex, originalProductTitle, originalPrice });
                            }}
                            onOpenItemDiscountModal={(key) => {
                                const item = cart.find(i => getCartItemKey(i) === key);
                                if (item) setDiscountingCartItem({ key, item });
                            }}
                            canAddDiscount={canAddDiscount}
                            globalPriceMode={globalPriceMode}
                            onApplyGlobalPriceMode={handleApplyGlobalPriceMode}
                            onUpdateItemPriceMode={handleUpdateItemPriceMode}
                        />
                    </div>
                )}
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
            <PrintSelectionModal
                isOpen={showPrintSelectionModal}
                onClose={() => {
                    setShowPrintSelectionModal(false);
                    setPendingOrderParams(null);
                }}
                onSelect={(choice) => {
                    setShowPrintSelectionModal(false);
                    const params = pendingOrderParams || {};
                    setPendingOrderParams(null);
                    handlePlaceOrder(params.confirmedStaff, params.skipShopCheck, choice);
                }}
            />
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

            {/* Wallet Deduction Confirmation Modal */}
            <ConfirmationModal
                isOpen={confirmAction.isOpen}
                onClose={() => setConfirmAction(prev => ({ ...prev, isOpen: false }))}
                onConfirm={() => {
                    setTempStatus(confirmAction.newStatus || null);
                    if (confirmAction.originalPayer && confirmAction.orderTotal !== undefined) {
                                setDeductInfo({
                                    email: confirmAction.originalPayer!.email,
                                    amount: confirmAction.orderTotal!,
                                    shouldDeduct: confirmAction.deductFromWallet,
                                    isRestore: confirmAction.isRestore
                                });
                    } else {
                        setDeductInfo(null);
                    }
                    setConfirmAction(prev => ({ ...prev, isOpen: false }));
                }}
                title={`Mark as ${confirmAction.newStatus?.toUpperCase()}`}
                message={`Are you sure you want to change the status of this order to ${confirmAction.newStatus}?`}
                variant="warning"
                confirmText="Update"
                cancelText="Cancel"
            >
                {confirmAction.originalPayer && (
                    <div className={`mt-6 rounded-2xl overflow-hidden border ${confirmAction.isRestore ? 'bg-green-500/5 border-green-500/20' : 'bg-orange-500/5 border-orange-500/20'}`}>
                        {/* Header Section */}
                        {/* Transaction Breakdown Header */}
                        <div className="px-5 py-4 flex items-center justify-between border-b border-white/5 bg-white/5 backdrop-blur-md">
                            <div className="flex items-center gap-4">
                                <div className={`size-12 rounded-2xl flex items-center justify-center shadow-lg transition-transform hover:scale-105 ${
                                    confirmAction.isRestore 
                                        ? 'bg-gradient-to-br from-green-400 to-green-600 text-white shadow-green-500/20' 
                                        : 'bg-gradient-to-br from-orange-400 to-orange-600 text-white shadow-orange-500/20'
                                }`}>
                                    <HandCoins size={24} className="animate-pulse" />
                                </div>
                                <div>
                                    <p className={`text-[11px] font-black uppercase tracking-[0.15em] mb-1 ${
                                        confirmAction.isRestore ? 'text-green-500' : 'text-orange-500'
                                    }`}>
                                        {confirmAction.isRestore ? 'Payment Restoration' : 'Payment Reversal'}
                                    </p>
                                    <p className="text-base font-bold text-text-main leading-none">
                                        {confirmAction.originalPayer?.name}
                                    </p>
                                </div>
                            </div>
                            <div className="text-right">
                                <p className="text-[10px] font-bold text-text-muted uppercase tracking-widest mb-1.5 opacity-60">Total Amount</p>
                                <p className={`text-lg font-black tracking-tight leading-none ${
                                    confirmAction.isRestore ? 'text-green-500' : 'text-orange-500'
                                }`}>
                                    {confirmAction.isRestore ? '+' : '-'}Rs. {confirmAction.orderTotal?.toFixed(2)}
                                </p>
                            </div>
                        </div>

                        {/* Interactive Wallet Section */}
                        {confirmAction.orderTotal !== undefined && confirmAction.orderTotal > 0 && (
                            <div className="p-3">
                                <label className={`
                                    relative flex flex-col gap-2 p-4 rounded-[1.25rem] border-2 cursor-pointer transition-all group overflow-hidden
                                    ${confirmAction.deductFromWallet 
                                        ? (confirmAction.isRestore ? 'bg-green-500/10 border-green-500/30' : 'bg-orange-500/10 border-orange-500/30') 
                                        : 'bg-surface border-border-strong hover:bg-surface-alt hover:border-text-muted/30'}
                                `}>
                                    <div className="flex items-center gap-4 z-10">
                                        <div className="relative">
                                            <input
                                                type="checkbox"
                                                checked={confirmAction.deductFromWallet}
                                                onChange={(e) => setConfirmAction(prev => ({ ...prev, deductFromWallet: e.target.checked }))}
                                                className="peer sr-only"
                                            />
                                            <div className={`size-7 rounded-xl border-2 flex items-center justify-center transition-all duration-300 shadow-inner ${
                                                confirmAction.deductFromWallet 
                                                    ? (confirmAction.isRestore ? 'bg-green-600 border-green-400 rotate-0' : 'bg-orange-600 border-orange-400 rotate-0') 
                                                    : 'bg-dark border-border-strong group-hover:border-text-muted rotate-45'
                                            }`}>
                                                {confirmAction.deductFromWallet ? (
                                                    <Check size={16} className="text-white drop-shadow-md" strokeWidth={4} />
                                                ) : (
                                                    <X size={14} className="text-text-muted/50 -rotate-45" />
                                                )}
                                            </div>
                                        </div>
                                        <div className="flex-1">
                                            <div className="flex items-center gap-2 mb-1">
                                                <p className={`text-sm font-black uppercase tracking-tight transition-colors ${
                                                    confirmAction.deductFromWallet ? 'text-text-main' : 'text-text-muted'
                                                }`}>
                                                    {confirmAction.isRestore ? 'Restore to Staff Wallet' : 'Deduct from Staff Wallet'}
                                                </p>
                                                {confirmAction.deductFromWallet && (
                                                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest ${
                                                        confirmAction.isRestore ? 'bg-green-500/20 text-green-500' : 'bg-orange-500/20 text-orange-500'
                                                    }`}>
                                                        Authorized
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-[11px] text-text-muted/80 font-medium leading-tight">
                                                {confirmAction.isRestore 
                                                    ? `Rs. ${confirmAction.orderTotal?.toFixed(2)} will be credited back to ${confirmAction.originalPayer?.name}'s balance.` 
                                                    : `Rs. ${confirmAction.orderTotal?.toFixed(2)} will be deducted from ${confirmAction.originalPayer?.name}'s cash-in-hand.`}
                                            </p>
                                        </div>
                                    </div>
                                    
                                    {/* Subtle animated background effect when active */}
                                    {confirmAction.deductFromWallet && (
                                        <div className={`absolute inset-0 opacity-20 pointer-events-none ${
                                            confirmAction.isRestore ? 'bg-gradient-to-r from-green-500/0 via-green-500/20 to-green-500/0' : 'bg-gradient-to-r from-orange-500/0 via-orange-500/20 to-orange-500/0'
                                        } animate-pulse`} />
                                    )}
                                </label>
                            </div>
                        )}

                        {/* Online Reversal Info - Improved UI */}
                        {!confirmAction.isRestore && confirmAction.onlineAmount !== undefined && confirmAction.onlineAmount > 0 && (
                            <div className="px-4 py-4 bg-primary/5 border-t border-white/5 flex items-start gap-4">
                                <div className="size-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 shadow-inner">
                                    <Globe size={20} className="animate-spin-slow" />
                                </div>
                                <div className="pt-0.5">
                                    <div className="flex items-center gap-2 mb-1.5">
                                        <p className="text-xs font-black text-primary uppercase tracking-widest">Online Payment Disposal</p>
                                        <span className="px-1.5 py-0.5 bg-primary/10 rounded text-[10px] font-bold text-primary border border-primary/10">Incomplete Order</span>
                                    </div>
                                    <p className="text-[11px] text-text-muted/90 leading-relaxed font-medium">
                                        <strong className="text-text-main">Rs. {confirmAction.onlineAmount.toFixed(2)}</strong> online amount will be marked as <span className="text-primary italic">"Voucher Wasted"</span> in the finance ledger system.
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </ConfirmationModal>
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
            {variantSelectionItem && <VariantSelectionModal item={variantSelectionItem} onClose={() => setVariantSelectionItem(null)} onSelect={(v, f, q) => variantSelectionItem && addToCart(variantSelectionItem, v, f, q)} cart={cart} customizingItem={customizingItem} selectedPartner={selectedPartner} />}
            {openPriceItem && (
                <div className="fixed inset-0 z-[1200] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
                    <div className="bg-surface border border-border-subtle w-full max-w-sm rounded-3xl p-6 shadow-2xl relative">
                        <h3 className="text-lg font-black text-text-main uppercase tracking-widest mb-1">
                            Enter Custom Price
                        </h3>
                        <p className="text-xs text-text-muted mb-4 uppercase font-bold tracking-wider">
                            {openPriceItem.item.title} {openPriceItem.variant ? `(${openPriceItem.variant.label})` : ''}
                        </p>
                        <input
                            autoFocus
                            type="number"
                            min="0"
                            step="0.01"
                            placeholder="Enter price..."
                            value={customPriceVal}
                            onChange={(e) => setCustomPriceVal(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    const priceNum = parseFloat(customPriceVal);
                                    if (!isNaN(priceNum) && priceNum >= 0) {
                                        addToCart(
                                            openPriceItem.item,
                                            openPriceItem.variant,
                                            openPriceItem.flavor,
                                            openPriceItem.quantity,
                                            openPriceItem.clearSearch,
                                            priceNum
                                        );
                                        setOpenPriceItem(null);
                                    }
                                } else if (e.key === 'Escape') {
                                    setOpenPriceItem(null);
                                }
                            }}
                            className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-3 px-4 text-text-main text-lg font-mono focus:ring-1 focus:ring-primary outline-none text-center mb-6"
                        />
                        <div className="flex gap-3">
                            <button
                                onClick={() => setOpenPriceItem(null)}
                                className="flex-1 py-3 rounded-xl bg-surface-lighter border border-border-subtle text-text-muted hover:text-text-main font-bold uppercase tracking-wider text-[10px] cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={() => {
                                    const priceNum = parseFloat(customPriceVal);
                                    if (!isNaN(priceNum) && priceNum >= 0) {
                                        addToCart(
                                            openPriceItem.item,
                                            openPriceItem.variant,
                                            openPriceItem.flavor,
                                            openPriceItem.quantity,
                                            openPriceItem.clearSearch,
                                            priceNum
                                        );
                                        setOpenPriceItem(null);
                                    }
                                }}
                                className="flex-1 py-3 rounded-xl bg-primary text-black font-black uppercase tracking-wider text-[10px] hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer shadow-lg shadow-primary/20"
                            >
                                Add to Cart
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {discountingCartItem && (() => {
                const item = discountingCartItem.item;
                const menuPrice = item.menuPrice !== undefined ? item.menuPrice : item.price;
                const discountValNum = parseFloat(discountModalVal) || 0;
                let calculatedDiscount = 0;
                if (discountModalType === 'percentage') {
                    calculatedDiscount = menuPrice * (discountValNum / 100);
                } else {
                    calculatedDiscount = discountValNum;
                }
                calculatedDiscount = Math.min(menuPrice, Math.max(0, calculatedDiscount));
                const finalPrice = Math.max(0, menuPrice - calculatedDiscount);

                const presets = discountModalType === 'percentage' 
                    ? [5, 10, 15, 20, 25, 50] 
                    : [10, 20, 50, 100, 200, 500];

                return (
                    <div className="fixed inset-0 z-[1200] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md" onClick={() => setDiscountingCartItem(null)}>
                        <div className="bg-surface border border-border-subtle w-full max-w-sm rounded-3xl p-6 shadow-2xl relative text-text-main" onClick={(e) => e.stopPropagation()}>
                            <button
                                onClick={() => setDiscountingCartItem(null)}
                                className="absolute top-4 right-4 size-7 rounded-full bg-surface-lighter border border-border-subtle flex items-center justify-center text-text-muted hover:text-text-main hover:border-red-500/50 hover:bg-red-500/10 transition-all cursor-pointer"
                            >
                                <X size={14} />
                            </button>
                            <h3 className="text-lg font-black text-text-main uppercase tracking-widest mb-1 flex items-center gap-2">
                                <Tag className="w-5 h-5 text-primary" /> Item Discount
                            </h3>
                            <p className="text-xs text-text-muted mb-4 uppercase font-bold tracking-wider truncate">
                                {item.title} {item.selectedVariant ? `(${item.selectedVariant.label})` : ''}
                            </p>

                            {/* Type Toggle */}
                            <div className="flex bg-surface-lighter p-1 rounded-xl border border-border-subtle/50 mb-4">
                                <button
                                    onClick={() => {
                                        setDiscountModalType('percentage');
                                        setDiscountModalVal('');
                                    }}
                                    className={`flex-1 py-2 text-center text-xs font-black uppercase tracking-wider rounded-lg transition-all cursor-pointer ${
                                        discountModalType === 'percentage'
                                        ? 'bg-primary text-black shadow-md'
                                            : 'text-text-muted hover:text-text-main'
                                    }`}
                                >
                                    Percentage (%)
                                </button>
                                <button
                                    onClick={() => {
                                        setDiscountModalType('fixed');
                                        setDiscountModalVal('');
                                    }}
                                    className={`flex-1 py-2 text-center text-xs font-black uppercase tracking-wider rounded-lg transition-all cursor-pointer ${
                                        discountModalType === 'fixed'
                                            ? 'bg-primary text-black shadow-md'
                                            : 'text-text-muted hover:text-text-main'
                                    }`}
                                >
                                    Fixed Amount
                                </button>
                            </div>

                            {/* Input Field */}
                            <div className="relative mb-4">
                                <input
                                    autoFocus
                                    type="number"
                                    min="0"
                                    placeholder={discountModalType === 'percentage' ? 'Enter percentage...' : 'Enter discount amount...'}
                                    value={discountModalVal}
                                    onChange={(e) => setDiscountModalVal(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            updateCartItemDiscount(discountingCartItem.key, discountModalType, discountValNum);
                                            setDiscountingCartItem(null);
                                        } else if (e.key === 'Escape') {
                                            setDiscountingCartItem(null);
                                        }
                                    }}
                                    className={`w-full bg-surface-lighter border border-border-subtle rounded-xl py-3 px-4 ${
                                        discountModalType === 'percentage' ? 'pr-12' : ''
                                    } text-text-main text-lg font-mono focus:ring-1 focus:ring-primary outline-none text-center`}
                                />
                                {discountModalType === 'percentage' && (
                                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-text-muted font-bold">
                                        %
                                    </span>
                                )}
                            </div>

                            {/* Presets */}
                            <div className="grid grid-cols-3 gap-2 mb-6">
                                {presets.map((preset) => (
                                    <button
                                        key={preset}
                                        onClick={() => setDiscountModalVal(preset.toString())}
                                        className="py-2 bg-surface-light border border-border-subtle rounded-xl text-[10px] font-black uppercase text-text-main hover:border-primary/50 cursor-pointer hover:bg-primary/5 active:scale-95 transition-all"
                                    >
                                        {discountModalType === 'percentage' ? `${preset}%` : preset}
                                    </button>
                                ))}
                            </div>

                            {/* Summary Details */}
                            <div className="bg-surface-lighter border border-border-subtle/50 rounded-2xl p-4 space-y-2 mb-6 text-xs font-bold uppercase tracking-wider">
                                <div className="flex justify-between text-text-muted">
                                    <span>Base Price</span>
                                    <span className="font-mono text-text-main">{menuPrice.toFixed(0)}</span>
                                </div>
                                <div className="flex justify-between text-red-500">
                                    <span>Discount</span>
                                    <span className="font-mono">-{calculatedDiscount.toFixed(0)}</span>
                                </div>
                                <div className="h-[1px] bg-border-subtle/50" />
                                <div className="flex justify-between text-green-500 font-extrabold text-sm">
                                    <span>Final Price</span>
                                    <span className="font-mono">{finalPrice.toFixed(0)}</span>
                                </div>
                            </div>

                            {/* Actions */}
                            <div className="flex flex-col gap-2">
                                <div className="flex gap-2">
                                    <button
                                        onClick={() => setDiscountingCartItem(null)}
                                        className="flex-1 py-3 rounded-xl bg-surface-lighter border border-border-subtle text-text-muted hover:text-text-main font-bold uppercase tracking-wider text-[10px] cursor-pointer"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        onClick={() => {
                                            updateCartItemDiscount(discountingCartItem.key, discountModalType, discountValNum);
                                            setDiscountingCartItem(null);
                                        }}
                                        className="flex-[2] py-3 rounded-xl bg-primary text-black font-black uppercase tracking-wider text-[10px] hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer shadow-lg shadow-primary/20 flex items-center justify-center gap-1.5"
                                    >
                                        <Check size={12} /> Apply Discount
                                    </button>
                                </div>
                                {item.cartDiscountValue !== undefined && item.cartDiscountValue > 0 && (
                                    <button
                                        onClick={() => {
                                            updateCartItemDiscount(discountingCartItem.key, null, 0);
                                            setDiscountingCartItem(null);
                                        }}
                                        className="w-full py-2.5 rounded-xl border border-red-500/20 text-red-500 hover:bg-red-500/20 hover:text-white transition-all text-[9px] font-black uppercase tracking-wider cursor-pointer bg-red-500/5"
                                    >
                                        Clear Discount
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                );
            })()}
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
            {configuringDeal && (
                <DealConfigurationModal
                    isOpen={!!configuringDeal}
                    onClose={() => setConfiguringDeal(null)}
                    onComplete={handleDealConfigComplete}
                    deal={configuringDeal.deal}
                    products={storeProducts}
                    cart={cart}
                    initialSelections={configuringDeal.selections}
                    selectedPartner={selectedPartner}
                />
            )}
            {showCustomerEditModal && selectedCustomer && (
                <CustomerEditModal
                    customer={selectedCustomer}
                    onClose={() => setShowCustomerEditModal(false)}
                    onSuccess={(updatedData) => {
                        setSelectedCustomer(prev => prev ? ({ ...prev, ...updatedData }) : null);
                        setFormData(prev => ({
                            ...prev,
                            fullName: updatedData.displayName || prev.fullName,
                            phoneNumber: updatedData.phoneNumber || prev.phoneNumber,
                            whatsappNumber: updatedData.whatsappNumber || prev.whatsappNumber
                        }));
                        setSearchCache({});
                    }}
                />
            )}
            {showLedgerModal && selectedCustomer && (
                <LedgerSettlementModal
                    customer={selectedCustomer}
                    onClose={() => setShowLedgerModal(false)}
                    onSuccess={(amount) => {
                        setSelectedCustomer(prev => prev ? ({ ...prev, ledgerBalance: (prev.ledgerBalance || 0) - amount }) : null);
                        setSearchCache({});
                    }}
                />
            )}
             <WebsiteOrderAlertModal
                pendingOrders={pendingWebsiteOrders}
                onAccept={(id) => window.dispatchEvent(new CustomEvent('notification-action', { detail: { type: 'accept_order', payload: { orderId: id } } }))}
                onCancel={(id) => window.dispatchEvent(new CustomEvent('notification-action', { detail: { type: 'cancel_order', payload: { orderId: id } } }))}
                onPrint={(id, target) => window.dispatchEvent(new CustomEvent('notification-action', { detail: { type: 'print_order', payload: { orderId: id, target } } }))}
                onViewDetails={handleViewWebsiteOrderDetails}
            />

            {selectedOrder && (
                <OrderDetailsModal
                    order={selectedOrder}
                    onClose={() => setSelectedOrder(null)}
                    canAddDiscount={canAddDiscount}
                />
            )}

            {showCheckoutModal && (
                <div 
                    className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[150] flex items-center justify-center p-4 animate-in fade-in duration-200"
                    onKeyDown={e => { if (e.key === 'Escape') handleCloseCheckout(); }}
                >
                    <form 
                        onSubmit={e => {
                            e.preventDefault();
                            if (checkoutPhase === 'input') {
                                handleConfirmCheckout();
                            } else {
                                handleCloseCheckout();
                            }
                        }}
                        className="bg-surface border border-border-subtle w-full max-w-md md:max-w-3xl rounded-3xl p-6 sm:p-8 shadow-2xl flex flex-col gap-5 animate-in zoom-in-95 duration-200 relative overflow-hidden"
                    >
                        {checkoutPhase === 'input' ? (
                            <>
                                <div className="flex justify-between items-center">
                                    <div className="flex items-center gap-3">
                                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary animate-pulse">
                                            <HandCoins size={20} />
                                        </div>
                                        <div>
                                            <h3 className="text-base sm:text-lg font-black text-text-main uppercase tracking-tight">Checkout Calculator</h3>
                                            <p className="text-[10px] text-text-muted">Enter cash received from the customer</p>
                                        </div>
                                    </div>
                                    <button 
                                        type="button" 
                                        onClick={handleCloseCheckout}
                                        className="p-1.5 hover:bg-surface-light text-text-muted hover:text-text-main rounded-lg transition-colors cursor-pointer"
                                    >
                                        <X size={18} />
                                    </button>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    {/* Left Column: Cash Details & Results */}
                                    <div className="flex flex-col gap-4">
                                        {/* Cash Due */}
                                        <div className="p-4 bg-surface-lighter border border-border-subtle rounded-2xl flex justify-between items-center">
                                            <span className="text-xs font-bold text-text-muted uppercase tracking-wider">Cash Due</span>
                                            <span className="text-2xl font-black font-mono text-text-main">
                                                {(isPartial ? Number(partialAmounts.cash) : total).toFixed(0)}
                                            </span>
                                        </div>

                                        {/* Cash Received Input */}
                                        <div className="space-y-2">
                                            <div className="flex justify-between items-center ml-1">
                                                <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest">Cash Received</label>
                                                <span className="text-[8px] text-text-muted uppercase tracking-wider font-extrabold bg-surface-light px-2 py-0.5 rounded-md">
                                                    Unpaid if empty
                                                </span>
                                            </div>
                                            <input
                                                ref={cashInputRef}
                                                type="number"
                                                placeholder="0"
                                                className="w-full bg-surface-lighter border border-border-subtle rounded-2xl py-3.5 px-5 text-xl sm:text-2xl font-mono font-black text-text-main outline-none focus:ring-1 focus:ring-primary text-center"
                                                value={cashReceived}
                                                onChange={e => setCashReceived(e.target.value)}
                                                step="any"
                                            />
                                        </div>



                                        {/* Change Due / Remaining Display */}
                                        {(() => {
                                            const cashToReceive = isPartial ? Number(partialAmounts.cash) : total;
                                            const enteredStr = cashReceived.trim();
                                            
                                            if (enteredStr !== '') {
                                                const entered = Number(enteredStr);
                                                if (!isNaN(entered) && entered < cashToReceive) {
                                                    const remaining = cashToReceive - entered;
                                                    return (
                                                        <div className="p-4 bg-red-500/5 border border-red-500/20 rounded-2xl flex justify-between items-center">
                                                            <span className="text-xs font-bold text-red-500 uppercase tracking-wider">Remaining Amount</span>
                                                            <span className="text-2xl font-black font-mono text-red-500 animate-pulse">
                                                                {remaining.toFixed(0)}
                                                            </span>
                                                        </div>
                                                    );
                                                }
                                            }

                                            const enteredVal = enteredStr !== '' ? Number(enteredStr) : cashToReceive;
                                            const change = !isNaN(enteredVal) && enteredVal > cashToReceive ? enteredVal - cashToReceive : 0;
                                            return (
                                                <div className="p-4 bg-surface-lighter border border-border-subtle rounded-2xl flex justify-between items-center">
                                                    <span className="text-xs font-bold text-text-muted uppercase tracking-wider">Change Due</span>
                                                    <span className={`text-2xl font-black font-mono ${change > 0 ? 'text-green-500' : 'text-text-muted'}`}>
                                                        {change.toFixed(0)}
                                                    </span>
                                                </div>
                                            );
                                        })()}

                                        {/* Action Buttons (Desktop layout inside Left pane) */}
                                        <div className="hidden md:grid grid-cols-2 gap-3 mt-auto pt-2">
                                            <button
                                                type="button"
                                                onClick={handleCloseCheckout}
                                                className="py-3.5 px-4 bg-surface-light hover:bg-surface-lighter text-text-muted rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer text-center border border-border-subtle"
                                            >
                                                Cancel (Esc)
                                            </button>
                                            <button
                                                type="submit"
                                                disabled={cashReceived.trim() !== '' && Number(cashReceived) < (isPartial ? Number(partialAmounts.cash) : total)}
                                                className={`py-3.5 px-4 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all text-center shadow-lg ${
                                                    cashReceived.trim() !== '' && Number(cashReceived) < (isPartial ? Number(partialAmounts.cash) : total)
                                                        ? 'bg-surface-lighter text-text-muted cursor-not-allowed border border-border-subtle shadow-none'
                                                        : 'bg-primary text-black hover:scale-[1.02] active:scale-95 cursor-pointer shadow-primary/10'
                                                }`}
                                            >
                                                Place Order (Enter)
                                            </button>
                                        </div>
                                    </div>

                                    {/* Right Column: Touch Numpad */}
                                    <div className="flex flex-col gap-4 justify-between">
                                        {/* Quick Cash Buttons */}
                                        <div className="flex flex-col gap-2">
                                            <span className="text-[9px] font-bold text-text-muted uppercase tracking-widest ml-1">Quick Select</span>
                                            <div className="grid grid-cols-5 gap-1.5">
                                                {getQuickCashSuggestions(isPartial ? Number(partialAmounts.cash) : total).map(amount => (
                                                    <button
                                                        key={amount}
                                                        type="button"
                                                        onClick={() => setCashReceived(amount.toString())}
                                                        className={`py-2 px-1 rounded-xl text-[10px] font-black border transition-all cursor-pointer text-center truncate ${
                                                            Number(cashReceived) === amount
                                                                ? 'bg-primary text-black border-primary'
                                                                : 'bg-surface-lighter hover:bg-surface-light border-border-subtle text-text-main'
                                                        }`}
                                                    >
                                                        {amount === (isPartial ? Number(partialAmounts.cash) : total) ? 'Exact' : amount}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>

                                        <div className="flex flex-col gap-2">
                                            <span className="text-[9px] font-bold text-text-muted uppercase tracking-widest ml-1">Numpad</span>
                                            <div className="grid grid-cols-3 gap-2">
                                                {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'].map((val) => {
                                                    const isAction = val === 'C' || val === '⌫';
                                                    return (
                                                        <button
                                                            key={val}
                                                            type="button"
                                                            onClick={() => handleNumpadPress(val === '⌫' ? 'back' : val)}
                                                            className={`py-3 text-lg font-black rounded-2xl border transition-all cursor-pointer select-none flex items-center justify-center active:scale-95 ${
                                                                isAction
                                                                    ? val === 'C'
                                                                        ? 'bg-red-500/10 hover:bg-red-500/20 border-red-500/20 text-red-500'
                                                                        : 'bg-surface-lighter hover:bg-surface-light border-border-subtle text-text-muted'
                                                                    : 'bg-surface-lighter hover:bg-surface-light border-border-subtle text-text-main'
                                                            }`}
                                                        >
                                                            {val}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>

                                        {/* Action Buttons (Mobile layout inside Right pane) */}
                                        <div className="grid md:hidden grid-cols-2 gap-3 mt-2">
                                            <button
                                                type="button"
                                                onClick={handleCloseCheckout}
                                                className="py-3 px-4 bg-surface-light hover:bg-surface-lighter text-text-muted rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer text-center border border-border-subtle"
                                            >
                                                Cancel (Esc)
                                            </button>
                                            <button
                                                type="submit"
                                                disabled={cashReceived.trim() !== '' && Number(cashReceived) < (isPartial ? Number(partialAmounts.cash) : total)}
                                                className={`py-3 px-4 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all text-center shadow-lg ${
                                                    cashReceived.trim() !== '' && Number(cashReceived) < (isPartial ? Number(partialAmounts.cash) : total)
                                                        ? 'bg-surface-lighter text-text-muted cursor-not-allowed border border-border-subtle shadow-none'
                                                        : 'bg-primary text-black hover:scale-[1.02] active:scale-95 cursor-pointer shadow-primary/10'
                                                }`}
                                            >
                                                Place Order (Enter)
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </>
                        ) : (
                            <div className="flex flex-col items-center gap-4 text-center py-4 max-w-md mx-auto w-full animate-in fade-in zoom-in-95 duration-200">
                                <div className="size-16 rounded-full bg-green-500/10 text-green-500 flex items-center justify-center animate-bounce">
                                    <CheckCircle2 size={36} />
                                </div>
                                <div>
                                    <h3 className="text-lg font-black text-text-main uppercase tracking-tight">Order Placed Successfully!</h3>
                                    <p className="text-[10px] text-text-muted mt-1">Please return change to the customer</p>
                                </div>

                                <div className="w-full grid grid-cols-2 gap-3 mt-4">
                                    <div className="p-3 bg-surface-lighter border border-border-subtle rounded-2xl flex flex-col gap-1 text-center">
                                        <span className="text-[9px] font-bold text-text-muted uppercase tracking-widest">Cash Received</span>
                                        <span className="text-lg font-bold font-mono text-text-main">
                                            {Number(cashReceived || (isPartial ? Number(partialAmounts.cash) : total)).toFixed(0)}
                                        </span>
                                    </div>
                                    <div className="p-3 bg-green-500/5 border border-green-500/20 rounded-2xl flex flex-col gap-1 text-center">
                                        <span className="text-[9px] font-bold text-green-500 uppercase tracking-widest">Change Due</span>
                                        <span className="text-lg font-black font-mono text-green-500">
                                            {calculatedChange.toFixed(0)}
                                        </span>
                                    </div>
                                </div>

                                <button
                                    ref={doneButtonRef}
                                    type="submit"
                                    className="w-full mt-4 py-3.5 bg-primary text-black rounded-xl text-[10px] font-black uppercase tracking-[0.2em] hover:scale-[1.02] active:scale-95 transition-all cursor-pointer shadow-lg shadow-primary/10"
                                >
                                    Done (Enter)
                                </button>
                            </div>
                        )}
                    </form>
                </div>
            )}
        </>
    );
}
