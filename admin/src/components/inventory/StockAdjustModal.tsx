import { useState, useEffect } from 'react';
import { db } from '../../firebase';
import { doc, increment, writeBatch, updateDoc } from 'firebase/firestore';
import { X, ArrowUpRight, ArrowDownLeft } from 'lucide-react';
import { logInventoryTransaction } from '../../utils/inventory_control';
import { useAuth } from '../../context/AuthContext';
import { useConfig } from '../../context/ConfigContext';
import { useLocalServerStore } from '../../store/useLocalServerStore';

interface StockAdjustModalProps {
    isOpen: boolean;
    onClose: () => void;
    item: any | null;
    activeBranchId: string;
    onSuccess?: (newQuantity?: number) => void;
}

export default function StockAdjustModal({ isOpen, onClose, item, activeBranchId, onSuccess }: StockAdjustModalProps) {
    const { name: userName } = useAuth();
    const { settings } = useConfig();
    const [type, setType] = useState<'add' | 'deduct'>('add');
    const [quantity, setQuantity] = useState<number | ''>('');
    const [notes, setNotes] = useState('');
    const [tag, setTag] = useState<'standard' | 'expiry_cleanup' | 'correction'>('standard');
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (!isOpen) {
            setType('add');
            setQuantity('');
            setNotes('');
            setTag('standard');
            setIsSaving(false);
        }
    }, [isOpen]);

    const { isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled, isSqliteCloudSyncEnabled, databaseType, isLocalFirst, localServerIp } = useLocalServerStore();

    if (!isOpen || !item) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const adjustedQuantity = Number(quantity);
        if (!adjustedQuantity || adjustedQuantity <= 0) return;

        setIsSaving(true);
        try {
            const delta = type === 'add' ? adjustedQuantity : -adjustedQuantity;
            const newQuantity = (item.quantity || 0) + delta;
            const isMenuProduct = !!item.isMenuProduct;

            // Prepare Log Type
            let transactionType = type as any;
            if (tag !== 'standard') {
                transactionType = tag;
            }

            const adjustPayload = {
                itemId: item.id,
                delta,
                type: transactionType,
                notes: notes || (tag === 'expiry_cleanup' ? 'Expiry Cleanup' : tag === 'correction' ? 'Stock Correction' : 'Manual Stock Adjustment'),
                userId: userName || 'Admin',
                userName: userName || 'Admin',
                branchId: activeBranchId || 'all',
                businessDate: settings?.businessDate || new Date().toISOString().split('T')[0]
            };

            // --- SQLITE EMBEDDED MODE (Browser Offline First) ---
            if (isSqliteLocalEnabled) {
                try {
                    const { sqliteService } = await import('../../services/sqliteService');
                    await sqliteService.initialize();
                    const now = new Date().toISOString();

                    if (isMenuProduct) {
                        const rows = await sqliteService.query('SELECT data FROM products WHERE id = ?', [item.id]);
                        const currentData = rows.length > 0 ? JSON.parse(rows[0].data) : item;
                        const prevQty = currentData.inventoryConfig?.currentStock || 0;
                        const updatedQty = Math.max(0, prevQty + delta);

                        const updatedItem = {
                            ...currentData,
                            isAvailable: updatedQty > 0,
                            inventoryConfig: {
                                ...(currentData.inventoryConfig || { mode: 'stock' }),
                                currentStock: updatedQty
                            },
                            updatedAt: now
                        };

                        let syncStatus = 'pending';
                        if (isSqliteCloudSyncEnabled && navigator.onLine) {
                            try {
                                const { doc: fbDoc, updateDoc: fbUpdate, increment: inc } = await import('firebase/firestore');
                                const { db: fbDb } = await import('../../firebase');
                                await fbUpdate(fbDoc(fbDb, 'products', item.id), {
                                    isAvailable: updatedQty > 0,
                                    'inventoryConfig.currentStock': inc(delta)
                                });
                                syncStatus = 'synced';
                            } catch (fbErr) {
                                console.error('[StockAdjust Product] Cloud sync failed:', fbErr);
                            }
                        }

                        await sqliteService.run(
                            'INSERT INTO products (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                            [item.id, JSON.stringify(updatedItem), now, syncStatus]
                        );

                        await logInventoryTransaction({
                            itemId: item.id,
                            itemName: item.name,
                            type: transactionType,
                            quantity: delta,
                            previousQuantity: prevQty,
                            newQuantity: updatedQty,
                            trackingMode: 'stock',
                            itemCategory: 'menu_item',
                            branchId: activeBranchId || 'all',
                            userId: userName || 'Admin',
                            userName: userName || 'Admin',
                            notes: adjustPayload.notes,
                            businessDate: adjustPayload.businessDate
                        });

                        if (onSuccess) onSuccess(updatedQty);
                        onClose();
                        return;
                    }

                    // Read current item
                    const rows = await sqliteService.query('SELECT data FROM inventories WHERE id = ?', [item.id]);
                    const currentData = rows.length > 0 ? JSON.parse(rows[0].data) : item;
                    const prevQty = currentData.quantity || 0;
                    const updatedQty = prevQty + delta;

                    const updatedItem = {
                        ...currentData,
                        quantity: updatedQty,
                        stockIn: (currentData.stockIn || 0) + (type === 'add' ? adjustedQuantity : 0),
                        stockOut: (currentData.stockOut || 0) + (type === 'deduct' ? adjustedQuantity : 0),
                        updatedAt: now
                    };

                    let syncStatus = 'pending';
                    if (isSqliteCloudSyncEnabled && navigator.onLine) {
                        try {
                            const { writeBatch: wb, doc: fbDoc, increment: inc } = await import('firebase/firestore');
                            const { db: fbDb } = await import('../../firebase');
                            const batch = wb(fbDb);
                            const itemRef = fbDoc(fbDb, 'inventory', item.id);
                            const updateData: any = { quantity: inc(delta) };
                            if (type === 'add') updateData.stockIn = inc(adjustedQuantity);
                            else updateData.stockOut = inc(adjustedQuantity);
                            batch.update(itemRef, updateData);
                            await batch.commit();
                            syncStatus = 'synced';
                        } catch (fbErr) {
                            console.error('[StockAdjust] Cloud sync failed:', fbErr);
                        }
                    }

                    await sqliteService.run(
                        'INSERT INTO inventories (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [item.id, JSON.stringify(updatedItem), now, syncStatus]
                    );

                    // Log transaction (logInventoryTransaction already handles SQLite)
                    await logInventoryTransaction({
                        itemId: item.id,
                        itemName: item.name,
                        type: transactionType,
                        quantity: delta,
                        previousQuantity: prevQty,
                        newQuantity: updatedQty,
                        branchId: activeBranchId || 'all',
                        userId: userName || 'Admin',
                        userName: userName || 'Admin',
                        notes: adjustPayload.notes,
                        businessDate: adjustPayload.businessDate
                    });

                    if (onSuccess) onSuccess();
                    onClose();
                    return;
                } catch (sqlErr: any) {
                    console.error('[StockAdjust] SQLite mode failed:', sqlErr);
                    throw new Error(`SQLite stock update failed: ${sqlErr.message}`);
                }
            }

            // --- MONGO / LOCAL SERVER MODE (MongoDB or Local Server SQLite) ---
            // --- MONGO / LOCAL SERVER MODE (MongoDB or Local Server SQLite) ---
            const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
            if (isTauri && isMongoLocalEnabled) {
                try {
                    const { mongoService } = await import('../../services/mongoService');
                    const now = new Date().toISOString();

                    if (isMenuProduct) {
                        const rows = await mongoService.find('products', { id: item.id }).catch(() => []);
                        const currentData = rows.length > 0 ? rows[0] : item;
                        const prevQty = currentData.inventoryConfig?.currentStock || 0;
                        const updatedQty = Math.max(0, prevQty + delta);
                        const updatedItem = {
                            ...currentData,
                            isAvailable: updatedQty > 0,
                            inventoryConfig: {
                                ...(currentData.inventoryConfig || { mode: 'stock' }),
                                currentStock: updatedQty
                            },
                            updatedAt: now
                        };
                        await mongoService.updateOne('products', { id: item.id }, updatedItem, true);

                        await logInventoryTransaction({
                            itemId: item.id,
                            itemName: item.name,
                            type: transactionType,
                            quantity: delta,
                            previousQuantity: prevQty,
                            newQuantity: updatedQty,
                            trackingMode: 'stock',
                            itemCategory: 'menu_item',
                            branchId: activeBranchId || 'all',
                            userId: userName || 'Admin',
                            userName: userName || 'Admin',
                            notes: adjustPayload.notes,
                            businessDate: adjustPayload.businessDate
                        });

                        if (onSuccess) onSuccess(updatedQty);
                        onClose();
                        return;
                    }

                    const rows = await mongoService.find('inventory', { id: item.id }).catch(() => []);
                    const currentData = rows.length > 0 ? rows[0] : item;
                    const prevQty = currentData.quantity || 0;
                    const updatedQty = prevQty + delta;
                    const updatedItem = {
                        ...currentData,
                        quantity: updatedQty,
                        stockIn: (currentData.stockIn || 0) + (type === 'add' ? adjustedQuantity : 0),
                        stockOut: (currentData.stockOut || 0) + (type === 'deduct' ? adjustedQuantity : 0),
                        updatedAt: now
                    };
                    await mongoService.updateOne('inventory', { id: item.id }, updatedItem, true);

                    await logInventoryTransaction({
                        itemId: item.id,
                        itemName: item.name,
                        type: transactionType,
                        quantity: delta,
                        previousQuantity: prevQty,
                        newQuantity: updatedQty,
                        branchId: activeBranchId || 'all',
                        userId: userName || 'Admin',
                        userName: userName || 'Admin',
                        notes: adjustPayload.notes,
                        businessDate: adjustPayload.businessDate
                    });

                    if (onSuccess) onSuccess(updatedQty);
                    onClose();
                    return;
                } catch (mongoErr: any) {
                    console.error('[StockAdjust] Native Tauri Mongo stock adjust failed:', mongoErr);
                    throw new Error(`Native Mongo stock adjust failed: ${mongoErr.message}`);
                }
            }

            const activeIp = isMongoLocalEnabled ? (mongoIp || '127.0.0.1') : (localServerIp || '127.0.0.1');
            const isLocalMode = isMongoLocalEnabled || isLocalFirst || databaseType === 'sqlite';

            if (isLocalMode) {
                const browserHost = window.location.hostname;
                const isLocalBrowser = browserHost === 'localhost' || browserHost === '127.0.0.1' || browserHost === '::1';
                const targetIp = isLocalBrowser ? '127.0.0.1' : ((activeIp === 'localhost' || activeIp === '127.0.0.1') ? '127.0.0.1' : activeIp);

                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), 5000);

                try {
                    const endpoint = isMenuProduct ? `http://${targetIp}:3001/api/products/adjust-stock` : `http://${targetIp}:3001/api/inventory/adjust`;
                    const res = await fetch(endpoint, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(adjustPayload),
                        signal: controller.signal
                    });
                    clearTimeout(timeoutId);

                    if (!res.ok) {
                        const errData = await res.json().catch(() => ({}));
                        throw new Error(errData.error || `Server returned ${res.status}`);
                    }

                    const resData = await res.json().catch(() => ({}));
                    if (onSuccess) onSuccess(resData.newStock ?? (item.quantity + delta));
                    onClose();
                    return;
                } catch (mongoErr: any) {
                    clearTimeout(timeoutId);
                    console.error('[StockAdjust] Local server mode failed:', mongoErr);
                    throw new Error(`Local server update failed: ${mongoErr.message}. Check connection to ${targetIp}.`);
                }
            }

            // --- FIREBASE MODE ---
            if (isMenuProduct) {
                const itemRef = doc(db, 'products', item.id);
                const prevQty = item.quantity || 0;
                const updatedQty = Math.max(0, prevQty + delta);
                await updateDoc(itemRef, {
                    isAvailable: updatedQty > 0,
                    'inventoryConfig.currentStock': increment(delta)
                });

                await logInventoryTransaction({
                    itemId: item.id,
                    itemName: item.name,
                    type: transactionType,
                    quantity: delta,
                    previousQuantity: prevQty,
                    newQuantity: updatedQty,
                    trackingMode: 'stock',
                    itemCategory: 'menu_item',
                    branchId: activeBranchId || 'all',
                    userId: userName || 'Admin',
                    userName: userName || 'Admin',
                    notes: adjustPayload.notes,
                    businessDate: adjustPayload.businessDate
                });

                if (onSuccess) onSuccess(updatedQty);
                onClose();
                return;
            }

            const batch = writeBatch(db);
            const itemRef = doc(db, 'inventory', item.id);
            
            const updateData: any = { quantity: increment(delta) };
            if (type === 'add') {
                updateData.stockIn = increment(adjustedQuantity);
            } else {
                updateData.stockOut = increment(adjustedQuantity);
            }
            batch.update(itemRef, updateData);

            await batch.commit();

            // Log Transaction
            await logInventoryTransaction({
                itemId: item.id,
                itemName: item.name,
                type: transactionType,
                quantity: delta,
                previousQuantity: item.quantity || 0,
                newQuantity: newQuantity,
                branchId: activeBranchId || 'all',
                userId: userName || 'Admin',
                userName: userName || 'Admin',
                notes: adjustPayload.notes,
                businessDate: adjustPayload.businessDate
            });

            if (onSuccess) onSuccess();
            onClose();
        } catch (error) {
            console.error('Error adjusting stock:', error);
            alert(`Failed to update stock: ${error instanceof Error ? error.message : 'Unknown error'}`);
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-dark/90 backdrop-blur-md" onClick={() => !isSaving && onClose()}></div>
            <div className="relative w-full max-w-md bg-surface border border-border-subtle rounded-[2.5rem] shadow-2xl overflow-hidden animate-in zoom-in duration-300">
                <div className="px-5 py-4 sm:p-6 border-b border-border-subtle bg-surface-light flex justify-between items-center">
                    <div>
                        <h2 className="text-xl font-black text-text-main uppercase tracking-tight leading-none mb-1">Adjust Stock</h2>
                        <h3 className="text-[10px] text-text-muted font-bold uppercase tracking-widest">{item.name}</h3>
                    </div>
                    <button 
                        onClick={() => !isSaving && onClose()}
                        className="p-2.5 bg-surface-lighter border border-border-subtle hover:border-red-500/50 text-text-muted hover:text-red-500 rounded-xl transition-all cursor-pointer group"
                    >
                        <X className="w-5 h-5 group-active:scale-90" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-6">
                    <div className="bg-dark/40 border border-border-subtle rounded-2xl p-4 flex justify-between items-center">
                        <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">Current Active Stock</span>
                        <div className="flex items-baseline gap-1">
                            <span className="text-xl font-black text-text-main leading-none">{item.quantity}</span>
                            <span className="text-[10px] font-bold text-text-muted uppercase">{item.unit}</span>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <button
                            type="button"
                            onClick={() => setType('add')}
                            className={`p-4 rounded-2xl border transition-all flex flex-col items-center justify-center gap-2 cursor-pointer ${
                                type === 'add' 
                                ? 'bg-green-500/10 border-green-500 text-green-500 shadow-[0_0_15px_rgba(34,197,94,0.15)]' 
                                : 'bg-surface-light border-border-subtle text-text-muted hover:border-green-500/50'
                            }`}
                        >
                            <ArrowUpRight className="w-6 h-6" />
                            <span className="text-[10px] font-black uppercase tracking-widest">Stock In</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setType('deduct')}
                            className={`p-4 rounded-2xl border transition-all flex flex-col items-center justify-center gap-2 cursor-pointer ${
                                type === 'deduct' 
                                ? 'bg-red-500/10 border-red-500 text-red-500 shadow-[0_0_15px_rgba(239,68,68,0.15)]' 
                                : 'bg-surface-light border-border-subtle text-text-muted hover:border-red-500/50'
                            }`}
                        >
                            <ArrowDownLeft className="w-6 h-6" />
                            <span className="text-[10px] font-black uppercase tracking-widest">Stock Out</span>
                        </button>
                    </div>

                    <div className="space-y-4">
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">
                                Quantity to {type === 'add' ? 'Add' : 'Deduct'}
                            </label>
                            <input
                                required
                                type="number"
                                min="0.01"
                                step="any"
                                value={quantity}
                                onChange={(e) => setQuantity(Number(e.target.value))}
                                className={`w-full bg-dark/40 border border-border-subtle rounded-2xl px-5 py-4 text-sm font-black text-text-main focus:outline-none focus:ring-1 focus:border-transparent transition-all ${
                                    type === 'add' ? 'focus:ring-green-500/50' : 'focus:ring-red-500/50'
                                }`}
                                placeholder="0.00"
                            />
                        </div>

                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">
                                Adjustment Reason
                            </label>
                            <select
                                value={tag}
                                onChange={(e) => setTag(e.target.value as any)}
                                className={`w-full bg-dark/40 border border-border-subtle rounded-2xl px-5 py-4 text-xs font-black uppercase tracking-widest focus:outline-none focus:ring-1 focus:border-transparent transition-all cursor-pointer ${
                                    tag === 'expiry_cleanup' ? 'text-orange-500 focus:ring-orange-500/50' :
                                    tag === 'correction' ? 'text-blue-500 focus:ring-blue-500/50' :
                                    'text-text-main focus:ring-primary/50'
                                }`}
                                style={{ colorScheme: 'dark' }}
                            >
                                <option className="bg-dark text-text-main py-2" value="standard">Standard {type === 'add' ? 'Stock In' : 'Stock Out'}</option>
                                {type === 'deduct' && <option className="bg-dark text-orange-500 py-2" value="expiry_cleanup">Expiry Cleanup (Spoilage)</option>}
                                <option className="bg-dark text-blue-500 py-2" value="correction">Audit / Inventory Correction</option>
                            </select>
                        </div>

                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">
                                Operations Notes (Optional)
                            </label>
                            <input
                                type="text"
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                                className="w-full bg-dark/40 border border-border-subtle rounded-2xl px-5 py-3 text-xs text-text-main focus:outline-none focus:ring-1 focus:ring-primary/50 transition-all placeholder:text-text-muted/30"
                                placeholder={`e.g. ${type === 'add' ? 'Received new shipment' : 'Damaged items from storage'}`}
                            />
                        </div>
                    </div>

                    <button
                        disabled={isSaving || !quantity || quantity <= 0}
                        type="submit"
                        className={`w-full py-4 rounded-full font-black text-[12px] uppercase tracking-widest text-dark transition-all cursor-pointer flex items-center justify-center gap-3 ${
                            type === 'add' 
                            ? 'bg-green-500 hover:bg-green-400 shadow-lg shadow-green-500/20' 
                            : 'bg-red-500 hover:bg-red-400 shadow-lg shadow-red-500/20'
                        } disabled:opacity-50 disabled:cursor-not-allowed`}
                    >
                        {isSaving ? (
                            <>
                                <div className="size-4 border-2 border-dark/20 border-t-dark rounded-full animate-spin"></div>
                                Updating Database...
                            </>
                        ) : (
                            `Confirm ${type === 'add' ? 'Stock In' : 'Stock Out'} (+/-)`
                        )}
                    </button>
                </form>
            </div>
        </div>
    );
}
