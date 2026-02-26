import type { Dispatch, SetStateAction, FormEvent } from 'react';
import { X, Building2, Briefcase, Scale, DollarSign, Landmark, CheckCircle2 } from 'lucide-react';
import type { FinanceAccount } from '../../types/finance';

interface AccountModalProps {
    isOpen: boolean;
    onClose: () => void;
    editingAccount: FinanceAccount | null;
    newAccountData: any;
    setNewAccountData: Dispatch<SetStateAction<any>>;
    isSaving: boolean;
    onSubmit: (e: FormEvent) => void;
}

export default function AccountModal({
    isOpen,
    onClose,
    editingAccount,
    newAccountData,
    setNewAccountData,
    isSaving,
    onSubmit
}: AccountModalProps) {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-dark/95 backdrop-blur-3xl" onClick={onClose}></div>
            <div className="relative w-full max-w-lg bg-surface border border-border-subtle rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300">
                <div className={`p-8 border-b border-border-subtle flex items-center justify-between ${editingAccount ? 'bg-orange-500/10' : 'bg-primary/10'}`}>
                    <div className="space-y-1">
                        <h2 className="text-xl font-black text-text-main uppercase tracking-tighter italic">
                            {editingAccount ? <span className="text-orange-500">Update</span> : <span className="text-primary">New</span>} Ledger <span className="text-text-main">Account</span>
                        </h2>
                        <p className="text-[8px] font-black text-text-muted uppercase tracking-widest opacity-60">
                            {editingAccount ? `Modifying Protocol for ${editingAccount.name}` : 'Define a new head for your chart of accounts'}
                        </p>
                    </div>
                    <button onClick={onClose} className="size-10 rounded-full flex items-center justify-center text-text-muted hover:text-text-main hover:bg-surface-light transition-all cursor-pointer border border-border-subtle shadow-inner">
                        <X size={20} />
                    </button>
                </div>
                <form onSubmit={onSubmit} className="p-8 space-y-6">
                    <div className="space-y-2">
                        <label className="flex items-center gap-2 text-[9px] font-black text-text-muted uppercase tracking-[0.2em] pl-1">
                            <Building2 size={12} /> Account Name
                        </label>
                        <input required type="text" placeholder="e.g. Shop Rent, Marketing, Electricity" className="w-full bg-surface-light border border-border-subtle rounded-xl px-5 py-4 text-[11px] font-black uppercase tracking-widest text-text-main focus:border-primary outline-none transition-all shadow-inner" value={newAccountData.name} onChange={e => setNewAccountData({ ...newAccountData, name: e.target.value })} />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <label className="flex items-center gap-2 text-[9px] font-black text-text-muted uppercase tracking-[0.2em] pl-1">
                                <Briefcase size={12} /> System Type
                            </label>
                            <select className="w-full bg-surface-light border border-border-subtle rounded-xl px-5 py-4 text-[9px] font-black uppercase tracking-widest text-text-main focus:border-primary outline-none appearance-none cursor-pointer" value={newAccountData.type} onChange={e => setNewAccountData({ ...newAccountData, type: e.target.value as any })}>
                                <option value="cash">Cash</option>
                                <option value="bank">Bank</option>
                                <option value="vault">Internal Vault</option>
                                <option value="ledger">Generic Ledger</option>
                            </select>
                        </div>
                        <div className="space-y-2">
                            <label className="flex items-center gap-2 text-[9px] font-black text-text-muted uppercase tracking-[0.2em] pl-1">
                                <Scale size={12} /> Classification
                            </label>
                            <select className="w-full bg-surface-light border border-border-subtle rounded-xl px-5 py-4 text-[9px] font-black uppercase tracking-widest text-text-main focus:border-primary outline-none appearance-none cursor-pointer" value={newAccountData.category} onChange={e => setNewAccountData({ ...newAccountData, category: e.target.value as any })}>
                                <option value="asset">Asset (Malkiyat)</option>
                                <option value="liability">Liability (Karz/Zimadari)</option>
                                <option value="equity">Equity (Investment)</option>
                                <option value="income">Income Head</option>
                                <option value="expense">Expense Head</option>
                            </select>
                        </div>
                    </div>

                    {!editingAccount && (
                        <div className="space-y-2">
                            <label className="flex items-center gap-2 text-[9px] font-black text-text-muted uppercase tracking-[0.2em] pl-1">
                                <DollarSign size={12} /> Initial Balance (Optional)
                            </label>
                            <input type="number" placeholder="0.00" className="w-full bg-surface-light border border-border-subtle rounded-xl px-5 py-4 text-[11px] font-black uppercase tracking-widest text-text-main focus:border-primary outline-none transition-all shadow-inner" value={newAccountData.initialBalance} onChange={e => setNewAccountData({ ...newAccountData, initialBalance: e.target.value })} />
                        </div>
                    )}

                    <button type="submit" disabled={isSaving} className={`w-full py-4 md:py-5 rounded-2xl text-[10px] font-black uppercase tracking-[0.3em] text-black transition-all flex items-center justify-center gap-3 shadow-2xl hover:scale-[1.02] active:scale-95 disabled:opacity-50 mt-4 ${editingAccount ? 'bg-orange-500 shadow-orange-500/20' : 'bg-primary shadow-primary/20'}`}>
                        {isSaving ? <Landmark className="animate-spin" size={18} /> : <CheckCircle2 size={18} />}
                        {isSaving ? 'Processing...' : (editingAccount ? 'Update Protocol' : 'Initialize Account')}
                    </button>
                </form>
            </div>
        </div>
    );
}
