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
    runTransaction
} from 'firebase/firestore';
import { useSearch } from '../context/SearchContext';
import { useAuth } from '../context/AuthContext';

// Components
import MobileTabSwitcher from '../components/ordertaker/MobileTabSwitcher';
import PosHeader from '../components/ordertaker/PosHeader';
import ProductMenu from '../components/ordertaker/ProductMenu';
import CartSection from '../components/ordertaker/CartSection';
import ActiveOrdersModal from '../components/ordertaker/ActiveOrdersModal';
import VariantSelectionModal from '../components/ordertaker/VariantSelectionModal';
import { PrintSettingsModal } from '../components/ordertaker/PrintSettingsModal';
import OrderReceipts from '../components/orders/OrderReceipts';
import { useThermalPrint } from '../hooks/useThermalPrint';
import { updateAnalyticsVault } from '../utils/analytics_vault';

// Types
import type { MenuItem, Category, Customer, Table, CartItem, OrderType, Variant } from '../components/ordertaker/types';

export default function OrderTaker() {
    const { searchQuery } = useSearch();
    const { user } = useAuth();
    const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
    const [categories, setCategories] = useState<Category[]>([]);
    const [allCustomers, setAllCustomers] = useState<Customer[]>([]);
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
    const [isDetailsHidden, setIsDetailsHidden] = useState(false);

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

    useEffect(() => {
        const qProducts = query(collection(db, 'products'), orderBy('category', 'asc'));
        const qCategories = query(collection(db, 'categories'), orderBy('order', 'asc'));
        const qCustomers = query(collection(db, 'users'), orderBy('displayName', 'asc'));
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

        const unsubCustomers = onSnapshot(qCustomers, (snapshot) => {
            const customers = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            })) as Customer[];
            setAllCustomers(customers);
        });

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

        // Load Print Settings from localStorage
        const savedSettings = localStorage.getItem('pos_print_settings');
        if (savedSettings) {
            try {
                const parsed = JSON.parse(savedSettings);
                // Schema validation: only apply if it matches the new nested structure
                if (parsed.receipt && parsed.kot) {
                    setPrintSettings(parsed);
                } else {
                    console.warn("Old print settings detected, resetting to defaults.");
                    localStorage.removeItem('pos_print_settings');
                }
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

        // Load Print Settings
        const savedPrintSettings = localStorage.getItem('pos_print_settings');
        if (savedPrintSettings) {
            try {
                setPrintSettings(JSON.parse(savedPrintSettings));
            } catch (e) {
                console.error("Failed to parse print settings", e);
            }
        }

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
            unsubCustomers();
            unsubTables();
            unsubSettings();
            unsubActiveOrders();
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, []);

    const filteredItems = useMemo(() => {
        return menuItems.filter(item => {
            const matchesCategory = selectedCategory === 'all' || item.category === selectedCategory;
            const matchesSearch = item.title.toLowerCase().includes(searchQuery.toLowerCase());
            return matchesCategory && matchesSearch;
        });
    }, [menuItems, selectedCategory, searchQuery]);

    const filteredCustomers = useMemo(() => {
        if (!customerSearchQuery.trim()) return [];
        return allCustomers.filter(c =>
            !c.isBlocked && (
                c.displayName?.toLowerCase().includes(customerSearchQuery.toLowerCase()) ||
                c.phoneNumber?.includes(customerSearchQuery) ||
                c.whatsappNumber?.includes(customerSearchQuery)
            )
        ).slice(0, 5);
    }, [allCustomers, customerSearchQuery]);

    const addToCart = (item: MenuItem, variant?: Variant) => {
        if (!variant && item.variants && item.variants.length > 0) {
            setVariantSelectionItem(item);
            return;
        }

        setCart(prev => {
            const cartItemId = variant ? `${item.id}-${variant.id}` : item.id;
            const existing = prev.find(i => {
                const existingId = i.selectedVariant ? `${i.id}-${i.selectedVariant.id}` : i.id;
                return existingId === cartItemId;
            });

            if (existing) {
                return prev.map(i => {
                    const existingId = i.selectedVariant ? `${i.id}-${i.selectedVariant.id}` : i.id;
                    return existingId === cartItemId ? { ...i, quantity: i.quantity + 1 } : i;
                });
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

        if (orderType === 'dine_in' && !tableNumber) {
            alert("Please enter Table Number for Dine-In");
            return;
        }

        if (orderType === 'delivery' && !formData.address) {
            alert("Please enter Delivery Address for Delivery order.");
            return;
        }

        const minOrderAmount = settings?.minimumOrderAmount ?? 0;
        if (subtotal < minOrderAmount) {
            alert(`Minimum order amount is Rs. ${minOrderAmount}. Current subtotal is Rs. ${subtotal}.`);
            return;
        }

        setIsPlacing(true);
        try {
            const staffDetails = {
                uid: user?.uid || 'unknown',
                name: user?.displayName || user?.email?.split('@')[0] || 'Staff',
                email: user?.email || 'N/A'
            };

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
                    quantity: item.quantity,
                    imageUrl: item.imageUrl,
                    category: item.category,
                    items: item.items || null,
                    notes: item.notes || "",
                    selectedVariant: item.selectedVariant || null
                })),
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
                const orderRef = doc(db, 'orders', editingOrderId);
                await updateDoc(orderRef, {
                    ...baseOrderData,
                    timeline: arrayUnion({
                        action: 'order_updated',
                        at: new Date(),
                        user: { uid: staffDetails.uid, name: staffDetails.name },
                        note: 'Order items/details updated via POS'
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
            }

            // 3. IMMEDIATE UI CLEANUP
            setCart([]);
            setEditingOrderId(null);
            setOrderSuccess(true);
            setTableNumber('');
            setSelectedCustomer(null);
            setFormData({ fullName: '', phoneNumber: '', whatsappNumber: '', address: '' });
            setIsPaid(false);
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
                ? 'fixed inset-0 z-[9999] bg-[#050505] p-2 lg:p-6 grid grid-cols-1 lg:grid-cols-[1fr_350px] xxl:grid-cols-[1fr_450px] h-screen w-screen'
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
            <div className={`flex flex-col gap-2 lg:gap-6 overflow-hidden px-2 lg:px-0 min-w-0 ${activeTab === 'cart' ? 'hidden lg:flex' : 'flex'}`}>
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
                />

                <ProductMenu
                    categories={categories}
                    selectedCategory={selectedCategory}
                    setSelectedCategory={setSelectedCategory}
                    filteredItems={filteredItems}
                    addToCart={addToCart}
                />
            </div>

            {/* Cart Side */}
            <div className={`w-full lg:w-auto bg-[#121212] rounded-2xl lg:rounded-[2.5rem] border border-white/5 flex flex-col overflow-hidden shadow-2xl relative ${activeTab === 'menu' ? 'hidden lg:flex' : 'flex'}`}>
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
                settings={settings}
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

            {variantSelectionItem && (
                <VariantSelectionModal
                    item={variantSelectionItem}
                    onClose={() => setVariantSelectionItem(null)}
                    onSelect={(variant) => variantSelectionItem && addToCart(variantSelectionItem, variant)}
                    cart={cart}
                />
            )}
        </div>
    );
}

