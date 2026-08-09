import { useState } from 'react';
import { db } from '../../firebase';
import {
    X,
    User,
    Phone,
    MessageCircle,
    Utensils,
    ShoppingBag,
    Bike,
    MapPin,
    Ticket,
    CookingPot,
    Store,
    Globe,
    Receipt,
    Clock,
    BookOpen,
    CreditCard,
    CheckCircle2,
    DollarSign,
    ShieldCheck,
    Truck,
    CheckCheck,
    XCircle,
    History as HistoryIcon
} from 'lucide-react';
import { doc, serverTimestamp, arrayUnion, increment, collection, writeBatch, updateDoc } from 'firebase/firestore';

import ConfirmationModal from '../ui/ConfirmationModal';
import { useAuth } from '../../context/AuthContext';
import { useConfig } from '../../context/ConfigContext';
import { useThermalPrint } from '../../hooks/useThermalPrint';
import { useMenuStore } from '../../store/useMenuStore';
import { syncOrderWithTaxAuthority } from '../../services/taxSync';
import { useKeyboardShortcuts } from '../../hooks/useKeyboardShortcuts';
import OrderReceipts from './OrderReceipts';
import { OrderEditHistoryModal } from './OrderEditHistoryModal';
import { groupSubItems } from '../../utils/orderUtils';
import { useLocalServerStore } from '../../store/useLocalServerStore';
import { usePlan } from '../../context/PlanContext';


interface OrderDetailsModalProps {
    order: any;
    onClose: () => void;
    canAddDiscount?: boolean;
}

