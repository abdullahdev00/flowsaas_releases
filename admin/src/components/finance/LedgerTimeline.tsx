import type { Dispatch, SetStateAction } from 'react';
import {
    History, Search, Calendar,
    Download, Edit3, Landmark,
    ChevronDown, ChevronUp
} from 'lucide-react';
import type { FinanceTransaction } from '../../types/finance';

interface LedgerTimelineProps {
    transactions: FinanceTransaction[];
    businessDate: string;
    searchTerm: string;
    setSearchTerm: (val: string) => void;
    filterMode: 'single' | 'range';
    setFilterMode: (val: 'single' | 'range') => void;
    dateRange: { start: string, end: string };
    setDateRange: Dispatch<SetStateAction<{ start: string, end: string }>>;
    txTypeFilter: 'all' | 'income' | 'expense' | 'transfer';
    setTxTypeFilter: (val: 'all' | 'income' | 'expense' | 'transfer') => void;
    isLedgerFilterOpen: boolean;
    setIsLedgerFilterOpen: (val: boolean) => void;
    handleEditClick: (tx: FinanceTransaction) => void;
    generatePDF: (tx: FinanceTransaction) => void;
    isExporting: boolean;
    exportTarget: FinanceTransaction | null;
    formatValue: (val: number) => string;
}

