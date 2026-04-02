
import { useEffect, useRef } from 'react';
import { db } from '../../firebase';
import { doc, runTransaction, serverTimestamp, query, collection, where, getDocs, limit } from 'firebase/firestore';
import { useOrderStore } from '../../store/useOrderStore';
import { useAuth } from '../../context/AuthContext';

export default function OrderSyncFinalizer() {
    const { orders } = useOrderStore();
    const { role } = useAuth();
    const finalizingRef = useRef<Set<string>>(new Set());

    useEffect(() => {
        // Only managers/admins should finalize numbers to prevent chaos, 
        // though transactions handle security, this reduces overhead.
        const canFinalize = role === 'superadmin' || role === 'admin' || role === 'manager';
        if (!canFinalize || !navigator.onLine) return;

        const provisionalOrders = orders.filter(o => o.isProvisional);
        if (provisionalOrders.length === 0) return;

        const finalizeNext = async () => {
            const order = provisionalOrders[0]; // Process one at a time
            if (finalizingRef.current.has(order.id)) return;

            finalizingRef.current.add(order.id);
            console.log(`[SyncFinalizer] Attempting to finalize order: ${order.orderNumber} (${order.id})`);

            try {
                const orderRef = doc(db, 'orders', order.id);
                const counterPath = order.branchId && order.branchId !== 'all' 
                    ? ['branch_counters', order.branchId] 
                    : ['settings', 'counters'];
                const counterRef = doc(db, counterPath[0], counterPath[1]);

                await runTransaction(db, async (t) => {
                    const oSnap = await t.get(orderRef);
                    if (!oSnap.exists() || !oSnap.data().isProvisional) return;

                    const cSnap = await t.get(counterRef);
                    const nextNum = (cSnap.data()?.lastOrderNumber || 0) + 1;
                    const finalOrderNumber = nextNum.toString();

                    t.set(counterRef, { 
                        lastOrderNumber: nextNum,
                        updatedAt: serverTimestamp()
                    }, { merge: true });
                    t.update(orderRef, {
                        orderNumber: finalOrderNumber,
                        isProvisional: false,
                        finalizedAt: serverTimestamp()
                    });

                    // 🛡️ FINANCE SAFETY: Update associated voucher if exists
                    const vouchersQuery = query(
                        collection(db, 'finance_transactions'),
                        where('relatedOrderId', '==', order.id),
                        where('orderNumber', '==', order.orderNumber),
                        limit(1)
                    );
                    const voucherSnaps = await getDocs(vouchersQuery);

                    if (!voucherSnaps.empty) {
                        const voucherDoc = voucherSnaps.docs[0];
                        t.update(voucherDoc.ref, {
                            orderNumber: finalOrderNumber,
                            voucherNo: `OP-${finalOrderNumber}`,
                            description: `Online payment for Order #${finalOrderNumber}`,
                            reference: `ORDER-${finalOrderNumber} | ${order.id}`
                        });
                    }
                });
                console.log(`[SyncFinalizer] Successfully finalized order ${order.id}`);
            } catch (err) {
                console.error(`[SyncFinalizer] Failed to finalize ${order.id}:`, err);
            } finally {
                finalizingRef.current.delete(order.id);
            }
        };

        finalizeNext();
    }, [orders, role]);

    return null;
}
