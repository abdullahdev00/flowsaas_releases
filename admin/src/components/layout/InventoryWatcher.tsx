import { useEffect, useRef } from 'react';
import { db } from '../../firebase';
import { collection, onSnapshot } from 'firebase/firestore';
import { useNotificationStore } from '../../store/useNotificationStore';
import { useAuth } from '../../context/AuthContext';

export default function InventoryWatcher() {
    const { addNotification } = useNotificationStore();
    const { role, permissions } = useAuth();
    const notifiedRef = useRef<Set<string>>(new Set());

    // HELPER: Check if current user should receive inventory/kitchen alerts
    const canSeeInventoryAlerts = () => {
        // If still loading role, we can't decide yet
        if (role === null) return false;

        // Superadmin, Admin, and Manager always see alerts
        // CASE INSENSITIVE CHECK for safety
        const userRole = role.toLowerCase();
        if (userRole === 'superadmin' || userRole === 'admin' || userRole === 'manager') return true;

        const inventoryPerms = ['inventory', 'menu-managment', 'kitchen', 'products'];
        return permissions?.some(p => inventoryPerms.includes(p.toLowerCase())) ?? false;
    };

    useEffect(() => {
        const canSee = canSeeInventoryAlerts();
        console.log('[InventoryWatcher] Status:', { canSee, role, permissionsCount: permissions?.length });

        if (!canSee) return;

        // 1. WATCH INGREDIENTS (Inventory Collection)
        const unsubInventory = onSnapshot(collection(db, 'inventory'), (snapshot) => {
            snapshot.docs.forEach(doc => {
                const data = doc.data();
                const id = doc.id;
                const name = data.name || 'Unknown Ingredient';
                const qty = Number(data.quantity) || 0;
                const min = Number(data.minStock) || 5;
                const expiry = data.expiryDate?.toDate ? data.expiryDate.toDate() : null;
                const now = new Date();

                // Check Expiry
                if (expiry && expiry < now) {
                    const key = `${id}_expired`;
                    if (!notifiedRef.current.has(key)) {
                        addNotification({
                            title: 'Inventory Expired',
                            message: `The item "${name}" has expired.`,
                            type: 'error',
                            persistent: true
                        });
                        notifiedRef.current.add(key);
                    }
                }

                // Out of Stock
                if (qty <= 0) {
                    const key = `${id}_out`;
                    if (!notifiedRef.current.has(key)) {
                        addNotification({
                            title: 'Asset Depleted',
                            message: `"${name}" is out of stock (0 ${data.unit || 'units'}).`,
                            type: 'error',
                            persistent: true // Ensure it stays in feed
                        });
                        notifiedRef.current.add(key);
                    }
                    notifiedRef.current.delete(`${id}_low`);
                }
                // Low Stock
                else if (qty <= min) {
                    const key = `${id}_low`;
                    if (!notifiedRef.current.has(key)) {
                        addNotification({
                            title: 'Low Stock Alert',
                            message: `"${name}" is low (${qty} ${data.unit || 'units'} left).`,
                            type: 'warning',
                            persistent: true // Changed to TRUE to show in count/feed
                        });
                        notifiedRef.current.add(key);
                    }
                    notifiedRef.current.delete(`${id}_out`);
                }
                // Clear flags if recovered
                else {
                    notifiedRef.current.delete(`${id}_low`);
                    notifiedRef.current.delete(`${id}_out`);
                }
            });
        });

        // 2. WATCH PRODUCTS (Menu Items)
        const unsubProducts = onSnapshot(collection(db, 'products'), (snapshot) => {
            snapshot.docs.forEach(doc => {
                const data = doc.data();
                const id = doc.id;
                const title = data.title || 'Unknown Product';

                const checkStockLimit = (stockObj: any, prefix: string, labelPrefix: string = '') => {
                    if (stockObj?.mode === 'stock') {
                        const qty = Number(stockObj.currentStock) || 0;
                        const threshold = Number(stockObj.minStock) || 5;
                        const itemName = labelPrefix ? `${title} (${labelPrefix})` : title;

                        if (qty <= 0) {
                            const key = `${prefix}_out`;
                            if (!notifiedRef.current.has(key)) {
                                addNotification({
                                    title: 'Product Out of Stock',
                                    message: `"${itemName}" is sold out.`,
                                    type: 'error',
                                    persistent: true
                                });
                                notifiedRef.current.add(key);
                            }
                            notifiedRef.current.delete(`${prefix}_low`);
                        } else if (qty <= threshold) {
                            const key = `${prefix}_low`;
                            if (!notifiedRef.current.has(key)) {
                                addNotification({
                                    title: 'Stock Warning',
                                    message: `"${itemName}" is low (${qty} remaining).`,
                                    type: 'warning',
                                    persistent: true
                                });
                                notifiedRef.current.add(key);
                            }
                            notifiedRef.current.delete(`${prefix}_out`);
                        } else {
                            notifiedRef.current.delete(`${prefix}_low`);
                            notifiedRef.current.delete(`${prefix}_out`);
                        }
                    }
                };

                checkStockLimit(data.inventoryConfig, id);

                if (data.variants && Array.isArray(data.variants)) {
                    data.variants.forEach((v: any) => {
                        checkStockLimit(v.inventoryConfig, `${id}_${v.id}`, v.label);
                    });
                }
            });
        });

        return () => {
            unsubInventory();
            unsubProducts();
        };
    }, [role, permissions]);

    return null;
}
