import React from 'react';
import { X, PlusCircle, Edit3, History } from 'lucide-react';

interface OrderEditHistoryModalProps {
    isOpen: boolean;
    onClose: () => void;
    orderNumber: string;
    editHistory: any[];
}

export const OrderEditHistoryModal: React.FC<OrderEditHistoryModalProps> = ({
    isOpen,
    onClose,
    orderNumber,
    editHistory
}) => {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4" onClick={(e) => e.stopPropagation()}>
            {/* Backdrop */}
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose}></div>

            {/* Modal Content */}
            <div className="relative bg-surface border border-border-subtle w-full max-w-lg rounded-2xl md:rounded-3xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200 flex flex-col max-h-[85vh]">
                {/* Header */}
                <div className="p-5 border-b border-border-subtle flex justify-between items-center bg-surface-light shrink-0">
                    <div>
                        <h2 className="text-base font-black text-text-main uppercase tracking-tight flex items-center gap-2">
                            <span className="size-1.5 bg-amber-500 rounded-full"></span>
                            Order #{orderNumber} Edit History
                        </h2>
                        <p className="text-[10px] text-text-muted font-medium mt-0.5">
                            Visual timeline of item modifications
                        </p>
                    </div>
                    <button onClick={onClose} className="size-8 flex shrink-0 items-center justify-center hover:bg-surface-lighter rounded-full text-text-muted hover:text-text-main transition-colors cursor-pointer">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Body (Scrollable) */}
                <div className="p-5 overflow-y-auto no-scrollbar flex-1 space-y-4">
                    {editHistory.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
                            <History className="w-12 h-12 text-text-muted/30 mb-3 animate-pulse animate-duration-3000" />
                            <p className="text-xs font-black text-text-main uppercase tracking-tight">No Edit History</p>
                            <p className="text-[10px] text-text-muted font-medium mt-1">This order hasn't been modified yet.</p>
                        </div>
                    ) : (
                        <div className="bg-surface-light rounded-2xl border border-border-subtle overflow-hidden divide-y divide-border-subtle">
                            {editHistory.map((entry: any, hIdx: number) => {
                                const rawDate = entry.editedAt;
                                const entryDate = rawDate ? (rawDate.seconds ? new Date(rawDate.seconds * 1000) : (typeof rawDate.toDate === 'function' ? rawDate.toDate() : new Date(rawDate))) : null;
                                const isValidDate = entryDate instanceof Date && !isNaN(entryDate.getTime());

                                // Compute changes relative to the previous history index
                                let changes: React.ReactNode[] = [];
                                if (hIdx === 0) {
                                    // Original Order
                                    changes = (entry.items || []).map((item: any, iIdx: number) => (
                                        <div key={iIdx} className="text-[11px] text-text-main/90 font-medium">
                                            Punched: <span className="font-bold text-primary">{item.quantity}x</span> {item.title} 
                                            {item.selectedVariant?.label && <span className="text-[9px] text-primary/70 font-bold ml-1">({item.selectedVariant.label})</span>}
                                            {item.selectedFlavor?.label && <span className="text-[9px] text-primary-light italic ml-1">({item.selectedFlavor.label})</span>}
                                        </div>
                                    ));
                                } else {
                                    const prevEntry = editHistory[hIdx - 1];
                                    const prevItems = prevEntry?.items || [];
                                    const currentItems = entry.items || [];

                                    // Track items we've seen
                                    const processedKeys = new Set<string>();

                                    // 1. Check for changes & additions
                                    currentItems.forEach((item: any) => {
                                        const key = `${item.id}-${item.selectedVariant?.id || ''}-${item.selectedFlavor?.id || ''}`;
                                        processedKeys.add(key);

                                        const prevItem = prevItems.find((pi: any) => 
                                            pi.id === item.id && 
                                            (pi.selectedVariant?.id === item.selectedVariant?.id) && 
                                            (pi.selectedFlavor?.id === item.selectedFlavor?.id)
                                        );

                                        if (prevItem) {
                                            if (item.quantity > prevItem.quantity) {
                                                changes.push(
                                                    <div key={key} className="text-[11px] text-green-500 font-bold flex items-center gap-1">
                                                        <span>+ Increased:</span> 
                                                        <span className="text-text-main font-black">{item.title}</span> 
                                                        <span>({prevItem.quantity} → {item.quantity})</span>
                                                    </div>
                                                );
                                            } else if (item.quantity < prevItem.quantity) {
                                                changes.push(
                                                    <div key={key} className="text-[11px] text-orange-500 font-bold flex items-center gap-1">
                                                        <span>- Decreased:</span> 
                                                        <span className="text-text-main font-black">{item.title}</span> 
                                                        <span>({prevItem.quantity} → {item.quantity})</span>
                                                    </div>
                                                );
                                            }
                                        } else {
                                            changes.push(
                                                <div key={key} className="text-[11px] text-emerald-600 font-black flex items-center gap-1">
                                                    <span>Added:</span> 
                                                    <span className="text-text-main font-black">{item.quantity}x {item.title}</span>
                                                </div>
                                            );
                                        }
                                    });

                                    // 2. Check for deletions
                                    prevItems.forEach((prevItem: any) => {
                                        const key = `${prevItem.id}-${prevItem.selectedVariant?.id || ''}-${prevItem.selectedFlavor?.id || ''}`;
                                        if (!processedKeys.has(key)) {
                                            changes.push(
                                                <div key={key} className="text-[11px] text-red-500 font-bold flex items-center gap-1">
                                                    <span>Deleted:</span> 
                                                    <span className="text-text-main font-black">{prevItem.quantity}x {prevItem.title}</span>
                                                </div>
                                            );
                                        }
                                    });
                                }

                                if (changes.length === 0) {
                                    changes.push(
                                        <div className="text-[11px] text-text-muted italic">
                                            No items changed
                                        </div>
                                    );
                                }

                                return (
                                    <div key={hIdx} className="p-4 flex items-start gap-4">
                                        <div className="flex flex-col items-center mt-1">
                                            <div className={`size-6 rounded-lg border border-border-subtle flex items-center justify-center bg-surface shadow-sm ${hIdx === 0 ? 'text-primary' : 'text-amber-500'}`}>
                                                {hIdx === 0 ? <PlusCircle className="w-3.5 h-3.5" /> : <Edit3 className="w-3.5 h-3.5" />}
                                            </div>
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center justify-between gap-2">
                                                <p className="text-[10px] text-text-main font-black uppercase tracking-tight">
                                                    {hIdx === 0 ? (
                                                        <span className="text-primary font-black">Original Placement</span>
                                                    ) : (
                                                        <span className="text-amber-500 font-black">Edit #{hIdx}</span>
                                                    )}
                                                </p>
                                                <span className="text-[9px] text-text-muted font-bold uppercase tracking-widest">
                                                    {isValidDate
                                                        ? new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }).format(entryDate)
                                                        : 'Time N/A'}
                                                </span>
                                            </div>
                                            <p className="text-[10px] text-text-muted font-medium mb-2">
                                                By: <span className="text-text-muted/80 font-black uppercase tracking-tighter">{entry.editedBy?.name || 'System / Cashier'}</span>
                                                {entry.editedBy?.role && <span className="text-[9px] text-text-muted/60 italic ml-1">({entry.editedBy.role})</span>}
                                            </p>
                                            <div className="space-y-1 bg-surface rounded-xl p-3 border border-border-subtle/50">
                                                {changes}
                                                <div className="text-[9px] text-text-muted font-bold mt-2 pt-2 border-t border-border-subtle/30 flex justify-between">
                                                    <span>Subtotal: PKR {entry.subtotal || entry.total}</span>
                                                    {entry.discount > 0 && <span>Discount: PKR {entry.discount}</span>}
                                                    <span>Total: PKR {entry.total}</span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="p-4 border-t border-border-subtle bg-surface-light flex justify-end shrink-0">
                    <button
                        onClick={onClose}
                        className="px-4 py-2 bg-surface hover:bg-surface-lighter border border-border-subtle rounded-xl text-xs font-black uppercase tracking-wider text-text-main transition-colors cursor-pointer"
                    >
                        Close
                    </button>
                </div>
            </div>
        </div>
    );
};
