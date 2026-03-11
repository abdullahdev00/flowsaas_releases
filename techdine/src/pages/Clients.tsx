import React, { useState } from 'react';
import {
    Plus,
    Search,
    Clock,
    Users,
    Loader2,
    Eye,
    Server,
    Box,
    Flame,
    History,
    CheckCircle2,
    Calendar,
    CreditCard,
    Trash2,
    Edit3,
    AlertTriangle,
    ChevronRight,
    Globe
} from 'lucide-react';
import { Timestamp } from 'firebase/firestore';
import { clientService, Client } from '../services/clientService';
import { userService } from '../services/userService';
import { Button } from '../components/shared/Button';
import { Input } from '../components/shared/Input';
import { Badge } from '../components/shared/Badge';
import { Modal } from '../components/shared/Modal';
import { SlideOver } from '../components/shared/SlideOver';
import { useTechDine } from '../context/TechDineContext';

const Clients: React.FC = () => {
    const { clients, plans, users, loading, refreshData } = useTechDine();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isDetailOpen, setIsDetailOpen] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'trial' | 'deactivated'>('all');

    // New logic states
    const [isNewUser, setIsNewUser] = useState(false);
    const [selectedUserId, setSelectedUserId] = useState('');
    const [userPassword, setUserPassword] = useState('');
    const [selectedPlanId, setSelectedPlanId] = useState('');
    const [newService, setNewService] = useState({
        name: '',
        type: 'website' as any,
        url: '',
        price: 0
    });

    const [formData, setFormData] = useState<Client>({
        id: '',
        name: '',
        folderPath: '',
        status: 'trial',
        packageType: 'admin_only',
        services: [],
        versions: {
            admin: 'v1.0.0',
            customer: 'v1.0.0'
        },
        billing: {
            fullName: '',
            email: '',
            phone: '',
            address: '',
            city: '',
            country: 'Pakistan',
            card: {
                nameOnCard: '',
                cardNumber: '',
                expiry: '',
                cvc: ''
            }
        },
        plan: {
            type: 'Monthly',
            price: 5000,
            startDate: Timestamp.now(),
            expiryDate: Timestamp.now()
        },
        config: {
            envRaw: '',
            indexCssRaw: '',
            restaurantTsRaw: '',
            publicAssetsLink: ''
        },
        firebaseConfig: {
            apiKey: '',
            authDomain: '',
            projectId: '',
            storageBucket: '',
            messagingSenderId: '',
            appId: '',
            measurementId: ''
        },
        requests: [],
        paymentHistory: [],
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now()
    });

    const getStatusVariant = (status: string) => {
        switch (status) {
            case 'active': return 'success';
            case 'trial': return 'primary';
            case 'suspended': return 'warning';
            case 'deactivated': return 'danger';
            default: return 'neutral';
        }
    };

    const getExpiryStatus = (expiryDate: Timestamp) => {
        if (!expiryDate) return { label: 'Unknown', variant: 'neutral' as const };
        const now = new Date();
        const expiry = expiryDate.toDate();
        const diffDays = Math.ceil((expiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

        if (diffDays < 0) return { label: 'Expired', variant: 'danger' as const };
        if (diffDays <= 7) return { label: `${diffDays}d left`, variant: 'warning' as const };
        return { label: 'Active', variant: 'success' as const };
    };

    const getCardExpiryStatus = (expiryStr: string) => {
        if (!expiryStr || !expiryStr.includes('/')) return { label: 'No Card', variant: 'neutral' as const };
        try {
            const [month, year] = expiryStr.split('/').map(n => parseInt(n));
            const now = new Date();
            const currentYear = parseInt(now.getFullYear().toString().slice(-2));
            const currentMonth = now.getMonth() + 1;

            if (year < currentYear || (year === currentYear && month < currentMonth)) {
                return { label: 'Card Expired', variant: 'danger' as const };
            }
            if (year === currentYear && month <= currentMonth + 1) {
                return { label: 'Expiring Soon', variant: 'warning' as const };
            }
            return { label: 'Valid', variant: 'success' as const };
        } catch {
            return { label: 'Invalid', variant: 'danger' as const };
        }
    };

    const [configInput, setConfigInput] = useState('');

    const parseSmartConfig = (text: string) => {
        setConfigInput(text);

        // Basic cleanup for pasted text with literal \n characters (common in some copy-paste scenarios)
        const cleanText = text.replace(/\\n/g, '\n');

        // 1. Try JSON Parsing
        try {
            const parsed = JSON.parse(cleanText);
            if (parsed && typeof parsed === 'object') {
                // If it looks like a Firebase Config
                if (parsed.apiKey || parsed.projectId) {
                    setFormData(prev => ({
                        ...prev,
                        firebaseConfig: { ...prev.firebaseConfig, ...parsed }
                    }));
                    return;
                }
            }
        } catch (e) { /* Not valid JSON, continue to .env parsing */ }

        // 2. Try .env Parsing
        const lines = cleanText.split('\n');
        const newFirebaseConfig = { ...(formData.firebaseConfig || {}) } as any;
        const newAppConfig = { ...(formData.appConfig || {}) } as any;
        let hasChanges = false;

        lines.forEach(line => {
            const [rawKey, ...rawValParts] = line.split('=');
            if (!rawKey || rawValParts.length === 0) return;

            const key = rawKey.trim();
            // Join back in case value itself contained =
            let value = rawValParts.join('=').trim();
            // Strip quotes if any
            value = value.replace(/^["']|["']$/g, '');

            switch (key) {
                case 'VITE_FIREBASE_API_KEY': newFirebaseConfig.apiKey = value; hasChanges = true; break;
                case 'VITE_FIREBASE_AUTH_DOMAIN': newFirebaseConfig.authDomain = value; hasChanges = true; break;
                case 'VITE_FIREBASE_PROJECT_ID': newFirebaseConfig.projectId = value; hasChanges = true; break;
                case 'VITE_FIREBASE_STORAGE_BUCKET': newFirebaseConfig.storageBucket = value; hasChanges = true; break;
                case 'VITE_FIREBASE_MESSAGING_SENDER_ID': newFirebaseConfig.messagingSenderId = value; hasChanges = true; break;
                case 'VITE_FIREBASE_APP_ID': newFirebaseConfig.appId = value; hasChanges = true; break;
                case 'VITE_FIREBASE_MEASUREMENT_ID': newFirebaseConfig.measurementId = value; hasChanges = true; break;
                case 'VITE_GOOGLE_CLIENT_ID': newAppConfig.googleClientId = value; hasChanges = true; break;
                case 'VITE_APP_TITLE': newAppConfig.appTitle = value; hasChanges = true; break;
                case 'VITE_APP_NAME': newAppConfig.appName = value; hasChanges = true; break;
                case 'VITE_APP_DESCRIPTION': newAppConfig.appDescription = value; hasChanges = true; break;
                case 'VITE_APP_THEME_COLOR': newAppConfig.themeColor = value; hasChanges = true; break;
                case 'VITE_FIREBASE_ADMIN_SITE_ID': newAppConfig.adminSiteId = value; hasChanges = true; break;
            }
        });

        if (hasChanges) {
            setFormData(prev => ({
                ...prev,
                firebaseConfig: { ...prev.firebaseConfig, ...newFirebaseConfig },
                appConfig: { ...prev.appConfig, ...newAppConfig }
            }));
        }
    };

    const handleAction = async () => {
        setSubmitting(true);
        try {
            let targetUserId = isNewUser ? '' : (selectedUserId || formData.userId);
            let finalBilling = { ...formData.billing };

            // 1. Handle New User Creation if required
            if (!isEditing && isNewUser) {
                if (!userPassword) {
                    alert('Please provide a password for the new user.');
                    setSubmitting(false);
                    return;
                }
                const newUser = await userService.createUser(
                    formData.billing.email,
                    userPassword,
                    formData.billing.fullName
                );
                // Update final billing with the new user info
                finalBilling.fullName = newUser.name;
                finalBilling.email = newUser.email;
                targetUserId = newUser.uid;
            }

            const clientData: Client = {
                ...formData,
                userId: targetUserId,
                billing: finalBilling,
                updatedAt: Timestamp.now(),
                createdAt: isEditing ? (clients.find(c => c.id === formData.id)?.createdAt || Timestamp.now()) : Timestamp.now()
            };

            // If new user was created, we need its UID
            if (!isEditing && isNewUser) {
                // We'll handle this inside the check above to be safe
            }

            if (isEditing) {
                await clientService.updateClient(formData.id, clientData);
            } else {
                await clientService.createClient(clientData);
            }

            setIsModalOpen(false);
            setIsDetailOpen(false);
            setIsNewUser(false);
            setUserPassword('');
            setSelectedUserId('');
            setSelectedPlanId('');
            await refreshData();
        } catch (err: any) {
            console.error('Action failed:', err);
            alert(`Error: ${err.message || 'Something went wrong'}`);
        } finally {
            setSubmitting(false);
        }
    };

    const handleDelete = async (id: string, name: string) => {
        const confirmPhrase = "delete";
        const input = window.prompt(`To delete ${name.toUpperCase()}, type "${confirmPhrase}" below:`);

        if (input !== confirmPhrase) return;

        setSubmitting(true);
        try {
            await clientService.deleteClient(id);
            setIsDetailOpen(false);
            setIsModalOpen(false);
            await refreshData();
        } catch (err: any) {
            console.error('Delete failed:', err);
            alert(`Error: ${err.message}`);
        } finally {
            setSubmitting(false);
        }
    };

    const filteredClients = clients.filter(c => {
        const matchesSearch = c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
            c.id.toLowerCase().includes(searchQuery.toLowerCase());
        const matchesFilter = statusFilter === 'all' || c.status === statusFilter;
        return matchesSearch && matchesFilter;
    });

    return (
        <div className="space-y-12 pb-20">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                    <h2 className="text-2xl font-black uppercase tracking-tight">Clients Directory</h2>
                    <p className="text-[10px] text-gray-500 mt-1 uppercase tracking-widest font-bold">Managing the deployment of all client stores.</p>
                </div>
                <div className="flex items-center gap-4">
                    <div className="flex bg-white/5 p-1 rounded-xl">
                        {(['all', 'active', 'trial', 'deactivated'] as const).map(f => (
                            <button
                                key={f}
                                onClick={() => setStatusFilter(f)}
                                className={`px-4 h-8 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${statusFilter === f ? 'bg-primary text-black' : 'text-gray-500 hover:text-white'}`}
                            > {f} </button>
                        ))}
                    </div>
                    <div className="relative group w-64">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 group-focus-within:text-primary transition-colors" size={16} />
                        <input
                            placeholder="Find client ID..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full h-10 bg-surface border border-white/5 rounded-xl pl-10 pr-4 outline-none focus:border-primary/30 transition-all text-[11px]"
                        />
                    </div>
                    <Button size="sm" leftIcon={<Plus size={16} />} onClick={() => {
                        setIsEditing(false);
                        setIsModalOpen(true);
                        setIsNewUser(false);
                        setSelectedUserId('');
                        setSelectedPlanId('');
                        setUserPassword('');
                        setConfigInput('');
                        setFormData({
                            id: '',
                            name: '',
                            folderPath: '',
                            status: 'trial',
                            packageType: 'full_suite',
                            services: [],
                            versions: { admin: 'v1.0.0', customer: 'v1.0.0' },
                            billing: { fullName: '', email: '', phone: '', address: '', city: '', country: 'Pakistan', card: { nameOnCard: '', cardNumber: '', expiry: '', cvc: '' } },
                            plan: { type: 'Trial', startDate: Timestamp.now(), expiryDate: Timestamp.now(), price: 0 },
                            config: { envRaw: '', indexCssRaw: '', restaurantTsRaw: '', publicAssetsLink: '' },
                            paymentHistory: [],
                            requests: [],
                            createdAt: Timestamp.now(),
                            updatedAt: Timestamp.now()
                        });
                    }}>Add New Client</Button>
                </div>
            </div>

            {/* High Density Table */}
            <div className="bg-surface border border-white/5 rounded-[1.5rem] overflow-hidden shadow-2xl">
                <div className="overflow-x-auto">
                    <table className="w-full border-collapse">
                        <thead>
                            <tr className="border-b border-white/5 bg-white/[0.02]">
                                <th className="px-4 py-3 text-left text-[10px] font-black text-gray-500 uppercase tracking-widest">Store Registry</th>
                                <th className="px-4 py-3 text-left text-[10px] font-black text-gray-500 uppercase tracking-widest">Subscription Plan</th>
                                <th className="px-4 py-3 text-left text-[10px] font-black text-gray-500 uppercase tracking-widest">Billing Cycle</th>
                                <th className="px-4 py-3 text-left text-[10px] font-black text-gray-500 uppercase tracking-widest">Protocol Stats</th>
                                <th className="px-4 py-3 text-right text-[10px] font-black text-gray-500 uppercase tracking-widest">Matrix Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                            {loading ? (
                                <tr>
                                    <td colSpan={6} className="p-20 text-center">
                                        <div className="flex flex-col items-center gap-4">
                                            <Loader2 className="w-8 h-8 animate-spin text-primary" />
                                            <span className="text-gray-500 font-bold uppercase tracking-widest text-xs">Accessing Client Registry...</span>
                                        </div>
                                    </td>
                                </tr>
                            ) : filteredClients.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="p-20 text-center text-gray-500">No clients found in current sector.</td>
                                </tr>
                            ) : filteredClients.map((client) => {
                                const expiry = getExpiryStatus(client.plan?.expiryDate);
                                return (
                                    <tr
                                        key={client.id}
                                        onClick={() => {
                                            setFormData(client);
                                            setSelectedUserId(client.userId || '');
                                            setIsEditing(true);
                                            setIsDetailOpen(true);
                                        }}
                                        className="group hover:bg-white/[0.02] transition-colors cursor-pointer"
                                    >
                                        <td className="px-4 py-3">
                                            <div className="flex items-center gap-3">
                                                <div className="w-8 h-8 rounded-lg bg-black flex items-center justify-center font-bold text-primary border border-white/5 text-xs">
                                                    {(client.name || '??').substring(0, 2).toUpperCase()}
                                                </div>
                                                <div>
                                                    <div className="text-[11px] font-black text-white group-hover:text-primary transition-colors tracking-tight">{(client.name || 'UNNAMED CLIENT').toUpperCase()}</div>
                                                    <div className="text-[9px] text-gray-400 font-bold font-mono flex items-center gap-1 opacity-90">
                                                        <Server size={9} /> {client.id}
                                                    </div>
                                                    <div className="mt-1 flex items-center gap-2">
                                                        <span className="text-[7px] font-bold text-gray-600 uppercase">Card Identity:</span>
                                                        <Badge variant={getCardExpiryStatus(client.billing?.card?.expiry || '').variant} className="text-[6px] h-3 px-1">
                                                            {getCardExpiryStatus(client.billing?.card?.expiry || '').label}
                                                        </Badge>
                                                    </div>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="flex flex-col gap-1">
                                                <Badge variant={getStatusVariant(client.status)} className="h-4 px-2 text-[8px] font-black w-fit uppercase tracking-widest">
                                                    {client.status}
                                                </Badge>
                                                <div className="text-[10px] font-black text-gray-300">
                                                    Package: <span className="text-white uppercase tracking-tighter">{client.packageType ? client.packageType.replace('_', ' ') : 'N/A'}</span>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="flex flex-col gap-0.5">
                                                <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                                                    {(client.plan?.price || 0).toLocaleString()} <span className="text-[8px] text-gray-500 font-normal">/ {client.plan?.type}</span>
                                                </div>
                                                <div className="flex items-center gap-1">
                                                    <Badge variant={expiry.variant} className="text-[7px] h-3.5 px-1.5 opacity-80">
                                                        {expiry.label}
                                                    </Badge>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 text-left">
                                            <div className="flex flex-col gap-1">
                                                <div className="flex items-center gap-1.5 text-gray-400 font-bold text-[9px]">
                                                    <Flame size={10} className="text-primary" />
                                                    Admin: {client.versions?.admin || 'v1.0.0'}
                                                </div>
                                                {client.requests && client.requests.length > 0 ? (
                                                    <div className="flex items-center gap-1.5 text-orange-500 font-black text-[9px]">
                                                        <History size={10} />
                                                        {client.requests.length} REQ PENDING
                                                    </div>
                                                ) : (
                                                    <div className="flex items-center gap-1.5 text-gray-600 font-black text-[9px]">
                                                        <CheckCircle2 size={10} />
                                                        CLEAR
                                                    </div>
                                                )}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                                            <div className="flex items-center justify-end gap-2">
                                                <Button
                                                    size="sm"
                                                    variant="secondary"
                                                    className="h-8 w-8 p-0 border-white/5 bg-white/5 flex items-center justify-center group/btn hover:bg-primary hover:border-transparent transition-all"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        const clientWithConfigs = {
                                                            ...client,
                                                            firebaseConfig: client.firebaseConfig || { apiKey: '', authDomain: '', projectId: '', storageBucket: '', messagingSenderId: '', appId: '', measurementId: '' },
                                                            appConfig: client.appConfig || { appTitle: '', appName: '', appDescription: '', themeColor: '#B8860B', adminSiteId: '', googleClientId: '' }
                                                        };
                                                        setFormData(clientWithConfigs);
                                                        setSelectedUserId(client.userId || '');
                                                        setIsEditing(true);
                                                        setIsModalOpen(true);
                                                        setConfigInput('');
                                                    }}
                                                >
                                                    <Edit3 size={14} className="text-gray-400 group-hover/btn:text-black" />
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="secondary"
                                                    className="h-8 w-8 p-0 border-white/5 bg-white/5 flex items-center justify-center group/btn hover:bg-red-500 hover:border-transparent transition-all"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        handleDelete(client.id, client.name);
                                                    }}
                                                >
                                                    <Trash2 size={14} className="text-red-500 group-hover/btn:text-white" />
                                                </Button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* SlideOver for Detailed Client View */}
            <SlideOver
                isOpen={isDetailOpen}
                onClose={() => setIsDetailOpen(false)}
                title={formData.name || 'Client Configuration'}
                description={`Client ID: ${formData.id}`}
            >
                <div className="space-y-8 pb-10">
                    <section className="p-4 bg-primary/5 border border-primary/10 rounded-2xl flex items-center justify-between">
                        <div>
                            <h4 className="text-xs font-black text-primary uppercase tracking-widest">Protocol Metadata</h4>
                            <p className="text-[10px] text-gray-500 font-bold uppercase">Identity & Billing Registry</p>
                        </div>
                        <Button
                            size="sm"
                            variant="primary"
                            className="h-9 px-4 text-[10px] font-black uppercase tracking-widest"
                            onClick={() => setIsModalOpen(true)}
                        >
                            Edit Identity
                        </Button>
                    </section>
                    <section className="space-y-4">
                        <div className="flex items-center gap-2 text-orange-500 font-bold uppercase tracking-[0.2em] text-[10px]">
                            <History size={12} /> Extraction History (Payments)
                        </div>
                        <div className="bg-black/20 rounded-2xl border border-white/5 p-4 space-y-3">
                            {formData.paymentHistory && formData.paymentHistory.length > 0 ? formData.paymentHistory.map((pay: any) => (
                                <div key={pay.id} className="flex items-center justify-between py-2 border-b border-white/[0.02] last:border-0">
                                    <div className="flex items-center gap-3">
                                        <div className="w-8 h-8 rounded-lg bg-green-500/10 flex items-center justify-center text-green-500">
                                            <CreditCard size={14} />
                                        </div>
                                        <div>
                                            <div className="text-[11px] font-bold">Extraction Successful</div>
                                            <div className="text-[9px] text-gray-500">{pay.date.toDate().toLocaleDateString()}</div>
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <div className="text-xs font-black text-white">{pay.amount.toLocaleString()}</div>
                                        <Badge variant="success" className="text-[7px] h-3 px-1">{pay.status}</Badge>
                                    </div>
                                </div>
                            )) : (
                                <div className="text-[10px] text-gray-500 text-center py-4 font-bold uppercase">No payment metadata found.</div>
                            )}
                        </div>
                    </section>

                    <section className="space-y-4">
                        <div className="flex items-center gap-2 text-primary font-bold uppercase tracking-[0.2em] text-[10px]">
                            <Box size={12} /> Protocol Overrider (RAW)
                        </div>
                        <div className="space-y-3">
                            <div className="space-y-1">
                                <label className="text-[9px] font-bold text-gray-500 uppercase tracking-widest pl-1">.env Configuration</label>
                                <textarea
                                    className="w-full h-24 bg-black/40 border border-white/5 rounded-xl p-3 text-[10px] font-mono outline-none focus:border-primary/20 transition-all resize-none text-white"
                                    value={formData.config?.envRaw || ''}
                                    onChange={(e) => setFormData({ ...formData, config: { ...(formData.config || { envRaw: '', indexCssRaw: '', restaurantTsRaw: '' }), envRaw: e.target.value } })}
                                    placeholder="KEY=VALUE"
                                />
                            </div>
                            <div className="space-y-1">
                                <label className="text-[9px] font-bold text-gray-500 uppercase tracking-widest pl-1">index.css (Styling)</label>
                                <textarea
                                    className="w-full h-24 bg-black/40 border border-white/5 rounded-xl p-3 text-[10px] font-mono outline-none focus:border-primary/20 transition-all resize-none text-white"
                                    value={formData.config?.indexCssRaw || ''}
                                    onChange={(e) => setFormData({ ...formData, config: { ...(formData.config || { envRaw: '', indexCssRaw: '', restaurantTsRaw: '' }), indexCssRaw: e.target.value } })}
                                    placeholder=":root { --primary: #... }"
                                />
                            </div>
                            <div className="space-y-1">
                                <label className="text-[9px] font-bold text-gray-500 uppercase tracking-widest pl-1">restaurant.ts (Data)</label>
                                <textarea
                                    className="w-full h-24 bg-black/40 border border-white/5 rounded-xl p-3 text-[10px] font-mono outline-none focus:border-primary/20 transition-all resize-none text-white"
                                    value={formData.config?.restaurantTsRaw || ''}
                                    onChange={(e) => setFormData({ ...formData, config: { ...(formData.config || { envRaw: '', indexCssRaw: '', restaurantTsRaw: '' }), restaurantTsRaw: e.target.value } })}
                                    placeholder="export const restaurant = { ... }"
                                />
                            </div>
                            <div className="space-y-4 pt-4 border-t border-white/5">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2 text-primary font-bold uppercase tracking-[0.2em] text-[10px]">
                                        <Globe size={12} /> Ecosystem Smart Configurator
                                    </div>
                                    <Badge variant="primary" className="text-[7px]">v2.0 Parser</Badge>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[9px] font-bold text-gray-400 uppercase tracking-widest pl-1">
                                        Paste .env Keys or JSON Object
                                    </label>
                                    <textarea
                                        className="w-full h-48 bg-black/60 border border-primary/20 rounded-2xl p-4 text-[11px] font-mono outline-none focus:border-primary/50 transition-all resize-none text-white shadow-inner"
                                        value={configInput || (formData.firebaseConfig ? JSON.stringify({
                                            ...formData.firebaseConfig,
                                            ...(formData.appConfig || {})
                                        }, null, 2) : '')}
                                        onChange={(e) => parseSmartConfig(e.target.value)}
                                        placeholder="VITE_FIREBASE_API_KEY=...&#10;VITE_APP_TITLE=...&#10;OR paste Firebase JSON object"
                                    />
                                    <div className="grid grid-cols-2 gap-3 mt-2">
                                        <div className="p-3 bg-white/5 rounded-xl border border-white/5">
                                            <p className="text-[8px] text-gray-500 uppercase font-black mb-1">Active Identity</p>
                                            <p className="text-[10px] text-white font-bold truncate">{formData.appConfig?.appTitle || 'Default Title'}</p>
                                        </div>
                                        <div className="p-3 bg-white/5 rounded-xl border border-white/5">
                                            <p className="text-[8px] text-gray-500 uppercase font-black mb-1">Theme / Brand</p>
                                            <div className="flex items-center gap-2">
                                                <div className="size-3 rounded-full" style={{ backgroundColor: formData.appConfig?.themeColor || '#B8860B' }}></div>
                                                <p className="text-[10px] text-white font-mono">{formData.appConfig?.themeColor || '#B8860B'}</p>
                                            </div>
                                        </div>
                                    </div>
                                    <p className="text-[8px] text-gray-500 px-1 mt-1 leading-relaxed">
                                        Smart Parser automatically detects .env variable blocks and structured JSON. Newlines are handled automatically (Alhumdullilah).
                                    </p>
                                </div>
                            </div>
                            <div className="grid grid-cols-1 gap-2 pt-2">
                                {formData.services && formData.services.length > 0 ? formData.services.map((service) => (
                                    <a key={service.id} href={service.url} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between p-4 bg-white/5 border border-white/10 rounded-xl hover:bg-primary/10 hover:border-primary/20 transition-all group/link">
                                        <div className="flex items-center gap-3">
                                            <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
                                                {service.type === 'website' ? <Eye size={14} /> : <Server size={14} />}
                                            </div>
                                            <div>
                                                <div className="text-[10px] font-black text-white uppercase tracking-wider">{service.name}</div>
                                                <div className="text-[8px] text-gray-500 font-bold uppercase">{service.type} • {service.price.toLocaleString()}</div>
                                            </div>
                                        </div>
                                        <ChevronRight size={14} className="text-gray-600 group-hover/link:text-primary group-hover/link:translate-x-1 transition-all" />
                                    </a>
                                )) : (
                                    <div className="text-[9px] text-gray-500 font-bold uppercase text-center py-2 italic">No active services deployed.</div>
                                )}
                            </div>
                        </div>
                    </section>

                    <section className="space-y-4">
                        <div className="flex items-center gap-2 text-orange-500 font-bold uppercase tracking-[0.2em] text-[10px]">
                            <History size={12} /> Service Request Ledger
                        </div>
                        <div className="space-y-2">
                            {formData.requests && formData.requests.length > 0 ? formData.requests.map((req: any, idx: number) => (
                                <div key={idx} className="bg-black/20 rounded-xl border border-white/5 p-3 flex items-center justify-between group/req">
                                    <div className="flex items-center gap-3">
                                        <Clock size={12} className="text-gray-500" />
                                        <div>
                                            <div className="text-[10px] font-bold group-hover/req:text-primary transition-colors">{req.title}</div>
                                            <div className="text-[8px] text-gray-500">{req.createdAt.toDate().toLocaleDateString()}</div>
                                        </div>
                                    </div>
                                    <Badge variant={req.status === 'completed' ? 'success' : 'warning'} className="text-[8px] px-2 h-4">
                                        {req.status}
                                    </Badge>
                                </div>
                            )) : (
                                <div className="bg-black/20 rounded-xl border border-white/5 p-4 text-center text-[9px] font-bold text-gray-600 uppercase">Request buffer empty.</div>
                            )}
                        </div>
                    </section>

                    <section className="space-y-4 pt-6 border-t border-white/5">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 text-primary font-bold uppercase tracking-[0.2em] text-[10px]">
                                <Plus size={12} /> Log Protocol Request
                            </div>
                            <Badge variant="neutral" className="text-[7px]">Manual Entry</Badge>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <Button
                                size="sm"
                                variant="secondary"
                                className="h-8 text-[9px] border-white/5"
                                onClick={async () => {
                                    const req = {
                                        id: `req_${Math.random().toString(36).substr(2, 9)}`,
                                        title: 'Admin Site Request',
                                        status: 'pending',
                                        createdAt: Timestamp.now()
                                    } as any;
                                    const updatedRequests = [req, ...(formData.requests || [])];
                                    await clientService.updateClient(formData.id, { requests: updatedRequests });
                                    await refreshData();
                                    setFormData({ ...formData, requests: updatedRequests });
                                    alert('Admin Request Logged');
                                }}
                            > + Admin Client </Button>
                            <Button
                                size="sm"
                                variant="secondary"
                                className="h-8 text-[9px] border-white/5"
                                onClick={async () => {
                                    const req = {
                                        id: `req_${Math.random().toString(36).substr(2, 9)}`,
                                        title: 'Full Suite Request',
                                        status: 'pending',
                                        createdAt: Timestamp.now()
                                    } as any;
                                    const updatedRequests = [req, ...(formData.requests || [])];
                                    await clientService.updateClient(formData.id, { requests: updatedRequests });
                                    await refreshData();
                                    setFormData({ ...formData, requests: updatedRequests });
                                    alert('Full Suite Request Logged');
                                }}
                            > + Full Suite Client </Button>
                        </div>
                    </section>

                    <div className="flex flex-col gap-3">
                        <Button
                            variant="primary"
                            className="w-full h-12 font-black tracking-widest text-[11px]"
                            isLoading={submitting}
                            onClick={handleAction}
                        > COMMIT CLIENT CONFIGURATION </Button>

                        <div className="pt-6 mt-6 border-t border-white/5 space-y-4">
                            <div className="flex items-center gap-2 text-red-500 font-bold uppercase tracking-[0.2em] text-[10px]">
                                <AlertTriangle size={12} /> Dangerous Sector
                            </div>
                            <Button
                                variant="secondary"
                                className="w-full h-10 border-red-500/20 text-red-500 hover:bg-red-500 hover:text-white transition-all font-black tracking-widest text-[10px]"
                                isLoading={submitting}
                                onClick={() => handleDelete(formData.id, formData.name)}
                            > PURGE CLIENT DATA </Button>
                        </div>
                    </div>
                </div>
            </SlideOver>

            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={isEditing ? 'Edit Client Profile' : 'Add New Client'}
                description="Populating global registry with identity and billing metadata."
                size="xl"
            >
                <div className="space-y-8 py-4 custom-scrollbar max-h-[70vh] overflow-y-auto px-4">
                    <section className="space-y-4">
                        <div className="flex items-center gap-2 border-b border-white/5 pb-2">
                            <Box className="text-primary" size={16} />
                            <h3 className="text-sm font-bold uppercase tracking-widest text-primary">Identity Matrix</h3>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-left">
                            <Input label="Registry Name" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="REST-001" />
                            <Input label="Client ID (Unique)" value={formData.id} onChange={(e) => setFormData({ ...formData, id: e.target.value })} placeholder="client_slug" disabled={isEditing} />
                            <div className="md:col-span-2 space-y-4 bg-black/20 p-6 rounded-2xl border border-white/5">
                                <div className="flex items-center gap-2 border-b border-white/5 pb-2 mb-4">
                                    <Globe className="text-primary" size={14} />
                                    <h4 className="text-[10px] font-black uppercase tracking-widest text-primary">Services Deployment Registry</h4>
                                </div>

                                <div className="space-y-3">
                                    {formData.services?.map((s, idx) => (
                                        <div key={idx} className="flex items-center justify-between p-3 bg-white/5 rounded-xl border border-white/5 group">
                                            <div className="flex items-center gap-3">
                                                <div className="w-8 h-8 rounded-lg bg-black flex items-center justify-center text-primary font-bold"> {s.type.charAt(0).toUpperCase()} </div>
                                                <div>
                                                    <div className="text-[10px] font-black text-white">{s.name.toUpperCase()}</div>
                                                    <div className="text-[8px] text-gray-500 font-bold uppercase">{s.type} • {s.price.toLocaleString()}</div>
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => setFormData({ ...formData, services: formData.services.filter((_, i) => i !== idx) })}
                                                className="p-2 text-gray-500 hover:text-red-500 transition-colors"
                                            > <Trash2 size={14} /> </button>
                                        </div>
                                    ))}

                                    <div className="pt-4 grid grid-cols-1 md:grid-cols-4 gap-3">
                                        <div className="md:col-span-2">
                                            <Input
                                                label="Service Name"
                                                value={newService.name}
                                                onChange={(e) => setNewService({ ...newService, name: e.target.value })}
                                                placeholder="e.g. Delivery Site"
                                                className="h-9 text-xs"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1.5 block">Type</label>
                                            <select
                                                className="w-full h-9 bg-white/5 border border-white/5 rounded-xl px-3 text-[10px] font-bold outline-none focus:border-primary/20 text-white"
                                                value={newService.type}
                                                onChange={(e) => setNewService({ ...newService, type: e.target.value as any })}
                                            >
                                                <option value="website" className="bg-dark text-white">Website</option>
                                                <option value="admin" className="bg-dark text-white">Dashboard</option>
                                                <option value="pos" className="bg-dark text-white">POS System</option>
                                                <option value="mobile" className="bg-dark text-white">Mobile App</option>
                                            </select>
                                        </div>
                                        <div>
                                            <Input
                                                label="Price "
                                                type="number"
                                                value={newService.price}
                                                onChange={(e) => setNewService({ ...newService, price: Number(e.target.value) })}
                                                placeholder="5000"
                                                className="h-9 text-xs"
                                            />
                                        </div>
                                        <div className="md:col-span-3">
                                            <Input
                                                label="Service URL"
                                                value={newService.url}
                                                onChange={(e) => setNewService({ ...newService, url: e.target.value })}
                                                placeholder="https://..."
                                                className="h-9 text-xs"
                                            />
                                        </div>
                                        <div className="flex items-end">
                                            <Button
                                                type="button"
                                                variant="secondary"
                                                className="w-full h-9 text-[10px] font-black uppercase tracking-widest border-primary/20 text-primary hover:bg-primary hover:text-black"
                                                onClick={() => {
                                                    if (!newService.name || !newService.url) return;
                                                    setFormData({
                                                        ...formData,
                                                        services: [...(formData.services || []), { ...newService, id: Math.random().toString(36).substr(2, 9), status: 'active', createdAt: Timestamp.now() as any }]
                                                    });
                                                    setNewService({ name: '', type: 'website', url: '', price: 0 });
                                                }}
                                            > Add Service </Button>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="md:col-span-2 space-y-4 bg-black/20 p-4 rounded-2xl border border-white/5">
                                <div className="flex items-center justify-between">
                                    <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Client User Account</label>
                                    <button
                                        type="button"
                                        onClick={() => setIsNewUser(!isNewUser)}
                                        className="text-[10px] text-primary font-bold uppercase tracking-widest hover:underline"
                                    >
                                        {isNewUser ? 'Select Existing User' : 'Create New User'}
                                    </button>
                                </div>

                                {isNewUser ? (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <Input
                                            label="Full Name"
                                            value={formData.billing?.fullName}
                                            onChange={(e) => setFormData({ ...formData, billing: { ...formData.billing, fullName: e.target.value } })}
                                        />
                                        <Input
                                            label="Email Address"
                                            value={formData.billing?.email}
                                            onChange={(e) => setFormData({ ...formData, billing: { ...formData.billing, email: e.target.value } })}
                                        />
                                        <Input
                                            label="Initial Password"
                                            type="password"
                                            value={userPassword}
                                            onChange={(e) => setUserPassword(e.target.value)}
                                            placeholder="••••••••"
                                        />
                                    </div>
                                ) : (
                                    <div className="space-y-1.5">
                                        <select
                                            className="w-full h-10 bg-white/5 border border-white/5 rounded-xl px-4 text-xs outline-none focus:border-primary/20 appearance-none text-white font-bold"
                                            value={selectedUserId}
                                            onChange={(e) => {
                                                const user = users.find(u => u.uid === e.target.value);
                                                setSelectedUserId(e.target.value);
                                                if (user) {
                                                    setFormData({
                                                        ...formData,
                                                        billing: {
                                                            ...formData.billing,
                                                            fullName: user.name,
                                                            email: user.email
                                                        }
                                                    });
                                                }
                                            }}
                                        >
                                            <option value="" className="bg-dark">Select a Registered User</option>
                                            {users.map(u => (
                                                <option key={u.uid} value={u.uid} className="bg-dark">{u.name} ({u.email})</option>
                                            ))}
                                        </select>
                                    </div>
                                )}
                            </div>

                            <div className="space-y-1.5 text-left">
                                <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Store Status</label>
                                <div className="flex bg-white/5 p-1 rounded-xl w-fit">
                                    {(['active', 'trial', 'deactivated'] as const).map(s => (
                                        <button
                                            key={s}
                                            type="button"
                                            onClick={() => setFormData({ ...formData, status: s })}
                                            className={`px-4 h-8 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${formData.status === s ? 'bg-primary text-black' : 'text-gray-500 hover:text-white'}`}
                                        > {s} </button>
                                    ))}
                                </div>
                            </div>

                            <div className="space-y-4">
                                <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Protocol Versioning</label>
                                <div className="grid grid-cols-2 gap-4">
                                    <Input
                                        label="Admin Version"
                                        value={formData.versions?.admin || 'v1.0.0'}
                                        onChange={(e) => setFormData({ ...formData, versions: { ...(formData.versions || { admin: 'v1.0.0', customer: 'v1.0.0' }), admin: e.target.value } })}
                                        placeholder="v1.0.0"
                                        className="h-9 text-xs"
                                    />
                                    <Input
                                        label="Cust Version"
                                        value={formData.versions?.customer || 'v1.0.0'}
                                        onChange={(e) => setFormData({ ...formData, versions: { ...(formData.versions || { admin: 'v1.0.0', customer: 'v1.0.0' }), customer: e.target.value } })}
                                        placeholder="v1.0.0"
                                        className="h-9 text-xs"
                                    />
                                </div>
                            </div>

                            <div className="md:col-span-2 space-y-4 pt-4 border-t border-white/5">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2 text-primary font-bold uppercase tracking-[0.2em] text-[10px]">
                                        <Globe size={12} /> Ecosystem Smart Configurator
                                    </div>
                                    <Badge variant="primary" className="text-[7px]">v2.0 Parser</Badge>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[9px] font-bold text-gray-500 uppercase tracking-widest pl-1">
                                        Paste .env Keys or JSON Object
                                    </label>
                                    <textarea
                                        className="w-full h-40 bg-white/[0.02] border border-white/10 rounded-2xl p-4 text-[11px] font-mono outline-none focus:border-primary/50 transition-all resize-none text-white"
                                        value={configInput || (formData.firebaseConfig ? JSON.stringify({
                                            ...formData.firebaseConfig,
                                            ...(formData.appConfig || {})
                                        }, null, 2) : '')}
                                        onChange={(e) => parseSmartConfig(e.target.value)}
                                        placeholder="VITE_FIREBASE_API_KEY=...&#10;VITE_APP_TITLE=...&#10;OR paste Firebase JSON object"
                                    />
                                    <div className="grid grid-cols-2 gap-3 mt-2">
                                        <div className="p-3 bg-white/[0.03] rounded-xl border border-white/5">
                                            <p className="text-[8px] text-gray-500 uppercase font-black mb-1">Detected Title</p>
                                            <p className="text-[10px] text-white font-bold truncate">{formData.appConfig?.appTitle || '---'}</p>
                                        </div>
                                        <div className="p-3 bg-white/[0.03] rounded-xl border border-white/5">
                                            <p className="text-[8px] text-gray-500 uppercase font-black mb-1">Detected Brand</p>
                                            <div className="flex items-center gap-2">
                                                <div className="size-3 rounded-full" style={{ backgroundColor: formData.appConfig?.themeColor || '#B8860B' }}></div>
                                                <p className="text-[10px] text-white font-mono">{formData.appConfig?.themeColor || '#B8860B'}</p>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </section>

                    <section className="space-y-4 pt-4">
                        <div className="flex items-center gap-2 border-b border-white/5 pb-2">
                            <Calendar className="text-blue-500" size={16} />
                            <h3 className="text-sm font-bold uppercase tracking-widest text-blue-500">Subscription & Contact</h3>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-left">
                            <Input className="h-9 text-xs" label="Owner Name" value={formData.billing?.fullName || ''} onChange={(e) => setFormData({ ...formData, billing: { ...(formData.billing || { fullName: '', email: '', phone: '', address: '', city: '', country: 'Pakistan', card: { nameOnCard: '', cardNumber: '', expiry: '', cvc: '' } }), fullName: e.target.value } })} icon={Users} />
                            <Input className="h-9 text-xs" label="Email Address" value={formData.billing?.email || ''} onChange={(e) => setFormData({ ...formData, billing: { ...(formData.billing || { fullName: '', email: '', phone: '', address: '', city: '', country: 'Pakistan', card: { nameOnCard: '', cardNumber: '', expiry: '', cvc: '' } }), email: e.target.value } })} />
                            <Input className="h-9 text-xs" label="Phone Number" value={formData.billing?.phone || ''} onChange={(e) => setFormData({ ...formData, billing: { ...(formData.billing || { fullName: '', email: '', phone: '', address: '', city: '', country: 'Pakistan', card: { nameOnCard: '', cardNumber: '', expiry: '', cvc: '' } }), phone: e.target.value } })} />

                            <div className="space-y-1.5 text-left">
                                <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Connect Ecosystem Plan</label>
                                <select
                                    className="w-full h-10 bg-white/5 border border-white/5 rounded-xl px-4 text-xs outline-none focus:border-primary/20 appearance-none text-white font-bold"
                                    value={selectedPlanId}
                                    onChange={(e) => {
                                        const plan = plans.find(p => p.id === e.target.value);
                                        setSelectedPlanId(e.target.value);
                                        if (plan) {
                                            setFormData({
                                                ...formData,
                                                plan: {
                                                    ...formData.plan,
                                                    type: plan.billingCycle === 'monthly' ? 'Monthly' : 'Yearly',
                                                    price: plan.price
                                                }
                                            });
                                        }
                                    }}
                                >
                                    <option value="" className="bg-dark">Select a Predefined Plan</option>
                                    {plans.map(p => (
                                        <option key={p.id} value={p.id} className="bg-dark">{p.name} (PKR {p.price.toLocaleString()})</option>
                                    ))}
                                </select>
                            </div>

                            <div className="space-y-1.5 text-left">
                                <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Plan Type (Interval)</label>
                                <select
                                    className="w-full h-10 bg-white/5 border border-white/5 rounded-xl px-4 text-xs outline-none focus:border-primary/20 appearance-none text-white font-bold"
                                    value={formData.plan?.type || 'Monthly'}
                                    onChange={(e) => setFormData({ ...formData, plan: { ...(formData.plan || { type: 'Monthly', price: 0, startDate: Timestamp.now(), expiryDate: Timestamp.now() }), type: e.target.value as any } })}
                                >
                                    <option value="Trial" className="bg-dark">Trial</option>
                                    <option value="Monthly" className="bg-dark">Monthly</option>
                                    <option value="Yearly" className="bg-dark">Yearly</option>
                                    <option value="Enterprise" className="bg-dark">Enterprise</option>
                                </select>
                            </div>
                            <Input
                                className="h-9 text-xs"
                                label="Custom Negotiated price (PKR)"
                                type="number"
                                value={formData.plan?.price || 0}
                                onChange={(e) => setFormData({ ...formData, plan: { ...(formData.plan || { type: 'Monthly', price: 0, startDate: Timestamp.now(), expiryDate: Timestamp.now() }), price: Number(e.target.value) } })}
                                placeholder="5000"
                                icon={Flame}
                            />
                            <Input
                                className="h-9 text-xs"
                                label="Protocol Expiry Date"
                                type="date"
                                value={formData.plan?.expiryDate ? (formData.plan.expiryDate.toDate().toISOString().split('T')[0]) : ''}
                                onChange={(e) => setFormData({ ...formData, plan: { ...(formData.plan || { type: 'Monthly', price: 0, startDate: Timestamp.now(), expiryDate: Timestamp.now() }), expiryDate: Timestamp.fromDate(new Date(e.target.value)) } })}
                            />
                        </div>
                    </section>

                    <section className="space-y-4 pt-4">
                        <div className="flex items-center gap-2 border-b border-white/5 pb-2">
                            <CreditCard className="text-primary" size={16} />
                            <h3 className="text-sm font-bold uppercase tracking-widest text-primary">Card Global Identity</h3>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-left">
                            <Input
                                className="h-9 text-xs"
                                label="Card Holder Name"
                                value={formData.billing?.card?.nameOnCard || ''}
                                onChange={(e) => setFormData({ ...formData, billing: { ...(formData.billing || {}), card: { ...(formData.billing?.card || {}), nameOnCard: e.target.value } } as any })}
                                placeholder="e.g. Abdullah Dev"
                            />
                            <Input
                                className="h-9 text-xs"
                                label="Card Number (Matrix)"
                                value={formData.billing?.card?.cardNumber || ''}
                                onChange={(e) => setFormData({ ...formData, billing: { ...(formData.billing || {}), card: { ...(formData.billing?.card || {}), cardNumber: e.target.value } } as any })}
                                placeholder="**** **** **** ****"
                            />
                            <div className="grid grid-cols-2 gap-4">
                                <Input
                                    className="h-9 text-xs"
                                    label="EXP (MM/YY)"
                                    value={formData.billing?.card?.expiry || ''}
                                    onChange={(e) => setFormData({ ...formData, billing: { ...(formData.billing || {}), card: { ...(formData.billing?.card || {}), expiry: e.target.value } } as any })}
                                    placeholder="12/26"
                                />
                                <Input
                                    className="h-9 text-xs"
                                    label="CVC Code"
                                    value={formData.billing?.card?.cvc || ''}
                                    onChange={(e) => setFormData({ ...formData, billing: { ...(formData.billing || {}), card: { ...(formData.billing?.card || {}), cvc: e.target.value } } as any })}
                                    placeholder="***"
                                />
                            </div>
                            <div className="md:col-span-2 grid grid-cols-1 md:grid-cols-3 gap-4 border-t border-white/5 pt-4">
                                <Input
                                    className="h-9 text-xs"
                                    label="Street Address"
                                    value={formData.billing?.address || ''}
                                    onChange={(e) => setFormData({ ...formData, billing: { ...(formData.billing || {}), address: e.target.value } } as any)}
                                />
                                <Input className="h-9 text-xs" label="City" value={formData.billing?.city || ''} onChange={(e) => setFormData({ ...formData, billing: { ...(formData.billing || {}), city: e.target.value } } as any)} />
                                <Input className="h-9 text-xs" label="Country" value={formData.billing?.country || 'Pakistan'} onChange={(e) => setFormData({ ...formData, billing: { ...(formData.billing || {}), country: e.target.value } } as any)} />
                            </div>
                        </div>
                    </section>

                    <div className="flex gap-3 pt-6">
                        <Button
                            className="flex-1 h-12 text-xs font-black uppercase tracking-widest"
                            isLoading={submitting}
                            onClick={handleAction}
                        >
                            {isEditing ? 'UPDATE CLIENT DATA' : 'SAVE NEW CLIENT'}
                        </Button>
                        <Button
                            variant="secondary"
                            className="h-12 px-6 text-xs uppercase font-bold"
                            onClick={() => setIsModalOpen(false)}
                        > Cancel </Button>
                    </div>
                </div>
            </Modal>
        </div>
    );
};

export default Clients;
