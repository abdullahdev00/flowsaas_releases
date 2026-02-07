// import { useEffect } from 'react';
// import { db } from '../../firebase';
// import { collection, onSnapshot } from 'firebase/firestore';
// import { useNotificationStore } from '../../store/useNotificationStore';
// import { useAuth } from '../../context/AuthContext';

// export default function InventoryWatcher() {
//     const { addNotification } = useNotificationStore();
//     const { role, permissions } = useAuth();

//     // HELPER: Check if current user should receive inventory/kitchen alerts
//     const canSeeInventoryAlerts = () => {
//         // If still loading role, we can't decide yet
//         if (role === null) return false;

//         // Superadmin, Admin, and Manager always see alerts
//         // CASE INSENSITIVE CHECK for safety
//         const userRole = role.toLowerCase();
//         if (userRole === 'superadmin' || userRole === 'admin' || userRole === 'manager') return true;

//         const inventoryPerms = ['inventory', 'menu-managment', 'kitchen', 'products'];
//         return permissions?.some(p => inventoryPerms.includes(p.toLowerCase())) ?? false;
//     };

//     useEffect(() => {
//         const canSee = canSeeInventoryAlerts();
//         console.log('[InventoryWatcher] Status:', { canSee, role, permissionsCount: permissions?.length });

//         if (!canSee) return;

//         // 1. WATCH INGREDIENTS (Inventory Collection)
//         const unsubInventory = onSnapshot(collection(db, 'inventory'), (snapshot) => {
//             snapshot.docs.forEach(doc => {
//                 const data = doc.data();
//                 const id = doc.id;
//                 const name = data.name || 'Unknown Ingredient';
//                 const qty = Number(data.quantity) || 0;
//                 const min = Number(data.minStock) || 5;
//                 const expiry = data.expiryDate?.toDate ? data.expiryDate.toDate() : null;
//                 const now = new Date();

//                 // Check Expiry
//                 if (expiry && expiry < now) {
//                     const key = `${id}_expired`;
//                     addNotification({
//                         id: key,
//                         title: 'Inventory Expired',
//                         message: `The item "${name}" has expired.`,
//                         type: 'error',
//                         persistent: true
//                     });
//                 }

//                 // Out of Stock
//                 if (qty <= 0) {
//                     const key = `${id}_out`;
//                     addNotification({
//                         id: key,
//                         title: 'Asset Depleted',
//                         message: `"${name}" is out of stock (0 ${data.unit || 'units'}).`,
//                         type: 'error',
//                         persistent: true
//                     });
//                 }
//                 // Low Stock
//                 else if (qty <= min) {
//                     const key = `${id}_low`;
//                     addNotification({
//                         id: key,
//                         title: 'Low Stock Alert',
//                         message: `"${name}" is low (${qty} ${data.unit || 'units'} left).`,
//                         type: 'warning',
//                         persistent: true
//                     });
//                 }
//             });
//         });

//         // 2. WATCH PRODUCTS (Menu Items)
//         const unsubProducts = onSnapshot(collection(db, 'products'), (snapshot) => {
//             snapshot.docs.forEach(doc => {
//                 const data = doc.data();
//                 const id = doc.id;
//                 const title = data.title || 'Unknown Product';

//                 const checkStockLimit = (stockObj: any, prefix: string, labelPrefix: string = '') => {
//                     if (stockObj?.mode === 'stock') {
//                         const qty = Number(stockObj.currentStock) || 0;
//                         const threshold = Number(stockObj.minStock) || 5;
//                         const itemName = labelPrefix ? `${title} (${labelPrefix})` : title;

//                         if (qty <= 0) {
//                             const key = `${prefix}_out`;
//                             addNotification({
//                                 id: key,
//                                 title: 'Product Out of Stock',
//                                 message: `"${itemName}" is sold out.`,
//                                 type: 'error',
//                                 persistent: true
//                             });
//                         } else if (qty <= threshold) {
//                             const key = `${prefix}_low`;
//                             addNotification({
//                                 id: key,
//                                 title: 'Stock Warning',
//                                 message: `"${itemName}" is low (${qty} remaining).`,
//                                 type: 'warning',
//                                 persistent: true
//                             });
//                         }
//                     }
//                 };

//                 checkStockLimit(data.inventoryConfig, id);

//                 if (data.variants && Array.isArray(data.variants)) {
//                     data.variants.forEach((v: any) => {
//                         checkStockLimit(v.inventoryConfig, `${id}_${v.id}`, v.label);
//                     });
//                 }
//             });
//         });

//         return () => {
//             unsubInventory();
//             unsubProducts();
//         };
//     }, [role, permissions]);

//     return null;
// }
