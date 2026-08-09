import { useState, useEffect, useMemo, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNotificationStore } from '../store/useNotificationStore';
import { db } from '../firebase';
import { useLocalServerStore } from '../store/useLocalServerStore';
import { useConfig } from '../context/ConfigContext';
import { useFinanceStore } from '../store/useFinanceStore';
import { useInventoryStore } from '../store/useInventoryStore';
import { useMenuStore } from '../store/useMenuStore';
import { generateTransactionVoucherPDF } from '../services/pdf/transactionVoucher';
import { generateAccountStatementPDF } from '../services/pdf/accountStatementPDF';
import {
    collection,
    onSnapshot,
    doc,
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
    Filter,
    X,
    Calendar,
    RefreshCcw
} from 'lucide-react';

// Shared Types
import type { FinanceAccount, FinanceTransaction } from '../types/finance';

// Sub-components
import { MetricCard, AssetRow } from '../components/finance/FinanceHelperComponents';
import TransactionModal from '../components/finance/TransactionModal';
import AccountModal from '../components/finance/AccountModal';
import LedgerTimeline from '../components/finance/LedgerTimeline';
import ReportsView from '../components/finance/ReportsView';
import AccountGrid from '../components/finance/AccountGrid';
import AccountHistoryModal from '../components/finance/AccountHistoryModal';

