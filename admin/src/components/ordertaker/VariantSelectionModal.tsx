import { useState, type FC } from 'react';
import { X, Check } from 'lucide-react';
import type { MenuItem, Variant, Flavor } from './types';

interface VariantSelectionModalProps {
    item: MenuItem;
    onClose: () => void;
    onSelect: (variant?: Variant, flavor?: Flavor) => void;
    cart: any[];
}

const VariantSelectionModal: FC<VariantSelectionModalProps> = ({ item, onClose, onSelect, cart }) => {
    const [selectedVariant, setSelectedVariant] = useState<Variant | undefined>(
        item.variants && item.variants.length > 0 ? item.variants.find(v => v.isAvailable) : undefined
    );
    const [selectedFlavor, setSelectedFlavor] = useState<Flavor | undefined>(
        item.flavors && item.flavors.length > 0 ? item.flavors.find(f => f.isAvailable) : undefined
    );

    const getVariantCount = (vId: string) => {
        return cart
            .filter(i => i.id === item.id && i.selectedVariant?.id === vId)
            .reduce((acc, i) => acc + i.quantity, 0);
    };

    const getFlavorCount = (fId: string) => {
        return cart
            .filter(i => i.id === item.id && i.selectedFlavor?.id === fId)
            .reduce((acc, i) => acc + i.quantity, 0);
    };

    const handleVariantClick = (v: Variant) => {
        setSelectedVariant(v);
        // If flavors exist but none selected, we can't add yet? 
        // Or if flavors exist, we use the selected one.
        if (item.flavors && item.flavors.length > 0) {
            if (selectedFlavor) {
                onSelect(v, selectedFlavor);
            }
            // If no flavor selected yet, just select the variant and wait for flavor click
        } else {
            onSelect(v, undefined);
        }
    };

    const handleFlavorClick = (f: Flavor) => {
        setSelectedFlavor(f);
        if (item.variants && item.variants.length > 0) {
            if (selectedVariant) {
                onSelect(selectedVariant, f);
            }
            // If no variant selected yet, just select the flavor and wait for variant click
        } else {
            onSelect(undefined, f);
        }
    };

    return (
        <div
            className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-dark/80 backdrop-blur-sm cursor-default"
            onClick={onClose}
        >
            <div
                className="bg-surface border border-border-subtle w-full max-w-md rounded-3xl overflow-hidden shadow-2xl flex flex-col"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="p-6 border-b border-border-subtle flex justify-between items-center bg-surface">
                    <div>
                        <h2 className="text-xl font-black text-text-main uppercase tracking-tighter">Customize Item</h2>
                        <p className="text-[10px] text-primary font-black uppercase tracking-widest">{item.title}</p>
                    </div>
                    <button onClick={onClose} className="size-10 rounded-full hover:bg-surface-light flex items-center justify-center text-text-muted transition-colors cursor-pointer">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="p-4 space-y-6 flex-1 overflow-y-auto max-h-[60vh] custom-scrollbar">
                    {/* Variants Section */}
                    {item.variants && item.variants.length > 0 && (
                        <div className="space-y-3">
                            <h3 className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Select Variant</h3>
                            <div className="grid grid-cols-1 gap-2">
                                {item.variants.map((v) => {
                                    const vCount = getVariantCount(v.id);
                                    return (
                                        <button
                                            key={v.id}
                                            disabled={!v.isAvailable}
                                            onClick={() => handleVariantClick(v)}
                                            className={`w-full flex items-center justify-between p-3 rounded-2xl transition-all border relative overflow-hidden group ${!v.isAvailable
                                                ? 'bg-surface-lighter border-border-subtle opacity-50 cursor-not-allowed'
                                                : selectedVariant?.id === v.id
                                                    ? 'bg-primary/10 border-primary text-primary'
                                                    : 'bg-surface-light border-border-subtle hover:border-text-muted/30 cursor-pointer active:scale-95'
                                                }`}
                                        >
                                            {vCount > 0 && (
                                                <div className="absolute top-0 right-0 bg-primary text-black text-[8px] font-black px-2 py-0.5 rounded-bl-lg shadow-lg animate-in zoom-in duration-300">
                                                    {vCount} IN CART
                                                </div>
                                            )}
                                            <div className="flex flex-col items-start">
                                                <span className="font-black uppercase tracking-widest text-[11px] group-hover:text-primary transition-colors">{v.label}</span>
                                                <span className="font-mono font-bold text-[10px] mt-0.5">Rs. {v.price}</span>
                                            </div>
                                            {selectedVariant?.id === v.id && (
                                                <div className="size-6 rounded-full bg-primary flex items-center justify-center text-black shadow-lg shadow-primary/20">
                                                    <Check className="w-4 h-4" />
                                                </div>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* Flavors Section */}
                    {item.flavors && item.flavors.length > 0 && (
                        <div className="space-y-3">
                            <h3 className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Select Flavor</h3>
                            <div className="grid grid-cols-2 gap-2">
                                {item.flavors.map((f) => {
                                    const fCount = getFlavorCount(f.id);
                                    return (
                                        <button
                                            key={f.id}
                                            disabled={!f.isAvailable}
                                            onClick={() => handleFlavorClick(f)}
                                            className={`flex items-center justify-between p-3 rounded-2xl transition-all border relative overflow-hidden group ${!f.isAvailable
                                                ? 'bg-surface-lighter border-border-subtle opacity-50 cursor-not-allowed'
                                                : selectedFlavor?.id === f.id
                                                    ? 'bg-primary/10 border-primary text-primary'
                                                    : 'bg-surface-light border-border-subtle hover:border-text-muted/30 cursor-pointer active:scale-95'
                                                }`}
                                        >
                                            {fCount > 0 && (
                                                <div className="absolute top-0 right-0 bg-primary text-black text-[8px] font-black px-2 py-0.5 rounded-bl-lg shadow-lg animate-in zoom-in duration-300">
                                                    {fCount} IN CART
                                                </div>
                                            )}
                                            <span className="font-black uppercase tracking-widest text-[10px] line-clamp-1 text-left group-hover:text-primary transition-colors">{f.label}</span>
                                            {selectedFlavor?.id === f.id && (
                                                <div className="size-5 rounded-full bg-primary flex items-center justify-center text-black flex-shrink-0 shadow-lg shadow-primary/20">
                                                    <Check className="w-3 h-3" />
                                                </div>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </div>

                <div className="p-4 bg-dark/40 border-t border-border-subtle flex flex-col gap-3">
                    <button
                        onClick={onClose}
                        className="w-full py-4 rounded-2xl bg-primary text-black font-black uppercase tracking-[0.2em] text-xs hover:scale-[1.02] active:scale-95 transition-all shadow-lg shadow-primary/10"
                    >
                        DONE / CLOSE
                    </button>
                </div>
            </div>
        </div>
    );
};

export default VariantSelectionModal;
