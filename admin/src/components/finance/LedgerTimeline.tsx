import {
    Search, AlertCircle,
    Download, Landmark, CheckCircle2, Globe, Store, Server
} from 'lucide-react';
import type { FinanceTransaction } from '../../types/finance';
import { useLocalServerStore } from '../../store/useLocalServerStore';

interface LedgerTimelineProps {
    transactions: FinanceTransaction[];
    searchTerm: string;
    setSearchTerm: (val: string) => void;
    filterMode: 'single' | 'range';
    dateRange: { start: string, end: string };
    txTypeFilter: 'all' | 'income' | 'expense' | 'transfer';
    handleEditClick: (tx: FinanceTransaction) => void;
    generatePDF: (tx: FinanceTransaction) => void;
    onQuickVerify: (tx: FinanceTransaction) => void;
    isSaving: boolean;
    isExporting: boolean;
    exportTarget: FinanceTransaction | null;
    formatValue: (val: number) => string;
    branches: any[];
}

export default function LedgerTimeline({
    transactions,
    searchTerm,
    setSearchTerm,
    filterMode,
    dateRange,
    txTypeFilter,
    handleEditClick,
    generatePDF,
    onQuickVerify,
    isSaving,
    isExporting,
    exportTarget,
    formatValue,
    branches
}: LedgerTimelineProps) {
    const { isMongoLocalEnabled } = useLocalServerStore();

    const filteredTransactions = transactions.filter(tx => {
        const matchesSearch =
            (tx.voucherNo?.toLowerCase() || '').includes(searchTerm.toLowerCase()) ||
            (tx.description?.toLowerCase() || '').includes(searchTerm.toLowerCase()) ||
            (tx.entityName?.toLowerCase() || '').includes(searchTerm.toLowerCase());

        const txDate = tx.businessDate || (tx.date as any)?.toDate?.().toISOString().split('T')[0];
        const matchesDate = filterMode === 'single'
            ? txDate === dateRange.start
            : (txDate >= dateRange.start && txDate <= dateRange.end);

        const matchesType = txTypeFilter === 'all' || tx.type === txTypeFilter;

        return matchesSearch && matchesDate && matchesType;
    });


    return (
        <div className="bg-surface border border-border-subtle rounded-3xl md:rounded-[2.5rem] shadow-2xl overflow-hidden animate-in fade-in slide-in-from-bottom-8 duration-700">
            <div className="p-5 md:p-8 border-b border-border-subtle flex flex-col md:flex-row md:items-center justify-between gap-6 bg-surface-light/30">
                <div className="space-y-1">
                    <h2 className="text-xl md:text-2xl font-black text-text-main uppercase tracking-tighter italic">Ledger <span className="text-primary italic">Timeline</span></h2>
                    <p className="text-[8px] md:text-[9px] font-black text-text-muted uppercase tracking-widest opacity-60">Complete audit trail of financial movements</p>
                </div>

                <div className="flex items-center gap-3">
                    <div className="relative group w-full md:w-auto">
                        <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted group-hover:text-primary transition-colors" />
                        <input
                            type="text"
                            placeholder="Search Voucher..."
                            className="bg-surface-dark md:bg-surface border border-border-subtle rounded-2xl pl-12 pr-6 py-3.5 text-[11px] font-black uppercase tracking-widest text-text-main focus:border-primary outline-none transition-all w-full md:w-80 shadow-inner"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>
                </div>
            </div>

            <div className="overflow-auto max-h-[calc(100vh-320px)] custom-scrollbar">
                {/* Desktop View */}
                <table className="w-full border-collapse hidden md:table">
                    <thead className="bg-surface sticky top-0 z-10 shadow-[0_1px_0_rgba(255,255,255,0.05)]">
                        <tr>
                            <th className="px-6 py-4 text-left text-[9px] font-black text-text-muted uppercase tracking-widest border-b border-border-subtle bg-surface">Voucher</th>
                            <th className="px-6 py-4 text-left text-[9px] font-black text-text-muted uppercase tracking-widest border-b border-border-subtle bg-surface">Date</th>
                            <th className="px-6 py-4 text-left text-[9px] font-black text-text-muted uppercase tracking-widest border-b border-border-subtle bg-surface">Entity / Head</th>
                            <th className="px-6 py-4 text-left text-[9px] font-black text-text-muted uppercase tracking-widest border-b border-border-subtle bg-surface">Type</th>
                            <th className="px-6 py-4 text-right text-[9px] font-black text-text-muted uppercase tracking-widest border-b border-border-subtle bg-surface">Amount</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle/30">
                        {filteredTransactions.map(tx => (
                            <tr key={tx.id} onClick={() => handleEditClick(tx)} className="hover:bg-primary/[0.02] transition-colors group cursor-pointer">
                                <td className="px-6 py-4">
                                    <div className="flex items-center gap-2">
                                        <span className="px-3 py-1.5 bg-surface-light border border-border-subtle rounded-lg text-[9px] font-black text-primary tracking-widest">{tx.voucherNo}</span>
                                        {isMongoLocalEnabled && (
                                            <span
                                                title={tx.isSynced !== false ? 'Synced to Cloud' : 'Sync Pending'}
                                                className={`shrink-0 ${tx.isSynced !== false ? 'text-green-500' : 'text-red-500 animate-pulse'}`}
                                            >
                                                <Server size={10} />
                                            </span>
                                        )}
                                        {tx.status === 'pending' && (
                                            <span className="px-2 py-1 bg-orange-500/5 border border-orange-500/20 text-orange-600 text-[6px] font-black uppercase tracking-tighter rounded-md animate-pulse">Draft</span>
                                        )}
                                        {tx.status === 'pending_verification' && (
                                            <span className="px-2 py-1 bg-yellow-500/5 border border-yellow-500/20 text-yellow-600 text-[6px] font-black uppercase tracking-tighter rounded-md animate-pulse">Review</span>
                                        )}
                                    </div>
                                </td>
                                <td className="px-6 py-4 text-[10px] font-black text-text-muted uppercase">{tx.date?.toDate?.().toLocaleDateString()}</td>
                                <td className="px-6 py-4">
                                    <div className="flex flex-col">
                                        <span className="text-[11px] font-black text-text-main uppercase tracking-tight">{tx.entityName || tx.description || 'General GL'}</span>
                                        <div className="flex items-center gap-2">
                                            <span className="text-[8px] font-black text-text-muted uppercase tracking-widest opacity-40">{tx.category}</span>
                                            {/* Branch Badge */}
                                            <div className="flex items-center gap-1 px-1 py-0.5 bg-surface-dark border border-border-subtle rounded-md">
                                                {tx.branchId === 'all' || tx.branchIds?.includes('all') ? (
                                                    <>
                                                        <Globe size={8} className="text-primary" />
                                                        <span className="text-[7px] font-black text-primary uppercase tracking-tighter">Global</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <Store size={8} className="text-text-muted" />
                                                        <span className="text-[7px] font-black text-text-muted uppercase tracking-tighter truncate max-w-[50px]">
                                                            {branches.find(b => b.id === tx.branchId || tx.branchIds?.[0])?.name || 'Local'}
                                                        </span>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </td>
                                <td className="px-6 py-4">
                                    <span className={`text-[9px] font-black uppercase tracking-widest italic ${tx.type === 'income' ? 'text-green-500' : tx.type === 'expense' ? 'text-red-500' : 'text-blue-500'}`}>{tx.type}</span>
                                </td>
                                <td className="px-6 py-4 text-right">
                                    <div className="flex items-center justify-end gap-3">
                                        <span className={`text-[11px] font-black italic ${tx.type === 'income' ? 'text-green-500 font-black scale-110' : tx.type === 'expense' ? 'text-red-500' : 'text-blue-500'}`}>{formatValue(tx.amount)}</span>
                                        <div
                                            onClick={(e) => { e.stopPropagation(); generatePDF(tx); }}
                                            className="p-2 rounded-lg bg-surface-light border border-border-subtle text-text-muted hover:text-blue-500 transition-all cursor-pointer hover:scale-110"
                                            title="Download PDF"
                                        >
                                            {isExporting && exportTarget?.id === tx.id ? <Landmark size={12} className="animate-spin" /> : <Download size={12} />}
                                        </div>

                                        {tx.status === 'pending_verification' && (
                                            <div
                                                onClick={(e) => { e.stopPropagation(); onQuickVerify(tx); }}
                                                className={`p-2 rounded-lg bg-green-500/10 border border-green-500/20 text-green-500 hover:bg-green-500 hover:text-white transition-all cursor-pointer hover:scale-110 ${isSaving ? 'opacity-50 pointer-events-none' : ''}`}
                                                title="Quick Verify"
                                            >
                                                {isSaving ? <Landmark size={12} className="animate-spin" /> : <CheckCircle2 size={12} />}
                                            </div>
                                        )}
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>

                {/* Mobile View */}
                <div className="md:hidden divide-y divide-border-subtle/30">
                    {filteredTransactions.map(tx => (
                        <div key={tx.id} onClick={() => handleEditClick(tx)} className="p-5 active:bg-surface-light transition-all flex flex-col gap-4">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <span className="px-2.5 py-1 bg-surface-dark border border-border-subtle rounded-lg text-[9px] font-black text-primary tracking-widest">#{tx.voucherNo}</span>
                                    {isMongoLocalEnabled && (
                                        <span
                                            title={tx.isSynced !== false ? 'Synced to Cloud' : 'Sync Pending'}
                                            className={`shrink-0 ${tx.isSynced !== false ? 'text-green-500' : 'text-red-500 animate-pulse'}`}
                                        >
                                            <Server size={10} />
                                        </span>
                                    )}
                                    {tx.status !== 'posted' && (
                                        <span className={`px-2 py-0.5 text-[7px] font-black uppercase rounded border ${tx.status === 'pending' ? 'bg-orange-500/10 border-orange-500/20 text-orange-500' : 'bg-yellow-500/10 border-yellow-500/20 text-yellow-500'
                                            }`}>
                                            {tx.status === 'pending' ? 'Draft' : 'Review'}
                                        </span>
                                    )}
                                </div>
                                <span className="text-[8px] font-black text-text-muted uppercase opacity-40 tracking-widest">{tx.date?.toDate?.().toLocaleDateString()}</span>
                            </div>

                            <div className="flex items-start justify-between gap-4">
                                <div className="min-w-0">
                                    <h4 className="text-[12px] font-black text-text-main uppercase tracking-tight truncate">{tx.entityName || tx.description || 'General GL'}</h4>
                                    <p className="text-[9px] font-bold text-text-muted uppercase tracking-widest mt-1">{tx.category} • <span className={tx.type === 'income' ? 'text-green-500' : tx.type === 'expense' ? 'text-red-500' : 'text-blue-500'}>{tx.type}</span></p>
                                </div>
                                <div className="text-right">
                                    <p className={`text-[15px] font-black italic italic-tracking-tight ${tx.type === 'income' ? 'text-green-500' : tx.type === 'expense' ? 'text-red-500' : 'text-blue-500'}`}>
                                        {formatValue(tx.amount)}
                                    </p>
                                </div>
                            </div>

                            <div className="flex items-center justify-end gap-2 pt-1">
                                <button
                                    onClick={(e) => { e.stopPropagation(); generatePDF(tx); }}
                                    className="flex-1 py-3 rounded-xl bg-surface-dark border border-border-subtle text-text-muted flex items-center justify-center gap-2 text-[9px] font-black uppercase tracking-widest active:scale-95 transition-all"
                                >
                                    {isExporting && exportTarget?.id === tx.id ? <Landmark size={14} className="animate-spin" /> : <Download size={14} />}
                                    PDF
                                </button>
                                {tx.status === 'pending_verification' && (
                                    <button
                                        onClick={(e) => { e.stopPropagation(); onQuickVerify(tx); }}
                                        disabled={isSaving}
                                        className="flex-[1.5] py-3 rounded-xl bg-green-500 text-black flex items-center justify-center gap-2 text-[9px] font-black uppercase tracking-widest active:scale-95 transition-all"
                                    >
                                        {isSaving ? <Landmark size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                                        Verify
                                    </button>
                                )}
                            </div>
                        </div>
                    ))}
                </div>

                {filteredTransactions.length === 0 && (
                    <div className="py-20 text-center space-y-4">
                        <div className="size-20 bg-surface-light border border-border-subtle rounded-3xl mx-auto flex items-center justify-center text-text-muted opacity-20">
                            <AlertCircle size={40} />
                        </div>
                        <p className="text-[10px] font-black text-text-muted uppercase tracking-[0.3em]">No entries detected in this protocol scope</p>
                    </div>
                )}
            </div>
        </div>
    );
}
