import { Truck, SearchX } from 'lucide-react';
import { DispatchOrderCard } from './DispatchOrderCard';

interface DispatchGridProps {
    orders: any[];
    onUpdateStatus: (orderId: string, newStatus: string, assignedRider?: any) => Promise<void>;
    onToggleItemServed?: (orderId: string, itemIdx: number) => Promise<void>;
    riders?: any[];
    ridersActiveCounts?: Record<string, number>;
    dispatchSettings?: any;
    currentRiderActiveCount?: number;
    selectedIndex?: number;
    searchQuery?: string;
    onUpdateCustomerLocation?: (orderId: string, customerUid: string | undefined, customerPhone: string | undefined, coordinates: { lat: number; lng: number }) => Promise<void>;
}

export const DispatchGrid: React.FC<DispatchGridProps> = ({
    orders,
    onUpdateStatus,
    onToggleItemServed,
    riders = [],
    ridersActiveCounts = {},
    dispatchSettings,
    currentRiderActiveCount = 0,
    selectedIndex = -1,
    searchQuery = '',
    onUpdateCustomerLocation
}) => {
    if (orders.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center py-32 opacity-50 text-text-muted">
                {searchQuery ? (
                    <>
                        <SearchX className="size-20 mb-4 text-red-500/50" />
                        <p className="text-sm font-black uppercase tracking-[0.4em]">No Results Found</p>
                        <p className="text-[10px] mt-2 font-medium opacity-60 italic">"{searchQuery}" yielded zero matches</p>
                    </>
                ) : (
                    <>
                        <Truck className="size-20 mb-4 text-text-muted" />
                        <p className="text-sm font-black uppercase tracking-[0.4em]">Queue Cleared</p>
                    </>
                )}
            </div>
        );
    }

    return (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-6">
            {orders.map((order, index) => (
                <div key={order.id} id={`dispatch-order-${index}`}>
                    <DispatchOrderCard
                        order={order}
                        onUpdateStatus={onUpdateStatus}
                        onToggleItemServed={onToggleItemServed}
                        riders={riders}
                        ridersActiveCounts={ridersActiveCounts}
                        dispatchSettings={dispatchSettings}
                        currentRiderActiveCount={currentRiderActiveCount}
                        isFocused={index === selectedIndex}
                        onUpdateCustomerLocation={onUpdateCustomerLocation}
                    />
                </div>
            ))}
        </div>
    );
};
