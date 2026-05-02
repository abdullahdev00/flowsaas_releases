import { useState, useMemo } from 'react';
import { X, ChevronRight, ChevronLeft, Gift, Check, Search, Info } from 'lucide-react';
import type { MenuItem, Variant, Flavor } from './types';
import VariantSelectionModal from './VariantSelectionModal';

interface DealConfigurationModalProps {
    isOpen: boolean;
    onClose: () => void;
    onComplete: (selections: any[]) => void;
    deal: MenuItem;
    products: MenuItem[];
    cart?: any[];
    initialSelections?: any[];
    selectedPartner?: any | null;
}

export default function DealConfigurationModal({
    isOpen,
    onClose,
    onComplete,
    deal,
    products,
    cart = [],
    initialSelections = [],
    selectedPartner
}: DealConfigurationModalProps) {
    const [variantModalItem, setVariantModalItem] = useState<MenuItem | null>(null);

    const dynamicSteps = useMemo(() => {
        return (deal.items || []).map((item, index) => ({
            ...item,
            originalIndex: index
        })).filter(item => item.selectionType === 'category' || item.isFlavorDynamic);
    }, [deal.items]);

    const [currentStepIndex, setCurrentStepIndex] = useState(0);
    const [selections, setSelections] = useState<any[]>(initialSelections.length > 0 ? [...initialSelections] : []);
    const [searchTerm, setSearchTerm] = useState('');

    const currentStep = dynamicSteps[currentStepIndex];

    const stepProducts = useMemo(() => {
        if (!currentStep) return [];
        if (currentStep.selectionType === 'category') {
            let prods = products.filter(p => p.category === currentStep.categoryId);
            
            if (currentStep.variantLabel) {
                prods = prods.filter(p => 
                    p.variants?.some(v => v.label.trim().toLowerCase() === currentStep.variantLabel?.trim().toLowerCase() && v.isAvailable)
                );
            }
            if (currentStep.flavorLabel) {
                prods = prods.filter(p => 
                    p.flavors?.some(f => f.label.trim().toLowerCase() === currentStep.flavorLabel?.trim().toLowerCase() && f.isAvailable)
                );
            }
            return prods;
        }
        // For dynamic flavor of a fixed product, we just show that product
        return products.filter(p => p.id === currentStep.productId);
    }, [currentStep, products]);

    const filteredStepProducts = useMemo(() => {
        return stepProducts.filter(p => 
            p.title.toLowerCase().includes(searchTerm.toLowerCase())
        );
    }, [stepProducts, searchTerm]);

    const handleSelect = (product: MenuItem, variant?: Variant, flavor?: Flavor) => {
        const newSelection = {
            itemIndex: currentStep.originalIndex,
            productId: product.id,
            productTitle: product.title,
            price: variant 
                ? (selectedPartner && variant.platformPrices && variant.platformPrices[selectedPartner.name] ? Number(variant.platformPrices[selectedPartner.name]) : variant.price)
                : (selectedPartner && product.platformPrices && product.platformPrices[selectedPartner.name] ? Number(product.platformPrices[selectedPartner.name]) : product.price),
            costPrice: variant ? (variant.costPrice || 0) : (product.costPrice || 0),
            variantLabel: variant?.label,
            variantId: variant?.id,
            flavorLabel: flavor?.label,
            flavorId: flavor?.id
        };

        const updatedSelections = [...selections];
        updatedSelections[currentStepIndex] = newSelection;
        setSelections(updatedSelections);

        if (currentStepIndex < dynamicSteps.length - 1) {
            setCurrentStepIndex(prev => prev + 1);
            setSearchTerm('');
        }
    };

    const handleBack = () => {
        if (currentStepIndex > 0) {
            setCurrentStepIndex(prev => prev - 1);
            setSearchTerm('');
        }
    };

    const handleFinish = () => {
        if (selections.length === dynamicSteps.length && selections.every(s => s)) {
            onComplete(selections);
        }
    };

    if (!isOpen || !currentStep) return null;

    const isLastStep = currentStepIndex === dynamicSteps.length - 1;
    const canContinue = selections[currentStepIndex] !== undefined;

    return (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-dark/95 backdrop-blur-xl animate-in fade-in duration-300">
            <div className="w-full max-w-4xl bg-surface border border-border-subtle rounded-[2.5rem] overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
                {/* Header */}
                <div className="px-4 sm:px-8 py-4 sm:py-6 border-b border-border-subtle flex items-center justify-between bg-surface-lighter gap-4">
                    <div className="flex items-center gap-3 sm:gap-4">
                        <div className="size-10 sm:size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20 shadow-inner shrink-0">
                            <Gift size={20} className="sm:w-6 sm:h-6" />
                        </div>
                        <div>
                            <h2 className="text-lg sm:text-xl font-black text-text-main uppercase tracking-tight leading-none mb-1 sm:mb-1.5">{deal.title}</h2>
                            <p className="text-[8px] sm:text-[10px] font-black text-primary uppercase tracking-[0.1em] sm:tracking-[0.2em] leading-snug sm:leading-tight line-clamp-1 sm:line-clamp-none">Configure Deal Options • Step {currentStepIndex + 1} of {dynamicSteps.length}</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="size-8 sm:size-10 rounded-xl hover:bg-red-500/10 hover:text-red-500 text-text-muted flex items-center justify-center shrink-0 transition-all cursor-pointer">
                        <X size={18} className="sm:w-5 sm:h-5" />
                    </button>
                </div>

                {/* Progress Bar */}
                <div className="flex h-1.5 bg-border-subtle overflow-hidden">
                    {dynamicSteps.map((_, i) => (
                        <div 
                            key={i} 
                            className={`flex-1 transition-all duration-500 ${i <= currentStepIndex ? 'bg-primary shadow-[0_0_10px_rgba(212,175,55,0.4)]' : ''}`}
                        />
                    ))}
                </div>

                <div className="flex-1 overflow-hidden flex flex-col p-4 sm:p-8 gap-4 sm:gap-6">
                    {/* Step Instruction */}
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4 bg-surface-light p-3 sm:p-4 rounded-2xl border border-border-subtle">
                        <div className="flex items-center gap-2 sm:gap-3">
                            <div className="size-6 sm:size-8 rounded-lg bg-primary/20 flex items-center justify-center text-primary shrink-0">
                                <Info size={14} className="sm:w-4 sm:h-4" />
                            </div>
                            <p className="text-xs sm:text-sm font-bold text-text-main">
                                {currentStep.selectionType === 'category' 
                                    ? `Choose an item from ${currentStep.categoryName}`
                                    : `Select flavor for ${currentStep.productTitle}`}
                            </p>
                        </div>
                        <div className="relative w-full sm:w-auto">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted opacity-40" size={14} />
                            <input
                                type="text"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                placeholder="Search products..."
                                className="pl-9 pr-4 py-2 bg-surface border border-border-subtle rounded-xl text-xs font-bold text-text-main focus:border-primary outline-none w-full sm:w-48 transition-all h-10 sm:h-auto"
                            />
                        </div>
                    </div>

                    {/* Options Grid */}
                    <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar">
                        {currentStep.selectionType === 'category' ? (
                            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3">
                                {filteredStepProducts.map(product => {
                                    const isSelected = selections[currentStepIndex]?.productId === product.id;
                                    const handleProductClick = () => {
                                        let filteredProduct = { ...product };
                                        
                                        if (currentStep.variantLabel && filteredProduct.variants) {
                                            filteredProduct.variants = filteredProduct.variants.filter(
                                                v => v.label.trim().toLowerCase() === currentStep.variantLabel?.trim().toLowerCase() && v.isAvailable
                                            );
                                        }
                                        
                                        if (currentStep.flavorLabel && filteredProduct.flavors) {
                                            filteredProduct.flavors = filteredProduct.flavors.filter(
                                                f => f.label.trim().toLowerCase() === currentStep.flavorLabel?.trim().toLowerCase() && f.isAvailable
                                            );
                                        }

                                        const needsVariant = filteredProduct.variants && filteredProduct.variants.length > 0;
                                        const needsFlavor = filteredProduct.flavors && filteredProduct.flavors.length > 0;
                                        const hasMultipleOptions = (needsVariant && filteredProduct.variants!.length > 1) || 
                                                                   (needsFlavor && filteredProduct.flavors!.length > 1) || 
                                                                   (needsFlavor && !currentStep.flavorLabel); // if flavors exist and aren't forced, let user pick
                                        
                                        if (hasMultipleOptions) {
                                            setVariantModalItem(filteredProduct);
                                        } else {
                                            handleSelect(
                                                product, 
                                                needsVariant ? filteredProduct.variants![0] : undefined, 
                                                needsFlavor ? filteredProduct.flavors![0] : undefined
                                            );
                                        }
                                    };
                                    
                                    return (
                                        <button
                                            key={product.id}
                                            onClick={handleProductClick}
                                            className={`group relative aspect-square bg-surface border-2 rounded-2xl transition-all flex flex-col items-center justify-center p-3 gap-2 cursor-pointer ${isSelected ? 'border-primary bg-primary/5 shadow-xl shadow-primary/10' : 'border-border-subtle hover:border-primary/40 hover:bg-surface-light'}`}
                                        >
                                            <div className="size-12 sm:size-16 rounded-xl overflow-hidden border border-border-subtle bg-surface-lighter shadow-sm group-hover:scale-105 transition-transform duration-300">
                                                <img src={product.imageUrl} alt={product.title} className="w-full h-full object-cover" />
                                            </div>
                                            <div className="text-center w-full">
                                                <p className={`text-[9px] font-black uppercase tracking-tight leading-tight ${isSelected ? 'text-primary' : 'text-text-main group-hover:text-primary transition-colors'}`}>{product.title}</p>
                                            </div>

                                            {isSelected && (
                                                <div className="absolute top-2 right-2 size-6 rounded-full bg-primary text-black flex items-center justify-center shadow-lg border-2 border-surface animate-in zoom-in-50 duration-300">
                                                    <Check size={12} strokeWidth={4} />
                                                </div>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        ) : (
                            // Dynamic Flavor only for a fixed product
                            <div className="flex flex-col items-center justify-center h-full gap-6 sm:gap-8 max-w-2xl mx-auto py-4 sm:py-0 w-full px-2 sm:px-0">
                                <div className="flex flex-col items-center gap-3 sm:gap-4 text-center">
                                    <div className="size-24 sm:size-32 rounded-3xl overflow-hidden border-2 border-primary/20 shadow-2xl">
                                        <img src={products.find(p => p.id === currentStep.productId)?.imageUrl} className="w-full h-full object-cover" />
                                    </div>
                                    <div className="px-2">
                                        <h3 className="text-base sm:text-lg font-black text-text-main uppercase tracking-tight leading-tight">{currentStep.productTitle}</h3>
                                        <p className="text-[10px] sm:text-xs text-text-muted font-bold uppercase tracking-wider sm:tracking-widest mt-1 sm:mt-1">Select your preferred flavor</p>
                                    </div>
                                </div>
                                
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 w-full">
                                    {products.find(p => p.id === currentStep.productId)?.flavors?.map(flavor => {
                                        const isSelected = selections[currentStepIndex]?.flavorId === flavor.id;
                                        return (
                                            <button
                                                key={flavor.id}
                                                onClick={() => handleSelect(products.find(p => p.id === currentStep.productId)!, undefined, flavor)}
                                                className={`py-4 px-6 border-2 rounded-2xl font-black uppercase text-xs tracking-widest transition-all cursor-pointer ${isSelected ? 'border-primary bg-primary text-black shadow-xl shadow-primary/20' : 'border-border-subtle text-text-muted hover:border-primary/50 hover:text-primary hover:bg-primary/5'}`}
                                            >
                                                {flavor.label}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Footer */}
                <div className="px-4 sm:px-8 py-4 sm:py-6 border-t border-border-subtle bg-surface-lighter flex items-center justify-between">
                    <button
                        onClick={handleBack}
                        disabled={currentStepIndex === 0}
                        className={`flex items-center gap-1 sm:gap-2 px-4 sm:px-6 py-2.5 sm:py-3 rounded-2xl font-black uppercase text-[10px] sm:text-xs tracking-wider sm:tracking-widest transition-all ${currentStepIndex === 0 ? 'opacity-0 pointer-events-none' : 'text-text-muted hover:text-text-main hover:bg-surface-light cursor-pointer'}`}
                    >
                        <ChevronLeft size={16} className="sm:w-4 sm:h-4 w-[14px] h-[14px]" />
                        Back
                    </button>

                    <div className="flex items-center gap-2 sm:gap-4">
                        {isLastStep ? (
                            <button
                                onClick={handleFinish}
                                disabled={!canContinue}
                                className={`flex items-center gap-2 sm:gap-3 px-6 sm:px-10 py-3 sm:py-4 rounded-2xl font-black uppercase text-[10px] sm:text-xs tracking-wider sm:tracking-[0.2em] transition-all shadow-xl ${canContinue ? 'bg-primary text-black hover:bg-primary-dark shadow-primary/20 cursor-pointer' : 'bg-surface-light text-text-muted opacity-50'}`}
                            >
                                Add to Cart
                                <Check size={18} strokeWidth={3} className="sm:w-[18px] sm:h-[18px] w-4 h-4" />
                            </button>
                        ) : (
                            <button
                                onClick={() => setCurrentStepIndex(prev => prev + 1)}
                                disabled={!canContinue}
                                className={`flex items-center gap-2 sm:gap-3 px-6 sm:px-10 py-3 sm:py-4 rounded-2xl font-black uppercase text-[10px] sm:text-xs tracking-wider sm:tracking-[0.2em] transition-all shadow-xl ${canContinue ? 'bg-primary text-black hover:bg-primary-dark shadow-primary/20 cursor-pointer' : 'bg-surface-light text-text-muted opacity-50'}`}
                            >
                                Next Step
                                <ChevronRight size={18} strokeWidth={3} className="sm:w-[18px] sm:h-[18px] w-4 h-4" />
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {variantModalItem && (
                <VariantSelectionModal
                    item={variantModalItem}
                    onClose={() => setVariantModalItem(null)}
                    onSelect={(variant, flavor) => {
                        handleSelect(variantModalItem, variant, flavor);
                        setVariantModalItem(null);
                    }}
                    cart={cart}
                    selectedPartner={selectedPartner}
                />
            )}
        </div>
    );
}
