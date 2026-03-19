import { type FC } from 'react';
import { X, DollarSign, CreditCard, BookOpen, Check, Building2 } from 'lucide-react';
import type { Customer } from './types';
import type { FinanceAccount } from '../../types/finance';

interface PartialPaymentModalProps {
    isOpen: boolean;
    onClose: () => void;
    total: number;
    partialAmounts: { cash: number, card: number, ledger: number };
    setPartialAmounts: (val: { cash: number, card: number, ledger: number }) => void;
    selectedCustomer: Customer | null;
    stationConfig?: any;
    onConfirm: () => void;
    financeAccounts: FinanceAccount[];
    onlineAccountId: string;
    setOnlineAccountId: (id: string) => void;
    canProcessOnlinePayments?: boolean;
}

const PartialPaymentModal: FC<PartialPaymentModalProps> = ({
    isOpen,
    onClose,
    total,
    partialAmounts,
    setPartialAmounts,
    selectedCustomer,
    stationConfig,
    onConfirm,
    financeAccounts,
    onlineAccountId,
    setOnlineAccountId,
    canProcessOnlinePayments = true
}) => {
    if (!isOpen) return null;

    const totalPaid = partialAmounts.cash + partialAmounts.card + partialAmounts.ledger;
    const isBalanced = Math.abs(total - totalPaid) < 1;

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="w-full max-w-md bg-surface border border-border-subtle rounded-[2.5rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
                {/* Header */}
                <div className="p-6 border-b border-border-subtle flex items-center justify-between bg-gradient-to-r from-primary/10 to-transparent">
                    <div>
                        <h2 className="text-xl font-black text-text-main uppercase tracking-tighter">Split Settlement</h2>
                        <p className="text-[10px] text-text-muted font-bold uppercase tracking-widest mt-0.5">Configure Multi-Method Payment</p>
                    </div>
                    <button onClick={onClose} className="size-10 rounded-full hover:bg-surface-light flex items-center justify-center transition-colors cursor-pointer text-text-muted">
                        <X size={20} />
                    </button>
                </div>

                {/* Body */}
                <div className="p-6 space-y-4">
                    <div className="bg-dark/20 p-4 rounded-3xl border border-border-subtle flex justify-between items-center">
                        <span className="text-xs font-black text-text-muted uppercase tracking-widest">Grand Total</span>
                        <span className="text-2xl font-black text-primary font-mono tracking-tighter">{total.toLocaleString()}</span>
                    </div>

                    <div className="space-y-3">
                        {/* Cash Input */}
                        {(!stationConfig?.enabledPaymentMethods || stationConfig.enabledPaymentMethods.includes('cash')) && (
                            <div className="group relative bg-surface-light p-4 rounded-3xl border border-border-subtle hover:border-green-500/30 transition-all">
                                <span className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em] mb-1 block">Physical Cash</span>
                                <div className="flex items-center gap-3">
                                    <div className="size-10 rounded-2xl bg-green-500/10 flex items-center justify-center text-green-500">
                                        <DollarSign size={20} />
                                    </div>
                                    <input
                                        type="number"
                                        value={partialAmounts.cash || ''}
                                        onChange={(e) => setPartialAmounts({ ...partialAmounts, cash: parseFloat(e.target.value) || 0 })}
                                        className="flex-1 bg-transparent border-none text-xl font-black text-text-main outline-none font-mono"
                                        placeholder="0.00"
                                    />
                                </div>
                            </div>
                        )}

                        {/* Card Input */}
                        {canProcessOnlinePayments && (!stationConfig?.enabledPaymentMethods || stationConfig.enabledPaymentMethods.includes('card')) && (
                            <div className="space-y-2">
                                <div className="group relative bg-surface-light p-4 rounded-3xl border border-border-subtle hover:border-orange-500/30 transition-all">
                                    <span className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em] mb-1 block">Online / Card</span>
                                    <div className="flex items-center gap-3">
                                        <div className="size-10 rounded-2xl bg-orange-500/10 flex items-center justify-center text-orange-500">
                                            <CreditCard size={20} />
                                        </div>
                                        <input
                                            type="number"
                                            value={partialAmounts.card || ''}
                                            onChange={(e) => setPartialAmounts({ ...partialAmounts, card: parseFloat(e.target.value) || 0 })}
                                            className="flex-1 bg-transparent border-none text-xl font-black text-text-main outline-none font-mono"
                                            placeholder="0.00"
                                        />
                                    </div>
                                </div>

                                {partialAmounts.card > 0 && (
                                    <div className="px-2 animate-in slide-in-from-top-2 duration-300">
                                        <div className="flex items-center gap-2 mb-1">
                                            <Building2 size={10} className="text-orange-500" />
                                            <span className="text-[8px] font-black text-text-muted uppercase tracking-[0.2em]">Select Receiving Account</span>
                                        </div>
                                        <select
                                            value={onlineAccountId}
                                            onChange={(e) => setOnlineAccountId(e.target.value)}
                                            className="w-full bg-white dark:bg-black border border-border-subtle rounded-xl px-3 py-2 text-[11px] font-bold text-text-main dark:text-white outline-none focus:border-orange-500/50 transition-all uppercase appearance-none"
                                            style={{
                                                backgroundImage: `url("data:image/svg+xml;charset=UTF-8,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='${encodeURIComponent('rgb(107, 114, 128)')}' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3e%3cpolyline points='6 9 12 15 18 9'%3e%3c/polyline%3e%3c/svg%3e")`,
                                                backgroundRepeat: 'no-repeat',
                                                backgroundPosition: 'right 0.8rem center',
                                                backgroundSize: '1em'
                                              }}
                                        >
                                            <option value="" className="bg-white text-black dark:bg-black dark:text-white">Choose Account...</option>
                                            {financeAccounts
                                                .filter(acc => acc.type === 'bank' || acc.type === 'cash')
                                                .map(acc => (
                                                    <option key={acc.id} value={acc.id} className="bg-white text-black dark:bg-black dark:text-white">{acc.name} ({acc.type})</option>
                                                ))}
                                        </select>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Ledger Input */}
                        {selectedCustomer?.isLedgerEnabled && (
                            <div className="group relative bg-surface-light p-4 rounded-3xl border border-border-subtle hover:border-blue-500/30 transition-all">
                                <div className="flex justify-between items-center mb-1">
                                    <span className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em]">Khata / Ledger</span>
                                    <button
                                        onClick={() => {
                                            const remaining = Math.max(0, total - (partialAmounts.cash + partialAmounts.card));
                                            setPartialAmounts({ ...partialAmounts, ledger: remaining });
                                        }}
                                        className="text-[9px] font-black text-blue-500 hover:text-blue-600 uppercase tracking-widest cursor-pointer"
                                    >
                                        Auto-Fill Balance
                                    </button>
                                </div>
                                <div className="flex items-center gap-3">
                                    <div className="size-10 rounded-2xl bg-blue-500/10 flex items-center justify-center text-blue-500">
                                        <BookOpen size={20} />
                                    </div>
                                    <input
                                        type="number"
                                        value={partialAmounts.ledger || ''}
                                        onChange={(e) => setPartialAmounts({ ...partialAmounts, ledger: parseFloat(e.target.value) || 0 })}
                                        className="flex-1 bg-transparent border-none text-xl font-black text-text-main outline-none font-mono"
                                        placeholder="0.00"
                                    />
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Status Bar */}
                    <div className={`p-4 rounded-3xl border-2 border-dashed flex justify-between items-center transition-all ${isBalanced && !(partialAmounts.card > 0 && !onlineAccountId) ? 'border-green-500/30 bg-green-500/5' : 'border-red-500/20 bg-red-500/5'}`}>
                        <div className="flex flex-col">
                            <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">Settlement Progress</span>
                            <span className={`text-sm font-black font-mono ${isBalanced && !(partialAmounts.card > 0 && !onlineAccountId) ? 'text-green-500' : 'text-red-500'}`}>
                                {totalPaid.toLocaleString()} / {total.toLocaleString()}
                            </span>
                        </div>
                        {isBalanced ? (
                            (partialAmounts.card > 0 && !onlineAccountId) ? (
                                <div className="text-[9px] font-black text-orange-500 uppercase tracking-tighter text-right animate-pulse">
                                    Account Missing
                                </div>
                            ) : (
                                <div className="size-8 rounded-full bg-green-500 flex items-center justify-center text-black">
                                    <Check size={18} />
                                </div>
                            )
                        ) : (
                            <div className="text-[9px] font-black text-red-500 uppercase tracking-tighter animate-pulse text-right">
                                {totalPaid > total ? 'Overpaid' : `${(total - totalPaid).toLocaleString()} Remaining`}
                            </div>
                        )}
                    </div>
                </div>

                {/* Footer */}
                <div className="p-6 bg-surface-lighter flex gap-3">
                    <button
                        onClick={onClose}
                        className="flex-1 py-4 bg-surface rounded-2xl border border-border-subtle text-text-muted font-black uppercase text-xs tracking-widest hover:border-text-muted/30 transition-all cursor-pointer"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={onConfirm}
                        disabled={!isBalanced || totalPaid === 0 || (partialAmounts.card > 0 && !onlineAccountId)}
                        className="flex-1 py-4 bg-primary text-black rounded-2xl font-black uppercase text-xs tracking-[0.2em] shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-95 transition-all disabled:opacity-30 disabled:hover:scale-100 cursor-pointer"
                    >
                        Apply Settlement
                    </button>
                </div>
            </div>
        </div>
    );
};

export default PartialPaymentModal;
