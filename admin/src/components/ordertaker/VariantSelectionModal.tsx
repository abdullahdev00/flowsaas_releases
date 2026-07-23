
import { useState, useEffect, type FC } from 'react';
import { X, Check } from 'lucide-react';
import type { MenuItem, Variant, Flavor } from './types';

interface VariantSelectionModalProps {
    item: MenuItem;
    onClose: () => void;
    onSelect: (variant?: Variant, flavor?: Flavor, quantity?: number) => void;
    cart: any[];
    customizingItem?: any | null;
    selectedPartner?: any | null;
}

const VariantSelectionModal: FC<VariantSelectionModalProps> = ({ item, onClose, onSelect, cart, customizingItem, selectedPartner }) => {
    const [selectedVariant, setSelectedVariant] = useState<Variant | undefined>(
        item.variants && item.variants.length > 0 ? item.variants.find(v => v.isAvailable) : undefined
    );

    const [selectedFlavor, setSelectedFlavor] = useState<Flavor | undefined>(
        item.flavors && item.flavors.length > 0 ? item.flavors.find(f => f.isAvailable) : undefined
    );

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
                return;
            }

            const availableVariants = item.variants?.filter(v => v.isAvailable) || [];
            const availableFlavors = item.flavors?.filter(f => f.isAvailable) || [];

            // Up/Down arrows to navigate variants
            if (availableVariants.length > 0 && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
                e.preventDefault();
                const currentIdx = selectedVariant ? availableVariants.findIndex(v => v.id === selectedVariant.id) : -1;
                let nextIdx = currentIdx;
                if (e.key === 'ArrowDown') {
                    nextIdx = currentIdx < availableVariants.length - 1 ? currentIdx + 1 : 0;
                } else {
                    nextIdx = currentIdx > 0 ? currentIdx - 1 : availableVariants.length - 1;
                }
                if (availableVariants[nextIdx]) {
                    setSelectedVariant(availableVariants[nextIdx]);
                }
            }

            // Left/Right arrows to navigate flavors
            if (availableFlavors.length > 0 && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
                e.preventDefault();
                const currentIdx = selectedFlavor ? availableFlavors.findIndex(f => f.id === selectedFlavor.id) : -1;
                let nextIdx = currentIdx;
                if (e.key === 'ArrowRight') {
                    nextIdx = currentIdx < availableFlavors.length - 1 ? currentIdx + 1 : 0;
                } else {
                    nextIdx = currentIdx > 0 ? currentIdx - 1 : availableFlavors.length - 1;
                }
                if (availableFlavors[nextIdx]) {
                    setSelectedFlavor(availableFlavors[nextIdx]);
                }
            }

            // Enter to confirm
            if (e.key === 'Enter') {
                e.preventDefault();
                if (item.flavors && item.flavors.length > 0) {
                    if (selectedVariant && selectedFlavor) {
                        onSelect(selectedVariant, selectedFlavor, 1);
                    }
                } else if (item.variants && item.variants.length > 0) {
                    if (selectedVariant) {
                        onSelect(selectedVariant, undefined, 1);
                    }
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [item, selectedVariant, selectedFlavor, onClose, onSelect]);

    const getVariantCount = (vId: string) => {
        const inCart = cart
            .filter(i => i.id === item.id && i.selectedVariant?.id === vId)
            .reduce((acc, i) => acc + i.quantity, 0);
        
        const inBundle = customizingItem?.subItems
            ?.filter((si: any) => si.id === item.id && si.title.includes(item.variants?.find(v => v.id === vId)?.label || ''))
            .length || 0;

        return { total: inCart + inBundle, inBundle };
    };

    const getFlavorCount = (fId: string) => {
        const inCart = cart
            .filter(i => i.id === item.id && i.selectedFlavor?.id === fId)
            .reduce((acc, i) => acc + i.quantity, 0);

        const inBundle = customizingItem?.subItems
            ?.filter((si: any) => si.id === item.id && si.title.includes(item.flavors?.find(f => f.id === fId)?.label || ''))
            .length || 0;

        return { total: inCart + inBundle, inBundle };
    };

    const handleVariantClick = (v: Variant) => {
        if (!v.isAvailable) return;
        
        // If it's already selected, clicking it again adds to cart
        if (selectedVariant?.id === v.id) {
            handleConfirm();
        } else {
            // First time click selects it
            setSelectedVariant(v);
        }
    };

    const handleFlavorClick = (f: Flavor) => {
        if (!f.isAvailable) return;

        // Selecting or changing a flavor adds the currently selected variant+flavor combination to cart
        // This makes it extremely fast to add multiple flavors
        setSelectedFlavor(f);
        
        // Validation: ensures required variant is selected before adding flavor
        if (item.variants && item.variants.length > 0 && !selectedVariant) return;
        
        // Add to cart with the new flavor
        onSelect(selectedVariant, f, 1);
    };

    const handleConfirm = () => {
        // Validation: ensures required selections are made if available
        if (item.variants && item.variants.length > 0 && !selectedVariant) return;
        if (item.flavors && item.flavors.length > 0 && !selectedFlavor) return;

        onSelect(selectedVariant, selectedFlavor, 1);
    };

    return (
        <div
            className="fixed inset-0 z-[1100] flex items-center justify-center p-4 bg-dark/80 backdrop-blur-sm cursor-default"
            onClick={onClose}
        >
            <div
                className="bg-surface border border-border-subtle w-full max-w-md rounded-3xl overflow-hidden shadow-2xl flex flex-col"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="p-6 border-b border-border-subtle flex justify-between items-center bg-surface">
                    <div>
                        <h2 className="text-xl font-black text-text-main uppercase tracking-tighter">Fast Add</h2>
                        <p className="text-[10px] text-text-main font-black uppercase tracking-widest">{item.title}</p>
                    </div>
                    <button onClick={onClose} className="size-10 rounded-full hover:bg-surface-light flex items-center justify-center text-text-muted transition-colors cursor-pointer">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="p-4 space-y-6 flex-1 overflow-y-auto max-h-[60vh] custom-scrollbar">
                    {/* Variants Section */}
                    {item.variants && item.variants.length > 0 && (
                        <div className="space-y-3">
                            <h3 className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1 text-center">Click selected item to Add to Cart</h3>
                            <div className="grid grid-cols-1 gap-2">
                                {item.variants.map((v) => {
                                    const variantData = getVariantCount(v.id);
                                    return (
                                        <button
                                            key={v.id}
                                            disabled={!v.isAvailable}
                                            onClick={() => handleVariantClick(v)}
                                            className={`w-full flex items-center justify-between p-3 rounded-2xl transition-all border relative overflow-hidden group ${!v.isAvailable
                                                ? 'bg-surface-lighter border-border-subtle opacity-50 cursor-not-allowed'
                                                : selectedVariant?.id === v.id
                                                    ? 'bg-primary/10 border-primary text-primary shadow-lg shadow-primary/5 scale-[1.02]'
                                                    : 'bg-surface-light border-border-subtle hover:border-text-muted/30 cursor-pointer active:scale-95'
                                                }`}
                                        >
                                            {variantData.total > 0 && (
                                                <div key={variantData.total} className="absolute top-0 right-0 bg-primary text-black text-[8px] font-black px-2 py-0.5 rounded-bl-lg shadow-lg animate-in zoom-in duration-300 uppercase">
                                                    {variantData.total} {variantData.inBundle > 0 ? 'In Bundle' : 'In Cart'}
                                                </div>
                                            )}
                                            <div className="flex flex-col items-start transition-transform group-active:scale-95">
                                                <span className="font-black uppercase tracking-widest text-[11px] group-hover:text-text-main transition-colors flex items-center gap-1.5">
                                                    <span>{v.label}</span>
                                                    {(v.labelUrdu || v.nameUrdu) && <span className="font-serif font-bold text-primary text-xs" dir="rtl">({v.labelUrdu || v.nameUrdu})</span>}
                                                </span>
                                                <span className="font-mono font-bold text-[10px] mt-0.5">
                                                    {v.isOpenPrice ? (
                                                        'Open Price'
                                                    ) : (
                                                        `Rs. ${selectedPartner && v.platformPrices && v.platformPrices[selectedPartner.name] 
                                                            ? Number(v.platformPrices[selectedPartner.name]) 
                                                            : v.price}`
                                                    )}
                                                </span>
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
                            <h3 className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1 text-center">Selecting a flavor adds to cart</h3>
                            <div className="grid grid-cols-2 gap-2">
                                {item.flavors.map((f) => {
                                    const flavorData = getFlavorCount(f.id);
                                    return (
                                        <button
                                            key={f.id}
                                            disabled={!f.isAvailable}
                                            onClick={() => handleFlavorClick(f)}
                                            className={`flex items-center justify-between p-3 rounded-2xl transition-all border relative overflow-hidden group ${!f.isAvailable
                                                ? 'bg-surface-lighter border-border-subtle opacity-50 cursor-not-allowed'
                                                : selectedFlavor?.id === f.id
                                                    ? 'bg-primary/10 border-primary text-primary shadow-lg shadow-primary/5 scale-[1.02]'
                                                    : 'bg-surface-light border-border-subtle hover:border-text-muted/30 cursor-pointer active:scale-95'
                                                }`}
                                        >
                                            {flavorData.total > 0 && (
                                                <div key={flavorData.total} className="absolute top-0 right-0 bg-primary text-black text-[8px] font-black px-2 py-0.5 rounded-bl-lg shadow-lg animate-in zoom-in duration-300 uppercase">
                                                    {flavorData.total} {flavorData.inBundle > 0 ? 'In Bundle' : 'In Cart'}
                                                </div>
                                            )}
                                            <span className="font-black uppercase tracking-widest text-[10px] line-clamp-1 text-left group-hover:text-text-main transition-colors group-active:scale-95">{f.label}</span>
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

                <div className="p-4 bg-surface border-t border-border-subtle">
                    <button
                        onClick={onClose}
                        className="w-full py-4 rounded-2xl bg-surface-lighter border border-border-subtle text-text-main font-black uppercase tracking-[0.2em] text-[11px] hover:bg-surface-dark transition-all cursor-pointer"
                    >
                        Close Modal
                    </button>
                </div>
            </div>
        </div>
    );
};

export default VariantSelectionModal;
