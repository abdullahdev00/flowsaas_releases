import { useState, useEffect } from 'react';
import { db } from '../../firebase';
import {
    collection,
    addDoc,
    doc,
    updateDoc,
    serverTimestamp,
    query,
    orderBy,
    onSnapshot,
    limit,
    increment,
    where,
    getDocs,
    writeBatch,
    startAfter,
    deleteDoc,
    type QueryDocumentSnapshot,
    type DocumentData
} from 'firebase/firestore';
import {
    CheckCircle2,
    TrendingDown,
    History,
    SearchX,
    Trash2,
    ChevronDown,
    Calendar,
    BadgeCheck,
    XCircle,
    FileDown,
    Printer
} from 'lucide-react';
import { format, startOfDay, endOfDay, subDays } from 'date-fns';
import type { Staff } from './types';
import { useAuth } from '../../context/AuthContext';
import { useConfig } from '../../context/ConfigContext';
import { generateCashTracePDF, generatePendingCashPDF } from '../../services/pdf/cashTraceReport';
import ConfirmationModal from '../ui/ConfirmationModal';
import { useLocalServerStore } from '../../store/useLocalServerStore';

interface StaffCashReconciliationProps {
    staffList: Staff[];
    loading: boolean;
    onRefresh?: () => void;
}

type TimeFilter = 'all' | 'today' | 'yesterday' | 'week';

// Persistence State (Simple Caching)
let cachedSettlements: any[] | null = null;
let cachedLastDoc: QueryDocumentSnapshot<DocumentData> | null = null;
let cachedFilter: TimeFilter = 'all';

