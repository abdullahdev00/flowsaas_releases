import { useState, useMemo } from 'react';
import { X, ChevronRight, ChevronLeft, Search, Check, Gift } from 'lucide-react';
import type { MenuItem, Variant, Flavor } from '../../../types/menu';
import type { DealItem } from '../../../types/deals';
import { useMenu } from '../../../hooks/useMenu';
import OptimizedImage from '../../ui/OptimizedImage';
import VariantSelectionModal from './VariantSelectionModal';


interface DealConfigurationModalProps {
    isOpen: boolean;
    onClose: () => void;
    onComplete: (selections: any[]) => void;
    deal: DealItem;
    initialSelections?: any[];
}

export default function DealConfigurationModal({
    isOpen,
    onClose,
    onComplete,
    deal,
    initialSelections = []
}: DealConfigurationModalProps) {
    const { data: menuItems = [] } = useMenu();

    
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
            let prods = menuItems.filter(p => p.category === currentStep.categoryId);
            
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
        
        return menuItems.filter(p => p.id === currentStep.productId);
    }, [currentStep, menuItems]);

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
            price: variant ? variant.price : product.price,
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
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/80 backdrop-blur-md" onClick={onClose}></div>
            <div className="relative bg-surface w-full max-w-4xl rounded-[2.5rem] overflow-hidden shadow-2xl flex flex-col max-h-[90vh] border border-main/10 animate-in zoom-in-95 duration-300">
                
                {/* Header */}
                <div className="px-6 py-5 border-b border-main/10 flex items-center justify-between bg-surface-light relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-primary/10 rounded-full blur-3xl pointer-events-none"></div>
                    <div className="flex items-center gap-4 relative z-10">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20">
                            <Gift size={20} />
                        </div>
                        <div>
                            <h2 className="text-lg font-black text-main uppercase tracking-tight leading-none italic">{deal.title}</h2>
                            <p className="text-[9px] font-black text-primary uppercase tracking-[0.2em] mt-1 italic">
                                Step {currentStepIndex + 1} of {dynamicSteps.length} &bull; Customization
                            </p>
                        </div>
                    </div>
                    <button onClick={onClose} className="size-10 rounded-full hover:bg-surface flex items-center justify-center text-muted transition-colors cursor-pointer border border-main/10 relative z-10">
                        <X size={18} />
                    </button>
                </div>

                {/* Progress Bar */}
                <div className="flex h-1 bg-surface-light">
                    {dynamicSteps.map((_, i) => (
                        <div 
                            key={i} 
                            className={`flex-1 transition-all duration-500 ${i <= currentStepIndex ? 'bg-primary shadow-[0_0_10px_rgba(212,175,55,0.4)]' : 'bg-transparent'}`}
                        />
                    ))}
                </div>

                <div className="flex-1 overflow-hidden flex flex-col p-6 gap-6 bg-surface">
                    {/* Step Instruction */}
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                            <span className="text-[10px] font-black text-primary uppercase tracking-widest italic bg-primary/10 px-3 py-1.5 rounded-lg border border-primary/20">
                                {currentStep.selectionType === 'category' 
                                    ? `Select ${currentStep.categoryName}`
                                    : `Select Flavor`}
                            </span>
                        </div>
                        {currentStep.selectionType === 'category' && (
                            <div className="relative w-full sm:w-64">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" size={14} />
                                <input
                                    type="text"
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    placeholder="SEARCH MENU..."
                                    className="w-full pl-9 pr-4 py-2 bg-surface-light border border-main/10 rounded-xl text-[10px] font-black uppercase tracking-widest text-main focus:border-primary/50 outline-none transition-all placeholder:text-muted/50 italic"
                                />
                            </div>
                        )}
                    </div>

                    {/* Options Grid */}
                    <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar">
                        {currentStep.selectionType === 'category' ? (
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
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
                                                                   (needsFlavor && !currentStep.flavorLabel);
                                        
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
                                            className={`group relative flex flex-col rounded-2xl transition-all cursor-pointer overflow-hidden border ${isSelected ? 'border-primary shadow-[0_0_20px_rgba(212,175,55,0.15)] bg-primary/5' : 'border-main/10 hover:border-primary/40 bg-surface-light'}`}
                                        >
                                            <div className="aspect-[4/3] w-full overflow-hidden relative">
                                                <OptimizedImage src={product.imageUrl} alt={product.title} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" />
                                                <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent"></div>
                                                
                                                {isSelected && (
                                                    <div className="absolute top-2 right-2 size-6 rounded-full bg-primary text-black flex items-center justify-center shadow-lg border-2 border-surface animate-in zoom-in-50 duration-300">
                                                        <Check size={12} strokeWidth={4} />
                                                    </div>
                                                )}
                                            </div>
                                            <div className="p-3 text-center flex-1 flex items-center justify-center">
                                                <p className={`text-[10px] sm:text-[11px] font-black uppercase tracking-widest line-clamp-2 italic ${isSelected ? 'text-primary' : 'text-main group-hover:text-primary transition-colors'}`}>
                                                    {product.title}
                                                </p>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        ) : (
                            // Dynamic Flavor only for a fixed product
                            <div className="flex flex-col items-center justify-center h-full gap-8 max-w-lg mx-auto py-8">
                                <div className="flex flex-col items-center gap-4 text-center">
                                    <div className="size-32 rounded-[2rem] overflow-hidden border border-main/10 shadow-2xl">
                                        <OptimizedImage src={menuItems.find(p => p.id === currentStep.productId)?.imageUrl || ''} alt="" className="w-full h-full object-cover" />
                                    </div>
                                    <div>
                                        <h3 className="text-xl font-black text-main uppercase tracking-tight italic">{currentStep.productTitle}</h3>
                                        <p className="text-[10px] text-muted font-black uppercase tracking-widest mt-2 italic">Select your preferred flavor</p>
                                    </div>
                                </div>
                                
                                <div className="grid grid-cols-2 gap-3 w-full">
                                    {menuItems.find(p => p.id === currentStep.productId)?.flavors?.map(flavor => {
                                        const isSelected = selections[currentStepIndex]?.flavorId === flavor.id;
                                        return (
                                            <button
                                                key={flavor.id}
                                                disabled={!flavor.isAvailable}
                                                onClick={() => handleSelect(menuItems.find(p => p.id === currentStep.productId)!, undefined, flavor)}
                                                className={`py-4 px-6 rounded-2xl font-black uppercase text-[10px] tracking-widest transition-all cursor-pointer border ${!flavor.isAvailable ? 'opacity-40 border-main/5 cursor-not-allowed bg-surface-light/50' : isSelected ? 'border-primary bg-primary/10 text-primary shadow-[0_0_20px_rgba(212,175,55,0.1)]' : 'border-main/10 text-muted hover:border-primary/50 hover:text-main bg-surface-light'}`}
                                            >
                                                {flavor.label}
                                                {isSelected && <Check size={14} className="absolute top-1/2 -translate-y-1/2 right-4" strokeWidth={3} />}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Footer */}
                <div className="px-6 py-5 border-t border-main/10 bg-surface-light flex items-center justify-between">
                    <button
                        onClick={handleBack}
                        disabled={currentStepIndex === 0}
                        className={`flex items-center gap-2 px-6 py-3 rounded-full font-black uppercase text-[10px] tracking-widest transition-all ${currentStepIndex === 0 ? 'opacity-0 pointer-events-none' : 'text-muted hover:text-main hover:bg-surface border border-transparent hover:border-main/10 cursor-pointer italic'}`}
                    >
                        <ChevronLeft size={16} />
                        Back
                    </button>

                    <div className="flex items-center gap-4">
                        {isLastStep ? (
                            <button
                                onClick={handleFinish}
                                disabled={!canContinue}
                                className={`flex items-center gap-3 px-8 py-3.5 rounded-full font-black uppercase text-[10px] tracking-[0.2em] transition-all shadow-xl italic ${canContinue ? 'bg-primary text-black hover:bg-primary-light shadow-primary/20 cursor-pointer animate-pulse-light' : 'bg-surface/50 text-muted opacity-50 cursor-not-allowed border border-main/10'}`}
                            >
                                ADD BUNDLE
                                <Check size={16} strokeWidth={4} />
                            </button>
                        ) : (
                            <button
                                onClick={() => setCurrentStepIndex(prev => prev + 1)}
                                disabled={!canContinue}
                                className={`flex items-center gap-3 px-8 py-3.5 rounded-full font-black uppercase text-[10px] tracking-[0.2em] transition-all shadow-xl italic ${canContinue ? 'bg-primary text-black hover:bg-primary-light shadow-primary/20 cursor-pointer animate-pulse-light' : 'bg-surface/50 text-muted opacity-50 cursor-not-allowed border border-main/10'}`}
                            >
                                NEXT STEP
                                <ChevronRight size={16} strokeWidth={4} />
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
                />
            )}
        </div>
    );
}
