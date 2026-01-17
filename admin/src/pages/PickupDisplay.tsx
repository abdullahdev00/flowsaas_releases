import { useState, useEffect } from 'react';
import { db } from '../firebase';
import { collection, onSnapshot, query, where, doc } from 'firebase/firestore';
import { useParams, useSearchParams } from 'react-router-dom';
import type { FC } from 'react';
import { Utensils } from 'lucide-react';

interface DisplayOrder {
    id: string;
    orderNumber?: string;
    status: string;
    deliveryMethod: string;
    createdAt: any;
}

interface ColumnConfig {
    id: string;
    title: string;
    bgColor: string;
    textColor: string;
    orderTypes: string[];
    statuses: string[];
    enabled: boolean;
    fontSize: number;
    gridColumns: number;
}

interface DisplayConfig {
    id: string;
    name: string;
    columns: ColumnConfig[];
    soundEnabled: boolean;
    showOrderId: boolean;
}

const DEFAULT_CONFIG: DisplayConfig = {
    id: 'default',
    name: 'Main Counter Display',
    columns: [
        {
            id: 'col_1',
            title: 'Being Prepared',
            bgColor: '#ffffff',
            textColor: '#000000',
            orderTypes: ['pickup', 'dine_in'],
            statuses: ['pending', 'cooking'],
            enabled: true,
            fontSize: 80,
            gridColumns: 2
        },
        {
            id: 'col_2',
            title: 'Ready for Pickup',
            bgColor: '#FFD700',
            textColor: '#000000',
            orderTypes: ['pickup', 'dine_in'],
            statuses: ['ready'],
            enabled: true,
            fontSize: 120,
            gridColumns: 3
        }
    ],
    soundEnabled: true,
    showOrderId: true
};

const PickupDisplay: FC = () => {
    const { configId } = useParams();
    const [searchParams] = useSearchParams();
    const [config, setConfig] = useState<DisplayConfig>(DEFAULT_CONFIG);
    const [orders, setOrders] = useState<DisplayOrder[]>([]);
    const [loading, setLoading] = useState(true);


    // Fetch Config
    useEffect(() => {
        const id = configId || searchParams.get('id') || 'default';
        const unsub = onSnapshot(doc(db, 'display_configs', id), (docSnap) => {
            if (docSnap.exists()) {
                const data = docSnap.data();
                // Normalization for existing configs
                const mappedCols = (data.columns || []).map((c: any) => ({
                    fontSize: 80,
                    gridColumns: 3,
                    ...c
                }));
                setConfig({ id: docSnap.id, ...data, columns: mappedCols } as DisplayConfig);
            } else {
                setConfig(DEFAULT_CONFIG);
            }
        });
        return () => unsub();
    }, [configId, searchParams]);

    // Fetch Orders
    useEffect(() => {
        const enabledCols = config.columns?.filter(c => c.enabled) || [];
        const activeStatuses = [...new Set(enabledCols.flatMap(c => c.statuses))];

        if (activeStatuses.length === 0) {
            setOrders([]);
            setLoading(false);
            return;
        }

        const q = query(collection(db, 'orders'), where('status', 'in', activeStatuses));

        const unsub = onSnapshot(q, (snapshot) => {
            const allOrders = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            })) as DisplayOrder[];

            setOrders(allOrders);

            // Detect NEW ready orders
            const prevIds = new Set(orders.filter(o => o.status === 'ready').map(o => o.id));
            const newReadyOrders = allOrders.filter(o => o.status === 'ready' && !prevIds.has(o.id));

            if (config.soundEnabled && newReadyOrders.length > 0) {
                const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
                audio.play().catch(e => console.log('Audio playback blocked:', e));
            }

            setLoading(false);
        });

        return () => unsub();
    }, [config]);

    if (loading) {
        return (
            <div className="fixed inset-0 bg-dark flex items-center justify-center">
                <div className="size-20 border-8 border-border-subtle border-t-primary rounded-full animate-spin"></div>
            </div>
        );
    }

    const enabledColumns = config.columns?.filter(c => c.enabled) || [];

    return (
        <div className="fixed inset-0 flex overflow-hidden font-sans">
            <div
                className="w-full h-full"
                style={{
                    display: 'grid',
                    gridTemplateColumns: `repeat(${enabledColumns.length || 1}, 1fr)`,
                    transition: 'grid-template-columns 0.5s cubic-bezier(0.4, 0, 0.2, 1)'
                }}
            >
                {enabledColumns.map((col) => {
                    const filteredOrders = orders
                        .filter(o =>
                            (col.statuses || []).includes(o.status) &&
                            (col.orderTypes || []).includes(o.deliveryMethod)
                        )
                        .sort((a, b) => (a.createdAt?.seconds || 0) - (b.createdAt?.seconds || 0));

                    return (
                        <div
                            key={col.id}
                            className="flex flex-col p-8 md:p-12 lg:p-16 border-r-4 border-dark/10 transition-all duration-500 overflow-hidden last:border-r-0"
                            style={{ backgroundColor: col.bgColor }}
                        >
                            <h1
                                className="text-4xl md:text-5xl lg:text-7xl font-black mb-8 md:mb-12 uppercase tracking-tight whitespace-nowrap opacity-50"
                                style={{ color: col.textColor }}
                            >
                                {col.title}
                            </h1>

                            {/* DYNAMIC GRID LAYOUT */}
                            <div className="flex-1 overflow-y-auto no-scrollbar">
                                <div
                                    className="grid gap-x-8 gap-y-4 content-start"
                                    style={{
                                        gridTemplateColumns: `repeat(${col.gridColumns || 1}, 1fr)`
                                    }}
                                >
                                    {filteredOrders.map((order) => (
                                        <div key={order.id} className="animate-in zoom-in duration-300 overflow-hidden">
                                            <span
                                                className="font-black leading-[0.8] inline-block w-full"
                                                style={{
                                                    color: col.textColor,
                                                    fontSize: `${col.fontSize}px`
                                                }}
                                            >
                                                {config.showOrderId ? (order.orderNumber || order.id.slice(-4).toUpperCase()) : '####'}
                                            </span>
                                        </div>
                                    ))}
                                    {filteredOrders.length === 0 && (
                                        <div className="opacity-10 flex flex-col items-start gap-4 mt-10">
                                            <Utensils className="size-24" style={{ color: col.textColor }} />
                                            <p className="text-2xl font-bold uppercase tracking-widest" style={{ color: col.textColor }}>No Orders</p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Subtle Overlay */}
            <div className="fixed inset-0 pointer-events-none bg-gradient-to-tr from-surface-light/5 via-transparent to-dark/5"></div>
        </div>
    );
};

export default PickupDisplay;
