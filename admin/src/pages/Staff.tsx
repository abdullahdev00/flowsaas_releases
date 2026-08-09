import { useState, useEffect } from 'react';
import { db } from '../firebase';
import {
    collection,
    onSnapshot,
    doc,
    setDoc,
    deleteDoc,
    query,
    where,
    serverTimestamp,
    writeBatch,
    getDocs,
    Timestamp
} from 'firebase/firestore';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword, signOut } from 'firebase/auth';
import { firebaseConfig } from '../firebase';
import ConfirmationModal from '../components/ui/ConfirmationModal';
import { useAuth } from '../context/AuthContext';
import { useMenuStore } from '../store/useMenuStore';
import { useSearch } from '../context/SearchContext';
import { useNotificationStore } from '../store/useNotificationStore';
import { useLocalServerStore } from '../store/useLocalServerStore';
import {
    UserPlus,
    Lock,
    Calendar,
    Users,
    Banknote
} from 'lucide-react';
import { format } from 'date-fns';

import StaffList from '../components/staff/StaffList';
import StaffAttendance from '../components/staff/StaffAttendance';
import StaffModal from '../components/staff/StaffModal';
import StaffAnalytics from '../components/staff/StaffAnalytics';
import StaffCashReconciliation from '../components/staff/StaffCashReconciliation';
import ShiftManagement from '../components/staff/ShiftManagement';
import CheckoutModal from '../components/staff/CheckoutModal';
import StaffWalletHistory from '../components/staff/StaffWalletHistory';
import StaffDetailModal from '../components/staff/StaffDetailModal';
import type { CheckoutResult } from '../components/staff/CheckoutModal';
import type { Staff, AttendanceRecord, Shift } from '../components/staff/types';
import { Clock } from 'lucide-react';

// IDs for superadmin permission assignment
const ALL_PAGE_IDS = [
    'dashboard', 'orders', 'kitchen', 'dispatch', 'order-taker',
    'tables', 'menu-managment', 'deals', 'coupons', 'customers',
    'inventory', 'expenses', 'suppliers', 'staff', 'analytics',
    'settings', 'receipt-settings', 'display-settings', 'pickup-status', 'health', 'finance', 'caller-id'
];