export default function StaffCashReconciliation({ staffList, loading, onRefresh }: StaffCashReconciliationProps) {
    const { user: currentUser, role: currentRole, name: currentName, businessId, isFirebaseLegacy } = useAuth();
    const { branding } = useConfig();
    const { isMongoLocalEnabled, localServerUrl, isSqliteLocalEnabled, isSqliteCloudSyncEnabled } = useLocalServerStore();
    const [settlements, setSettlements] = useState<any[]>(cachedSettlements || []);
    const [isSettling, setIsSettling] = useState<string | null>(null);
    const [partialAmounts, setPartialAmounts] = useState<Record<string, string>>({});

    // Pagination & Filter State
    const [filter, setFilter] = useState<TimeFilter>(cachedFilter);
    const [isClearingHistory, setIsClearingHistory] = useState(false);
    const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot<DocumentData> | null>(cachedLastDoc);
    const [hasMore, setHasMore] = useState(true);
    const [isFetchingMore, setIsFetchingMore] = useState(false);

    // Confirmation State
    const [confirmModal, setConfirmModal] = useState<{
        isOpen: boolean;
        staff: Staff | null;
        logId: string | null;
        amount: number;
        type: 'settle' | 'clear' | 'delete_single';
    }>({
        isOpen: false,
        staff: null,
        logId: null,
        amount: 0,
        type: 'settle'
    });

    // Calculate Totals
    const totalCashInField = staffList.reduce((acc, staff) => acc + (Number(staff.walletBalance) || 0), 0);
    const staffWithCash = staffList.filter(s => (s.walletBalance || 0) > 0);

    // Fetch Recent Settlements with Filter (Caching & Triggered)
    useEffect(() => {
        // Only fetch if not cached or filter changed
        if (cachedSettlements && filter === cachedFilter) return;

        if (isSqliteLocalEnabled) {
            const fetchSqliteSettlements = async () => {
                try {
                    const { sqliteService } = await import('../../services/sqliteService');
                    await sqliteService.initialize();
                    
                    const rows = await sqliteService.query('SELECT data FROM cashsettlements');
                    let list = rows.map(r => JSON.parse(r.data));
                    
                    if (filter !== 'all') {
                        const now = new Date();
                        let start: Date, end: Date;
                        if (filter === 'today') {
                            start = startOfDay(now);
                            end = endOfDay(now);
                        } else if (filter === 'yesterday') {
                            const yesterday = subDays(now, 1);
                            start = startOfDay(yesterday);
                            end = endOfDay(yesterday);
                        } else if (filter === 'week') {
                            start = startOfDay(subDays(now, 7));
                            end = endOfDay(now);
                        }
                        
                        list = list.filter(s => {
                            const sDate = new Date(s.settledAt);
                            return sDate >= start && sDate <= end;
                        });
                    }
                    
                    list.sort((a, b) => new Date(b.settledAt).getTime() - new Date(a.settledAt).getTime());
                    
                    const paginated = list.slice(0, 10);
                    setSettlements(paginated);
                    cachedSettlements = paginated;
                    const last = paginated.length > 0 ? paginated[paginated.length - 1] : null;
                    setLastDoc(last);
                    cachedFilter = filter;
                    setHasMore(list.length > 10);
                } catch (err) {
                    console.error("SQLite settlements fetch error:", err);
                }
            };
            fetchSqliteSettlements();
            return;
        }

        if (isMongoLocalEnabled) {
            const fetchLocalSettlements = async () => {
                try {
                    console.log("Fetching settlements from Local Mongo:", localServerUrl);
                    const url = `${localServerUrl}/api/cash_settlements?filter=${filter}&limit=10`;
                    const res = await fetch(url);
                    const result = await res.json();
                    if (result.success) {
                        setSettlements(result.data || []);
                        cachedSettlements = result.data || [];
                        const last = result.data && result.data.length > 0 ? result.data[result.data.length - 1] : null;
                        setLastDoc(last); // In local mode, lastDoc is the actual object/id
                        cachedFilter = filter;
                        setHasMore(result.data?.length === 10);
                    }
                } catch (err) {
                    console.error("Local fetch error:", err);
                }
            };
            fetchLocalSettlements();
            return;
        }

        const baseConstraints: any[] = [];
        if (!isFirebaseLegacy && businessId) baseConstraints.push(where('businessId', '==', businessId));
        let q = query(
            collection(db, 'cash_settlements'),
            ...baseConstraints,
            orderBy('settledAt', 'desc'),
            limit(10)
        );

        if (filter !== 'all') {
            const now = new Date();
            let start, end;
            if (filter === 'today') {
                start = startOfDay(now);
                end = endOfDay(now);
            } else if (filter === 'yesterday') {
                const yesterday = subDays(now, 1);
                start = startOfDay(yesterday);
                end = endOfDay(yesterday);
            } else if (filter === 'week') {
                start = startOfDay(subDays(now, 7));
                end = endOfDay(now);
            }
            if (start && end) {
                q = query(
                    collection(db, 'cash_settlements'),
                    ...baseConstraints,
                    where('settledAt', '>=', start),
                    where('settledAt', '<=', end),
                    orderBy('settledAt', 'desc'),
                    limit(10)
                );
            }
        }

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const list = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            setSettlements(list);
            cachedSettlements = list;
            const last = snapshot.docs[snapshot.docs.length - 1] || null;
            setLastDoc(last);
            cachedLastDoc = last;
            cachedFilter = filter;
            setHasMore(snapshot.docs.length === 10);
        });
        return () => unsubscribe();
    }, [filter, isMongoLocalEnabled, businessId, localServerUrl, isFirebaseLegacy, isSqliteLocalEnabled]);

    const handleLoadMore = async () => {
        if (!lastDoc || isFetchingMore) return;
        setIsFetchingMore(true);

        if (isSqliteLocalEnabled) {
            try {
                const { sqliteService } = await import('../../services/sqliteService');
                await sqliteService.initialize();
                
                const rows = await sqliteService.query('SELECT data FROM cashsettlements');
                let list = rows.map(r => JSON.parse(r.data));
                
                if (filter !== 'all') {
                    const now = new Date();
                    let start: Date, end: Date;
                    if (filter === 'today') {
                        start = startOfDay(now);
                        end = endOfDay(now);
                    } else if (filter === 'yesterday') {
                        const yesterday = subDays(now, 1);
                        start = startOfDay(yesterday);
                        end = endOfDay(yesterday);
                    } else if (filter === 'week') {
                        start = startOfDay(subDays(now, 7));
                        end = endOfDay(now);
                    }
                    
                    list = list.filter(s => {
                        const sDate = new Date(s.settledAt);
                        return sDate >= start && sDate <= end;
                    });
                }
                
                list.sort((a, b) => new Date(b.settledAt).getTime() - new Date(a.settledAt).getTime());
                
                const lastIndex = list.findIndex(s => s.id === lastDoc.id);
                if (lastIndex !== -1) {
                    const nextList = list.slice(lastIndex + 1, lastIndex + 11);
                    const newList = [...settlements, ...nextList];
                    setSettlements(newList);
                    cachedSettlements = newList;
                    const last = nextList.length > 0 ? nextList[nextList.length - 1] : null;
                    setLastDoc(last);
                    setHasMore(list.length > lastIndex + 11);
                }
            } catch (error) {
                console.error("SQLite load more error:", error);
            } finally {
                setIsFetchingMore(false);
            }
            return;
        }

        if (isMongoLocalEnabled) {
            try {
                const url = `${localServerUrl}/api/cash_settlements?filter=${filter}&limit=10&lastId=${lastDoc.id}`;
                const res = await fetch(url);
                const result = await res.json();
                if (result.success) {
                    const newList = [...settlements, ...(result.data || [])];
                    setSettlements(newList);
                    cachedSettlements = newList;
                    const last = result.data && result.data.length > 0 ? result.data[result.data.length - 1] : null;
                    setLastDoc(last);
                    setHasMore(result.data?.length === 10);
                }
            } catch (error) {
                console.error(error);
            } finally {
                setIsFetchingMore(false);
            }
            return;
        }

        const baseConstraints: any[] = [];
        if (businessId) baseConstraints.push(where('businessId', '==', businessId));
        let q = query(
            collection(db, 'cash_settlements'),
            ...baseConstraints,
            orderBy('settledAt', 'desc'),
            startAfter(lastDoc as QueryDocumentSnapshot<DocumentData>),
            limit(10)
        );

        try {
            const snapshot = await getDocs(q);
            const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            const newList = [...settlements, ...list];
            setSettlements(newList);
            cachedSettlements = newList;
            const last = snapshot.docs[snapshot.docs.length - 1] || null;
            setLastDoc(last);
            cachedLastDoc = last;
            setHasMore(snapshot.docs.length === 10);
        } catch (error) {
            console.error(error);
        } finally {
            setIsFetchingMore(false);
        }
    };

    const handleExportPDF = () => {
        generateCashTracePDF(settlements, {
            restaurantName: branding.restaurantName,
            primaryColor: branding.primaryColor,
            filter: filter
        });
    };

    const handleExportPendingPDF = () => {
        const staffDataForPDF = staffWithCash.map(staff => {
            const todaySettled = settlements
                .filter(s => s.staffId === staff.id && s.settledAt && startOfDay(new Date()).getTime() <= (s.settledAt.toDate?.().getTime() || 0))
                .reduce((acc, s) => acc + (Number(s.amount) || 0), 0);

            return {
                ...staff,
                settledToday: todaySettled
            };
        });

        generatePendingCashPDF(staffDataForPDF, {
            restaurantName: branding.restaurantName,
            primaryColor: branding.primaryColor,
            filter: 'outstanding'
        });
    };

    const handleDeleteSingle = async (logId: string) => {
        setConfirmModal({
            isOpen: true,
            staff: null,
            logId: logId,
            amount: 0,
            type: 'delete_single'
        });
    };

    const performDeleteSingle = async () => {
        if (!confirmModal.logId) return;
        setIsFetchingMore(true);
        try {
            if (isSqliteLocalEnabled) {
                const { sqliteService } = await import('../../services/sqliteService');
                await sqliteService.initialize();
                await sqliteService.run('DELETE FROM cashsettlements WHERE id = ?', [confirmModal.logId]);
                
                if (isSqliteCloudSyncEnabled && navigator.onLine) {
                    try {
                        await deleteDoc(doc(db, 'cash_settlements', confirmModal.logId));
                    } catch (fbErr) {
                        console.error('[Settlement Delete Sync] Firestore delete failed:', fbErr);
                    }
                }
            } else if (isMongoLocalEnabled) {
                const res = await fetch(`${localServerUrl}/api/cash_settlements/${confirmModal.logId}`, {
                    method: 'DELETE'
                });
                if (!res.ok) throw new Error("Delete failed");
            } else {
                await deleteDoc(doc(db, 'cash_settlements', confirmModal.logId));
            }
            setSettlements(prev => prev.filter(s => s.id !== confirmModal.logId));
            setConfirmModal({ isOpen: false, staff: null, logId: null, amount: 0, type: 'settle' });
        } catch (error) {
            console.error(error);
        } finally {
            setIsFetchingMore(false);
        }
    };

    const handleClearHistory = async () => {
        setConfirmModal({
            isOpen: true,
            staff: null,
            logId: null,
            amount: 0,
            type: 'clear'
        });
    };

    const performClear = async () => {
        setIsClearingHistory(true);
        try {
            if (isSqliteLocalEnabled) {
                const { sqliteService } = await import('../../services/sqliteService');
                await sqliteService.initialize();
                await sqliteService.run('DELETE FROM cashsettlements');
                
                if (isSqliteCloudSyncEnabled && navigator.onLine) {
                    try {
                        const baseConstraints: any[] = [];
                        if (businessId) baseConstraints.push(where('businessId', '==', businessId));
                        
                        const q = query(collection(db, 'cash_settlements'), ...baseConstraints, limit(500));
                        const snapshot = await getDocs(q);
                        const batch = writeBatch(db);
                        snapshot.docs.forEach((doc) => batch.delete(doc.ref));
                        await batch.commit();
                    } catch (fbErr) {
                        console.error('[Settlement Clear Sync] Firestore clear failed:', fbErr);
                    }
                }
            } else if (isMongoLocalEnabled) {
                const res = await fetch(`${localServerUrl}/api/cash_settlements`, {
                    method: 'DELETE'
                });
                if (!res.ok) throw new Error("Clear history failed");
            } else {
                const baseConstraints: any[] = [];
                if (businessId) baseConstraints.push(where('businessId', '==', businessId));
                
                const q = query(collection(db, 'cash_settlements'), ...baseConstraints, limit(500));
                const snapshot = await getDocs(q);
                const batch = writeBatch(db);
                snapshot.docs.forEach((doc) => batch.delete(doc.ref));
                await batch.commit();
            }
            setSettlements([]);
            cachedSettlements = [];
            setConfirmModal({ isOpen: false, staff: null, logId: null, amount: 0, type: 'settle' });
        } catch (error) {
            console.error(error);
        } finally {
            setIsClearingHistory(false);
        }
    };

    const openConfirmModal = (staff: Staff) => {
        const fullAmount = staff.walletBalance || 0;
        const inputAmount = Number(partialAmounts[staff.id]) || fullAmount;

        if (inputAmount <= 0) return;
        if (inputAmount > fullAmount) {
            alert(`Cannot collect more than ${fullAmount.toLocaleString()}`);
            return;
        }

        setConfirmModal({
            isOpen: true,
            staff,
            logId: null,
            amount: inputAmount,
            type: 'settle'
        });
    };

    const handleSettle = async () => {
        const { staff, amount } = confirmModal;
        if (!staff || amount <= 0) return;

        setIsSettling(staff.id);
        setConfirmModal(prev => ({ ...prev, isOpen: false }));

        try {
            if (isSqliteLocalEnabled) {
                const { sqliteService } = await import('../../services/sqliteService');
                await sqliteService.initialize();

                const settlementId = `settle_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                const settlementData = {
                    id: settlementId,
                    staffId: staff.id,
                    staffName: staff.displayName || staff.email || 'Unnamed Staff',
                    staffEmail: staff.email,
                    amount: amount,
                    settledAt: new Date().toISOString(),
                    settledBy: {
                        uid: currentUser?.uid,
                        name: (currentName === 'Admin' && currentRole === 'superadmin') ? 'Super Admin' : (currentName || 'Admin')
                    },
                    status: 'completed',
                    ...(businessId ? { businessId } : {})
                };

                await sqliteService.transaction(async (dbInstance) => {
                    // 1. Fetch current staff wallet balance
                    const staffRes = await dbInstance.query('SELECT data FROM admins WHERE id = ?', [staff.id]);
                    const staffRows = staffRes.values || [];
                    if (staffRows.length === 0) throw new Error("Staff member not found locally");
                    const currentStaffData = JSON.parse(staffRows[0].data);
                    
                    const currentBalance = currentStaffData.walletBalance || 0;
                    const finalDecrement = Math.min(amount, currentBalance);
                    currentStaffData.walletBalance = currentBalance - finalDecrement;
                    currentStaffData.lastSettledAt = new Date().toISOString();

                    const initialSyncStatus = isSqliteCloudSyncEnabled ? 'pending' : 'synced';

                    // Update staff record
                    await dbInstance.run(
                        'UPDATE admins SET data = ?, updatedAt = ? WHERE id = ?',
                        [JSON.stringify(currentStaffData), new Date().toISOString(), staff.id]
                    );

                    // 2. Add settlement record
                    await dbInstance.run(
                        'INSERT INTO cashsettlements (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?)',
                        [settlementId, JSON.stringify(settlementData), new Date().toISOString(), initialSyncStatus]
                    );

                    // 3. Add wallet log for staff
                    const walletLogStaffId = `log_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                    const walletLogStaffData = {
                        id: walletLogStaffId,
                        staffId: staff.id,
                        type: 'settlement',
                        amount: -finalDecrement,
                        settlementId: settlementId,
                        timestamp: new Date().toISOString(),
                        note: `Handed over cash to ${currentName || 'Admin'}`,
                        performedBy: { uid: currentUser?.uid, name: currentName || 'Admin' },
                        ...(businessId ? { businessId } : {})
                    };
                    await dbInstance.run(
                        'INSERT INTO walletlogs (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?)',
                        [walletLogStaffId, JSON.stringify(walletLogStaffData), new Date().toISOString(), initialSyncStatus]
                    );

                    // 4. Add wallet log for collector (if not superadmin)
                    if (currentUser?.email && currentRole !== 'superadmin') {
                        const adminEmail = currentUser.email.toLowerCase();
                        const adminRes = await dbInstance.query('SELECT data FROM admins WHERE id = ?', [adminEmail]);
                        const adminRows = adminRes.values || [];
                        if (adminRows.length > 0) {
                            const adminData = JSON.parse(adminRows[0].data);
                            const adminBalance = adminData.walletBalance || 0;
                            adminData.walletBalance = adminBalance + finalDecrement;
                            
                            await dbInstance.run(
                                'UPDATE admins SET data = ?, updatedAt = ? WHERE id = ?',
                                [JSON.stringify(adminData), new Date().toISOString(), adminEmail]
                            );

                            const walletLogCollectorId = `log_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                            const walletLogCollectorData = {
                                id: walletLogCollectorId,
                                staffId: adminEmail,
                                type: 'collection',
                                amount: finalDecrement,
                                settlementId: settlementId,
                                timestamp: new Date().toISOString(),
                                note: `Collected cash from ${staff.displayName || staff.email}`,
                                performedBy: { uid: currentUser?.uid, name: currentName || 'Admin' },
                                ...(businessId ? { businessId } : {})
                            };
                            await dbInstance.run(
                                'INSERT INTO walletlogs (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?)',
                                [walletLogCollectorId, JSON.stringify(walletLogCollectorData), new Date().toISOString(), initialSyncStatus]
                            );
                        }
                    }
                });

                // Sync directly to Firestore if online
                if (isSqliteCloudSyncEnabled && navigator.onLine) {
                    try {
                        const { doc, writeBatch, Timestamp } = await import('firebase/firestore');
                        const batch = writeBatch(db);

                        // Upload settlement
                        const fbSettleData: any = { ...settlementData };
                        fbSettleData.settledAt = Timestamp.now();
                        batch.set(doc(db, 'cash_settlements', settlementId), fbSettleData);

                        // Upload staff updates
                        const finalDecrement = Math.min(amount, staff.walletBalance || 0);
                        const staffRef = doc(db, 'admins', staff.id);
                        batch.update(staffRef, {
                            walletBalance: increment(-finalDecrement),
                            lastSettledAt: serverTimestamp()
                        });

                        // Upload staff wallet log
                        const walletLogStaffId = `log_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                        batch.set(doc(db, 'wallet_logs', walletLogStaffId), {
                            staffId: staff.id,
                            type: 'settlement',
                            amount: -finalDecrement,
                            settlementId: settlementId,
                            timestamp: serverTimestamp(),
                            note: `Handed over cash to ${currentName || 'Admin'}`,
                            performedBy: { uid: currentUser?.uid, name: currentName || 'Admin' },
                            ...(businessId ? { businessId } : {})
                        });

                        // Upload collector updates
                        if (currentUser?.email && currentRole !== 'superadmin') {
                            const adminEmail = currentUser.email.toLowerCase();
                            batch.update(doc(db, 'admins', adminEmail), {
                                walletBalance: increment(finalDecrement)
                            });

                            const walletLogCollectorId = `log_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                            batch.set(doc(db, 'wallet_logs', walletLogCollectorId), {
                                staffId: adminEmail,
                                type: 'collection',
                                amount: finalDecrement,
                                settlementId: settlementId,
                                timestamp: serverTimestamp(),
                                note: `Collected cash from ${staff.displayName || staff.email}`,
                                performedBy: { uid: currentUser?.uid, name: currentName || 'Admin' },
                                ...(businessId ? { businessId } : {})
                            });
                        }

                        await batch.commit();

                        const syncDate = new Date().toISOString();
                        await sqliteService.run('UPDATE cashsettlements SET syncStatus = ?, updatedAt = ? WHERE id = ?', ['synced', syncDate, settlementId]);
                        await sqliteService.run('UPDATE walletlogs SET syncStatus = ?, updatedAt = ? WHERE syncStatus = ?', ['synced', syncDate, 'pending']);
                    } catch (fbErr) {
                        console.error('[Settlement SQLite Cloud Sync failed]', fbErr);
                    }
                }

                // Update UI state immediately
                setSettlements(prev => [settlementData, ...prev].slice(0, 10));

                if (onRefresh) onRefresh();
            } else if (isMongoLocalEnabled) {
                const payload = {
                    staffId: staff.id,
                    staffName: staff.displayName || staff.email || 'Unnamed Staff',
                    staffEmail: staff.email,
                    amount: amount,
                    settledAt: new Date(),
                    settledBy: {
                        uid: currentUser?.uid,
                        email: currentUser?.email,
                        name: (currentName === 'Admin' && currentRole === 'superadmin') ? 'Super Admin' : (currentName || 'Admin')
                    },
                    status: 'completed'
                };

                console.log("Saving Settlement to Mongo:", payload);

                const res = await fetch(`${localServerUrl}/api/cash_settlements`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                
                const result = await res.json();
                if (!result.success) throw new Error(result.error || "Settlement failed");
                
                // Locally update settlements list
                setSettlements(prev => [result.data, ...prev].slice(0, 10));

                // Trigger parent refresh to update balances immediately
                if (onRefresh) onRefresh();

            } else {
                const settlementRef = await addDoc(collection(db, 'cash_settlements'), {
                    staffId: staff.id,
                    staffName: staff.displayName || staff.email || 'Unnamed Staff',
                    staffEmail: staff.email,
                    amount: amount,
                    settledAt: serverTimestamp(),
                    settledBy: {
                        uid: currentUser?.uid,
                        name: (currentName === 'Admin' && currentRole === 'superadmin') ? 'Super Admin' : (currentName || 'Admin')
                    },
                    status: 'completed',
                    ...(businessId ? { businessId } : {})
                });

                const staffRef = doc(db, 'admins', staff.id);
                const currentBalance = staff.walletBalance || 0;
                const finalDecrement = Math.min(amount, currentBalance);

                await updateDoc(staffRef, {
                    walletBalance: increment(-finalDecrement),
                    lastSettledAt: serverTimestamp()
                });

                await addDoc(collection(db, 'wallet_logs'), {
                    staffId: staff.id,
                    type: 'settlement',
                    amount: -finalDecrement,
                    settlementId: settlementRef.id,
                    timestamp: serverTimestamp(),
                    note: `Handed over cash to ${currentName || 'Admin'}`,
                    performedBy: { uid: currentUser?.uid, name: currentName || 'Admin' },
                    ...(businessId ? { businessId } : {})
                });

                if (currentUser?.email && currentRole !== 'superadmin') {
                    const adminEmail = currentUser.email.toLowerCase();
                    const adminRef = doc(db, 'admins', adminEmail);
                    await updateDoc(adminRef, {
                        walletBalance: increment(finalDecrement)
                    });

                    await addDoc(collection(db, 'wallet_logs'), {
                        staffId: adminEmail,
                        type: 'collection',
                        amount: finalDecrement,
                        settlementId: settlementRef.id,
                        timestamp: serverTimestamp(),
                        note: `Collected cash from ${staff.displayName || staff.email}`,
                        performedBy: { uid: currentUser?.uid, name: currentName || 'Admin' },
                        ...(businessId ? { businessId } : {})
                    });
                }
            }

            setPartialAmounts(prev => {
                const updated = { ...prev };
                delete updated[staff.id];
                return updated;
            });

        } catch (error) {
            console.error("Settlement Error:", error);
        } finally {
            setIsSettling(null);
            setConfirmModal({ isOpen: false, staff: null, logId: null, amount: 0, type: 'settle' });
        }
    };

    if (loading) return (
        <div className="flex flex-col items-center justify-center py-20 animate-pulse">
            <div className="size-10 rounded-full border-2 border-primary border-t-transparent animate-spin mb-4"></div>
            <p className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">Synchronizing Wallets...</p>
        </div>
    );

    return (
        <div className="space-y-8 animate-in fade-in duration-700">
            {/* 🏆 COMPACT HERO STATS */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                <div className="relative group overflow-hidden rounded-3xl border border-white/5 bg-surface p-6 shadow-xl leading-none">
                    <div className="relative z-10">
                        <p className="text-[9px] font-black uppercase tracking-[0.2em] text-text-muted opacity-50 mb-4">Total in field</p>
                        <h2 className="text-2xl font-black text-text-main tracking-tighter">
                            {totalCashInField.toLocaleString()}
                        </h2>
                        <div className="mt-4 flex items-center gap-2 px-2 py-1 bg-green-500/5 border border-green-500/10 rounded-lg w-fit">
                            <TrendingDown size={12} className="text-green-500" />
                            <span className="text-[8px] font-black text-green-500 uppercase tracking-widest">Active Total</span>
                        </div>
                    </div>
                </div>

                <div className="relative group overflow-hidden rounded-3xl border border-white/5 bg-surface p-6 shadow-xl leading-none">
                    <div className="relative z-10">
                        <p className="text-[9px] font-black uppercase tracking-[0.2em] text-text-muted opacity-50 mb-4">Collectors</p>
                        <h2 className="text-2xl font-black text-text-main tracking-tighter">
                            {staffWithCash.length}
                        </h2>
                        <p className="mt-4 text-[8px] font-black text-text-muted uppercase tracking-widest opacity-40">
                            Holding Personnel
                        </p>
                    </div>
                </div>

                <div className="hidden lg:flex relative rounded-3xl border border-border-subtle bg-dark/20 p-6 flex-col justify-center">
                    <p className="text-[9px] font-bold text-text-muted uppercase tracking-[0.1em] leading-relaxed opacity-60">
                        Manage cash handovers with real-time logs and individual record management.
                    </p>
                </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-10 items-start">

                {/* 💳 LEFT: PENDING HANDOVERS */}
                <div className="xl:col-span-7 space-y-6">
                    <header className="flex items-center justify-between px-2">
                        <h3 className="text-xs font-black uppercase text-primary tracking-[0.2em] flex items-center gap-3">
                            <span className="size-2 bg-primary rounded-full animate-pulse"></span>
                            Awaiting Handover
                        </h3>
                        <button
                            onClick={handleExportPendingPDF}
                            disabled={staffWithCash.length === 0}
                            className="flex items-center gap-2 text-[9px] font-black text-primary/60 uppercase tracking-widest hover:text-primary transition-colors cursor-pointer disabled:opacity-30"
                        >
                            <FileDown size={12} /> Outstanding PDF
                        </button>
                    </header>

                    {staffWithCash.length === 0 ? (
                        <div className="bg-surface/50 border-2 border-dashed border-border-subtle rounded-3xl p-16 text-center">
                            <SearchX size={24} className="mx-auto text-text-muted/20 mb-4" />
                            <p className="text-[9px] text-text-muted font-bold uppercase tracking-[0.2em] opacity-40">All collection wallets are at zero.</p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 gap-3">
                            {staffWithCash.map((staff) => (
                                <div key={staff.id} className="group relative bg-surface border border-border-subtle rounded-3xl p-4 hover:border-primary/30 transition-all duration-300 shadow-sm hover:shadow-xl">
                                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                                        <div className="flex items-center gap-4">
                                            <div className="size-10 rounded-xl bg-dark border border-border-subtle flex items-center justify-center text-primary font-black text-base transition-transform group-hover:scale-105">
                                                {(staff.displayName?.[0] || staff.email?.[0] || 'S').toUpperCase()}
                                            </div>
                                            <div className="flex flex-col">
                                                <h4 className="font-black text-text-main uppercase text-xs truncate group-hover:text-primary transition-colors">{staff.displayName || staff.email || 'Unnamed Staff'}</h4>
                                                <p className="text-[8px] text-text-muted font-bold uppercase tracking-widest opacity-50">{staff.role}</p>
                                            </div>
                                        </div>

                                        <div className="flex items-center justify-between md:justify-end gap-4">
                                            <div className="flex flex-col md:items-end">
                                                <p className="text-[7px] font-bold text-text-muted uppercase mb-0.5 opacity-40">Wallet Balance</p>
                                                <span className="text-lg font-black text-text-main tracking-tighter">{staff.walletBalance?.toLocaleString()}</span>
                                                {(() => {
                                                    const todaySettled = settlements
                                                        .filter(s => s.staffId === staff.id && s.settledAt && startOfDay(new Date()).getTime() <= (s.settledAt.toDate?.().getTime() || 0))
                                                        .reduce((acc, s) => acc + (Number(s.amount) || 0), 0);

                                                    return todaySettled > 0 ? (
                                                        <span className="text-[7px] font-black text-green-500 uppercase tracking-widest mt-1">
                                                            Already Settled: {todaySettled.toLocaleString()}
                                                        </span>
                                                    ) : null;
                                                })()}
                                            </div>

                                            <div className="flex flex-col items-end gap-1">
                                                <div className="flex items-center gap-2 bg-dark/40 p-1.5 rounded-xl border border-white/5 shadow-inner">
                                                    <div className="flex flex-col px-2">
                                                        <span className="text-[7px] text-text-muted font-bold uppercase tracking-widest opacity-40">Amount Collected</span>
                                                        <input
                                                            type="number"
                                                            placeholder={staff.walletBalance?.toString()}
                                                            value={partialAmounts[staff.id] || ''}
                                                            onChange={(e) => setPartialAmounts(prev => ({ ...prev, [staff.id]: e.target.value }))}
                                                            className="w-24 bg-transparent border-none outline-none text-right text-xs font-black text-primary placeholder:opacity-30"
                                                        />
                                                    </div>
                                                    <button
                                                        disabled={isSettling === staff.id}
                                                        onClick={() => openConfirmModal(staff)}
                                                        className="h-8 px-4 bg-primary text-black rounded-lg text-[9px] font-black uppercase tracking-widest hover:bg-primary-dark transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                                                    >
                                                        {isSettling === staff.id ? <div className="size-3 border-2 border-black border-t-transparent rounded-full animate-spin"></div> : <CheckCircle2 size={12} />}
                                                        Collect
                                                    </button>
                                                </div>
                                                {partialAmounts[staff.id] && Number(partialAmounts[staff.id]) > 0 && (
                                                    <p className="text-[8px] font-black text-text-muted uppercase tracking-widest px-2">
                                                        Remaining: <span className="text-text-main">
                                                            {((staff.walletBalance || 0) - Number(partialAmounts[staff.id])).toLocaleString()}
                                                        </span>
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* 📜 RIGHT: HISTORY WITH FILTERS */}
                <div className="xl:col-span-5 space-y-6">
                    <header className="flex flex-col gap-4 px-2">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <History size={16} className="text-text-muted" />
                                <h3 className="text-xs font-black uppercase text-text-muted tracking-widest">Recent Activity</h3>
                            </div>
                            <div className="flex items-center gap-4">
                                <button
                                    onClick={handleExportPDF}
                                    disabled={settlements.length === 0}
                                    className="flex items-center gap-2 text-[9px] font-black text-primary uppercase tracking-widest hover:text-primary-dark transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                                >
                                    <FileDown size={12} /> Export PDF
                                </button>
                                <button
                                    onClick={handleClearHistory}
                                    className="flex items-center gap-2 text-[9px] font-black text-red-500/60 uppercase tracking-widest hover:text-red-500 transition-colors cursor-pointer"
                                >
                                    <Trash2 size={12} /> Clear All
                                </button>
                            </div>
                        </div>

                        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                            {(['all', 'today', 'yesterday', 'week'] as TimeFilter[]).map((t) => (
                                <button
                                    key={t}
                                    onClick={() => setFilter(t)}
                                    className={`px-3 py-1.5 rounded-lg text-[8px] font-black uppercase tracking-widest transition-all cursor-pointer whitespace-nowrap border ${filter === t
                                        ? 'bg-primary border-primary text-black shadow-lg shadow-primary/10'
                                        : 'bg-surface border-border-subtle text-text-muted hover:border-text-muted/30'}`}
                                >
                                    {t === 'week' ? 'Last 7 Days' : t}
                                </button>
                            ))}
                        </div>
                    </header>

                    <div className="bg-surface border border-border-subtle rounded-3xl overflow-hidden shadow-xl">
                        <div className="divide-y border-border-subtle">
                            {settlements.map((s) => (
                                <div key={s.id} className="group p-4 hover:bg-dark/40 transition-all duration-300 relative">
                                    <div className="absolute top-4 right-4 flex items-center gap-2">
                                        <button
                                            onClick={() => alert('Settlement voucher printing coming soon!')}
                                            className="text-text-muted/40 hover:text-primary transition-all cursor-pointer"
                                            title="Print Voucher"
                                        >
                                            <Printer size={14} />
                                        </button>
                                        <button
                                            onClick={() => handleDeleteSingle(s.id)}
                                            className="text-text-muted/40 hover:text-red-500 transition-all cursor-pointer"
                                            title="Delete Record"
                                        >
                                            <XCircle size={14} />
                                        </button>
                                    </div>

                                    <div className="flex items-center justify-between mb-2 pr-6">
                                        <span className="text-[10px] font-black text-text-main uppercase">{s.staffName}</span>
                                        <span className="text-sm font-black text-green-500 tracking-tighter">+{s.amount?.toLocaleString()}</span>
                                    </div>
                                    <div className="flex items-center justify-between text-[8px]">
                                        <div className="flex items-center gap-1.5 text-text-muted/60 font-bold uppercase tracking-widest">
                                            <Calendar size={10} />
                                            {s.settledAt ? format(
                                                s.settledAt.toDate ? s.settledAt.toDate() : new Date(s.settledAt), 
                                                'dd MMM • hh:mm a'
                                            ) : 'Now'}
                                        </div>
                                        <div className="text-primary/60 font-black uppercase tracking-[0.1em] flex items-center gap-1">
                                            <BadgeCheck size={10} /> {s.settledBy?.name || 'Admin'}
                                        </div>
                                    </div>
                                </div>
                            ))}

                            {settlements.length === 0 && (
                                <div className="p-12 text-center opacity-40 italic text-[9px] font-black uppercase tracking-widest">No history found.</div>
                            )}
                        </div>

                        {hasMore && settlements.length > 0 && (
                            <button
                                onClick={handleLoadMore}
                                disabled={isFetchingMore}
                                className="w-full p-4 bg-dark/20 text-[9px] font-black uppercase text-text-muted tracking-widest hover:bg-dark transition-colors cursor-pointer border-t border-border-subtle flex items-center justify-center gap-2"
                            >
                                {isFetchingMore ? <div className="size-3 border-2 border-text-muted border-t-transparent rounded-full animate-spin"></div> : <ChevronDown size={14} />}
                                Load More History
                            </button>
                        )}
                    </div>
                </div>
            </div>

            <ConfirmationModal
                isOpen={confirmModal.isOpen}
                onClose={() => setConfirmModal({ isOpen: false, staff: null, logId: null, amount: 0, type: 'settle' })}
                onConfirm={confirmModal.type === 'settle' ? handleSettle : confirmModal.type === 'clear' ? performClear : performDeleteSingle}
                title={confirmModal.type === 'settle' ? "Confirm Receipt" : confirmModal.type === 'clear' ? "Clear All History" : "Delete Record"}
                message={
                    confirmModal.type === 'settle' ? `Are you sure you received ${confirmModal.amount.toLocaleString()} from ${confirmModal.staff?.displayName}?` :
                        confirmModal.type === 'clear' ? "This will permanently delete ALL settlement logs. Proceed?" :
                            "Are you sure you want to delete this specific settlement record?"
                }
                confirmText={
                    confirmModal.type === 'settle' ? "Confirm" :
                        confirmModal.type === 'clear' ? (isClearingHistory ? "Clearing..." : "Delete All") :
                            "Delete Record"
                }
                variant={confirmModal.type === 'settle' ? "primary" : "danger"}
                isLoading={confirmModal.type === 'settle' ? (isSettling === confirmModal.staff?.id) : (isClearingHistory || isFetchingMore)}
            />
        </div>
    );
}
