import { useState, useEffect, useMemo } from 'react';
import { db } from '../firebase';
import { generateTransactionVoucherPDF } from '../services/pdf/transactionVoucher';
import {
    collection,
    onSnapshot,
    query,
    orderBy,
    where,
    doc,
    limit,
    serverTimestamp,
    runTransaction,
    Timestamp
} from 'firebase/firestore';
import {
    Landmark,
    TrendingUp,
    Wallet,
    ArrowUpRight,
    ArrowDownLeft,
    History,
    PieChart,
    Building2,
    ArrowRightLeft,
    CheckCircle2,
    FileBarChart,
    Scale,
    UserCheck,
    Trash2,
    AlertCircle,
    CheckCircle,
    ChevronDown,
} from 'lucide-react';

// Shared Types
import type { FinanceAccount, FinanceTransaction, Entity } from '../types/finance';

// Sub-components
import { MetricCard, AssetRow } from '../components/finance/FinanceHelperComponents';
import TransactionModal from '../components/finance/TransactionModal';
import AccountModal from '../components/finance/AccountModal';
import LedgerTimeline from '../components/finance/LedgerTimeline';
import ReportsView from '../components/finance/ReportsView';
import AccountGrid from '../components/finance/AccountGrid';

export default function FinanceHub() {
    const [activeTab, setActiveTab] = useState<'overview' | 'accounts' | 'ledger' | 'reports'>('overview');

    // Data States
    const [accounts, setAccounts] = useState<FinanceAccount[]>([]);
    const [transactions, setTransactions] = useState<FinanceTransaction[]>([]);
    const [vaultSnapshots, setVaultSnapshots] = useState<any[]>([]);
    const [inventoryValue, setInventoryValue] = useState(0);
    const [accountsPayable, setAccountsPayable] = useState(0);
    const [accountsReceivable, setAccountsReceivable] = useState(0);
    const [staffWallets, setStaffWallets] = useState(0);
    const [loading, setLoading] = useState(true);

    // Entity States
    const [entities, setEntities] = useState<Entity[]>([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [businessDate, setBusinessDate] = useState<string>(new Date().toISOString().split('T')[0]);
    const [filterMode, setFilterMode] = useState<'single' | 'range'>('single');
    const [dateRange, setDateRange] = useState({
        start: new Date().toISOString().split('T')[0],
        end: new Date().toISOString().split('T')[0]
    });
    const [txTypeFilter, setTxTypeFilter] = useState<'all' | 'income' | 'expense' | 'transfer'>('all');
    const [isLedgerFilterOpen, setIsLedgerFilterOpen] = useState(false);

    // Modal States
    const [isTxModalOpen, setIsTxModalOpen] = useState(false);
    const [txType, setTxType] = useState<'income' | 'expense' | 'transfer'>('expense');
    const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [editingTx, setEditingTx] = useState<FinanceTransaction | null>(null);
    const [editingAccount, setEditingAccount] = useState<FinanceAccount | null>(null);

    const [confirmConfig, setConfirmConfig] = useState<{
        isOpen: boolean;
        title: string;
        message: string;
        onConfirm: (() => void) | null;
        type: 'danger' | 'warning' | 'info';
    }>({
        isOpen: false,
        title: '',
        message: '',
        onConfirm: null,
        type: 'info'
    });

    const confirmAction = (title: string, message: string, onConfirm: () => void, type: 'danger' | 'warning' | 'info' = 'danger') => {
        setConfirmConfig({ isOpen: true, title, message, onConfirm, type });
    };

    const showAlert = (title: string, message: string, type: 'danger' | 'warning' | 'info' = 'warning') => {
        setConfirmConfig({ isOpen: true, title, message, onConfirm: null, type });
    };

    const [exportTarget, setExportTarget] = useState<FinanceTransaction | null>(null);
    const [isExporting, setIsExporting] = useState(false);

    const generatePDF = (tx: FinanceTransaction) => {
        setIsExporting(true);
        setExportTarget(tx);
        try {
            const doc = generateTransactionVoucherPDF(tx);
            doc.save(`Voucher_${tx.voucherNo}_${tx.entityName || 'General'}.pdf`);
        } catch (error) {
            console.error("PDF Profile Failed:", error);
            showAlert("System Error", "Voucher generation failed. Check console.", "danger");
        } finally {
            setIsExporting(false);
            setExportTarget(null);
        }
    };

    const [newAccountData, setNewAccountData] = useState({
        name: '',
        type: 'cash' as any,
        category: 'asset' as any,
        initialBalance: '0'
    });

    const [formData, setFormData] = useState({
        amount: '',
        fromAccountId: '',
        toAccountId: '',
        category: 'Operating',
        description: '',
        reference: '',
        entityId: '',
        entityType: '' as any,
        staffBalanceType: 'wallet' as 'wallet' | 'loan',
        status: 'posted' as 'posted' | 'pending',
        date: businessDate
    });

    const resetTxForm = (overrides?: Partial<typeof formData>) => {
        setEditingTx(null);
        setFormData({
            amount: '',
            fromAccountId: '',
            toAccountId: '',
            category: 'Operating',
            description: '',
            reference: '',
            entityId: '',
            entityType: '' as any,
            staffBalanceType: 'wallet' as 'wallet' | 'loan',
            status: 'posted' as 'posted' | 'pending',
            date: businessDate,
            ...overrides
        });
    };

    const resetAccountForm = () => {
        setEditingAccount(null);
        setNewAccountData({
            name: '',
            type: 'cash',
            category: 'asset',
            initialBalance: '0'
        });
    };

    const formatValue = (val: number) => {
        return val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    };

    useEffect(() => {
        setLoading(true);
        const unsubAccounts = onSnapshot(query(collection(db, 'finance_accounts'), orderBy('name', 'asc')), (snapshot) => {
            setAccounts(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as FinanceAccount)));
        });

        const unsubSession = onSnapshot(doc(db, 'settings', 'counters'), (doc) => {
            if (doc.exists()) {
                const data = doc.data();
                if (data.lastResetAt) {
                    const dateStr = data.lastResetAt.toDate().toISOString().split('T')[0];
                    setBusinessDate(dateStr);
                    setDateRange(prev => ({ ...prev, start: dateStr, end: dateStr }));
                    setFormData(prev => ({ ...prev, date: dateStr }));
                }
            }
        });

        const unsubTx = onSnapshot(query(
            collection(db, 'finance_transactions'),
            orderBy('date', 'desc'),
            limit(200)
        ), (snapshot) => {
            setTransactions(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as FinanceTransaction)));
        });

        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
        const unsubVault = onSnapshot(query(
            collection(db, 'analytics_vault'),
            where('metadata.date', '>=', thirtyDaysAgo.toISOString().split('T')[0]),
            orderBy('metadata.date', 'desc')
        ), (snapshot) => {
            setVaultSnapshots(snapshot.docs.map(doc => doc.data()));
        });

        const unsubSuppliers = onSnapshot(collection(db, 'suppliers'), (snapshot) => {
            const data = snapshot.docs.map(doc => ({ id: doc.id, name: doc.data().name, type: 'supplier', balance: doc.data().currentBalance } as Entity));
            setEntities(prev => [...prev.filter(e => e.type !== 'supplier'), ...data]);
            setAccountsPayable(data.reduce((sum, s) => sum + (s.balance || 0), 0));
        });

        const unsubStaff = onSnapshot(collection(db, 'admins'), (snapshot) => {
            const data = snapshot.docs.map(doc => ({
                id: doc.id,
                name: doc.data().displayName,
                type: (doc.data().role === 'partner' ? 'partner' : 'staff'),
                balance: doc.data().walletBalance || 0,
                loanBalance: doc.data().loanBalance || 0,
                salary: doc.data().salary
            } as Entity));
            setEntities(prev => [...prev.filter(e => e.type !== 'staff' && e.type !== 'partner'), ...data]);
            setStaffWallets(data.reduce((sum, s) => sum + (s.balance || 0), 0));
        });

        const unsubReceivable = onSnapshot(query(collection(db, 'users'), where('ledgerBalance', '>', 0)), (snapshot) => {
            const data = snapshot.docs.map(doc => ({ id: doc.id, name: doc.data().displayName, type: 'customer', balance: doc.data().ledgerBalance } as Entity));
            setEntities(prev => [...prev.filter(e => e.type !== 'customer'), ...data]);
            setAccountsReceivable(data.reduce((sum, s) => sum + (s.balance || 0), 0));
        });

        const unsubInventory = onSnapshot(collection(db, 'inventory'), (snapshot) => {
            const total = snapshot.docs.reduce((sum, doc) => sum + ((doc.data().quantity || 0) * (doc.data().unitCost || 0)), 0);
            setInventoryValue(total);
        });

        setLoading(false);
        return () => {
            unsubAccounts(); unsubTx(); unsubVault(); unsubSuppliers();
            unsubStaff(); unsubReceivable(); unsubInventory(); unsubSession();
        };
    }, []);

    const pnlData = useMemo(() => {
        let revenue = 0; let cogs = 0; let tax = 0; let opEx = 0; let purchases = 0;
        const activeSnapshots = vaultSnapshots.filter(snap => {
            const date = snap.metadata?.date;
            if (filterMode === 'single') return date === dateRange.start;
            return date >= dateRange.start && date <= dateRange.end;
        });
        activeSnapshots.forEach(snap => {
            revenue += (snap.totals?.revenue || 0);
            cogs += (snap.totals?.cost || 0);
            tax += (snap.totals?.tax || 0);
        });
        transactions.forEach(tx => {
            const txDateStr = tx.businessDate || (tx.date as any)?.toDate?.().toISOString().split('T')[0];
            const inRange = filterMode === 'single' ? txDateStr === dateRange.start : (txDateStr >= dateRange.start && txDateStr <= dateRange.end);
            if (!inRange) return;
            if (tx.type === 'income' && !['Staff Settlement', 'Equity', 'Internal Transfer'].includes(tx.category)) {
                revenue += tx.amount;
            }
            if (tx.type === 'expense') {
                if (tx.category === 'Supply') purchases += tx.amount;
                else opEx += tx.amount;
            }
        });
        const grossProfit = revenue - cogs - tax;
        const netProfit = grossProfit - opEx;
        return { revenue, cogs, tax, opEx, purchases, grossProfit, netProfit };
    }, [vaultSnapshots, transactions, dateRange, filterMode]);

    const totalBankCash = useMemo(() => accounts.reduce((sum, acc) => sum + acc.balance, 0), [accounts]);
    const totalAssets = useMemo(() => totalBankCash + inventoryValue + accountsReceivable + staffWallets, [totalBankCash, inventoryValue, accountsReceivable, staffWallets]);
    const totalLiabilities = useMemo(() => accountsPayable, [accountsPayable]);
    const netWorth = totalAssets - totalLiabilities;

    const handleTransaction = async (e: React.FormEvent) => {
        e.preventDefault();
        const amount = Number(formData.amount);
        if (!amount || amount <= 0) return;
        setIsSaving(true);
        try {
            await runTransaction(db, async (txn) => {
                const counterRef = doc(db, 'metadata', 'finance_counters');
                const toAccRef = formData.toAccountId ? doc(db, 'finance_accounts', formData.toAccountId) : null;
                const fromAccRef = formData.fromAccountId ? doc(db, 'finance_accounts', formData.fromAccountId) : null;
                let entRef = null;
                if (formData.entityId && formData.entityType) {
                    const collMap: any = { supplier: 'suppliers', staff: 'admins', customer: 'users', partner: 'admins' };
                    if (collMap[formData.entityType]) entRef = doc(db, collMap[formData.entityType], formData.entityId);
                }
                const oldToAccRef = (editingTx && editingTx.toAccountId) ? doc(db, 'finance_accounts', editingTx.toAccountId) : null;
                const oldFromAccRef = (editingTx && editingTx.fromAccountId) ? doc(db, 'finance_accounts', editingTx.fromAccountId) : null;
                let oldEntRef = null;
                if (editingTx && editingTx.entityId && editingTx.entityType) {
                    const collMap: any = { supplier: 'suppliers', staff: 'admins', customer: 'users', partner: 'admins' };
                    oldEntRef = doc(db, collMap[editingTx.entityType], editingTx.entityId);
                }
                const [counterDoc, toAccDoc, fromAccDoc, entDoc, oldToDoc, oldFromDoc, oldEntDoc] = await Promise.all([
                    txn.get(counterRef),
                    toAccRef ? txn.get(toAccRef) : Promise.resolve(null),
                    fromAccRef ? txn.get(fromAccRef) : Promise.resolve(null),
                    entRef ? txn.get(entRef) : Promise.resolve(null),
                    oldToAccRef ? txn.get(oldToAccRef) : Promise.resolve(null),
                    oldFromAccRef ? txn.get(oldFromAccRef) : Promise.resolve(null),
                    oldEntRef ? txn.get(oldEntRef) : Promise.resolve(null)
                ]);
                let balances: any = {};
                if (editingTx && editingTx.status === 'posted') {
                    if (oldToDoc?.exists()) {
                        const id = editingTx.toAccountId!;
                        balances[id] = (balances[id] ?? oldToDoc.data().balance) - editingTx.amount;
                    }
                    if (oldFromDoc?.exists()) {
                        const id = editingTx.fromAccountId!;
                        balances[id] = (balances[id] ?? oldFromDoc.data().balance) + editingTx.amount;
                    }
                    if (oldEntDoc?.exists() && editingTx.entityType) {
                        const prop = (editingTx.entityType === 'staff' || editingTx.entityType === 'partner') ? (editingTx.staffBalanceType === 'loan' ? 'loanBalance' : 'walletBalance') : (editingTx.entityType === 'supplier' ? 'currentBalance' : 'ledgerBalance');
                        const id = editingTx.entityId!;
                        const mod = (editingTx.entityType === 'staff' || editingTx.entityType === 'partner') ? (editingTx.type === 'expense' ? editingTx.amount : -editingTx.amount) : -editingTx.amount;
                        balances[id] = (balances[id] ?? oldEntDoc.data()[prop]) - mod;
                    }
                }
                if (formData.status === 'posted') {
                    if (txType === 'income' && toAccRef && toAccDoc?.exists()) balances[formData.toAccountId] = (balances[formData.toAccountId] ?? (toAccDoc.data().balance)) + amount;
                    else if (txType === 'expense' && fromAccRef && fromAccDoc?.exists()) balances[formData.fromAccountId] = (balances[formData.fromAccountId] ?? (fromAccDoc.data().balance)) - amount;
                    else if (txType === 'transfer' && fromAccRef && toAccRef && fromAccDoc?.exists() && toAccDoc?.exists()) {
                        balances[formData.fromAccountId] = (balances[formData.fromAccountId] ?? (fromAccDoc.data().balance)) - amount;
                        balances[formData.toAccountId] = (balances[formData.toAccountId] ?? (toAccDoc.data().balance)) + amount;
                    }
                    if (entRef && entDoc?.exists()) {
                        const prop = (formData.entityType === 'staff' || formData.entityType === 'partner') ? (formData.staffBalanceType === 'loan' ? 'loanBalance' : 'walletBalance') : (formData.entityType === 'supplier' ? 'currentBalance' : 'ledgerBalance');
                        const mod = (formData.entityType === 'staff' || formData.entityType === 'partner') ? (txType === 'expense' ? amount : -amount) : -amount;
                        balances[formData.entityId] = (balances[formData.entityId] ?? (entDoc.data()[prop] || 0)) + mod;
                    }
                }
                let voucherNo = editingTx?.voucherNo;
                if (!editingTx) {
                    let next = (counterDoc.data()?.voucherCount || 0) + 1;
                    txn.update(counterRef, { voucherCount: next });
                    voucherNo = `V-${String(next).padStart(4, '0')}`;
                }
                Object.keys(balances).forEach(id => {
                    const ref = accounts.some(a => a.id === id) ? doc(db, 'finance_accounts', id) : null;
                    if (ref) txn.update(ref, { balance: balances[id], updatedAt: serverTimestamp() });
                    else {
                        const type = formData.entityId === id ? formData.entityType : (editingTx?.entityId === id ? editingTx.entityType : null);
                        const subType = formData.entityId === id ? formData.staffBalanceType : (editingTx?.entityId === id ? editingTx.staffBalanceType : null);
                        if (type) {
                            const collMap: any = { supplier: 'suppliers', staff: 'admins', customer: 'users', partner: 'admins' };
                            const prop = (type === 'staff' || type === 'partner') ? (subType === 'loan' ? 'loanBalance' : 'walletBalance') : (type === 'supplier' ? 'currentBalance' : 'ledgerBalance');
                            txn.update(doc(db, collMap[type], id), { [prop]: balances[id], updatedAt: serverTimestamp() });
                        }
                    }
                });
                const txRef = editingTx ? doc(db, 'finance_transactions', editingTx.id) : doc(collection(db, 'finance_transactions'));
                const selectedEntity = entities.find(e => e.id === formData.entityId);
                const txData: any = {
                    type: txType, amount, description: formData.description, reference: formData.reference,
                    voucherNo, date: Timestamp.fromDate(new Date(formData.date)),
                    category: formData.category, entityId: formData.entityId || null,
                    entityType: formData.entityType || null, entityName: selectedEntity?.name || null,
                    staffBalanceType: (formData.entityType === 'staff' || formData.entityType === 'partner') ? formData.staffBalanceType : null,
                    status: formData.status, businessDate: formData.date, updatedAt: serverTimestamp()
                };
                if (!editingTx) txData.createdAt = serverTimestamp();
                if (txType !== 'expense') txData.toAccountId = formData.toAccountId;
                if (txType !== 'income') txData.fromAccountId = formData.fromAccountId;
                editingTx ? txn.update(txRef, txData) : txn.set(txRef, txData);
            });
            setIsTxModalOpen(false);
            resetTxForm();
        } catch (error) {
            console.error(error);
            alert("Protocol Failed: " + (error instanceof Error ? error.message : "Unknown Error"));
        } finally { setIsSaving(false); }
    };

    const handleEditClick = (tx: FinanceTransaction) => {
        setEditingTx(tx);
        setTxType(tx.type);
        setFormData({
            amount: tx.amount.toString(), fromAccountId: tx.fromAccountId || '', toAccountId: tx.toAccountId || '',
            category: tx.category, description: tx.description || '', reference: tx.reference || '',
            entityId: tx.entityId || '', entityType: tx.entityType || '', staffBalanceType: tx.staffBalanceType || 'wallet',
            status: tx.status || 'posted', date: tx.businessDate || (tx.date as any)?.toDate?.().toISOString().split('T')[0] || businessDate
        });
        setIsTxModalOpen(true);
    };

    const handleDeleteTransaction = async () => {
        if (!editingTx) return;
        confirmAction(
            "Confirm VOID Protocol",
            "Are you sure you want to VOID this voucher? This will permanently reverse all associated balance movements.",
            async () => {
                setIsSaving(true);
                try {
                    await runTransaction(db, async (txn) => {
                        if (editingTx.status === 'posted') {
                            const oldToAccRef = editingTx.toAccountId ? doc(db, 'finance_accounts', editingTx.toAccountId) : null;
                            const oldFromAccRef = editingTx.fromAccountId ? doc(db, 'finance_accounts', editingTx.fromAccountId) : null;

                            if (oldToAccRef) {
                                const oldToDoc = await txn.get(oldToAccRef);
                                if (oldToDoc.exists()) txn.update(oldToAccRef, { balance: (oldToDoc.data().balance || 0) - editingTx.amount, updatedAt: serverTimestamp() });
                            }
                            if (oldFromAccRef) {
                                const oldFromDoc = await txn.get(oldFromAccRef);
                                if (oldFromDoc.exists()) txn.update(oldFromAccRef, { balance: (oldFromDoc.data().balance || 0) + editingTx.amount, updatedAt: serverTimestamp() });
                            }

                            if (editingTx.entityId && editingTx.entityType) {
                                const collMap: any = { supplier: 'suppliers', staff: 'admins', customer: 'users', partner: 'admins' };
                                const oldEntRef = doc(db, collMap[editingTx.entityType], editingTx.entityId);
                                const oldEntDoc = await txn.get(oldEntRef);
                                if (oldEntDoc.exists()) {
                                    const propName = (editingTx.entityType === 'staff' || editingTx.entityType === 'partner')
                                        ? (editingTx.staffBalanceType === 'loan' ? 'loanBalance' : 'walletBalance')
                                        : (editingTx.entityType === 'supplier' ? 'currentBalance' : 'ledgerBalance');

                                    const cur = oldEntDoc.data()[propName] || 0;
                                    const mod = (editingTx.entityType === 'staff' || editingTx.entityType === 'partner') ? (editingTx.type === 'expense' ? editingTx.amount : -editingTx.amount) : -editingTx.amount;
                                    txn.update(oldEntRef, { [propName]: cur - mod, updatedAt: serverTimestamp() });
                                }
                            }
                        }
                        txn.delete(doc(db, 'finance_transactions', editingTx.id));
                    });
                    setIsTxModalOpen(false);
                    resetTxForm();
                } catch (error) {
                    console.error(error);
                    showAlert("Void Failed", (error instanceof Error ? error.message : "Unknown Error"), "danger");
                } finally {
                    setIsSaving(false);
                }
            },
            "danger"
        );
    };

    const handleCreateAccount = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newAccountData.name) return;
        setIsSaving(true);
        try {
            if (editingAccount) {
                await runTransaction(db, async (txn) => {
                    txn.update(doc(db, 'finance_accounts', editingAccount.id), {
                        name: newAccountData.name, type: newAccountData.type, category: newAccountData.category, updatedAt: serverTimestamp()
                    });
                });
            } else {
                await runTransaction(db, async (txn) => {
                    txn.set(doc(collection(db, 'finance_accounts')), {
                        name: newAccountData.name, type: newAccountData.type, category: newAccountData.category,
                        balance: Number(newAccountData.initialBalance) || 0, updatedAt: serverTimestamp(), createdAt: serverTimestamp()
                    });
                });
            }
            setIsAccountModalOpen(false);
            resetAccountForm();
        } catch (error) {
            console.error(error);
            showAlert("Protocol Failed", (error instanceof Error ? error.message : "Internal Server Error"), "danger");
        } finally { setIsSaving(false); }
    };

    const handleDeleteAccount = async (id: string, name: string) => {
        const acc = accounts.find(a => a.id === id);
        if (acc && acc.balance !== 0) {
            showAlert("Protocol Violation", "Cannot delete account with active balance. Transfer funds first.", "danger");
            return;
        }
        confirmAction("Account Termination", `Confirm Termination of ${name}?`, async () => {
            setIsSaving(true);
            try {
                await runTransaction(db, async (txn) => { txn.delete(doc(db, 'finance_accounts', id)); });
                setIsAccountModalOpen(false);
            } catch (error) {
                console.error(error);
                showAlert("Delete Failed", (error instanceof Error ? error.message : "Internal Server Error"), "danger");
            } finally { setIsSaving(false); }
        });
    };

    const tabs = [
        { id: 'overview', label: 'Overview', icon: <PieChart size={18} /> },
        { id: 'accounts', label: 'Accounts', icon: <Building2 size={18} /> },
        { id: 'ledger', label: 'Ledger', icon: <History size={18} /> },
        { id: 'reports', label: 'Reports', icon: <FileBarChart size={18} /> },
    ];

    return (
        <div className="flex flex-col gap-6 md:gap-8 pb-10 animate-in fade-in slide-in-from-bottom-4 duration-700">
            {/* Header */}
            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
                <div className="space-y-1">
                    <h1 className="text-xl md:text-3xl font-black text-text-main tracking-tighter uppercase italic leading-none">Finance <span className="text-primary italic">Command</span></h1>
                    <p className="text-[9px] font-black uppercase tracking-[0.2em] opacity-60 pl-1">Voucher-Based Integrated Ledger</p>
                </div>
                <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3 w-full lg:w-auto max-w-full">
                    {/* Session Indicator */}
                    <div className="flex items-center bg-surface-light border border-border-subtle px-4 py-3 rounded-2xl shadow-xl gap-3">
                        <div className="size-2 rounded-full bg-primary animate-pulse shadow-[0_0_8px_rgba(var(--brand-primary-rgb),0.5)]" />
                        <span className="text-[10px] font-black uppercase tracking-widest text-text-main italic">Session: <span className="text-primary">{businessDate}</span></span>
                    </div>

                    {/* Navigation Dropdown Selector */}
                    <div className="relative min-w-[200px]">
                        <select
                            value={activeTab}
                            onChange={(e) => setActiveTab(e.target.value as any)}
                            className="w-full bg-surface-light border border-border-subtle pl-6 pr-12 py-3 rounded-2xl shadow-xl text-[10px] font-black uppercase tracking-[0.2em] text-text-main outline-none cursor-pointer appearance-none italic transition-all hover:border-primary/50"
                        >
                            {tabs.map(tab => (
                                <option key={tab.id} value={tab.id}>
                                    {tab.label} VIEW
                                </option>
                            ))}
                        </select>
                        <div className="absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none text-primary">
                            <ChevronDown size={14} />
                        </div>
                    </div>
                </div>
            </div>

            {/* Metrics */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
                <MetricCard title="Total Equity" value={netWorth} subtitle="Current Worth" icon={<Scale className="text-primary" size={24} />} />
                <MetricCard title={filterMode === 'single' && dateRange.start === businessDate ? "Today's Revenue" : "Range Revenue"} value={pnlData.revenue} subtitle={filterMode === 'single' ? dateRange.start : `${dateRange.start} → ${dateRange.end}`} icon={<TrendingUp className="text-green-500" size={24} />} />
                <MetricCard title="Direct Liquidity" value={totalBankCash} subtitle="Banks & Vaults" icon={<Wallet className="text-blue-500" size={24} />} />
                <MetricCard title="Net Performance" value={pnlData.netProfit} subtitle="Selected Period" icon={<CheckCircle2 className="text-purple-500" size={24} />} />
            </div>

            {/* Actions */}
            <div className="flex flex-wrap items-center gap-3">
                <button onClick={() => { setTxType('income'); resetTxForm({ category: 'Operating', entityType: '' as any }); setIsTxModalOpen(true); }} className="flex-1 sm:flex-none px-6 py-3.5 bg-green-500 text-black rounded-2xl text-[9px] font-black uppercase tracking-widest hover:scale-105 transition-all shadow-xl shadow-green-500/10 flex items-center justify-center gap-2 cursor-pointer">
                    <ArrowUpRight size={18} /> New Income Voucher
                </button>
                <button onClick={() => { setTxType('expense'); resetTxForm({ category: 'Operating', entityType: '' as any }); setIsTxModalOpen(true); }} className="flex-1 sm:flex-none px-6 py-3.5 bg-red-500 text-black rounded-2xl text-[9px] font-black uppercase tracking-widest hover:scale-105 transition-all shadow-xl shadow-red-500/10 flex items-center justify-center gap-2 cursor-pointer">
                    <ArrowDownLeft size={18} /> New Expense Voucher
                </button>
                <button onClick={() => { setTxType('transfer'); resetTxForm({ category: 'Internal Transfer', entityType: '' as any }); setIsTxModalOpen(true); }} className="flex-1 sm:flex-none px-6 py-3.5 bg-blue-500 text-black rounded-2xl text-[9px] font-black uppercase tracking-widest hover:scale-105 transition-all shadow-xl shadow-blue-500/10 flex items-center justify-center gap-2 cursor-pointer">
                    <ArrowRightLeft size={18} /> Fund Movement
                </button>
                <button onClick={() => { setTxType('income'); resetTxForm({ category: 'Staff Settlement', entityType: 'staff' }); setIsTxModalOpen(true); }} className="flex-1 sm:flex-none px-6 py-3.5 bg-purple-500 text-white rounded-2xl text-[9px] font-black uppercase tracking-widest hover:scale-105 transition-all shadow-xl shadow-purple-500/10 flex items-center justify-center gap-2 cursor-pointer">
                    <UserCheck size={18} /> Staff Handover
                </button>
            </div>

            {loading ? (
                <div className="py-20 flex flex-col items-center justify-center gap-4">
                    <Landmark size={48} className="animate-bounce text-primary opacity-20" />
                    <p className="text-[10px] font-black uppercase tracking-[0.3em] text-text-muted">Loading GL...</p>
                </div>
            ) : (
                <>
                    {activeTab === 'overview' && (
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-in slide-in-from-top-4 duration-700">
                            <div className="lg:col-span-1 bg-surface border border-border-subtle rounded-3xl p-6 space-y-8 shadow-2xl">
                                <h3 className="text-lg font-black text-text-main uppercase italic">Asset <span className="text-primary text-sm">Allocation</span></h3>
                                <div className="space-y-6">
                                    <AssetRow label="Banks & Vaults" value={totalBankCash} total={totalAssets} color="bg-blue-500" />
                                    <AssetRow label="Inventory Value" value={inventoryValue} total={totalAssets} color="bg-primary" />
                                    <AssetRow label="Receivables" value={accountsReceivable} total={totalAssets} color="bg-purple-500" />
                                    <AssetRow label="Staff Wallets" value={staffWallets} total={totalAssets} color="bg-green-500" />
                                    <div className="pt-4 border-t border-border-subtle">
                                        <AssetRow label="Total Payables" value={totalLiabilities} total={totalAssets} color="bg-red-500" />
                                    </div>
                                </div>
                            </div>

                            <div className="lg:col-span-2 bg-surface border border-border-subtle rounded-3xl p-6 space-y-6 shadow-2xl">
                                <div className="flex justify-between items-center italic font-black uppercase tracking-tighter">
                                    <h3>Voucher <span className="text-primary text-sm">Timeline</span></h3>
                                    <button onClick={() => setActiveTab('ledger')} className="text-[9px] text-primary tracking-widest hover:underline cursor-pointer">FULL LEDGER</button>
                                </div>
                                <div className="space-y-3">
                                    {transactions.slice(0, 5).map(tx => (
                                        <div key={tx.id} onClick={() => handleEditClick(tx)} className="flex items-center justify-between p-4 bg-surface-light/30 rounded-2xl border border-border-subtle group hover:border-primary/40 transition-all cursor-pointer">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className={`p-3 rounded-xl ${tx.type === 'income' ? 'bg-green-500/10 text-green-500' : tx.type === 'expense' ? 'bg-red-500/10 text-red-500' : 'bg-blue-500/10 text-blue-500'}`}>
                                                    <span className="text-[8px] font-black">{tx.voucherNo}</span>
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="text-[10px] font-black text-text-main uppercase truncate">{tx.entityName || tx.description || tx.category}</p>
                                                    <p className="text-[7px] font-black text-text-muted uppercase opacity-60 tracking-widest">{tx.businessDate || (tx.date as any)?.toDate()?.toLocaleDateString()} • {tx.category}</p>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-4">
                                                <p className={`text-xs font-black italic shadow-inner ${tx.type === 'income' ? 'text-green-500' : tx.type === 'expense' ? 'text-red-500' : 'text-blue-500'}`}>
                                                    {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}{formatValue(tx.amount)}
                                                </p>
                                                <History size={12} className="text-text-muted opacity-0 group-hover:opacity-100 transition-all" />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === 'accounts' && (
                        <AccountGrid accounts={accounts} onEditAccount={(acc) => { setEditingAccount(acc); setNewAccountData({ name: acc.name, type: acc.type, category: acc.category, initialBalance: acc.balance.toString() }); setIsAccountModalOpen(true); }} onDeleteAccount={handleDeleteAccount} onResetAccountForm={resetAccountForm} setIsAccountModalOpen={setIsAccountModalOpen} />
                    )}

                    {activeTab === 'ledger' && (
                        <LedgerTimeline transactions={transactions} businessDate={businessDate} searchTerm={searchTerm} setSearchTerm={setSearchTerm} filterMode={filterMode} setFilterMode={setFilterMode} dateRange={dateRange} setDateRange={setDateRange} txTypeFilter={txTypeFilter} setTxTypeFilter={setTxTypeFilter} isLedgerFilterOpen={isLedgerFilterOpen} setIsLedgerFilterOpen={setIsLedgerFilterOpen} handleEditClick={handleEditClick} generatePDF={generatePDF} isExporting={isExporting} exportTarget={exportTarget} formatValue={formatValue} />
                    )}

                    {activeTab === 'reports' && (
                        <ReportsView pnlData={pnlData} filterMode={filterMode} dateRange={dateRange} businessDate={businessDate} accountsPayable={accountsPayable} accountsReceivable={accountsReceivable} inventoryValue={inventoryValue} staffWallets={staffWallets} formatValue={formatValue} />
                    )}
                </>
            )}

            {/* Modals */}
            <TransactionModal isOpen={isTxModalOpen} onClose={() => { setIsTxModalOpen(false); resetTxForm(); }} txType={txType} editingTx={editingTx} formData={formData} setFormData={setFormData} accounts={accounts} entities={entities} isSaving={isSaving} onSubmit={handleTransaction} generatePDF={generatePDF} onDelete={handleDeleteTransaction} formatValue={formatValue} />
            <AccountModal isOpen={isAccountModalOpen} onClose={() => { setIsAccountModalOpen(false); resetAccountForm(); }} editingAccount={editingAccount} newAccountData={newAccountData} setNewAccountData={setNewAccountData} isSaving={isSaving} onSubmit={handleCreateAccount} />

            {/* Global Confirmation Modal */}
            {confirmConfig.isOpen && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center p-6 text-white">
                    <div className="absolute inset-0 bg-dark/90 backdrop-blur-md" onClick={() => setConfirmConfig(prev => ({ ...prev, isOpen: false }))}></div>
                    <div className="relative w-full max-w-sm bg-surface border border-border-subtle rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300">
                        <div className={`p-8 text-center space-y-4 ${confirmConfig.type === 'danger' ? 'bg-red-500/5' : confirmConfig.type === 'warning' ? 'bg-yellow-500/5' : 'bg-blue-500/5'}`}>
                            <div className={`size-16 rounded-2xl mx-auto flex items-center justify-center ${confirmConfig.type === 'danger' ? 'bg-red-500/20 text-red-500' : confirmConfig.type === 'warning' ? 'bg-yellow-500/20 text-yellow-500' : 'bg-blue-500/20 text-blue-500'}`}>
                                {confirmConfig.type === 'danger' ? <Trash2 size={32} /> : confirmConfig.type === 'warning' ? <AlertCircle size={32} /> : <CheckCircle size={32} />}
                            </div>
                            <div className="space-y-2">
                                <h3 className="text-xl font-black text-text-main uppercase tracking-tighter italic">{confirmConfig.title}</h3>
                                <p className="text-[10px] font-black text-text-muted uppercase tracking-[0.1em] leading-relaxed opacity-80">{confirmConfig.message}</p>
                            </div>
                        </div>
                        <div className="p-4 bg-surface-light border-t border-border-subtle flex gap-3">
                            {confirmConfig.onConfirm ? (
                                <>
                                    <button onClick={() => setConfirmConfig(prev => ({ ...prev, isOpen: false }))} className="flex-1 py-3.5 rounded-xl text-[9px] font-black uppercase tracking-widest text-text-muted hover:bg-surface transition-all cursor-pointer">Cancel</button>
                                    <button onClick={() => { if (confirmConfig.onConfirm) confirmConfig.onConfirm(); setConfirmConfig(prev => ({ ...prev, isOpen: false })); }} className={`flex-1 py-3.5 rounded-xl text-[9px] font-black uppercase tracking-widest text-black transition-all cursor-pointer hover:scale-[1.02] active:scale-95 ${confirmConfig.type === 'danger' ? 'bg-red-500' : confirmConfig.type === 'warning' ? 'bg-yellow-500' : 'bg-blue-500'}`}>Execute</button>
                                </>
                            ) : (
                                <button onClick={() => setConfirmConfig(prev => ({ ...prev, isOpen: false }))} className={`w-full py-4 rounded-xl text-[9px] font-black uppercase tracking-[0.3em] text-black transition-all cursor-pointer ${confirmConfig.type === 'danger' ? 'bg-red-500' : confirmConfig.type === 'warning' ? 'bg-yellow-500' : 'bg-blue-500'}`}>Acknowledge</button>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
