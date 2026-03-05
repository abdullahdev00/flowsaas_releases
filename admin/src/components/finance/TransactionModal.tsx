import type { Dispatch, SetStateAction, FormEvent } from 'react';
import {
    X, Download, Calendar, DollarSign,
    Landmark, CheckCircle2, Edit3, Trash2, AlertCircle, Globe, Store
} from 'lucide-react';
import type { FinanceAccount, FinanceTransaction, Entity } from '../../types/finance';
import { useAuth } from '../../context/AuthContext';

interface TransactionModalProps {
    isOpen: boolean;
    onClose: () => void;
    txType: 'income' | 'expense' | 'transfer';
    editingTx: FinanceTransaction | null;
    formData: any;
    setFormData: Dispatch<SetStateAction<any>>;
    accounts: FinanceAccount[];
    entities: Entity[];
    isSaving: boolean;
    onSubmit: (e: FormEvent) => void;
    generatePDF: (tx: FinanceTransaction) => void;
    onDelete?: () => void;
    formatValue: (val: number) => string;
    branches: any[];
}

export default function TransactionModal({
    isOpen,
    onClose,
    txType,
    editingTx,
    formData,
    setFormData,
    accounts,
    entities,
    isSaving,
    onSubmit,
    generatePDF,
    onDelete,
    formatValue,
    branches
}: TransactionModalProps) {
    const { role, branchAccess } = useAuth();
    const canSeeGlobal = role === 'superadmin';
    const filteredBranches = canSeeGlobal ? branches : branches.filter(b => branchAccess?.includes(b.id));

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[300] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-dark/95 backdrop-blur-3xl" onClick={onClose}></div>
            <div className="relative w-full max-w-2xl bg-surface border border-border-subtle rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300">
                <div className={`p-6 md:p-8 border-b border-border-subtle flex items-center justify-between ${txType === 'income' ? 'bg-green-500/10' : txType === 'expense' ? 'bg-red-500/10' : 'bg-blue-500/10'}`}>
                    <div className="space-y-1">
                        <h2 className="text-xl md:text-2xl font-black text-text-main uppercase tracking-tighter italic">{editingTx ? 'Edit' : 'Voucher'} <span className={`${txType === 'income' ? 'text-green-500' : txType === 'expense' ? 'text-red-500' : 'text-blue-500'} italic`}>Protocol</span></h2>
                        <p className="text-[9px] font-black text-text-muted uppercase tracking-widest opacity-60">{editingTx ? `Modifying ${editingTx.voucherNo}` : `Accounting Entry ${txType}`}</p>
                    </div>
                    <div className="flex items-center gap-2">
                        {editingTx && (
                            <>
                                {onDelete && (
                                    <button
                                        type="button"
                                        disabled={isSaving}
                                        onClick={onDelete}
                                        className={`size-10 md:size-12 rounded-full flex items-center justify-center text-red-500 hover:bg-red-500/10 transition-all cursor-pointer border border-border-subtle shadow-inner ${isSaving ? 'opacity-50 cursor-not-allowed' : ''}`}
                                        title="Delete Transaction"
                                    >
                                        {isSaving ? <Landmark size={18} className="animate-spin" /> : <Trash2 size={18} />}
                                    </button>
                                )}
                                <button
                                    type="button"
                                    disabled={isSaving}
                                    onClick={() => generatePDF(editingTx)}
                                    className="size-10 md:size-12 rounded-full flex items-center justify-center text-text-muted hover:text-blue-500 hover:bg-blue-500/10 transition-all cursor-pointer border border-border-subtle shadow-inner disabled:opacity-50"
                                    title="Export PDF"
                                >
                                    <Download size={20} />
                                </button>
                            </>
                        )}
                        <button onClick={onClose} disabled={isSaving} className="size-10 md:size-12 rounded-full flex items-center justify-center text-text-muted hover:text-text-main hover:bg-surface-light transition-all cursor-pointer border border-border-subtle shadow-inner disabled:opacity-50">
                            <X size={20} />
                        </button>
                    </div>
                </div>
                <form onSubmit={onSubmit} className="p-6 md:p-8 space-y-6 max-h-[75vh] overflow-y-auto thin-scrollbar">
                    {/* Basic Info Section */}
                    <div className="space-y-4 pb-6 border-b border-border-subtle/50">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Transaction Date</label>
                                <div className="relative">
                                    <Calendar size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-primary opacity-40" />
                                    <input required type="date" className="w-full bg-surface-light border border-border-subtle rounded-xl pl-12 pr-5 py-4 text-[10px] font-black uppercase tracking-widest text-text-main focus:border-primary outline-none transition-all shadow-inner" value={formData.date} onChange={e => setFormData({ ...formData, date: e.target.value })} />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Amount</label>
                                <div className="relative">
                                    <DollarSign size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-primary opacity-40" />
                                    <input required type="number" min="0" placeholder="0.00" className="w-full bg-surface-light border border-border-subtle rounded-xl pl-12 pr-5 py-4 text-[12px] font-black uppercase tracking-widest text-text-main focus:border-primary outline-none transition-all shadow-inner" value={formData.amount} onChange={e => setFormData({ ...formData, amount: e.target.value })} />
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Account Routing Section */}
                    <div className="space-y-4 pb-6 border-b border-border-subtle/50">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {txType !== 'income' && (
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Pay From (Source)</label>
                                    <select required className="w-full bg-surface-light border border-border-subtle rounded-xl px-5 py-4 text-[9px] font-black uppercase tracking-widest text-text-main focus:border-primary outline-none appearance-none cursor-pointer" value={formData.fromAccountId} onChange={e => setFormData({ ...formData, fromAccountId: e.target.value })}>
                                        <option value="">Select Account</option>
                                        {accounts.map(acc => <option key={acc.id} value={acc.id}>{acc.name} ({formatValue(acc.balance)})</option>)}
                                    </select>
                                </div>
                            )}
                            {txType !== 'expense' && (
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Deposit To (Target)</label>
                                    <select required className="w-full bg-surface-light border border-border-subtle rounded-xl px-5 py-4 text-[9px] font-black uppercase tracking-widest text-text-main focus:border-primary outline-none appearance-none cursor-pointer" value={formData.toAccountId} onChange={e => setFormData({ ...formData, toAccountId: e.target.value })}>
                                        <option value="">Select Account</option>
                                        {accounts.map(acc => <option key={acc.id} value={acc.id}>{acc.name} ({formatValue(acc.balance)})</option>)}
                                    </select>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Entity & Classification Section */}
                    <div className="space-y-4 pb-6 border-b border-border-subtle/50">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Entity Type</label>
                                <select
                                    className="w-full bg-surface-light border border-border-subtle rounded-xl px-5 py-4 text-[10px] font-black uppercase tracking-widest text-text-main focus:border-primary outline-none cursor-pointer"
                                    value={formData.entityType || ''}
                                    onChange={e => {
                                        setFormData({
                                            ...formData,
                                            entityType: e.target.value,
                                            entityId: '', // Reset entityId when type changes
                                            entityName: ''
                                        });
                                    }}
                                >
                                    <option value="">General (No Entity)</option>
                                    <option value="staff">Staff Member</option>
                                    <option value="supplier">Vendor / Supplier</option>
                                    <option value="partner">Business Partner</option>
                                    <option value="customer">Customer / Client</option>
                                </select>
                            </div>

                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Classification Head</label>
                                <select className="w-full bg-surface-light border border-border-subtle rounded-xl px-5 py-4 text-[10px] font-black uppercase tracking-widest text-text-main focus:border-primary outline-none cursor-pointer" value={formData.category} onChange={e => setFormData({ ...formData, category: e.target.value })}>
                                    <option value="Operating">Operating</option>
                                    <option value="Marketing">Marketing</option>
                                    <option value="Salary">Salary/Wages</option>
                                    <option value="Rent">Rent & Utilities</option>
                                    <option value="Maintenance">Maintenance</option>
                                    <option value="Inventory">Direct Purchases</option>
                                    <option value="Personal">Owner/Partner Drawings</option>
                                    <option value="Other">Other</option>
                                </select>
                            </div>
                        </div>

                        {/* Specific Entity Dropdown - Only shows if a type is selected and not General */}
                        {formData.entityType && formData.entityType !== '' && (
                            <div className="space-y-2 animate-in slide-in-from-top-2 duration-300">
                                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Select Specific {formData.entityType}</label>
                                <select
                                    required
                                    className="w-full bg-surface-light border border-border-subtle rounded-xl px-5 py-4 text-[10px] font-black uppercase tracking-widest text-text-main focus:border-primary outline-none cursor-pointer"
                                    value={formData.entityId}
                                    onChange={e => {
                                        const ent = entities.find(ex => ex.id === e.target.value);
                                        setFormData({
                                            ...formData,
                                            entityId: e.target.value,
                                            entityName: ent?.name || ''
                                        });
                                    }}
                                >
                                    <option value="">Select individual from list...</option>
                                    {entities
                                        .filter(ent => ent.type === formData.entityType)
                                        .map(ent => {
                                            const balanceStr = ent.balance !== undefined ? ` (Bal: ${formatValue(ent.balance)})` : '';
                                            const salaryStr = (formData.category === 'Salary' || formData.category === 'Salary/Wages') && ent.salary?.amount
                                                ? ` [Salary: ${formatValue(ent.salary.amount)}]`
                                                : '';

                                            return (
                                                <option key={ent.id} value={ent.id}>
                                                    {ent.name}{balanceStr}{salaryStr}
                                                </option>
                                            );
                                        })
                                    }
                                </select>
                            </div>
                        )}

                        {formData.entityType === 'staff' && formData.entityId && (
                            <div className="p-4 bg-orange-500/5 border border-orange-500/10 rounded-2xl space-y-3">
                                <label className="text-[8px] font-black text-orange-500 uppercase tracking-widest">Select Staff Protocol</label>
                                <div className="flex bg-surface border border-orange-500/20 rounded-xl p-1">
                                    <button type="button" onClick={() => setFormData({ ...formData, staffBalanceType: 'wallet' })} className={`flex-1 py-3 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all cursor-pointer ${formData.staffBalanceType === 'wallet' ? 'bg-orange-500 text-white' : 'text-text-muted hover:text-text-main'}`}>Wallet</button>
                                    <button type="button" onClick={() => setFormData({ ...formData, staffBalanceType: 'loan' })} className={`flex-1 py-3 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all cursor-pointer ${formData.staffBalanceType === 'loan' ? 'bg-orange-500 text-white shadow-lg' : 'text-text-muted hover:text-text-main'}`}>Loan/Adv</button>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Branch Selection Section */}
                    <div className="space-y-4 p-5 bg-surface-light/30 rounded-3xl border border-border-subtle shadow-inner">
                        <div className="flex items-center justify-between">
                            <div className="flex flex-col gap-0.5">
                                <label className="text-[10px] font-black text-text-main uppercase tracking-widest leading-none flex items-center gap-1.5">
                                    <Globe size={10} className="text-primary" />
                                    Global Coverage
                                </label>
                                <p className="text-[9px] text-text-muted font-bold uppercase tracking-tighter">Voucher valid across all branches</p>
                            </div>
                            {canSeeGlobal && (
                                <label className="inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        className="sr-only peer"
                                        checked={formData.showOnAllBranches}
                                        onChange={(e) => setFormData({ ...formData, showOnAllBranches: e.target.checked })}
                                    />
                                    <div className="relative w-11 h-6 bg-surface border border-border-subtle peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-text-muted after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-primary peer-checked:after:bg-black peer-checked:after:border-none"></div>
                                </label>
                            )}
                        </div>

                        {(!formData.showOnAllBranches || !canSeeGlobal) && (
                            <div className="space-y-2.5 animate-in fade-in slide-in-from-top-2 duration-300">
                                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1 flex items-center gap-1.5">
                                    <Store size={10} />
                                    Target Branches
                                </label>
                                <div className="grid grid-cols-2 gap-2 mt-1 max-h-40 overflow-y-auto no-scrollbar p-1">
                                    {filteredBranches.map(b => (
                                        <label key={b.id} className={`flex items-center gap-2 p-3 bg-surface border rounded-2xl cursor-pointer hover:border-primary/50 transition-all ${formData.branchIds.includes(b.id) ? 'border-primary bg-primary/5' : 'border-border-subtle'}`}>
                                            <input
                                                type="checkbox"
                                                className="sr-only"
                                                checked={formData.branchIds.includes(b.id)}
                                                onChange={(e) => {
                                                    const newIds = e.target.checked
                                                        ? [...formData.branchIds, b.id]
                                                        : formData.branchIds.filter((id: string) => id !== b.id);
                                                    setFormData({ ...formData, branchIds: newIds });
                                                }}
                                            />
                                            <div className={`size-4 rounded-md border flex items-center justify-center transition-all ${formData.branchIds.includes(b.id) ? 'bg-primary border-primary text-black' : 'border-border-subtle text-transparent'}`}>
                                                <CheckCircle2 size={10} strokeWidth={4} />
                                            </div>
                                            <span className="text-[9px] font-black uppercase tracking-wider text-text-main truncate">{b.name}</span>
                                        </label>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Metadata Section */}
                    <div className="space-y-4">
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Reference / Bill #</label>
                            <input type="text" placeholder="Bill No, Cheque No, etc." className="w-full bg-surface-light border border-border-subtle rounded-xl px-5 py-4 text-[11px] font-black uppercase tracking-widest text-text-main focus:border-primary outline-none transition-all shadow-inner" value={formData.reference} onChange={e => setFormData({ ...formData, reference: e.target.value })} />
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Narrative / Details</label>
                            <textarea rows={2} placeholder="Purpose of this transaction..." className="w-full bg-surface-light border border-border-subtle rounded-xl px-5 py-4 text-[11px] font-black uppercase tracking-widest text-text-main focus:border-primary outline-none transition-all shadow-inner resize-none" value={formData.description} onChange={e => setFormData({ ...formData, description: e.target.value })}></textarea>
                        </div>

                        {/* Status Selection */}
                        <div className="pt-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1 mb-2 block">Execution Protocol</label>
                            <div className="flex bg-surface-light border border-border-subtle rounded-2xl p-1.5 gap-2">
                                <button
                                    type="button"
                                    onClick={() => setFormData({ ...formData, status: 'posted' })}
                                    className={`flex-1 py-3.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer ${formData.status === 'posted' ? 'bg-primary text-black shadow-lg' : 'text-text-muted hover:text-text-main'}`}
                                >
                                    Posted (Active)
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setFormData({ ...formData, status: 'pending' })}
                                    className={`flex-1 py-3.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer ${formData.status === 'pending' ? 'bg-orange-500 text-white shadow-lg' : 'text-text-muted hover:text-text-main'}`}
                                >
                                    Pending (Draft)
                                </button>
                                {formData.status === 'pending_verification' && (
                                    <button
                                        type="button"
                                        disabled
                                        className={`flex-1 py-3.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all bg-yellow-500 text-black shadow-lg cursor-not-allowed`}
                                    >
                                        Pending Verify
                                    </button>
                                )}
                            </div>
                            {formData.status === 'pending_verification' && (
                                <p className="text-[9px] font-black text-yellow-500 mt-2 px-1">
                                    <AlertCircle size={10} className="inline mr-1" />
                                    POS Verification Request: Select 'Posted (Active)' to verify and process this voucher.
                                </p>
                            )}
                            <p className="text-[8px] font-black text-text-muted uppercase tracking-widest mt-2 px-1 opacity-50">
                                {formData.status === 'posted' ? 'Financial movement will be applied immediately.' : formData.status === 'pending_verification' ? 'Awaiting verification from Finance.' : 'Voucher saved as draft. No balance impact.'}
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-col md:flex-row gap-4 pt-6">
                        <button type="button" onClick={onClose} disabled={isSaving} className="flex-1 py-4 rounded-2xl text-[10px] font-black uppercase tracking-widest text-text-muted hover:bg-surface-light transition-all border border-border-subtle cursor-pointer">Cancel Entry</button>
                        <button type="submit" disabled={isSaving} className={`flex-1 py-4 rounded-2xl text-[10px] font-black uppercase tracking-[0.2em] text-black transition-all flex items-center justify-center gap-3 shadow-2xl hover:scale-[1.02] active:scale-95 disabled:opacity-50 cursor-pointer ${txType === 'income' ? 'bg-green-500' : txType === 'expense' ? 'bg-red-500' : 'bg-blue-500'}`}>
                            {isSaving ? <Landmark className="animate-spin" size={18} /> : (editingTx ? <Edit3 size={18} /> : <CheckCircle2 size={18} />)}
                            {isSaving ? 'Processing...' : (editingTx ? 'Update Voucher' : 'Post Voucher')}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
