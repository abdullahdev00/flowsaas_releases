import { ChefHat, SearchX } from 'lucide-react';
import { KitchenOrderCard } from './KitchenOrderCard';

interface KitchenOrder {
    id: string;
    items: any[];
    status: 'pending' | 'cooking' | 'ready';
    createdAt: any;
    tableNumber?: string;
    deliveryMethod: string;
    contactInfo?: {
        fullName: string;
    };
}

interface KitchenGridProps {
    orders: KitchenOrder[];
    onUpdateStatus: (orderId: string, newStatus: string) => Promise<void>;
    onToggleItemReady: (orderId: string, itemIdx: number) => Promise<void>;
    onFinishAction: (orderId: string) => Promise<void>;
    printedOrders?: Record<string, boolean>;
    targetTime: number;
    isSidebarVisible: boolean;
    selectedIndex?: number;
    searchQuery?: string;
}

export const KitchenGrid: React.FC<KitchenGridProps> = ({
    orders,
    onUpdateStatus,
    onToggleItemReady,
    onFinishAction,
    printedOrders = {},
    targetTime,
    isSidebarVisible,
    selectedIndex = -1,
    searchQuery = ''
}) => {
    return (
        <div className="w-full">
            <div className={`grid grid-cols-1 md:grid-cols-2 gap-6 ${isSidebarVisible
                ? 'xl:grid-cols-2 2xl:grid-cols-3'
                : 'xl:grid-cols-3 2xl:grid-cols-4'
                }`}>
                {orders.map((order, index) => (
                    <div key={order.id} id={`kitchen-order-${index}`}>
                        <KitchenOrderCard
                            order={order}
                            onUpdateStatus={onUpdateStatus}
                            onToggleItemReady={onToggleItemReady}
                            onFinishAction={onFinishAction}
                            isPrinted={!!printedOrders[order.id]}
                            targetTime={targetTime}
                            isFocused={index === selectedIndex}
                        />
                    </div>
                ))}

                {orders.length === 0 && (
                    <div className="col-span-full py-20 flex flex-col items-center justify-center bg-surface border border-dashed border-border-subtle rounded-[3rem] opacity-50">
                        {searchQuery ? (
                            <>
                                <SearchX className="size-20 mb-4 text-red-500/50" />
                                <p className="text-xl font-black uppercase tracking-[0.4em] text-text-muted">No Results Found</p>
                                <p className="text-xs mt-2 font-medium italic">Searching for "{searchQuery}"</p>
                            </>
                        ) : (
                            <>
                                <ChefHat className="size-20 mb-4 text-text-muted" />
                                <p className="text-xl font-black uppercase tracking-[0.4em] text-text-muted">Zero Active Protocols</p>
                            </>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};
