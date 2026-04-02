import { useState, type FC } from 'react';
import type { MenuItem, Variant, Flavor } from '../../../types/menu';
import { useCartStore } from '../../../store/useCartStore';
import { X, Check } from 'lucide-react';

interface VariantSelectionModalProps {
    item: MenuItem;
    onClose: () => void;
    onSelect: (variant?: Variant, flavor?: Flavor) => void;
}

const VariantSelectionModal: FC<VariantSelectionModalProps> = ({ item, onClose, onSelect }) => {
    const cart = useCartStore(state => state.items);
    const [selectedVariant, setSelectedVariant] = useState<Variant | undefined>(
        item.variants && item.variants.length > 0 ? item.variants.find(v => v.isAvailable) : undefined
    );
    const [selectedFlavor, setSelectedFlavor] = useState<Flavor | undefined>(
        item.flavors && item.flavors.length > 0 ? item.flavors.find(f => f.isAvailable) : undefined
    );

    const getVariantCount = (variantId: string) => {
        const cartItem = cart.find(i => i.id === item.id && i.selectedVariant?.id === variantId);
        return cartItem?.quantity || 0;
    };

    const getFlavorCount = (flavorId: string) => {
        const cartItem = cart.find(i => i.id === item.id && i.selectedFlavor?.id === flavorId);
        return cartItem?.quantity || 0;
    };

    const handleConfirm = () => {
        if (item.variants && item.variants.length > 0 && !selectedVariant) return;
        if (item.flavors && item.flavors.length > 0 && !selectedFlavor) return;
        onSelect(selectedVariant, selectedFlavor);
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-md" onClick={onClose}></div>
            <div className="relative bg-surface border border-white/10 w-full max-w-sm rounded-[2.5rem] overflow-hidden shadow-2xl flex flex-col animate-in zoom-in-95 fade-in duration-300">
                <div className="p-8 border-b border-white/5 flex justify-between items-center bg-surface">
                    <div>
                        <h2 className="text-xl font-bold text-main tracking-tight italic uppercase">Select Options</h2>
                        <p className="text-[10px] text-primary font-black uppercase tracking-widest mt-1 opacity-70">{item.title}</p>
                    </div>
                    <button onClick={onClose} className="size-10 rounded-full hover:bg-white/5 flex items-center justify-center text-muted transition-colors cursor-pointer border border-white/5">
                        <X size={18} />
                    </button>
                </div>

                <div className="p-6 space-y-6 max-h-[60vh] overflow-y-auto custom-scrollbar">
                    {/* Variants Section */}
                    {item.variants && item.variants.length > 0 && (
                        <div className="space-y-3">
                            <h3 className="text-[10px] font-black text-white/50 uppercase tracking-widest ml-1 italic">Choose Size / Variant</h3>
                            <div className="grid grid-cols-1 gap-2">
                                {item.variants.map((variant) => {
                                    const count = getVariantCount(variant.id);
                                    const isSelected = selectedVariant?.id === variant.id;
                                    return (
                                        <button
                                            key={variant.id}
                                            disabled={!variant.isAvailable}
                                            onClick={(e) => {
                                                e.preventDefault();
                                                setSelectedVariant(variant);
                                            }}
                                            className={`w-full relative flex items-center justify-between p-4 rounded-2xl transition-all duration-300 group overflow-hidden ${!variant.isAvailable
                                                ? 'bg-dark/5 border border-white/5 opacity-40 cursor-not-allowed'
                                                : isSelected 
                                                    ? 'bg-primary/10 border-primary cursor-pointer'
                                                    : 'bg-darker border border-white/5 hover:border-primary/50 hover:bg-primary/5 cursor-pointer'
                                                }`}
                                        >
                                            {count > 0 && (
                                                <div className="absolute top-0 right-0 bg-primary text-black text-[9px] font-black px-3 py-1 rounded-bl-xl shadow-lg animate-in zoom-in duration-300">
                                                    {count} IN CART
                                                </div>
                                            )}
                                            <div className="flex flex-col items-start pr-8">
                                                <span className={`font-bold uppercase tracking-widest text-[11px] italic transition-colors ${!variant.isAvailable ? 'text-muted' : isSelected ? 'text-primary' : 'text-main group-hover:text-primary'}`}>{variant.label}</span>
                                                {!variant.isAvailable && <span className="text-[8px] font-black text-red-500 uppercase mt-1 tracking-tighter italic">Temporarily Out</span>}
                                            </div>
                                            <div className="flex items-center gap-3">
                                                <span className={`font-mono font-bold text-sm ${variant.isAvailable ? 'text-primary' : 'text-muted'}`}>{variant.price.toFixed(0)}</span>
                                                {isSelected && (
                                                    <div className="size-5 shrink-0 rounded-full bg-primary flex items-center justify-center text-black">
                                                        <Check size={12} strokeWidth={4} />
                                                    </div>
                                                )}
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* Flavors Section */}
                    {item.flavors && item.flavors.length > 0 && (
                        <div className="space-y-3">
                            <h3 className="text-[10px] font-black text-white/50 uppercase tracking-widest ml-1 italic">Choose Flavor</h3>
                            <div className="grid grid-cols-2 gap-2">
                                {item.flavors.map((flavor) => {
                                    const count = getFlavorCount(flavor.id);
                                    const isSelected = selectedFlavor?.id === flavor.id;
                                    return (
                                        <button
                                            key={flavor.id}
                                            disabled={!flavor.isAvailable}
                                            onClick={(e) => {
                                                e.preventDefault();
                                                setSelectedFlavor(flavor);
                                            }}
                                            className={`relative flex items-center justify-between p-3 rounded-2xl transition-all duration-300 group overflow-hidden ${!flavor.isAvailable
                                                ? 'bg-dark/5 border border-white/5 opacity-40 cursor-not-allowed'
                                                : isSelected 
                                                    ? 'bg-primary/10 border-primary cursor-pointer'
                                                    : 'bg-darker border border-white/5 hover:border-primary/50 hover:bg-primary/5 cursor-pointer'
                                                }`}
                                        >
                                            {count > 0 && (
                                                <div className="absolute top-0 right-0 bg-primary text-black text-[8px] font-black px-2 py-0.5 rounded-bl-xl shadow-lg animate-in zoom-in duration-300">
                                                    {count} IN CART
                                                </div>
                                            )}
                                            <span className={`font-bold uppercase tracking-widest text-[10px] italic transition-colors truncate text-left ${!flavor.isAvailable ? 'text-muted' : isSelected ? 'text-primary' : 'text-main group-hover:text-primary'}`}>{flavor.label}</span>
                                            {isSelected && (
                                                <div className="size-4 shrink-0 rounded-full bg-primary flex items-center justify-center text-black ml-2">
                                                    <Check size={10} strokeWidth={4} />
                                                </div>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </div>

                <div className="p-6 bg-black/40 border-t border-white/5 flex flex-col gap-4">
                    <button
                        onClick={handleConfirm}
                        className="w-full h-12 rounded-full bg-primary text-black text-[11px] font-black uppercase tracking-[0.2em] shadow-lg shadow-primary/20 hover:bg-primary-light hover:scale-[1.02] transition-all cursor-pointer italic"
                    >
                        Confirm Selection
                    </button>
                    <p className="text-[9px] text-muted font-black uppercase tracking-[0.2em] italic text-center">Crafted for your perfect taste</p>
                </div>
            </div>
        </div>
    );
};

export default VariantSelectionModal;