export default function OrderDetailsModal({ order: initialOrder, onClose, canAddDiscount: propCanAddDiscount }: OrderDetailsModalProps) {
    const { user, role, name, canAddDiscount: authCanAddDiscount, permissions } = useAuth();
    const { plan } = usePlan();
    const isRestaurant = !plan?.businessType || plan?.businessType.toLowerCase() === 'restaurant';
    const canAddDiscount = propCanAddDiscount ?? authCanAddDiscount;
    const { features, settings, receiptSettings } = useConfig();
    const [order, setOrder] = useState(initialOrder);
    if (!order) return null;
    const { printOrder, activePrintType, isPrinting } = useThermalPrint();
    const [isUpdatingPayment, setIsUpdatingPayment] = useState(false);
    const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
    const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);

    const handleCompleteOrder = async () => {
        if (isUpdatingStatus || order.status === 'completed') return;

        setIsUpdatingStatus(true);
        const prevStatus = order.status;

        const timelineEntry = {
            action: 'status_change',
            value: 'completed',
            at: new Date().toISOString(),
            user: {
                uid: user?.uid || 'unknown',
                name: name || user?.displayName || user?.email?.split('@')[0] || 'Staff',
                email: user?.email || '',
                role: role || 'unknown'
            },
            note: 'Completed via Order Details Modal'
        };

        const updateData = {
            status: 'completed',
            updatedAt: new Date().toISOString(),
            timeline: [...(order.timeline || []), timelineEntry]
        };

        // Optimistically update UI state
        setOrder((prev: any) => ({
            ...prev,
            status: 'completed',
            timeline: [...(prev.timeline || []), timelineEntry]
        }));

        try {
            let updateOrderInCloud = true;

            // --- SQLITE LOCAL UPDATE ---
            if (isSqliteLocalEnabled) {
                try {
                    const { sqliteService } = await import('../../services/sqliteService');
                    await sqliteService.initialize();

                    await sqliteService.run(
                        'INSERT INTO orders (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [id, JSON.stringify({ ...order, ...updateData }), new Date().toISOString(), 'pending']
                    );
                    updateOrderInCloud = false;
                } catch (err: any) {
                    console.error("[OrderModal] SQLite status update failed:", err);
                    throw new Error(`Local SQLite update failed: ${err.message}`);
                }
            }

            // --- MONGO LOCAL UPDATE ---
            if (isMongoLocalEnabled) {
                try {
                    const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                    if (isTauri) {
                        const { mongoService } = await import('../../services/mongoService');
                        await mongoService.updateOne('orders', { id }, { ...order, ...updateData }, true);
                    } else {
                        let activeIp = mongoIp || localServerIp || '127.0.0.1';
                        let targetIp = (activeIp === 'localhost' || activeIp === '127.0.0.1') ? '127.0.0.1' : activeIp;

                        const response = await fetch(`http://${targetIp}:3001/api/orders`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ ...order, ...updateData })
                        });

                        if (!response.ok) {
                            const errData = await response.json().catch(() => ({}));
                            throw new Error(errData.message || `Server returned ${response.status}`);
                        }
                    }
                    updateOrderInCloud = false;
                } catch (err: any) {
                    console.error("[OrderModal] Mongo status update failed:", err);
                    throw new Error(`Local server status update failed: ${err.message}`);
                }
            }
            // --- LOCAL-FIRST MODE: Try local server first ---
            else if (isLocalFirst && isServerOnline && localServerIp) {
                try {
                    const finalIp = (localServerIp === 'localhost' || localServerIp === '127.0.0.1') ? '127.0.0.1' : localServerIp;
                    const response = await fetch(`http://${finalIp}:3001/api/orders`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ ...order, ...updateData })
                    });
                    if (response.ok) {
                        updateOrderInCloud = false;
                    }
                } catch (err) {
                    console.warn("[OrderModal] Local-first status update failed, falling back to Firebase...", err);
                }
            }

            // --- CLOUD FIRESTORE UPDATE ---
            if (updateOrderInCloud) {
                const orderRef = doc(db, 'orders', id);
                await updateDoc(orderRef, {
                    status: 'completed',
                    updatedAt: serverTimestamp(),
                    timeline: arrayUnion(timelineEntry)
                });
            }

            setFeedbackModal({
                isOpen: true,
                title: 'Success',
                message: `Order status has been updated to Completed.`,
                variant: 'primary',
                onConfirm: () => setFeedbackModal(prev => ({ ...prev, isOpen: false }))
            });
        } catch (error: any) {
            // Revert state on failure
            setOrder((prev: any) => ({
                ...prev,
                status: prevStatus,
                timeline: prev.timeline.slice(0, -1)
            }));
            console.error("Error completing order:", error);
            setFeedbackModal({
                isOpen: true,
                title: 'Update Failed',
                message: `Failed to update status. Details: ${error.message || 'Unknown'}.`,
                variant: 'danger',
                onConfirm: () => setFeedbackModal(prev => ({ ...prev, isOpen: false }))
            });
        } finally {
            setIsUpdatingStatus(false);
        }
    };

    const [isSyncingTax, setIsSyncingTax] = useState(false);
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
    const branches = useMenuStore(state => state.branches);

    const { isLocalFirst: storeIsLocalFirst, isServerOnline, localServerIp, isMongoLocalEnabled: storeIsMongoLocalEnabled, mongoIp, isSqliteLocalEnabled: storeIsSqliteLocalEnabled } = useLocalServerStore();
    const isLocalFirst = features.localServer && storeIsLocalFirst;
    const isMongoLocalEnabled = features.localServer && storeIsMongoLocalEnabled;
    const isSqliteLocalEnabled = features.localServer && storeIsSqliteLocalEnabled;

    const branchName = order.branchId === 'all'
        ? 'Global'
        : (branches.find(b => b.id === order.branchId)?.name || order.branchId || 'Main Branch');

    const handleSyncTax = async () => {
        if (!settings?.taxConfig || settings.taxConfig.authority === 'NONE' || isSyncingTax) return;

        // Permission Check
        const hasPermission = permissions?.includes('tax-management');
        if (!hasPermission) {
            setFeedbackModal({
                isOpen: true,
                title: 'Permission Denied',
                message: 'You do not have the required permissions for Tax Management to sync this order with authorities.',
                variant: 'danger',
                onConfirm: () => setFeedbackModal(prev => ({ ...prev, isOpen: false }))
            });
            return;
        }

        setIsSyncingTax(true);
        try {
            const result = await syncOrderWithTaxAuthority(order, settings.taxConfig);
            if (result.success) {
                // Update local state to reflect sync
                setOrder((prev: any) => ({
                    ...prev,
                    taxSyncStatus: 'synced',
                    taxRegistration: {
                        authority: settings.taxConfig?.authority,
                        posId: settings.taxConfig?.posId,
                        irn: result.irn,
                        qrData: result.qrData,
                        syncedAt: new Date().toISOString()
                    }
                }));

                setFeedbackModal({
                    isOpen: true,
                    title: 'Sync Successful',
                    message: `Order #${order.orderNumber} has been successfully synced with ${settings.taxConfig.authority}. IRN: ${result.irn}`,
                    variant: 'primary',
                    onConfirm: () => setFeedbackModal(prev => ({ ...prev, isOpen: false }))
                });
            } else {
                setFeedbackModal({
                    isOpen: true,
                    title: 'Sync Failed',
                    message: `The tax authority rejected the sync request. Error: ${result.error}`,
                    variant: 'danger',
                    onConfirm: () => setFeedbackModal(prev => ({ ...prev, isOpen: false }))
                });
            }
        } catch (err: any) {
            setFeedbackModal({
                isOpen: true,
                title: 'System Error',
                message: `An unexpected error occurred while syncing: ${err.message}`,
                variant: 'danger',
                onConfirm: () => setFeedbackModal(prev => ({ ...prev, isOpen: false }))
            });
        } finally {
            setIsSyncingTax(false);
        }
    };

    const {
        id,
        contactInfo,
        items,
        deliveryMethod,
        shippingAddress,
        kitchenInstructions,
        deliveryInstructions,
        instructions, // Legacy field
        status,
        subtotal,
        discount,
        appliedCoupon,
        deliveryFee,
        tax,
        total,
        createdAt,
        timeline,
        paymentStatus,
        packagingCharges,
        paymentMethod,
        paymentSplits,
        sessionStartDate,
        riderName,
        riderRole
    } = order;

    let orderDate = new Date();
    if (createdAt) {
        if (createdAt.seconds) {
            orderDate = new Date(createdAt.seconds * 1000);
        } else if (typeof createdAt.toDate === 'function') {
            orderDate = createdAt.toDate();
        } else {
            orderDate = new Date(createdAt);
        }
    }
    const sessionDate = sessionStartDate?.seconds ? new Date(sessionStartDate.seconds * 1000) : (sessionStartDate?.toDate ? sessionStartDate.toDate() : null);

    // Removed local groupSubItems as it's now imported from utils/orderUtils


    const handlePrint = (type: 'customer' | 'kot' | 'all') => {
        printOrder(order, type);
    };

    const handleTogglePayment = async () => {
        // Toggle allowed for cash/online OR ledger orders if they have a UID
        const canToggle = paymentMethod !== 'ledger' || order.uid;
        if (isUpdatingPayment || !canToggle) return;

        const newStatus = paymentStatus === 'paid' ? 'unpaid' : 'paid';
        const prevStatus = paymentStatus;

        // 1. Optimistic Update (Immediate Feedback)
        setOrder((prev: any) => ({ ...prev, paymentStatus: newStatus }));
        setIsUpdatingPayment(true);

        try {
            const orderRef = doc(db, 'orders', id);
            const batch = writeBatch(db);
            let updateOrderInCloud = true;

            const staffInfo = {
                uid: user?.uid || 'unknown',
                name: name || user?.displayName || user?.email?.split('@')[0] || 'Staff',
                at: new Date()
            };

            const timelineEntry = {
                action: 'payment_status_change',
                value: newStatus,
                at: new Date(),
                user: {
                    uid: staffInfo.uid,
                    name: staffInfo.name,
                    email: user?.email || '',
                    role: role || 'unknown'
                }
            };

            const isPaid = newStatus === 'paid';

            // --- SQLITE MODE: Update order in local SQLite ---
            if (isSqliteLocalEnabled) {
                try {
                    const { sqliteService } = await import('../../services/sqliteService');
                    await sqliteService.initialize();

                    const currentTimeline = order.timeline || [];
                    const updatedTimeline = [...currentTimeline, timelineEntry];

                    const rows = await sqliteService.query('SELECT data FROM orders WHERE id = ?', [id]);
                    if (rows.length > 0) {
                        const orderData = typeof rows[0].data === 'string' ? JSON.parse(rows[0].data) : rows[0].data;
                        const updatedOrder = {
                            ...orderData,
                            paymentStatus: newStatus,
                            riderPaymentStatus: isPaid ? 'settled' : 'pending',
                            updatedAt: new Date().toISOString(),
                            timeline: updatedTimeline
                        };

                        await sqliteService.run(
                            'INSERT INTO orders (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                            [id, JSON.stringify(updatedOrder), new Date().toISOString(), 'pending']
                        );
                    }
                    updateOrderInCloud = false; // Local succeeded, skip Firebase entirely
                } catch (err: any) {
                    console.error("[OrderModal] SQLite payment update failed:", err);
                    throw new Error(`Local SQLite update failed: ${err.message}`);
                }
            }

            // --- MONGO MODE: Direct local server update (no Firebase fallback) ---
            if (isMongoLocalEnabled) {
                try {
                    const currentTimeline = order.timeline || [];
                    const updatedTimeline = [...currentTimeline, timelineEntry];
                    const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);

                    if (isTauri) {
                        const { mongoService } = await import('../../services/mongoService');
                        await mongoService.updateOne('orders', { id }, {
                            ...order,
                            paymentStatus: newStatus,
                            riderPaymentStatus: isPaid ? 'settled' : 'pending',
                            updatedAt: new Date().toISOString(),
                            timeline: updatedTimeline
                        }, true);
                    } else {
                        const browserHost = window.location.hostname;
                        const isLocalBrowser = browserHost === 'localhost' || browserHost === '127.0.0.1' || browserHost === '::1';
                        const actualMongoIp = mongoIp || localServerIp || '127.0.0.1';
                        const targetIp = isLocalBrowser ? '127.0.0.1' : ((actualMongoIp === 'localhost' || actualMongoIp === '127.0.0.1') ? '127.0.0.1' : actualMongoIp);

                        const controller = new AbortController();
                        const timeoutId = setTimeout(() => controller.abort(), 5000);

                        const response = await fetch(`http://${targetIp}:3001/api/orders/${id}`, {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                paymentStatus: newStatus,
                                riderPaymentStatus: isPaid ? 'settled' : 'pending',
                                updatedAt: new Date().toISOString(),
                                timeline: updatedTimeline
                            }),
                            signal: controller.signal
                        });
                        clearTimeout(timeoutId);

                        if (!response.ok) {
                            const errData = await response.json().catch(() => ({}));
                            throw new Error(errData.message || `Server returned ${response.status}`);
                        }
                    }
                    updateOrderInCloud = false; // Local succeeded, skip Firebase entirely
                } catch (err: any) {
                    console.error("[OrderModal] Mongo payment update failed:", err);
                    throw new Error(`Local server update failed: ${err.name === 'AbortError' ? 'Connection timed out' : err.message}. Check connection to ${mongoIp}.`);
                }
            }
            // --- LOCAL-FIRST MODE: Try local, fallback to Firebase ---
            else if (isLocalFirst && isServerOnline && localServerIp) {
                try {
                    const finalIp = (localServerIp === 'localhost' || localServerIp === '127.0.0.1') ? '127.0.0.1' : localServerIp;
                    const currentTimeline = order.timeline || [];
                    const updatedTimeline = [...currentTimeline, timelineEntry];

                    const controller = new AbortController();
                    const timeoutId = setTimeout(() => controller.abort(), 5000);

                    const response = await fetch(`http://${finalIp}:3001/api/orders/${id}`, {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            paymentStatus: newStatus,
                            riderPaymentStatus: isPaid ? 'settled' : 'pending',
                            updatedAt: new Date().toISOString(),
                            timeline: updatedTimeline
                        }),
                        signal: controller.signal
                    });
                    clearTimeout(timeoutId);

                    if (response.ok) {
                        updateOrderInCloud = false;
                    } else {
                        throw new Error("Local Patch Failed");
                    }
                } catch (err) {
                    console.warn("[OrderModal] Local-first update failed, falling back to Firebase...", err);
                }
            }

            // 2. Add Order status update to batch if needed
            if (updateOrderInCloud) {
                batch.update(orderRef, {
                    paymentStatus: newStatus,
                    riderPaymentStatus: isPaid ? 'settled' : 'pending',
                    updatedAt: serverTimestamp(),
                    timeline: arrayUnion(timelineEntry)
                });
            }

            const amount = Number(total || 0);
            const incrementAmount = isPaid ? amount : -amount;

            // 3. Ledger Update Logic (For Khata Orders)
            if (paymentMethod === 'ledger' && order.uid) {
                if (isSqliteLocalEnabled) {
                    try {
                        const { sqliteService } = await import('../../services/sqliteService');
                        await sqliteService.initialize();

                        const customerRows = await sqliteService.query('SELECT data FROM customers WHERE id = ?', [order.uid]);
                        if (customerRows.length > 0) {
                            const customerData = typeof customerRows[0].data === 'string' ? JSON.parse(customerRows[0].data) : customerRows[0].data;
                            const currentLedger = customerData.ledgerBalance || 0;
                            customerData.ledgerBalance = Number(currentLedger) - Number(incrementAmount);
                            customerData.updatedAt = new Date().toISOString();

                            await sqliteService.run(
                                'INSERT INTO customers (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                                [order.uid, JSON.stringify(customerData), customerData.updatedAt, 'pending']
                            );
                        }
                    } catch (custErr) {
                        console.error("[OrderModal] SQLite customer ledger update failed:", custErr);
                    }
                } else if (!isMongoLocalEnabled) {
                    const userRef = doc(db, 'users', order.uid);
                    batch.update(userRef, {
                        ledgerBalance: increment(isPaid ? -amount : amount)
                    });
                }
            }

            // 4. Wallet Allocation & Handover Logic
            if (user?.email) {
                let targetAdminEmail = user.email.toLowerCase();

                if (!isPaid) {
                    const lastPaidEntry = [...(order.timeline || [])]
                        .reverse()
                        .find((t: any) => t.action === 'payment_status_change' && t.value === 'paid');

                    if (lastPaidEntry?.user?.email) {
                        targetAdminEmail = lastPaidEntry.user.email.toLowerCase();
                    }
                }

                // --- SQLITE WALLET LOGIC ---
                if (isSqliteLocalEnabled) {
                    try {
                        const { sqliteService } = await import('../../services/sqliteService');
                        await sqliteService.initialize();

                        // Admin Wallet
                        const adminEmailKey = targetAdminEmail.toLowerCase().trim();
                        const adminRows = await sqliteService.query('SELECT data FROM admins WHERE id = ?', [adminEmailKey]);
                        if (adminRows.length > 0) {
                            const adminData = typeof adminRows[0].data === 'string' ? JSON.parse(adminRows[0].data) : adminRows[0].data;
                            const currentBalance = adminData.walletBalance || 0;
                            adminData.walletBalance = Number(currentBalance) + Number(incrementAmount);
                            adminData.updatedAt = new Date().toISOString();

                            await sqliteService.run(
                                'INSERT INTO admins (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                                [adminEmailKey, JSON.stringify(adminData), adminData.updatedAt, 'pending']
                            );
                        }

                        // Rider Wallet Handover
                        if (order.riderId && order.riderId.toLowerCase() !== targetAdminEmail) {
                            const riderEmailKey = order.riderId.toLowerCase().trim();
                            const riderRows = await sqliteService.query('SELECT data FROM admins WHERE id = ?', [riderEmailKey]);
                            if (riderRows.length > 0) {
                                const riderData = typeof riderRows[0].data === 'string' ? JSON.parse(riderRows[0].data) : riderRows[0].data;
                                const currentBalance = riderData.walletBalance || 0;
                                riderData.walletBalance = Number(currentBalance) - Number(incrementAmount);
                                riderData.updatedAt = new Date().toISOString();

                                await sqliteService.run(
                                    'INSERT INTO admins (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                                    [riderEmailKey, JSON.stringify(riderData), riderData.updatedAt, 'pending']
                                );
                            }
                        }
                    } catch (err) {
                        console.error('Local SQLite wallet update failed:', err);
                    }
                }

                // --- HYBRID WALLET LOGIC ---
                if (isMongoLocalEnabled) {
                    try {
                        const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                        if (isTauri) {
                            const { mongoService } = await import('../../services/mongoService');
                            
                            // Admin Wallet
                            const staffList = await mongoService.find('admins', { email: targetAdminEmail.toLowerCase() }).catch(() => []);
                            const staffObj = staffList.length > 0 ? staffList[0] : null;
                            const newBalance = Number(staffObj?.walletBalance || 0) + Number(incrementAmount);
                            if (staffObj) {
                                await mongoService.updateOne('admins', { email: targetAdminEmail.toLowerCase() }, { ...staffObj, walletBalance: newBalance, updatedAt: new Date().toISOString() }, true);
                            }
                            const walletLogId = `log_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                            await mongoService.updateOne('walletlogs', { id: walletLogId }, {
                                id: walletLogId,
                                staffId: targetAdminEmail.toLowerCase(),
                                type: isPaid ? 'order_collection' : 'reversal',
                                amount: incrementAmount,
                                orderId: id,
                                orderNumber: order.orderNumber,
                                timestamp: new Date().toISOString(),
                                note: isPaid ? `Payment received for order #${order.orderNumber}` : `Reversal of order #${order.orderNumber}`,
                                performedBy: { uid: staffInfo.uid, name: staffInfo.name }
                            }, true);

                            // Rider Wallet Handover
                            if (order.riderId && order.riderId.toLowerCase() !== targetAdminEmail) {
                                const riderEmail = order.riderId.toLowerCase();
                                const riderList = await mongoService.find('admins', { email: riderEmail }).catch(() => []);
                                const riderObj = riderList.length > 0 ? riderList[0] : null;
                                const newRiderBal = Number(riderObj?.walletBalance || 0) - Number(incrementAmount);
                                if (riderObj) {
                                    await mongoService.updateOne('admins', { email: riderEmail }, { ...riderObj, walletBalance: newRiderBal, updatedAt: new Date().toISOString() }, true);
                                }
                                const riderLogId = `log_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                                await mongoService.updateOne('walletlogs', { id: riderLogId }, {
                                    id: riderLogId,
                                    staffId: riderEmail,
                                    type: isPaid ? 'order_collection' : 'reversal',
                                    amount: -incrementAmount,
                                    orderId: id,
                                    orderNumber: order.orderNumber,
                                    timestamp: new Date().toISOString(),
                                    note: isPaid ? `Handover from order #${order.orderNumber}` : `Reversal of order #${order.orderNumber}`,
                                    performedBy: { uid: staffInfo.uid, name: staffInfo.name }
                                }, true);
                            }
                        } else {
                            const walletBrowserHost = window.location.hostname;
                            const isLocalWallet = walletBrowserHost === 'localhost' || walletBrowserHost === '127.0.0.1' || walletBrowserHost === '::1';
                            const actualMongoIp = mongoIp || localServerIp || '127.0.0.1';
                            const walletTargetIp = isLocalWallet ? '127.0.0.1' : ((actualMongoIp === 'localhost' || actualMongoIp === '127.0.0.1') ? '127.0.0.1' : actualMongoIp);
                            const baseUrl = `http://${walletTargetIp}:3001`;

                            // Admin Wallet
                            await fetch(`${baseUrl}/api/admins/${targetAdminEmail}`, {
                                method: 'PATCH',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ walletBalanceIncrement: incrementAmount })
                            });
                            await fetch(`${baseUrl}/api/wallet_logs`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                    staffId: targetAdminEmail,
                                    type: isPaid ? 'order_collection' : 'reversal',
                                    amount: incrementAmount,
                                    orderId: id,
                                    orderNumber: order.orderNumber,
                                    timestamp: new Date().toISOString(),
                                    note: isPaid ? `Payment received for order #${order.orderNumber}` : `Reversal of order #${order.orderNumber}`,
                                    performedBy: { uid: staffInfo.uid, name: staffInfo.name }
                                })
                            });

                            // Rider Wallet Handover
                            if (order.riderId && order.riderId.toLowerCase() !== targetAdminEmail) {
                                await fetch(`${baseUrl}/api/admins/${order.riderId.toLowerCase()}`, {
                                    method: 'PATCH',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ walletBalanceIncrement: -incrementAmount })
                                });
                                await fetch(`${baseUrl}/api/wallet_logs`, {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({
                                        staffId: order.riderId.toLowerCase(),
                                        type: isPaid ? 'order_collection' : 'reversal',
                                        amount: -incrementAmount,
                                        orderId: id,
                                        orderNumber: order.orderNumber,
                                        timestamp: new Date().toISOString(),
                                        note: isPaid ? `Handover from order #${order.orderNumber}` : `Reversal of order #${order.orderNumber}`,
                                        performedBy: { uid: staffInfo.uid, name: staffInfo.name }
                                    })
                                });
                            }
                        }
                    } catch (err) {
                        console.error('Local wallet update failed:', err);
                    }
                }

                if (updateOrderInCloud) {
                    const adminRef = doc(db, 'admins', targetAdminEmail);
                    batch.update(adminRef, {
                        walletBalance: increment(incrementAmount)
                    });

                    // Clear Staff/Rider debt automatically (Handover Logic)
                    if (order.riderId && order.riderId.toLowerCase() !== targetAdminEmail) {
                        const riderRef = doc(db, 'admins', order.riderId.toLowerCase());
                        batch.update(riderRef, {
                            walletBalance: increment(-incrementAmount)
                        });

                        // LOG RIDER DEBT CLEARANCE
                        const riderLogRef = doc(collection(db, 'wallet_logs'));
                        batch.set(riderLogRef, {
                            staffId: order.riderId.toLowerCase(),
                            type: isPaid ? 'order_collection' : 'reversal',
                            amount: -incrementAmount,
                            orderId: id,
                            orderNumber: order.orderNumber,
                            timestamp: serverTimestamp(),
                            note: isPaid ? `Handover from order #${order.orderNumber}` : `Reversal of order #${order.orderNumber}`,
                            performedBy: { uid: staffInfo.uid, name: staffInfo.name }
                        });
                    }

                    // LOG ADMIN WALLET UPDATE
                    const adminLogRef = doc(collection(db, 'wallet_logs'));
                    batch.set(adminLogRef, {
                        staffId: targetAdminEmail,
                        type: isPaid ? 'order_collection' : 'reversal',
                        amount: incrementAmount,
                        orderId: id,
                        orderNumber: order.orderNumber,
                        timestamp: serverTimestamp(),
                        note: isPaid ? `Payment received for order #${order.orderNumber}` : `Reversal of order #${order.orderNumber}`,
                        performedBy: { uid: staffInfo.uid, name: staffInfo.name }
                    });
                }
            }

            // 5. Commit all cloud updates in ONE network request
            if (updateOrderInCloud) {
                await batch.commit();
            }

            // 6. Sync history locally
            setOrder((prev: any) => ({
                ...prev,
                paymentStatus: newStatus,
                timeline: [...(prev.timeline || []), timelineEntry]
            }));

        } catch (error) {
            // 6. Revert on failure
            setOrder((prev: any) => ({ ...prev, paymentStatus: prevStatus }));
            console.error("Error updating payment status:", error);
            setFeedbackModal({
                isOpen: true,
                title: 'Sync Failed',
                message: `Failed to update payment status locally and across the network. Details: ${error instanceof Error ? error.message : 'Unknown'}. Please check your connection.`,
                variant: 'danger',
                onConfirm: () => setFeedbackModal(prev => ({ ...prev, isOpen: false }))
            });
        } finally {
            setIsUpdatingPayment(false);
        }
    };

    useKeyboardShortcuts({
        'escape': () => {
            if (feedbackModal.isOpen) {
                setFeedbackModal(prev => ({ ...prev, isOpen: false }));
            } else if (isHistoryModalOpen) {
                setIsHistoryModalOpen(false);
            } else {
                onClose();
            }
        },
        'ctrl+p': () => handlePrint('customer'),
        'ctrl+k': () => handlePrint('kot')
    });

    return (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 print:block print:p-0" onClick={(e) => e.stopPropagation()}>
            {/* Print Friendly Component - Only render when actively printing to avoid duplication */}
            {isPrinting && <OrderReceipts order={order} settings={settings} receiptSettings={receiptSettings} printType={activePrintType} />}

            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm no-print" onClick={onClose}></div>

            <div className="relative bg-surface border border-border-subtle w-full max-w-2xl rounded-2xl md:rounded-3xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200 no-print flex flex-col max-h-[90vh]">
                {/* Header */}
                <div className="p-5 md:p-6 border-b border-border-subtle flex justify-between items-start bg-surface-light shrink-0">
                    <div className="flex-1 pr-4">
                        <h2 className="text-lg md:text-xl font-black text-text-main flex flex-wrap items-center gap-2 uppercase tracking-tighter">
                            Order #{order.orderNumber ? order.orderNumber.toString().padStart(3, '0') : id.slice(-6).toUpperCase()}
                            <span className={`text-[9px] px-2 py-0.5 rounded-lg border border-border-subtle text-text-muted uppercase font-black tracking-widest bg-surface-lighter mt-1`}>
                                {status}
                            </span>
                            {paymentMethod === 'ledger' && (
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-[10px] font-black uppercase tracking-widest shadow-lg shadow-indigo-500/10 mt-1">
                                    <BookOpen size={12} />
                                    Khata Order
                                </span>
                            )}
                            {paymentMethod === 'split' && (
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[10px] font-black uppercase tracking-widest shadow-lg shadow-emerald-500/10 mt-1">
                                    <CreditCard size={12} />
                                    Split Settlement
                                </span>
                            )}
                            <div className="flex items-center mt-1">
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-primary/10 border border-primary/20 text-primary text-[10px] font-black uppercase tracking-widest">
                                    {order.branchId === 'all' ? <Globe size={12} /> : <Store size={12} />}
                                    {branchName}
                                </span>
                            </div>
                        </h2>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-2">
                            {order.invoiceNumber && (
                                <span className="text-[10px] md:text-xs font-mono font-black text-primary/90 bg-primary/10 px-2 py-0.5 rounded-lg border border-primary/20">
                                    INV: {order.invoiceNumber}
                                </span>
                            )}
                            <p className="text-text-muted text-[10px] md:text-xs font-medium">
                                {new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(orderDate)}
                            </p>
                            {sessionDate && (
                                <span className="text-[9px] font-black text-primary uppercase tracking-widest border-l border-border-subtle pl-2 flex items-center gap-1">
                                    <Clock size={10} className="mb-0.5" />
                                    Session: {new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(sessionDate)}
                                </span>
                            )}
                        </div>
                    </div>
                    <button onClick={onClose} className="size-10 flex shrink-0 items-center justify-center hover:bg-surface-lighter rounded-full text-text-muted hover:text-text-main transition-colors cursor-pointer">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="p-5 md:p-8 overflow-y-auto no-scrollbar">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8">
                        {/* Left Column: Customer & Shipping */}
                        <div className="space-y-6">
                            <section>
                                <h3 className="text-[10px] font-black text-primary uppercase tracking-widest mb-3 flex items-center gap-2">
                                    <span className="size-1 bg-primary rounded-full"></span>
                                    Customer Details
                                </h3>
                                <div className="bg-surface-light rounded-2xl p-4 border border-border-subtle space-y-3">
                                    <div className="flex items-center gap-3">
                                        <User className="text-text-muted w-4 h-4" />
                                        <span className="text-xs md:text-sm text-text-main font-black uppercase tracking-tight">{contactInfo?.fullName || 'Guest Customer'}</span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <Phone className="text-text-muted w-4 h-4" />
                                        <span className="text-xs md:text-sm text-text-muted font-bold tracking-widest">{contactInfo?.phoneNumber || 'N/A'}</span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <MessageCircle className="text-text-muted w-4 h-4" />
                                        <span className="text-xs md:text-sm text-text-muted font-bold tracking-widest">{contactInfo?.whatsappNumber || 'N/A'}</span>
                                    </div>
                                </div>
                            </section>

                            <section>
                                <h3 className="text-[10px] font-black text-text-muted uppercase tracking-widest mb-3 flex items-center gap-2">
                                    <span className="size-1 bg-text-muted rounded-full"></span>
                                    Fulfillment info
                                </h3>
                                <div className="bg-surface-light rounded-2xl p-4 border border-border-subtle space-y-3">
                                    <div className="flex items-center gap-3">
                                        {deliveryMethod === 'delivery' ? <Bike className="text-text-muted w-4 h-4" /> :
                                            deliveryMethod === 'dine_in' ? <Utensils className="text-text-muted w-4 h-4" /> :
                                                <ShoppingBag className="text-text-muted w-4 h-4" />}
                                        <span className="text-xs md:text-sm text-text-main font-black uppercase tracking-widest">
                                            {deliveryMethod === 'dine_in' ? 'Dine In' : deliveryMethod}
                                        </span>
                                    </div>
                                    {deliveryMethod === 'delivery' && (
                                        <div className="flex items-start gap-3">
                                            <MapPin className="text-text-muted w-4 h-4 mt-0.5" />
                                            <span className="text-xs md:text-sm text-text-muted font-medium leading-relaxed uppercase tracking-tight">{shippingAddress}</span>
                                        </div>
                                    )}
                                    {deliveryMethod === 'dine_in' && order.tableNumber && (
                                        <div className="flex items-start gap-3">
                                            <Utensils className="text-primary w-4 h-4 mt-0.5" />
                                            <span className="text-xs md:text-sm text-primary font-black tracking-widest uppercase italic">Table: {order.tableNumber}</span>
                                        </div>
                                    )}
                                    {deliveryInstructions && (
                                        <div className="mt-3 pt-3 border-t border-border-subtle">
                                            <p className="text-[8px] text-text-muted uppercase font-black tracking-widest mb-1">Logistics Note:</p>
                                            <p className="text-xs text-text-body italic bg-surface-lighter p-3 rounded-xl border border-border-subtle">"{deliveryInstructions}"</p>
                                        </div>
                                    )}
                                </div>
                            </section>

                            {/* Coupon Details Section */}
                            {appliedCoupon && (
                                <section>
                                    <h3 className="text-[10px] font-black text-green-500 uppercase tracking-widest mb-3 flex items-center gap-2">
                                        <span className="size-1 bg-green-500 rounded-full"></span>
                                        Promo Protocol
                                    </h3>
                                    <div className="bg-green-500/5 rounded-2xl p-4 border border-green-500/10 space-y-3">
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-3">
                                                <Ticket className="text-green-500 w-4 h-4" />
                                                <span className="text-xs md:text-sm text-text-main font-black uppercase tracking-widest">{appliedCoupon.code}</span>
                                            </div>
                                            {discount > 0 && <span className="text-xs md:text-sm text-green-500 font-black">-{discount.toFixed(0)}</span>}
                                        </div>
                                        {appliedCoupon.freeItems && appliedCoupon.freeItems.length > 0 && (
                                            <div className="pt-2 border-t border-border-subtle space-y-2">
                                                <p className="text-[8px] text-text-muted uppercase font-black tracking-widest">Complimentary Assets:</p>
                                                {appliedCoupon.freeItems.map((gift: any, gIdx: number) => (
                                                    <div key={gIdx} className="flex items-center gap-3 bg-surface-lighter p-2 rounded-xl border border-border-subtle">
                                                        <div className="size-8 rounded-lg border border-border-subtle overflow-hidden bg-surface">
                                                            <img src={gift.imageUrl} alt={gift.title} className="w-full h-full object-cover" />
                                                        </div>
                                                        <span className="text-[10px] text-text-main font-black uppercase tracking-tight">{gift.title}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </section>
                            )}

                            {/* Kitchen Instructions Section */}
                            {(kitchenInstructions || instructions) && (
                                <section>
                                    <h3 className="text-[10px] font-black text-orange-500 uppercase tracking-widest mb-3 flex items-center gap-2">
                                        <span className="size-1 bg-orange-500 rounded-full"></span>
                                        Kitchen Directives
                                    </h3>
                                    <div className="bg-orange-500/10 rounded-2xl p-4 border border-orange-500/20">
                                        <div className="flex items-start gap-3">
                                            <Utensils className="text-orange-500 w-4 h-4 mt-0.5" />
                                            <p className="text-xs text-text-body italic leading-relaxed uppercase tracking-tight font-black">"{kitchenInstructions || instructions}"</p>
                                        </div>
                                    </div>
                                </section>
                            )}

                            {/* Settlement Details */}
                            <section>
                                <h3 className="text-[10px] font-black text-text-muted uppercase tracking-widest mb-3 flex items-center gap-2">
                                    <span className="size-1 bg-text-muted rounded-full"></span>
                                    Settlement Protocol
                                </h3>
                                <div className="bg-surface-light rounded-2xl p-4 border border-border-subtle space-y-4">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-3">
                                            <div className={`size-8 rounded-lg flex items-center justify-center bg-surface border border-border-subtle ${order.paymentMethod === 'card' ? 'text-orange-500' : order.paymentMethod === 'ledger' ? 'text-blue-500' : order.paymentMethod === 'split' ? 'text-emerald-500' : 'text-green-500'}`}>
                                                {order.paymentMethod === 'card' ? <CreditCard size={16} /> : order.paymentMethod === 'ledger' ? <BookOpen size={16} /> : order.paymentMethod === 'split' ? <CheckCircle2 size={16} /> : <DollarSign size={16} />}
                                            </div>
                                            <div>
                                                <p className="text-[7px] text-text-muted font-black uppercase tracking-widest leading-none mb-1">Method</p>
                                                <p className="text-xs font-black text-text-main uppercase tracking-tight">
                                                    {order.paymentMethod === 'card' ? 'Online Payment' : order.paymentMethod === 'ledger' ? 'Khata (Ledger)' : order.paymentMethod === 'split' ? 'Split Settlement' : 'Cash Payment'}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-[7px] text-text-muted font-black uppercase tracking-widest leading-none mb-1">Status</p>
                                            <span className={`text-[10px] font-black uppercase tracking-widest ${paymentStatus === 'paid' ? 'text-green-500' : (paymentStatus === 'partial_ledger' ? 'text-blue-500' : 'text-orange-500')}`}>
                                                {order.paymentMethod === 'ledger' || paymentStatus === 'ledger'
                                                    ? (paymentStatus === 'paid' ? 'Paid (Khata)' : 'Unpaid (Khata)')
                                                    : (paymentStatus === 'paid' ? 'Paid' : (paymentStatus === 'partial_ledger' ? 'Partial (Ledger)' : 'Unpaid'))}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Split Breakdown */}
                                    {paymentMethod === 'split' && paymentSplits && (
                                        <div className="pt-3 border-t border-border-subtle grid grid-cols-3 gap-2">
                                            <div className="bg-surface-lighter p-2 rounded-xl border border-border-subtle/50">
                                                <p className="text-[6px] text-text-muted font-black uppercase tracking-widest mb-1">Cash</p>
                                                <p className="text-[10px] font-black text-green-500 font-mono">{(paymentSplits.cash || 0).toLocaleString()}</p>
                                            </div>
                                            <div className="bg-surface-lighter p-2 rounded-xl border border-border-subtle/50">
                                                <p className="text-[6px] text-text-muted font-black uppercase tracking-widest mb-1">Online</p>
                                                <p className="text-[10px] font-black text-orange-500 font-mono">{(paymentSplits.card || 0).toLocaleString()}</p>
                                            </div>
                                            <div className="bg-surface-lighter p-2 rounded-xl border border-border-subtle/50">
                                                <p className="text-[6px] text-text-muted font-black uppercase tracking-widest mb-1">Khata</p>
                                                <p className="text-[10px] font-black text-blue-500 font-mono">{(paymentSplits.ledger || 0).toLocaleString()}</p>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </section>

                            {/* Tax Compliance (FBR/PRA) */}
                            {settings?.taxConfig?.authority && settings.taxConfig.authority !== 'NONE' && (
                                <section>
                                    <h3 className="text-[10px] font-black text-primary uppercase tracking-widest mb-3 flex items-center gap-2">
                                        <span className="size-1 bg-primary rounded-full"></span>
                                        Tax Compliance ( {settings.taxConfig.authority} )
                                    </h3>
                                    <div className="bg-surface-light rounded-2xl p-4 border border-border-subtle space-y-4">
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-3">
                                                <div className={`size-8 rounded-lg flex items-center justify-center bg-surface border border-border-subtle ${order.taxSyncStatus === 'synced' ? 'text-green-500' : 'text-orange-500'}`}>
                                                    <ShieldCheck size={16} />
                                                </div>
                                                <div>
                                                    <p className="text-[7px] text-text-muted font-black uppercase tracking-widest leading-none mb-1">Sync Status</p>
                                                    <p className={`text-xs font-black uppercase tracking-tight ${order.taxSyncStatus === 'synced' ? 'text-green-500' : 'text-orange-500'}`}>
                                                        {order.taxSyncStatus === 'synced' ? 'Synced' : (order.taxSyncStatus === 'failed' ? 'Sync Failed' : 'Pending Sync')}
                                                    </p>
                                                </div>
                                            </div>
                                            <button
                                                onClick={handleSyncTax}
                                                disabled={isSyncingTax || order.taxSyncStatus === 'synced'}
                                                className={`px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest border transition-all ${order.taxSyncStatus === 'synced' ? 'bg-green-500/10 border-green-500/20 text-green-500 opacity-50' : 'bg-primary/10 border-primary/20 text-primary hover:bg-primary text-black hover:border-transparent cursor-pointer'}`}
                                            >
                                                {isSyncingTax ? 'Syncing...' : (order.taxSyncStatus === 'synced' ? 'Synced' : 'Retry Sync')}
                                            </button>
                                        </div>
                                        <div className="pt-3 border-t border-border-subtle space-y-2">
                                            <div className="flex justify-between">
                                                <span className="text-[8px] text-text-muted font-black uppercase">IRN:</span>
                                                <span className="text-[9px] font-mono font-bold text-text-main">
                                                    {order.taxRegistration?.irn || (order.taxSyncStatus === 'synced' ? 'Pending Update...' : 'Sync Required')}
                                                </span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span className="text-[8px] text-text-muted font-black uppercase">POS ID:</span>
                                                <span className="text-[9px] font-mono font-bold text-text-main">
                                                    {order.taxRegistration?.posId || settings.taxConfig.posId || '---'}
                                                </span>
                                            </div>
                                        </div>
                                        {order.taxSyncError && (
                                            <div className="pt-2 px-3 py-2 bg-red-500/5 border border-red-500/10 rounded-xl text-[8px] text-red-500 font-medium">
                                                Error: {order.taxSyncError}
                                            </div>
                                        )}
                                    </div>
                                </section>
                            )}

                            {/* Staff Assignment */}
                            <section>
                                <h3 className="text-[10px] font-black text-indigo-500 uppercase tracking-widest mb-3 flex items-center gap-2">
                                    <span className="size-1 bg-indigo-500 rounded-full"></span>
                                    Assignment Protocol
                                </h3>
                                <div className="bg-surface-light rounded-2xl p-4 border border-border-subtle">
                                    {riderName ? (
                                        <div className="flex items-center gap-3">
                                            <div className="size-10 rounded-xl bg-indigo-500/10 flex items-center justify-center text-indigo-500 border border-indigo-500/20">
                                                <User size={18} />
                                            </div>
                                            <div>
                                                <p className="text-[7px] text-text-muted font-black uppercase tracking-widest leading-none mb-1">Assigned Staff</p>
                                                <div className="flex items-center gap-2">
                                                    <span className="text-sm font-black text-text-main uppercase tracking-tight">{riderName}</span>
                                                    <span className="text-[8px] font-black bg-indigo-500/20 text-indigo-400 px-1.5 py-0.5 rounded uppercase tracking-widest">{riderRole || 'Staff'}</span>
                                                </div>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="flex items-center gap-3 opacity-50">
                                            <div className="size-10 rounded-xl bg-surface-lighter flex items-center justify-center text-text-muted border border-border-subtle">
                                                <User size={18} className="opacity-30" />
                                            </div>
                                            <span className="text-xs font-black text-text-muted uppercase tracking-widest italic">Unassigned Units</span>
                                        </div>
                                    )}
                                </div>
                            </section>

                            {/* Operations Audit */}
                            {timeline && timeline.length > 0 && (
                                <section>
                                    <div className="flex items-center justify-between mb-3">
                                        <h3 className="text-[10px] font-black text-blue-500 uppercase tracking-widest flex items-center gap-2 mb-0">
                                            <span className="size-1 bg-blue-500 rounded-full"></span>
                                            Operations Audit
                                        </h3>
                                        <button 
                                            onClick={() => setIsHistoryModalOpen(true)}
                                            className="h-6 px-2.5 flex items-center gap-1.5 hover:bg-surface-lighter rounded-lg transition-colors cursor-pointer text-[9px] font-black uppercase tracking-wider border border-border-subtle bg-surface-light shadow-sm text-text-muted hover:text-primary"
                                        >
                                            <HistoryIcon className="w-3 h-3" />
                                            Edit History
                                        </button>
                                    </div>
                                    <div className="bg-surface-light rounded-2xl border border-border-subtle overflow-hidden">
                                        {timeline.map((entry: any, tIdx: number) => {
                                            const rawDate = entry.at || entry.timestamp || entry.timestampAt;
                                            
                                            let entryDate = null;
                                            if (rawDate) {
                                                if (rawDate.seconds) {
                                                    entryDate = new Date(rawDate.seconds * 1000);
                                                } else if (typeof rawDate.toDate === 'function') {
                                                    entryDate = rawDate.toDate();
                                                } else {
                                                    entryDate = new Date(rawDate);
                                                }
                                            }

                                            // Safety Check: Prevent crash on invalid date
                                            const isValidDate = entryDate instanceof Date && !isNaN(entryDate.getTime());

                                            const isFinal = tIdx === timeline.length - 1;
                                            return (
                                                <div key={tIdx} className={`p-4 flex items-start gap-4 ${!isFinal ? 'border-b border-border-subtle' : ''}`}>
                                                    <div className="flex flex-col items-center mt-1">
                                                        <div className={`size-6 rounded-lg border border-border-subtle flex items-center justify-center bg-surface text-blue-400 shadow-sm shadow-blue-500/10`}>
                                                            {entry.status === 'cooking' ? <CookingPot className="w-3.5 h-3.5" /> :
                                                                entry.status === 'ready' ? <CheckCircle2 className="w-3.5 h-3.5" /> :
                                                                    entry.status === 'out_for_delivery' ? <Truck className="w-3.5 h-3.5" /> :
                                                                        entry.status === 'completed' ? <CheckCheck className="w-3.5 h-3.5" /> :
                                                                            entry.status === 'cancelled' ? <XCircle className="w-3.5 h-3.5" /> :
                                                                                entry.status === 'pending' ? <Clock className="w-3.5 h-3.5" /> : <HistoryIcon className="w-3.5 h-3.5" />}
                                                        </div>
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex items-center justify-between gap-2">
                                                            <p className="text-[10px] text-text-main font-black uppercase tracking-tight">
                                                                {entry.action === 'payment_status_change' ? (
                                                                    <span className="flex items-center gap-1.5">
                                                                        Payment: <span className={entry.value === 'paid' ? 'text-green-500' : 'text-orange-500'}>{entry.value}</span>
                                                                    </span>
                                                                ) : entry.action === 'status_change' || entry.action === 'order_placed' || entry.action === 'order_updated' ? (
                                                                    <span className="flex items-center gap-1.5 text-blue-400">
                                                                        Status: <span>{entry.value || entry.status || entry.action?.split('_')[1] || entry.action}</span>
                                                                    </span>
                                                                ) : entry.action === 'item_ready_toggle' ? (
                                                                    <span className="flex items-center gap-1.5">
                                                                        <span className={entry.isReady ? 'text-green-500' : 'text-orange-500'}>
                                                                            {entry.isReady ? 'READY:' : 'RECALLED:'}
                                                                        </span>
                                                                        <span className="text-text-main truncate max-w-[120px] font-black">{entry.itemName}</span>
                                                                    </span>
                                                                ) : entry.action === 'section_finish' ? (
                                                                    <span className="flex items-center gap-1.5 text-emerald-500 font-bold italic tracking-wider">
                                                                        SECTION FINISHED
                                                                    </span>
                                                                ) : (
                                                                    entry.status || entry.value || entry.action?.replace(/_/g, ' ') || 'Record Update'
                                                                )}
                                                            </p>
                                                            <span className="text-[9px] text-text-muted font-bold uppercase tracking-widest">
                                                                {isValidDate
                                                                    ? new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }).format(entryDate)
                                                                    : 'Time N/A'}
                                                            </span>
                                                        </div>
                                                        <p className="text-[10px] text-text-muted font-medium">
                                                            Staff: <span className="text-text-muted/80 font-black uppercase tracking-tighter">{entry.user?.name || 'System'}</span>
                                                            {(entry.note || entry.message) && (
                                                                <span className="text-blue-400/60 italic ml-2 text-[9px]">
                                                                    ({entry.note || entry.message})
                                                                </span>
                                                            )}
                                                        </p>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </section>
                            )}


                        </div>

                        {/* Right Column: Order Items & Summary */}
                        <div className="space-y-6">
                                    <section>
                                        <h3 className="text-[11px] font-black text-text-muted uppercase tracking-widest mb-3">
                                            Assembly Manifest
                                        </h3>
                                        <div className="space-y-3">
                                            {items.map((item: any, idx: number) => {
                                                const mainVariant = item.selectedVariant?.label || item.variantLabel;
                                                const mainFlavor = item.selectedFlavor?.label || item.flavorLabel;

                                                return (
                                                    <div key={idx} className="flex flex-col gap-0.5 pb-2 border-b border-border-subtle/30 last:border-0 last:pb-0">
                                                        <div className="flex items-baseline gap-2">
                                                            <span className="text-[12px] font-black text-primary shrink-0 leading-none">
                                                                {item.isGift ? 'FREE' : `${item.quantity}x`}
                                                            </span>
                                                            <div className="min-w-0 flex-1">
                                                                <div className="flex items-center gap-2">
                                                                    <span className="text-[13px] text-text-main font-black uppercase tracking-tight truncate">{item.title}</span>
                                                                </div>

                                                                {(mainVariant || mainFlavor) && (
                                                                    <div className="flex flex-wrap gap-x-2 mt-0">
                                                                        {mainVariant && (
                                                                            <span className="text-[10px] font-bold text-primary mr-1">Size: {mainVariant}</span>
                                                                        )}
                                                                        {mainFlavor && (
                                                                            <span className="text-[10px] font-bold text-primary-light italic">({mainFlavor})</span>
                                                                        )}
                                                                    </div>
                                                                )}

                                                                 {/* [Bundled Sub-items, Fixed Items, Selections] */}
                                                                <div className="mt-1 space-y-0.5">
                                                                    {/* Sub Items (Bundles) */}
                                                                    {item.subItems && item.subItems.length > 0 && (
                                                                        <div className="flex flex-wrap gap-x-3 gap-y-1 pl-3 border-l-2 border-primary/20 bg-primary/[0.02] py-1 rounded-r-lg">
                                                                            {groupSubItems(item.subItems).map((si: any, sIdx: number) => (
                                                                                <div key={`sub-${sIdx}`} className="flex items-center gap-1.5 min-w-fit">
                                                                                    <span className="text-[10px] font-black text-primary/70">{si.quantity}x</span>
                                                                                    <div className="flex flex-col">
                                                                                        <span className="text-[10px] font-bold text-text-main/90 uppercase truncate max-w-[120px]">
                                                                                            {si.title}
                                                                                        </span>
                                                                                        {(si.variant || si.flavor) && (
                                                                                            <span className="text-[8px] font-medium text-primary/60 uppercase leading-tight -mt-0.5">
                                                                                                {si.variant}{si.variant && si.flavor ? ' • ' : ''}{si.flavor}
                                                                                            </span>
                                                                                        )}
                                                                                    </div>
                                                                                </div>
                                                                            ))}
                                                                        </div>
                                                                    )}

                                                                    {/* Deal Items (Fixed + Selections) Unified */}
                                                                    {((item.items && item.items.length > 0) || (item.selectedSelections && item.selectedSelections.length > 0)) && (
                                                                        <div className="flex flex-wrap gap-x-4 gap-y-2 pl-3 border-l-2 border-amber-500/20 bg-amber-500/[0.02] py-1.5 rounded-r-lg">
                                                                            {[
                                                                                ...(item.items?.filter((si: any, idx: number) => {
                                                                                    if (si.selectionType === 'category' || si.isFlavorDynamic) return false;
                                                                                    return !item.selectedSelections?.some((sel: any) => sel && sel.itemIndex === idx);
                                                                                }) || []),
                                                                                ...(item.selectedSelections || [])
                                                                            ].length > 0 && groupSubItems([
                                                                                ...(item.items?.filter((si: any, idx: number) => {
                                                                                    if (si.selectionType === 'category' || si.isFlavorDynamic) return false;
                                                                                    return !item.selectedSelections?.some((sel: any) => sel && sel.itemIndex === idx);
                                                                                }) || []),
                                                                                ...(item.selectedSelections || [])
                                                                            ]).map((si: any, siIdx: number) => (
                                                                                <div key={`deal-comp-${siIdx}`} className="flex flex-col min-w-fit">
                                                                                    <div className="flex items-center gap-1.5">
                                                                                        <span className="text-[10px] font-black text-amber-600/70">{si.quantity}x</span>
                                                                                        <span className="text-[10px] font-bold text-text-main/90 uppercase truncate max-w-[150px]">
                                                                                            {si.title}
                                                                                        </span>
                                                                                    </div>
                                                                                    {(si.variant || si.flavor) && (
                                                                                        <span className="text-[8px] font-medium text-amber-600/80 uppercase leading-none mt-0.5 pl-5">
                                                                                            {si.variant || ''}{si.variant && si.flavor ? ' / ' : ''}{si.flavor || ''}
                                                                                        </span>
                                                                                    )}
                                                                                </div>
                                                                            ))}
                                                                        </div>
                                                                    )}
                                                                </div>

                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </section>


                            <section className="bg-primary/5 rounded-2xl p-5 border border-primary/10">
                                <div className="space-y-3 mb-5">
                                    <div className="flex justify-between text-[10px] text-text-muted uppercase font-black tracking-widest">
                                        <span>Subtotal Yield</span>
                                        <span>{subtotal?.toFixed(0)}</span>
                                    </div>
                                    {discount > 0 && canAddDiscount && (
                                        <div className="flex justify-between text-[10px] text-primary uppercase font-black tracking-widest px-3 py-2 bg-primary/5 rounded-xl border border-primary/10">
                                            <span>Discount Applied</span>
                                            <span>-{discount.toFixed(0)}</span>
                                        </div>
                                    )}
                                    {discount > 0 && !canAddDiscount && (
                                        <div className="flex justify-between text-[10px] text-text-muted uppercase font-black tracking-widest opacity-50 italic">
                                            <span>Discount (Restricted View)</span>
                                            <span>Locked</span>
                                        </div>
                                    )}
                                    {deliveryFee > 0 && (
                                        <div className="flex justify-between text-[10px] text-text-muted uppercase font-black tracking-widest">
                                            <span>Logistics Fee</span>
                                            <span>{deliveryFee?.toFixed(0)}</span>
                                        </div>
                                    )}
                                    {tax > 0 && (
                                        <div className="flex justify-between text-[10px] text-text-muted uppercase font-black tracking-widest">
                                            <span>Taxation</span>
                                            <span>{tax?.toFixed(0)}</span>
                                        </div>
                                    )}
                                    {packagingCharges > 0 && (
                                        <div className="flex justify-between text-[10px] text-text-muted uppercase font-black tracking-widest">
                                            <span>Packaging Allocation</span>
                                            <span>{packagingCharges?.toFixed(0)}</span>
                                        </div>
                                    )}
                                </div>
                                <div className="flex justify-between items-center pt-4 border-t border-primary/20">
                                    <span className="text-primary font-black uppercase tracking-widest text-xs">Total Valuation</span>
                                    <span className="text-2xl font-black text-text-main"> {total?.toFixed(0)}</span>
                                </div>
                            </section>
                        </div>
                    </div>
                </div>

                {/* Footer Actions */}
                <div className="p-3 md:p-6 bg-surface-light border-t border-border-subtle flex items-center justify-between gap-2 md:gap-4 shrink-0 overflow-x-auto no-scrollbar">
                    {/* Payment Toggle in Footer */}
                    <div className="flex items-center gap-2 md:gap-4 bg-surface px-3 md:px-4 py-2 md:py-2.5 rounded-xl border border-border-subtle relative overflow-hidden shrink-0">
                        {isUpdatingPayment && (
                            <div className="absolute inset-0 bg-primary/10 backdrop-blur-[1px] flex items-center justify-center">
                                <div className="size-3 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                            </div>
                        )}
                        <div className="flex flex-col">
                            <span className="text-[6px] md:text-[7px] text-text-muted font-black uppercase tracking-widest leading-none mb-1">Payment</span>
                            <span className={`text-[8px] md:text-[9px] font-black uppercase tracking-widest leading-none ${paymentStatus === 'paid' ? 'text-green-500' : 'text-orange-500'}`}>
                                {paymentStatus === 'paid' ? 'Paid' : 'Unpaid'}
                            </span>
                        </div>
                        <label className={`relative inline-flex items-center group ${isUpdatingPayment ? 'opacity-30 cursor-not-allowed grayscale' : 'cursor-pointer'}`}>
                            <input
                                type="checkbox"
                                checked={paymentStatus === 'paid'}
                                onChange={handleTogglePayment}
                                className="sr-only peer"
                                disabled={isUpdatingPayment}
                            />
                            <div className="w-8 md:w-9 h-4 md:h-5 bg-surface-lighter rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-text-muted after:rounded-full after:h-3 md:after:h-4 after:w-3 md:after:w-4 after:transition-all peer-checked:bg-green-500 peer-checked:after:bg-white border border-border-subtle"></div>
                        </label>
                        {paymentMethod === 'ledger' && !order.uid && (
                            <div className="hidden lg:block absolute -top-8 left-0 right-0 text-center">
                                <span className="text-[7px] font-black bg-red-500/10 text-red-500 px-2 py-1 rounded-md border border-red-500/20 uppercase tracking-widest whitespace-nowrap">
                                    Guest Ledger: Cannot Toggle
                                </span>
                            </div>
                        )}
                    </div>

                    {order.status !== 'completed' ? (
                        <button
                            disabled={isUpdatingStatus}
                            onClick={handleCompleteOrder}
                            className="flex items-center gap-1.5 px-3 py-2 md:py-2.5 bg-green-500 hover:bg-green-600 text-white rounded-xl font-black uppercase tracking-widest text-[8px] md:text-[10px] cursor-pointer shadow-md transition-all shrink-0 active:scale-95 disabled:opacity-50"
                        >
                            {isUpdatingStatus ? 'Updating...' : 'Complete Order'}
                        </button>
                    ) : (
                        <div className="flex items-center gap-1.5 px-3 py-2 md:py-2.5 bg-green-500/10 border border-green-500/20 text-green-500 rounded-xl font-black uppercase tracking-widest text-[8px] md:text-[10px] shrink-0">
                            Completed
                        </div>
                    )}

                    <div className="flex items-center shrink-0 ml-auto pb-0.5">
                        <div className="flex items-center shadow-sm">
                            <button
                                disabled={isPrinting}
                                onClick={() => handlePrint('customer')}
                                className={`flex items-center justify-center gap-1.5 md:gap-2 px-3 md:px-5 py-2 md:py-3 bg-surface border border-border-subtle text-text-main font-black uppercase tracking-widest hover:bg-surface-lighter transition-all text-[8px] md:text-[10px] cursor-pointer ${isPrinting ? 'opacity-50' : ''} ${isRestaurant ? 'rounded-l-xl' : 'rounded-xl'}`}
                            >
                                <Receipt className="w-3.5 h-3.5 md:w-4 md:h-4" />
                                Receipt
                            </button>
                            {isRestaurant && (
                                <button
                                    disabled={isPrinting}
                                    onClick={() => handlePrint('kot')}
                                    className={`flex items-center justify-center gap-1.5 md:gap-2 px-3 md:px-5 py-2 md:py-3 bg-orange-500 border border-orange-500 border-l-0 text-white rounded-r-xl font-black uppercase tracking-widest hover:bg-orange-600 transition-all text-[8px] md:text-[10px] cursor-pointer shadow-inner ${isPrinting ? 'opacity-50' : ''}`}
                                >
                                    <Utensils className="w-3.5 h-3.5 md:w-4 md:h-4" />
                                    K.O.T
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Tax Sync Confirmation/Feedback Modal */}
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

            <OrderEditHistoryModal
                isOpen={isHistoryModalOpen}
                onClose={() => setIsHistoryModalOpen(false)}
                orderNumber={order.orderNumber ? order.orderNumber.toString() : id.slice(-6).toUpperCase()}
                editHistory={order.editHistory || []}
            />


        </div >
    );
}