export default function FinanceHub() {
    const { user, activeBranchId, branchAccess, role, businessId, isFirebaseLegacy } = useAuth();
    const isSuperAdmin = role === 'superadmin';
    const addNotification = useNotificationStore(state => state.addNotification);
    const { branding, settings } = useConfig();
    const [activeTab, setActiveTab] = useState<'overview' | 'accounts' | 'ledger' | 'reports'>('overview');
    const { isMongoLocalEnabled, mongoIp, localServerUrl, isSqliteLocalEnabled } = useLocalServerStore();

    // Stores
    const {
        accounts, transactions, entities, vaultSnapshots,
        loading: financeLoading, startSync: startFinanceSync, stopSync: stopFinanceSync,
        refreshAll
    } = useFinanceStore();

    const {
        inventoryValuation, isRealtimeEnabled, loading: inventoryLoading,
        startSync: startInventorySync, stopSync: stopInventorySync,
        setRealtimeEnabled, fetchInventoryValuation
    } = useInventoryStore();

    const { branches: allBranches } = useMenuStore();
    const filteredBranches = isSuperAdmin ? allBranches : allBranches.filter(b => branchAccess.includes(b.id));

    const storeLoading = financeLoading || inventoryLoading;

    const [searchTerm, setSearchTerm] = useState('');
    const [businessDate, setBusinessDate] = useState<string>(() => {
        return settings?.businessDate || new Date().toISOString().split('T')[0];
    });
    const [filterMode, setFilterMode] = useState<'single' | 'range'>('single');
    const [dateRange, setDateRange] = useState(() => {
        const defaultDate = settings?.businessDate || new Date().toISOString().split('T')[0];
        return {
            start: defaultDate,
            end: defaultDate
        };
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
    const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
    const [historyAccount, setHistoryAccount] = useState<FinanceAccount | null>(null);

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

    const dropdownRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsLedgerFilterOpen(false);
            }
        };
        if (isLedgerFilterOpen) document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isLedgerFilterOpen]);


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
            const doc = generateTransactionVoucherPDF(tx, branding.restaurantName);
            doc.save(`Voucher_${tx.voucherNo}_${tx.entityName || 'General'}.pdf`);
        } catch (error) {
            showAlert("PDF Profile Failed", error instanceof Error ? error.message : "Unknown Error", "danger");
            showAlert("System Error", "Voucher generation failed. Check console.", "danger");
        } finally {
            setIsExporting(false);
            setExportTarget(null);
        }
    };

    const handleDownloadStatement = (account: FinanceAccount, txs: FinanceTransaction[]) => {
        setIsExporting(true);
        try {
            const doc = generateAccountStatementPDF({
                account,
                transactions: txs,
                brandName: branding.restaurantName
            });
            doc.save(`Statement_${account.name}_${new Date().toISOString().split('T')[0]}.pdf`);
        } catch (error) {
            showAlert("Statement generation failed", error instanceof Error ? error.message : "Unknown Error", "danger");
            showAlert("System Error", "Statement generation failed.", "danger");
        } finally {
            setIsExporting(false);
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
        status: 'posted' as 'posted' | 'pending' | 'pending_verification',
        date: businessDate,
        branchIds: [] as string[],
        showOnAllBranches: activeBranchId === 'all'
    });

    // Sync business date reactively when settings loads or changes
    useEffect(() => {
        const currentBusinessDate = settings?.businessDate;
        if (currentBusinessDate) {
            setBusinessDate(currentBusinessDate);
            setDateRange(prev => ({ ...prev, start: currentBusinessDate, end: currentBusinessDate }));
            setFormData(prev => ({ ...prev, date: currentBusinessDate }));
        }
    }, [settings?.businessDate]);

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
            status: 'posted' as 'posted' | 'pending' | 'pending_verification',
            date: businessDate,
            branchIds: (activeBranchId === 'all' || !activeBranchId) ? [] : [activeBranchId],
            showOnAllBranches: activeBranchId === 'all',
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

    const accountsPayable = useMemo(() =>
        entities.filter(e => e.type === 'supplier').reduce((sum, s) => sum + (s.balance || 0), 0)
        , [entities]);

    const accountsReceivable = useMemo(() =>
        entities.filter(e => e.type === 'customer').reduce((sum, s) => sum + (s.balance || 0), 0)
        , [entities]);

    const staffWallets = useMemo(() =>
        entities.filter(e => e.type === 'staff' || e.type === 'partner').reduce((sum, s) => sum + (s.balance || 0), 0)
        , [entities]);

    // Initialize Core Sync
    useEffect(() => {
        startFinanceSync(activeBranchId, businessId, isFirebaseLegacy);
        startInventorySync(activeBranchId, businessId, isFirebaseLegacy);

        let unsubSession: (() => void) | null = null;
        const isLocal = isMongoLocalEnabled || isSqliteLocalEnabled;

        if (isLocal) {
            const fetchLocalBusinessDate = async () => {
                try {
                    if (isSqliteLocalEnabled) {
                        const { sqliteService } = await import('../services/sqliteService');
                        await sqliteService.initialize();
                        const rows = await sqliteService.query('SELECT data FROM branches WHERE id = ?', [activeBranchId || 'general']);
                        if (rows.length > 0) {
                            const bData = JSON.parse(rows[0].data);
                            if (bData.businessDate) {
                                setBusinessDate(bData.businessDate);
                                setDateRange(prev => ({ ...prev, start: bData.businessDate, end: bData.businessDate }));
                                setFormData(prev => ({ ...prev, date: bData.businessDate }));
                            }
                        }
                    } else if (isMongoLocalEnabled) {
                        const targetIp = (mongoIp === 'localhost' || mongoIp === '127.0.0.1' || !mongoIp) ? '127.0.0.1' : mongoIp;
                        const res = await fetch(`http://${targetIp}:3001/api/branches`);
                        if (res.ok) {
                            const data = await res.json();
                            if (data.success && Array.isArray(data.data)) {
                                const currentBranch = data.data.find((b: any) => b.id === activeBranchId);
                                if (currentBranch && currentBranch.businessDate) {
                                    setBusinessDate(currentBranch.businessDate);
                                    setDateRange(prev => ({ ...prev, start: currentBranch.businessDate, end: currentBranch.businessDate }));
                                    setFormData(prev => ({ ...prev, date: currentBranch.businessDate }));
                                }
                            }
                        }
                    }
                } catch (err) {
                    console.error("Failed to fetch local business date in FinanceHub:", err);
                }
            };

            fetchLocalBusinessDate();
            const interval = setInterval(fetchLocalBusinessDate, 5000);
            return () => {
                stopFinanceSync();
                stopInventorySync();
                clearInterval(interval);
            };
        } else {
            const sessionRef = (!activeBranchId || activeBranchId === 'all')
                ? doc(db, 'settings', 'restaurant')
                : doc(db, 'branches', activeBranchId);

            unsubSession = onSnapshot(sessionRef, (snap) => {
                if (snap.exists()) {
                    const data = snap.data();
                    if (data.businessDate) {
                        const dateStr = data.businessDate;
                        setBusinessDate(dateStr);
                        setDateRange(prev => ({ ...prev, start: dateStr, end: dateStr }));
                        setFormData(prev => ({ ...prev, date: dateStr }));
                    }
                }
            });

            return () => {
                stopFinanceSync();
                stopInventorySync();
                if (unsubSession) unsubSession();
            };
        }
    }, [activeBranchId, businessId, isFirebaseLegacy, isMongoLocalEnabled, isSqliteLocalEnabled, mongoIp]);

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
    const totalAssets = useMemo(() => totalBankCash + inventoryValuation + accountsReceivable + staffWallets, [totalBankCash, inventoryValuation, accountsReceivable, staffWallets]);
    const totalLiabilities = useMemo(() => accountsPayable, [accountsPayable]);
    const netWorth = totalAssets - totalLiabilities;

    const handleTransaction = async (e: React.FormEvent) => {
        e.preventDefault();
        const amount = Number(formData.amount);
        if (!amount || amount <= 0) return;

        if (!formData.showOnAllBranches && formData.branchIds.length === 0) {
            showAlert("Configuration Error", "Please select at least one target branch or enable global coverage.", "warning");
            return;
        }

        setIsSaving(true);
        try {
            if (isSqliteLocalEnabled) {
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.initialize();

                let balances: any = {};

                const getLocalBalance = async (id: string, table: string, defaultProp: string) => {
                    const rows = await sqliteService.query(`SELECT data FROM ${table} WHERE id = ?`, [id]);
                    if (rows.length > 0) {
                        const parsed = JSON.parse(rows[0].data);
                        return parsed[defaultProp] ?? parsed.balance ?? 0;
                    }
                    return 0;
                };

                const getLocalRecord = async (id: string, table: string) => {
                    const rows = await sqliteService.query(`SELECT data FROM ${table} WHERE id = ?`, [id]);
                    return rows.length > 0 ? JSON.parse(rows[0].data) : null;
                };

                // 1. Revert previous transaction if editing
                if (editingTx && editingTx.status === 'posted') {
                    if (editingTx.toAccountId) {
                        const id = editingTx.toAccountId;
                        const currentBalance = balances[id] ?? await getLocalBalance(id, 'financeaccounts', 'balance');
                        balances[id] = currentBalance - editingTx.amount;
                    }
                    if (editingTx.fromAccountId) {
                        const id = editingTx.fromAccountId;
                        const currentBalance = balances[id] ?? await getLocalBalance(id, 'financeaccounts', 'balance');
                        balances[id] = currentBalance + editingTx.amount;
                    }
                    if (editingTx.entityId && editingTx.entityType) {
                        const prop = (editingTx.entityType === 'staff' || editingTx.entityType === 'partner') 
                            ? (editingTx.staffBalanceType === 'loan' ? 'loanBalance' : 'walletBalance') 
                            : (editingTx.entityType === 'supplier' ? 'currentBalance' : 'ledgerBalance');
                        const tableMap: any = { supplier: 'suppliers', staff: 'admins', customer: 'customers', partner: 'admins' };
                        const id = editingTx.entityId;
                        const currentVal = balances[id] ?? await getLocalBalance(id, tableMap[editingTx.entityType], prop);

                        let mod = 0;
                        if (editingTx.entityType === 'staff' || editingTx.entityType === 'partner' || editingTx.entityType === 'customer') {
                            mod = editingTx.type === 'expense' ? editingTx.amount : -editingTx.amount;
                        } else if (editingTx.entityType === 'supplier') {
                            mod = editingTx.type === 'expense' ? -editingTx.amount : editingTx.amount;
                        }

                        balances[id] = currentVal - mod;
                    }
                }

                // 2. Apply new changes
                if (formData.status === 'posted') {
                    if (txType === 'income' && formData.toAccountId) {
                        const id = formData.toAccountId;
                        const currentBalance = balances[id] ?? await getLocalBalance(id, 'financeaccounts', 'balance');
                        balances[id] = currentBalance + amount;
                    }
                    else if (txType === 'expense' && formData.fromAccountId) {
                        const id = formData.fromAccountId;
                        const currentBalance = balances[id] ?? await getLocalBalance(id, 'financeaccounts', 'balance');
                        balances[id] = currentBalance - amount;
                    }
                    else if (txType === 'transfer' && formData.fromAccountId && formData.toAccountId) {
                        const idFrom = formData.fromAccountId;
                        const currentBalanceFrom = balances[idFrom] ?? await getLocalBalance(idFrom, 'financeaccounts', 'balance');
                        balances[idFrom] = currentBalanceFrom - amount;

                        const idTo = formData.toAccountId;
                        const currentBalanceTo = balances[idTo] ?? await getLocalBalance(idTo, 'financeaccounts', 'balance');
                        balances[idTo] = currentBalanceTo + amount;
                    }
                    if (formData.entityId && formData.entityType) {
                        const id = formData.entityId;
                        const prop = (formData.entityType === 'staff' || formData.entityType === 'partner') 
                            ? (formData.staffBalanceType === 'loan' ? 'loanBalance' : 'walletBalance') 
                            : (formData.entityType === 'supplier' ? 'currentBalance' : 'ledgerBalance');
                        const tableMap: any = { supplier: 'suppliers', staff: 'admins', customer: 'customers', partner: 'admins' };
                        const currentVal = balances[id] ?? await getLocalBalance(id, tableMap[formData.entityType], prop);

                        let mod = 0;
                        if (formData.entityType === 'staff' || formData.entityType === 'partner' || formData.entityType === 'customer') {
                            mod = txType === 'expense' ? amount : -amount;
                        } else if (formData.entityType === 'supplier') {
                            mod = txType === 'expense' ? -amount : amount;
                        }

                        balances[id] = currentVal + mod;
                    }
                }

                // Balance safety logic
                const accountIds = Object.keys(balances).filter(id => accounts.some(a => a.id === id));
                for (const id of accountIds) {
                    if (balances[id] < 0) {
                        const accName = accounts.find(a => a.id === id)?.name || "Account";
                        throw new Error(`Insufficient Funds in ${accName}: Resulting balance (${balances[id]}) would be below zero.`);
                    }
                }

                // 3. Generate Voucher Number
                let voucherNo = editingTx?.voucherNo;
                if (!voucherNo) {
                    const txRows = await sqliteService.query('SELECT data FROM financetransactions');
                    let nextCount = 1;
                    txRows.forEach((r: any) => {
                        try {
                            const parsed = JSON.parse(r.data);
                            if (parsed.voucherNo && parsed.voucherNo.startsWith('V-')) {
                                const num = parseInt(parsed.voucherNo.substring(2));
                                if (!isNaN(num) && num >= nextCount) {
                                    nextCount = num + 1;
                                }
                            }
                        } catch (e) {}
                    });
                    voucherNo = `V-${String(nextCount).padStart(4, '0')}`;
                }

                // 4. Save Account / Entity Balances
                const nowIso = new Date().toISOString();
                for (const id of Object.keys(balances)) {
                    const isAccount = accounts.some(a => a.id === id);
                    if (isAccount) {
                        const acc = await getLocalRecord(id, 'financeaccounts') || accounts.find(a => a.id === id);
                        const updatedAcc = {
                            ...acc,
                            balance: balances[id],
                            updatedAt: nowIso
                        };
                        await sqliteService.run(
                            'INSERT INTO financeaccounts (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                            [id, JSON.stringify(updatedAcc), nowIso, 'pending']
                        );
                    } else {
                        const type = formData.entityId === id ? formData.entityType : (editingTx?.entityId === id ? editingTx.entityType : null);
                        const subType = formData.entityId === id ? formData.staffBalanceType : (editingTx?.entityId === id ? editingTx.staffBalanceType : null);
                        if (type) {
                            const collMap: any = { supplier: 'suppliers', staff: 'admins', customer: 'customers', partner: 'admins' };
                            const prop = (type === 'staff' || type === 'partner') 
                                ? (subType === 'loan' ? 'loanBalance' : 'walletBalance') 
                                : (type === 'supplier' ? 'currentBalance' : 'ledgerBalance');
                            
                            const existingEnt = await getLocalRecord(id, collMap[type]) || {};
                            const updatedEnt = {
                                ...existingEnt,
                                id,
                                [prop]: balances[id],
                                updatedAt: nowIso
                            };

                            await sqliteService.run(
                                `INSERT INTO ${collMap[type]} (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus`,
                                [id, JSON.stringify(updatedEnt), nowIso, 'pending']
                            );
                        }
                    }
                }

                const txId = editingTx ? editingTx.id : `ftx_${Date.now()}`;

                // --- Supplier Ledger Integration ---
                let sTxId = editingTx?.supplierTxId || null;

                if (editingTx?.supplierTxId && (formData.entityType !== 'supplier' || formData.entityId !== editingTx.entityId || formData.status === 'pending')) {
                    await sqliteService.run('DELETE FROM suppliertransactions WHERE id = ?', [editingTx.supplierTxId]);
                    sTxId = null;
                }

                if (formData.entityType === 'supplier' && formData.entityId && formData.status === 'posted') {
                    if (!sTxId) sTxId = `stx_${Date.now()}`;
                    const sTxData = {
                        id: sTxId,
                        supplierId: formData.entityId,
                        type: txType === 'expense' ? 'PAYMENT' : 'BILL',
                        amount: amount,
                        description: `Voucher ${voucherNo}: ${formData.description || formData.category}`,
                        date: new Date(formData.date).toISOString(),
                        reference: formData.reference || '',
                        financeTxId: txId,
                        ...(businessId && !isFirebaseLegacy ? { businessId } : {}),
                    };
                    await sqliteService.run(
                        'INSERT INTO suppliertransactions (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [sTxId, JSON.stringify(sTxData), nowIso, 'pending']
                    );
                }

                const selectedEntity = entities.find(e => e.id === formData.entityId);
                const txData: any = {
                    id: txId,
                    type: txType, amount, description: formData.description, reference: formData.reference,
                    voucherNo, date: new Date(formData.date).toISOString(),
                    category: formData.category, entityId: formData.entityId || null,
                    entityType: formData.entityType || null, entityName: selectedEntity?.name || null,
                    staffBalanceType: (formData.entityType === 'staff' || formData.entityType === 'partner') ? formData.staffBalanceType : null,
                    status: formData.status, businessDate: formData.date,
                    supplierTxId: sTxId,
                    updatedAt: nowIso,
                    branchId: formData.showOnAllBranches ? 'all' : (formData.branchIds[0] || (activeBranchId === 'all' ? null : activeBranchId)),
                    branchIds: formData.showOnAllBranches ? ['all'] : formData.branchIds,
                    ...(businessId && !isFirebaseLegacy ? { businessId } : {}),
                };
                if (editingTx) {
                    const originalTx = await getLocalRecord(editingTx.id, 'financetransactions');
                    txData.createdAt = originalTx?.createdAt || nowIso;
                } else {
                    txData.createdAt = nowIso;
                }
                if (txType !== 'expense') txData.toAccountId = formData.toAccountId;
                if (txType !== 'income') txData.fromAccountId = formData.fromAccountId;

                await sqliteService.run(
                    'INSERT INTO financetransactions (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                    [txId, JSON.stringify(txData), nowIso, 'pending']
                );

                refreshAll(activeBranchId, businessId, isFirebaseLegacy);

                setIsTxModalOpen(false);
                resetTxForm();
                setIsSaving(false);
                return;
            }

            if (isMongoLocalEnabled) {
                const getTargetIp = () => {
                    if (!mongoIp) return '127.0.0.1';
                    const host = window.location.hostname;
                    const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1';
                    return isLocal ? '127.0.0.1' : mongoIp;
                };
                const getLocalUrl = () => {
                    const ip = getTargetIp();
                    return `http://${ip}:3001`;
                };
                const baseUrl = localServerUrl || getLocalUrl();

                let balances: any = {};
                if (editingTx && editingTx.status === 'posted') {
                    if (editingTx.toAccountId) {
                        const id = editingTx.toAccountId;
                        const currentBalance = accounts.find(a => a.id === id)?.balance || 0;
                        balances[id] = (balances[id] ?? currentBalance) - editingTx.amount;
                    }
                    if (editingTx.fromAccountId) {
                        const id = editingTx.fromAccountId;
                        const currentBalance = accounts.find(a => a.id === id)?.balance || 0;
                        balances[id] = (balances[id] ?? currentBalance) + editingTx.amount;
                    }
                    if (editingTx.entityId && editingTx.entityType) {
                        const prop = (editingTx.entityType === 'staff' || editingTx.entityType === 'partner') 
                            ? (editingTx.staffBalanceType === 'loan' ? 'loanBalance' : 'walletBalance') 
                            : (editingTx.entityType === 'supplier' ? 'currentBalance' : 'ledgerBalance');
                        const id = editingTx.entityId;
                        const ent = entities.find(e => e.id === id);
                        const currentVal = ent ? ((ent as any)[prop] ?? (ent as any).balance ?? 0) : 0;

                        // Reverse Logic
                        let mod = 0;
                        if (editingTx.entityType === 'staff' || editingTx.entityType === 'partner' || editingTx.entityType === 'customer') {
                            mod = editingTx.type === 'expense' ? editingTx.amount : -editingTx.amount;
                        } else if (editingTx.entityType === 'supplier') {
                            mod = editingTx.type === 'expense' ? -editingTx.amount : editingTx.amount;
                        }

                        balances[id] = (balances[id] ?? currentVal) - mod;
                    }
                }

                if (formData.status === 'posted') {
                    if (txType === 'income' && formData.toAccountId) {
                        const id = formData.toAccountId;
                        const currentBalance = accounts.find(a => a.id === id)?.balance || 0;
                        balances[id] = (balances[id] ?? currentBalance) + amount;
                    }
                    else if (txType === 'expense' && formData.fromAccountId) {
                        const id = formData.fromAccountId;
                        const currentBalance = accounts.find(a => a.id === id)?.balance || 0;
                        balances[id] = (balances[id] ?? currentBalance) - amount;
                    }
                    else if (txType === 'transfer' && formData.fromAccountId && formData.toAccountId) {
                        const idFrom = formData.fromAccountId;
                        const currentBalanceFrom = accounts.find(a => a.id === idFrom)?.balance || 0;
                        balances[idFrom] = (balances[idFrom] ?? currentBalanceFrom) - amount;

                        const idTo = formData.toAccountId;
                        const currentBalanceTo = accounts.find(a => a.id === idTo)?.balance || 0;
                        balances[idTo] = (balances[idTo] ?? currentBalanceTo) + amount;
                    }
                    if (formData.entityId && formData.entityType) {
                        const id = formData.entityId;
                        const prop = (formData.entityType === 'staff' || formData.entityType === 'partner') 
                            ? (formData.staffBalanceType === 'loan' ? 'loanBalance' : 'walletBalance') 
                            : (formData.entityType === 'supplier' ? 'currentBalance' : 'ledgerBalance');
                        const ent = entities.find(e => e.id === id);
                        const currentVal = ent ? ((ent as any)[prop] ?? (ent as any).balance ?? 0) : 0;

                        let mod = 0;
                        if (formData.entityType === 'staff' || formData.entityType === 'partner' || formData.entityType === 'customer') {
                            mod = txType === 'expense' ? amount : -amount;
                        } else if (formData.entityType === 'supplier') {
                            mod = txType === 'expense' ? -amount : amount;
                        }

                        balances[id] = (balances[id] ?? currentVal) + mod;
                    }
                }

                // Balance safety logic: Prevent finance accounts from dropping below zero
                const accountIds = Object.keys(balances).filter(id => accounts.some(a => a.id === id));
                for (const id of accountIds) {
                    if (balances[id] < 0) {
                        const accName = accounts.find(a => a.id === id)?.name || "Account";
                        throw new Error(`Insufficient Funds in ${accName}: Resulting balance (${balances[id]}) would be below zero.`);
                    }
                }

                // Generate Voucher Number
                let voucherNo = editingTx?.voucherNo;
                if (!voucherNo) {
                    const voucherRes = await fetch(`${baseUrl}/api/finance_transactions/next-voucher`);
                    const voucherData = await voucherRes.json();
                    if (!voucherData.success) throw new Error("Failed to generate voucher number offline");
                    voucherNo = voucherData.voucherNo;
                }

                // Save Account/Entity balances
                for (const id of Object.keys(balances)) {
                    const isAccount = accounts.some(a => a.id === id);
                    if (isAccount) {
                        const acc = accounts.find(a => a.id === id);
                        await fetch(`${baseUrl}/api/finance_accounts`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                ...acc,
                                balance: balances[id],
                                updatedAt: new Date().toISOString()
                            })
                        });
                    } else {
                        const type = formData.entityId === id ? formData.entityType : (editingTx?.entityId === id ? editingTx.entityType : null);
                        const subType = formData.entityId === id ? formData.staffBalanceType : (editingTx?.entityId === id ? editingTx.staffBalanceType : null);
                        if (type) {
                            const collMap: any = { supplier: 'suppliers', staff: 'admins', customer: 'customers', partner: 'admins' };
                            const prop = (type === 'staff' || type === 'partner') 
                                ? (subType === 'loan' ? 'loanBalance' : 'walletBalance') 
                                : (type === 'supplier' ? 'currentBalance' : 'ledgerBalance');
                            
                            const entRes = await fetch(`${baseUrl}/api/${collMap[type]}/${id}`);
                            const entResult = await entRes.json();
                            const existingEnt = entResult.success ? entResult.data : {};

                            await fetch(`${baseUrl}/api/${collMap[type]}`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                    ...existingEnt,
                                    id,
                                    [prop]: balances[id],
                                    updatedAt: new Date().toISOString()
                                })
                            });
                        }
                    }
                }

                const txId = editingTx ? editingTx.id : `ftx_${Date.now()}`;

                // --- Supplier Ledger Integration ---
                let sTxId = editingTx?.supplierTxId || null;

                if (editingTx?.supplierTxId && (formData.entityType !== 'supplier' || formData.entityId !== editingTx.entityId || formData.status === 'pending')) {
                    await fetch(`${baseUrl}/api/supplier_transactions/${editingTx.supplierTxId}`, {
                        method: 'DELETE'
                    });
                    sTxId = null;
                }

                if (formData.entityType === 'supplier' && formData.entityId && formData.status === 'posted') {
                    if (!sTxId) sTxId = `stx_${Date.now()}`;
                    const sTxData = {
                        id: sTxId,
                        supplierId: formData.entityId,
                        type: txType === 'expense' ? 'PAYMENT' : 'BILL',
                        amount: amount,
                        description: `Voucher ${voucherNo}: ${formData.description || formData.category}`,
                        date: new Date(formData.date).toISOString(),
                        reference: formData.reference || '',
                        financeTxId: txId,
                        ...(businessId && !isFirebaseLegacy ? { businessId } : {}),
                    };
                    await fetch(`${baseUrl}/api/supplier_transactions`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(sTxData)
                    });
                }

                const selectedEntity = entities.find(e => e.id === formData.entityId);
                const txData: any = {
                    id: txId,
                    type: txType, amount, description: formData.description, reference: formData.reference,
                    voucherNo, date: new Date(formData.date).toISOString(),
                    category: formData.category, entityId: formData.entityId || null,
                    entityType: formData.entityType || null, entityName: selectedEntity?.name || null,
                    staffBalanceType: (formData.entityType === 'staff' || formData.entityType === 'partner') ? formData.staffBalanceType : null,
                    status: formData.status, businessDate: formData.date,
                    supplierTxId: sTxId,
                    updatedAt: new Date().toISOString(),
                    branchId: formData.showOnAllBranches ? 'all' : (formData.branchIds[0] || (activeBranchId === 'all' ? null : activeBranchId)),
                    branchIds: formData.showOnAllBranches ? ['all'] : formData.branchIds,
                    ...(businessId && !isFirebaseLegacy ? { businessId } : {}),
                };
                if (!editingTx) txData.createdAt = new Date().toISOString();
                if (txType !== 'expense') txData.toAccountId = formData.toAccountId;
                if (txType !== 'income') txData.fromAccountId = formData.fromAccountId;

                await fetch(`${baseUrl}/api/finance_transactions`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(txData)
                });

                refreshAll(activeBranchId, businessId, isFirebaseLegacy);

                setIsTxModalOpen(false);
                resetTxForm();
                setIsSaving(false);
                return;
            }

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

                        // Reverse Logic
                        let mod = 0;
                        if (editingTx.entityType === 'staff' || editingTx.entityType === 'partner' || editingTx.entityType === 'customer') {
                            // Staff/Partner/Customer: Expense (+), Income (-)
                            mod = editingTx.type === 'expense' ? editingTx.amount : -editingTx.amount;
                        } else if (editingTx.entityType === 'supplier') {
                            // Supplier: Expense (-), Income (+)
                            mod = editingTx.type === 'expense' ? -editingTx.amount : editingTx.amount;
                        }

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

                        let mod = 0;
                        if (formData.entityType === 'staff' || formData.entityType === 'partner' || formData.entityType === 'customer') {
                            // Staff/Partner/Customer: Expense (+), Income (-)
                            mod = txType === 'expense' ? amount : -amount;
                        } else if (formData.entityType === 'supplier') {
                            // Supplier: Expense (-), Income (+)
                            mod = txType === 'expense' ? -amount : amount;
                        }

                        balances[formData.entityId] = (balances[formData.entityId] ?? (entDoc.data()[prop] || 0)) + mod;
                    }
                }
                let voucherNo = editingTx?.voucherNo;
                if (!voucherNo) {
                    let next = (counterDoc.data()?.voucherCount || 0) + 1;
                    txn.update(counterRef, { voucherCount: next });
                    voucherNo = `V-${String(next).padStart(4, '0')}`;
                }

                // Balance safety logic: Prevent finance accounts from dropping below zero
                const accountIds = Object.keys(balances).filter(id => accounts.some(a => a.id === id));
                for (const id of accountIds) {
                    if (balances[id] < 0) {
                        const accName = accounts.find(a => a.id === id)?.name || "Account";
                        throw new Error(`Insufficient Funds in ${accName}: Resulting balance (${balances[id]}) would be below zero.`);
                    }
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

                // --- Supplier Ledger Integration ---
                let sTxId = editingTx?.supplierTxId || null;

                // 1. Clean up old if entity changed or status changed to pending
                if (editingTx?.supplierTxId && (formData.entityType !== 'supplier' || formData.entityId !== editingTx.entityId || formData.status === 'pending')) {
                    txn.delete(doc(db, 'supplier_transactions', editingTx.supplierTxId));
                    sTxId = null;
                }

                // 2. Create or Update if current is supplier and posted
                if (formData.entityType === 'supplier' && formData.entityId && formData.status === 'posted') {
                    const sTxRef = sTxId ? doc(db, 'supplier_transactions', sTxId) : doc(collection(db, 'supplier_transactions'));
                    const sTxData = {
                        supplierId: formData.entityId,
                        type: txType === 'expense' ? 'PAYMENT' : 'BILL', // Expense = We paid (Payment), Income = Refund (Bill/Debit)
                        amount: amount,
                        description: `Voucher ${voucherNo}: ${formData.description || formData.category}`,
                        date: Timestamp.fromDate(new Date(formData.date)),
                        reference: formData.reference || '',
                        financeTxId: txRef.id,
                        ...(businessId && !isFirebaseLegacy ? { businessId } : {}),
                    };
                    if (sTxId) {
                        txn.update(sTxRef, sTxData);
                    } else {
                        txn.set(sTxRef, sTxData);
                        sTxId = sTxRef.id;
                    }
                }

                const selectedEntity = entities.find(e => e.id === formData.entityId);
                const txData: any = {
                    type: txType, amount, description: formData.description, reference: formData.reference,
                    voucherNo, date: Timestamp.fromDate(new Date(formData.date)),
                    category: formData.category, entityId: formData.entityId || null,
                    entityType: formData.entityType || null, entityName: selectedEntity?.name || null,
                    staffBalanceType: (formData.entityType === 'staff' || formData.entityType === 'partner') ? formData.staffBalanceType : null,
                    status: formData.status, businessDate: formData.date,
                    supplierTxId: sTxId,
                    updatedAt: serverTimestamp(),
                    branchId: formData.showOnAllBranches ? 'all' : (formData.branchIds[0] || (activeBranchId === 'all' ? null : activeBranchId)),
                    branchIds: formData.showOnAllBranches ? ['all'] : formData.branchIds,
                    ...(businessId && !isFirebaseLegacy ? { businessId } : {}),
                };
                if (!editingTx) txData.createdAt = serverTimestamp();
                if (txType !== 'expense') txData.toAccountId = formData.toAccountId;
                if (txType !== 'income') txData.fromAccountId = formData.fromAccountId;
                editingTx ? txn.update(txRef, txData) : txn.set(txRef, txData);
            });
            setIsTxModalOpen(false);
            resetTxForm();
        } catch (error) {
            // error captured by showAlert
            showAlert("Protocol Violation", (error instanceof Error ? error.message : "Internal Server Error"), "danger");
        } finally { setIsSaving(false); }
    };

    const handleEditClick = (tx: FinanceTransaction) => {
        setEditingTx(tx);
        setTxType(tx.type);
        setFormData({
            amount: tx.amount.toString(), fromAccountId: tx.fromAccountId || '', toAccountId: tx.toAccountId || '',
            category: tx.category, description: tx.description || '', reference: tx.reference || '',
            entityId: tx.entityId || '', entityType: tx.entityType || '', staffBalanceType: tx.staffBalanceType || 'wallet',
            status: tx.status || 'posted', date: tx.businessDate || (tx.date as any)?.toDate?.().toISOString().split('T')[0] || businessDate,
            branchIds: tx.branchIds || (tx.branchId ? [tx.branchId] : []),
            showOnAllBranches: !!(tx.branchId === 'all' || tx.branchIds?.includes('all'))
        });
        setIsTxModalOpen(true);
    };

    const handleDeleteTransaction = async () => {
        if (!editingTx) return;
        confirmAction(
            "Confirm Delete",
            "Are you sure you want to delete this voucher? This will permanently reverse all associated balance movements.",
            async () => {
                setIsSaving(true);
                try {
                    if (isSqliteLocalEnabled) {
                        const { sqliteService } = await import('../services/sqliteService');
                        await sqliteService.initialize();

                        let balances: any = {};

                        const getLocalBalance = async (id: string, table: string, defaultProp: string) => {
                            const rows = await sqliteService.query(`SELECT data FROM ${table} WHERE id = ?`, [id]);
                            if (rows.length > 0) {
                                const parsed = JSON.parse(rows[0].data);
                                return parsed[defaultProp] ?? parsed.balance ?? 0;
                            }
                            return 0;
                        };

                        const getLocalRecord = async (id: string, table: string) => {
                            const rows = await sqliteService.query(`SELECT data FROM ${table} WHERE id = ?`, [id]);
                            return rows.length > 0 ? JSON.parse(rows[0].data) : null;
                        };

                        const nowIso = new Date().toISOString();

                        // 1. Calculate Reversed Balances
                        if (editingTx.status === 'posted') {
                            if (editingTx.toAccountId) {
                                const id = editingTx.toAccountId;
                                const currentBalance = await getLocalBalance(id, 'financeaccounts', 'balance');
                                balances[id] = currentBalance - editingTx.amount;
                            }
                            if (editingTx.fromAccountId) {
                                const id = editingTx.fromAccountId;
                                const currentBalance = await getLocalBalance(id, 'financeaccounts', 'balance');
                                balances[id] = currentBalance + editingTx.amount;
                            }
                            if (editingTx.entityId && editingTx.entityType) {
                                const propName = (editingTx.entityType === 'staff' || editingTx.entityType === 'partner')
                                    ? (editingTx.staffBalanceType === 'loan' ? 'loanBalance' : 'walletBalance')
                                    : (editingTx.entityType === 'supplier' ? 'currentBalance' : 'ledgerBalance');
                                const id = editingTx.entityId;
                                const tableMap: any = { supplier: 'suppliers', staff: 'admins', customer: 'customers', partner: 'admins' };
                                const cur = await getLocalBalance(id, tableMap[editingTx.entityType], propName);

                                let mod = 0;
                                if (editingTx.entityType === 'staff' || editingTx.entityType === 'partner' || editingTx.entityType === 'customer') {
                                    mod = editingTx.type === 'expense' ? editingTx.amount : -editingTx.amount;
                                } else if (editingTx.entityType === 'supplier') {
                                    mod = editingTx.type === 'expense' ? -editingTx.amount : editingTx.amount;
                                }
                                balances[id] = cur - mod;
                            }
                        }

                        // 2. Perform Account / Entity Updates
                        for (const id of Object.keys(balances)) {
                            const isAccount = accounts.some(a => a.id === id);
                            if (isAccount) {
                                const acc = await getLocalRecord(id, 'financeaccounts') || accounts.find(a => a.id === id);
                                const updatedAcc = {
                                    ...acc,
                                    balance: balances[id],
                                    updatedAt: nowIso
                                };
                                await sqliteService.run(
                                    'INSERT INTO financeaccounts (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                                    [id, JSON.stringify(updatedAcc), nowIso, 'pending']
                                );
                            } else {
                                const type = editingTx.entityType;
                                const subType = editingTx.staffBalanceType;
                                if (type) {
                                    const collMap: any = { supplier: 'suppliers', staff: 'admins', customer: 'customers', partner: 'admins' };
                                    const prop = (type === 'staff' || type === 'partner') 
                                        ? (subType === 'loan' ? 'loanBalance' : 'walletBalance') 
                                        : (type === 'supplier' ? 'currentBalance' : 'ledgerBalance');

                                    const existingEnt = await getLocalRecord(id, collMap[type]) || {};
                                    const updatedEnt = {
                                        ...existingEnt,
                                        id,
                                        [prop]: balances[id],
                                        updatedAt: nowIso
                                    };

                                    await sqliteService.run(
                                        `INSERT INTO ${collMap[type]} (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus`,
                                        [id, JSON.stringify(updatedEnt), nowIso, 'pending']
                                    );
                                }
                            }
                        }

                        // 3. Delete Supplier Transaction
                        if (editingTx.supplierTxId) {
                            await sqliteService.run('DELETE FROM suppliertransactions WHERE id = ?', [editingTx.supplierTxId]);
                        }

                        // 4. Delete Finance Transaction
                        await sqliteService.run('DELETE FROM financetransactions WHERE id = ?', [editingTx.id]);

                        refreshAll(activeBranchId, businessId, isFirebaseLegacy);

                        setIsTxModalOpen(false);
                        resetTxForm();
                        setIsSaving(false);
                        return;
                    }

                    if (isMongoLocalEnabled) {
                        const getTargetIp = () => {
                            if (!mongoIp) return '127.0.0.1';
                            const host = window.location.hostname;
                            const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1';
                            return isLocal ? '127.0.0.1' : mongoIp;
                        };
                        const getLocalUrl = () => {
                            const ip = getTargetIp();
                            return `http://${ip}:3001`;
                        };
                        const baseUrl = localServerUrl || getLocalUrl();
                        
                        // 1. Calculate Reversed Balances
                        let balances: any = {};
                        if (editingTx.status === 'posted') {
                            if (editingTx.toAccountId) {
                                const id = editingTx.toAccountId;
                                const currentBalance = accounts.find(a => a.id === id)?.balance || 0;
                                balances[id] = currentBalance - editingTx.amount;
                            }
                            if (editingTx.fromAccountId) {
                                const id = editingTx.fromAccountId;
                                const currentBalance = accounts.find(a => a.id === id)?.balance || 0;
                                balances[id] = currentBalance + editingTx.amount;
                            }
                            if (editingTx.entityId && editingTx.entityType) {
                                const propName = (editingTx.entityType === 'staff' || editingTx.entityType === 'partner')
                                    ? (editingTx.staffBalanceType === 'loan' ? 'loanBalance' : 'walletBalance')
                                    : (editingTx.entityType === 'supplier' ? 'currentBalance' : 'ledgerBalance');
                                const id = editingTx.entityId;
                                const ent = entities.find(e => e.id === id);
                                const cur = ent ? ((ent as any)[propName] ?? (ent as any).balance ?? 0) : 0;

                                let mod = 0;
                                if (editingTx.entityType === 'staff' || editingTx.entityType === 'partner' || editingTx.entityType === 'customer') {
                                    mod = editingTx.type === 'expense' ? editingTx.amount : -editingTx.amount;
                                } else if (editingTx.entityType === 'supplier') {
                                    mod = editingTx.type === 'expense' ? -editingTx.amount : editingTx.amount;
                                }
                                balances[id] = cur - mod;
                            }
                        }

                        // 2. Perform Account / Entity Updates
                        for (const id of Object.keys(balances)) {
                            const isAccount = accounts.some(a => a.id === id);
                            if (isAccount) {
                                const acc = accounts.find(a => a.id === id);
                                await fetch(`${baseUrl}/api/finance_accounts`, {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({
                                        ...acc,
                                        balance: balances[id],
                                        updatedAt: new Date().toISOString()
                                    })
                                });
                            } else {
                                const type = editingTx.entityType;
                                const subType = editingTx.staffBalanceType;
                                if (type) {
                                    const collMap: any = { supplier: 'suppliers', staff: 'admins', customer: 'customers', partner: 'admins' };
                                    const prop = (type === 'staff' || type === 'partner') 
                                        ? (subType === 'loan' ? 'loanBalance' : 'walletBalance') 
                                        : (type === 'supplier' ? 'currentBalance' : 'ledgerBalance');

                                    const entRes = await fetch(`${baseUrl}/api/${collMap[type]}/${id}`);
                                    const entResult = await entRes.json();
                                    const existingEnt = entResult.success ? entResult.data : {};

                                    await fetch(`${baseUrl}/api/${collMap[type]}`, {
                                        method: 'POST',
                                        headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({
                                            ...existingEnt,
                                            id,
                                            [prop]: balances[id],
                                            updatedAt: new Date().toISOString()
                                        })
                                    });
                                }
                            }
                        }

                        // 3. Delete Supplier Transaction
                        if (editingTx.supplierTxId) {
                            await fetch(`${baseUrl}/api/supplier_transactions/${editingTx.supplierTxId}`, {
                                method: 'DELETE'
                            });
                        }

                        // 4. Delete Finance Transaction
                        await fetch(`${baseUrl}/api/finance_transactions/${editingTx.id}`, {
                            method: 'DELETE'
                        });

                        refreshAll(activeBranchId, businessId, isFirebaseLegacy);

                        setIsTxModalOpen(false);
                        resetTxForm();
                        setIsSaving(false);
                        return;
                    }

                    await runTransaction(db, async (txn) => {
                        const oldToAccRef = editingTx.toAccountId ? doc(db, 'finance_accounts', editingTx.toAccountId) : null;
                        const oldFromAccRef = editingTx.fromAccountId ? doc(db, 'finance_accounts', editingTx.fromAccountId) : null;
                        let oldEntRef = null;
                        if (editingTx.entityId && editingTx.entityType) {
                            const collMap: any = { supplier: 'suppliers', staff: 'admins', customer: 'users', partner: 'admins' };
                            oldEntRef = doc(db, collMap[editingTx.entityType], editingTx.entityId);
                        }

                        // READS FIRST
                        const [oldToDoc, oldFromDoc, oldEntDoc] = await Promise.all([
                            oldToAccRef ? txn.get(oldToAccRef) : Promise.resolve(null),
                            oldFromAccRef ? txn.get(oldFromAccRef) : Promise.resolve(null),
                            oldEntRef ? txn.get(oldEntRef) : Promise.resolve(null)
                        ]);

                        // WRITES AFTER
                        if (editingTx.status === 'posted') {
                            if (oldToAccRef && oldToDoc?.exists()) {
                                txn.update(oldToAccRef, { 
                                    balance: (oldToDoc.data().balance || 0) - editingTx.amount, 
                                    updatedAt: serverTimestamp() 
                                });
                            }
                            if (oldFromAccRef && oldFromDoc?.exists()) {
                                txn.update(oldFromAccRef, { 
                                    balance: (oldFromDoc.data().balance || 0) + editingTx.amount, 
                                    updatedAt: serverTimestamp() 
                                });
                            }

                            if (oldEntRef && oldEntDoc?.exists()) {
                                const propName = (editingTx.entityType === 'staff' || editingTx.entityType === 'partner')
                                    ? (editingTx.staffBalanceType === 'loan' ? 'loanBalance' : 'walletBalance')
                                    : (editingTx.entityType === 'supplier' ? 'currentBalance' : 'ledgerBalance');

                                const cur = oldEntDoc.data()[propName] || 0;

                                let mod = 0;
                                if (editingTx.entityType === 'staff' || editingTx.entityType === 'partner' || editingTx.entityType === 'customer') {
                                    mod = editingTx.type === 'expense' ? editingTx.amount : -editingTx.amount;
                                } else if (editingTx.entityType === 'supplier') {
                                    mod = editingTx.type === 'expense' ? -editingTx.amount : editingTx.amount;
                                }

                                txn.update(oldEntRef, { [propName]: cur - mod, updatedAt: serverTimestamp() });
                            }
                        }

                        if (editingTx.supplierTxId) {
                            txn.delete(doc(db, 'supplier_transactions', editingTx.supplierTxId));
                        }

                        txn.delete(doc(db, 'finance_transactions', editingTx.id));
                    });
                    setIsTxModalOpen(false);
                    resetTxForm();
                } catch (error) {
                    // error captured by showAlert
                    showAlert("Delete Failed", (error instanceof Error ? error.message : "Unknown Error"), "danger");
                } finally {
                    setIsSaving(false);
                }
            },
            "danger"
        );
    };

    const handleQuickVerify = async (tx: FinanceTransaction) => {
        confirmAction(
            'Quick Verify',
            `Verify ${tx.voucherNo || 'this voucher'} for ${formatValue(tx.amount)}? This will update account balances immediately.`,
            async () => {
                setIsSaving(true);
                try {
                    if (isSqliteLocalEnabled) {
                        const { sqliteService } = await import('../services/sqliteService');
                        await sqliteService.initialize();

                        let balances: any = {};

                        const getLocalBalance = async (id: string, table: string, defaultProp: string) => {
                            const rows = await sqliteService.query(`SELECT data FROM ${table} WHERE id = ?`, [id]);
                            if (rows.length > 0) {
                                const parsed = JSON.parse(rows[0].data);
                                return parsed[defaultProp] ?? parsed.balance ?? 0;
                            }
                            return 0;
                        };

                        const getLocalRecord = async (id: string, table: string) => {
                            const rows = await sqliteService.query(`SELECT data FROM ${table} WHERE id = ?`, [id]);
                            return rows.length > 0 ? JSON.parse(rows[0].data) : null;
                        };

                        const nowIso = new Date().toISOString();

                        if (tx.type === 'income' && tx.toAccountId) {
                            const currentBalance = await getLocalBalance(tx.toAccountId, 'financeaccounts', 'balance');
                            balances[tx.toAccountId] = currentBalance + tx.amount;
                        } else if (tx.type === 'expense' && tx.fromAccountId) {
                            const currentBalance = await getLocalBalance(tx.fromAccountId, 'financeaccounts', 'balance');
                            balances[tx.fromAccountId] = currentBalance - tx.amount;
                        } else if (tx.type === 'transfer' && tx.fromAccountId && tx.toAccountId) {
                            const currentBalanceFrom = await getLocalBalance(tx.fromAccountId, 'financeaccounts', 'balance');
                            balances[tx.fromAccountId] = currentBalanceFrom - tx.amount;

                            const currentBalanceTo = await getLocalBalance(tx.toAccountId, 'financeaccounts', 'balance');
                            balances[tx.toAccountId] = currentBalanceTo + tx.amount;
                        }

                        // Balance safety logic
                        const accountIds = Object.keys(balances).filter(id => accounts.some(a => a.id === id));
                        for (const id of accountIds) {
                            if (balances[id] < 0) {
                                const accName = accounts.find(a => a.id === id)?.name || "Account";
                                throw new Error(`Insufficient Funds in ${accName}: Resulting balance (${balances[id]}) would be below zero.`);
                            }
                        }

                        // Generate Voucher Number
                        let voucherNo = tx.voucherNo;
                        if (!voucherNo) {
                            const txRows = await sqliteService.query('SELECT data FROM financetransactions');
                            let nextCount = 1;
                            txRows.forEach((r: any) => {
                                try {
                                    const parsed = JSON.parse(r.data);
                                    if (parsed.voucherNo && parsed.voucherNo.startsWith('V-')) {
                                        const num = parseInt(parsed.voucherNo.substring(2));
                                        if (!isNaN(num) && num >= nextCount) {
                                            nextCount = num + 1;
                                        }
                                    }
                                } catch (e) {}
                            });
                            voucherNo = `V-${String(nextCount).padStart(4, '0')}`;
                        }

                        // Update Balances
                        for (const id of Object.keys(balances)) {
                            const acc = await getLocalRecord(id, 'financeaccounts') || accounts.find(a => a.id === id);
                            const updatedAcc = {
                                ...acc,
                                balance: balances[id],
                                updatedAt: nowIso
                            };
                            await sqliteService.run(
                                'INSERT INTO financeaccounts (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                                [id, JSON.stringify(updatedAcc), nowIso, 'pending']
                            );
                        }

                        // Update Transaction
                        const originalTx = await getLocalRecord(tx.id, 'financetransactions') || tx;
                        const txDateStr = tx.date && typeof tx.date.toDate === 'function'
                            ? tx.date.toDate().toISOString()
                            : (typeof tx.date === 'string' ? tx.date : new Date().toISOString());

                        const updatedTx = {
                            ...originalTx,
                            date: txDateStr,
                            status: 'posted',
                            voucherNo,
                            updatedAt: nowIso,
                            verifiedBy: user?.displayName || user?.email || 'System'
                        };

                        await sqliteService.run(
                            'INSERT INTO financetransactions (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                            [tx.id, JSON.stringify(updatedTx), nowIso, 'pending']
                        );

                        refreshAll(activeBranchId, businessId, isFirebaseLegacy);

                        addNotification({
                            type: 'success',
                            message: `Voucher verified successfully`,
                            title: 'Quick Verify'
                        });
                        setIsSaving(false);
                        return;
                    }

                    if (isMongoLocalEnabled) {
                        const getTargetIp = () => {
                            if (!mongoIp) return '127.0.0.1';
                            const host = window.location.hostname;
                            const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1';
                            return isLocal ? '127.0.0.1' : mongoIp;
                        };
                        const getLocalUrl = () => {
                            const ip = getTargetIp();
                            return `http://${ip}:3001`;
                        };
                        const baseUrl = localServerUrl || getLocalUrl();
                        
                        let balances: any = {};

                        if (tx.type === 'income' && tx.toAccountId) {
                            const currentBalance = accounts.find(a => a.id === tx.toAccountId)?.balance || 0;
                            balances[tx.toAccountId] = currentBalance + tx.amount;
                        } else if (tx.type === 'expense' && tx.fromAccountId) {
                            const currentBalance = accounts.find(a => a.id === tx.fromAccountId)?.balance || 0;
                            balances[tx.fromAccountId] = currentBalance - tx.amount;
                        } else if (tx.type === 'transfer' && tx.fromAccountId && tx.toAccountId) {
                            const currentBalanceFrom = accounts.find(a => a.id === tx.fromAccountId)?.balance || 0;
                            balances[tx.fromAccountId] = currentBalanceFrom - tx.amount;

                            const currentBalanceTo = accounts.find(a => a.id === tx.toAccountId)?.balance || 0;
                            balances[tx.toAccountId] = currentBalanceTo + tx.amount;
                        }

                        // Balance safety logic
                        const accountIds = Object.keys(balances).filter(id => accounts.some(a => a.id === id));
                        for (const id of accountIds) {
                            if (balances[id] < 0) {
                                const accName = accounts.find(a => a.id === id)?.name || "Account";
                                throw new Error(`Insufficient Funds in ${accName}: Resulting balance (${balances[id]}) would be below zero.`);
                            }
                        }

                        // Generate Voucher Number
                        let voucherNo = tx.voucherNo;
                        if (!voucherNo) {
                            const voucherRes = await fetch(`${baseUrl}/api/finance_transactions/next-voucher`);
                            const voucherData = await voucherRes.json();
                            if (!voucherData.success) throw new Error("Failed to generate voucher number offline");
                            voucherNo = voucherData.voucherNo;
                        }

                        // Update Balances
                        for (const id of Object.keys(balances)) {
                            const acc = accounts.find(a => a.id === id);
                            const balRes = await fetch(`${baseUrl}/api/finance_accounts`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                    ...acc,
                                    balance: balances[id],
                                    updatedAt: new Date().toISOString()
                                })
                            });
                            if (!balRes.ok) {
                                const errorData = await balRes.json();
                                throw new Error(errorData.error || "Failed to update account balance");
                            }
                        }

                        // Update Transaction
                        const txDateStr = tx.date && typeof tx.date.toDate === 'function'
                            ? tx.date.toDate().toISOString()
                            : (typeof tx.date === 'string' ? tx.date : new Date().toISOString());

                        const txRes = await fetch(`${baseUrl}/api/finance_transactions`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                ...tx,
                                date: txDateStr,
                                status: 'posted',
                                voucherNo,
                                updatedAt: new Date().toISOString(),
                                verifiedBy: user?.displayName || user?.email || 'System'
                            })
                        });

                        if (!txRes.ok) {
                            const errorData = await txRes.json();
                            throw new Error(errorData.error || "Failed to update transaction status");
                        }

                        refreshAll(activeBranchId, businessId, isFirebaseLegacy);

                        addNotification({
                            type: 'success',
                            message: `Voucher verified successfully`,
                            title: 'Quick Verify'
                        });
                        setIsSaving(false);
                        return;
                    }

                    await runTransaction(db, async (txn) => {
                        const counterRef = doc(db, 'metadata', 'finance_counters');
                        const counterDoc = await txn.get(counterRef);

                        const toAccRef = tx.toAccountId ? doc(db, 'finance_accounts', tx.toAccountId) : null;
                        const fromAccRef = tx.fromAccountId ? doc(db, 'finance_accounts', tx.fromAccountId) : null;

                        const [toAccDoc, fromAccDoc] = await Promise.all([
                            toAccRef ? txn.get(toAccRef) : Promise.resolve(null),
                            fromAccRef ? txn.get(fromAccRef) : Promise.resolve(null)
                        ]);

                        let balances: any = {};

                        if (tx.type === 'income' && toAccRef && toAccDoc?.exists()) {
                            balances[tx.toAccountId!] = (toAccDoc.data().balance || 0) + tx.amount;
                        } else if (tx.type === 'expense' && fromAccRef && fromAccDoc?.exists()) {
                            balances[tx.fromAccountId!] = (fromAccDoc.data().balance || 0) - tx.amount;
                        } else if (tx.type === 'transfer' && fromAccRef && toAccRef && fromAccDoc?.exists() && toAccDoc?.exists()) {
                            balances[tx.fromAccountId!] = (fromAccDoc.data().balance || 0) - tx.amount;
                            balances[tx.toAccountId!] = (toAccDoc.data().balance || 0) + tx.amount;
                        }

                        // Balance safety logic
                        const accountIds = Object.keys(balances).filter(id => accounts.some(a => a.id === id));
                        for (const id of accountIds) {
                            if (balances[id] < 0) {
                                const accName = accounts.find(a => a.id === id)?.name || "Account";
                                throw new Error(`Insufficient Funds in ${accName}: Resulting balance (${balances[id]}) would be below zero.`);
                            }
                        }

                        // Voucher No Generation
                        let voucherNo = tx.voucherNo;
                        if (!voucherNo) {
                            let next = (counterDoc.data()?.voucherCount || 0) + 1;
                            txn.update(counterRef, { voucherCount: next });
                            voucherNo = `V-${String(next).padStart(4, '0')}`;
                        }

                        // Update Balances
                        Object.keys(balances).forEach(id => {
                            const ref = doc(db, 'finance_accounts', id);
                            txn.update(ref, { balance: balances[id], updatedAt: serverTimestamp() });
                        });

                        // Update Transaction
                        txn.update(doc(db, 'finance_transactions', tx.id), {
                            status: 'posted',
                            voucherNo,
                            updatedAt: serverTimestamp(),
                            verifiedBy: user?.displayName || user?.email || 'System'
                        });
                    });

                    addNotification({
                        type: 'success',
                        message: `Voucher verified successfully`,
                        title: 'Quick Verify'
                    });

                } catch (error: any) {
                    // Quick Verify Error
                    alert(error instanceof Error ? error.message : "Quick Verify Failed");
                } finally {
                    setIsSaving(false);
                }
            },
            'info'
        );
    };

    const handleCreateAccount = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newAccountData.name) return;
        setIsSaving(true);
        try {
            if (isSqliteLocalEnabled) {
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.initialize();

                const nowIso = new Date().toISOString();

                if (editingAccount) {
                    const rows = await sqliteService.query('SELECT data FROM financeaccounts WHERE id = ?', [editingAccount.id]);
                    const originalAcc = rows.length > 0 ? JSON.parse(rows[0].data) : editingAccount;
                    const updatedAcc = {
                        ...originalAcc,
                        name: newAccountData.name,
                        type: newAccountData.type,
                        category: newAccountData.category,
                        updatedAt: nowIso,
                        branchId: editingAccount.branchId || (activeBranchId === 'all' ? null : activeBranchId)
                    };
                    await sqliteService.run(
                        'INSERT INTO financeaccounts (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [editingAccount.id, JSON.stringify(updatedAcc), nowIso, 'pending']
                    );
                } else {
                    if (activeBranchId === 'all') {
                        showAlert("Action Restricted", "Please select a specific branch before creating an account.", "warning");
                        setIsSaving(false);
                        return;
                    }
                    const newId = `acc_${Date.now()}`;
                    const newAcc = {
                        id: newId,
                        name: newAccountData.name,
                        type: newAccountData.type,
                        category: newAccountData.category,
                        balance: Number(newAccountData.initialBalance) || 0,
                        status: 'active',
                        updatedAt: nowIso,
                        createdAt: nowIso,
                        branchId: activeBranchId,
                        ...(businessId && !isFirebaseLegacy ? { businessId } : {})
                    };
                    await sqliteService.run(
                        'INSERT INTO financeaccounts (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [newId, JSON.stringify(newAcc), nowIso, 'pending']
                    );
                }
                refreshAll(activeBranchId, businessId, isFirebaseLegacy);
                setIsAccountModalOpen(false);
                resetAccountForm();
                setIsSaving(false);
                return;
            }

            if (isMongoLocalEnabled) {
                const getTargetIp = () => {
                    if (!mongoIp) return '127.0.0.1';
                    const host = window.location.hostname;
                    const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1';
                    return isLocal ? '127.0.0.1' : mongoIp;
                };
                const getLocalUrl = () => {
                    const ip = getTargetIp();
                    return `http://${ip}:3001`;
                };
                const baseUrl = localServerUrl || getLocalUrl();
                if (editingAccount) {
                    await fetch(`${baseUrl}/api/finance_accounts`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            ...editingAccount,
                            name: newAccountData.name,
                            type: newAccountData.type,
                            category: newAccountData.category,
                            updatedAt: new Date().toISOString(),
                            branchId: editingAccount.branchId || (activeBranchId === 'all' ? null : activeBranchId)
                        })
                    });
                } else {
                    if (activeBranchId === 'all') {
                        showAlert("Action Restricted", "Please select a specific branch before creating an account.", "warning");
                        setIsSaving(false);
                        return;
                    }
                    const newId = `acc_${Date.now()}`;
                    await fetch(`${baseUrl}/api/finance_accounts`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            id: newId,
                            name: newAccountData.name,
                            type: newAccountData.type,
                            category: newAccountData.category,
                            balance: Number(newAccountData.initialBalance) || 0,
                            status: 'active',
                            updatedAt: new Date().toISOString(),
                            createdAt: new Date().toISOString(),
                            branchId: activeBranchId,
                            ...(businessId && !isFirebaseLegacy ? { businessId } : {})
                        })
                    });
                }
                refreshAll(activeBranchId, businessId, isFirebaseLegacy);
                setIsAccountModalOpen(false);
                resetAccountForm();
                setIsSaving(false);
                return;
            }

            if (editingAccount) {
                await runTransaction(db, async (txn) => {
                    txn.update(doc(db, 'finance_accounts', editingAccount.id), {
                        name: newAccountData.name, type: newAccountData.type, category: newAccountData.category,
                        updatedAt: serverTimestamp(),
                        branchId: editingAccount.branchId || (activeBranchId === 'all' ? null : activeBranchId)
                    });
                });
            } else {
                if (activeBranchId === 'all') {
                    showAlert("Action Restricted", "Please select a specific branch before creating an account.", "warning");
                    return;
                }
                await runTransaction(db, async (txn) => {
                    txn.set(doc(collection(db, 'finance_accounts')), {
                        name: newAccountData.name, type: newAccountData.type, category: newAccountData.category,
                        balance: Number(newAccountData.initialBalance) || 0, status: 'active',
                        updatedAt: serverTimestamp(), createdAt: serverTimestamp(),
                        branchId: activeBranchId,
                        ...(businessId && !isFirebaseLegacy ? { businessId } : {})
                    });
                });
            }
            setIsAccountModalOpen(false);
            resetAccountForm();
        } catch (error) {
            // error captured by showAlert
            showAlert("Protocol Failed", (error instanceof Error ? error.message : "Internal Server Error"), "danger");
        } finally { setIsSaving(false); }
    };

    const handleDeleteAccount = async (id: string, name: string) => {
        const acc = accounts.find(a => a.id === id);
        if (acc && acc.balance !== 0) {
            showAlert("Protocol Violation", "Cannot delete account with active balance. Transfer funds first.", "danger");
            return;
        }
        confirmAction("Account Deletion", `Confirm Deletion of ${name}?`, async () => {
            setIsSaving(true);
            try {
                if (isSqliteLocalEnabled) {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();

                    await sqliteService.run('DELETE FROM financeaccounts WHERE id = ?', [id]);
                    
                    refreshAll(activeBranchId, businessId, isFirebaseLegacy);
                    setIsAccountModalOpen(false);
                    setIsSaving(false);
                    return;
                }

                if (isMongoLocalEnabled) {
                    const getTargetIp = () => {
                        if (!mongoIp) return '127.0.0.1';
                        const host = window.location.hostname;
                        const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1';
                        return isLocal ? '127.0.0.1' : mongoIp;
                    };
                    const getLocalUrl = () => {
                        const ip = getTargetIp();
                        return `http://${ip}:3001`;
                    };
                    const baseUrl = localServerUrl || getLocalUrl();
                    await fetch(`${baseUrl}/api/finance_accounts/${id}`, {
                        method: 'DELETE'
                    });
                    refreshAll(activeBranchId, businessId, isFirebaseLegacy);
                    setIsAccountModalOpen(false);
                    setIsSaving(false);
                    return;
                }

                await runTransaction(db, async (txn) => { txn.delete(doc(db, 'finance_accounts', id)); });
                setIsAccountModalOpen(false);
            } catch (error) {
                // error captured by showAlert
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

                    {/* Filter Dropdown */}
                    <div className="relative" ref={dropdownRef}>
                        <button
                            onClick={() => setIsLedgerFilterOpen(!isLedgerFilterOpen)}
                            className={`px-4 py-3 bg-surface-light border border-border-subtle rounded-2xl shadow-xl flex items-center gap-3 transition-all hover:border-primary/50 group cursor-pointer ${isLedgerFilterOpen ? 'border-primary ring-4 ring-primary/5' : ''}`}
                        >
                            <Filter size={14} className={isLedgerFilterOpen ? 'text-primary' : 'text-text-muted group-hover:text-primary'} />
                            <span className="text-[10px] font-black uppercase tracking-widest text-text-main italic">Audit Controls</span>
                        </button>

                        {isLedgerFilterOpen && (
                            <div className="absolute right-0 top-full mt-4 w-80 bg-surface border border-border-subtle rounded-3xl shadow-2xl overflow-hidden z-[350] animate-in fade-in zoom-in-95 duration-200">
                                <div className="p-6 border-b border-border-subtle bg-surface-light/30 flex items-center justify-between font-black uppercase tracking-widest italic">
                                    <div className="flex items-center gap-2">
                                        <Filter size={14} className="text-primary" />
                                        <span className="text-[10px] text-text-main">Audit Filters</span>
                                    </div>
                                    <button onClick={() => setIsLedgerFilterOpen(false)} className="text-text-muted hover:text-text-main transition-colors cursor-pointer"><X size={16} /></button>
                                </div>

                                <div className="p-6 space-y-6">
                                    {/* System Context */}
                                    <div className="p-4 bg-surface-dark border border-border-subtle rounded-2xl space-y-3">
                                        <div className="flex justify-between items-center">
                                            <span className="text-[8px] font-black text-text-muted uppercase tracking-widest opacity-60">Active Session</span>
                                            <span className="text-[10px] font-black text-primary italic">{businessDate}</span>
                                        </div>
                                    </div>

                                    {/* Inventory Protocol Selection */}
                                    <div className="space-y-3 pb-2 border-b border-border-subtle/50">
                                        <label className="text-[8px] font-black text-text-muted uppercase tracking-widest block pl-1 italic">Inventory Protocol</label>
                                        <div className="flex items-center justify-between p-2 rounded-xl bg-surface-light border border-border-subtle group hover:border-primary/30 transition-all">
                                            <div className="flex items-center gap-3">
                                                <div className="size-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary group-hover:scale-110 transition-transform">
                                                    <RefreshCcw size={14} className={isRealtimeEnabled ? 'animate-spin' : ''} />
                                                </div>
                                                <div>
                                                    <p className="text-[10px] font-black uppercase text-text-main tracking-widest">Real-time Valuation</p>
                                                    <p className="text-[8px] font-bold text-text-muted uppercase">{isRealtimeEnabled ? 'Auto-listening Active' : 'Manual Refresh Mode'}</p>
                                                </div>
                                            </div>
                                            <button
                                                onClick={() => setRealtimeEnabled(!isRealtimeEnabled)}
                                                className={`relative inline-flex h-5 w-10 items-center rounded-full transition-all duration-300 focus:outline-none cursor-pointer ${isRealtimeEnabled ? 'bg-primary' : 'bg-surface-lighter'}`}
                                            >
                                                <span className={`inline-block h-3 w-3 transform rounded-full bg-white transition-all duration-300 shadow-lg ${isRealtimeEnabled ? 'translate-x-6' : 'translate-x-1'}`} />
                                            </button>
                                        </div>
                                        <button
                                            onClick={() => refreshAll(activeBranchId, businessId, isFirebaseLegacy)}
                                            disabled={financeLoading}
                                            className="w-full mt-2 py-2 bg-surface-dark border border-border-subtle rounded-lg text-[8px] font-black uppercase tracking-widest text-text-main hover:border-primary/50 flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-50"
                                            title="Sync all finance records (Vouchers, Accounts)"
                                        >
                                            <RefreshCcw size={10} className={financeLoading ? 'animate-spin' : ''} />
                                            Sync Finance Data
                                        </button>
                                    </div>

                                    {/* Date Scope */}
                                    <div className="space-y-3">
                                        <label className="text-[8px] font-black text-text-muted uppercase tracking-widest block pl-1">Date Scope</label>
                                        <div className="flex bg-surface-light border border-border-subtle rounded-xl p-0.5">
                                            {(['single', 'range'] as const).map(m => (
                                                <button
                                                    key={m}
                                                    onClick={() => setFilterMode(m)}
                                                    className={`flex-1 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all ${filterMode === m ? 'bg-primary text-black shadow-lg' : 'text-text-muted hover:text-text-main cursor-pointer'}`}
                                                >
                                                    {m}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Protocol Period */}
                                    <div className="space-y-3">
                                        <label className="text-[8px] font-black text-text-muted uppercase tracking-widest block pl-1">Protocol Period</label>
                                        <div className="space-y-2">
                                            <div className="relative group">
                                                <Calendar size={12} className="absolute left-3 top-1/2 -translate-y-1/2 text-primary group-hover:scale-110 transition-transform" />
                                                <input type="date" value={dateRange.start} onChange={(e) => setDateRange(prev => ({ ...prev, start: e.target.value }))} className="bg-surface-light border border-border-subtle rounded-xl pl-8 pr-3 py-2.5 text-[9px] font-black uppercase tracking-widest text-text-main focus:border-primary outline-none transition-all w-full cursor-pointer" />
                                            </div>
                                            {filterMode === 'range' && (
                                                <div className="relative group">
                                                    <Calendar size={12} className="absolute left-3 top-1/2 -translate-y-1/2 text-primary group-hover:scale-110 transition-transform" />
                                                    <input type="date" value={dateRange.end} onChange={(e) => setDateRange(prev => ({ ...prev, end: e.target.value }))} className="bg-surface-light border border-border-subtle rounded-xl pl-8 pr-3 py-2.5 text-[9px] font-black uppercase tracking-widest text-text-main focus:border-primary outline-none transition-all w-full cursor-pointer" />
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Transaction Type */}
                                    <div className="space-y-3">
                                        <label className="text-[8px] font-black text-text-muted uppercase tracking-widest block pl-1">Transaction Type</label>
                                        <div className="flex flex-wrap gap-1 bg-surface-light border border-border-subtle rounded-xl p-0.5">
                                            {(['all', 'income', 'expense', 'transfer'] as const).map(f => (
                                                <button
                                                    key={f}
                                                    onClick={() => setTxTypeFilter(f)}
                                                    className={`flex-1 py-1.5 px-2 rounded-lg text-[8px] font-black uppercase tracking-widest transition-all ${txTypeFilter === f ? 'bg-primary text-black shadow-lg' : 'text-text-muted hover:text-text-main cursor-pointer'}`}
                                                >
                                                    {f}
                                                </button>
                                            ))}
                                        </div>
                                    </div>


                                    {/* Reset Action */}
                                    <div className="pt-2">
                                        <button
                                            onClick={() => { setFilterMode('single'); setDateRange({ start: businessDate, end: businessDate }); setTxTypeFilter('all'); setIsLedgerFilterOpen(false); }}
                                            className="w-full py-3 bg-red-500/10 text-red-500 rounded-xl hover:bg-red-500 hover:text-white transition-all border border-red-500/20 text-[9px] font-black uppercase tracking-widest flex items-center justify-center gap-2 cursor-pointer"
                                        >
                                            Clear System Filters
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Verification Banner */}
            {transactions.some(tx => tx.status === 'pending_verification') && (
                <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-yellow-500/20 text-yellow-500 rounded-lg shrink-0">
                            <AlertCircle size={20} />
                        </div>
                        <div>
                            <h3 className="text-[11px] md:text-[12px] font-black uppercase tracking-widest text-yellow-500">Action Required: Verification Pending</h3>
                            <p className="text-[9px] md:text-[10px] text-text-muted mt-0.5 font-bold">There are {transactions.filter(tx => tx.status === 'pending_verification').length} vouchers from POS that require finance verification.</p>
                        </div>
                    </div>
                    <button
                        onClick={() => {
                            setActiveTab('ledger');
                            setTxTypeFilter('all');
                        }}
                        className="w-full sm:w-auto px-6 py-2.5 bg-yellow-500 text-black text-[10px] font-black uppercase tracking-widest rounded-xl hover:bg-yellow-400 transition-colors shadow-lg shadow-yellow-500/20 cursor-pointer"
                    >
                        Review Now
                    </button>
                </div>
            )
            }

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

            {
                storeLoading ? (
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
                                        <div className="flex items-center justify-between group/inv">
                                            <div className="flex-1">
                                                <AssetRow label="Inventory Value" value={inventoryValuation} total={totalAssets} color="bg-primary" />
                                            </div>
                                            {!isRealtimeEnabled && (
                                                <button
                                                    onClick={(e) => { e.stopPropagation(); fetchInventoryValuation(activeBranchId); }}
                                                    disabled={storeLoading}
                                                    className="ml-4 p-2 rounded-lg bg-surface-light border border-border-subtle text-primary hover:bg-primary/20 transition-all cursor-pointer disabled:opacity-50"
                                                    title="Refresh Valuation"
                                                >
                                                    <RefreshCcw size={12} className={storeLoading ? 'animate-spin' : ''} />
                                                </button>
                                            )}
                                        </div>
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
                                                        <p className="text-[7px] font-black text-text-muted uppercase opacity-60 tracking-widest">{tx.businessDate || (tx.date && typeof (tx.date as any).toDate === 'function' ? (tx.date as any).toDate() : new Date((tx.date as any)?.seconds ? (tx.date as any).seconds * 1000 : (tx.date as any))).toLocaleDateString()} • {tx.category}</p>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-4">
                                                    {tx.status === 'pending_verification' && (
                                                        <span className="px-2 py-0.5 rounded flex items-center bg-yellow-500/10 text-yellow-500 text-[8px] font-black uppercase tracking-widest border border-yellow-500/20 whitespace-nowrap">Review</span>
                                                    )}
                                                    {tx.status === 'pending' && (
                                                        <span className="px-2 py-0.5 rounded flex items-center bg-orange-500/10 text-orange-500 text-[8px] font-black uppercase tracking-widest border border-orange-500/20 whitespace-nowrap">Draft</span>
                                                    )}
                                                    <p className={`text-xs font-black italic shadow-inner ${tx.type === 'income' ? 'text-green-500' : tx.type === 'expense' ? 'text-red-500' : 'text-blue-500'} ${tx.status !== 'posted' ? 'opacity-50' : ''}`}>
                                                        {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}{formatValue(tx.amount)}
                                                    </p>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        )}

                        {activeTab === 'accounts' && (
                            <AccountGrid
                                accounts={accounts}
                                onEditAccount={(acc) => {
                                    setEditingAccount(acc);
                                    setNewAccountData({
                                        name: acc.name,
                                        type: acc.type,
                                        category: acc.category,
                                        initialBalance: acc.balance.toString()
                                    });
                                    setIsAccountModalOpen(true);
                                }}
                                onDeleteAccount={handleDeleteAccount}
                                onResetAccountForm={resetAccountForm}
                                setIsAccountModalOpen={setIsAccountModalOpen}
                                onViewHistory={(acc) => {
                                    setHistoryAccount(acc);
                                    setIsHistoryModalOpen(true);
                                }}
                            />
                        )}

                        {activeTab === 'ledger' && (
                            <LedgerTimeline
                                transactions={transactions}
                                searchTerm={searchTerm}
                                setSearchTerm={setSearchTerm}
                                filterMode={filterMode}
                                dateRange={dateRange}
                                txTypeFilter={txTypeFilter}
                                handleEditClick={handleEditClick}
                                generatePDF={generatePDF}
                                onQuickVerify={handleQuickVerify}
                                isSaving={isSaving}
                                isExporting={isExporting} exportTarget={exportTarget} formatValue={formatValue}
                                branches={filteredBranches}
                            />
                        )}

                        {activeTab === 'reports' && (
                            <ReportsView pnlData={pnlData} filterMode={filterMode} dateRange={dateRange} businessDate={businessDate} accountsPayable={accountsPayable} accountsReceivable={accountsReceivable} inventoryValue={inventoryValuation} staffWallets={staffWallets} formatValue={formatValue} />
                        )}
                    </>
                )
            }

            {/* Modals */}
            <TransactionModal isOpen={isTxModalOpen} onClose={() => { setIsTxModalOpen(false); resetTxForm(); }} txType={txType} editingTx={editingTx} formData={formData} setFormData={setFormData} accounts={accounts} entities={entities} isSaving={isSaving} onSubmit={handleTransaction} generatePDF={generatePDF} onDelete={handleDeleteTransaction} formatValue={formatValue} branches={filteredBranches} />
            <AccountModal isOpen={isAccountModalOpen} onClose={() => { setIsAccountModalOpen(false); resetAccountForm(); }} editingAccount={editingAccount} newAccountData={newAccountData} setNewAccountData={setNewAccountData} isSaving={isSaving} onSubmit={handleCreateAccount} />

            <AccountHistoryModal
                isOpen={isHistoryModalOpen}
                onClose={() => {
                    setIsHistoryModalOpen(false);
                    setHistoryAccount(null);
                }}
                account={historyAccount}
                transactions={transactions}
                onViewVoucher={(tx) => {
                    handleEditClick(tx);
                }}
                onDownloadPDF={generatePDF}
                onDownloadStatement={handleDownloadStatement}
                isExporting={isExporting}
                isSaving={isSaving}
                brandName={branding.restaurantName}
                exportTargetId={exportTarget?.id}
            />

            {/* Global Confirmation Modal */}
            {
                confirmConfig.isOpen && (
                    <div className="fixed inset-0 z-[400] flex items-center justify-center p-6 text-white">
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
                                        <button onClick={() => { if (confirmConfig.onConfirm) confirmConfig.onConfirm(); setConfirmConfig(prev => ({ ...prev, isOpen: false })); }} className={`flex-1 py-3.5 rounded-xl text-[9px] font-black uppercase tracking-widest text-black transition-all cursor-pointer hover:scale-[1.02] active:scale-95 ${confirmConfig.type === 'danger' ? 'bg-red-500' : confirmConfig.type === 'warning' ? 'bg-yellow-500' : 'bg-blue-500'}`}>
                                            {confirmConfig.type === 'info' ? 'Verify' : 'Remove Voucher'}
                                        </button>
                                    </>
                                ) : (
                                    <button onClick={() => setConfirmConfig(prev => ({ ...prev, isOpen: false }))} className={`w-full py-4 rounded-xl text-[9px] font-black uppercase tracking-[0.3em] text-black transition-all cursor-pointer ${confirmConfig.type === 'danger' ? 'bg-red-500' : confirmConfig.type === 'warning' ? 'bg-yellow-500' : 'bg-blue-500'}`}>Acknowledge</button>
                                )}
                            </div>
                        </div>
                    </div>
                )
            }
        </div >
    );
}
