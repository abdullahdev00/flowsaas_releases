import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import OrderSuccess from '../components/modules/checkout/OrderSuccess';
import { AlertCircle } from 'lucide-react';

export default function OrderSuccessPage() {
    const { orderId } = useParams<{ orderId: string }>();
    const [order, setOrder] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const fetchOrder = async () => {
            if (!orderId) return;
            try {
                const orderRef = doc(db, 'orders', orderId);
                const orderSnap = await getDoc(orderRef);

                if (orderSnap.exists()) {
                    setOrder({ id: orderSnap.id, ...orderSnap.data() });
                } else {
                    setError("Order not found");
                }
            } catch (err) {
                console.error("Error fetching order:", err);
                setError("Failed to load order details");
            } finally {
                setLoading(false);
            }
        };

        fetchOrder();
    }, [orderId]);

    if (loading) {
        return (
            <div className="min-h-[60vh] flex items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <div className="size-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div>
                    <p className="text-muted text-xs font-black uppercase tracking-widest">Verifying Protocol...</p>
                </div>
            </div>
        );
    }

    if (error || !order) {
        return (
            <div className="min-h-[60vh] flex flex-col items-center justify-center text-center p-4">
                <AlertCircle className="text-danger mb-4" size={60} />
                <h1 className="text-2xl font-black text-white mb-2">{error || "Something went wrong"}</h1>
                <p className="text-muted mb-8">We couldn't retrieve the details for this order.</p>
                <Link to="/" className="px-8 py-3 bg-primary text-white rounded-full font-black uppercase text-xs tracking-widest">Back to Home</Link>
            </div>
        );
    }

    return (
        <div className="px-4 md:px-10 lg:px-20 xl:px-40 flex flex-1 justify-center py-12 w-full">
            <div className="flex flex-col max-w-[1200px] flex-1">
                <OrderSuccess
                    orderId={order.id}
                    orderNumber={order.orderNumber}
                    deliveryMethod={order.deliveryMethod}
                    tableNumber={order.tableNumber}
                    isCounterOrder={order.deliveryMethod === 'kiosk'}
                />
            </div>
        </div>
    );
}