export default function LedgerTimeline({
    transactions,
    businessDate,
    searchTerm,
    setSearchTerm,
    filterMode,
    setFilterMode,
    dateRange,
    setDateRange,
    txTypeFilter,
    setTxTypeFilter,
    isLedgerFilterOpen,
    setIsLedgerFilterOpen,
    handleEditClick,
    generatePDF,
    isExporting,
    exportTarget,
    formatValue
}: LedgerTimelineProps) {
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
        <div className="bg-surface border border-border-subtle rounded-[2.5rem] shadow-2xl overflow-hidden animate-in fade-in slide-in-from-bottom-8 duration-700">
            <div className="p-8 border-b border-border-subtle flex flex-wrap items-center justify-between gap-6 bg-surface-light/30">
                <div className="space-y-1">
                    <h2 className="text-2xl font-black text-text-main uppercase tracking-tighter italic">Ledger <span className="text-primary italic">Timeline</span></h2>
                    <p className="text-[9px] font-black text-text-muted uppercase tracking-widest opacity-60">Complete audit trail of financial movements</p>
                </div>

                <div className="flex items-center gap-3">
                    <div className="relative group">
                        <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted group-hover:text-primary transition-colors" />
                        <input
                            type="text"
                            placeholder="Search Voucher, Description..."
                            className="bg-surface border border-border-subtle rounded-2xl pl-12 pr-6 py-3.5 text-[11px] font-black uppercase tracking-widest text-text-main focus:border-primary outline-none transition-all w-full md:w-80 shadow-inner"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>
                    <button
                        onClick={() => setIsLedgerFilterOpen(!isLedgerFilterOpen)}
                        className={`size-12 rounded-2xl flex items-center justify-center transition-all border ${isLedgerFilterOpen ? 'bg-text-main text-white border-text-main' : 'bg-surface border-border-subtle text-text-muted hover:border-primary hover:text-primary'}`}
                    >
                        {isLedgerFilterOpen ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                    </button>
                </div>
            </div>

            <div className="p-8">
                {isLedgerFilterOpen && (
                    <div className="mb-8 p-8 bg-surface-light/50 border border-border-subtle rounded-3xl grid grid-cols-1 md:grid-cols-3 gap-8 animate-in slide-in-from-top-4 duration-300">
                        <div className="space-y-3">
                            <label className="text-[8px] font-black text-text-muted uppercase tracking-widest block pl-1">Date Scope</label>
                            <div className="flex bg-surface-light border border-border-subtle rounded-xl p-0.5">
                                <button
                                    onClick={() => setFilterMode('single')}
                                    className={`flex-1 py-2 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all ${filterMode === 'single' ? 'bg-text-main text-white shadow-lg' : 'text-text-muted hover:text-text-main'}`}
                                >
                                    Single
                                </button>
                                <button
                                    onClick={() => setFilterMode('range')}
                                    className={`flex-1 py-2 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all ${filterMode === 'range' ? 'bg-text-main text-white shadow-lg' : 'text-text-muted hover:text-text-main'}`}
                                >
                                    Range
                                </button>
                            </div>
                        </div>

                        <div className="space-y-3">
                            <label className="text-[8px] font-black text-text-muted uppercase tracking-widest block pl-1">Protocol Period</label>
                            <div className="flex items-center gap-2">
                                <div className="relative group flex-1">
                                    <Calendar size={12} className="absolute left-3 top-1/2 -translate-y-1/2 text-primary group-hover:scale-110 transition-transform" />
                                    <input type="date" value={dateRange.start} onChange={(e) => setDateRange(prev => ({ ...prev, start: e.target.value }))} className="bg-surface-light border border-border-subtle rounded-xl pl-8 pr-3 py-3 text-[9px] font-black uppercase tracking-widest text-text-main focus:border-primary outline-none transition-all w-full cursor-pointer" />
                                </div>
                                {filterMode === 'range' && (
                                    <>
                                        <div className="w-2 h-[1px] bg-border-subtle" />
                                        <div className="relative group flex-1">
                                            <Calendar size={12} className="absolute left-3 top-1/2 -translate-y-1/2 text-primary group-hover:scale-110 transition-transform" />
                                            <input type="date" value={dateRange.end} onChange={(e) => setDateRange(prev => ({ ...prev, end: e.target.value }))} className="bg-surface-light border border-border-subtle rounded-xl pl-8 pr-3 py-3 text-[9px] font-black uppercase tracking-widest text-text-main focus:border-primary outline-none transition-all w-full cursor-pointer" />
                                        </div>
                                    </>
                                )}
                            </div>
                        </div>

                        <div className="space-y-3">
                            <label className="text-[8px] font-black text-text-muted uppercase tracking-widest block pl-1">Transaction Type</label>
                            <div className="flex bg-surface-light border border-border-subtle rounded-xl p-0.5">
                                {(['all', 'income', 'expense', 'transfer'] as const).map(f => (
                                    <button
                                        key={f}
                                        onClick={() => setTxTypeFilter(f)}
                                        className={`px-4 py-2 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all ${txTypeFilter === f ? 'bg-text-main text-white shadow-lg' : 'text-text-muted hover:text-text-main'}`}
                                    >
                                        {f}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="ml-auto pt-6 col-span-full">
                            <button
                                onClick={() => { setFilterMode('single'); setDateRange({ start: businessDate, end: businessDate }); setTxTypeFilter('all'); }}
                                className="px-6 py-3 bg-red-500/10 text-red-500 rounded-xl hover:bg-red-500 hover:text-white transition-all border border-red-500/20 text-[9px] font-black uppercase tracking-widest flex items-center gap-2 cursor-pointer"
                            >
                                <History size={14} /> Reset Filters
                            </button>
                        </div>
                    </div>
                )}

                <div className="overflow-x-auto no-scrollbar">
                    <table className="w-full">
                        <thead className="bg-dark/20 sticky top-0 z-10 backdrop-blur-md">
                            <tr>
                                <th className="px-6 py-4 text-left text-[9px] font-black text-text-muted uppercase tracking-widest border-b border-border-subtle">Voucher</th>
                                <th className="px-6 py-4 text-left text-[9px] font-black text-text-muted uppercase tracking-widest border-b border-border-subtle">Date</th>
                                <th className="px-6 py-4 text-left text-[9px] font-black text-text-muted uppercase tracking-widest border-b border-border-subtle">Entity / Head</th>
                                <th className="px-6 py-4 text-left text-[9px] font-black text-text-muted uppercase tracking-widest border-b border-border-subtle">Type</th>
                                <th className="px-6 py-4 text-right text-[9px] font-black text-text-muted uppercase tracking-widest border-b border-border-subtle">Amount</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border-subtle/30">
                            {filteredTransactions.map(tx => (
                                <tr key={tx.id} onClick={() => handleEditClick(tx)} className="hover:bg-primary/[0.02] transition-colors group cursor-pointer">
                                    <td className="px-6 py-4">
                                        <div className="flex items-center gap-2">
                                            <span className="px-3 py-1.5 bg-surface-light border border-border-subtle rounded-lg text-[9px] font-black text-primary tracking-widest">{tx.voucherNo}</span>
                                            {tx.status === 'pending' && (
                                                <span className="px-2 py-1 bg-yellow-500/5 border border-yellow-500/20 text-yellow-600 text-[6px] font-black uppercase tracking-tighter rounded-md animate-pulse">Pending</span>
                                            )}
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-[10px] font-black text-text-muted uppercase">{tx.date?.toDate().toLocaleDateString()}</td>
                                    <td className="px-6 py-4">
                                        <div className="flex flex-col">
                                            <span className="text-[11px] font-black text-text-main uppercase tracking-tight">{tx.entityName || tx.description || 'General GL'}</span>
                                            <span className="text-[8px] font-black text-text-muted uppercase tracking-widest opacity-40">{tx.category}</span>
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
                                                className="p-2 rounded-lg bg-surface-light border border-border-subtle text-text-muted hover:text-blue-500 transition-all opacity-0 group-hover:opacity-100 cursor-pointer hover:scale-110"
                                                title="Download PDF"
                                            >
                                                {isExporting && exportTarget?.id === tx.id ? <Landmark size={12} className="animate-spin" /> : <Download size={12} />}
                                            </div>
                                            <div className="p-2 rounded-lg bg-surface-light border border-border-subtle text-text-muted group-hover:text-primary transition-all opacity-0 group-hover:opacity-100 cursor-pointer hover:scale-110">
                                                <Edit3 size={12} />
                                            </div>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    {filteredTransactions.length === 0 && (
                        <div className="py-20 text-center space-y-4">
                            <div className="size-20 bg-surface-light border border-border-subtle rounded-3xl mx-auto flex items-center justify-center text-text-muted opacity-20">
                                <History size={40} />
                            </div>
                            <p className="text-[10px] font-black text-text-muted uppercase tracking-[0.3em]">No entries detected in this protocol scope</p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
