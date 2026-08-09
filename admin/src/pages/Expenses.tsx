import { useState, useEffect, useMemo } from 'react';
import { db } from '../firebase';
import {
    collection,
    onSnapshot,
    deleteDoc,
    doc,
    query,
    orderBy,
    Timestamp,
    runTransaction,
    where
} from 'firebase/firestore';
import { useSearch } from '../context/SearchContext';
import { useAuth } from '../context/AuthContext';
import ConfirmationModal from '../components/ui/ConfirmationModal';
import { Clock, Filter, PlusCircle, Wallet, Package, TrendingDown, Edit2, Trash2, X, Users, Building2, Server } from 'lucide-react';
import { useMenuStore } from '../store/useMenuStore';
import { useLocalServerStore } from '../store/useLocalServerStore';
import axios from 'axios';

interface Expense {
    id: string;
    title: string;
    amount: number;
    category: string;
    date: Timestamp;
    description: string;
    paymentMethod: string;
    reference?: string;
    linkedInventoryId?: string;
    unitsBought?: number;
    unitPrice?: number;
    linkedStaffId?: string;
    branchId?: string;
}

interface InventoryItem {
    id: string;
    name: string;
    quantity: number;
    unit: string;
    unitCost?: number;
    branchId?: string;
    branchIds?: string[];
}

interface Supplier {
    id: string;
    name: string;
    branchId?: string;
}

interface Staff {
    id: string;
    displayName: string;
    salary?: {
        amount: number;
        frequency: string;
    };
    role?: string;
    branchAccess?: string[];
}

