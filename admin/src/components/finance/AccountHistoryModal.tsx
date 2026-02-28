import type { FC } from "react";
import { useMemo } from "react";
import { format } from "date-fns";
import { Download, X, CheckCircle2, ArrowUpRight, ArrowDownLeft, ArrowRightLeft, Landmark, Wallet, Filter } from "lucide-react";
import type { FinanceAccount, FinanceTransaction } from "../../types/finance";

interface AccountHistoryModalProps {
    isOpen: boolean;
    onClose: () => void;
    account: FinanceAccount | null;
    transactions: FinanceTransaction[];
    onViewVoucher: (tx: FinanceTransaction) => void;
    onDownloadPDF: (tx: FinanceTransaction) => void;
    onDownloadStatement?: (account: FinanceAccount, txs: FinanceTransaction[]) => void;
    isExporting: boolean;
    isSaving: boolean;
    exportTargetId?: string;
    brandName?: string;
}

const AccountHistoryModal: FC<AccountHistoryModalProps> = ({
    isOpen,
    onClose,
    account,
    transactions,
    onViewVoucher,
    onDownloadPDF,
    onDownloadStatement,
    isExporting,
    isSaving,
    exportTargetId,
    brandName
}) => {
    const filteredTransactions = useMemo(() => {
        if (!account) return [];
        return transactions.filter(tx =>
            tx.fromAccountId === account.id || tx.toAccountId === account.id
        ).sort((a, b) => {
            const dateA = a.date?.toDate?.() || new Date((a.date as any).seconds * 1000);
            const dateB = b.date?.toDate?.() || new Date((b.date as any).seconds * 1000);
            return dateB.getTime() - dateA.getTime();
        });
    }, [account, transactions]);

    const stats = useMemo(() => {
        if (!account) return { inflow: 0, outflow: 0 };
        return filteredTransactions.reduce((acc, tx) => {
            if (tx.type === 'transfer') {
                if (tx.toAccountId === account.id) acc.inflow += tx.amount;
                if (tx.fromAccountId === account.id) acc.outflow += tx.amount;
            } else if (tx.type === 'income') {
                acc.inflow += tx.amount;
            } else {
                acc.outflow += tx.amount;
            }
            return acc;
        }, { inflow: 0, outflow: 0 });
    }, [account, filteredTransactions]);

    if (!isOpen || !account) return null;

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-dark/95 backdrop-blur-md animate-in fade-in duration-300" onClick={onClose}></div>

            <div className="relative w-full max-w-4xl bg-surface border border-border-subtle rounded-3xl shadow-2xl overflow-hidden flex flex-col h-[85vh] animate-in zoom-in-95 duration-300">
                {/* Compact Header */}
                <div className="px-4 py-3 md:px-6 md:py-4 border-b border-border-subtle bg-surface-light/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0">
                    <div className="flex items-center gap-3">
                        <div className={`size-8 md:size-10 rounded-lg flex items-center justify-center ${account.type === 'bank' ? 'bg-blue-500/10 text-blue-500' : 'bg-green-500/10 text-green-500'}`}>
                            {account.type === 'bank' ? <Landmark size={20} /> : <Wallet size={20} />}
                        </div>
                        <div>
                            <h2 className="text-[12px] md:text-sm font-black text-text-main uppercase tracking-tight">{account.name} History</h2>
                            <p className="text-[8px] md:text-[9px] font-bold text-text-muted uppercase tracking-widest opacity-60 italic">{account.category}</p>
                        </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3">
                        <div className="px-3 py-1.5 bg-surface-light rounded-xl border border-border-subtle flex-1 sm:flex-initial text-center sm:text-left">
                            <span className="text-[7px] md:text-[8px] font-black uppercase text-text-muted tracking-widest mr-2">Balance:</span>
                            <span className={`text-[11px] md:text-xs font-black italic ${account.balance < 0 ? 'text-red-500' : 'text-primary'}`}>
                                {account.balance.toLocaleString()}
                            </span>
                        </div>
                        <button onClick={onClose} className="size-8 md:size-10 rounded-lg border border-border-subtle flex items-center justify-center text-text-muted hover:text-text-main hover:bg-surface-light transition-all cursor-pointer">
                            <X size={18} />
                        </button>
                    </div>
                </div>

                {/* Performance Strip */}
                <div className="px-4 py-3 md:px-6 bg-dark/40 border-b border-border-subtle flex flex-wrap items-center gap-4 md:gap-8 shrink-0">
                    <div className="flex items-center gap-2">
                        <div className="size-5 md:size-6 bg-green-500/10 text-green-500 rounded-md flex items-center justify-center"><ArrowDownLeft size={12} /></div>
                        <p className="text-[9px] md:text-[10px] font-black text-text-muted uppercase tracking-wider italic">In: <span className="text-green-500 ml-1">{stats.inflow.toLocaleString()}</span></p>
                    </div>
                    <div className="flex items-center gap-2">
                        <div className="size-5 md:size-6 bg-red-500/10 text-red-500 rounded-md flex items-center justify-center"><ArrowUpRight size={12} /></div>
                        <p className="text-[9px] md:text-[10px] font-black text-text-muted uppercase tracking-wider italic">Out: <span className="text-red-500 ml-1">{stats.outflow.toLocaleString()}</span></p>
                    </div>
                    <div className="w-full sm:w-auto mt-2 sm:mt-0 sm:ml-auto">
                        <button
                            onClick={() => account && filteredTransactions.length > 0 && onDownloadStatement?.(account, filteredTransactions)}
                            className="w-full sm:w-auto px-4 py-2.5 bg-primary text-black rounded-xl text-[9px] font-black uppercase tracking-widest hover:scale-105 active:scale-95 transition-all flex items-center justify-center cursor-pointer shadow-lg shadow-primary/10"
                        >
                            <Download size={14} className="mr-2" /> Download Statement
                        </button>
                    </div>
                </div>

                {/* Sleek Content */}
                <div className="flex-1 overflow-y-auto p-4 custom-scrollbar bg-surface">
                    {filteredTransactions.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center opacity-40">
                            <Filter size={32} className="mb-2" />
                            <p className="text-[10px] font-black uppercase tracking-widest text-center">Protocol Log is Empty</p>
                        </div>
                    ) : (
                        <div className="grid gap-1">
                            {filteredTransactions.map((tx, idx) => {
                                const isTransfer = tx.type === 'transfer';
                                const isInflow = tx.toAccountId === account.id;

                                return (
                                    <div
                                        key={tx.id}
                                        onClick={() => onViewVoucher(tx)}
                                        className="group flex items-center gap-4 p-2.5 rounded-xl hover:bg-surface-light/50 border border-transparent hover:border-border-subtle transition-all animate-in slide-in-from-bottom-2 duration-300 cursor-pointer"
                                        style={{ animationDelay: `${idx * 30}ms` }}
                                    >
                                        <div className={`size-9 rounded-lg flex items-center justify-center shrink-0 ${isTransfer ? 'bg-blue-500/10 text-blue-500' :
                                            tx.type === 'income' ? 'bg-green-500/10 text-green-500' :
                                                'bg-red-500/10 text-red-500'
                                            }`}>
                                            {isTransfer ? <ArrowRightLeft size={16} /> : tx.type === 'income' ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
                                        </div>

                                        <div className="flex-1 min-w-0">
                                            <div className="flex flex-col gap-1 items-start">
                                                <div className="flex items-center gap-2">
                                                    <span className="text-[8px] font-black text-text-muted uppercase bg-surface-dark px-1.5 py-0.5 rounded border border-border-subtle">#{tx.voucherNo}</span>
                                                    {tx.status === 'pending' && (
                                                        <span className="px-1.5 py-0.5 bg-orange-500/10 text-orange-500 text-[6px] font-black uppercase tracking-widest border border-orange-500/20 rounded">Draft</span>
                                                    )}
                                                    {tx.status === 'pending_verification' && (
                                                        <span className="px-1.5 py-0.5 bg-yellow-500/10 text-yellow-500 text-[6px] font-black uppercase tracking-widest border border-yellow-500/20 rounded">Review</span>
                                                    )}
                                                </div>
                                                <h4 className="text-[11px] font-black text-text-main uppercase tracking-tight truncate line-clamp-1">{tx.entityName || tx.description || tx.category}</h4>
                                            </div>
                                            <p className="text-[8px] font-bold text-text-muted uppercase tracking-widest opacity-50 mt-0.5">
                                                {tx.date?.toDate?.() ? format(tx.date.toDate(), 'dd MMM • hh:mm a') : 'Unknown'} — {tx.category}
                                            </p>
                                        </div>

                                        <div className="text-right px-4">
                                            <p className={`text-[13px] font-black tracking-tighter italic ${isTransfer
                                                ? (isInflow ? 'text-green-500' : 'text-red-500')
                                                : (tx.type === 'income' ? 'text-green-500' : 'text-red-500')
                                                }`}>
                                                {isTransfer
                                                    ? (isInflow ? '+' : '-')
                                                    : (tx.type === 'income' ? '+' : '-')}
                                                {tx.amount.toLocaleString()}
                                            </p>
                                        </div>

                                        <div className="flex items-center gap-2">
                                            {tx.status === 'pending_verification' && (
                                                <button
                                                    onClick={(e) => { e.stopPropagation(); onViewVoucher(tx); }}
                                                    disabled={isSaving}
                                                    className={`px-3 py-1.5 rounded-lg bg-green-500/10 border border-green-500/20 flex items-center justify-center text-green-500 hover:bg-green-500 hover:text-white transition-all cursor-pointer shadow-md ${isSaving ? 'opacity-50 cursor-not-allowed' : ''}`}
                                                    title="Verify Voucher"
                                                >
                                                    {isSaving ? <Landmark size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                                                </button>
                                            )}
                                            <button
                                                onClick={(e) => { e.stopPropagation(); onDownloadPDF(tx); }}
                                                className={`px-3 py-1.5 rounded-lg bg-surface border border-border-subtle flex items-center justify-center transition-all cursor-pointer shadow-md hover:bg-surface-light ${isExporting && exportTargetId === tx.id ? 'animate-pulse text-primary' : 'text-text-muted hover:text-primary'
                                                    }`}
                                                title="Download PDF"
                                            >
                                                <Download size={14} />
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Protocol Info Footer */}
                <div className="px-6 py-2 border-t border-border-subtle bg-surface-light/20 flex items-center justify-between shrink-0">
                    <p className="text-[7px] font-black text-text-muted uppercase tracking-[0.3em]">{brandName || 'End of Secured Protocol Log'}</p>
                    <p className="text-[7px] font-black text-text-muted uppercase tracking-[0.3em]">System Time: {format(new Date(), 'HH:mm:ss')}</p>
                </div>
            </div>
        </div>
    );
};

export default AccountHistoryModal;
