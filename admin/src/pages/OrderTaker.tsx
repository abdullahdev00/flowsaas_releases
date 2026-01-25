import { useState, useEffect, useMemo, useRef } from 'react';
import { db } from '../firebase';
import {
    collection,
    onSnapshot,
    addDoc,
    updateDoc,
    doc,
    serverTimestamp,
    query,
    orderBy,
    arrayUnion,
    runTransaction,
    where,
    limit,
    getDocs,
    increment
} from 'firebase/firestore';
import { useSearch } from '../context/SearchContext';
import { useAuth } from '../context/AuthContext';
import { AlertTriangle, Info, CheckCircle2, Settings as SettingsIcon } from 'lucide-react';

// Components
import MobileTabSwitcher from '../components/ordertaker/MobileTabSwitcher';
import PosHeader from '../components/ordertaker/PosHeader';
import ProductMenu from '../components/ordertaker/ProductMenu';
import CartSection from '../components/ordertaker/CartSection';
import ActiveOrdersModal from '../components/ordertaker/ActiveOrdersModal';
import VariantSelectionModal from '../components/ordertaker/VariantSelectionModal';
import { PrintSettingsModal } from '../components/ordertaker/PrintSettingsModal';
import StationSettingsModal from '../components/ordertaker/StationSettingsModal';
import OrderReceipts from '../components/orders/OrderReceipts';
import { useThermalPrint } from '../hooks/useThermalPrint';
import { useConfig } from '../context/ConfigContext';
import { updateAnalyticsVault } from '../utils/analytics_vault';


// Types
import type { MenuItem, Category, Customer, Table, CartItem, OrderType, Variant } from '../components/ordertaker/types';