export default function Expenses() {
    const { activeBranchId: currentActiveBranchId } = useAuth();
    const { isMongoLocalEnabled, localServerUrl, isSqliteLocalEnabled, isSqliteCloudSyncEnabled } = useLocalServerStore();
    const { branches } = useMenuStore();

    const activeBusinessDate = useMemo(() => {
        const activeBranch = branches.find(b => b.id === currentActiveBranchId);
        return activeBranch?.businessDate || new Date().toISOString().split('T')[0];
    }, [branches, currentActiveBranchId]);

    const [expenses, setExpenses] = useState<Expense[]>(() => {
        const cached = localStorage.getItem('expenses_cache');
        return cached ? JSON.parse(cached) : [];
    });
    const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [staffList, setStaffList] = useState<Staff[]>([]);
    const [loading, setLoading] = useState(!localStorage.getItem('expenses_cache'));
    const [isSaving, setIsSaving] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const { searchQuery } = useSearch();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
    const [categoryFilter, setCategoryFilter] = useState('All');
    const [timeRange, setTimeRange] = useState('Today');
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

    // Helper to safely convert Firebase Timestamp to Date (handles serialized objects from cache)
    const safeToDate = (timestamp: any): Date | null => {
        if (!timestamp) return null;
        if (typeof timestamp.toDate === 'function') return timestamp.toDate();
        if (timestamp.seconds !== undefined) return new Date(timestamp.seconds * 1000);
        if (typeof timestamp === 'string') return new Date(timestamp);
        if (timestamp instanceof Date) return timestamp;
        return new Date(timestamp);
    };

    // Delete Confirmation State
    const [confirmAction, setConfirmAction] = useState<{
        isOpen: boolean;
        expenseId: string;
    }>({
        isOpen: false,
        expenseId: ''
    });

    const categories = ['Utilities', 'Rent', 'Salaries', 'Supplies', 'Marketing', 'Maintenance', 'Other'];
    const paymentMethods = ['Cash', 'Bank Transfer', 'Credit Card', 'Cheque'];

    // Form State
    const [formData, setFormData] = useState({
        title: '',
        amount: 0,
        category: 'Supplies',
        date: activeBusinessDate,
        description: '',
        paymentMethod: 'Cash',
        reference: '',
        linkedInventoryId: '',
        unitsBought: 0,
        unitPrice: 0,
        linkedSupplierId: '',
        supplierTransactionType: 'BILL' as 'BILL' | 'PAYMENT' | 'PAID' | 'PARTIAL',
        paidAmount: 0,
        linkedStaffId: '',
        branchId: (currentActiveBranchId === 'all' || !currentActiveBranchId) ? '' : currentActiveBranchId
    });

    const fetchLocalData = async () => {
        const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
        if (isTauri && isMongoLocalEnabled) {
            try {
                const { mongoService } = await import('../services/mongoService');
                const [expData, invData, supData, staffData] = await Promise.all([
                    mongoService.find('expenses', {}).catch(() => []),
                    mongoService.find('inventory', {}).catch(() => []),
                    mongoService.find('suppliers', {}).catch(() => []),
                    mongoService.find('admins', {}).catch(() => [])
                ]);

                setExpenses(expData);
                localStorage.setItem('expenses_cache', JSON.stringify(expData));
                setInventoryItems(invData);
                setSuppliers(supData);
                const filteredStaff = staffData.filter((d: any) =>
                    (d.displayName || d.name) &&
                    d.isDeveloper !== true &&
                    String(d.isDeveloper).toLowerCase() !== 'true' &&
                    d.isdeveloper !== true &&
                    String(d.isdeveloper).toLowerCase() !== 'true'
                ).map((d: any) => ({
                    id: d.id || d._id,
                    displayName: d.displayName || d.name,
                    salary: d.salary,
                    role: d.role,
                    email: d.email,
                    branchId: d.branchId || 'all'
                }));
                setStaffList(filteredStaff);
                return;
            } catch (err) {
                console.error("Native Tauri Mongo Expenses Fetch Error:", err);
            }
        }

        if (!isMongoLocalEnabled) return;
        try {
            const params = new URLSearchParams();
            if (currentActiveBranchId && currentActiveBranchId !== 'all') {
                params.append('branchId', currentActiveBranchId);
            }

            // Fetch Expenses
            const expRes = await axios.get(`${localServerUrl}/api/expenses`, { params });
            if (expRes.status === 200 && expRes.data.success) {
                const data = expRes.data.data.map((exp: any) => ({
                    ...exp,
                    id: exp.id || exp._id
                }));
                setExpenses(data);
                localStorage.setItem('expenses_cache', JSON.stringify(data));
            }

            // Fetch Inventory
            const invRes = await axios.get(`${localServerUrl}/api/inventory`, { params });
            if (invRes.status === 200 && invRes.data.success && Array.isArray(invRes.data.data)) {
                setInventoryItems(invRes.data.data.map((item: any) => ({
                    ...item,
                    id: item.id || item._id
                })));
            }

            // Fetch Suppliers
            const supRes = await axios.get(`${localServerUrl}/api/suppliers`, { params });
            if (supRes.status === 200 && supRes.data.success && Array.isArray(supRes.data.data)) {
                setSuppliers(supRes.data.data.map((sup: any) => ({
                    ...sup,
                    id: sup.id || sup._id
                })));
            }

            // Fetch Staff (Admins)
            const staffRes = await axios.get(`${localServerUrl}/api/admins`, { params });
            if (staffRes.status === 200 && staffRes.data.success && Array.isArray(staffRes.data.data)) {
                const allAdmins = staffRes.data.data;
                const filteredStaff = allAdmins.filter((data: any) => 
                    (data.displayName || data.name) && 
                    data.isDeveloper !== true && 
                    String(data.isDeveloper).toLowerCase() !== 'true' &&
                    data.isdeveloper !== true &&
                    String(data.isdeveloper).toLowerCase() !== 'true'
                ).map((data: any) => ({
                    id: data.id || data._id,
                    displayName: data.displayName || data.name,
                    salary: data.salary,
                    role: data.role,
                    email: data.email,
                    branchId: data.branchId || 'all'
                })) as Staff[];
                setStaffList(filteredStaff);
            }
        } catch (err) {
            console.error("Local expenses fetch error:", err);
        } finally {
            setLoading(false);
        }
    };

    const fetchSqliteData = async () => {
        try {
            const { sqliteService } = await import('../services/sqliteService');
            await sqliteService.initialize();

            const [expRows, invRows, supRows, staffRows] = await Promise.all([
                sqliteService.query('SELECT data FROM expenses'),
                sqliteService.query('SELECT data FROM inventories'),
                sqliteService.query('SELECT data FROM suppliers'),
                sqliteService.query('SELECT data FROM admins')
            ]);

            // 1. Process Expenses
            let expData = expRows.map(r => JSON.parse(r.data)) as Expense[];
            if (currentActiveBranchId && currentActiveBranchId !== 'all') {
                expData = expData.filter((exp: any) => exp.branchId === currentActiveBranchId);
            }
            setExpenses(expData);
            localStorage.setItem('expenses_cache', JSON.stringify(expData));

            // 2. Process Inventory
            let invData = invRows.map(r => JSON.parse(r.data)) as InventoryItem[];
            if (currentActiveBranchId && currentActiveBranchId !== 'all') {
                invData = invData.filter((item: any) =>
                    item.branchId === currentActiveBranchId ||
                    item.branchId === 'all' ||
                    (item.branchIds && Array.isArray(item.branchIds) && (item.branchIds.includes(currentActiveBranchId) || item.branchIds.includes('all')))
                );
            }
            setInventoryItems(invData);

            // 3. Process Suppliers
            let supData = supRows.map(r => JSON.parse(r.data)) as Supplier[];
            if (currentActiveBranchId && currentActiveBranchId !== 'all') {
                supData = supData.filter((s: any) =>
                    s.branchId === currentActiveBranchId ||
                    s.branchId === 'all' ||
                    (s.branchIds && Array.isArray(s.branchIds) && (s.branchIds.includes(currentActiveBranchId) || s.branchIds.includes('all')))
                );
            }
            setSuppliers(supData);

            // 4. Process Staff (Admins)
            let staffData = staffRows.map(r => JSON.parse(r.data)) as any[];
            const filteredStaff = staffData.filter((data: any) => 
                (data.displayName || data.name) && 
                data.isDeveloper !== true && 
                String(data.isDeveloper).toLowerCase() !== 'true' &&
                data.isdeveloper !== true &&
                String(data.isdeveloper).toLowerCase() !== 'true'
            ).filter((data: any) => {
                if (!currentActiveBranchId || currentActiveBranchId === 'all') return true;
                return data.branchAccess && Array.isArray(data.branchAccess) && 
                       (data.branchAccess.includes(currentActiveBranchId) || data.branchAccess.includes('all'));
            }).map((data: any) => ({
                id: data.id,
                displayName: data.displayName || data.name,
                salary: data.salary,
                role: data.role,
                branchAccess: data.branchAccess
            })) as Staff[];
            setStaffList(filteredStaff);

        } catch (err) {
            console.error("Local SQLite fetch error:", err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (isSqliteLocalEnabled) {
            fetchSqliteData();
            const interval = setInterval(fetchSqliteData, 10000);
            return () => clearInterval(interval);
        } else if (isMongoLocalEnabled) {
            fetchLocalData();
            const interval = setInterval(fetchLocalData, 10000); // Polling for updates
            return () => clearInterval(interval);
        } else {
            let q = query(collection(db, 'expenses'), orderBy('date', 'desc'));
            

            if (currentActiveBranchId && currentActiveBranchId !== 'all') {
                q = query(q, where('branchId', '==', currentActiveBranchId));
                // We'll filter inventory, suppliers, and staff in-memory for more complex 'all' logic
            }

            const unsubscribe = onSnapshot(q, (snapshot) => {
                const expenseData = snapshot.docs.map(doc => ({
                    id: doc.id,
                    ...doc.data()
                })) as Expense[];
                setExpenses(expenseData);
                localStorage.setItem('expenses_cache', JSON.stringify(expenseData));
                setLoading(false);
            });

            const invUnsubscribe = onSnapshot(query(collection(db, 'inventory')), (snapshot) => {
                const allData = snapshot.docs.map(doc => ({
                    id: doc.id,
                    ...doc.data()
                }));

                const filteredAndMapped = (currentActiveBranchId && currentActiveBranchId !== 'all'
                    ? allData.filter((item: any) =>
                        item.branchId === currentActiveBranchId ||
                        item.branchId === 'all' ||
                        (item.branchIds && Array.isArray(item.branchIds) && (item.branchIds.includes(currentActiveBranchId) || item.branchIds.includes('all')))
                    )
                    : allData).map((item: any) => ({
                        id: item.id,
                        name: item.name,
                        quantity: item.quantity,
                        unit: item.unit,
                        unitCost: item.unitCost,
                        branchId: item.branchId,
                        branchIds: item.branchIds
                    })) as InventoryItem[];

                setInventoryItems(filteredAndMapped);
            });

            const supUnsubscribe = onSnapshot(query(collection(db, 'suppliers')), (snapshot) => {
                const allData = snapshot.docs.map(doc => ({
                    id: doc.id,
                    ...doc.data()
                })) as any[];

                const filtered = (currentActiveBranchId && currentActiveBranchId !== 'all'
                    ? allData.filter((s: any) =>
                        s.branchId === currentActiveBranchId || 
                        s.branchId === 'all' ||
                        (s.branchIds && Array.isArray(s.branchIds) && (s.branchIds.includes(currentActiveBranchId) || s.branchIds.includes('all')))
                    )
                    : allData).map(s => ({
                        id: s.id,
                        name: s.name,
                        branchId: s.branchId
                    })) as Supplier[];
                setSuppliers(filtered);
            });

            const staffUnsubscribe = onSnapshot(query(collection(db, 'admins')), (snapshot) => {
                const allData = snapshot.docs.map(doc => ({
                    id: doc.id,
                    ...doc.data()
                })) as any[];

                const data = allData
                    .filter((data: any) => 
                        (data.displayName || data.name) && 
                        data.isDeveloper !== true && 
                        String(data.isDeveloper).toLowerCase() !== 'true' &&
                        data.isdeveloper !== true &&
                        String(data.isdeveloper).toLowerCase() !== 'true'
                    )
                    .filter((data: any) => {
                        if (!currentActiveBranchId || currentActiveBranchId === 'all') return true;
                        return data.branchAccess && Array.isArray(data.branchAccess) && 
                               (data.branchAccess.includes(currentActiveBranchId) || data.branchAccess.includes('all'));
                    })
                    .map((data: any) => ({
                        id: data.id,
                        displayName: data.displayName || data.name,
                        salary: data.salary,
                        role: data.role,
                        branchAccess: data.branchAccess
                    })) as Staff[];
                setStaffList(data);
            });

            return () => {
                unsubscribe();
                invUnsubscribe();
                supUnsubscribe();
                staffUnsubscribe();
            };
        }
    }, [currentActiveBranchId, isMongoLocalEnabled, localServerUrl, isSqliteLocalEnabled]);

    const filteredExpenses = useMemo(() => {
        return expenses.filter(expense => {
            const dateObj = safeToDate(expense.date);
            if (!dateObj) return false;

            const now = new Date();
            let matchesTime = true;

            if (timeRange === 'Today') {
                const year = dateObj.getFullYear();
                const month = String(dateObj.getMonth() + 1).padStart(2, '0');
                const day = String(dateObj.getDate()).padStart(2, '0');
                const dateStr = `${year}-${month}-${day}`;
                matchesTime = dateStr === activeBusinessDate;
            } else if (timeRange === 'This Week') {
                const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
                matchesTime = dateObj >= weekAgo;
            } else if (timeRange === 'This Month') {
                matchesTime = dateObj.getMonth() === now.getMonth() && dateObj.getFullYear() === now.getFullYear();
            } else if (timeRange === 'This Year') {
                matchesTime = dateObj.getFullYear() === now.getFullYear();
            }

            const matchesSearch = expense.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                expense.description.toLowerCase().includes(searchQuery.toLowerCase());
            const matchesCategory = categoryFilter === 'All' || expense.category === categoryFilter;

            return matchesTime && matchesSearch && matchesCategory;
        });
    }, [expenses, searchQuery, categoryFilter, timeRange, activeBusinessDate]);

    const totalExpenses = useMemo(() => {
        return filteredExpenses.reduce((sum, exp) => sum + exp.amount, 0);
    }, [filteredExpenses]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);

        const timestamp = isMongoLocalEnabled ? new Date().toISOString() : Timestamp.now();
        const expenseDate = isMongoLocalEnabled ? new Date(formData.date).toISOString() : Timestamp.fromDate(new Date(formData.date));

        const data: any = {
            title: formData.title,
            amount: Number(formData.amount),
            category: formData.category,
            date: expenseDate,
            description: formData.description,
            paymentMethod: formData.paymentMethod,
            reference: formData.reference,
            branchId: formData.branchId || '',
            updatedAt: timestamp
        };

        if (formData.linkedInventoryId) {
            data.linkedInventoryId = formData.linkedInventoryId;
            data.unitsBought = Number(formData.unitsBought);
            data.unitPrice = Number(formData.unitPrice);
        }

        if (formData.linkedSupplierId) {
            data.linkedSupplierId = formData.linkedSupplierId;
            data.supplierTransactionType = formData.supplierTransactionType;
            data.paidAmount = formData.paidAmount;
        }

        if (formData.linkedStaffId) {
            data.linkedStaffId = formData.linkedStaffId;
        }

        if (isSqliteLocalEnabled) {
            try {
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.initialize();

                const expenseId = editingExpense?.id || `expense_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                
                const localExpenseData = {
                    id: expenseId,
                    title: formData.title,
                    amount: Number(formData.amount),
                    category: formData.category,
                    date: new Date(formData.date).toISOString(),
                    description: formData.description,
                    paymentMethod: formData.paymentMethod,
                    reference: formData.reference || '',
                    branchId: formData.branchId || '',
                    updatedAt: new Date().toISOString()
                } as any;

                if (formData.linkedInventoryId) {
                    localExpenseData.linkedInventoryId = formData.linkedInventoryId;
                    localExpenseData.unitsBought = Number(formData.unitsBought);
                    localExpenseData.unitPrice = Number(formData.unitPrice);
                }

                if (formData.linkedSupplierId) {
                    localExpenseData.linkedSupplierId = formData.linkedSupplierId;
                    localExpenseData.supplierTransactionType = formData.supplierTransactionType;
                    localExpenseData.paidAmount = formData.paidAmount;
                }

                if (formData.linkedStaffId) {
                    localExpenseData.linkedStaffId = formData.linkedStaffId;
                }

                await sqliteService.transaction(async (dbInstance) => {
                    let inventoryUpdateData: { id: string, newQty: number, newUnitCost: number } | null = null;
                    let supplierUpdateData: { id: string, newBalance: number } | null = null;

                    if (!editingExpense && formData.linkedInventoryId && formData.unitsBought > 0) {
                        const rows = await sqliteService.query('SELECT data FROM inventories WHERE id = ?', [formData.linkedInventoryId]);
                        if (rows.length > 0) {
                            const invData = JSON.parse(rows[0].data);
                            inventoryUpdateData = {
                                id: formData.linkedInventoryId,
                                newQty: (invData.quantity || 0) + Number(formData.unitsBought),
                                newUnitCost: Number(formData.unitPrice)
                            };
                            invData.quantity = inventoryUpdateData.newQty;
                            invData.unitCost = inventoryUpdateData.newUnitCost;
                            invData.updatedAt = new Date().toISOString();

                            await dbInstance.run(
                                'INSERT INTO inventories (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                                [formData.linkedInventoryId, JSON.stringify(invData), new Date().toISOString(), 'synced']
                            );
                        }
                    }

                    if (!editingExpense && formData.linkedSupplierId) {
                        const rows = await sqliteService.query('SELECT data FROM suppliers WHERE id = ?', [formData.linkedSupplierId]);
                        if (rows.length > 0) {
                            const supplierDoc = JSON.parse(rows[0].data);
                            const currentBal = supplierDoc.currentBalance || 0;
                            const val = Number(formData.amount);
                            let newSupplierBalance = currentBal;
                            if (formData.supplierTransactionType === 'BILL') {
                                newSupplierBalance = currentBal + val;
                            } else if (formData.supplierTransactionType === 'PAYMENT') {
                                newSupplierBalance = currentBal - val;
                            } else if (formData.supplierTransactionType === 'PARTIAL') {
                                const unpaid = val - Number(formData.paidAmount || 0);
                                newSupplierBalance = currentBal + unpaid;
                            }

                            supplierUpdateData = {
                                id: formData.linkedSupplierId,
                                newBalance: newSupplierBalance
                            };

                            supplierDoc.currentBalance = newSupplierBalance;
                            supplierDoc.updatedAt = new Date().toISOString();

                            await dbInstance.run(
                                'INSERT INTO suppliers (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                                [formData.linkedSupplierId, JSON.stringify(supplierDoc), new Date().toISOString(), 'synced']
                            );

                            const txId = `suptx_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                            let txDesc = `Expense: ${formData.title}`;
                            let txAmount = Number(formData.amount);

                            if (formData.supplierTransactionType === 'PAID') {
                                txDesc += ` (Paid In Full)`;
                            } else if (formData.supplierTransactionType === 'PARTIAL') {
                                txDesc += ` (Partial: Paid ${formData.paidAmount})`;
                                txAmount = Number(formData.amount) - Number(formData.paidAmount);
                            }

                            const txData = {
                                id: txId,
                                supplierId: formData.linkedSupplierId,
                                type: formData.supplierTransactionType,
                                amount: txAmount,
                                description: txDesc,
                                date: new Date().toISOString()
                            };

                            await dbInstance.run(
                                'INSERT INTO suppliertransactions (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                                [txId, JSON.stringify(txData), new Date().toISOString(), 'synced']
                            );
                        }
                    }

                    let syncStatus = 'pending';
                    if (isSqliteCloudSyncEnabled && isOnline) {
                        try {
                            const { runTransaction, doc, collection } = await import('firebase/firestore');
                            const fbData = {
                                title: localExpenseData.title,
                                amount: localExpenseData.amount,
                                category: localExpenseData.category,
                                date: Timestamp.fromDate(new Date(localExpenseData.date)),
                                description: localExpenseData.description,
                                paymentMethod: localExpenseData.paymentMethod,
                                reference: localExpenseData.reference,
                                branchId: localExpenseData.branchId,
                                updatedAt: Timestamp.now()
                            } as any;
                            if (localExpenseData.linkedInventoryId) {
                                fbData.linkedInventoryId = localExpenseData.linkedInventoryId;
                                fbData.unitsBought = localExpenseData.unitsBought;
                                fbData.unitPrice = localExpenseData.unitPrice;
                            }
                            if (localExpenseData.linkedSupplierId) {
                                fbData.linkedSupplierId = localExpenseData.linkedSupplierId;
                                fbData.supplierTransactionType = localExpenseData.supplierTransactionType;
                                fbData.paidAmount = localExpenseData.paidAmount;
                            }
                            if (localExpenseData.linkedStaffId) {
                                fbData.linkedStaffId = localExpenseData.linkedStaffId;
                            }

                            await runTransaction(db, async (fbTx) => {
                                if (editingExpense) {
                                    fbTx.update(doc(db, 'expenses', editingExpense.id), fbData);
                                } else {
                                    fbTx.set(doc(db, 'expenses', expenseId), {
                                        ...fbData,
                                        createdAt: Timestamp.now()
                                    });

                                    if (inventoryUpdateData) {
                                        fbTx.update(doc(db, 'inventory', inventoryUpdateData.id), {
                                            quantity: inventoryUpdateData.newQty,
                                            unitCost: inventoryUpdateData.newUnitCost,
                                            updatedAt: Timestamp.now()
                                        });
                                    }

                                    if (supplierUpdateData) {
                                        fbTx.update(doc(db, 'suppliers', supplierUpdateData.id), {
                                            currentBalance: supplierUpdateData.newBalance,
                                            updatedAt: Timestamp.now()
                                        });

                                        let txDesc = `Expense: ${formData.title}`;
                                        let txAmount = Number(formData.amount);
                                        if (formData.supplierTransactionType === 'PAID') {
                                            txDesc += ` (Paid In Full)`;
                                        } else if (formData.supplierTransactionType === 'PARTIAL') {
                                            txDesc += ` (Partial: Paid ${formData.paidAmount})`;
                                            txAmount = Number(formData.amount) - Number(formData.paidAmount);
                                        }

                                        fbTx.set(doc(collection(db, 'supplier_transactions')), {
                                            supplierId: formData.linkedSupplierId,
                                            type: formData.supplierTransactionType,
                                            amount: txAmount,
                                            description: txDesc,
                                            date: Timestamp.now()
                                        });
                                    }
                                }
                            });

                            syncStatus = 'synced';
                        } catch (fbErr) {
                            console.error('[Expenses SQLite Sync] Firestore transaction failed:', fbErr);
                        }
                    }

                    await dbInstance.run(
                        'INSERT INTO expenses (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [expenseId, JSON.stringify(localExpenseData), new Date().toISOString(), syncStatus]
                    );
                });

                setIsModalOpen(false);
                resetForm();
                await fetchSqliteData();
            } catch (error: any) {
                console.error("SQLite expense save failed:", error);
                alert("Failed to save expense: " + error.message);
            } finally {
                setIsSaving(false);
            }
            return;
        }

        if (isMongoLocalEnabled) {
            // Optimistic Update
            const optimisticId = editingExpense ? editingExpense.id : `temp-${Date.now()}`;
            const optimisticExpense = { ...data, id: optimisticId };
            
            const previousExpenses = [...expenses];
            const previousInventory = [...inventoryItems];
            const previousSuppliers = [...suppliers];

            if (editingExpense) {
                setExpenses(prev => prev.map(exp => exp.id === editingExpense.id ? optimisticExpense : exp));
            } else {
                setExpenses(prev => [optimisticExpense, ...prev]);
            }
            
            setIsModalOpen(false);

            try {
                const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                if (isTauri) {
                    const { mongoService } = await import('../services/mongoService');
                    const expId = editingExpense?.id || optimisticId;
                    await mongoService.updateOne('expenses', { id: expId }, { ...data, id: expId }, true);

                    // If linked to supplier, update supplier balance & add suppliertransaction
                    if (formData.linkedSupplierId) {
                        const supRows = await mongoService.find('suppliers', { id: formData.linkedSupplierId }).catch(() => []);
                        if (supRows.length > 0) {
                            const supDoc = supRows[0];
                            const currentBal = supDoc.currentBalance || 0;
                            const val = Number(formData.amount);
                            let newBal = currentBal;
                            if (formData.supplierTransactionType === 'BILL') newBal += val;
                            else if (formData.supplierTransactionType === 'PAYMENT') newBal -= val;
                            else if (formData.supplierTransactionType === 'PARTIAL') newBal += (val - Number(formData.paidAmount || 0));

                            await mongoService.updateOne('suppliers', { id: formData.linkedSupplierId }, {
                                ...supDoc,
                                currentBalance: newBal,
                                updatedAt: new Date().toISOString()
                            }, true);

                            const txId = `suptx_${Date.now()}`;
                            let txDesc = `Expense: ${formData.title}`;
                            let txAmount = val;
                            if (formData.supplierTransactionType === 'PAID') txDesc += ` (Paid In Full)`;
                            else if (formData.supplierTransactionType === 'PARTIAL') {
                                txDesc += ` (Partial: Paid ${formData.paidAmount})`;
                                txAmount = val - Number(formData.paidAmount || 0);
                            }

                            await mongoService.updateOne('suppliertransactions', { id: txId }, {
                                id: txId,
                                supplierId: formData.linkedSupplierId,
                                type: formData.supplierTransactionType,
                                amount: txAmount,
                                description: txDesc,
                                date: new Date().toISOString(),
                                updatedAt: new Date().toISOString()
                            }, true);
                        }
                    }

                    setExpenses(prev => prev.map(exp => exp.id === optimisticId ? { ...data, id: expId } : exp));
                } else {
                    // 1. Save Expense
                    const url = editingExpense 
                        ? `${localServerUrl}/api/expenses/${editingExpense.id}`
                        : `${localServerUrl}/api/expenses`;
                    
                    const res = editingExpense 
                        ? await axios.put(url, data)
                        : await axios.post(url, data);

                    if (res.status !== 200 && res.status !== 201) throw new Error('Failed to save to local server');
                    
                    const savedExpense = res.data.data;
                    const finalId = savedExpense.id || savedExpense._id;

                    // Replace temp ID with real ID
                    setExpenses(prev => prev.map(exp => exp.id === optimisticId ? { ...savedExpense, id: finalId } : exp));
                    
                    // Refetch inventory and suppliers to get updated balances from server
                    const params = new URLSearchParams();
                    if (currentActiveBranchId && currentActiveBranchId !== 'all') {
                        params.append('branchId', currentActiveBranchId);
                    }
                    
                    const [invRes, supRes] = await Promise.all([
                        axios.get(`${localServerUrl}/api/inventory`, { params }),
                        axios.get(`${localServerUrl}/api/suppliers`, { params })
                    ]);

                    if (invRes.data.success) {
                        setInventoryItems(invRes.data.data.map((item: any) => ({
                            ...item,
                            id: item.id || item._id
                        })));
                    }
                    if (supRes.data.success) {
                        setSuppliers(supRes.data.data.map((sup: any) => ({
                            ...sup,
                            id: sup.id || sup._id
                        })));
                    }
                }

                await fetchLocalData();
                resetForm();
            } catch (err) {
                console.error("Local save error:", err);
                setExpenses(previousExpenses); // Rollback
                setInventoryItems(previousInventory);
                setSuppliers(previousSuppliers);
                alert("Failed to save to local server. Rolling back...");
                setIsModalOpen(true);
            } finally {
                setIsSaving(false);
            }
            return;
        }

        try {
            await runTransaction(db, async (transaction) => {
                let inventoryUpdateData: { ref: any, newQty: number, newUnitCost: number } | null = null;
                let supplierRef: any = null;
                let newSupplierBalance = 0;

                if (!editingExpense && formData.linkedInventoryId && formData.unitsBought > 0) {
                    const invRef = doc(db, 'inventory', formData.linkedInventoryId);
                    const invDoc = await transaction.get(invRef);
                    if (invDoc.exists()) {
                        inventoryUpdateData = {
                            ref: invRef,
                            newQty: (invDoc.data().quantity || 0) + Number(formData.unitsBought),
                            newUnitCost: Number(formData.unitPrice)
                        };
                    }
                }

                if (!editingExpense && formData.linkedSupplierId) {
                    supplierRef = doc(db, 'suppliers', formData.linkedSupplierId);
                    const supplierDoc = await transaction.get(supplierRef);
                    if (supplierDoc.exists()) {
                        const currentBal = (supplierDoc.data() as any).currentBalance || 0;
                        const val = Number(formData.amount);
                        if (formData.supplierTransactionType === 'BILL') {
                            newSupplierBalance = currentBal + val;
                        } else if (formData.supplierTransactionType === 'PAYMENT') {
                            newSupplierBalance = currentBal - val;
                        } else if (formData.supplierTransactionType === 'PARTIAL') {
                            const unpaid = val - Number(formData.paidAmount || 0);
                            newSupplierBalance = currentBal + unpaid;
                        } else {
                            // PAID/NEUTRAL - no balance change
                            newSupplierBalance = currentBal;
                        }
                    }
                }

                if (editingExpense) {
                    transaction.update(doc(db, 'expenses', editingExpense.id), data);
                } else {
                    const newExpenseRef = doc(collection(db, 'expenses'));
                    transaction.set(newExpenseRef, data);

                    if (inventoryUpdateData) {
                        transaction.update(inventoryUpdateData.ref, {
                            quantity: inventoryUpdateData.newQty,
                            unitCost: inventoryUpdateData.newUnitCost,
                            updatedAt: Timestamp.now()
                        });
                    }

                    if (supplierRef) {
                        transaction.update(supplierRef, {
                            currentBalance: newSupplierBalance,
                            updatedAt: Timestamp.now()
                        });

                        const newTxRef = doc(collection(db, 'supplier_transactions'));
                        let txDesc = `Expense: ${formData.title}`;
                        let txAmount = Number(formData.amount);

                        if (formData.supplierTransactionType === 'PAID') {
                            txDesc += ` (Paid In Full)`;
                        } else if (formData.supplierTransactionType === 'PARTIAL') {
                            txDesc += ` (Partial: Paid ${formData.paidAmount})`;
                            txAmount = Number(formData.amount) - Number(formData.paidAmount);
                        }

                        transaction.set(newTxRef, {
                            supplierId: formData.linkedSupplierId,
                            type: formData.supplierTransactionType,
                            amount: txAmount,
                            description: txDesc,
                            date: Timestamp.now()
                        });
                    }
                }
            });

            setIsModalOpen(false);
            resetForm();
        } catch (error) {
            console.error("Error saving expense:", error);
            alert("Failed to save expense: " + (error as any).message);
        } finally {
            setIsSaving(false);
        }
    };

    const handleDelete = async () => {
        if (!confirmAction.expenseId) return;
        
        if (isSqliteLocalEnabled) {
            const deletedId = confirmAction.expenseId;
            // Optimistic Remove
            const previousExpenses = [...expenses];
            setExpenses(prev => prev.filter(exp => exp.id !== deletedId));
            setConfirmAction({ isOpen: false, expenseId: '' });

            try {
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.initialize();

                if (isSqliteCloudSyncEnabled && isOnline) {
                    try {
                        await deleteDoc(doc(db, 'expenses', deletedId));
                    } catch (fbErr) {
                        console.error('[Expenses SQLite Delete Sync] Firestore delete failed:', fbErr);
                    }
                }

                await sqliteService.run('DELETE FROM expenses WHERE id = ?', [deletedId]);
                await fetchSqliteData();
            } catch (err: any) {
                console.error("Local SQLite delete error:", err);
                alert("Failed to delete local record. Rolling back...");
                setExpenses(previousExpenses);
            } finally {
                setIsDeleting(false);
            }
            return;
        }

        if (isMongoLocalEnabled) {
            const deletedId = confirmAction.expenseId;
            // Optimistic Remove
            const previousExpenses = [...expenses];
            setExpenses(prev => prev.filter(exp => exp.id !== deletedId));
            setConfirmAction({ isOpen: false, expenseId: '' });

            try {
                const res = await axios.delete(`${localServerUrl}/api/expenses/${deletedId}`);
                if (res.status !== 200 && res.status !== 204) throw new Error('Failed to delete from local server');
                await fetchLocalData();
            } catch (err) {
                console.error("Local delete error:", err);
                alert("Failed to delete from local server. Rolling back...");
                setExpenses(previousExpenses);
            } finally {
                setIsDeleting(false);
            }
            return;
        }

        setIsDeleting(true);
        try {
            await deleteDoc(doc(db, 'expenses', confirmAction.expenseId));
            setConfirmAction({ isOpen: false, expenseId: '' });
        } catch (error) {
            console.error("Error deleting expense:", error);
            alert("Failed to delete record: " + (error as any).message);
        } finally {
            setIsDeleting(false);
        }
    };

    const resetForm = () => {
        setFormData({
            title: '',
            amount: 0,
            category: 'Supplies',
            date: activeBusinessDate,
            description: '',
            paymentMethod: 'Cash',
            reference: '',
            linkedInventoryId: '',
            unitsBought: 0,
            unitPrice: 0,
            linkedSupplierId: '',
            supplierTransactionType: 'BILL',
            paidAmount: 0,
            linkedStaffId: '',
            branchId: (currentActiveBranchId === 'all' || !currentActiveBranchId) ? '' : currentActiveBranchId
        });
        setEditingExpense(null);
    };

    const handleBranchChange = (branchId: string) => {
        setFormData(prev => ({
            ...prev,
            branchId,
            linkedInventoryId: '',
            linkedStaffId: '',
            linkedSupplierId: '',
            title: prev.branchId !== branchId && (prev.linkedInventoryId || prev.linkedStaffId) ? '' : prev.title,
            amount: prev.branchId !== branchId && (prev.linkedInventoryId || prev.linkedStaffId) ? 0 : prev.amount,
        }));
    };

    const handleInventorySelect = (id: string) => {
        const item = inventoryItems.find(i => i.id === id);
        if (item) {
            setFormData(prev => ({
                ...prev,
                linkedInventoryId: id,
                title: `Purchase: ${item.name}`,
                category: 'Supplies',
                unitPrice: item.unitCost || 0,
                amount: (prev.unitsBought || 0) * (item.unitCost || 0)
            }));
        } else {
            setFormData(prev => ({ ...prev, linkedInventoryId: '' }));
        }
    };

    const handleStaffSelect = (id: string) => {
        const staff = staffList.find(s => s.id === id);
        if (staff) {
            const amount = staff.salary?.amount || 0;
            const period = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
            setFormData(prev => ({
                ...prev,
                linkedStaffId: id,
                title: `Salary: ${staff.displayName}`,
                category: 'Salaries',
                amount: Number(amount),
                description: `Monthly salary payment for ${staff.displayName} (${period}).`
            }));
        } else {
            setFormData(prev => ({ ...prev, linkedStaffId: '' }));
        }
    };

    const calculateTotalFromUnits = (units: number, price: number) => {
        const total = units * price;
        setFormData(prev => ({ ...prev, unitsBought: units, unitPrice: price, amount: total }));
    };

    return (
        <div className="flex flex-col gap-6 md:gap-8 pb-10 animate-in fade-in slide-in-from-bottom-4 duration-700">
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-2">
                <div className="space-y-0.5">
                    <h1 className="text-xl md:text-2xl font-black text-text-main uppercase tracking-tight leading-none">Expense Tracker</h1>
                    <p className="text-text-muted text-[10px] md:text-xs font-bold uppercase tracking-widest opacity-60">Operational Outflow Management</p>
                </div>
                <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
                    <div className="relative flex-1 sm:flex-none">
                        <select
                            value={timeRange}
                            onChange={(e) => setTimeRange(e.target.value)}
                            className="appearance-none w-full sm:w-40 bg-dark/40 border border-border-subtle text-text-main text-[10px] font-black uppercase tracking-[0.2em] rounded-full pl-6 pr-10 py-4 focus:ring-1 focus:ring-primary/50 outline-none cursor-pointer transition-all shadow-xl"
                        >
                            {['Today', 'This Week', 'This Month', 'This Year', 'All Time'].map(range => (
                                <option key={range} value={range} className="bg-surface">{range}</option>
                            ))}
                        </select>
                        <Clock className="absolute right-4 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none size-5 opacity-50" />
                    </div>
                    <div className="relative flex-1 sm:flex-none">
                        <select
                            value={categoryFilter}
                            onChange={(e) => setCategoryFilter(e.target.value)}
                            className="appearance-none w-full sm:w-44 bg-dark/40 border border-border-subtle text-text-main text-[10px] font-black uppercase tracking-[0.2em] rounded-full pl-6 pr-10 py-4 focus:ring-1 focus:ring-primary/50 outline-none cursor-pointer transition-all shadow-xl"
                        >
                            <option value="All" className="bg-surface">All Categories</option>
                            {categories.map(cat => (
                                <option key={cat} value={cat} className="bg-surface">{cat}</option>
                            ))}
                        </select>
                        <Filter className="absolute right-4 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none size-5 opacity-50" />
                    </div>
                    <button
                        onClick={() => { resetForm(); setIsModalOpen(true); }}
                        className="px-6 py-4 bg-primary text-black rounded-full text-xs font-black uppercase tracking-widest hover:scale-[1.02] active:scale-[0.98] transition-all shadow-xl shadow-primary/10 cursor-pointer flex items-center gap-2 flex-1 sm:flex-none justify-center"
                    >
                        <PlusCircle className="size-5" />
                        Add Expense
                    </button>
                </div>
            </div>

            {/* Stats Overview */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="bg-surface border border-border-subtle p-8 rounded-[2rem] shadow-xl relative overflow-hidden group">
                    <div className="absolute top-0 right-0 p-4 opacity-5 group-hover:opacity-10 transition-opacity">
                        <Wallet className="size-12" />
                    </div>
                    <p className="text-[10px] font-black text-text-muted uppercase tracking-widest mb-2 flex items-center gap-2">
                        Total {timeRange} <span className="size-1 bg-primary rounded-full animate-pulse"></span>
                    </p>
                    <h3 className="text-3xl font-black text-text-main tracking-tighter italic">{totalExpenses.toLocaleString()}</h3>
                </div>
                <div className="bg-surface border border-border-subtle p-8 rounded-[2rem] shadow-xl">
                    <p className="text-[10px] font-black text-text-muted uppercase tracking-widest mb-2">Entry Count</p>
                    <h3 className="text-3xl font-black text-text-main tracking-tighter">{filteredExpenses.length} Records</h3>
                </div>
                <div className="bg-primary/5 border border-primary/20 p-8 rounded-[2rem] shadow-xl">
                    <p className="text-[10px] font-black text-primary uppercase tracking-widest mb-2">Active Timeline</p>
                    <h3 className="text-2xl font-black text-text-main tracking-tighter uppercase italic">{timeRange}</h3>
                </div>
            </div>

            {/* Expense List - Responsive Layout */}
            <div className="bg-surface border border-border-subtle rounded-[2.5rem] shadow-2xl overflow-hidden min-w-0">
                {/* Desktop Table View (lg and above) */}
                <div className="hidden lg:block overflow-x-auto no-scrollbar">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="text-text-muted text-[10px] font-black uppercase tracking-[0.2em] border-b border-border-subtle bg-dark/20">
                                <th className="p-6 pl-10">Asset & Reason</th>
                                <th className="p-6">Classification</th>
                                <th className="p-6">Transaction Date</th>
                                <th className="p-6">Method</th>
                                <th className="p-6">Outflow Amount</th>
                                <th className="p-6 text-right pr-10">Ops</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y border-border-subtle">
                            {loading ? (
                                <tr>
                                    <td colSpan={6} className="p-20 text-center text-gray-600 font-black uppercase tracking-widest animate-pulse">Syncing Ledger...</td>
                                </tr>
                            ) : filteredExpenses.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="p-20 text-center opacity-30 grayscale flex flex-col items-center">
                                        <Wallet className="size-12 mb-3" />
                                        <p className="text-[10px] font-black uppercase tracking-[0.2em]">No records in this period</p>
                                    </td>
                                </tr>
                            ) : (
                                filteredExpenses.map((exp: Expense) => (
                                    <tr key={exp.id} className="group hover:bg-surface-light transition-all">
                                        <td className="p-6 pl-10">
                                            <div className="flex items-center gap-4">
                                                <div className={`size-10 rounded-full border flex items-center justify-center transition-all ${exp.linkedInventoryId ? 'bg-primary/10 border-primary/20 text-primary' : exp.linkedStaffId ? 'bg-blue-500/10 border-blue-500/20 text-blue-500' : 'bg-red-500/10 border-red-500/20 text-red-500'}`}>
                                                    {exp.linkedInventoryId ? <Package className="size-5" /> : exp.linkedStaffId ? <Users className="size-5" /> : <TrendingDown className="size-5" />}
                                                </div>
                                                <div className="flex flex-col">
                                                    <span className="font-black text-text-main text-sm uppercase tracking-tight group-hover:text-primary transition-colors flex items-center gap-1.5">
                                                        <span>{exp.title}</span>
                                                        {(isMongoLocalEnabled || isSqliteLocalEnabled) && (
                                                            <span
                                                                title={((exp as any).isSynced !== false && (exp as any).sync !== false && (exp as any).synced !== false && (exp as any).syncStatus !== 'pending') ? 'Synced to Cloud' : 'Sync Pending'}
                                                                className={`shrink-0 ${((exp as any).isSynced !== false && (exp as any).sync !== false && (exp as any).synced !== false && (exp as any).syncStatus !== 'pending') ? 'text-green-500' : 'text-red-500 animate-pulse'}`}
                                                            >
                                                                <Server size={12} />
                                                            </span>
                                                        )}
                                                    </span>
                                                    <span className="text-[10px] text-text-muted font-medium truncate max-w-[200px]">{exp.description || 'No description'}</span>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="p-6">
                                            <span className="px-3 py-1 bg-surface-light border border-border-subtle rounded-full text-[9px] text-text-muted font-black uppercase tracking-widest">
                                                {exp.category}
                                            </span>
                                        </td>
                                        <td className="p-6">
                                            <span className="text-[10px] text-text-muted font-bold uppercase tracking-widest">
                                                {safeToDate(exp.date)?.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                                            </span>
                                        </td>
                                        <td className="p-6">
                                            <div className="flex flex-col">
                                                <span className="text-[10px] text-text-main font-black uppercase tracking-widest">{exp.paymentMethod}</span>
                                                {exp.reference && <span className="text-[8px] text-text-muted font-bold uppercase tracking-widest">Ref: {exp.reference}</span>}
                                            </div>
                                        </td>
                                        <td className="p-6">
                                            <span className="text-text-main font-black text-sm tracking-tight italic">{exp.amount.toLocaleString()}</span>
                                            {exp.unitsBought ? <div className="text-[8px] text-text-muted font-bold uppercase">{exp.unitsBought} units @ {exp.unitPrice}</div> : null}
                                        </td>
                                        <td className="p-6 text-right pr-10">
                                            <div className="flex items-center justify-end gap-2">
                                                {!exp.linkedInventoryId && (
                                                    <button
                                                        onClick={() => {
                                                            setEditingExpense(exp);
                                                            setFormData({
                                                                title: exp.title,
                                                                amount: exp.amount,
                                                                category: exp.category,
                                                                date: safeToDate(exp.date)?.toISOString().split('T')[0] || '',
                                                                description: exp.description,
                                                                paymentMethod: exp.paymentMethod,
                                                                reference: exp.reference || '',
                                                                linkedInventoryId: exp.linkedInventoryId || '',
                                                                unitsBought: exp.unitsBought || 0,
                                                                unitPrice: exp.unitPrice || 0,
                                                                linkedSupplierId: '', // Default for edit
                                                                supplierTransactionType: 'BILL',
                                                                paidAmount: 0,
                                                                linkedStaffId: exp.linkedStaffId || '',
                                                                branchId: exp.branchId || ''
                                                            });
                                                            setIsModalOpen(true);
                                                        }}
                                                        className="size-9 rounded-full border border-border-subtle hover:border-primary/30 hover:bg-primary/10 text-text-muted hover:text-primary transition-all flex items-center justify-center cursor-pointer"
                                                    >
                                                        <Edit2 className="size-5" />
                                                    </button>
                                                )}
                                                <button
                                                    onClick={() => setConfirmAction({ isOpen: true, expenseId: exp.id })}
                                                    className="size-9 rounded-full border border-border-subtle hover:border-red-500/30 hover:bg-red-500/10 text-text-muted hover:text-red-500 transition-all flex items-center justify-center cursor-pointer"
                                                >
                                                    <Trash2 className="size-5" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Mobile Card View (lg below) */}
                <div className="lg:hidden p-4 space-y-4">
                    {loading ? (
                        <div className="p-10 text-center text-gray-600 font-black uppercase tracking-widest animate-pulse">Syncing Ledger...</div>
                    ) : filteredExpenses.length === 0 ? (
                        <div className="p-10 text-center opacity-30 grayscale flex flex-col items-center">
                            <Wallet className="size-12 mb-3" />
                            <p className="text-[10px] font-black uppercase tracking-[0.2em]">No records found</p>
                        </div>
                    ) : (
                        filteredExpenses.map((exp: Expense) => (
                            <div key={exp.id} className="bg-dark/20 border border-border-subtle rounded-3xl p-5 space-y-4">
                                <div className="flex items-start justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className={`size-10 rounded-full border flex items-center justify-center shrink-0 ${exp.linkedInventoryId ? 'bg-primary/10 border-primary/20 text-primary' : exp.linkedStaffId ? 'bg-blue-500/10 border-blue-500/20 text-blue-500' : 'bg-red-500/10 border-red-500/20 text-red-500'}`}>
                                            {exp.linkedInventoryId ? <Package className="size-5" /> : exp.linkedStaffId ? <Users className="size-5" /> : <TrendingDown className="size-5" />}
                                        </div>
                                        <div className="flex flex-col min-w-0">
                                            <span className="font-black text-text-main text-sm uppercase tracking-tight truncate flex items-center gap-1.5">
                                                <span>{exp.title}</span>
                                                {(isMongoLocalEnabled || isSqliteLocalEnabled) && (
                                                    <span
                                                        title={((exp as any).isSynced !== false && (exp as any).sync !== false && (exp as any).synced !== false && (exp as any).syncStatus !== 'pending') ? 'Synced to Cloud' : 'Sync Pending'}
                                                        className={`shrink-0 ${((exp as any).isSynced !== false && (exp as any).sync !== false && (exp as any).synced !== false && (exp as any).syncStatus !== 'pending') ? 'text-green-500' : 'text-red-500 animate-pulse'}`}
                                                    >
                                                        <Server size={10} />
                                                    </span>
                                                )}
                                            </span>
                                            <span className="text-[8px] text-text-muted font-bold uppercase tracking-widest">
                                                {safeToDate(exp.date)?.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="flex gap-2">
                                        {!exp.linkedInventoryId && (
                                            <button
                                                onClick={() => {
                                                    setEditingExpense(exp);
                                                    setFormData({
                                                        title: exp.title,
                                                        amount: exp.amount,
                                                        category: exp.category,
                                                        date: safeToDate(exp.date)?.toISOString().split('T')[0] || '',
                                                        description: exp.description,
                                                        paymentMethod: exp.paymentMethod,
                                                        reference: exp.reference || '',
                                                        linkedInventoryId: exp.linkedInventoryId || '',
                                                        unitsBought: exp.unitsBought || 0,
                                                        unitPrice: exp.unitPrice || 0,
                                                        linkedSupplierId: '', // Default for edit
                                                        supplierTransactionType: 'BILL',
                                                        paidAmount: 0,
                                                        linkedStaffId: exp.linkedStaffId || '',
                                                        branchId: exp.branchId || ''
                                                    });
                                                    setIsModalOpen(true);
                                                }}
                                                className="size-8 rounded-full border border-border-subtle bg-surface-light text-text-muted flex items-center justify-center"
                                            >
                                                <Edit2 className="size-4" />
                                            </button>
                                        )}
                                        <button
                                            onClick={() => setConfirmAction({ isOpen: true, expenseId: exp.id })}
                                            className="size-8 rounded-full border border-border-subtle bg-surface-light text-text-muted flex items-center justify-center"
                                        >
                                            <Trash2 className="size-4 text-red-500/70" />
                                        </button>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-4 pt-3 border-t border-border-subtle">
                                    <div className="flex flex-col">
                                        <span className="text-[7px] text-text-muted font-bold uppercase tracking-[0.2em] mb-1">Method & Category</span>
                                        <span className="text-text-main font-black text-[10px] uppercase truncate">{exp.paymentMethod}</span>
                                        <span className="text-[8px] text-primary/60 font-bold uppercase truncate">{exp.category}</span>
                                    </div>
                                    <div className="flex flex-col items-end">
                                        <span className="text-[7px] text-text-muted font-bold uppercase tracking-[0.2em] mb-1">Total Impact</span>
                                        <span className="text-text-main font-black text-xs italic">{exp.amount.toLocaleString()}</span>
                                        {exp.unitsBought ? <span className="text-[7px] text-text-muted font-bold">{exp.unitsBought} units</span> : null}
                                    </div>
                                </div>

                                {exp.description && (
                                    <p className="text-[9px] text-text-muted line-clamp-2 italic bg-dark/20 p-2 rounded-xl">
                                        "{exp.description}"
                                    </p>
                                )}
                            </div>
                        ))
                    )}
                </div>
            </div>

            {/* Log Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-dark/90 backdrop-blur-md" onClick={() => !isSaving && setIsModalOpen(false)}></div>
                    <div className="relative w-full max-w-xl bg-surface border border-border-subtle rounded-[2.5rem] shadow-2xl overflow-hidden animate-in zoom-in duration-300 max-h-[90vh] flex flex-col">
                        <div className="p-5 sm:p-8 border-b border-border-subtle flex items-center justify-between bg-surface-light/20">
                            <h2 className="text-xl sm:text-2xl font-black text-text-main uppercase tracking-tighter">
                                {editingExpense ? 'Edit Expense' : 'Log Expense'}
                            </h2>
                            <button onClick={() => !isSaving && setIsModalOpen(false)} className="size-10 rounded-full flex items-center justify-center text-text-muted hover:text-text-main hover:bg-surface-light transition-all cursor-pointer">
                                <X className="size-5" />
                            </button>
                        </div>
                        <form onSubmit={handleSubmit} className="p-5 sm:p-8 space-y-4 sm:space-y-5 overflow-y-auto no-scrollbar">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                                {/* Inventory Link Section (Hide if Salaries) */}
                                {formData.category !== 'Salaries' && (
                                    <div className="md:col-span-2 p-4 sm:p-6 bg-primary/5 border border-primary/10 rounded-3xl space-y-3 sm:space-y-4">
                                        <div className="flex items-center justify-between">
                                            <label className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Link Inventory Asset (Optional)</label>
                                            <Package className="text-primary size-5" />
                                        </div>
                                        <select
                                            disabled={!!editingExpense}
                                            className="w-full bg-dark/40 border border-border-subtle rounded-2xl px-4 sm:px-6 py-3 sm:py-4 text-text-main focus:outline-none focus:border-primary transition-all appearance-none cursor-pointer text-xs"
                                            value={formData.linkedInventoryId}
                                            onChange={e => handleInventorySelect(e.target.value)}
                                        >
                                            <option value="">No Active Link</option>
                                            {inventoryItems
                                                .filter(item => 
                                                    !formData.branchId || 
                                                    item.branchId === formData.branchId || 
                                                    item.branchId === 'all' || 
                                                    item.branchIds?.includes(formData.branchId) ||
                                                    item.branchIds?.includes('all')
                                                )
                                                .map(item => (
                                                    <option key={item.id} value={item.id} className="bg-surface">{item.name} (Current: {item.quantity} {item.unit})</option>
                                                ))}
                                        </select>

                                        {formData.linkedInventoryId && (
                                            <div className="grid grid-cols-2 gap-3 sm:gap-4 animate-in fade-in slide-in-from-top-2 duration-300">
                                                <div className="space-y-1.5">
                                                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest pl-1">Buying Rate</label>
                                                    <input
                                                        type="number"
                                                        className="w-full bg-dark/40 border border-border-subtle rounded-xl px-3 sm:px-4 py-2 sm:py-3 text-text-main text-xs"
                                                        value={formData.unitPrice}
                                                        onChange={e => calculateTotalFromUnits(formData.unitsBought, Number(e.target.value))}
                                                    />
                                                </div>
                                                <div className="space-y-1.5">
                                                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest pl-1">Qty to Purchase</label>
                                                    <input
                                                        type="number"
                                                        className="w-full bg-dark/40 border border-border-subtle rounded-xl px-3 sm:px-4 py-2 sm:py-3 text-text-main text-xs"
                                                        value={formData.unitsBought}
                                                        onChange={e => calculateTotalFromUnits(Number(e.target.value), formData.unitPrice)}
                                                    />
                                                </div>
                                                <p className="col-span-2 text-[8px] sm:text-[9px] text-primary/60 font-black uppercase italic">* Total auto-calculated & stock updates on commit.</p>
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* Staff Salary Link (Only if Category is 'Salaries') */}
                                {formData.category === 'Salaries' && (
                                    <div className="md:col-span-2 p-4 sm:p-6 bg-blue-500/5 border border-blue-500/10 rounded-3xl space-y-3 sm:space-y-4 animate-in fade-in slide-in-from-top-2">
                                        <div className="flex items-center justify-between">
                                            <label className="text-[10px] font-black text-blue-500 uppercase tracking-[0.2em]">Pay Staff Salary</label>
                                            <Users className="text-blue-500 size-5" />
                                        </div>
                                        <select
                                            disabled={!!editingExpense}
                                            className="w-full bg-dark/40 border border-border-subtle rounded-2xl px-4 sm:px-6 py-3 sm:py-4 text-text-main focus:outline-none focus:border-blue-500 transition-all appearance-none cursor-pointer text-xs"
                                            value={formData.linkedStaffId}
                                            onChange={e => handleStaffSelect(e.target.value)}
                                        >
                                            <option value="">Select Staff Member</option>
                                            {staffList
                                                .filter(s => 
                                                    !formData.branchId || 
                                                    s.branchAccess?.includes(formData.branchId) ||
                                                    s.branchAccess?.includes('all')
                                                )
                                                .map(s => (
                                                    <option key={s.id} value={s.id} className="bg-surface">
                                                        {s.displayName} {s.salary?.amount ? `(${s.salary.amount.toLocaleString()})` : ''}
                                                    </option>
                                                ))}
                                        </select>
                                        <p className="text-[8px] text-blue-500/60 font-black uppercase italic">* Selecting staff auto-fills amount & description based on their profile settings.</p>
                                    </div>
                                )}

                                {/* Supplier Link Section (Only for New Expenses AND Not Salaries) */}
                                {!editingExpense && formData.category !== 'Salaries' && (
                                    <div className="md:col-span-2 p-4 sm:p-6 bg-surface-light/50 border border-border-subtle rounded-3xl space-y-3 sm:space-y-4">
                                        <div className="flex items-center justify-between">
                                            <label className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em] flex items-center gap-2">
                                                Link Supplier (Khata)
                                            </label>
                                        </div>

                                        <select
                                            className="w-full bg-dark/40 border border-border-subtle rounded-2xl px-4 sm:px-6 py-3 sm:py-4 text-text-main focus:outline-none focus:border-primary transition-all appearance-none cursor-pointer text-xs"
                                            value={formData.linkedSupplierId}
                                            onChange={e => setFormData({ ...formData, linkedSupplierId: e.target.value })}
                                        >
                                            <option value="">Select Supplier (Optional)</option>
                                            {suppliers
                                                .filter(s => !formData.branchId || s.branchId === formData.branchId || s.branchId === 'all')
                                                .map(s => (
                                                    <option key={s.id} value={s.id} className="bg-surface">{s.name}</option>
                                                ))}
                                        </select>

                                        {formData.linkedSupplierId && (
                                            <div className="grid grid-cols-2 gap-4 animate-in fade-in slide-in-from-top-2">
                                                <button
                                                    type="button"
                                                    onClick={() => setFormData({ ...formData, supplierTransactionType: 'BILL' })}
                                                    className={`p-4 rounded-2xl border flex flex-col items-center justify-center transition-all gap-1 cursor-pointer ${formData.supplierTransactionType === 'BILL'
                                                        ? 'bg-red-500/10 border-red-500 text-red-500 shadow-lg shadow-red-500/10'
                                                        : 'bg-dark/20 border-border-subtle text-text-muted hover:bg-dark/40'
                                                        }`}
                                                >
                                                    <span className="text-[10px] font-black uppercase tracking-widest leading-none">Bill (Udhaar)</span>
                                                    <span className="text-[8px] font-bold opacity-60">Add to Debt</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setFormData({ ...formData, supplierTransactionType: 'PAID' })}
                                                    className={`p-4 rounded-2xl border flex flex-col items-center justify-center transition-all gap-1 cursor-pointer ${formData.supplierTransactionType === 'PAID'
                                                        ? 'bg-primary/10 border-primary text-primary shadow-lg shadow-primary/10'
                                                        : 'bg-dark/20 border-border-subtle text-text-muted hover:bg-dark/40'
                                                        }`}
                                                >
                                                    <span className="text-[10px] font-black uppercase tracking-widest leading-none">Paid (Cash)</span>
                                                    <span className="text-[8px] font-bold opacity-60">No Bal Change</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setFormData({ ...formData, supplierTransactionType: 'PARTIAL' })}
                                                    className={`p-4 rounded-2xl border flex flex-col items-center justify-center transition-all gap-1 cursor-pointer ${formData.supplierTransactionType === 'PARTIAL'
                                                        ? 'bg-orange-500/10 border-orange-500 text-orange-500 shadow-lg shadow-orange-500/10'
                                                        : 'bg-dark/20 border-border-subtle text-text-muted hover:bg-dark/40'
                                                        }`}
                                                >
                                                    <span className="text-[10px] font-black uppercase tracking-widest leading-none">Partial</span>
                                                    <span className="text-[8px] font-bold opacity-60">Split Payment</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setFormData({ ...formData, supplierTransactionType: 'PAYMENT' })}
                                                    className={`p-4 rounded-2xl border flex flex-col items-center justify-center transition-all gap-1 cursor-pointer ${formData.supplierTransactionType === 'PAYMENT'
                                                        ? 'bg-green-500/10 border-green-500 text-green-500 shadow-lg shadow-green-500/10'
                                                        : 'bg-dark/20 border-border-subtle text-text-muted hover:bg-dark/40'
                                                        }`}
                                                >
                                                    <span className="text-[10px] font-black uppercase tracking-widest leading-none">Payment</span>
                                                    <span className="text-[8px] font-bold opacity-60">Pay Old Debt</span>
                                                </button>
                                            </div>
                                        )}

                                        {formData.linkedSupplierId && formData.supplierTransactionType === 'PARTIAL' && (
                                            <div className="p-4 bg-orange-500/5 border border-orange-500/10 rounded-2xl space-y-2 animate-in slide-in-from-top-2">
                                                <label className="text-[10px] font-black text-orange-500 uppercase tracking-widest pl-1">Amount Paid Today</label>
                                                <div className="relative">
                                                    <input
                                                        type="number"
                                                        max={formData.amount}
                                                        className="w-full bg-dark/40 border border-orange-500/30 rounded-xl px-4 py-3 text-text-main text-xs focus:border-orange-500 outline-none transition-all"
                                                        placeholder="How much cash was paid?"
                                                        value={formData.paidAmount}
                                                        onChange={e => setFormData({ ...formData, paidAmount: Number(e.target.value) })}
                                                    />
                                                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[10px] font-black text-orange-500/50 uppercase">Balance Add: {formData.amount - formData.paidAmount}</span>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* Branch Selection (Control Context) */}
                                <div className="md:col-span-2 p-4 sm:p-6 bg-surface-light border border-dashed border-border-subtle rounded-3xl space-y-3">
                                    <div className="flex items-center justify-between">
                                        <label className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em]">Applicable Branch</label>
                                        <Building2 className="text-text-muted size-4 opacity-50" />
                                    </div>
                                    <select
                                        className="w-full bg-dark/20 border border-border-subtle rounded-2xl px-4 py-3 text-text-main focus:outline-none focus:border-primary transition-all appearance-none cursor-pointer text-xs"
                                        value={formData.branchId || ''}
                                        onChange={e => handleBranchChange(e.target.value)}
                                    >
                                        <option value="">Global / Master Expense</option>
                                        {branches.map(b => (
                                            <option key={b.id} value={b.id} className="bg-surface">{b.name}</option>
                                        ))}
                                    </select>
                                    <p className="text-[8px] text-text-muted/60 font-black uppercase italic tracking-widest leading-relaxed">
                                        * Select a branch to link this expense, or leave as Global for general business costs.
                                    </p>
                                </div>

                                <div className="md:col-span-2 space-y-2">
                                    <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Expense Title</label>
                                    <input
                                        required
                                        type="text"
                                        placeholder="e.g. Electricity Bill, Shop Rent..."
                                        className="w-full bg-surface-light border border-border-subtle rounded-2xl px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-text-main focus:outline-none focus:border-primary transition-all"
                                        value={formData.title}
                                        onChange={e => setFormData({ ...formData, title: e.target.value })}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Amount</label>
                                    <input
                                        required
                                        readOnly={!!formData.linkedInventoryId}
                                        type="number"
                                        className={`w-full bg-surface-light border border-border-subtle rounded-2xl px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-text-main focus:outline-none focus:border-primary transition-all ${formData.linkedInventoryId ? 'opacity-50 cursor-not-allowed italic font-black' : ''}`}
                                        value={formData.amount}
                                        onChange={e => setFormData({ ...formData, amount: Number(e.target.value) })}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Category</label>
                                    <select
                                        className="w-full bg-surface-light border border-border-subtle rounded-2xl px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-text-main focus:outline-none focus:border-primary transition-all appearance-none cursor-pointer"
                                        value={formData.category}
                                        onChange={e => setFormData({ ...formData, category: e.target.value })}
                                    >
                                        {categories.map(cat => (
                                            <option key={cat} value={cat} className="bg-surface">{cat}</option>
                                        ))}
                                    </select>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Payment Method</label>
                                    <select
                                        className="w-full bg-surface-light border border-border-subtle rounded-2xl px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-text-main focus:outline-none focus:border-primary transition-all appearance-none cursor-pointer"
                                        value={formData.paymentMethod}
                                        onChange={e => setFormData({ ...formData, paymentMethod: e.target.value })}
                                    >
                                        {paymentMethods.map(pm => (
                                            <option key={pm} value={pm} className="bg-surface">{pm}</option>
                                        ))}
                                    </select>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Transaction Date</label>
                                    <input
                                        required
                                        type="date"
                                        style={{ colorScheme: 'dark' }}
                                        className="w-full bg-surface-light border border-border-subtle rounded-2xl px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-text-main focus:outline-none focus:border-primary transition-all"
                                        value={formData.date}
                                        onChange={e => setFormData({ ...formData, date: e.target.value })}
                                    />
                                </div>
                                <div className="md:col-span-2 space-y-2">
                                    <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Ref / Note (Optional)</label>
                                    <input
                                        type="text"
                                        placeholder="Reference number or note..."
                                        className="w-full bg-surface-light border border-border-subtle rounded-2xl px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-text-main focus:outline-none focus:border-primary transition-all"
                                        value={formData.reference}
                                        onChange={e => setFormData({ ...formData, reference: e.target.value })}
                                    />
                                </div>
                                <div className="md:col-span-2 space-y-2">
                                    <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Executive Summary</label>
                                    <textarea
                                        rows={2}
                                        placeholder="Details of the transaction..."
                                        className="w-full bg-surface-light border border-border-subtle rounded-2xl px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-text-main focus:outline-none focus:border-primary transition-all resize-none"
                                        value={formData.description}
                                        onChange={e => setFormData({ ...formData, description: e.target.value })}
                                    ></textarea>
                                </div>
                            </div>
                            <button
                                disabled={isSaving}
                                type="submit"
                                className={`w-full py-4 sm:py-5 bg-primary text-black rounded-full font-black uppercase tracking-widest hover:scale-[1.01] active:scale-[0.99] transition-all shadow-xl shadow-primary/20 cursor-pointer mt-2 flex items-center justify-center gap-3 ${isSaving ? 'opacity-70 cursor-wait' : ''}`}
                            >
                                {isSaving ? (
                                    <>
                                        <div className="size-4 border-2 border-black/20 border-t-black rounded-full animate-spin"></div>
                                        Processing Ledger...
                                    </>
                                ) : (
                                    editingExpense ? 'Authorize Update' : 'Commit Outflow'
                                )}
                            </button>
                        </form>
                    </div>
                </div>
            )}

            <ConfirmationModal
                isOpen={confirmAction.isOpen}
                onClose={() => setConfirmAction({ isOpen: false, expenseId: '' })}
                onConfirm={handleDelete}
                title="Delete Expense Record"
                message="Are you sure you want to permanently delete this expense record? This action cannot be undone and may affect your financial reports."
                confirmText="Delete Record"
                variant="danger"
                isLoading={isDeleting}
            />
        </div>
    );
}
