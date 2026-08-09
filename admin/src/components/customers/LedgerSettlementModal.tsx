import { useState, useEffect } from 'react';
import { X, CheckCircle2, Loader2, BookOpen, DollarSign, Download, Share2, History, ListFilter, CheckCircle, Circle, ArrowRight, Trash2 } from 'lucide-react';
import { doc, increment, collection, serverTimestamp, runTransaction, query, where, orderBy, getDocs, writeBatch } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { useConfig } from '../../context/ConfigContext';
import { generateLedgerPDF } from '../../services/pdf/ledgerReport';
import { useLocalServerStore } from '../../store/useLocalServerStore';
import ConfirmationModal from '../ui/ConfirmationModal';
import { isTauriEnvironment } from '../../utils/tauriUtils';

interface LedgerSettlementModalProps {
    customer: any;
    onClose: () => void;
    onSuccess: (amount: number) => void;
}

export default function LedgerSettlementModal({ customer, onClose, onSuccess }: LedgerSettlementModalProps) {
    const [amount, setAmount] = useState<string>('');
    const [loading, setLoading] = useState(false);
    const [status, setStatus] = useState<'idle' | 'success'>('idle');
    const [activeTab, setActiveTab] = useState<'settle' | 'orders' | 'history'>('settle');
    const [unpaidOrders, setUnpaidOrders] = useState<any[]>([]);
    const [settlements, setSettlements] = useState<any[]>([]);
    const [selectedOrders, setSelectedOrders] = useState<string[]>([]);
    const [fetchingData, setFetchingData] = useState(true);
    const [isConfirmingClear, setIsConfirmingClear] = useState(false);
    const { user, role } = useAuth();
    const { branding, settings: siteSettings } = useConfig();
    const { isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled, isSqliteCloudSyncEnabled } = useLocalServerStore();
    
    const restaurantName = siteSettings?.restaurantName || branding.restaurantName || "Our Restaurant";

    // Smart IP resolution
    const getTargetIp = () => {
        if (!mongoIp) return '127.0.0.1';
        const host = window.location.hostname;
        const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1';
        return isLocal ? '127.0.0.1' : mongoIp;
    };

    const parseDate = (val: any) => {
        if (!val) return new Date();
        if (val.seconds) return new Date(val.seconds * 1000);
        return new Date(val);
    };

    useEffect(() => {
        fetchData();
    }, [customer.id]);

    const fetchData = async () => {
        setFetchingData(true);
        try {
            // --- TAURI DESKTOP MODE ---
            if (isTauriEnvironment()) {
                const { mongoService } = await import('../../services/mongoService');
                const ordersList = await mongoService.find('orders', {
                    $or: [
                        { uid: customer.id },
                        { 'contactInfo.phoneNumber': customer.phoneNumber }
                    ],
                    paymentStatus: { $in: ['ledger', 'partial_ledger'] }
                }, 100);
                setUnpaidOrders(ordersList);

                const settlementsList = await mongoService.find('ledgersettlements', { customerId: customer.id }, 100);
                setSettlements(settlementsList);
                return;
            }

            // --- SQLITE MODE ---
            if (isSqliteLocalEnabled) {
                const { sqliteService } = await import('../../services/sqliteService');
                await sqliteService.initialize();

                // 1. Fetch orders from SQLite and filter locally
                const orderRows = await sqliteService.query('SELECT id, data FROM orders');
                const ordersList = orderRows.map((r: any) => ({ id: r.id, ...JSON.parse(r.data) }))
                    .filter((o: any) =>
                        (o.uid === customer.id || (customer.phoneNumber && o.contactInfo?.phoneNumber === customer.phoneNumber)) &&
                        (o.paymentStatus === 'ledger' || o.paymentStatus === 'partial_ledger')
                    );
                setUnpaidOrders(ordersList);

                // 2. Fetch ledger settlements from SQLite and filter locally
                const settlementRows = await sqliteService.query('SELECT id, data FROM ledgersettlements');
                const settlementsList = settlementRows.map((r: any) => {
                    const parsed = JSON.parse(r.data);
                    return {
                        ...parsed,
                        id: parsed.id || r.id,
                        at: parsed.at ? {
                            toDate: () => new Date(parsed.at),
                            seconds: Math.floor(new Date(parsed.at).getTime() / 1000)
                        } : null
                    };
                })
                .filter((s: any) => s.customerId === customer.id)
                .sort((a: any, b: any) => {
                    const dateA = a.at ? a.at.seconds : 0;
                    const dateB = b.at ? b.at.seconds : 0;
                    return dateB - dateA;
                });
                setSettlements(settlementsList);
                return;
            }

            // --- MONGO MODE ---
            if (isMongoLocalEnabled) {
                const ip = getTargetIp();
                const baseUrl = `http://${ip}:3001/api`;

                // 1. Fetch Unpaid Ledger Orders from local server
                let ordersList: any[] = [];
                const unpaidRes = await fetch(`${baseUrl}/orders?uid=${customer.id}&paymentStatus=ledger,partial_ledger`);
                if (unpaidRes.ok) {
                    const unpaidJson = await unpaidRes.json();
                    if (unpaidJson.success && unpaidJson.data) {
                        ordersList = unpaidJson.data;
                    }
                }

                // If no orders found by UID, try by phone number
                if (ordersList.length === 0 && customer.phoneNumber) {
                    const phoneRes = await fetch(`${baseUrl}/orders?phoneNumber=${customer.phoneNumber}&paymentStatus=ledger,partial_ledger`);
                    if (phoneRes.ok) {
                        const phoneJson = await phoneRes.json();
                        if (phoneJson.success && phoneJson.data) {
                            ordersList = phoneJson.data;
                        }
                    }
                }
                setUnpaidOrders(ordersList);

                // 2. Fetch Recent Settlements
                const settlementsRes = await fetch(`${baseUrl}/ledger_settlements?customerId=${customer.id}`);
                if (settlementsRes.ok) {
                    const settlementsJson = await settlementsRes.json();
                    if (settlementsJson.success && settlementsJson.data) {
                        setSettlements(settlementsJson.data);
                    }
                }
                return;
            }

            // 1. Fetch Unpaid Ledger Orders
            // We search by UID first (most reliable) and fallback to phone if needed
            let ordersList: any[] = [];
            const usersOrdersQuery = query(
                collection(db, 'orders'),
                where('uid', '==', customer.id),
                where('paymentStatus', 'in', ['ledger', 'partial_ledger']),
                orderBy('createdAt', 'desc')
            );

            const usersOrdersSnap = await getDocs(usersOrdersQuery);
            ordersList = usersOrdersSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));

            // If no orders found by UID, try by phone number (for guest/legacy orders)
            if (ordersList.length === 0 && customer.phoneNumber) {
                const phoneOrdersQuery = query(
                    collection(db, 'orders'),
                    where('contactInfo.phoneNumber', '==', customer.phoneNumber),
                    where('paymentStatus', 'in', ['ledger', 'partial_ledger']),
                    orderBy('createdAt', 'desc')
                );
                const phoneOrdersSnap = await getDocs(phoneOrdersQuery);
                ordersList = phoneOrdersSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            }

            setUnpaidOrders(ordersList);

            // 2. Fetch Recent Settlements
            const settlementsQuery = query(
                collection(db, 'ledger_settlements'),
                where('customerId', '==', customer.id),
                orderBy('at', 'desc')
            );
            const settlementsSnap = await getDocs(settlementsQuery);
            setSettlements(settlementsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        } catch (err) {
            console.error("Error fetching ledger data:", err);
        } finally {
            setFetchingData(false);
        }
    };

    const handleSettle = async (customAmount?: number, orderIds?: string[]) => {
        const settleAmount = customAmount || parseFloat(amount);
        if (isNaN(settleAmount) || settleAmount <= 0) return;

        if (settleAmount > (customer.ledgerBalance + 1)) {
            alert("Settlement amount cannot exceed current balance.");
            return;
        }

        setLoading(true);
        try {
            // --- TAURI DESKTOP MODE ---
            if (isTauriEnvironment()) {
                const { mongoService } = await import('../../services/mongoService');
                const adminEmail = user?.email?.toLowerCase();
                const settlementId = `settle_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                const now = new Date().toISOString();

                // 1. Update customer balance
                const cRows = await mongoService.find('customers', { id: customer.id }).catch(() => []);
                if (cRows.length > 0) {
                    const custData = cRows[0];
                    const currentBal = custData.ledgerBalance || 0;
                    await mongoService.updateOne('customers', { id: customer.id }, { ledgerBalance: Math.max(0, currentBal - settleAmount), updatedAt: now }, true);
                }

                // 2. Increment Admin Wallet
                if (adminEmail && role !== 'superadmin') {
                    const aRows = await mongoService.find('admins', { id: adminEmail }).catch(() => []);
                    if (aRows.length > 0) {
                        const adminData = aRows[0];
                        const currentWallet = adminData.walletBalance || 0;
                        await mongoService.updateOne('admins', { id: adminEmail }, { walletBalance: currentWallet + settleAmount, updatedAt: now }, true);
                    }
                }

                // 3. Update orders
                if (orderIds && orderIds.length > 0) {
                    for (const id of orderIds) {
                        await mongoService.updateOne('orders', { id }, { paymentStatus: 'paid', updatedAt: now }, true);
                    }
                }

                // 4. Save settlement
                const settlementData = {
                    id: settlementId,
                    customerId: customer.id,
                    customerName: customer.displayName,
                    amount: settleAmount,
                    orderIds: orderIds || [],
                    settledBy: {
                        uid: user?.uid,
                        name: user?.displayName || adminEmail,
                        email: adminEmail
                    },
                    at: now,
                    type: orderIds ? 'order_settlement' : 'manual_settlement',
                    status: 'completed'
                };
                await mongoService.updateOne('ledgersettlements', { id: settlementId }, settlementData, true);

                setStatus('success');
                setTimeout(() => {
                    onSuccess(settleAmount);
                    onClose();
                }, 1500);
                return;
            }

            // --- SQLITE MODE ---
            if (isSqliteLocalEnabled) {
                const { sqliteService } = await import('../../services/sqliteService');
                await sqliteService.initialize();

                const now = new Date().toISOString();
                const settlementId = `settle_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                const adminEmail = user?.email?.toLowerCase();

                await sqliteService.transaction(async (dbInstance) => {
                    // 1. Get current customer and update balance
                    const customerRows = await dbInstance.query('SELECT data FROM customers WHERE id = ?', [customer.id]);
                    const cRows = customerRows.values || [];
                    if (cRows.length > 0) {
                        const custData = JSON.parse(cRows[0].data);
                        const currentBal = custData.ledgerBalance || 0;
                        custData.ledgerBalance = currentBal - settleAmount;
                        custData.updatedAt = now;

                        await dbInstance.run(
                            'INSERT INTO customers (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                            [customer.id, JSON.stringify(custData), now, 'pending']
                        );
                    }

                    // 2. Increment Admin Wallet if not superadmin and email is present
                    if (adminEmail && role !== 'superadmin') {
                        const adminRows = await dbInstance.query('SELECT data FROM admins WHERE id = ?', [adminEmail]);
                        const aRows = adminRows.values || [];
                        if (aRows.length > 0) {
                            const adminData = JSON.parse(aRows[0].data);
                            const currentWallet = adminData.walletBalance || 0;
                            adminData.walletBalance = currentWallet + settleAmount;
                            adminData.updatedAt = now;

                            await dbInstance.run(
                                'INSERT INTO admins (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                                [adminEmail, JSON.stringify(adminData), now, 'pending']
                            );
                        }
                    }

                    // 3. Update orders if provided
                    if (orderIds && orderIds.length > 0) {
                        for (const id of orderIds) {
                            const orderRows = await dbInstance.query('SELECT data FROM orders WHERE id = ?', [id]);
                            const oRows = orderRows.values || [];
                            if (oRows.length > 0) {
                                const oData = JSON.parse(oRows[0].data);
                                oData.paymentStatus = 'paid';
                                oData.updatedAt = now;

                                await dbInstance.run(
                                    'INSERT INTO orders (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                                    [id, JSON.stringify(oData), now, 'pending']
                                );
                            }
                        }
                    }

                    // 4. Save settlement transaction
                    const settlementData = {
                        id: settlementId,
                        customerId: customer.id,
                        customerName: customer.displayName,
                        amount: settleAmount,
                        orderIds: orderIds || [],
                        settledBy: {
                            uid: user?.uid,
                            name: user?.displayName || adminEmail,
                            email: adminEmail
                        },
                        at: now,
                        type: orderIds ? 'order_settlement' : 'manual_settlement',
                        status: 'completed'
                    };

                    await dbInstance.run(
                        'INSERT INTO ledgersettlements (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?)',
                        [settlementId, JSON.stringify(settlementData), now, 'pending']
                    );
                });

                // Cloud sync replication if online
                if (isSqliteCloudSyncEnabled && navigator.onLine) {
                    try {
                        const { doc, runTransaction, increment, Timestamp } = await import('firebase/firestore');
                        const customerRef = doc(db, 'users', customer.id);
                        const settlementRef = doc(collection(db, 'ledger_settlements'), settlementId);

                        await runTransaction(db, async (fbTx) => {
                            fbTx.update(customerRef, {
                                ledgerBalance: increment(-settleAmount)
                            });

                            if (adminEmail && role !== 'superadmin') {
                                const adminRef = doc(db, 'admins', adminEmail);
                                fbTx.update(adminRef, {
                                    walletBalance: increment(settleAmount)
                                });
                            }

                            if (orderIds && orderIds.length > 0) {
                                orderIds.forEach(id => {
                                    const oRef = doc(db, 'orders', id);
                                    fbTx.update(oRef, { paymentStatus: 'paid' });
                                });
                            }

                            fbTx.set(settlementRef, {
                                customerId: customer.id,
                                customerName: customer.displayName,
                                amount: settleAmount,
                                orderIds: orderIds || [],
                                settledBy: {
                                    uid: user?.uid,
                                    name: user?.displayName || adminEmail,
                                    email: adminEmail
                                },
                                at: Timestamp.now(),
                                type: orderIds ? 'order_settlement' : 'manual_settlement',
                                status: 'completed'
                            });
                        });

                        // Mark as synced locally
                        await sqliteService.run('UPDATE ledgersettlements SET syncStatus = ? WHERE id = ?', ['synced', settlementId]);
                        await sqliteService.run('UPDATE customers SET syncStatus = ? WHERE id = ?', ['synced', customer.id]);
                        if (adminEmail && role !== 'superadmin') {
                            await sqliteService.run('UPDATE admins SET syncStatus = ? WHERE id = ?', ['synced', adminEmail]);
                        }
                        if (orderIds && orderIds.length > 0) {
                            for (const id of orderIds) {
                                await sqliteService.run('UPDATE orders SET syncStatus = ? WHERE id = ?', ['synced', id]);
                            }
                        }
                    } catch (fbErr) {
                        console.error('[LedgerSettle SQLite Cloud Sync failed]', fbErr);
                    }
                }

                setStatus('success');
                setTimeout(() => {
                    onSuccess(settleAmount);
                    onClose();
                }, 1500);
                return;
            }

            // --- MONGO MODE ---
            if (isMongoLocalEnabled) {
                const ip = getTargetIp();
                const baseUrl = `http://${ip}:3001/api`;
                const adminEmail = user?.email?.toLowerCase();

                const response = await fetch(`${baseUrl}/ledger_settlements`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        customerId: customer.id,
                        customerName: customer.displayName,
                        amount: settleAmount,
                        orderIds: orderIds || [],
                        settledBy: {
                            uid: user?.uid,
                            name: user?.displayName || adminEmail,
                            email: adminEmail
                        },
                        type: orderIds ? 'order_settlement' : 'manual_settlement',
                        status: 'completed'
                    })
                });

                if (!response.ok) {
                    const errJson = await response.json();
                    throw new Error(errJson.error || 'Failed to settle ledger locally');
                }

                setStatus('success');
                setTimeout(() => {
                    onSuccess(settleAmount);
                    onClose();
                }, 1500);
                return;
            }

            const customerRef = doc(db, 'users', customer.id);
            const adminEmail = user?.email?.toLowerCase();
            const settlementRef = doc(collection(db, 'ledger_settlements'));

            await runTransaction(db, async (transaction) => {
                // 1. Update Customer Balance
                transaction.update(customerRef, {
                    ledgerBalance: increment(-settleAmount)
                });

                // 2. Increment Admin Wallet (unless superadmin)
                if (adminEmail && role !== 'superadmin') {
                    const adminRef = doc(db, 'admins', adminEmail);
                    transaction.update(adminRef, {
                        walletBalance: increment(settleAmount)
                    });
                }

                // 3. Update specific orders if provided
                if (orderIds && orderIds.length > 0) {
                    orderIds.forEach(id => {
                        const oRef = doc(db, 'orders', id);
                        transaction.update(oRef, { paymentStatus: 'paid' });
                    });
                }

                // 4. Record the settlement transaction
                transaction.set(settlementRef, {
                    customerId: customer.id,
                    customerName: customer.displayName,
                    amount: settleAmount,
                    orderIds: orderIds || [],
                    settledBy: {
                        uid: user?.uid,
                        name: user?.displayName || adminEmail,
                        email: adminEmail
                    },
                    at: serverTimestamp(),
                    type: orderIds ? 'order_settlement' : 'manual_settlement',
                    status: 'completed'
                });
            });

            setStatus('success');
            setTimeout(() => {
                onSuccess(settleAmount);
                onClose();
            }, 1500);
        } catch (err: any) {
            console.error("Settlement error:", err);
            alert(`Failed to process settlement: ${err.message || 'Unknown error'}`);
        } finally {
            setLoading(false);
        }
    };

    const settleSelectedOrders = () => {
        const selected = unpaidOrders.filter(o => selectedOrders.includes(o.id));
        const totalSelected = selected.reduce((sum, o) => sum + (o.paymentMethod === 'split' ? (o.settlement?.ledger || 0) : (o.total || 0)), 0);
        handleSettle(totalSelected, selectedOrders);
    };

    const handleConfirmClear = async () => {
        setLoading(true);
        try {
            // --- TAURI DESKTOP MODE ---
            if (isTauriEnvironment()) {
                const { mongoService } = await import('../../services/mongoService');
                for (const s of settlements) {
                    await mongoService.deleteOne('ledgersettlements', { id: s.id });
                }
                setSettlements([]);
                setIsConfirmingClear(false);
                return;
            }

            // --- SQLITE MODE ---
            if (isSqliteLocalEnabled) {
                const { sqliteService } = await import('../../services/sqliteService');
                await sqliteService.initialize();

                await sqliteService.transaction(async (dbInstance) => {
                    for (const s of settlements) {
                        await dbInstance.run('DELETE FROM ledgersettlements WHERE id = ?', [s.id]);
                    }
                });

                if (isSqliteCloudSyncEnabled && navigator.onLine) {
                    try {
                        const { doc, writeBatch } = await import('firebase/firestore');
                        const batch = writeBatch(db);
                        settlements.forEach(s => {
                            batch.delete(doc(db, 'ledger_settlements', s.id));
                        });
                        await batch.commit();
                    } catch (fbErr) {
                        console.error('Cloud delete ledger settlements failed:', fbErr);
                    }
                }

                setSettlements([]);
                setIsConfirmingClear(false);
                return;
            }

            // --- MONGO MODE ---
            if (isMongoLocalEnabled) {
                const ip = getTargetIp();
                const baseUrl = `http://${ip}:3001/api`;
                const response = await fetch(`${baseUrl}/ledger_settlements?customerId=${customer.id}`, {
                    method: 'DELETE'
                });
                if (!response.ok) {
                    const errJson = await response.json();
                    throw new Error(errJson.error || 'Failed to clear local ledger history');
                }
                setSettlements([]);
                setIsConfirmingClear(false);
                return;
            }

            const batch = writeBatch(db);
            settlements.forEach(s => {
                const ref = doc(db, 'ledger_settlements', s.id);
                batch.delete(ref);
            });
            await batch.commit();
            setSettlements([]);
            setIsConfirmingClear(false);
        } catch (err: any) {
            console.error("Error clearing history:", err);
            alert("Failed to clear history: " + err.message);
        } finally {
            setLoading(false);
        }
    };

    const clearAuditHistory = () => {
        setIsConfirmingClear(true);
    };

    const generatePDF = () => {
        const doc = generateLedgerPDF({
            brandName: restaurantName,
            customer: {
                displayName: customer.displayName,
                phoneNumber: customer.phoneNumber,
                ledgerBalance: customer.ledgerBalance
            },
            unpaidOrders: unpaidOrders,
            settlements: settlements
        });
        doc.save(`${customer.displayName.replace(' ', '_')}_Khata_Statement.pdf`);
    };

    const shareOnWhatsApp = async () => {
        const message = `Hello *${customer.displayName}*,\n\nI hope you are doing well. This is your updated Khata statement from *${restaurantName}*.\n\n*Current Outstanding:* ${customer.ledgerBalance?.toFixed(0)}\n\n*Last 3 Unpaid Orders:*\n${unpaidOrders.slice(0, 3).map(o => `• #${o.orderNumber || o.id.slice(-6).toUpperCase()}: ${o.total.toFixed(0)}`).join('\n')}\n\nI am sharing the PDF statement herewith. Please review and settle the balance at your earliest convenience.\n\nThank you!`;

        let rawNumber = customer.whatsappNumber || customer.phoneNumber || '';
        let cleanNumber = rawNumber.replace(/\D/g, '');
        if (cleanNumber.startsWith('0') && cleanNumber.length === 11) {
            cleanNumber = '92' + cleanNumber.slice(1);
        } else if (cleanNumber.length === 10 && !cleanNumber.startsWith('92')) {
            cleanNumber = '92' + cleanNumber;
        }

        const pdfDoc = generateLedgerPDF({
            brandName: restaurantName,
            customer: {
                displayName: customer.displayName,
                phoneNumber: customer.phoneNumber,
                ledgerBalance: customer.ledgerBalance
            },
            unpaidOrders,
            settlements
        });
        const pdfBlob = pdfDoc.output('blob');
        const pdfFile = new File([pdfBlob], `${customer.displayName.replace(' ', '_')}_Khata.pdf`, { type: 'application/pdf' });

        if (navigator.share && navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
            try {
                await navigator.share({
                    title: `Khata Statement - ${restaurantName}`,
                    text: message,
                    files: [pdfFile]
                });
                return;
            } catch (err) {
                console.error("Sharing failed", err);
            }
        }

        generatePDF();
        window.open(`https://wa.me/${cleanNumber}?text=${encodeURIComponent(message)}`, '_blank');
    };

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-dark/95 backdrop-blur-xl" onClick={onClose}></div>

            <div className="relative bg-surface border border-border-subtle w-full max-w-2xl rounded-[2.5rem] overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">
                {/* Header */}
                <div className="p-6 md:p-8 bg-surface-light border-b border-border-subtle shrink-0">
                    <div className="flex justify-between items-start">
                        <div className="flex items-center gap-3 md:gap-5">
                            <div className="size-10 md:size-14 rounded-xl md:rounded-2xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-500 shadow-xl shadow-blue-500/10 shrink-0">
                                <BookOpen className="w-5 h-5 md:w-7 md:h-7" />
                            </div>
                            <div className="min-w-0">
                                <h2 className="text-lg md:text-2xl font-black text-text-main uppercase tracking-tighter truncate">Khata</h2>
                                <p className="text-[9px] md:text-xs text-text-muted font-bold uppercase tracking-widest mt-0.5 md:mt-1 flex items-center gap-2 truncate">
                                    <span className="size-1 bg-blue-500 rounded-full animate-pulse shrink-0"></span>
                                    {customer.displayName}
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={generatePDF}
                                className="size-10 flex items-center justify-center bg-surface border border-border-subtle rounded-xl text-text-muted hover:text-primary transition-all cursor-pointer shadow-lg"
                                title="Download PDF Statement"
                            >
                                <Download size={18} />
                            </button>
                            <button
                                onClick={shareOnWhatsApp}
                                className="size-10 flex items-center justify-center bg-green-500/10 border border-green-500/20 rounded-xl text-green-500 hover:bg-green-500 hover:text-white transition-all cursor-pointer shadow-lg"
                                title="Share on WhatsApp"
                            >
                                <Share2 size={18} />
                            </button>
                            <button onClick={onClose} className="size-10 flex items-center justify-center hover:bg-surface-lighter rounded-xl text-text-muted transition-colors cursor-pointer">
                                <X size={20} />
                            </button>
                        </div>
                    </div>

                    {/* Tabs */}
                    <div className="flex gap-1.5 md:gap-2 mt-6 md:mt-8 overflow-x-auto no-scrollbar pb-1">
                        {[
                            { id: 'settle', label: 'Settle', icon: <DollarSign size={12} /> },
                            { id: 'orders', label: 'Orders', icon: <ListFilter size={12} /> },
                            { id: 'history', label: 'Audit', icon: <History size={12} /> }
                        ].map(tab => (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id as any)}
                                className={`flex items-center gap-2 px-4 md:px-6 py-2 md:py-2.5 rounded-xl text-[9px] md:text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer whitespace-nowrap ${activeTab === tab.id ? 'bg-primary text-black shadow-lg shadow-primary/20' : 'bg-surface border border-border-subtle text-text-muted hover:border-primary/30'}`}
                            >
                                {tab.icon}
                                {tab.label}
                                {tab.id === 'orders' && unpaidOrders.length > 0 && (
                                    <span className={`ml-1 px-1.5 rounded-full ${activeTab === 'orders' ? 'bg-black/20' : 'bg-blue-500/10 text-blue-500'}`}>
                                        {unpaidOrders.length}
                                    </span>
                                )}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 md:p-8">
                    {fetchingData ? (
                        <div className="h-40 flex flex-col items-center justify-center gap-4 opacity-50">
                            <Loader2 className="animate-spin text-primary" size={24} />
                            <p className="text-[9px] md:text-[10px] font-black uppercase tracking-widest text-text-muted">Analyzing Ledger Assets...</p>
                        </div>
                    ) : status === 'success' ? (
                        <div className="flex flex-col items-center justify-center py-12 space-y-6 animate-in fade-in zoom-in duration-500 text-center">
                            <div className="size-24 bg-green-500 rounded-full flex items-center justify-center shadow-2xl shadow-green-500/20">
                                <CheckCircle2 size={48} className="text-white" />
                            </div>
                            <div>
                                <h3 className="text-2xl font-black text-text-main uppercase tracking-tighter">Protocol Executed</h3>
                                <p className="text-sm text-text-muted font-medium mt-2">Amount {amount || selectedOrders.length} has been successfully settled.</p>
                            </div>
                            <button onClick={onClose} className="px-10 py-4 bg-surface border border-border-subtle rounded-[1.5rem] font-black uppercase tracking-widest text-xs hover:bg-surface-lighter transition-all">
                                Return to Terminal
                            </button>
                        </div>
                    ) : (
                        <div className="space-y-6">
                            {/* Summary Card */}
                            <div className="grid grid-cols-2 md:grid-cols-3 gap-3 md:gap-4">
                                <div className="bg-surface-light p-3 md:p-4 rounded-xl md:rounded-2xl border border-border-subtle flex flex-col justify-center text-center">
                                    <p className="text-[7px] md:text-[8px] text-text-muted font-black uppercase tracking-widest mb-1">Outstanding</p>
                                    <p className="text-xl md:text-2xl font-black text-blue-500">{customer.ledgerBalance?.toFixed(0)}</p>
                                </div>
                                <div className="bg-surface-light p-3 md:p-4 rounded-xl md:rounded-2xl border border-border-subtle">
                                    <p className="text-[7px] md:text-[8px] text-text-muted font-black uppercase tracking-widest mb-1">Unpaid Orders</p>
                                    <p className="text-lg md:text-xl font-black text-orange-500">{unpaidOrders.length}</p>
                                </div>
                                <div className="bg-surface-light p-3 md:p-4 rounded-xl md:rounded-2xl border border-border-subtle col-span-2 md:col-span-1">
                                    <p className="text-[7px] md:text-[8px] text-text-muted font-black uppercase tracking-widest mb-1">Last Settlement</p>
                                    <p className="text-[10px] md:text-xs font-bold text-text-main mt-1">
                                        {settlements[0] ? parseDate(settlements[0].at).toLocaleDateString() : 'N/A'}
                                    </p>
                                </div>
                            </div>

                            {activeTab === 'settle' && (
                                <div className="space-y-6 animate-in slide-in-from-right-4 duration-300">
                                    <div className="bg-surface-light rounded-2xl md:rounded-3xl p-4 md:p-6 border border-border-subtle">
                                        <label className="text-[8px] md:text-[9px] text-text-muted font-black uppercase tracking-[0.2em] ml-1">Receive Amount</label>
                                        <div className="relative group mt-2 md:mt-3">
                                            <input
                                                type="number"
                                                value={amount}
                                                onChange={(e) => setAmount(e.target.value)}
                                                placeholder="0.00"
                                                className="w-full bg-dark/60 border-2 border-border-subtle focus:border-primary/50 rounded-xl md:rounded-2xl py-4 md:py-6 px-6 md:px-8 text-2xl md:text-3xl font-black text-text-main outline-none transition-all placeholder:opacity-20 font-mono"
                                            />
                                            <div className="absolute right-4 md:right-6 top-1/2 -translate-y-1/2 text-primary font-black opacity-30 group-hover:opacity-100 transition-opacity text-xs md:text-base">CRR</div>
                                        </div>
                                        <div className="flex flex-wrap gap-1.5 md:gap-2 pt-3 md:pt-4">
                                            {[0.25, 0.5, 0.75, 1].map(multiplier => {
                                                const val = Math.floor(customer.ledgerBalance * multiplier);
                                                return (
                                                    <button
                                                        key={multiplier}
                                                        onClick={() => setAmount(val.toString())}
                                                        className="px-3 md:px-5 py-2 md:py-2.5 bg-surface-lighter hover:bg-primary/10 border border-border-subtle hover:border-primary/30 rounded-lg md:rounded-xl text-[8px] md:text-[9px] font-black text-text-muted hover:text-primary transition-all cursor-pointer uppercase tracking-widest"
                                                    >
                                                        {multiplier === 1 ? 'Clear Full' : `${multiplier * 100}%`}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                    <p className="text-[9px] text-text-muted italic px-4">Note: Manual settlement will reduce the outstanding balance without marking specific orders as paid.</p>
                                </div>
                            )}

                            {activeTab === 'orders' && (
                                <div className="space-y-4 animate-in slide-in-from-right-4 duration-300">
                                    <div className="flex justify-between items-center mb-2 px-1">
                                        <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-text-muted">Select orders to settle</h4>
                                        <button
                                            onClick={() => setSelectedOrders(selectedOrders.length === unpaidOrders.length ? [] : unpaidOrders.map(o => o.id))}
                                            className="text-[9px] font-black text-primary uppercase"
                                        >
                                            {selectedOrders.length === unpaidOrders.length ? 'Deselect All' : 'Select All'}
                                        </button>
                                    </div>
                                    <div className="space-y-3">
                                        {unpaidOrders.map(order => (
                                            <div
                                                key={order.id}
                                                onClick={() => setSelectedOrders(prev => prev.includes(order.id) ? prev.filter(id => id !== order.id) : [...prev, order.id])}
                                                className={`p-4 rounded-2xl border transition-all cursor-pointer flex items-center justify-between group ${selectedOrders.includes(order.id) ? 'bg-primary/5 border-primary shadow-lg shadow-primary/5' : 'bg-surface-light border-border-subtle hover:border-primary/20'}`}
                                            >
                                                <div className="flex items-center gap-4">
                                                    <div className={`transition-colors ${selectedOrders.includes(order.id) ? 'text-primary' : 'text-text-muted/30 group-hover:text-text-muted'}`}>
                                                        {selectedOrders.includes(order.id) ? <CheckCircle size={20} /> : <Circle size={20} />}
                                                    </div>
                                                    <div>
                                                        <div className="flex items-center gap-2">
                                                            <span className="text-xs font-black text-text-main uppercase">#{order.orderNumber || order.id.slice(-6).toUpperCase()}</span>
                                                            <span className="text-[8px] bg-dark px-1.5 py-0.5 rounded text-text-muted font-bold">{parseDate(order.createdAt).toLocaleDateString()}</span>
                                                        </div>
                                                        <p className="text-[9px] text-text-muted mt-0.5 line-clamp-1">
                                                            {order.items?.map((i: any) => i.title).join(', ')}
                                                        </p>
                                                    </div>
                                                </div>
                                                <div className="text-right">
                                                    <p className="text-sm font-black text-text-main">
                                                        {(order.paymentMethod === 'split' ? (order.settlement?.ledger || 0) : (order.total || 0)).toFixed(0)}
                                                    </p>
                                                    <div className="flex items-center gap-1 justify-end mt-1">
                                                        <span className="size-1 rounded-full bg-orange-500 animate-pulse"></span>
                                                        <span className="text-[8px] font-black text-orange-500 uppercase tracking-widest">
                                                            {order.paymentStatus === 'partial_ledger' ? 'Partial' : 'Unpaid'}
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                        {unpaidOrders.length === 0 && (
                                            <div className="py-12 text-center opacity-30 border-2 border-dashed border-border-subtle rounded-[2rem]">
                                                <ListFilter size={40} className="mx-auto mb-4" />
                                                <p className="text-[10px] font-black uppercase tracking-widest">No Unpaid Ledger Assets</p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}

                            {activeTab === 'history' && (
                                <div className="space-y-4 animate-in slide-in-from-right-4 duration-300">
                                    <div className="flex justify-between items-center mb-2 px-1">
                                        <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-text-muted">Recent Settlements</h4>
                                        <button
                                            onClick={clearAuditHistory}
                                            disabled={loading || settlements.length === 0}
                                            className="text-[9px] font-black text-red-500 uppercase flex items-center gap-1.5 disabled:opacity-30"
                                        >
                                            <Trash2 size={12} />
                                            Clear Audit Logs
                                        </button>
                                    </div>
                                    <div className="bg-surface-light rounded-2xl border border-border-subtle overflow-hidden">
                                        {settlements.map((s, idx) => (
                                            <div key={idx} className="p-4 border-b border-border-subtle last:border-0 hover:bg-dark/20 transition-colors">
                                                <div className="flex justify-between items-start mb-2">
                                                    <div className="flex items-center gap-3">
                                                        <div className="size-8 rounded-lg bg-green-500/10 border border-green-500/20 flex items-center justify-center text-green-500">
                                                            <CheckCircle size={16} />
                                                        </div>
                                                        <div>
                                                            <p className="text-[10px] font-black text-text-main uppercase tracking-tight">{s.type === 'order_settlement' ? 'Order-Linked Settle' : 'Direct Cash Settle'}</p>
                                                            <p className="text-[8px] text-text-muted uppercase font-bold tracking-widest mt-0.5">{parseDate(s.at).toLocaleDateString()} • {parseDate(s.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                                                        </div>
                                                    </div>
                                                    <p className="font-black text-green-500">-{s.amount?.toFixed(0)}</p>
                                                </div>
                                                <div className="flex items-center justify-between text-[8px] font-black uppercase tracking-[0.2em] text-text-muted mt-2 pt-2 border-t border-border-subtle/50">
                                                    <span>Audited By: {s.settledBy?.name || 'Staff'}</span>
                                                    {s.orderIds?.length > 0 && <span>{s.orderIds.length} Assets Linked</span>}
                                                </div>
                                            </div>
                                        ))}
                                        {settlements.length === 0 && (
                                            <div className="p-12 text-center opacity-30">
                                                <History size={40} className="mx-auto mb-4" />
                                                <p className="text-[10px] font-black uppercase tracking-widest">No Previous Settlements</p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Footer Logic */}
                {status !== 'success' && !fetchingData && (
                    <div className="p-6 md:p-8 bg-surface-light border-t border-border-subtle shrink-0">
                        {activeTab === 'orders' ? (
                            <div className="flex items-center gap-6">
                                <div className="flex-1">
                                    <p className="text-[8px] text-text-muted font-black uppercase tracking-widest mb-1">Selected Yield</p>
                                    <h4 className="text-xl font-black text-text-main">
                                        {unpaidOrders.filter(o => selectedOrders.includes(o.id)).reduce((sum, o) => sum + (o.paymentMethod === 'split' ? (o.settlement?.ledger || 0) : (o.total || 0)), 0).toFixed(0)}
                                    </h4>
                                </div>
                                <button
                                    onClick={settleSelectedOrders}
                                    disabled={loading || selectedOrders.length === 0}
                                    className="flex-[2] py-4 bg-primary text-black font-black uppercase tracking-[0.2em] text-xs rounded-xl hover:scale-105 active:scale-95 transition-all shadow-xl shadow-primary/20 disabled:opacity-30 flex items-center justify-center gap-3 cursor-pointer"
                                >
                                    {loading ? <Loader2 size={20} className="animate-spin" /> : <CheckCircle size={18} />}
                                    Settle {selectedOrders.length} Orders
                                </button>
                            </div>
                        ) : activeTab === 'settle' ? (
                            <button
                                onClick={() => handleSettle()}
                                disabled={loading || !amount || parseFloat(amount) <= 0}
                                className="w-full py-5 bg-primary text-black font-black uppercase tracking-[0.2em] text-sm rounded-[1.5rem] hover:scale-[1.02] active:scale-95 transition-all shadow-xl shadow-primary/20 disabled:opacity-30 flex items-center justify-center gap-3 cursor-pointer"
                            >
                                {loading ? <Loader2 size={24} className="animate-spin" /> : <ArrowRight size={20} />}
                                {loading ? 'Auditing Ledger...' : 'Finalize Settlement'}
                            </button>
                        ) : (
                            <button onClick={onClose} className="w-full py-4 bg-surface border border-border-subtle rounded-xl text-text-muted font-black uppercase tracking-widest text-[10px] hover:bg-surface-lighter transition-all">
                                Done Reviewing
                            </button>
                        )}
                    </div>
                )}
            </div>

            <ConfirmationModal
                isOpen={isConfirmingClear}
                onClose={() => setIsConfirmingClear(false)}
                onConfirm={handleConfirmClear}
                title="Protocol: Clear Audit Logs"
                message="Are you sure you want to permanently Delete the settlement history for this customer? This action is irreversible and will remove all audit trails."
                confirmText="Delete Logs"
                variant="danger"
                isLoading={loading}
            />
        </div>
    );
}
