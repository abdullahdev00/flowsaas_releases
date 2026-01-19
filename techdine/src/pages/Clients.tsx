import React, { useState, useEffect } from 'react';
import {
    Plus,
    Search,
    Zap,
    ShieldOff,
    MoreVertical,
    Loader2,
    Server,
    CreditCard,
    Globe,
    Box,
    Flame
} from 'lucide-react';
import { Timestamp } from 'firebase/firestore';
import { clientService, Client } from '../services/clientService';
import { Button } from '../components/shared/Button';
import { Input } from '../components/shared/Input';
import { Badge } from '../components/shared/Badge';
import { Modal } from '../components/shared/Modal';

const Clients: React.FC = () => {
    const [clients, setClients] = useState<Client[]>([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [actionLoading, setActionLoading] = useState<string | null>(null);

    const [formData, setFormData] = useState({
        id: '',
        name: '',
        folderPath: '',
        versions: {
            admin: 'v2.0.0',
            customer: 'v1.5.0'
        },
        billing: {
            fullName: '',
            email: '',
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
            type: 'Monthly' as Client['plan']['type'],
            price: 5000,
            durationMonths: 1
        },
        firebaseConfig: {
            apiKey: '',
            authDomain: '',
            projectId: '',
            storageBucket: '',
            messagingSenderId: '',
            appId: '',
            measurementId: '',
            googleClientId: '',
            adminSiteId: ''
        },
        appConfig: {
            title: '',
            name: '',
            description: '',
            themeColor: '#B8860B'
        }
    });

    useEffect(() => {
        loadClients();
    }, []);

    const loadClients = async () => {
        try {
            const data = await clientService.getAllClients();
            setClients(data);
        } catch (err) {
            console.error('Error loading clients:', err);
        } finally {
            setLoading(false);
        }
    };

    const handleAction = async () => {
        setSubmitting(true);
        try {
            const expiryDate = new Date();
            expiryDate.setMonth(expiryDate.getMonth() + formData.plan.durationMonths);

            const clientData: Client = {
                ...formData,
                status: 'active',
                plan: {
                    ...formData.plan,
                    startDate: Timestamp.now(),
                    expiryDate: Timestamp.fromDate(expiryDate)
                },
                createdAt: Timestamp.now(),
                updatedAt: Timestamp.now(),
                paymentHistory: []
            };

            if (isEditing) {
                await clientService.updateClient(formData.id, clientData);
            } else {
                await clientService.createClient(clientData);
            }

            setIsModalOpen(false);
            loadClients();
        } catch (err) {
            console.error('Action failed:', err);
        } finally {
            setSubmitting(false);
        }
    };

    const runDeploy = async (id: string) => {
        setActionLoading(id);
        try {
            await clientService.deployNode(id);
            alert('Deployment Synchronized!');
        } catch (err: any) {
            alert(err.message);
        } finally {
            setActionLoading(null);
            loadClients();
        }
    };

    const runDeactivate = async (id: string) => {
        if (!confirm('Are you sure you want to KILL this node? All access will be revoked immediately.')) return;
        setActionLoading(id);
        try {
            await clientService.deactivateNode(id);
            alert('Node Deactivated & Locked.');
        } catch (err: any) {
            alert(err.message);
        } finally {
            setActionLoading(null);
            loadClients();
        }
    };

    const filteredClients = clients.filter(c =>
        c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.id.toLowerCase().includes(searchQuery.toLowerCase())
    );

    return (
        <div className="space-y-12">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                    <h1 className="text-4xl font-bold tracking-tight">Network Nodes</h1>
                    <p className="text-gray-500 mt-2">Managing the deployment matrix of all clusters.</p>
                </div>
                <div className="flex items-center gap-4">
                    <div className="relative group w-80">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 group-focus-within:text-primary transition-colors" size={20} />
                        <input
                            placeholder="Find node by ID or name..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full h-12 bg-surface border border-white/5 rounded-2xl pl-12 pr-4 outline-none focus:border-primary/30 transition-all text-sm"
                        />
                    </div>
                    <Button leftIcon={<Plus size={20} />} onClick={() => {
                        setIsEditing(false);
                        setIsModalOpen(true);
                    }}>Provision Node</Button>
                </div>
            </div>

            {/* Table */}
            <div className="bg-surface border border-white/5 rounded-[2.5rem] overflow-hidden shadow-2xl">
                <table className="w-full text-left border-collapse">
                    <thead className="bg-white/[0.02] border-b border-white/5">
                        <tr>
                            <th className="px-8 py-6 text-[10px] font-bold uppercase tracking-widest text-gray-500">Node Identity</th>
                            <th className="px-8 py-6 text-[10px] font-bold uppercase tracking-widest text-gray-500">Protocol Versions</th>
                            <th className="px-8 py-6 text-[10px] font-bold uppercase tracking-widest text-gray-500">Subscription Status</th>
                            <th className="px-8 py-6 text-[10px] font-bold uppercase tracking-widest text-gray-500 text-right">Command Center</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                        {loading ? (
                            <tr>
                                <td colSpan={4} className="p-20 text-center">
                                    <div className="flex flex-col items-center gap-4">
                                        <Loader2 className="w-8 h-8 animate-spin text-primary" />
                                        <span className="text-gray-500 font-bold uppercase tracking-widest text-xs">Accessing Network Registry...</span>
                                    </div>
                                </td>
                            </tr>
                        ) : filteredClients.length === 0 ? (
                            <tr>
                                <td colSpan={4} className="p-20 text-center text-gray-500">No nodes found in current sector.</td>
                            </tr>
                        ) : filteredClients.map((client) => (
                            <tr key={client.id} className="group hover:bg-white/[0.01] transition-colors">
                                <td className="px-8 py-6">
                                    <div className="flex items-center gap-5">
                                        <div className={`w-14 h-14 rounded-2xl flex items-center justify-center font-bold text-xl border transition-all ${client.status === 'deactivated' ? 'bg-red-500/10 border-red-500/20 text-red-500' : 'bg-primary/10 border-primary/20 text-primary'}`}>
                                            {client.name.charAt(0)}
                                        </div>
                                        <div>
                                            <div className="font-bold text-lg flex items-center gap-3">
                                                {client.name}
                                                {client.status === 'deactivated' && <Badge variant="danger">Locked Out</Badge>}
                                            </div>
                                            <div className="text-xs text-gray-500 font-mono mt-1 opacity-60 flex items-center gap-2">
                                                <Server size={12} /> {client.id}
                                            </div>
                                        </div>
                                    </div>
                                </td>
                                <td className="px-8 py-6">
                                    <div className="space-y-2">
                                        <div className="flex items-center gap-2">
                                            <Badge variant="neutral" className="bg-white/5 border-white/10 text-[9px]">Admin</Badge>
                                            <span className="text-xs font-mono text-gray-400">{client.versions?.admin || 'v1.0.0'}</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <Badge variant="neutral" className="bg-white/5 border-white/10 text-[9px]">Customer</Badge>
                                            <span className="text-xs font-mono text-gray-400">{client.versions?.customer || 'v1.0.0'}</span>
                                        </div>
                                    </div>
                                </td>
                                <td className="px-8 py-6">
                                    <div>
                                        <div className={`text-sm font-bold ${client.status === 'deactivated' ? 'text-red-500' : 'text-white'}`}>
                                            {client.plan?.type || 'Standard'} Plan
                                        </div>
                                        <div className="text-[10px] text-gray-500 uppercase font-bold tracking-widest mt-1">
                                            Expires: {client.plan?.expiryDate ? client.plan.expiryDate.toDate().toLocaleDateString() : 'N/A'}
                                        </div>
                                    </div>
                                </td>
                                <td className="px-8 py-6">
                                    <div className="flex items-center justify-end gap-3 translate-x-2 opacity-60 group-hover:opacity-100 group-hover:translate-x-0 transition-all">
                                        <Button
                                            size="sm"
                                            variant="secondary"
                                            className="h-9 w-9 p-0 rounded-lg"
                                            onClick={() => {
                                                setFormData(client as any);
                                                setIsEditing(true);
                                                setIsModalOpen(true);
                                            }}
                                        >
                                            <MoreVertical size={16} />
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="primary"
                                            leftIcon={<Zap size={14} />}
                                            isLoading={actionLoading === client.id}
                                            onClick={() => runDeploy(client.id)}
                                        >
                                            Deploy
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="danger"
                                            leftIcon={<ShieldOff size={14} />}
                                            isLoading={actionLoading === client.id}
                                            onClick={() => runDeactivate(client.id)}
                                        >
                                            Kill
                                        </Button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* Modal */}
            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={isEditing ? 'Re-Configure Node Cluster' : 'Initialize New Node'}
                description="Populating global registry with identity and billing metadata."
                size="xl"
            >
                <div className="space-y-12">
                    {/* Part 1: Identity & Versions */}
                    <section className="space-y-6">
                        <div className="flex items-center gap-3 border-b border-white/5 pb-4">
                            <Server className="text-primary" size={20} />
                            <h3 className="text-lg font-bold">Node Identity & Matrix</h3>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <Input
                                label="Protocol ID (Unique Key)"
                                value={formData.id}
                                disabled={isEditing}
                                onChange={(e) => setFormData({ ...formData, id: e.target.value })}
                                placeholder="e.g. sigma-node-01"
                                icon={Globe}
                            />
                            <Input
                                label="Node Display Name"
                                value={formData.name}
                                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                placeholder="e.g. Sigma Restaurant"
                                icon={Box}
                            />
                            <Input
                                label="Admin Protocol Version"
                                value={formData.versions.admin}
                                onChange={(e) => setFormData({ ...formData, versions: { ...formData.versions, admin: e.target.value } })}
                                placeholder="v2.x.x"
                            />
                            <Input
                                label="Customer Protocol Version"
                                value={formData.versions.customer}
                                onChange={(e) => setFormData({ ...formData, versions: { ...formData.versions, customer: e.target.value } })}
                                placeholder="v1.x.x"
                            />
                        </div>
                    </section>

                    {/* Part 2: Billing & Owner (Google Cloud Requirements) */}
                    <section className="space-y-6">
                        <div className="flex items-center gap-3 border-b border-white/5 pb-4">
                            <CreditCard className="text-orange-500" size={20} />
                            <h3 className="text-lg font-bold">Billing Account Matrix (Vault)</h3>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <Input
                                label="Full Legal Name"
                                value={formData.billing.fullName}
                                onChange={(e) => setFormData({ ...formData, billing: { ...formData.billing, fullName: e.target.value } })}
                                placeholder="Account Owner Name"
                            />
                            <Input
                                label="Billing Email"
                                value={formData.billing.email}
                                onChange={(e) => setFormData({ ...formData, billing: { ...formData.billing, email: e.target.value } })}
                                placeholder="billing@domain.com"
                            />
                            <Input
                                label="Corporate Address"
                                className="md:col-span-2"
                                value={formData.billing.address}
                                onChange={(e) => setFormData({ ...formData, billing: { ...formData.billing, address: e.target.value } })}
                                placeholder="Street, Sector, Block"
                            />
                            <Input
                                label="City"
                                value={formData.billing.city}
                                onChange={(e) => setFormData({ ...formData, billing: { ...formData.billing, city: e.target.value } })}
                                placeholder="Lahore"
                            />
                            <Input
                                label="Country"
                                value={formData.billing.country}
                                onChange={(e) => setFormData({ ...formData, billing: { ...formData.billing, country: e.target.value } })}
                                placeholder="Pakistan"
                            />
                        </div>
                        <div className="bg-white/[0.02] border border-white/5 p-8 rounded-[2rem] space-y-6">
                            <div className="text-xs font-bold text-gray-500 uppercase tracking-widest">Card Identification</div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <Input
                                    label="Cardholder Name"
                                    value={formData.billing.card.nameOnCard}
                                    onChange={(e) => setFormData({ ...formData, billing: { ...formData.billing, card: { ...formData.billing.card, nameOnCard: e.target.value } } })}
                                />
                                <Input
                                    label="Secure Card Number"
                                    value={formData.billing.card.cardNumber}
                                    onChange={(e) => setFormData({ ...formData, billing: { ...formData.billing, card: { ...formData.billing.card, cardNumber: e.target.value } } })}
                                    placeholder="XXXX XXXX XXXX XXXX"
                                />
                                <Input
                                    label="Expiry (MM/YY)"
                                    value={formData.billing.card.expiry}
                                    onChange={(e) => setFormData({ ...formData, billing: { ...formData.billing, card: { ...formData.billing.card, expiry: e.target.value } } })}
                                />
                                <Input
                                    label="CVC / CVV"
                                    value={formData.billing.card.cvc}
                                    onChange={(e) => setFormData({ ...formData, billing: { ...formData.billing, card: { ...formData.billing.card, cvc: e.target.value } } })}
                                    type="password"
                                    maxLength={3}
                                />
                            </div>
                        </div>
                    </section>

                    {/* Part 3: Firebase ENV Sync */}
                    <section className="space-y-6">
                        <div className="flex items-center gap-3 border-b border-white/5 pb-4">
                            <Flame className="text-red-500" size={20} />
                            <h3 className="text-lg font-bold">Deployment Env (Firebase)</h3>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            {Object.keys(formData.firebaseConfig).map((key) => (
                                <Input
                                    key={key}
                                    label={key.replace(/([A-Z])/g, ' $1').toUpperCase()}
                                    value={(formData.firebaseConfig as any)[key]}
                                    onChange={(e) => setFormData({
                                        ...formData,
                                        firebaseConfig: {
                                            ...formData.firebaseConfig,
                                            [key]: e.target.value
                                        }
                                    })}
                                    className="font-mono text-[10px]"
                                />
                            ))}
                        </div>
                    </section>

                    <div className="flex gap-4 pt-8">
                        <Button
                            className="flex-1"
                            size="lg"
                            isLoading={submitting}
                            onClick={handleAction}
                        >
                            {isEditing ? 'Commit Configuration' : 'Initiate Node Provisioning'}
                        </Button>
                        <Button
                            variant="secondary"
                            size="lg"
                            onClick={() => setIsModalOpen(false)}
                        >
                            Abort
                        </Button>
                    </div>
                </div>
            </Modal>
        </div>
    );
};

export default Clients;