export default function StaffManagement() {
    const { role, user, name, activeBranchId, businessId, isFirebaseLegacy } = useAuth();
    const { isMongoLocalEnabled, localServerUrl, isSqliteLocalEnabled, isSqliteCloudSyncEnabled } = useLocalServerStore();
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

    const fetchSqliteData = async () => {
        try {
            const { sqliteService } = await import('../services/sqliteService');
            await sqliteService.initialize();

            // 1. Fetch Admins
            const adminRows = await sqliteService.query('SELECT data FROM admins');
            const admins = adminRows.map(r => JSON.parse(r.data)) as Staff[];
            const list = admins.filter((data: any) => {
                const isDev = data.isDeveloper === true || 
                            String(data.isDeveloper).toLowerCase() === 'true' ||
                            data.isdeveloper === true ||
                            String(data.isdeveloper).toLowerCase() === 'true';
                
                const isSelf = data.email && user?.email && 
                             data.email.toLowerCase().trim() === user.email.toLowerCase().trim();
                
                // Superadmins see everyone; others see non-developers + themselves
                if (role === 'superadmin') return true;
                return (!isDev || isSelf);
            });
            list.sort((a, b) => (a.displayName || '').localeCompare(b.displayName || ''));
            setStaffList(prev => JSON.stringify(prev) === JSON.stringify(list) ? prev : list);

            // 2. Fetch Categories
            const catRows = await sqliteService.query('SELECT data FROM categories');
            const cats = catRows.map(r => JSON.parse(r.data));
            const filteredCats = cats.filter((data: any) => {
                if (isFirebaseLegacy) return true;
                if (!businessId) return true;
                return !data.businessId || data.businessId === businessId;
            });
            filteredCats.sort((a: any, b: any) => (a.order || 0) - (b.order || 0));
            setCategories(prev => JSON.stringify(prev) === JSON.stringify(filteredCats) ? prev : filteredCats);

            // 3. Fetch Finance Accounts from SQLite
            const accountsRows = await sqliteService.query('SELECT data FROM financeaccounts');
            const accountsList = accountsRows.map(r => JSON.parse(r.data)).filter((data: any) => {
                if (isFirebaseLegacy) return true;
                if (!businessId) return true;
                return !data.businessId || data.businessId === businessId;
            });
            accountsList.sort((a: any, b: any) => (a.name || '').localeCompare(b.name || ''));
            setFinanceAccounts(prev => JSON.stringify(prev) === JSON.stringify(accountsList) ? prev : accountsList);

            // 4. Fetch Shifts from SQLite
            const shiftsRows = await sqliteService.query('SELECT data FROM shifts');
            const shiftsList = shiftsRows.map(r => JSON.parse(r.data)).filter((data: any) => {
                if (isFirebaseLegacy) return true;
                if (!businessId) return true;
                return !data.businessId || data.businessId === businessId;
            }) as Shift[];
            shiftsList.sort((a: any, b: any) => (a.startTime || '').localeCompare(b.startTime || ''));
            setShifts(prev => JSON.stringify(prev) === JSON.stringify(shiftsList) ? prev : shiftsList);

            setLoading(false);
        } catch (error) {
            console.error('Error fetching SQLite staff data:', error);
        }
    };

    const fetchSqliteAttendance = async () => {
        try {
            const { sqliteService } = await import('../services/sqliteService');
            await sqliteService.initialize();

            const dateStr = format(selectedDate, 'yyyy-MM-dd');
            const rows = await sqliteService.query('SELECT data FROM staffattendances');
            const allRecords = rows.map(r => JSON.parse(r.data)) as AttendanceRecord[];

            // Filter by selected date, activeBranchId, and businessId
            const dateFiltered = allRecords.filter(r => r.date === dateStr);
            const branchFiltered = activeBranchId && activeBranchId !== 'all'
                ? dateFiltered.filter(r => r.branchId === activeBranchId)
                : dateFiltered;
            const businessFiltered = branchFiltered.filter(r => {
                if (isFirebaseLegacy) return true;
                if (!businessId) return true;
                return !r.businessId || r.businessId === businessId;
            });

            const records: Record<string, AttendanceRecord> = {};
            let stats = { present: 0, absent: 0, leave: 0, total: 0 };

            businessFiltered.forEach((data: AttendanceRecord) => {
                records[data.staffEmail] = data;
                if (data.status === 'present' || data.status === 'half-day') stats.present++;
                if (data.status === 'absent') stats.absent++;
                if (data.status === 'leave') stats.leave++;
            });

            setAttendanceRecords(prev => JSON.stringify(prev) === JSON.stringify(records) ? prev : records);
            setAttendanceStats(prev => JSON.stringify(prev) === JSON.stringify({ ...stats, total: businessFiltered.length }) ? prev : { ...stats, total: businessFiltered.length });
        } catch (error) {
            console.error('Error fetching SQLite attendance:', error);
        }
    };
    const { searchQuery } = useSearch();
    const addNotification = useNotificationStore((state) => state.addNotification);

    // State
    const [staffList, setStaffList] = useState<Staff[]>([]);
    const [categories, setCategories] = useState<any[]>([]);
    const [financeAccounts, setFinanceAccounts] = useState<any[]>([]);
    const { branches } = useMenuStore();
    const [loading, setLoading] = useState(true);

    // View Toggle: 'directory' | 'attendance' | 'cash' | 'shifts'
    const [currentView, setCurrentView] = useState<'directory' | 'attendance' | 'cash' | 'shifts'>('directory');
    const [shifts, setShifts] = useState<Shift[]>([]);

    // Attendance State
    const [selectedDate, setSelectedDate] = useState(new Date());
    const [attendanceRecords, setAttendanceRecords] = useState<Record<string, AttendanceRecord>>({});
    const [attendanceStats, setAttendanceStats] = useState({ present: 0, absent: 0, leave: 0, total: 0 });

    // Modal State
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingStaff, setEditingStaff] = useState<Staff | null>(null);
    const [confirmModal, setConfirmModal] = useState({
        isOpen: false,
        staffId: '',
        title: '',
        message: ''
    });
    const [analyticsStaff, setAnalyticsStaff] = useState<Staff | null>(null);
    const [checkoutStaff, setCheckoutStaff] = useState<Staff | null>(null);
    const [walletHistoryStaff, setWalletHistoryStaff] = useState<Staff | null>(null);
    const [detailStaff, setDetailStaff] = useState<Staff | null>(null);

    const { sync: syncMenu, unsync: unsyncMenu } = useMenuStore();

    const fetchLocalData = async () => {
        try {
            const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);

            // Fetch Admins
            let data: any[] = [];
            if (isTauri && isMongoLocalEnabled) {
                const { mongoService } = await import('../services/mongoService');
                data = await mongoService.find('admins').catch(() => []);
            } else {
                const adminsRes = await fetch(`${localServerUrl}/api/admins`);
                if (adminsRes.ok) {
                    const result = await adminsRes.json();
                    data = result.data || [];
                }
            }

            const list = data.filter((item: any) => {
                const isDev = item.isDeveloper === true || 
                            String(item.isDeveloper).toLowerCase() === 'true' ||
                            item.isdeveloper === true ||
                            String(item.isdeveloper).toLowerCase() === 'true';
                
                const isSelf = item.email && user?.email && 
                             item.email.toLowerCase().trim() === user.email.toLowerCase().trim();
                
                if (role === 'superadmin') return true;
                return (!isDev || isSelf);
            }) as Staff[];
            list.sort((a, b) => (a.displayName || '').localeCompare(b.displayName || ''));
            setStaffList(prev => JSON.stringify(prev) === JSON.stringify(list) ? prev : list);

            // Fetch Categories
            let catList: any[] = [];
            if (isTauri && isMongoLocalEnabled) {
                const { mongoService } = await import('../services/mongoService');
                catList = await mongoService.find('categories').catch(() => []);
            } else {
                const catsRes = await fetch(`${localServerUrl}/api/categories`);
                if (catsRes.ok) {
                    const result = await catsRes.json();
                    catList = result.data || [];
                }
            }
            catList.sort((a: any, b: any) => (a.order || 0) - (b.order || 0));
            setCategories(prev => JSON.stringify(prev) === JSON.stringify(catList) ? prev : catList);

            // Fetch Finance Accounts
            const accountsRes = await fetch(`${localServerUrl}/api/finance_accounts`);
            if (accountsRes.ok) {
                const result = await accountsRes.json();
                const list = result.data || [];
                list.sort((a: any, b: any) => (a.name || '').localeCompare(b.name || ''));
                setFinanceAccounts(prev => JSON.stringify(prev) === JSON.stringify(list) ? prev : list);
            }

            // Fetch Shifts
            const shiftsRes = await fetch(`${localServerUrl}/api/shifts`);
            if (shiftsRes.ok) {
                const result = await shiftsRes.json();
                const list = result.data || [];
                list.sort((a: any, b: any) => (a.startTime || '').localeCompare(b.startTime || ''));
                setShifts(prev => JSON.stringify(prev) === JSON.stringify(list) ? prev : list);
            }

            setLoading(false);
        } catch (error) {
            console.error('Error fetching local staff data:', error);
        }
    };

    const fetchLocalAttendance = async () => {
        try {
            const dateStr = format(selectedDate, 'yyyy-MM-dd');
            let url = `${localServerUrl}/api/staff_attendance?date=${dateStr}`;
            if (activeBranchId && activeBranchId !== 'all') {
                url += `&branchId=${activeBranchId}`;
            }
            
            const res = await fetch(url);
            if (res.ok) {
                const result = await res.json();
                const data = result.data || [];
                const records: Record<string, AttendanceRecord> = {};
                let stats = { present: 0, absent: 0, leave: 0, total: 0 };

                data.forEach((data: AttendanceRecord) => {
                    records[data.staffEmail] = data;
                    if (data.status === 'present' || data.status === 'half-day') stats.present++;
                    if (data.status === 'absent') stats.absent++;
                    if (data.status === 'leave') stats.leave++;
                });

                setAttendanceRecords(prev => JSON.stringify(prev) === JSON.stringify(records) ? prev : records);
                setAttendanceStats(prev => JSON.stringify(prev) === JSON.stringify({ ...stats, total: data.length }) ? prev : { ...stats, total: data.length });
            }
        } catch (error) {
            console.error('Error fetching local attendance:', error);
        }
    };

    // Fetch Data
    useEffect(() => {
        if (isSqliteLocalEnabled) {
            fetchSqliteData();
            const interval = setInterval(fetchSqliteData, 5000);
            return () => clearInterval(interval);
        }

        if (isMongoLocalEnabled) {
            fetchLocalData();
            const interval = setInterval(fetchLocalData, 1000);
            return () => clearInterval(interval);
        } else {
            syncMenu('staff-page', activeBranchId);

            const unsubscribeAdmins = onSnapshot(query(collection(db, 'admins')), (snapshot) => {
                const list = snapshot.docs
                    .map(doc => ({
                        id: doc.id,
                        ...doc.data()
                    }))
                    .filter((data: any) => {
                        // Business isolation
                        if (!isFirebaseLegacy && businessId && data.businessId && data.businessId !== businessId) return false;
                        
                        // Developer isolation
                        const isDev = (
                            data.isDeveloper === true || 
                            String(data.isDeveloper).toLowerCase() === 'true' ||
                            data.isdeveloper === true ||
                            String(data.isdeveloper).toLowerCase() === 'true'
                        );
                        const isSelf = data.email && user?.email && data.email.toLowerCase() === user.email.toLowerCase();
                        
                        return !isDev || isSelf;
                    }) as Staff[];

                list.sort((a, b) => (a.displayName || '').localeCompare(b.displayName || ''));
                setStaffList(list);
                setLoading(false);
            }, (err) => console.error("Admins snapshot error:", err));

            const unsubscribeCats = onSnapshot(collection(db, 'categories'), (snapshot) => {
                const list = snapshot.docs.map(doc => ({
                    id: doc.id,
                    ...doc.data()
                })).filter((data: any) => {
                    if (isFirebaseLegacy) return true;
                    if (!businessId) return true;
                    return !data.businessId || data.businessId === businessId;
                });
                list.sort((a: any, b: any) => (a.order || 0) - (b.order || 0));
                setCategories(list);
            }, (err) => console.error("Categories snapshot error:", err));

            const unsubscribeAccounts = onSnapshot(collection(db, 'finance_accounts'), (snapshot) => {
                const list = snapshot.docs.map(doc => ({
                    id: doc.id,
                    ...doc.data()
                })).filter((data: any) => {
                    if (isFirebaseLegacy) return true;
                    if (!businessId) return true;
                    return !data.businessId || data.businessId === businessId;
                });
                list.sort((a: any, b: any) => (a.name || '').localeCompare(b.name || ''));
                setFinanceAccounts(list);
            }, (err) => console.error("Accounts snapshot error:", err));

            const unsubscribeShifts = onSnapshot(collection(db, 'shifts'), (snapshot) => {
                const list = snapshot.docs.map(doc => ({
                    id: doc.id,
                    ...doc.data()
                })) as Shift[];

                const filteredList = list.filter(shift => {
                    if (isFirebaseLegacy) return true;
                    if (!businessId) return true;
                    return !shift.businessId || shift.businessId === businessId;
                });

                filteredList.sort((a, b) => (a.startTime || '').localeCompare(b.startTime || ''));
                setShifts(filteredList);
            }, (err) => console.error("Shifts snapshot error:", err));

            return () => {
                unsubscribeAdmins();
                unsubscribeCats();
                unsubscribeAccounts();
                unsubscribeShifts();
                unsyncMenu('staff-page');
            };
        }
    }, [activeBranchId, syncMenu, unsyncMenu, isMongoLocalEnabled, localServerUrl, businessId, isFirebaseLegacy, isSqliteLocalEnabled]);

    // Attendance logic with branch context
    useEffect(() => {
        if (isSqliteLocalEnabled) {
            fetchSqliteAttendance();
            const interval = setInterval(fetchSqliteAttendance, 5000);
            return () => clearInterval(interval);
        }

        if (isMongoLocalEnabled) {
            fetchLocalAttendance();
            const interval = setInterval(fetchLocalAttendance, 1000);
            return () => clearInterval(interval);
        } else {
            const dateStr = format(selectedDate, 'yyyy-MM-dd');
            let q;
            if (!activeBranchId || activeBranchId === 'all') {
                q = query(collection(db, 'staff_attendance'), where('date', '==', dateStr));
            } else {
                q = query(collection(db, 'staff_attendance'), where('date', '==', dateStr), where('branchId', '==', activeBranchId));
            }

            const unsubscribe = onSnapshot(q, (snapshot) => {
                const records: Record<string, AttendanceRecord> = {};
                let stats = { present: 0, absent: 0, leave: 0, total: 0 };

                snapshot.docs.forEach(doc => {
                    const data = doc.data() as AttendanceRecord;
                    records[data.staffEmail] = data;

                    if (data.status === 'present' || data.status === 'half-day') stats.present++;
                    if (data.status === 'absent') stats.absent++;
                    if (data.status === 'leave') stats.leave++;
                });

                setAttendanceRecords(records);
                setAttendanceStats({ ...stats, total: snapshot.size });
            });

            return () => unsubscribe();
        }
    }, [selectedDate, activeBranchId, isMongoLocalEnabled, localServerUrl, isSqliteLocalEnabled]);

    // Handlers
    const handleMarkAttendance = async (staff: Staff, status: AttendanceRecord['status']) => {
        const dateStr = format(selectedDate, 'yyyy-MM-dd');
        const monthStr = format(selectedDate, 'yyyy-MM');
        const docId = `${staff.email}_${dateStr}`;
        const isRemoving = attendanceRecords[staff.email]?.status === status;

        // Optimistic Update
        const previousRecords = { ...attendanceRecords };
        if (isRemoving) {
            const newRecords = { ...attendanceRecords };
            delete newRecords[staff.email];
            setAttendanceRecords(newRecords);
        } else {
            const newRecord: any = {
                id: docId,
                staffEmail: staff.email,
                ...(businessId ? { businessId } : {}),
                staffName: staff.displayName,
                date: dateStr,
                month: monthStr,
                status,
                branchId: activeBranchId === 'all' ? (staff.branchAccess?.[0] || 'general') : activeBranchId,
                markedAt: new Date().toISOString(),
                markedBy: name || user?.displayName || user?.email || 'admin'
            };
            setAttendanceRecords({ ...attendanceRecords, [staff.email]: newRecord });
        }

        if (isSqliteLocalEnabled) {
            try {
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.initialize();

                if (isRemoving) {
                    await sqliteService.run('DELETE FROM staffattendances WHERE id = ?', [docId]);
                    if (isSqliteCloudSyncEnabled && isOnline) {
                        await deleteDoc(doc(db, 'staff_attendance', docId));
                    }
                } else {
                    const record: any = {
                        id: docId,
                        staffEmail: staff.email,
                        ...(businessId ? { businessId } : {}),
                        staffName: staff.displayName,
                        date: dateStr,
                        month: monthStr,
                        status,
                        branchId: activeBranchId === 'all' ? (staff.branchAccess?.[0] || 'general') : activeBranchId,
                        markedAt: new Date().toISOString(),
                        markedBy: name || user?.displayName || user?.email || 'admin'
                    };

                    if (status === 'present' || status === 'half-day') {
                        record.checkInTime = new Date().toISOString();
                        const assignedShift = shifts.find(s => s.id === staff.shiftId);
                        const shiftStartTime = assignedShift?.startTime || staff.shiftStart || '10:00';

                        if (assignedShift) {
                            record.shiftId = assignedShift.id;
                            record.shiftName = assignedShift.name;
                        }

                        const now = new Date();
                        const limit = new Date(now);
                        const [startHour, startMinute] = shiftStartTime.split(':').map(Number);
                        limit.setHours(startHour, startMinute, 0, 0);
                        if (now > limit) record.isLate = true;
                    }

                    let syncStatus = 'pending';
                    if (isSqliteCloudSyncEnabled && isOnline) {
                        try {
                            const { doc, setDoc } = await import('firebase/firestore');
                            const fbRecord = { ...record };
                            fbRecord.markedAt = Timestamp.now();
                            if (record.checkInTime) fbRecord.checkInTime = Timestamp.now();
                            await setDoc(doc(db, 'staff_attendance', docId), fbRecord);
                            syncStatus = 'synced';
                        } catch (err) {
                            console.error('[Attendance SQLite Sync] Firestore set failed:', err);
                        }
                    }

                    await sqliteService.run(
                        'INSERT INTO staffattendances (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [docId, JSON.stringify(record), new Date().toISOString(), syncStatus]
                    );
                }

                fetchSqliteAttendance();
            } catch (error) {
                setAttendanceRecords(previousRecords);
                addNotification({ title: 'Attendance Error', message: 'Failed to mark attendance locally.', type: 'error' });
            }
            return;
        }

        try {
            if (isMongoLocalEnabled) {
                if (isRemoving) {
                    await fetch(`${localServerUrl}/api/staff_attendance/${docId}`, { method: 'DELETE' });
                } else {
                    const record: any = {
                        id: docId,
                        staffEmail: staff.email,
                        ...(businessId ? { businessId } : {}),
                        staffName: staff.displayName,
                        date: dateStr,
                        month: monthStr,
                        status,
                        branchId: activeBranchId === 'all' ? (staff.branchAccess?.[0] || 'general') : activeBranchId,
                        markedAt: new Date().toISOString(),
                        markedBy: name || user?.displayName || user?.email || 'admin'
                    };

                    if (status === 'present' || status === 'half-day') {
                        record.checkInTime = new Date().toISOString();
                        const assignedShift = shifts.find(s => s.id === staff.shiftId);
                        const shiftStartTime = assignedShift?.startTime || staff.shiftStart || '10:00';

                        if (assignedShift) {
                            record.shiftId = assignedShift.id;
                            record.shiftName = assignedShift.name;
                        }

                        const now = new Date();
                        const limit = new Date(now);
                        const [startHour, startMinute] = shiftStartTime.split(':').map(Number);
                        limit.setHours(startHour, startMinute, 0, 0);
                        if (now > limit) record.isLate = true;
                    }

                    await fetch(`${localServerUrl}/api/staff_attendance`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(record)
                    });
                    
                    // Immediate Refresh
                    fetchLocalAttendance();
                }
            } else {
                // Firebase logic
                if (isRemoving) {
                    await deleteDoc(doc(db, 'staff_attendance', docId));
                    return;
                }

                const record: any = {
                    id: docId,
                    staffEmail: staff.email,
                    ...(businessId ? { businessId } : {}),
                    staffName: staff.displayName,
                    date: dateStr,
                    month: monthStr,
                    status,
                    branchId: activeBranchId === 'all' ? (staff.branchAccess?.[0] || 'general') : activeBranchId,
                    markedAt: serverTimestamp(),
                    markedBy: name || user?.displayName || user?.email || 'admin'
                };

                if (status === 'present' || status === 'half-day') {
                    record.checkInTime = serverTimestamp();
                    const assignedShift = shifts.find(s => s.id === staff.shiftId);
                    const shiftStartTime = assignedShift?.startTime || staff.shiftStart || '10:00';

                    if (assignedShift) {
                        record.shiftId = assignedShift.id;
                        record.shiftName = assignedShift.name;
                    }

                    const now = new Date();
                    const limit = new Date(now);
                    const [startHour, startMinute] = shiftStartTime.split(':').map(Number);
                    limit.setHours(startHour, startMinute, 0, 0);
                    if (now > limit) record.isLate = true;
                }

                await setDoc(doc(db, 'staff_attendance', docId), record);
            }
        } catch (error) {
            setAttendanceRecords(previousRecords);
            addNotification({ title: 'Attendance Error', message: 'Failed to mark attendance for the staff member.', type: 'error' });
        }
    };

    const handleCheckOut = async (staff: Staff) => {
        // Open the smart checkout modal instead of direct checkout
        setCheckoutStaff(staff);
    };

    const handleCheckoutConfirm = async (result: CheckoutResult) => {
        if (!checkoutStaff) return;
        
        const dateStr = format(selectedDate, 'yyyy-MM-dd');
        const docId = `${checkoutStaff.email}_${dateStr}`;

        if (isSqliteLocalEnabled) {
            try {
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.initialize();

                // 1. Fetch current attendance record locally
                const rows = await sqliteService.query('SELECT data FROM staffattendances WHERE id = ?', [docId]);
                if (rows.length === 0) throw new Error("Attendance record not found");
                const record = JSON.parse(rows[0].data);

                // Update attendance checkOutTime and results
                const updatedRecord = {
                    ...record,
                    checkOutTime: new Date().toISOString(),
                    expectedHours: result.expectedHours,
                    workedHours: result.workedHours,
                    dailyRate: result.dailyRate,
                    hourlyRate: result.hourlyRate,
                    earnedAmount: result.earnedAmount,
                    isEarlyLeave: result.isEarlyLeave,
                    earlyLeaveHours: result.earlyLeaveHours,
                    earlyLeaveDeduction: result.earlyLeaveDeduction,
                    earlyLeaveApplied: result.earlyLeaveApplied,
                    isOvertime: result.isOvertime,
                    overtimeHours: result.overtimeHours,
                    overtimeAmount: result.overtimeAmount,
                    overtimeApplied: result.overtimeApplied,
                    updatedAt: new Date().toISOString()
                };

                let syncStatus = 'pending';
                if (isSqliteCloudSyncEnabled && isOnline) {
                    try {
                        const { doc, setDoc } = await import('firebase/firestore');
                        const fbRecord = { ...updatedRecord };
                        fbRecord.checkOutTime = Timestamp.now();
                        await setDoc(doc(db, 'staff_attendance', docId), fbRecord, { merge: true });
                        syncStatus = 'synced';
                    } catch (err) {
                        console.error('[Attendance Checkout SQLite Sync] Firestore set failed:', err);
                    }
                }

                await sqliteService.run(
                    'INSERT INTO staffattendances (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                    [docId, JSON.stringify(updatedRecord), new Date().toISOString(), syncStatus]
                );

                addNotification({
                    title: 'Checkout Complete',
                    message: `${checkoutStaff.displayName} checked out. Today's earning: Rs. ${Math.round(result.earnedAmount).toLocaleString()}`,
                    type: 'success'
                });

                fetchSqliteAttendance();
                fetchSqliteData(); // Refresh staff list/wallet balances
                setCheckoutStaff(null);
            } catch (err: any) {
                console.error("SQLite checkout error:", err);
                addNotification({ title: 'Checkout Error', message: 'Failed to check out locally: ' + err.message, type: 'error' });
            }
            return;
        }

        try {
            const updateData = {
                checkOutTime: isMongoLocalEnabled ? new Date().toISOString() : serverTimestamp(),
                // Salary data
                expectedHours: result.expectedHours,
                workedHours: result.workedHours,
                dailyRate: result.dailyRate,
                hourlyRate: result.hourlyRate,
                earnedAmount: result.earnedAmount,
                // Early leave
                isEarlyLeave: result.isEarlyLeave,
                earlyLeaveHours: result.earlyLeaveHours,
                earlyLeaveDeduction: result.earlyLeaveDeduction,
                earlyLeaveApplied: result.earlyLeaveApplied,
                // Overtime
                isOvertime: result.isOvertime,
                overtimeHours: result.overtimeHours,
                overtimeAmount: result.overtimeAmount,
                overtimeApplied: result.overtimeApplied,
            };

            if (isMongoLocalEnabled) {
                await fetch(`${localServerUrl}/api/staff_attendance/${docId}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(updateData)
                });
                
                fetchLocalAttendance();
                fetchLocalData();
            } else {
                await setDoc(doc(db, 'staff_attendance', docId), updateData, { merge: true });
            }

            addNotification({
                title: 'Checkout Complete',
                message: `${checkoutStaff.displayName} checked out. Today's earning: Rs. ${Math.round(result.earnedAmount).toLocaleString()}`,
                type: 'success'
            });

            setCheckoutStaff(null);
        } catch (_error) {
            addNotification({ title: 'Checkout Error', message: 'Failed to check out the staff member.', type: 'error' });
        }
    };

    const handleTogglePaidStatus = async (staff: Staff, date: string) => {
        try {
            const docId = `${staff.email}_${date}`;

            if (isSqliteLocalEnabled) {
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.initialize();

                const rows = await sqliteService.query('SELECT data FROM staffattendances WHERE id = ?', [docId]);
                if (rows.length === 0) return;
                const record = JSON.parse(rows[0].data);
                const isPaid = !record.isPaid;
                record.isPaid = isPaid;
                record.updatedAt = new Date().toISOString();

                let syncStatus = 'pending';
                if (isSqliteCloudSyncEnabled && isOnline) {
                    try {
                        const { doc, setDoc } = await import('firebase/firestore');
                        await setDoc(doc(db, 'staff_attendance', docId), { isPaid }, { merge: true });
                        syncStatus = 'synced';
                    } catch (err) {
                        console.error('[Attendance Paid Status SQLite Sync] Firestore update failed:', err);
                    }
                }

                await sqliteService.run(
                    'INSERT INTO staffattendances (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                    [docId, JSON.stringify(record), new Date().toISOString(), syncStatus]
                );

                fetchSqliteAttendance();
                return;
            }

            if (isMongoLocalEnabled) {
                const currentRecord = attendanceRecords[staff.email];
                const isPaid = currentRecord ? !currentRecord.isPaid : true;
                
                await fetch(`${localServerUrl}/api/staff_attendance/${docId}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ isPaid })
                });
                
                // Immediate Refresh
                fetchLocalAttendance();
            } else {
                const ref = doc(db, 'staff_attendance', docId);
                const q = query(collection(db, 'staff_attendance'), where('id', '==', docId));
                const snap = await getDocs(q);
                if (snap.empty) return;

                const currentData = snap.docs[0].data();
                await setDoc(ref, { isPaid: !currentData.isPaid }, { merge: true });
            }
        } catch (error) {
            addNotification({ title: 'Status Error', message: 'Failed to toggle paid status.', type: 'error' });
        }
    };

    const handlePayAllPending = async (staff: Staff, unpaidRecords: AttendanceRecord[], totalDue: number, accountId?: string) => {
        if (unpaidRecords.length === 0 || totalDue <= 0) return;
        
        try {
            const account = accountId ? financeAccounts.find(a => a.id === accountId) : null;
            const method = account ? (account.type === 'cash' ? 'Cash' : 'Bank') : 'Cash';
            const voucherNo = `SAL-${Math.floor(Date.now() / 1000).toString().slice(-5)}`;

            if (isSqliteLocalEnabled) {
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.initialize();

                const transactionId = `tx_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                const transactionData = {
                    id: transactionId,
                    voucherNo,
                    ...(businessId ? { businessId } : {}),
                    amount: totalDue,
                    category: 'Salary',
                    date: format(new Date(), 'yyyy-MM-dd'),
                    description: `Bulk salary payment for ${unpaidRecords.length} days`,
                    entityId: staff.email,
                    entityName: staff.displayName || staff.email,
                    type: 'out',
                    method,
                    accountId: account?.id || null,
                    accountName: account?.name || null,
                    reference: `${staff.displayName || staff.email} Salary Payout`,
                    addedBy: name || user?.displayName || user?.email || 'admin',
                    createdAt: new Date().toISOString()
                };

                await sqliteService.transaction(async (dbInstance) => {
                    // 1. Mark records as paid locally
                    for (const r of unpaidRecords) {
                        const docId = `${staff.email}_${r.date}`;
                        const res = await dbInstance.query('SELECT data FROM staffattendances WHERE id = ?', [docId]);
                        const rows = res.values || [];
                        if (rows.length > 0) {
                            const record = JSON.parse(rows[0].data);
                            record.isPaid = true;
                            record.updatedAt = new Date().toISOString();

                            await dbInstance.run(
                                'INSERT INTO staffattendances (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                                [docId, JSON.stringify(record), new Date().toISOString(), 'pending']
                            );
                        }
                    }

                    // 2. Save transaction locally
                    await dbInstance.run(
                        'INSERT INTO financetransactions (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [transactionId, JSON.stringify(transactionData), new Date().toISOString(), 'pending']
                    );
                });

                // 3. Online sync if enabled
                if (isSqliteCloudSyncEnabled && isOnline) {
                    try {
                        const { writeBatch, doc, Timestamp, collection } = await import('firebase/firestore');
                        const batch = writeBatch(db);

                        unpaidRecords.forEach(r => {
                            const docId = `${staff.email}_${r.date}`;
                            batch.set(doc(db, 'staff_attendance', docId), { isPaid: true }, { merge: true });
                        });

                        const fbTxData: any = { ...transactionData };
                        fbTxData.createdAt = Timestamp.now();
                        delete fbTxData.id;
                        batch.set(doc(collection(db, 'finance_transactions')), fbTxData);

                        await batch.commit();

                        // Mark as synced locally
                        await sqliteService.transaction(async (dbInstance) => {
                            for (const r of unpaidRecords) {
                                const docId = `${staff.email}_${r.date}`;
                                await dbInstance.run('UPDATE staffattendances SET syncStatus = ? WHERE id = ?', ['synced', docId]);
                            }
                            await dbInstance.run('UPDATE financetransactions SET syncStatus = ? WHERE id = ?', ['synced', transactionId]);
                        });
                    } catch (fbErr) {
                        console.error('[Bulk Payout SQLite Sync] Firestore write failed:', fbErr);
                    }
                }

                addNotification({ 
                    title: 'Bulk Payment Success', 
                    message: `Marked ${unpaidRecords.length} days as paid. Total: Rs. ${Math.round(totalDue).toLocaleString()}`, 
                    type: 'success' 
                });

                fetchSqliteAttendance();
                fetchSqliteData(); // Refresh wallet balances
                return;
            }

            if (isMongoLocalEnabled) {
                // 1. Mark records as paid via local API
                for (const r of unpaidRecords) {
                    const docId = `${staff.email}_${r.date}`;
                    await fetch(`${localServerUrl}/api/staff_attendance/${docId}`, {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ isPaid: true })
                    });
                }

                // 2. Create Finance Transaction via local API
                const transactionData = {
                    voucherNo,
                    ...(businessId ? { businessId } : {}),
                    amount: totalDue,
                    category: 'Salary',
                    date: format(new Date(), 'yyyy-MM-dd'),
                    description: `Bulk salary payment for ${unpaidRecords.length} days`,
                    entityId: staff.email,
                    entityName: staff.displayName || staff.email,
                    type: 'out',
                    method,
                    accountId: account?.id || null,
                    accountName: account?.name || null,
                    reference: `${staff.displayName || staff.email} Salary Payout`,
                    addedBy: name || user?.displayName || user?.email || 'admin',
                    createdAt: new Date().toISOString()
                };

                await fetch(`${localServerUrl}/api/finance_transactions`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(transactionData)
                });
                
                // Immediate Refresh
                fetchLocalAttendance();
                fetchLocalData(); // Refresh wallet balances after payout
            } else {
                const batch = writeBatch(db);
                unpaidRecords.forEach(r => {
                    const docId = `${staff.email}_${r.date}`;
                    const ref = doc(db, 'staff_attendance', docId);
                    batch.set(ref, { isPaid: true }, { merge: true });
                });

                const transactionRef = doc(collection(db, 'finance_transactions'));
                batch.set(transactionRef, {
                    voucherNo,
                    ...(businessId ? { businessId } : {}),
                    amount: totalDue,
                    category: 'Salary',
                    date: format(new Date(), 'yyyy-MM-dd'),
                    description: `Bulk salary payment for ${unpaidRecords.length} days`,
                    entityId: staff.email,
                    entityName: staff.displayName || staff.email,
                    type: 'out',
                    method,
                    accountId: account?.id || null,
                    accountName: account?.name || null,
                    reference: `${staff.displayName || staff.email} Salary Payout`,
                    addedBy: name || user?.displayName || user?.email || 'admin',
                    createdAt: serverTimestamp()
                });

                await batch.commit();
            }

            addNotification({ 
                title: 'Bulk Payment Success', 
                message: `Marked ${unpaidRecords.length} days as paid. Total: Rs. ${Math.round(totalDue).toLocaleString()}`, 
                type: 'success' 
            });
        } catch (error) {
            addNotification({ title: 'Payment Error', message: 'Failed to process bulk payment.', type: 'error' });
        }
    };

    const handleSaveStaff = async (formData: any) => {
        if (isSubmitting) return;
        setIsSubmitting(true);
        const email = formData.email.toLowerCase().trim();
        const previousStaffList = [...staffList];

        try {
            const staffData: any = {
                email,
                ...(businessId ? { businessId } : {}),
                displayName: formData.displayName,
                role: formData.role,
                permissions: formData.permissions,
                categoryAccess: formData.categoryAccess,
                deliveryMethodAccess: formData.deliveryMethodAccess,
                salary: {
                    amount: Number(formData.salaryAmount) || 0,
                    frequency: formData.salaryFrequency
                },
                shiftId: formData.shiftId || null,
                shiftStart: formData.shiftStart || '10:00',
                shiftEnd: formData.shiftEnd || '22:00',
                walletBalance: Number(formData.walletBalance) || 0,
                loanBalance: Number(formData.loanBalance) || 0,
                canAssignStaff: formData.canAssignStaff || false,
                canEditOrder: formData.canEditOrder || false,
                canUpdateOrderStatus: formData.canUpdateOrderStatus || false,
                allowedStatusUpdates: formData.allowedStatusUpdates || [],
                allowedQuantityReductionStatuses: formData.allowedQuantityReductionStatuses || [],
                canAddDiscount: formData.canAddDiscount || false,
                staffRoleAccess: formData.staffRoleAccess || [],
                financeAccountAccess: formData.financeAccountAccess || [],
                defaultFinanceAccount: formData.defaultFinanceAccount || null,
                requireOnlineVerification: formData.requireOnlineVerification ?? true,
                branchAccess: formData.branchAccess || [],
                websiteOrdersOnly: formData.websiteOrdersOnly || false,
                address: formData.address || '',
                cnic: formData.cnic || '',
                mobileNumber: formData.mobileNumber || '',
                joiningDate: formData.joiningDate || '',
                updatedAt: (isMongoLocalEnabled || isSqliteLocalEnabled) ? new Date().toISOString() : serverTimestamp(),
                createdAt: editingStaff?.createdAt || ((isMongoLocalEnabled || isSqliteLocalEnabled) ? new Date().toISOString() : serverTimestamp())
            };

            if (formData.role === 'superadmin') {
                staffData.permissions = ALL_PAGE_IDS;
                staffData.canAssignStaff = true;
                staffData.canEditOrder = true;
                staffData.canUpdateOrderStatus = true;
                staffData.allowedStatusUpdates = ['pending', 'cooking', 'ready', 'out_for_delivery', 'completed', 'cancelled'];
                staffData.allowedQuantityReductionStatuses = ['pending', 'cooking', 'ready', 'out_for_delivery', 'completed', 'cancelled'];
                staffData.canAddDiscount = true;
                staffData.staffRoleAccess = ['superadmin', 'admin', 'manager', 'general_manager', 'cashier', 'waiter', 'chef', 'rider'];
                staffData.financeAccountAccess = financeAccounts.map(a => a.id);
                staffData.branchAccess = branches.map(b => b.id);
                staffData.websiteOrdersOnly = formData.websiteOrdersOnly || false;
            }

            // Optimistic Update
            if (editingStaff) {
                setStaffList(staffList.map(s => s.email === email ? { ...s, ...staffData, id: email } : s));
            } else {
                setStaffList([{ ...staffData, id: email }, ...staffList]);
            }

            if (isSqliteLocalEnabled) {
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.initialize();

                let syncStatus = 'pending';
                if (isSqliteCloudSyncEnabled && isOnline) {
                    try {
                        const { doc, setDoc } = await import('firebase/firestore');
                        if (!editingStaff) {
                            try {
                                const secondaryApp = initializeApp(firebaseConfig, "Secondary");
                                const secondaryAuth = getAuth(secondaryApp);
                                await createUserWithEmailAndPassword(secondaryAuth, email, formData.password);
                                await signOut(secondaryAuth);
                                await deleteApp(secondaryApp);
                            } catch (authErr) {
                                console.warn("Secondary auth account creation failed/skipped:", authErr);
                            }
                        }
                        const fbRecord = { ...staffData };
                        fbRecord.updatedAt = Timestamp.now();
                        fbRecord.createdAt = editingStaff ? (editingStaff.createdAt ? (typeof editingStaff.createdAt.toDate === 'function' ? editingStaff.createdAt : Timestamp.fromDate(new Date(editingStaff.createdAt))) : Timestamp.now()) : Timestamp.now();
                        await setDoc(doc(db, 'admins', email), fbRecord);
                        syncStatus = 'synced';
                    } catch (fbErr) {
                        console.error('[Staff Save SQLite Sync] Firestore set failed:', fbErr);
                    }
                }

                await sqliteService.run(
                    'INSERT INTO admins (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                    [email, JSON.stringify(staffData), new Date().toISOString(), syncStatus]
                );

                setIsModalOpen(false);
                setEditingStaff(null);
                fetchSqliteData();
                return;
            }

            if (isMongoLocalEnabled) {
                const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                const bodyData = { ...staffData, id: email };
                if (!editingStaff) bodyData.password = formData.password;

                if (isTauri) {
                    const { mongoService } = await import('../services/mongoService');
                    await mongoService.updateOne('admins', { email }, bodyData, true);
                } else {
                    const method = editingStaff ? 'PUT' : 'POST';
                    const url = editingStaff ? `${localServerUrl}/api/admins/${email}` : `${localServerUrl}/api/admins`;
                    const res = await fetch(url, {
                        method,
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(bodyData)
                    });
                    if (!res.ok) throw new Error('Failed to save staff to local server');
                }
                
                setIsModalOpen(false);
                setEditingStaff(null);
                fetchLocalData();
            } else {
                // Firebase logic
                if (!editingStaff) {
                    try {
                        const secondaryApp = initializeApp(firebaseConfig, "Secondary");
                        const secondaryAuth = getAuth(secondaryApp);
                        await createUserWithEmailAndPassword(secondaryAuth, email, formData.password);
                        await signOut(secondaryAuth);
                        await deleteApp(secondaryApp);
                    } catch (authErr: any) {
                        console.warn("Secondary auth account creation failed:", authErr);
                    }
                }

                await setDoc(doc(db, 'admins', email), staffData, { merge: true });
                setIsModalOpen(false);
                setEditingStaff(null);
            }
        } catch (err: any) {
            console.error("Error saving staff:", err);
            setStaffList(previousStaffList);
            let errorData: any = { errors: { form: "Failed to save staff profile." } };
            if (err.code === 'auth/email-already-in-use') {
                errorData = { errors: { email: "This email address is already registered." } };
            } else if (err.code === 'auth/weak-password') {
                errorData = { errors: { password: "Password should be at least 6 characters." } };
            } else if (err.code === 'auth/invalid-email') {
                errorData = { errors: { email: "Invalid email format." } };
            } else {
                errorData = { errors: { form: err.message } };
            }
            throw errorData;
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDeleteStaff = async () => {
        if (isSubmitting) return;
        setIsSubmitting(true);
        const staffId = confirmModal.staffId;
        const previousStaffList = [...staffList];

        try {
            const staffMember = staffList.find(s => s.id === staffId);
            if (!staffMember) return;

            // Optimistic Update
            setStaffList(staffList.filter(s => s.id !== staffId));

            if (isSqliteLocalEnabled) {
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.initialize();

                // 1. Delete Staff Profile locally
                await sqliteService.run('DELETE FROM admins WHERE id = ?', [staffId]);

                // 2. Delete All Attendance Records locally
                const rows = await sqliteService.query('SELECT id, data FROM staffattendances');
                const recordsToDelete = rows.filter(r => {
                    try {
                        return JSON.parse(r.data).staffEmail === staffMember.email;
                    } catch {
                        return false;
                    }
                });

                for (const r of recordsToDelete) {
                    await sqliteService.run('DELETE FROM staffattendances WHERE id = ?', [r.id]);
                }

                // 3. Online sync if enabled
                if (isSqliteCloudSyncEnabled && isOnline) {
                    try {
                        const { doc, writeBatch, collection, query, where, getDocs } = await import('firebase/firestore');
                        const batch = writeBatch(db);

                        batch.delete(doc(db, 'admins', staffId));

                        const snap = await getDocs(query(collection(db, 'staff_attendance'), where('staffEmail', '==', staffMember.email)));
                        snap.docs.forEach(d => {
                            batch.delete(d.ref);
                        });

                        await batch.commit();
                    } catch (fbErr) {
                        console.error('[Staff Delete SQLite Sync] Firestore delete failed:', fbErr);
                    }
                }

                setConfirmModal({ ...confirmModal, isOpen: false, staffId: '', title: '', message: '' });
                fetchSqliteData();
                fetchSqliteAttendance();
                return;
            }

            if (isMongoLocalEnabled) {
                const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                if (isTauri) {
                    const { mongoService } = await import('../services/mongoService');
                    await mongoService.deleteOne('admins', { email: staffMember.email });
                    await mongoService.deleteOne('admins', { id: staffId });
                } else {
                    const res = await fetch(`${localServerUrl}/api/admins/${staffId}`, { method: 'DELETE' });
                    if (!res.ok) throw new Error('Failed to delete staff from local server');
                    await fetch(`${localServerUrl}/api/staff_attendance/bulk_delete?staffEmail=${staffMember.email}`, { method: 'DELETE' }).catch(() => {});
                }

                fetchLocalData();
                fetchLocalAttendance();
            } else {
                // 1. Delete Staff Profile
                await deleteDoc(doc(db, 'admins', staffId));

                // 2. Delete All Attendance Records
                const q = query(
                    collection(db, 'staff_attendance'),
                    where('staffEmail', '==', staffMember.email)
                );
                const snapshot = await getDocs(q);

                // Batch delete (limit 500 per batch)
                const batch = writeBatch(db);
                snapshot.docs.forEach((doc) => {
                    batch.delete(doc.ref);
                });
                await batch.commit();
            }

            setConfirmModal({ ...confirmModal, isOpen: false, staffId: '', title: '', message: '' });
        } catch (err) {
            setStaffList(previousStaffList);
            addNotification({ title: 'Deletion Failed', message: 'Failed to delete staff member cleanly.', type: 'error', persistent: true });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleEdit = (staff: Staff) => {
        setEditingStaff(staff);
        setIsModalOpen(true);
    };

    const [ridersDutyMap, setRidersDutyMap] = useState<Record<string, boolean>>({});

    useEffect(() => {
        const unsubscribe = onSnapshot(collection(db, 'riders_locations'), (snapshot) => {
            const duty: Record<string, boolean> = {};
            snapshot.docs.forEach(d => {
                const data = d.data();
                const isOnline = data.isOnline === true || data.isOnDuty === true;
                duty[d.id.toLowerCase().trim()] = isOnline;
                if (data.riderId) duty[String(data.riderId).toLowerCase().trim()] = isOnline;
                if (data.riderEmail) duty[String(data.riderEmail).toLowerCase().trim()] = isOnline;
            });
            setRidersDutyMap(duty);
        }, (err) => console.warn("riders_locations snapshot error:", err));

        return () => unsubscribe();
    }, []);

    const filteredStaff = staffList.map(s => {
        const emailKey = (s.email || '').toLowerCase().trim();
        const idKey = (s.id || '').toLowerCase().trim();
        const liveDuty = ridersDutyMap[emailKey] ?? ridersDutyMap[idKey] ?? s.isOnDuty ?? s.isOnline ?? false;
        return {
            ...s,
            isOnDuty: liveDuty,
            isOnline: liveDuty
        };
    }).filter(s => {
        const matchesSearch = s.displayName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
            s.email?.toLowerCase().includes(searchQuery.toLowerCase());

        const isSelf = s.email && user?.email && s.email.toLowerCase() === user.email.toLowerCase();
        
        const matchesBranch = !activeBranchId || activeBranchId === 'all' ||
            (s.branchAccess && Array.isArray(s.branchAccess) && (s.branchAccess.includes(activeBranchId!) || s.branchAccess.includes('all'))) ||
            s.role === 'superadmin' ||
            isSelf;

        return matchesSearch && matchesBranch;
    });

    if (role !== 'superadmin' && role !== 'admin' && role !== 'accountant' && !loading) {
        return (
            <div className="flex flex-col items-center justify-center py-20 text-center">
                <div className="size-20 rounded-full bg-red-500/10 flex items-center justify-center mb-6">
                    <Lock className="size-10 text-red-500" />
                </div>
                <h2 className="text-2xl font-black text-text-main uppercase tracking-tight">Access Denied</h2>
                <p className="text-text-muted mt-2 max-w-sm">Only Superadmins can manage staff accounts.</p>
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-6 md:gap-8 animate-in fade-in slide-in-from-bottom-4 duration-700 w-full pb-20 md:pb-0">
            {/* Header & Controls */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-1">
                    <h1 className="text-2xl md:text-3xl font-black text-text-main tracking-tight uppercase">Staff Management</h1>
                    <p className="text-text-muted text-xs md:text-sm uppercase tracking-widest font-bold opacity-60">Manage accounts and platform permissions</p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full md:w-auto">
                    {/* View Toggle */}
                    <div className="relative flex-1 sm:flex-none">
                        <div className="flex items-center bg-surface border border-border-subtle p-1 rounded-2xl overflow-x-auto no-scrollbar scroll-smooth w-full md:w-auto max-w-[calc(100vw-2rem)]">
                            <button
                                onClick={() => setCurrentView('directory')}
                                className={`flex-none flex items-center justify-center gap-2 px-5 sm:px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all z-10 cursor-pointer whitespace-nowrap ${currentView === 'directory'
                                    ? 'bg-primary text-black shadow-lg shadow-primary/20'
                                    : 'text-text-muted hover:text-text-main hover:bg-surface-light'
                                    }`}
                            >
                                <Users className="size-4" />
                                <span>Directory</span>
                            </button>
                            <button
                                onClick={() => setCurrentView('attendance')}
                                className={`flex-none flex items-center justify-center gap-2 px-5 sm:px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all z-10 cursor-pointer whitespace-nowrap ${currentView === 'attendance'
                                    ? 'bg-primary text-black shadow-lg shadow-primary/20'
                                    : 'text-text-muted hover:text-text-main hover:bg-surface-light'
                                    }`}
                            >
                                <Calendar className="size-4" />
                                <span>Attendance</span>
                            </button>
                            {(role === 'superadmin' || role === 'accountant') && (
                                <button
                                    onClick={() => setCurrentView('cash')}
                                    className={`flex-none flex items-center justify-center gap-2 px-5 sm:px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all z-10 cursor-pointer whitespace-nowrap ${currentView === 'cash'
                                        ? 'bg-primary text-black shadow-lg shadow-primary/20'
                                        : 'text-text-muted hover:text-text-main hover:bg-surface-light'
                                        }`}
                                >
                                    <Banknote className="size-4" />
                                    <span>Cash Trace</span>
                                </button>
                            )}
                            {(role === 'superadmin' || role === 'admin') && (
                                <button
                                    onClick={() => setCurrentView('shifts')}
                                    className={`flex-none flex items-center justify-center gap-2 px-5 sm:px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all z-10 cursor-pointer whitespace-nowrap ${currentView === 'shifts'
                                        ? 'bg-primary text-black shadow-lg shadow-primary/20'
                                        : 'text-text-muted hover:text-text-main hover:bg-surface-light'
                                        }`}
                                >
                                    <Clock className="size-4" />
                                    <span>Shifts</span>
                                </button>
                            )}
                        </div>
                    </div>

                    {(role === 'superadmin' || role === 'admin') && (
                        <button
                            onClick={() => {
                                setEditingStaff(null);
                                setIsModalOpen(true);
                            }}
                            className="bg-primary text-black px-6 py-3.5 md:py-3 rounded-2xl font-black uppercase tracking-widest text-xs hover:scale-[1.02] active:scale-[0.98] transition-all shadow-xl shadow-primary/20 flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                        >
                            <UserPlus className="size-4" />
                            <span>Add Staff</span>
                        </button>
                    )}
                </div>
            </div>

            {/* Content Area */}
            {currentView === 'attendance' ? (
                <StaffAttendance
                    staffList={filteredStaff}
                    loading={loading}
                    selectedDate={selectedDate}
                    setSelectedDate={setSelectedDate}
                    attendanceRecords={attendanceRecords}
                    attendanceStats={attendanceStats}
                    onMarkAttendance={handleMarkAttendance}
                    onCheckOut={handleCheckOut}
                    onTogglePaid={handleTogglePaidStatus}
                />
            ) : currentView === 'cash' ? (
                <StaffCashReconciliation
                    staffList={filteredStaff}
                    loading={loading}
                    onRefresh={() => {
                        fetchLocalData();
                        fetchLocalAttendance();
                    }}
                />
            ) : currentView === 'shifts' ? (
                <ShiftManagement 
                    externalShifts={shifts}
                    onRefresh={() => {
                        if (isMongoLocalEnabled) fetchLocalData();
                    }}
                />
            ) : (
                <StaffList
                    staffList={filteredStaff}
                    loading={loading}
                    onViewAnalytics={(staff) => setAnalyticsStaff(staff)}
                    onViewWalletHistory={(staff) => setWalletHistoryStaff(staff)}
                    onViewDetails={(staff) => setDetailStaff(staff)}
                    onEdit={handleEdit}
                    shifts={shifts}
                    onDelete={(staff) => setConfirmModal({
                        isOpen: true,
                        staffId: staff.id,
                        title: 'Remove Staff',
                        message: `Are you sure you want to remove ${staff.displayName}? This will revoke all access.`
                    })}
                />
            )}

            {/* Modals */}
            <StaffAnalytics
                isOpen={!!analyticsStaff}
                onClose={() => setAnalyticsStaff(null)}
                staff={analyticsStaff}
                financeAccounts={financeAccounts}
                onTogglePaid={handleTogglePaidStatus}
                onPayAll={handlePayAllPending}
            />

            {walletHistoryStaff && (
                <StaffWalletHistory
                    staff={walletHistoryStaff}
                    onClose={() => setWalletHistoryStaff(null)}
                />
            )}

            <CheckoutModal
                isOpen={!!checkoutStaff}
                onClose={() => setCheckoutStaff(null)}
                staff={checkoutStaff}
                record={checkoutStaff ? attendanceRecords[checkoutStaff.email] || null : null}
                shift={checkoutStaff ? shifts.find(s => s.id === checkoutStaff.shiftId) || null : null}
                onConfirm={handleCheckoutConfirm}
            />

            <StaffModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                editingStaff={editingStaff}
                categories={categories}
                financeAccounts={financeAccounts}
                branches={branches}
                shifts={shifts}
                onSave={handleSaveStaff}
                isSubmitting={isSubmitting}
                currentUserRole={role || undefined}
            />

            <ConfirmationModal
                isOpen={confirmModal.isOpen}
                onClose={() => setConfirmModal({ ...confirmModal, isOpen: false })}
                onConfirm={handleDeleteStaff}
                title={confirmModal.title}
                message={confirmModal.message}
                confirmText="Delete Account"
                variant="danger"
                isLoading={isSubmitting}
            />

            <StaffDetailModal
                isOpen={!!detailStaff}
                onClose={() => setDetailStaff(null)}
                staff={detailStaff}
                shifts={shifts}
                branches={branches}
            />
        </div>
    );
}
