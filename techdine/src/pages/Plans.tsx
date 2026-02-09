import React, { useState } from 'react';
import { Plus, Trash2, CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import { useTechDine } from '../context/TechDineContext';
import { planService } from '../services/planService';
import { Button } from '../components/shared/Button';
import { Badge } from '../components/shared/Badge';

const Plans: React.FC = () => {
    const { plans, loading: contextLoading, refreshData } = useTechDine();
    const [isAdding, setIsAdding] = useState(false);
    const [actionLoading, setActionLoading] = useState(false);

    // Form State
    const [formData, setFormData] = useState({
        name: '',
        price: 0,
        billingCycle: 'monthly' as 'monthly' | 'yearly',
        description: '',
        features: '',
        isActive: true
    });

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        setActionLoading(true);
        try {
            await planService.createPlan({
                ...formData,
                features: formData.features.split(',').map(f => f.trim())
            });
            await refreshData();
            setIsAdding(false);
            setFormData({ name: '', price: 0, billingCycle: 'monthly', description: '', features: '', isActive: true });
        } catch (err) {
            console.error('Error creating plan:', err);
            alert('Failed to create plan');
        } finally {
            setActionLoading(false);
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Are you sure you want to delete this plan?')) return;
        setActionLoading(true);
        try {
            await planService.deletePlan(id);
            await refreshData();
        } catch (err) {
            console.error('Error deleting plan:', err);
        } finally {
            setActionLoading(false);
        }
    };

    const toggleStatus = async (id: string, current: boolean) => {
        try {
            await planService.updatePlan(id, { isActive: !current });
            await refreshData();
        } catch (err) {
            console.error('Error updating plan status:', err);
        }
    };

    if (contextLoading) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
        );
    }

    return (
        <div className="space-y-8">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">Subscription Plans</h1>
                    <p className="text-gray-500 mt-1">Manage the plans available for clients.</p>
                </div>
                <Button
                    onClick={() => setIsAdding(!isAdding)}
                    variant={isAdding ? 'outline' : 'primary'}
                    leftIcon={isAdding ? <XCircle size={18} /> : <Plus size={18} />}
                >
                    {isAdding ? 'Cancel' : 'Create New Plan'}
                </Button>
            </div>

            {isAdding && (
                <div className="bg-surface border border-white/5 rounded-3xl p-8 max-w-2xl animate-in fade-in slide-in-from-top-4 duration-300">
                    <form onSubmit={handleCreate} className="space-y-6">
                        <div className="grid grid-cols-2 gap-6">
                            <div className="space-y-2">
                                <label className="text-xs font-bold uppercase tracking-widest text-gray-500 ml-1">Plan Name</label>
                                <input
                                    required
                                    value={formData.name}
                                    onChange={e => setFormData({ ...formData, name: e.target.value })}
                                    placeholder="e.g. Enterprise Elite"
                                    className="w-full h-12 bg-dark border border-white/5 rounded-xl px-4 outline-none focus:border-primary/30"
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-xs font-bold uppercase tracking-widest text-gray-500 ml-1">Price (PKR)</label>
                                <input
                                    type="number"
                                    required
                                    value={formData.price}
                                    onChange={e => setFormData({ ...formData, price: Number(e.target.value) })}
                                    className="w-full h-12 bg-dark border border-white/5 rounded-xl px-4 outline-none focus:border-primary/30"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-6">
                            <div className="space-y-2">
                                <label className="text-xs font-bold uppercase tracking-widest text-gray-500 ml-1">Billing Cycle</label>
                                <select
                                    value={formData.billingCycle}
                                    onChange={e => setFormData({ ...formData, billingCycle: e.target.value as any })}
                                    className="w-full h-12 bg-dark border border-white/5 rounded-xl px-4 outline-none focus:border-primary/30 appearance-none"
                                >
                                    <option value="monthly">Monthly</option>
                                    <option value="yearly">Yearly</option>
                                </select>
                            </div>
                            <div className="space-y-2 flex items-end">
                                <label className="flex items-center gap-3 cursor-pointer p-3 bg-dark/50 rounded-xl border border-white/5 w-full">
                                    <input
                                        type="checkbox"
                                        checked={formData.isActive}
                                        onChange={e => setFormData({ ...formData, isActive: e.target.checked })}
                                        className="w-5 h-5 rounded border-white/10 text-primary focus:ring-primary/20 bg-dark"
                                    />
                                    <span className="text-sm font-bold">Instantly Active</span>
                                </label>
                            </div>
                        </div>

                        <div className="space-y-2">
                            <label className="text-xs font-bold uppercase tracking-widest text-gray-500 ml-1">Description</label>
                            <textarea
                                value={formData.description}
                                onChange={e => setFormData({ ...formData, description: e.target.value })}
                                placeholder="Core mission of this plan..."
                                className="w-full h-24 bg-dark border border-white/5 rounded-xl p-4 outline-none focus:border-primary/30 resize-none"
                            />
                        </div>

                        <div className="space-y-2">
                            <label className="text-xs font-bold uppercase tracking-widest text-gray-500 ml-1">Features (comma separated)</label>
                            <input
                                value={formData.features}
                                onChange={e => setFormData({ ...formData, features: e.target.value })}
                                placeholder="POS App, Customer Website, Data Sync..."
                                className="w-full h-12 bg-dark border border-white/5 rounded-xl px-4 outline-none focus:border-primary/30"
                            />
                        </div>

                        <Button type="submit" className="w-full h-14" disabled={actionLoading}>
                            {actionLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Launch Plan into Ecosystem'}
                        </Button>
                    </form>
                </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {plans.map((plan) => (
                    <div key={plan.id} className="bg-surface border border-white/5 rounded-[2.5rem] p-8 space-y-6 group hover:border-primary/20 transition-all">
                        <div className="flex justify-between items-start">
                            <div className="space-y-1">
                                <h3 className="text-2xl font-bold tracking-tight">{plan.name}</h3>
                                <div className="text-xs text-primary font-bold uppercase tracking-widest">{plan.billingCycle}</div>
                            </div>
                            <Badge variant={plan.isActive ? 'success' : 'neutral'}>
                                {plan.isActive ? 'Active' : 'Draft'}
                            </Badge>
                        </div>

                        <div className="text-4xl font-bold tracking-tighter">
                            ₨ {plan.price.toLocaleString()}
                            <span className="text-sm text-gray-500 font-normal ml-2">/ cycle</span>
                        </div>

                        <p className="text-sm text-gray-400 leading-relaxed min-h-[40px]">{plan.description}</p>

                        <div className="space-y-3">
                            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-gray-500">Core Features</div>
                            <div className="space-y-2">
                                {plan.features.map((feature, i) => (
                                    <div key={i} className="flex items-center gap-2 text-xs font-medium">
                                        <CheckCircle2 size={14} className="text-primary" />
                                        {feature}
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className="pt-6 border-t border-white/5 flex items-center justify-between">
                            <Button
                                variant="ghost"
                                size="sm"
                                className="text-gray-500 hover:text-white"
                                onClick={() => toggleStatus(plan.id, plan.isActive)}
                            >
                                {plan.isActive ? 'Deactivate' : 'Activate'}
                            </Button>
                            <button
                                onClick={() => handleDelete(plan.id)}
                                className="p-2 text-red-500/40 hover:text-red-500 transition-colors"
                            >
                                <Trash2 size={18} />
                            </button>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default Plans;
