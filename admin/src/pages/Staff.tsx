import { useState, useEffect } from 'react';
import { db } from '../firebase';
import {
    collection,
    onSnapshot,
    doc,
    setDoc,
    deleteDoc,
    query,
    orderBy,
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
    const { role, user, name, activeBranchId } = useAuth();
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

    const { sync: syncMenu, unsync: unsyncMenu } = useMenuStore();

    // Fetch Data
    useEffect(() => {
        syncMenu('staff-page', activeBranchId);

        const q = query(collection(db, 'admins'));
        const unsubscribeAdmins = onSnapshot(q, (snapshot) => {
            const list = snapshot.docs
                .map(doc => ({
                    id: doc.id,
                    ...doc.data()
                }))
                .filter((data: any) => 
                    data.isDeveloper !== true && 
                    String(data.isDeveloper).toLowerCase() !== 'true' &&
                    data.isdeveloper !== true &&
                    String(data.isdeveloper).toLowerCase() !== 'true'
                ) as Staff[];

            // Sort in memory to avoid missing field exclusion in Firestore
            list.sort((a, b) => (a.displayName || '').localeCompare(b.displayName || ''));

            setStaffList(list);
            setLoading(false);
        });

        const qCats = query(collection(db, 'categories'), orderBy('order', 'asc'));
        const unsubscribeCats = onSnapshot(qCats, (snapshot) => {
            const list = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            setCategories(list);
        });

        const qAccounts = query(collection(db, 'finance_accounts'), orderBy('name', 'asc'));
        const unsubscribeAccounts = onSnapshot(qAccounts, (snapshot) => {
            const list = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            setFinanceAccounts(list);
        });

        const qShifts = query(collection(db, 'shifts'), orderBy('startTime', 'asc'));
        const unsubscribeShifts = onSnapshot(qShifts, (snapshot) => {
            const list = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            })) as Shift[];
            setShifts(list);
        });


        return () => {
            unsubscribeAdmins();
            unsubscribeCats();
            unsubscribeAccounts();
            unsubscribeShifts();
            unsyncMenu('staff-page');
        };
    }, [activeBranchId, syncMenu, unsyncMenu]);

    // Attendance logic with branch context
    useEffect(() => {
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
    }, [selectedDate, activeBranchId]);

    // Handlers
    const handleMarkAttendance = async (staff: Staff, status: AttendanceRecord['status']) => {
        try {
            const dateStr = format(selectedDate, 'yyyy-MM-dd');
            const monthStr = format(selectedDate, 'yyyy-MM');
            const docId = `${staff.email}_${dateStr}`;

            // If clicking same status, remove attendance (toggle off)
            if (attendanceRecords[staff.email]?.status === status) {
                await deleteDoc(doc(db, 'staff_attendance', docId));
                return;
            }

            const record: any = {
                id: docId,
                staffEmail: staff.email,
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

                // Get assigned shift or use defaults
                const assignedShift = shifts.find(s => s.id === staff.shiftId);
                const shiftStartTime = assignedShift?.startTime || staff.shiftStart || '10:00';

                if (assignedShift) {
                    record.shiftId = assignedShift.id;
                    record.shiftName = assignedShift.name;
                }

                // Calculate isLate based on Shift Start Time
                const now = new Date();
                const limit = new Date(now);

                const [startHour, startMinute] = shiftStartTime.split(':').map(Number);
                limit.setHours(startHour, startMinute, 0, 0);

                if (now > limit) {
                    record.isLate = true;
                }
            }

            await setDoc(doc(db, 'staff_attendance', docId), record);
        } catch (error) {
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

            await setDoc(doc(db, 'staff_attendance', docId), {
                checkOutTime: serverTimestamp(),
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
            }, { merge: true });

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
            const ref = doc(db, 'staff_attendance', docId);

            // We need to check current status in Firebase to toggle accurately
            const q = query(collection(db, 'staff_attendance'), where('id', '==', docId));
            const snap = await getDocs(q);
            if (snap.empty) return;

            const currentData = snap.docs[0].data();
            await setDoc(ref, {
                isPaid: !currentData.isPaid
            }, { merge: true });
        } catch (error) {
            addNotification({ title: 'Status Error', message: 'Failed to toggle paid status.', type: 'error' });
        }
    };

    const handlePayAllPending = async (staff: Staff, unpaidRecords: AttendanceRecord[], totalDue: number, accountId?: string) => {
        if (unpaidRecords.length === 0 || totalDue <= 0) return;
        
        try {
            const batch = writeBatch(db);

            // 1. Mark all records as paid
            unpaidRecords.forEach(r => {
                const docId = `${staff.email}_${r.date}`;
                const ref = doc(db, 'staff_attendance', docId);
                batch.set(ref, { isPaid: true }, { merge: true });
            });

            // Find selected account if any
            const account = accountId ? financeAccounts.find(a => a.id === accountId) : null;
            const method = account ? (account.type === 'cash' ? 'Cash' : 'Bank') : 'Cash';

            // 2. Create Finance Transaction
            const transactionRef = doc(collection(db, 'finance_transactions'));
            const voucherNo = `SAL-${Math.floor(Date.now() / 1000).toString().slice(-5)}`;

            batch.set(transactionRef, {
                voucherNo,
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
        try {
            const email = formData.email.toLowerCase().trim();
            const staffData: any = {
                email,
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
                updatedAt: serverTimestamp(),
                createdAt: editingStaff?.createdAt || serverTimestamp()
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
                // Note: defaultFinanceAccount and requireOnlineVerification are kept from formData if any
            }

            if (!editingStaff) {
                const secondaryApp = initializeApp(firebaseConfig, "Secondary");
                const secondaryAuth = getAuth(secondaryApp);
                await createUserWithEmailAndPassword(secondaryAuth, email, formData.password);
                await signOut(secondaryAuth);
                await deleteApp(secondaryApp);
            }

            await setDoc(doc(db, 'admins', email), staffData);

            setIsModalOpen(false);
            setEditingStaff(null);
        } catch (err: any) {
            addNotification({ title: 'Staff Update Failed', message: 'There was an error saving the staff profile.', type: 'error' });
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
        try {
            const staffId = confirmModal.staffId;
            const staffMember = staffList.find(s => s.id === staffId);

            if (!staffMember) return;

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

            setConfirmModal({ ...confirmModal, isOpen: false, staffId: '', title: '', message: '' });
        } catch (err) {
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

        const matchesBranch = !activeBranchId || activeBranchId === 'all' ||
            (s.branchAccess && Array.isArray(s.branchAccess) && s.branchAccess.includes(activeBranchId!));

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
                />
            ) : currentView === 'shifts' ? (
                <ShiftManagement />
            ) : (
                <StaffList
                    staffList={filteredStaff}
                    loading={loading}
                    onViewAnalytics={(staff) => setAnalyticsStaff(staff)}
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
        </div>
    );
}
