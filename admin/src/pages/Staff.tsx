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
    getDocs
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
    'settings', 'receipt-settings', 'display-settings', 'pickup-status', 'health', 'finance'
];

export default function StaffManagement() {
    const { role, user, name, activeBranchId, businessId, isFirebaseLegacy } = useAuth();
    const { isMongoLocalEnabled, localServerUrl } = useLocalServerStore();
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
            // Fetch Admins
            const adminsRes = await fetch(`${localServerUrl}/api/admins`);
            if (adminsRes.ok) {
                const result = await adminsRes.json();
                const data = result.data || [];
                const list = data.filter((data: any) => {
                    const isDev = data.isDeveloper === true || 
                                String(data.isDeveloper).toLowerCase() === 'true' ||
                                data.isdeveloper === true ||
                                String(data.isdeveloper).toLowerCase() === 'true';
                    
                    const isSelf = data.email && user?.email && 
                                 data.email.toLowerCase().trim() === user.email.toLowerCase().trim();
                    
                    // Superadmins see everyone; others see non-developers + themselves
                    if (role === 'superadmin') return true;
                    return (!isDev || isSelf);
                }) as Staff[];
                list.sort((a, b) => (a.displayName || '').localeCompare(b.displayName || ''));
                setStaffList(list);
            }

            // Fetch Categories
            const catsRes = await fetch(`${localServerUrl}/api/categories`);
            if (catsRes.ok) {
                const result = await catsRes.json();
                const list = result.data || [];
                list.sort((a: any, b: any) => (a.order || 0) - (b.order || 0));
                setCategories(list);
            }

            // Fetch Finance Accounts
            const accountsRes = await fetch(`${localServerUrl}/api/finance_accounts`);
            if (accountsRes.ok) {
                const result = await accountsRes.json();
                const list = result.data || [];
                list.sort((a: any, b: any) => (a.name || '').localeCompare(b.name || ''));
                setFinanceAccounts(list);
            }

            // Fetch Shifts
            const shiftsRes = await fetch(`${localServerUrl}/api/shifts`);
            if (shiftsRes.ok) {
                const result = await shiftsRes.json();
                const list = result.data || [];
                list.sort((a: any, b: any) => (a.startTime || '').localeCompare(b.startTime || ''));
                setShifts(list);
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

                setAttendanceRecords(records);
                setAttendanceStats({ ...stats, total: data.length });
            }
        } catch (error) {
            console.error('Error fetching local attendance:', error);
        }
    };

    // Fetch Data
    useEffect(() => {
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
    }, [activeBranchId, syncMenu, unsyncMenu, isMongoLocalEnabled, localServerUrl, businessId, isFirebaseLegacy]);

    // Attendance logic with branch context
    useEffect(() => {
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
    }, [selectedDate, activeBranchId, isMongoLocalEnabled, localServerUrl]);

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
        try {
            const dateStr = format(selectedDate, 'yyyy-MM-dd');
            const docId = `${checkoutStaff.email}_${dateStr}`;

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
                updatedAt: isMongoLocalEnabled ? new Date().toISOString() : serverTimestamp(),
                createdAt: editingStaff?.createdAt || (isMongoLocalEnabled ? new Date().toISOString() : serverTimestamp())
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
                staffData.websiteOrdersOnly = false;
            }

            // Optimistic Update
            if (editingStaff) {
                setStaffList(staffList.map(s => s.email === email ? { ...s, ...staffData, id: email } : s));
            } else {
                setStaffList([{ ...staffData, id: email }, ...staffList]);
            }

            if (isMongoLocalEnabled) {
                // Local API call
                const method = editingStaff ? 'PUT' : 'POST';
                const url = editingStaff ? `${localServerUrl}/api/admins/${email}` : `${localServerUrl}/api/admins`;
                
                // Add password to body if new staff
                const bodyData = { ...staffData };
                if (!editingStaff) bodyData.password = formData.password;

                const res = await fetch(url, {
                    method,
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(bodyData)
                });

                if (!res.ok) throw new Error('Failed to save staff to local server');
                
                // Immediate Refresh
                fetchLocalData();
            } else {
                // Firebase logic
                if (!editingStaff) {
                    const secondaryApp = initializeApp(firebaseConfig, "Secondary");
                    const secondaryAuth = getAuth(secondaryApp);
                    await createUserWithEmailAndPassword(secondaryAuth, email, formData.password);
                    await signOut(secondaryAuth);
                    await deleteApp(secondaryApp);
                }
                await setDoc(doc(db, 'admins', email), staffData);
            }

            setIsModalOpen(false);
            setEditingStaff(null);
        } catch (err: any) {
            setStaffList(previousStaffList);
            addNotification({ title: 'Staff Update Failed', message: err.message || 'There was an error saving the staff profile.', type: 'error' });
            
            let errorData: any = { message: err.message };
            if (err.code === 'auth/email-already-in-use') {
                errorData = { errors: { email: "This email is already registered." } };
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

            if (isMongoLocalEnabled) {
                // Delete Staff Profile via local API
                const res = await fetch(`${localServerUrl}/api/admins/${staffId}`, { method: 'DELETE' });
                if (!res.ok) throw new Error('Failed to delete staff from local server');

                // Immediate Refresh
                fetchLocalData();
                fetchLocalAttendance();

                // Delete All Attendance Records via local API (Assuming server handles this or we call endpoint)
                await fetch(`${localServerUrl}/api/staff_attendance/bulk_delete?staffEmail=${staffMember.email}`, { method: 'DELETE' });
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

    const filteredStaff = staffList.filter(s => {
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