export default function OrderTaker() {
    const { searchQuery } = useSearch();
    const { user, deliveryMethodAccess, categoryAccess, role } = useAuth();
    const { settings: globalSettings, receiptSettings } = useConfig();
    const [menuItems, setMenuItems] = useState<MenuItem[]>([]);

    const [categories, setCategories] = useState<Category[]>([]);
    const [allCustomers, setAllCustomers] = useState<Customer[]>([]);
    const [isCustomerLoading, setIsCustomerLoading] = useState(false);
    const [searchCache, setSearchCache] = useState<Record<string, Customer[]>>({});
    const [hasSearched, setHasSearched] = useState(false);
    const [tables, setTables] = useState<Table[]>([]);
    const [selectedCategory, setSelectedCategory] = useState('all');
    const [settings, setSettings] = useState<any>(null);

    // POS State
    const [cart, setCart] = useState<CartItem[]>([]);
    const [orderType, setOrderType] = useState<OrderType>('dine_in');
    const [tableNumber, setTableNumber] = useState('');
    const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
    const [isPlacing, setIsPlacing] = useState(false);
    const [orderSuccess, setOrderSuccess] = useState(false);
    const [showCustomerSearch, setShowCustomerSearch] = useState(false);
    const [customerSearchQuery, setCustomerSearchQuery] = useState('');
    const [isPaid, setIsPaid] = useState(false);
    const [activeOrders, setActiveOrders] = useState<any[]>([]);
    const [showActiveOrdersModal, setShowActiveOrdersModal] = useState(false);
    const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
    const [variantSelectionItem, setVariantSelectionItem] = useState<MenuItem | null>(null);
    const [showStationSettings, setShowStationSettings] = useState(false);
    const [alertModal, setAlertModal] = useState<{ isOpen: boolean; title: string; message: string; type?: 'error' | 'warning' | 'success' }>({
        isOpen: false,
        title: '',
        message: '',
        type: 'warning'
    });

    // Station Config (Local UI Toggles) - Persistent per browser/counter
    const [stationConfig, setStationConfig] = useState({
        requireTableForDineIn: true,
        defaultPaymentPaid: false,
        defaultOrderType: 'dine_in' as OrderType,
        hideHeader: false,
        hideCategories: false,
    });

    // Print Settings State
    const [printSettings, setPrintSettings] = useState<any>({
        receipt: { dine_in: true, pickup: true, delivery: true, kiosk: true },
        kot: { dine_in: false, pickup: false, delivery: false, kiosk: false }
    });
    const [showPrintSettings, setShowPrintSettings] = useState(false);
    const { lastOrder: lastPlacedOrder, printOrder: handlePrint, activePrintType } = useThermalPrint();

    // Form for new customer if not selected
    const [formData, setFormData] = useState({
        fullName: '',
        phoneNumber: '',
        whatsappNumber: '',
        address: ''
    });

    const searchRef = useRef<HTMLDivElement>(null);
    const [activeTab, setActiveTab] = useState<'menu' | 'cart'>('menu');
    const [isFullScreen, setIsFullScreen] = useState(false);
    const [isDetailsHidden, setIsDetailsHidden] = useState(() => {
        const saved = localStorage.getItem('pos_details_hidden');
        return saved === 'true';
    });

    // Lock scroll when full screen
    useEffect(() => {
        if (isFullScreen) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = 'unset';
        }
        return () => {
            document.body.style.overflow = 'unset';
        };
    }, [isFullScreen]);

    // Persist details hidden state
    useEffect(() => {
        localStorage.setItem('pos_details_hidden', isDetailsHidden.toString());
    }, [isDetailsHidden]);

    useEffect(() => {
        const qProducts = query(collection(db, 'products'), orderBy('category', 'asc'));
        const qCategories = query(collection(db, 'categories'), orderBy('order', 'asc'));
        const qDeals = query(collection(db, 'deals'), orderBy('createdAt', 'desc'));
        const qTables = query(collection(db, 'tables'), orderBy('number', 'asc'));

        const unsubProducts = onSnapshot(qProducts, (snapshot) => {
            const items = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            })) as MenuItem[];
            setMenuItems(prev => {
                const currentDeals = prev.filter(i => i.category === 'deals');
                return [...items.filter(i => i.isAvailable), ...currentDeals];
            });
        });

        const unsubDeals = onSnapshot(qDeals, (snapshot) => {
            const deals = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data(),
                category: 'deals',
                isAvailable: (doc.data() as any).isActive
            })) as MenuItem[];

            setMenuItems(prev => {
                const nonDeals = prev.filter(i => i.category !== 'deals');
                return [...nonDeals, ...deals.filter(i => i.isAvailable)];
            });
        });

        const unsubCategories = onSnapshot(qCategories, (snapshot) => {
            const cats = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            })) as Category[];
            setCategories(cats);
        });

        // Removed bulk customers snapshot for better performance and lower bill
        // Search is now powered by handleSearchCustomers on-demand

        const unsubTables = onSnapshot(qTables, (snapshot) => {
            const tableItems = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            })) as Table[];
            setTables(tableItems);
        });

        const unsubSettings = onSnapshot(doc(db, 'settings', 'restaurant'), (doc) => {
            if (doc.exists()) {
                setSettings(doc.data());
            }
        });

        // Load Station Config
        const savedStationConfig = localStorage.getItem('pos_station_config');
        if (savedStationConfig) {
            try {
                const parsed = JSON.parse(savedStationConfig);
                setStationConfig(parsed);
                // Also set initial isPaid and orderType based on defaults
                setIsPaid(parsed.defaultPaymentPaid || false);
                if (parsed.defaultOrderType) {
                    setOrderType(parsed.defaultOrderType);
                }
            } catch (e) {
                console.error("Failed to parse station config", e);
            }
        }

        // Load Print Settings
        const savedPrintSettings = localStorage.getItem('pos_print_settings');
        if (savedPrintSettings) {
            try {
                setPrintSettings(JSON.parse(savedPrintSettings));
            } catch (e) {
                console.error("Failed to parse print settings", e);
            }
        }

        const qActiveOrders = query(
            collection(db, 'orders'),
            orderBy('createdAt', 'desc')
        );

        const unsubActiveOrders = onSnapshot(qActiveOrders, (snapshot) => {
            const active = snapshot.docs
                .map(doc => ({ id: doc.id, ...doc.data() }))
                .filter((order: any) =>
                    order.status !== 'completed' &&
                    order.status !== 'cancelled'
                );
            setActiveOrders(active);
        });

        const handleClickOutside = (event: MouseEvent) => {
            if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
                setShowCustomerSearch(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => {
            unsubProducts();
            unsubDeals();
            unsubCategories();
            unsubTables();
            unsubSettings();
            unsubActiveOrders();
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, []);

    const filteredCategories = useMemo(() => {
        if (!categoryAccess || categoryAccess.length === 0) return categories;
        return categories.filter(cat =>
            cat.id === 'deals' ||
            cat.label.toLowerCase() === 'deals' ||
            categoryAccess.includes(cat.id) ||
            categoryAccess.includes(cat.label)
        );
    }, [categories, categoryAccess]);

    const filteredItems = useMemo(() => {
        return menuItems.filter(item => {
            // 1. Check Category Permission (Always allow deals)
            const isDeal = item.category === 'deals';
            const hasCategoryAccess = isDeal ||
                !categoryAccess ||
                categoryAccess.length === 0 ||
                categoryAccess.includes(item.category) ||
                // Check if item's category ID is in access list (fallback if names used)
                categories.find(c => c.label === item.category && categoryAccess.includes(c.id));

            if (!hasCategoryAccess) return false;

            // 2. Base Filters
            const matchesCategory = selectedCategory === 'all' || item.category === selectedCategory;
            const matchesSearch = item.title.toLowerCase().includes(searchQuery.toLowerCase());
            return matchesCategory && matchesSearch;
        });
    }, [menuItems, selectedCategory, searchQuery, categoryAccess, categories]);

    const handleSearchCustomers = async (queryStr: string) => {
        const normalizedQuery = queryStr.trim();
        if (!normalizedQuery) {
            setAllCustomers([]);
            setHasSearched(false);
            return;
        }

        // Check Cache first to save reads
        if (searchCache[normalizedQuery]) {
            setAllCustomers(searchCache[normalizedQuery]);
            setShowCustomerSearch(true);
            setHasSearched(true);
            return;
        }

        setIsCustomerLoading(true);
        setHasSearched(false);
        try {
            const isNumeric = /^\+?[\d\s-]+$/.test(normalizedQuery);
            let results: Customer[] = [];

            if (isNumeric) {
                // Professional Phone Normalization
                let clean = normalizedQuery.replace(/[\s-+]/g, '');
                if (clean.startsWith('92')) clean = clean.slice(2);
                if (clean.startsWith('0')) clean = clean.slice(1);

                const variations = [
                    '0' + clean,
                    '+92' + clean,
                    '92' + clean,
                    clean
                ];

                const q = query(
                    collection(db, 'users'),
                    where('phoneNumber', 'in', variations),
                    limit(5)
                );
                const snapshot = await getDocs(q);
                results = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Customer));

                // Partial Search Fallback: Try main formats (03..., +92...) if exact match fails
                if (results.length === 0 && clean.length >= 3) {
                    const prefix0 = '0' + clean;
                    const q0 = query(
                        collection(db, 'users'),
                        where('phoneNumber', '>=', prefix0),
                        where('phoneNumber', '<=', prefix0 + '\uf8ff'),
                        limit(5)
                    );
                    const snap0 = await getDocs(q0);
                    results = snap0.docs.map(doc => ({ id: doc.id, ...doc.data() } as Customer));

                    if (results.length === 0) {
                        const prefix92 = '+92' + clean;
                        const q92 = query(
                            collection(db, 'users'),
                            where('phoneNumber', '>=', prefix92),
                            where('phoneNumber', '<=', prefix92 + '\uf8ff'),
                            limit(5)
                        );
                        const snap92 = await getDocs(q92);
                        results = snap92.docs.map(doc => ({ id: doc.id, ...doc.data() } as Customer));
                    }

                    // Deep Fallback: Check whatsappNumber field too
                    if (results.length === 0) {
                        const qWA = query(
                            collection(db, 'users'),
                            where('whatsappNumber', '>=', '0' + clean),
                            where('whatsappNumber', '<=', '0' + clean + '\uf8ff'),
                            limit(5)
                        );
                        const snapWA = await getDocs(qWA);
                        results = snapWA.docs.map(doc => ({ id: doc.id, ...doc.data() } as Customer));
                    }
                }
            } else {
                if (normalizedQuery.length < 3) {
                    setIsCustomerLoading(false);
                    return;
                }

                // Firestore is case-sensitive. We try capitalized first
                const capitalized = normalizedQuery.charAt(0).toUpperCase() + normalizedQuery.slice(1).toLowerCase();
                const q = query(
                    collection(db, 'users'),
                    where('displayName', '>=', capitalized),
                    where('displayName', '<=', capitalized + '\uf8ff'),
                    orderBy('displayName'),
                    limit(5)
                );
                const snapshot = await getDocs(q);
                results = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Customer));

                // Fallback for names: try exactly as typed
                if (results.length === 0) {
                    const q2 = query(
                        collection(db, 'users'),
                        where('displayName', '>=', normalizedQuery),
                        where('displayName', '<=', normalizedQuery + '\uf8ff'),
                        orderBy('displayName'),
                        limit(5)
                    );
                    const snap2 = await getDocs(q2);
                    results = snap2.docs.map(doc => ({ id: doc.id, ...doc.data() } as Customer));
                }
            }

            setAllCustomers(results);
            setSearchCache(prev => ({ ...prev, [normalizedQuery]: results }));
            setShowCustomerSearch(true);
            setHasSearched(true);
        } catch (error) {
            console.error("Customer search error:", error);
        } finally {
            setIsCustomerLoading(false);
        }
    };

    const filteredCustomers = allCustomers; // Already filtered by server-side query

    const addToCart = (item: MenuItem, variant?: Variant) => {
        if (!variant && item.variants && item.variants.length > 0) {
            setVariantSelectionItem(item);
            return;
        }

        const targetConfig = variant?.inventoryConfig || item.inventoryConfig;
        const isStockTracked = targetConfig?.mode === 'stock' || targetConfig?.mode === 'ready';
        const maxStock = targetConfig?.currentStock ?? 999;

        setCart(prev => {
            const cartItemId = variant ? `${item.id}-${variant.id}` : item.id;
            const existing = prev.find(i => {
                const existingId = i.selectedVariant ? `${i.id}-${i.selectedVariant.id}` : i.id;
                return existingId === cartItemId;
            });

            if (existing) {
                if (isStockTracked && existing.quantity >= maxStock) {
                    setAlertModal({
                        isOpen: true,
                        title: 'Stock Limit Reached',
                        message: `Maximum stock reached! Only ${maxStock} units of ${item.title}${variant ? ` (${variant.label})` : ''} available.`,
                        type: 'warning'
                    });
                    return prev;
                }
                return prev.map(i => {
                    const existingId = i.selectedVariant ? `${i.id}-${i.selectedVariant.id}` : i.id;
                    return existingId === cartItemId ? { ...i, quantity: i.quantity + 1 } : i;
                });
            }

            if (isStockTracked && maxStock <= 0) {
                setAlertModal({
                    isOpen: true,
                    title: 'Out of Stock',
                    message: `Sorry, ${item.title}${variant ? ` (${variant.label})` : ''} is out of stock!`,
                    type: 'error'
                });
                return prev;
            }

            return [...prev, {
                ...item,
                quantity: 1,
                price: variant ? variant.price : item.price,
                selectedVariant: variant
            } as CartItem];
        });

        // Don't close the modal if we just added a variant
        if (!variant) {
            setVariantSelectionItem(null);
        }
    };

    const updateQuantity = (cartItemKey: string, delta: number) => {
        setCart(prev => prev.map(i => {
            const itemKey = i.selectedVariant ? `${i.id}-${i.selectedVariant.id}` : i.id;
            if (itemKey === cartItemKey) {
                const targetConfig = i.selectedVariant?.inventoryConfig || i.inventoryConfig;
                const isStockTracked = targetConfig?.mode === 'stock' || targetConfig?.mode === 'ready';
                const maxStock = targetConfig?.currentStock ?? 999;

                if (delta > 0 && isStockTracked && i.quantity >= maxStock) {
                    setAlertModal({
                        isOpen: true,
                        title: 'Limit Exceeded',
                        message: `Only ${maxStock} units in stock!`,
                        type: 'warning'
                    });
                    return i;
                }

                const newQty = Math.max(0, i.quantity + delta);
                return { ...i, quantity: newQty };
            }
            return i;
        }).filter(i => i.quantity > 0));
    };

    const subtotal = cart.reduce((acc, item) => acc + (item.price * item.quantity), 0);

    // POS Calculations based on Restaurant Settings
    const taxEnabled = settings?.taxEnabled ?? false;
    const taxPercentage = settings?.taxPercentage ?? 0;
    const tax = taxEnabled ? subtotal * (taxPercentage / 100) : 0;

    const deliveryCharges = settings?.deliveryCharges ?? 0;
    const freeDeliveryMinOrder = settings?.freeDeliveryMinOrder ?? 0;
    const isDelivery = orderType === 'delivery';
    const deliveryFee = (isDelivery && subtotal < freeDeliveryMinOrder) ? deliveryCharges : 0;

    const packagingCharges = settings?.packagingCharges ?? 0;
    const total = subtotal + tax + deliveryFee + packagingCharges;

    const handleEditOrder = (order: any) => {
        setEditingOrderId(order.id);
        // Map items to cart items, ensuring images and details are preserved
        setCart(order.items.map((item: any) => ({
            ...item,
            id: item.id || Math.random().toString(),
        })));
        setOrderType(order.deliveryMethod);
        setTableNumber(order.tableNumber || '');
        setFormData({
            fullName: order.contactInfo.fullName,
            phoneNumber: order.contactInfo.phoneNumber,
            whatsappNumber: order.contactInfo.whatsappNumber || '',
            address: order.shippingAddress || ''
        });
        setIsPaid(order.paymentStatus === 'paid');
        setShowActiveOrdersModal(false);
        setActiveTab('cart');
    };

    const handleCancelEdit = () => {
        setEditingOrderId(null);
        setCart([]);
        setTableNumber('');
        setFormData({ fullName: '', phoneNumber: '', whatsappNumber: '', address: '' });
        setIsPaid(false);
    };

    const handleSavePrintSettings = (newSettings: any) => {
        setPrintSettings(newSettings);
        localStorage.setItem('pos_print_settings', JSON.stringify(newSettings));
        setShowPrintSettings(false);
    };

    const handleSaveStationConfig = (newConfig: any) => {
        setStationConfig(newConfig);
        localStorage.setItem('pos_station_config', JSON.stringify(newConfig));
        // If cart is empty, apply the new default immediately for the next order
        if (cart.length === 0) {
            setIsPaid(newConfig.defaultPaymentPaid);
            if (newConfig.defaultOrderType) {
                setOrderType(newConfig.defaultOrderType);
            }
        }
    };

    const handleManualPrint = (order: any) => {
        const type = order.deliveryMethod || order.orderType || 'dine_in';
        const shouldPrintReceipt = printSettings.receipt[type as keyof typeof printSettings.receipt];
        const shouldPrintKOT = printSettings.kot[type as keyof typeof printSettings.kot];

        let pType: 'customer' | 'kot' | 'all' = 'all';
        if (shouldPrintReceipt && !shouldPrintKOT) pType = 'customer';
        else if (!shouldPrintReceipt && shouldPrintKOT) pType = 'kot';
        else if (shouldPrintReceipt && shouldPrintKOT) pType = 'all';
        else pType = 'customer'; // Default to customer if both off but clicked manually

        handlePrint(order, pType);
    };

    const handlePlaceOrder = async () => {
        if (cart.length === 0) return;

        const finalFullName = selectedCustomer ? selectedCustomer.displayName : (formData.fullName || 'Counter Customer');
        const finalPhone = selectedCustomer ? selectedCustomer.phoneNumber : (formData.phoneNumber || '0000000000');
        const finalWhatsapp = selectedCustomer ? selectedCustomer.whatsappNumber : (formData.whatsappNumber || '0000000000');

        if (orderType === 'dine_in' && stationConfig.requireTableForDineIn && tables.length > 0 && !tableNumber) {
            setAlertModal({
                isOpen: true,
                title: 'Table Required',
                message: "Please enter Table Number for Dine-In",
                type: 'warning'
            });
            return;
        }

        if (orderType === 'delivery' && !formData.address) {
            setAlertModal({
                isOpen: true,
                title: 'Address Required',
                message: "Please enter Delivery Address for Delivery order.",
                type: 'warning'
            });
            return;
        }

        const minOrderAmount = settings?.minimumOrderAmount ?? 0;
        if (subtotal < minOrderAmount) {
            setAlertModal({
                isOpen: true,
                title: 'Minimum Order',
                message: `Minimum order amount is Rs. ${minOrderAmount}. Current subtotal is Rs. ${subtotal}.`,
                type: 'error'
            });
            return;
        }

        setIsPlacing(true);
        try {
            const staffDetails = {
                uid: user?.uid || 'unknown',
                name: user?.displayName || user?.email?.split('@')[0] || 'Staff',
                email: user?.email || 'N/A'
            };

            const uniqueCategories = Array.from(new Set(cart.map(item => item.category).filter(Boolean)));

            const baseOrderData = {
                contactInfo: {
                    fullName: finalFullName,
                    phoneNumber: finalPhone,
                    whatsappNumber: finalWhatsapp,
                },
                shippingAddress: orderType === 'delivery' ? formData.address : (orderType === 'dine_in' ? `Table No: ${tableNumber}` : 'Pickup at Counter'),
                uid: selectedCustomer?.id || null,
                items: cart.map(item => ({
                    id: item.id,
                    title: item.title,
                    price: item.price,
                    costPrice: item.costPrice || 0,
                    quantity: item.quantity,
                    imageUrl: item.imageUrl,
                    category: item.category,
                    items: item.items || null,
                    notes: item.notes || "",
                    selectedVariant: item.selectedVariant || null,
                    // PRESERVE KITCHEN & INVENTORY STATUS
                    isReady: item.isReady || false,
                    readyAt: item.readyAt || null,
                    readyBy: item.readyBy || null,
                    inventoryDeducted: item.inventoryDeducted || false,
                    inventoryDeductedAt: item.inventoryDeductedAt || null,
                    isServed: item.isServed || false,
                    servedAt: item.servedAt || null,
                    servedBy: item.servedBy || null
                })),
                categories: uniqueCategories,
                subtotal,
                tax,
                deliveryFee,
                packagingCharges: packagingCharges || 0,
                discount: 0,
                total,
                paymentStatus: isPaid ? 'paid' : 'unpaid',
                paymentMethod: 'cash',
                deliveryMethod: orderType,
                orderType,
                tableNumber: orderType === 'dine_in' ? tableNumber : null,
                updatedAt: serverTimestamp()
            };

            if (editingOrderId) {
                // UPDATE EXISTING ORDER
                const newStatus = settings?.orderVerification?.staff ? 'verifying' : 'pending';
                const orderRef = doc(db, 'orders', editingOrderId);
                await updateDoc(orderRef, {
                    ...baseOrderData,
                    status: newStatus,
                    inventoryProcessed: false, // Allow inventory deduction for new items
                    timeline: arrayUnion({
                        action: 'order_updated',
                        at: new Date(),
                        user: { uid: staffDetails.uid, name: staffDetails.name },
                        note: `Order updated and status reset to ${newStatus}`
                    })
                });
            } else {
                // 1. Get sequential order number via transaction
                let orderNumber = '001';
                try {
                    const counterRef = doc(db, 'settings', 'counters');
                    orderNumber = await runTransaction(db, async (transaction) => {
                        const counterDoc = await transaction.get(counterRef);
                        let nextNum = 1;
                        if (counterDoc.exists()) {
                            nextNum = (counterDoc.data().lastOrderNumber || 0) + 1;
                        }
                        transaction.set(counterRef, { lastOrderNumber: nextNum }, { merge: true });
                        return nextNum.toString().padStart(3, '0');
                    });
                } catch (err) {
                    console.error("Error generating order number:", err);
                    orderNumber = Math.floor(100 + Math.random() * 899).toString();
                }

                // CREATE NEW ORDER
                const orderData = {
                    ...baseOrderData,
                    orderNumber,
                    status: settings?.orderVerification?.staff ? 'verifying' : 'pending',
                    source: 'order-taker-pos',
                    processedBy: staffDetails,
                    timeline: [
                        {
                            status: settings?.orderVerification?.staff ? 'verifying' : 'pending',
                            at: new Date(),
                            user: { uid: staffDetails.uid, name: staffDetails.name }
                        },
                        {
                            action: 'payment_status_change',
                            value: isPaid ? 'paid' : 'unpaid',
                            at: new Date(),
                            user: { uid: staffDetails.uid, name: staffDetails.name }
                        }
                    ],
                    createdAt: serverTimestamp()
                };

                const docRef = await addDoc(collection(db, 'orders'), orderData);

                // Update Analytics Vault
                await updateAnalyticsVault(orderData, null, orderData.status);

                // 2. TRIGGER NON-BLOCKING OPERATIONS
                const shouldPrintReceipt = printSettings.receipt[orderType as keyof typeof printSettings.receipt];
                const shouldPrintKOT = printSettings.kot[orderType as keyof typeof printSettings.kot];

                if (shouldPrintReceipt || shouldPrintKOT) {
                    const printData = {
                        ...baseOrderData,
                        orderNumber: orderNumber,
                        id: docRef.id,
                        createdAt: new Date()
                    };
                    let type: 'customer' | 'kot' | 'all' = 'all';
                    if (shouldPrintReceipt && !shouldPrintKOT) type = 'customer';
                    if (!shouldPrintReceipt && shouldPrintKOT) type = 'kot';
                    handlePrint(printData, type);
                }

                if (orderType === 'dine_in') {
                    const tableToUpdate = tables.find(t => t.number === tableNumber);
                    if (tableToUpdate) {
                        updateDoc(doc(db, 'tables', tableToUpdate.id), { status: 'occupied' }).catch(console.error);
                    }
                }

                // 2.5 Update Staff Wallet Balance
                if (isPaid && user?.email && role !== 'superadmin') {
                    const staffRef = doc(db, 'admins', user.email.toLowerCase());
                    await updateDoc(staffRef, {
                        walletBalance: increment(total || 0)
                    });
                }
            }

            // 3. IMMEDIATE UI CLEANUP
            setCart([]);
            setEditingOrderId(null);
            setOrderSuccess(true);
            setTableNumber('');
            setSelectedCustomer(null);
            setFormData({ fullName: '', phoneNumber: '', whatsappNumber: '', address: '' });
            setIsPaid(stationConfig.defaultPaymentPaid);
            setOrderType(stationConfig.defaultOrderType || 'dine_in');
            setIsPlacing(false);
            setTimeout(() => setOrderSuccess(false), 3000);
            setActiveTab('menu');
        } catch (err) {
            setIsPlacing(false);
            console.error(err);
            alert("Failed to place order.");
        } finally {
            setIsPlacing(false);
        }
    };

    return (
        <div className={`
            ${isFullScreen
                ? 'fixed inset-0 z-[9999] bg-dark p-2 lg:p-6 grid grid-cols-1 lg:grid-cols-[1fr_350px] xxl:grid-cols-[1fr_450px] h-screen w-screen'
                : 'grid grid-cols-1 lg:grid-cols-[1fr_350px] xxl:grid-cols-[1fr_400px] h-full lg:h-[calc(100vh-120px)] pb-10 lg:pb-0'
            } 
            gap-2 lg:gap-6 animate-in fade-in slide-in-from-bottom-4 duration-700 w-full max-w-full overflow-hidden no-scrollbar
        `}>
            <MobileTabSwitcher
                activeTab={activeTab}
                setActiveTab={setActiveTab}
                cartCount={cart.length}
            />

            {/* Products Side */}
            <div className={`flex flex-col gap-2 lg:gap-6 overflow-hidden px-2 lg:px-0 min-w-0 ${activeTab === 'cart' ? 'hidden lg:flex' : 'flex'} relative`}>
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
                        hasSearched={hasSearched}
                        setHasSearched={setHasSearched}
                        showCustomerSearch={showCustomerSearch}
                        setShowCustomerSearch={setShowCustomerSearch}
                        filteredCustomers={filteredCustomers}
                        formData={formData}
                        setFormData={setFormData}
                        searchRef={searchRef as React.RefObject<HTMLDivElement>}
                        onShowActiveOrders={() => setShowActiveOrdersModal(true)}
                        activeOrdersCount={activeOrders.length}
                        isEditing={!!editingOrderId}
                        onCancelEdit={handleCancelEdit}
                        isFullScreen={isFullScreen}
                        setIsFullScreen={setIsFullScreen}
                        isDetailsHidden={isDetailsHidden}
                        setIsDetailsHidden={setIsDetailsHidden}
                        stationConfig={stationConfig}
                        onOpenSettings={() => setShowStationSettings(true)}
                        restaurantSettings={settings}
                        deliveryMethodAccess={deliveryMethodAccess}
                    />
                ) : (
                    <button
                        onClick={() => setShowStationSettings(true)}
                        className="absolute top-2 right-2 z-50 size-10 bg-primary/20 backdrop-blur-md border border-primary/20 rounded-full flex items-center justify-center text-primary hover:bg-primary/30 transition-all cursor-pointer shadow-xl shadow-primary/10"
                        title="Open Station Settings (Header Hidden)"
                    >
                        <SettingsIcon size={20} className="animate-pulse" />
                    </button>
                )}

                <ProductMenu
                    categories={filteredCategories}
                    selectedCategory={selectedCategory}
                    setSelectedCategory={setSelectedCategory}
                    filteredItems={filteredItems}
                    addToCart={addToCart}
                    hideCategories={stationConfig.hideCategories}
                />
            </div>

            {/* Cart Side */}
            <div className={`w-full lg:w-auto bg-surface rounded-2xl lg:rounded-[2.5rem] border border-border-subtle flex flex-col overflow-hidden shadow-2xl relative ${activeTab === 'menu' ? 'hidden lg:flex' : 'flex'}`}>
                <CartSection
                    cart={cart}
                    setCart={setCart}
                    updateQuantity={updateQuantity}
                    addToCart={addToCart}
                    orderType={orderType}
                    tableNumber={tableNumber}
                    subtotal={subtotal}
                    tax={tax}
                    taxPercentage={taxPercentage}
                    deliveryFee={deliveryFee}
                    packagingCharges={packagingCharges}
                    total={total}
                    handlePlaceOrder={handlePlaceOrder}
                    isPlacing={isPlacing}
                    orderSuccess={orderSuccess}
                    isPaid={isPaid}
                    setIsPaid={setIsPaid}
                    isEditing={!!editingOrderId}
                    onOpenPrintSettings={() => setShowPrintSettings(true)}
                />
            </div>

            {/* Unified Hidden Print Template */}
            <OrderReceipts
                order={lastPlacedOrder}
                settings={settings || globalSettings}
                receiptSettings={receiptSettings}
                printType={activePrintType}
            />


            <PrintSettingsModal
                isOpen={showPrintSettings}
                onClose={() => setShowPrintSettings(false)}
                settings={printSettings}
                onSave={handleSavePrintSettings}
            />

            {showActiveOrdersModal && (
                <ActiveOrdersModal
                    orders={activeOrders}
                    onClose={() => setShowActiveOrdersModal(false)}
                    onEdit={handleEditOrder}
                    onPrint={handleManualPrint}
                />
            )}

            <StationSettingsModal
                isOpen={showStationSettings}
                onClose={() => setShowStationSettings(false)}
                config={stationConfig}
                onSave={handleSaveStationConfig}
                deliveryMethodAccess={deliveryMethodAccess}
            />

            {variantSelectionItem && (
                <VariantSelectionModal
                    item={variantSelectionItem}
                    onClose={() => setVariantSelectionItem(null)}
                    onSelect={(variant) => variantSelectionItem && addToCart(variantSelectionItem, variant)}
                    cart={cart}
                />
            )}

            {/* Custom Alert Modal */}
            {alertModal.isOpen && (
                <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-dark/95 backdrop-blur-xl animate-in fade-in duration-300">
                    <div className="w-full max-w-sm bg-surface border border-border-subtle rounded-3xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300">
                        <div className="p-8 text-center">
                            <div className={`size-20 mx-auto rounded-full flex items-center justify-center mb-6 ${alertModal.type === 'error' ? 'bg-red-500/10 text-red-500' :
                                alertModal.type === 'success' ? 'bg-green-500/10 text-green-500' :
                                    'bg-primary/10 text-primary'
                                }`}>
                                {alertModal.type === 'error' ? <AlertTriangle size={40} /> :
                                    alertModal.type === 'success' ? <CheckCircle2 size={40} /> :
                                        <Info size={40} />}
                            </div>
                            <h3 className="text-xl font-black text-text-main mb-2 uppercase tracking-tight">{alertModal.title}</h3>
                            <p className="text-sm text-text-muted font-bold leading-relaxed">{alertModal.message}</p>
                        </div>
                        <div className="p-6 bg-dark/40 border-t border-border-subtle">
                            <button
                                onClick={() => setAlertModal(prev => ({ ...prev, isOpen: false }))}
                                className="w-full py-4 bg-primary text-black font-black uppercase text-xs tracking-[0.2em] rounded-2xl hover:bg-primary-dark transition-all shadow-xl shadow-primary/20 cursor-pointer"
                            >
                                Got it
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

