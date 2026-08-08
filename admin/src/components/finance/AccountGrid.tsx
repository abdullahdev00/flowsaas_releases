import {
    Wallet, Landmark, Plus, Edit3, Trash2,
    ArrowUpRight, ArrowDownLeft, History as HistoryIcon, Server
} from 'lucide-react';
import type { FinanceAccount } from '../../types/finance';
import { useLocalServerStore } from '../../store/useLocalServerStore';

interface AccountGridProps {
    accounts: FinanceAccount[];
    onEditAccount: (acc: FinanceAccount) => void;
    onDeleteAccount: (id: string, name: string) => void;
    onResetAccountForm: (overrides?: any) => void;
    setIsAccountModalOpen: (val: boolean) => void;
    onViewHistory: (acc: FinanceAccount) => void;
}

export default function AccountGrid({
    accounts,
    onEditAccount,
    onDeleteAccount,
    onResetAccountForm,
    setIsAccountModalOpen,
    onViewHistory
}: AccountGridProps) {
    const { isMongoLocalEnabled } = useLocalServerStore();
    return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {accounts.map(acc => (
                <div key={acc.id} className="bg-surface border border-border-subtle rounded-[2rem] p-6 shadow-xl relative overflow-hidden group hover:border-primary/50 transition-all duration-500">
                    <div className="absolute -right-4 -top-4 opacity-[0.08] transition-all transform translate-x-2 -translate-y-2 pointer-events-none">
                        {acc.type === 'bank' ? <Landmark size={120} /> : <Wallet size={120} />}
                    </div>

                    <div className="flex justify-between items-start mb-6">
                        <div className={`size-12 rounded-2xl flex items-center justify-center border shadow-inner ${acc.type === 'bank' ? 'bg-blue-500/10 border-blue-500/20 text-blue-500' : acc.type === 'cash' ? 'bg-green-500/10 border-green-500/20 text-green-500' : 'bg-primary/10 border-primary/20 text-primary'}`}>
                            {acc.type === 'bank' ? <Landmark size={20} /> : <Wallet size={20} />}
                        </div>
                        <div className="flex items-center gap-1 transition-all relative z-10">
                            <button onClick={(e) => { e.stopPropagation(); onViewHistory(acc); }} className="p-2 rounded-lg bg-surface-light text-text-muted hover:text-primary transition-all hover:scale-110 cursor-pointer active:scale-95 shadow-sm border border-border-subtle hover:border-primary/30" title="View History"><HistoryIcon size={14} /></button>
                            <button onClick={(e) => { e.stopPropagation(); onEditAccount(acc); }} className="p-2 rounded-lg bg-surface-light text-text-muted hover:text-primary transition-all hover:scale-110 cursor-pointer active:scale-95 shadow-sm border border-border-subtle hover:border-primary/30" title="Edit Account"><Edit3 size={14} /></button>
                            <button onClick={(e) => { e.stopPropagation(); onDeleteAccount(acc.id, acc.name); }} className="p-2 rounded-lg bg-surface-light text-text-muted hover:text-red-500 transition-all hover:scale-110 cursor-pointer active:scale-95 shadow-sm border border-border-subtle hover:border-red-500/30" title="Delete Account"><Trash2 size={14} /></button>
                        </div>
                    </div>

                    <div className="space-y-4">
                        <div className="space-y-1">
                            <h3 className="text-sm font-black text-text-main uppercase tracking-tight truncate">{acc.name}</h3>
                            <div className="flex items-center gap-2">
                                <span className={`text-[8px] font-black uppercase tracking-widest px-2 py-0.5 rounded-md border ${acc.category === 'asset' ? 'bg-green-500/10 text-green-500 border-green-500/20' : acc.category === 'liability' ? 'bg-red-500/10 text-red-500 border-red-500/20' : 'bg-primary/10 text-primary border-primary/20'}`}>
                                    {acc.category}
                                </span>
                                <span className="text-[8px] font-black text-text-muted uppercase tracking-[0.2em] opacity-40">{acc.type}</span>
                                {isMongoLocalEnabled && (
                                    <span
                                        title={acc.isSynced !== false ? 'Synced to Cloud' : 'Sync Pending'}
                                        className={`shrink-0 ${acc.isSynced !== false ? 'text-green-500' : 'text-red-500 animate-pulse'}`}
                                    >
                                        <Server size={10} />
                                    </span>
                                )}
                            </div>
                        </div>

                        <div className="pt-2">
                            <p className="text-[9px] font-black text-text-muted uppercase tracking-[0.2em] opacity-60 mb-1">Current Protocol Balance</p>
                            <div className="flex items-baseline gap-2">
                                <span className={`text-2xl font-black tracking-tighter italic ${acc.balance < 0 ? 'text-red-500' : 'text-text-main'}`}>
                                    {acc.balance.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                                </span>
                            </div>
                        </div>
                    </div>

                    <div className="mt-8 grid grid-cols-2 gap-3 transition-all">
                        <div className="p-2 bg-surface-light/50 rounded-xl border border-border-subtle flex items-center justify-between">
                            <span className="text-[7px] font-black text-text-muted uppercase">Inflow</span>
                            <ArrowDownLeft size={10} className="text-green-500" />
                        </div>
                        <div className="p-2 bg-surface-light/50 rounded-xl border border-border-subtle flex items-center justify-between">
                            <span className="text-[7px] font-black text-text-muted uppercase">Outflow</span>
                            <ArrowUpRight size={10} className="text-red-500" />
                        </div>
                    </div>
                </div>
            ))}

            <button
                onClick={() => { onResetAccountForm(); setIsAccountModalOpen(true); }}
                className="bg-surface border-2 border-dashed border-border-subtle rounded-[2rem] p-6 flex flex-col items-center justify-center gap-4 text-text-muted hover:border-primary hover:text-primary hover:bg-primary/5 transition-all duration-500 group min-h-[220px] cursor-pointer"
            >
                <div className="size-16 rounded-3xl bg-surface-light border border-border-subtle flex items-center justify-center group-hover:scale-110 group-hover:rotate-90 transition-all duration-500 shadow-xl">
                    <Plus size={32} />
                </div>
                <div className="text-center">
                    <p className="text-xs font-black uppercase tracking-[0.2em]">Add Account</p>
                    <p className="text-[8px] font-black opacity-60 uppercase tracking-widest mt-1">Open New Protocol Head</p>
                </div>
            </button>
        </div>
    );
}
