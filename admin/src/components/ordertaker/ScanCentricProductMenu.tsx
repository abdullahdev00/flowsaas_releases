import { useState, useEffect, memo, useRef } from 'react';
import type { FC } from 'react';
import { Barcode, Search, CornerDownLeft, Package, CheckCircle2, AlertTriangle, ArrowUpDown, Keyboard, Trash2, Tag } from 'lucide-react';
import { useConfig } from '../../context/ConfigContext';
import { useSearch } from '../../context/SearchContext';
import type { MenuItem } from './types';

interface ScanCentricProductMenuProps {
    filteredItems: MenuItem[];
    addToCart: (item: MenuItem, variant?: any, flavor?: any, quantity?: number, clearSearch?: boolean, overridePrice?: number) => void;
    selectedPartner?: any | null;
    cart?: any[];
    updateQuantity?: (key: string, delta: number) => void;
    onOpenItemDiscountModal?: (cartItemKey: string) => void;
    canAddDiscount?: boolean;
    onUpdateItemPriceMode?: (cartItemKey: string, mode: 'retail' | 'wholesale' | 'cost') => void;
}

const getCartItemKey = (i: any) => {
    const baseId = i.id || i.productId;
    const isOpenPriceItem = i.isOpenPrice || i.selectedVariant?.isOpenPrice;
    const priceSuffix = isOpenPriceItem ? `-price-${i.price}` : '';
    const base = `${baseId}-${i.selectedVariant?.id || 'base'}-${i.selectedFlavor?.id || 'base'}${priceSuffix}`;
    if (i.subItems && i.subItems.length > 0) {
        const subKey = i.subItems.map((si: any) => si.id).sort().join(',');
        return `${base}-bundle-[${subKey}]`;
    }
    if (i.selectedSelections && i.selectedSelections.length > 0) {
        const selKey = i.selectedSelections.map((s: any) => `${s.itemIndex}-${s.productId}-${s.variantId || ''}-${s.flavorId || ''}`).sort().join(',');
        return `${base}-selections-[${selKey}]`;
    }
    return base;
};

const getItemAlertFlags = (item: any) => {
    let isLowStock = false;
    let isExpired = false;
    let isNearExpiry = false;

    const checkConfig = (config: any) => {
        if (!config || (config.mode !== 'stock' && config.mode !== 'ready')) return;
        const currentStock = config.currentStock ?? 0;
        const lowStockThreshold = config.lowStockThreshold ?? 5;
        if (currentStock <= lowStockThreshold) isLowStock = true;

        if (config.expiryDate) {
            const expiry = new Date(config.expiryDate);
            expiry.setHours(0,0,0,0);
            const today = new Date();
            today.setHours(0,0,0,0);
            if (expiry < today) {
                isExpired = true;
            } else {
                const diffTime = expiry.getTime() - today.getTime();
                const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                const nearExpiryDaysThreshold = config.nearExpiryDaysThreshold ?? 7;
                if (diffDays >= 0 && diffDays <= nearExpiryDaysThreshold) isNearExpiry = true;
            }
        }
    };

    checkConfig(item.inventoryConfig);
    if (item.variants && Array.isArray(item.variants)) {
        item.variants.forEach((v: any) => checkConfig(v.inventoryConfig));
    }

    return { isLowStock, isExpired, isNearExpiry };
};

const getProductModelOrFormula = (item: any) => {
    // 1. Check models
    if (item.models) {
        if (Array.isArray(item.models) && item.models.length > 0) {
            return { type: 'model', label: 'Model', value: item.models.join(', ') };
        } else if (typeof item.models === 'string' && item.models.trim()) {
            return { type: 'model', label: 'Model', value: item.models.trim() };
        }
    }
    if (item.model) {
        if (Array.isArray(item.model) && item.model.length > 0) {
            return { type: 'model', label: 'Model', value: item.model.join(', ') };
        } else if (typeof item.model === 'string' && item.model.trim()) {
            return { type: 'model', label: 'Model', value: item.model.trim() };
        }
    }

    // 2. Check formulas
    if (item.formulas) {
        if (Array.isArray(item.formulas) && item.formulas.length > 0) {
            return { type: 'formula', label: 'Formula', value: item.formulas.join(', ') };
        } else if (typeof item.formulas === 'string' && item.formulas.trim()) {
            return { type: 'formula', label: 'Formula', value: item.formulas.trim() };
        }
    }
    if (item.formula) {
        if (Array.isArray(item.formula) && item.formula.length > 0) {
            return { type: 'formula', label: 'Formula', value: item.formula.join(', ') };
        } else if (typeof item.formula === 'string' && item.formula.trim()) {
            return { type: 'formula', label: 'Formula', value: item.formula.trim() };
        }
    }

    // 3. Fallback to category
    return { type: 'category', label: 'Category', value: item.category || 'General' };
};

const ScanCentricProductMenu: FC<ScanCentricProductMenuProps> = memo(({
    filteredItems,
    addToCart,
    selectedPartner,
    cart,
    updateQuantity,
    onOpenItemDiscountModal,
    canAddDiscount,
    onUpdateItemPriceMode
}) => {
    const { features } = useConfig();
    const { searchQuery, setSearchQuery } = useSearch();
    const [highlightedIndex, setHighlightedIndex] = useState(0);
    const [selectedRateModalItem, setSelectedRateModalItem] = useState<{ item: any; isCartItem?: boolean; cartItemKey?: string } | null>(null);
    const listContainerRef = useRef<HTMLDivElement>(null);

    // Focuses the main product search input
    const handlePanelClick = () => {
        const inputEl = document.getElementById('product-search-input');
        if (inputEl) {
            (inputEl as HTMLInputElement).focus();
        }
    };

    // Limit matching items to max 15 for rendering performance
    const visibleItems = filteredItems.slice(0, 15);

    // Reset highlighted index when search query or visible items change
    useEffect(() => {
        setHighlightedIndex(0);
    }, [searchQuery, filteredItems.length]);

    // Handle scroll alignment when navigating with keys
    useEffect(() => {
        if (listContainerRef.current) {
            const activeEl = listContainerRef.current.querySelector('[data-highlighted="true"]');
            if (activeEl) {
                activeEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            }
        }
    }, [highlightedIndex]);

    // Keyboard navigation (Arrow keys + Enter + Escape)
    useEffect(() => {
        if (!searchQuery || visibleItems.length === 0) return;

        const handleKeyDown = (e: KeyboardEvent) => {
            // Disable search navigation if a modal dialog is currently open
            const isModalOpen = !!document.querySelector('.fixed.inset-0[class*="backdrop-blur"], .fixed.inset-0[class*="bg-black/"], .fixed.inset-0[class*="bg-dark/"]');
            if (isModalOpen) return;

            // Ignore if user is editing inside a different input field (except main search box)
            const activeTag = document.activeElement?.tagName.toLowerCase();
            if (activeTag === 'textarea' || (activeTag === 'input' && document.activeElement?.id !== 'product-search-input')) {
                return;
            }

            if (e.ctrlKey && e.key === 'ArrowRight') {
                e.preventDefault();
                const item = visibleItems[highlightedIndex];
                if (item) {
                    const matchingCartItem = cart?.find(c => c.id === item.id);
                    if (matchingCartItem && updateQuantity) {
                        updateQuantity(getCartItemKey(matchingCartItem), 1);
                    } else {
                        addToCart(item, undefined, undefined, 1, false);
                    }
                }
            } else if (e.ctrlKey && e.key === 'ArrowLeft') {
                e.preventDefault();
                const item = visibleItems[highlightedIndex];
                if (item) {
                    const matchingCartItem = cart?.find(c => c.id === item.id);
                    if (matchingCartItem && updateQuantity) {
                        updateQuantity(getCartItemKey(matchingCartItem), -1);
                    }
                }
            } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setHighlightedIndex(prev => (prev + 1) % visibleItems.length);
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setHighlightedIndex(prev => (prev - 1 + visibleItems.length) % visibleItems.length);
            } else if (e.key === 'Enter') {
                e.preventDefault();
                const item = visibleItems[highlightedIndex];
                if (item) {
                    addToCart(item);
                }
            } else if (e.key === 'Escape') {
                e.preventDefault();
                setSearchQuery('');
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [visibleItems, highlightedIndex, searchQuery, addToCart, setSearchQuery, cart, updateQuantity]);

    // Format prices as currency (number format without symbol)
    const formatPrice = (price: number) => {
        return new Intl.NumberFormat('en-PK', {
            minimumFractionDigits: 0,
            maximumFractionDigits: 2
        }).format(price);
    };

    // Get item price considering partners
    const getItemPrice = (item: MenuItem) => {
        let basePrice = item.price;
        if (selectedPartner && item.platformPrices && item.platformPrices[selectedPartner.name]) {
            basePrice = Number(item.platformPrices[selectedPartner.name]);
        }
        
        if (item.discountValue && item.discountValue > 0) {
            if (item.discountType === 'percentage') {
                return basePrice - (basePrice * (item.discountValue / 100));
            } else if (item.discountType === 'fixed') {
                return Math.max(0, basePrice - item.discountValue);
            }
        }
        return basePrice;
    };

    return (
        <div className="flex-1 flex flex-col gap-4 overflow-hidden h-full">
            {/* SEARCH RESULTS SECTION */}
            {searchQuery ? (
                <div className="flex-1 flex flex-col min-h-0 bg-surface rounded-2xl border border-border-subtle shadow-lg overflow-hidden">
                    {/* Header bar */}
                    <div className="px-6 py-3.5 border-b border-border-subtle bg-surface-light/30 flex justify-between items-center shrink-0">
                        <div className="flex items-center gap-2">
                            <Search className="size-4 text-primary" />
                            <span className="text-sm font-bold text-text-main">
                                Search Results for &ldquo;{searchQuery}&rdquo;
                            </span>
                        </div>
                        <span className="text-[10px] text-text-muted font-bold bg-surface-lighter px-2.5 py-1 border border-border-subtle rounded-full uppercase tracking-wider">
                            Showing {visibleItems.length} of {filteredItems.length} items
                        </span>
                    </div>

                    {/* Results List */}
                    {visibleItems.length === 0 ? (
                        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                            <div className="size-14 rounded-full bg-red-500/10 flex items-center justify-center text-red-500 mb-3 border border-red-500/20 animate-pulse">
                                <AlertTriangle className="size-6" />
                            </div>
                            <h3 className="text-base font-bold text-text-main">No Products Found</h3>
                            <p className="text-xs text-text-muted mt-1 max-w-xs">
                                Double check the spelling or scan a valid barcode.
                            </p>
                        </div>
                    ) : (
                        <div 
                            ref={listContainerRef} 
                            className="flex-1 overflow-y-auto p-2 space-y-1.5 custom-scrollbar"
                        >
                            {/* Column Headers */}
                            <div className="grid grid-cols-[140px_1fr_140px_110px_90px] gap-4 px-4 py-2 text-[10px] font-black tracking-wider uppercase text-text-muted border-b border-border-subtle/50 mb-1 select-none">
                                <div>Code / Barcode</div>
                                <div>Product Title</div>
                                <div>Model / Formula</div>
                                <div className="text-right">Price</div>
                                <div className="text-center">Action</div>
                            </div>

                            {/* Item Rows */}
                            {visibleItems.map((item, index) => {
                                const isHighlighted = index === highlightedIndex;
                                const price = getItemPrice(item);
                                const barcodeVal = item.barcode || (item.barcodes && item.barcodes[0]) || item.qrcode || item.id.substring(0, 8);
                                const detail = getProductModelOrFormula(item);
                                
                                // Parse Stock
                                const stockConfig = item.inventoryConfig;
                                const isStockTracked = stockConfig?.mode === 'stock' || stockConfig?.mode === 'ready';
                                const currentStock = stockConfig?.currentStock ?? 0;
                                const isOutOfStock = isStockTracked && currentStock <= 0;
                                const isLowStock = isStockTracked && currentStock > 0 && currentStock <= 10;

                                const rPrice = selectedPartner && item.platformPrices && item.platformPrices[selectedPartner.name] ? Number(item.platformPrices[selectedPartner.name]) : item.price;
                                const hasDiscount = Boolean(item.discountValue && Number(item.discountValue) > 0);

                                return (
                                    <div
                                        key={item.id}
                                        data-highlighted={isHighlighted ? "true" : "false"}
                                        onClick={() => addToCart(item)}
                                        className={`w-full grid grid-cols-[140px_1fr_140px_110px_90px] gap-4 items-center px-4 py-2.5 rounded-xl border text-left transition-all duration-150 cursor-pointer ${
                                            isHighlighted 
                                                ? 'bg-primary/10 border-primary shadow-md shadow-primary/5 text-primary' 
                                                : 'bg-surface border-border-subtle hover:bg-surface-lighter hover:border-border-hover text-text-main'
                                        }`}
                                    >
                                        {/* Code Badge */}
                                        <div className="font-mono text-xs truncate max-w-full">
                                            <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${
                                                isHighlighted 
                                                    ? 'bg-primary/20 border-primary/20 text-primary' 
                                                    : 'bg-surface-light border-border-subtle text-text-muted'
                                            }`}>
                                                {barcodeVal}
                                            </span>
                                        </div>

                                        {/* Title & Customize Badge */}
                                        <div className="flex items-center gap-2 min-w-0 flex-wrap">
                                            <span className="font-semibold text-sm truncate block">
                                                {item.title}
                                            </span>
                                            {(() => {
                                                const alerts = getItemAlertFlags(item);
                                                const hasWarning = alerts.isLowStock || alerts.isExpired || alerts.isNearExpiry;
                                                if (!hasWarning) return null;
                                                const color = alerts.isExpired ? 'text-red-500 border-red-500/20 bg-red-500/5' : alerts.isNearExpiry ? 'text-yellow-500 border-yellow-500/20 bg-yellow-500/5' : 'text-amber-500 border-amber-500/20 bg-amber-500/5';
                                                const label = alerts.isExpired ? 'Expired' : alerts.isNearExpiry ? 'Expiring' : 'Low Stock';
                                                return (
                                                    <span className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[8px] font-extrabold rounded border ${color}`}>
                                                        <AlertTriangle size={8} className="stroke-[2.5]" /> {label}
                                                    </span>
                                                );
                                            })()}
                                            {item.isCustomizable && (
                                                <span className="px-1.5 py-0.5 text-[9px] font-bold bg-purple-500/10 text-purple-400 border border-purple-500/20 rounded">
                                                    Customizable
                                                </span>
                                            )}
                                        </div>

                                        {/* Model / Formula / Category */}
                                        <div className="text-xs font-semibold text-text-main/90 truncate">
                                            {detail.value}
                                        </div>

                                        {/* Price Cell - Clicking opens Rate Selection Modal */}
                                        <div 
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                if (!item.isOpenPrice) {
                                                    setSelectedRateModalItem({ item, isCartItem: false });
                                                }
                                            }}
                                            className="font-black text-sm text-right flex flex-col items-end shrink-0 justify-center cursor-pointer group/price"
                                            title="Click to select Rate Mode (Retail / Wholesale / Cost)"
                                        >
                                            {item.isOpenPrice ? (
                                                <span className="text-primary font-extrabold text-xs">Open Price</span>
                                            ) : (
                                                <div className="py-0.5 px-1.5 rounded-lg hover:bg-surface-lighter transition-colors text-right">
                                                    {hasDiscount && (
                                                        <span className="text-[10px] text-text-muted line-through font-mono leading-none block mb-0.5">
                                                            {formatPrice(rPrice)}
                                                        </span>
                                                    )}
                                                    <span className={`font-mono text-xs ${hasDiscount ? 'text-primary font-extrabold' : ''}`}>
                                                        {formatPrice(price)}
                                                    </span>
                                                </div>
                                            )}
                                        </div>

                                        {/* Action Badge */}
                                        <div className="flex items-center justify-center cursor-pointer" onClick={() => addToCart(item)}>
                                            {isHighlighted ? (
                                                <span className="flex items-center gap-1 px-2 py-0.5 bg-primary border border-primary text-black text-[9px] font-extrabold rounded-md shadow animate-pulse">
                                                    <CornerDownLeft size={8} className="stroke-[3]" /> ENTER
                                                </span>
                                            ) : isOutOfStock ? (
                                                <span className="flex items-center gap-0.5 px-2 py-0.5 bg-red-500/10 border border-red-500/20 text-red-500 text-[9px] font-semibold rounded-md">
                                                    <AlertTriangle size={8} /> Out
                                                </span>
                                            ) : isLowStock ? (
                                                <span className="flex items-center gap-0.5 px-2 py-0.5 bg-amber-500/10 border border-amber-500/20 text-amber-500 text-[9px] font-semibold rounded-md">
                                                    <Package size={8} /> {currentStock} Left
                                                </span>
                                            ) : (
                                                <span className="flex items-center gap-0.5 px-2 py-0.5 bg-green-500/10 border border-green-500/20 text-green-500 text-[9px] font-semibold rounded-md">
                                                    <CheckCircle2 size={8} /> In Stock
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            ) : null}

            {/* SCANNING INSTRUCTION (If search query is empty AND cart is empty) */}
            {!searchQuery && (!cart || cart.length === 0) ? (
                <div className="flex-1 flex flex-col min-h-0 bg-surface rounded-2xl border border-border-subtle shadow-lg overflow-hidden">
                    <div 
                        onClick={handlePanelClick}
                        className="flex-1 flex flex-col items-center justify-center p-8 text-center select-none cursor-pointer hover:bg-surface-light/10 active:bg-surface-light/20 transition-all duration-300 relative group"
                    >
                        {/* Glow effect */}
                        <div className="absolute -top-32 -left-32 size-64 bg-primary/5 rounded-full blur-3xl pointer-events-none group-hover:bg-primary/10 transition-all duration-500" />
                        
                        {/* Scanning Pulsing Icon */}
                        <div className="relative size-24 mx-auto mb-6 flex items-center justify-center rounded-2xl bg-surface border border-border-subtle shadow-xl group-hover:scale-105 transition-transform duration-300">
                            <div className="absolute inset-0 rounded-2xl border border-primary/20 animate-ping opacity-60 pointer-events-none" />
                            <Barcode className="size-12 text-primary animate-pulse" />
                        </div>

                        <h2 className="text-xl font-bold text-text-main mb-2 tracking-wide">
                            Scan or Search Mode Active
                        </h2>
                        <p className="text-sm text-text-muted mb-8 leading-relaxed max-w-sm">
                            Point your hardware scanner gun at any product's barcode to scan it directly, or click anywhere inside this area to type.
                        </p>

                        {/* Interactive Shortcut Help Guides */}
                        <div className="max-w-md w-full space-y-3 bg-surface-light/30 border border-border-subtle/50 rounded-2xl p-4 text-left font-sans text-xs shadow-sm">
                            <div className="flex justify-between items-center text-text-muted">
                                <span className="flex items-center gap-2"><Keyboard size={14} className="text-primary/70" /> Focus Search Bar</span>
                                <kbd className="px-2 py-1 bg-surface border border-border-subtle rounded text-text-main font-mono font-bold shadow-sm">Alt + K</kbd>
                            </div>
                            <div className="flex justify-between items-center text-text-muted">
                                <span className="flex items-center gap-2"><ArrowUpDown size={14} className="text-primary/70" /> Navigate Items</span>
                                <kbd className="px-2 py-1 bg-surface border border-border-subtle rounded text-text-main font-mono font-bold shadow-sm">↑ / ↓ Arrows</kbd>
                            </div>
                            <div className="flex justify-between items-center text-text-muted">
                                <span className="flex items-center gap-2"><CornerDownLeft size={14} className="text-primary/70" /> Add Highlighted</span>
                                <kbd className="px-2 py-1 bg-surface border border-border-subtle rounded text-text-main font-mono font-bold shadow-sm">Enter</kbd>
                            </div>
                            <div className="flex justify-between items-center text-text-muted">
                                <span className="flex items-center gap-2"><Search size={14} className="text-primary/70" /> Clear Search</span>
                                <kbd className="px-2 py-1 bg-surface border border-border-subtle rounded text-text-main font-mono font-bold shadow-sm">Esc</kbd>
                            </div>
                        </div>

                        {/* Pulse Action Hint */}
                        <div className="mt-8 text-[10px] text-primary font-black tracking-wider uppercase animate-pulse flex items-center gap-1.5 bg-primary/10 border border-primary/20 px-3.5 py-1.5 rounded-full shadow-inner select-none">
                            <Search size={12} className="stroke-[3]" /> Click anywhere to start searching...
                        </div>
                    </div>
                </div>
            ) : null}

            {/* CART ITEMS LIST SECTION (Visible if cart has items) */}
            {cart && cart.length > 0 ? (
                <div className="flex-1 flex flex-col min-h-0 bg-surface rounded-2xl border border-border-subtle shadow-lg overflow-hidden">
                    {/* Header bar */}
                    <div className="px-6 py-3.5 border-b border-border-subtle bg-surface-light/30 flex justify-between items-center shrink-0">
                        <div className="flex items-center gap-2">
                            <div className="size-2 rounded-full bg-green-500 animate-pulse" />
                            <span className="text-sm font-bold text-text-main">
                                Cart Items List ({cart.reduce((sum, item) => sum + item.quantity, 0)} Items)
                            </span>
                        </div>
                        
                        {/* Smaller guide notice */}
                        {!searchQuery && (
                            <div className="text-[10px] text-text-muted flex items-center gap-2">
                                <span className="flex items-center gap-1"><Barcode size={12} className="text-primary" /> Hardware Scan Active</span>
                                <span className="text-border-subtle">|</span>
                                <span 
                                    className="flex items-center gap-1 bg-primary/10 border border-primary/20 px-2 py-0.5 rounded text-primary text-[9px] font-black uppercase cursor-pointer hover:bg-primary/20 transition-colors" 
                                    onClick={handlePanelClick}
                                >
                                    Type Search
                                </span>
                            </div>
                        )}
                    </div>

                    <div className="flex-1 overflow-y-auto p-2 space-y-1.5 custom-scrollbar">
                        {/* Column Headers */}
                        <div className="grid grid-cols-[140px_1fr_100px_130px_100px_190px] gap-4 px-4 py-2 text-[10px] font-black tracking-wider uppercase text-text-muted border-b border-border-subtle/50 mb-1 select-none">
                            <div>Code / Barcode</div>
                            <div>Product Title</div>
                            <div className="text-right">Price</div>
                            <div className="text-center">Quantity</div>
                            <div className="text-right">Total</div>
                            <div className="text-center">Action</div>
                        </div>

                        {/* Cart Rows */}
                        {cart.map((item) => {
                            const cartItemKey = getCartItemKey(item);
                            const barcodeVal = item.barcode || (item.barcodes && item.barcodes[0]) || item.qrcode || item.id.substring(0, 8);
                            const unitPrice = item.price + (item.subItems?.reduce((acc: number, s: any) => acc + s.price, 0) || 0);
                            const originalUnitPrice = (item.originalPrice !== undefined ? item.originalPrice : item.price) + (item.subItems?.reduce((acc: number, s: any) => acc + s.price, 0) || 0);
                            const hasItemDiscount = item.originalPrice !== undefined && item.originalPrice > item.price;
                            const totalPrice = unitPrice * item.quantity;

                            return (
                                <div
                                    key={cartItemKey}
                                    className="grid grid-cols-[140px_1fr_100px_130px_100px_190px] gap-4 items-center px-4 py-2.5 rounded-xl border border-border-subtle bg-surface-light/10 hover:bg-surface-light/30 hover:border-border-hover text-text-main transition-all duration-150"
                                >
                                    {/* Code Badge */}
                                    <div className="font-mono text-xs truncate max-w-full">
                                        <span className="px-2 py-0.5 rounded border border-border-subtle bg-surface-light text-text-muted text-[10px] font-semibold">
                                            {barcodeVal}
                                        </span>
                                    </div>

                                    {/* Title & Customization Details */}
                                    <div 
                                        onClick={() => setSelectedRateModalItem({ item, isCartItem: true, cartItemKey })}
                                        className="flex flex-col min-w-0 cursor-pointer"
                                        title="Click to select Rate Mode"
                                    >
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="font-bold text-sm text-text-main truncate block uppercase hover:text-primary transition-colors">
                                                {item.title}
                                            </span>
                                            {(() => {
                                                const alerts = getItemAlertFlags(item);
                                                const hasWarning = alerts.isLowStock || alerts.isExpired || alerts.isNearExpiry;
                                                if (!hasWarning) return null;
                                                const color = alerts.isExpired ? 'text-red-500 border-red-500/20 bg-red-500/5' : alerts.isNearExpiry ? 'text-yellow-500 border-yellow-500/20 bg-yellow-500/5' : 'text-amber-500 border-amber-500/20 bg-amber-500/5';
                                                const label = alerts.isExpired ? 'Expired' : alerts.isNearExpiry ? 'Expiring' : 'Low Stock';
                                                return (
                                                    <span className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[8px] font-extrabold rounded border ${color}`}>
                                                        <AlertTriangle size={8} className="stroke-[2.5]" /> {label}
                                                    </span>
                                                );
                                            })()}
                                            {item.priceMode && item.priceMode !== 'retail' && (
                                                <span className={`px-1.5 py-0.5 text-[8px] font-black uppercase rounded ${
                                                    item.priceMode === 'wholesale' ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' : 'bg-purple-500/20 text-purple-400 border border-purple-500/30'
                                                }`}>
                                                    {item.priceMode === 'wholesale' ? 'WS Rate' : 'Cost Rate'}
                                                </span>
                                            )}
                                            {item.selectedVariant && (
                                                <span className="px-1.5 py-0.5 text-[9px] font-extrabold bg-primary/10 border border-primary/20 text-primary rounded-md">
                                                    {item.selectedVariant.label}
                                                </span>
                                            )}
                                            {item.selectedFlavor && (
                                                <span className="px-1.5 py-0.5 text-[9px] font-extrabold bg-blue-500/10 border border-blue-500/20 text-blue-400 rounded-md">
                                                    {item.selectedFlavor.label}
                                                </span>
                                            )}
                                        </div>
                                        {/* Sub Items or Deal Selections */}
                                        {item.subItems && item.subItems.length > 0 && (
                                            <div className="text-[10px] text-text-muted mt-0.5 pl-1 border-l-2 border-primary/30 flex flex-wrap gap-x-2">
                                                <span className="font-bold text-primary text-[9px]">Bundle:</span>
                                                {item.subItems.map((sub: any, idx: number) => (
                                                    <span key={idx} className="bg-dark/30 px-1 py-0.2 rounded border border-border-subtle text-[9px]">
                                                        {sub.title || sub.name}
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                        {item.selectedSelections && item.selectedSelections.length > 0 && (
                                            <div className="text-[10px] text-text-muted mt-0.5 pl-1 border-l-2 border-purple-500/30 flex flex-wrap gap-x-2">
                                                <span className="font-bold text-purple-400 text-[9px]">Selections:</span>
                                                {item.selectedSelections.map((sel: any, idx: number) => (
                                                    <span key={idx} className="bg-dark/30 px-1 py-0.2 rounded border border-border-subtle text-[9px]">
                                                        {sel.quantity > 1 ? `${sel.quantity}x ` : ''}{sel.title || sel.productTitle}
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {/* Unit Price Cell - Click opens Rate Modal */}
                                    <div 
                                        onClick={() => setSelectedRateModalItem({ item, isCartItem: true, cartItemKey })}
                                        className="font-semibold text-sm text-right flex flex-col items-end justify-center shrink-0 cursor-pointer group/cartprice"
                                        title="Click to change Rate Mode"
                                    >
                                        <div className="py-0.5 px-1.5 rounded-lg hover:bg-surface-lighter transition-colors text-right">
                                            {hasItemDiscount && (
                                                <span className="text-[10px] text-text-muted line-through font-mono leading-none block mb-0.5">
                                                    {formatPrice(originalUnitPrice)}
                                                </span>
                                            )}
                                            <span className="font-mono font-black text-primary text-sm leading-none">
                                                {formatPrice(unitPrice)}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Quantity Controls */}
                                    <div className="flex items-center justify-center">
                                        <div className="flex items-center bg-surface border border-border-subtle p-0.5 rounded-lg gap-1 shadow-sm">
                                            <button
                                                onClick={() => updateQuantity && updateQuantity(cartItemKey, -1)}
                                                className="size-6 rounded flex items-center justify-center border border-border-subtle bg-surface hover:border-red-500/50 hover:bg-red-500/10 text-text-muted hover:text-red-500 active:scale-95 cursor-pointer transition-all duration-150"
                                            >
                                                <span className="text-xs font-black">-</span>
                                            </button>
                                            <span className="text-xs font-black text-text-main w-6 text-center font-mono">
                                                {item.quantity}
                                            </span>
                                            <button
                                                onClick={() => updateQuantity && updateQuantity(cartItemKey, 1)}
                                                className="size-6 rounded flex items-center justify-center border border-border-subtle bg-surface hover:border-primary hover:bg-primary/10 text-text-muted hover:text-primary active:scale-95 cursor-pointer transition-all duration-150"
                                            >
                                                <span className="text-xs font-black">+</span>
                                            </button>
                                        </div>
                                    </div>

                                    {/* Total Price */}
                                    <div className="font-black text-sm text-right text-primary">
                                        {formatPrice(totalPrice)}
                                    </div>

                                    {/* Action button */}
                                    <div className="flex items-center justify-center gap-1.5">
                                        {canAddDiscount && features.cartItemDiscount && (
                                            <button
                                                onClick={() => onOpenItemDiscountModal?.(cartItemKey)}
                                                className={`px-2 py-1.5 text-[10px] font-black uppercase tracking-wider rounded-lg border active:scale-95 cursor-pointer transition-all duration-150 flex items-center gap-1 ${
                                                    (item.cartDiscountValue && item.cartDiscountValue > 0)
                                                        ? 'bg-primary/15 text-primary border-primary/30 hover:bg-primary/25'
                                                        : 'bg-surface-light text-text-muted hover:text-text-main border-border-subtle hover:border-primary/40'
                                                }`}
                                                title="Add/Edit Item Discount"
                                            >
                                                <Tag size={10} />
                                                {(item.cartDiscountValue && item.cartDiscountValue > 0) ? (
                                                    item.cartDiscountType === 'percentage' ? `-${item.cartDiscountValue}%` : `-${item.cartDiscountValue}`
                                                ) : (
                                                    <span className="hidden sm:inline">Discount</span>
                                                )}
                                            </button>
                                        )}
                                        <button
                                            onClick={() => updateQuantity && updateQuantity(cartItemKey, -item.quantity)}
                                            className="px-2 py-1.5 text-[10px] font-black uppercase tracking-wider rounded-lg border border-red-500/20 text-red-500 hover:bg-red-500 hover:text-white active:scale-95 cursor-pointer transition-all duration-150 flex items-center gap-1 bg-red-500/5"
                                            title="Remove Item from Cart"
                                        >
                                            <Trash2 size={10} />
                                            <span className="hidden sm:inline">REMOVE</span>
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            ) : null}

            {/* Rate Selection Fixed Overlay Modal */}
            {selectedRateModalItem && (
                <div 
                    className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/75 backdrop-blur-xs p-4 animate-in fade-in duration-150"
                    onClick={() => setSelectedRateModalItem(null)}
                >
                    <div 
                        className="bg-surface border border-border-subtle rounded-2xl max-w-xs w-full p-4 shadow-2xl space-y-3 relative animate-in zoom-in-95 duration-150 text-left"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between border-b border-border-subtle/50 pb-2">
                            <div>
                                <h4 className="text-xs font-black uppercase text-text-main truncate max-w-[200px]">
                                    {selectedRateModalItem.item.title}
                                </h4>
                                <p className="text-[10px] text-text-muted">Select Rate Mode to Apply</p>
                            </div>
                            <button
                                onClick={() => setSelectedRateModalItem(null)}
                                className="size-6 rounded-lg bg-surface-lighter hover:bg-red-500/10 hover:text-red-500 flex items-center justify-center text-text-muted text-xs cursor-pointer transition-colors"
                            >
                                &times;
                            </button>
                        </div>

                        {(() => {
                            const targetItem = selectedRateModalItem.item;
                            const rPrice = selectedPartner && targetItem.platformPrices && targetItem.platformPrices[selectedPartner.name] 
                                ? Number(targetItem.platformPrices[selectedPartner.name]) 
                                : targetItem.price;
                            const wPrice = targetItem.wholesalePrice;
                            const cPrice = targetItem.costPrice;
                            const hasWholesale = Boolean(wPrice && Number(wPrice) > 0);
                            const hasCost = Boolean(cPrice && Number(cPrice) > 0);
                            const currentMode = targetItem.priceMode || 'retail';

                            const handleApply = (selectedPrice: number, mode: 'retail' | 'wholesale' | 'cost') => {
                                if (selectedRateModalItem.isCartItem && selectedRateModalItem.cartItemKey) {
                                    onUpdateItemPriceMode?.(selectedRateModalItem.cartItemKey, mode);
                                } else {
                                    addToCart(targetItem, undefined, undefined, 1, true, selectedPrice);
                                }
                                setSelectedRateModalItem(null);
                            };

                            return (
                                <div className="space-y-2">
                                    {/* Retail Rate Option */}
                                    <button
                                        type="button"
                                        onClick={() => handleApply(rPrice, 'retail')}
                                        className={`w-full p-2.5 rounded-xl border flex items-center justify-between transition-all cursor-pointer ${
                                            currentMode === 'retail'
                                                ? 'bg-primary/10 border-primary text-primary shadow-sm font-bold'
                                                : 'bg-surface-lighter/50 border-border-subtle hover:border-primary/40 text-text-main'
                                        }`}
                                    >
                                        <div className="flex flex-col text-left">
                                            <span className="text-[10px] font-black uppercase">Retail Rate</span>
                                            <span className="text-[9px] text-text-muted">Standard price</span>
                                        </div>
                                        <span className="font-mono font-black text-sm">{formatPrice(rPrice)}</span>
                                    </button>

                                    {/* Wholesale Rate Option */}
                                    <button
                                        type="button"
                                        disabled={!hasWholesale}
                                        onClick={() => hasWholesale && handleApply(Number(wPrice), 'wholesale')}
                                        className={`w-full p-2.5 rounded-xl border flex items-center justify-between transition-all ${
                                            !hasWholesale
                                                ? 'opacity-35 cursor-not-allowed border-border-subtle/40 bg-surface-lighter/20 text-text-muted/50'
                                                : currentMode === 'wholesale'
                                                    ? 'bg-blue-500/10 border-blue-500 text-blue-400 shadow-sm font-bold cursor-pointer'
                                                    : 'bg-surface-lighter/50 border-border-subtle hover:border-blue-500/40 text-text-main cursor-pointer'
                                        }`}
                                    >
                                        <div className="flex flex-col text-left">
                                            <span className={`text-[10px] font-black uppercase ${hasWholesale ? 'text-blue-400' : 'text-text-muted/50'}`}>Wholesale Rate</span>
                                            <span className="text-[9px] text-text-muted">Bulk price</span>
                                        </div>
                                        <span className={`font-mono font-black text-sm ${hasWholesale ? 'text-blue-400' : 'text-text-muted/40'}`}>
                                            {hasWholesale ? formatPrice(Number(wPrice)) : '-'}
                                        </span>
                                    </button>

                                    {/* Purchase Cost Rate Option */}
                                    <button
                                        type="button"
                                        disabled={!hasCost}
                                        onClick={() => hasCost && handleApply(Number(cPrice), 'cost')}
                                        className={`w-full p-2.5 rounded-xl border flex items-center justify-between transition-all ${
                                            !hasCost
                                                ? 'opacity-35 cursor-not-allowed border-border-subtle/40 bg-surface-lighter/20 text-text-muted/50'
                                                : currentMode === 'cost'
                                                    ? 'bg-purple-500/10 border-purple-500 text-purple-400 shadow-sm font-bold cursor-pointer'
                                                    : 'bg-surface-lighter/50 border-border-subtle hover:border-purple-500/40 text-text-main cursor-pointer'
                                        }`}
                                    >
                                        <div className="flex flex-col text-left">
                                            <span className={`text-[10px] font-black uppercase ${hasCost ? 'text-purple-400' : 'text-text-muted/50'}`}>Purchase Cost</span>
                                            <span className="text-[9px] text-text-muted">Cost price</span>
                                        </div>
                                        <span className={`font-mono font-black text-sm ${hasCost ? 'text-purple-300' : 'text-text-muted/40'}`}>
                                            {hasCost ? formatPrice(Number(cPrice)) : '-'}
                                        </span>
                                    </button>
                                </div>
                            );
                        })()}
                    </div>
                </div>
            )}
        </div>
    );
});

ScanCentricProductMenu.displayName = 'ScanCentricProductMenu';

export default ScanCentricProductMenu;
