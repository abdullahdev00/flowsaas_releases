import { Trash2, Edit2, BarChart3, ChevronDown, TrendingUp, Server, Barcode } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useConfig } from '../../context/ConfigContext';

interface MenuItemCardProps {
    item: any;
    categoryLabel: string;
    companyLabel?: string;
    inventory?: Record<string, number>;
    onDelete: (id: string) => void;
    onEdit: (item: any) => void;
    onToggle: (id: string, isAvailable: boolean) => void;
    onViewStock: (item: any) => void;
    isTable?: boolean;
    isSelected?: boolean;
    onSelect?: (id: string, selected: boolean) => void;
}

export default function MenuItemCard({ item, categoryLabel, companyLabel = '', inventory, onDelete, onEdit, onToggle, onViewStock, isTable, isSelected = false, onSelect }: MenuItemCardProps) {
    const navigate = useNavigate();
    const { features } = useConfig();
    const [isExpanded, setIsExpanded] = useState(false);
    const { title, titleUrdu, nameUrdu, price, wholesalePrice, companyPrice, description, imageUrl, isAvailable, inventoryConfig, variants, costPrice, discountType, discountValue, isOpenPrice } = item;
    const displayUrdu = titleUrdu || nameUrdu || '';

    const hasDiscount = !isOpenPrice && discountValue && discountValue > 0;
    const discountedPrice = hasDiscount
        ? (discountType === 'percentage'
            ? price - (price * (discountValue / 100))
            : Math.max(0, price - discountValue))
        : price;

    const priceColor = 'text-primary';

    const getAlertStatus = (config: any) => {
        if (!config || (config.mode !== 'stock' && config.mode !== 'ready')) return null;

        const currentStock = config.currentStock ?? 0;
        const lowStockThreshold = config.lowStockThreshold ?? 5;
        const isLowStock = currentStock <= lowStockThreshold;

        let isExpired = false;
        let isNearExpiry = false;
        let diffDays = 0;

        if (config.expiryDate) {
            const expiry = new Date(config.expiryDate);
            expiry.setHours(0,0,0,0);
            const today = new Date();
            today.setHours(0,0,0,0);

            if (expiry < today) {
                isExpired = true;
            } else {
                const diffTime = expiry.getTime() - today.getTime();
                diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                const nearExpiryDaysThreshold = config.nearExpiryDaysThreshold ?? 7;
                if (diffDays >= 0 && diffDays <= nearExpiryDaysThreshold) {
                    isNearExpiry = true;
                }
            }
        }

        return { isLowStock, isExpired, isNearExpiry, diffDays, currentStock, expiryDate: config.expiryDate };
    };

    const getWarnings = () => {
        const warnings: { type: 'low_stock' | 'near_expiry' | 'expired'; message: string }[] = [];

        const addWarnings = (config: any, label?: string) => {
            const status = getAlertStatus(config);
            if (!status) return;

            const prefix = label ? `${label}: ` : '';

            if (status.isExpired) {
                warnings.push({ type: 'expired', message: `${prefix}Expired (${status.expiryDate})` });
            } else if (status.isNearExpiry) {
                warnings.push({ type: 'near_expiry', message: `${prefix}Expires in ${status.diffDays}d` });
            }

            if (status.isLowStock) {
                warnings.push({ type: 'low_stock', message: `${prefix}Low Stock (${status.currentStock} left)` });
            }
        };

        if (!variants || variants.length === 0) {
            addWarnings(inventoryConfig);
        } else {
            variants.forEach((v: any) => {
                addWarnings(v.inventoryConfig, v.label);
            });
        }

        return warnings;
    };

    const warningsList = getWarnings();

    const getStockDisplay = (config: any) => {
        if (!config || config.mode === 'none') {
            return { label: 'Unlimited', color: 'text-green-500', isLimited: false };
        }
        // Handle both legacy 'ready' and new 'stock' modes
        if (config.mode === 'stock' || config.mode === 'ready') {
            let qty = config.currentStock ?? 0;

            // If legacy ready mode and we have inventory data, prioritize the linked asset quantity
            if (config.mode === 'ready' && config.readyItemId && inventory && inventory[config.readyItemId] !== undefined) {
                qty = inventory[config.readyItemId];
            }

            return {
                label: `${qty} Units`,
                color: qty > 5 ? 'text-blue-500' : (qty > 0 ? 'text-orange-500' : 'text-red-500'),
                isLimited: true,
                qty
            };
        }
        if (config.mode === 'recipe') {
            return { label: 'Recipe Tracked', color: 'text-purple-500', isLimited: true };
        }
        return { label: 'Unlimited', color: 'text-green-500', isLimited: false };
    };

    const mainStock = getStockDisplay(inventoryConfig);

    const profit = discountedPrice - (costPrice || 0);

    if (isTable) {
        return (
            <div className={`group bg-surface rounded-2xl border transition-all shadow-sm overflow-hidden ${isSelected ? 'border-primary bg-primary/5' : 'border-border-subtle hover:border-primary/20'} ${!isAvailable ? 'opacity-70' : ''}`}>
                <div className="p-3 md:px-5 md:py-4">
                    <div className="hidden md:grid md:grid-cols-[2rem_3.5rem_2fr_1fr_1.2fr_0.8fr_0.8fr_12rem] lg:grid-cols-[2rem_3.5rem_1.5fr_1.5fr_1fr_1.2fr_0.8fr_0.8fr_12rem] items-center gap-4 md:gap-6">
                        {/* Checkbox for Select */}
                        {onSelect && (
                            <div className="flex items-center justify-center shrink-0">
                                <input
                                    type="checkbox"
                                    checked={isSelected}
                                    onChange={(e) => onSelect(item.id, e.target.checked)}
                                    className="size-4 rounded accent-primary border-border-subtle cursor-pointer"
                                />
                            </div>
                        )}

                        {/* Desktop View: Full Details */}
                        <div className="size-12 rounded-xl overflow-hidden shrink-0 bg-surface-lighter shadow-inner group-hover:scale-110 transition-transform duration-500">
                            <img 
                                src={imageUrl || 'https://placehold.co/100x100/121212/D4AF37?text=No'} 
                                alt={title} 
                                className="w-full h-full object-cover"
                            />
                        </div>

                        <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                                <h3 className="text-[13px] font-black text-text-main truncate uppercase tracking-tight">{title}</h3>
                                {displayUrdu && <span className="text-xs font-bold text-primary font-serif shrink-0" dir="rtl">({displayUrdu})</span>}
                            </div>
                            <div className="flex items-center gap-2 mt-0.5">
                                <span className="text-[9px] font-black text-text-muted uppercase tracking-[0.15em] leading-none shrink-0">
                                    {categoryLabel}
                                </span>
                                {companyLabel && (
                                    <>
                                        <span className="text-[9px] text-text-muted/40">•</span>
                                        <span className="text-[9px] font-black text-primary uppercase tracking-[0.15em] leading-none shrink-0" title="Company">
                                            {companyLabel}
                                        </span>
                                    </>
                                )}
                                {(() => {
                                    const isSynced = (item as any).isSynced !== false && (item as any).sync !== false && (item as any).synced !== false;
                                    return (
                                        <span
                                            title={isSynced ? 'Synced' : 'Sync Pending'}
                                            className={isSynced ? 'text-green-500' : 'text-red-500 animate-pulse'}
                                        >
                                            <Server size={10} />
                                        </span>
                                    );
                                })()}
                                {variants && variants.length > 0 && (
                                    <span className="text-[8px] font-black bg-primary/10 text-primary px-1.5 py-0.5 rounded uppercase leading-none">
                                        {variants.length} Variants
                                    </span>
                                )}
                            </div>
                        </div>

                        <div className="min-w-0 hidden lg:block">
                            <span className="text-[8px] font-black text-text-muted uppercase tracking-widest mb-0.5 block">Description</span>
                            <p className="text-[10px] text-text-muted line-clamp-1 font-medium">{description || 'No description'}</p>
                        </div>

                        <div className={`flex flex-col ${mainStock.color}`}>
                            <span className="text-[8px] font-black text-text-muted uppercase tracking-widest mb-0.5">Stock Status</span>
                            <div className="flex items-center gap-1.5 text-[10px] font-black uppercase">
                                <div className={`size-1.5 rounded-full ${mainStock.isLimited ? (mainStock.qty && mainStock.qty > 0 ? 'bg-orange-500' : 'bg-red-500') : 'bg-green-500'}`} />
                                {mainStock.label}
                            </div>
                            {warningsList.length > 0 && (
                                <div className="flex flex-col gap-1 mt-1">
                                    {warningsList.map((warn, wIdx) => {
                                        const textColor = warn.type === 'expired' 
                                            ? 'text-red-500' 
                                            : warn.type === 'near_expiry'
                                                ? 'text-yellow-500'
                                                : 'text-amber-500';
                                        return (
                                            <span key={wIdx} className={`text-[8px] font-black uppercase tracking-tight ${textColor}`}>
                                                ⚠️ {warn.message}
                                            </span>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        <div className="flex flex-col">
                            <span className="text-[8px] font-black text-text-muted uppercase tracking-widest mb-0.5">Selling Price</span>
                            <div className="flex items-center gap-2 flex-wrap">
                                <span className={`text-[12px] font-black ${priceColor}`}>{isOpenPrice ? 'Open Price' : discountedPrice}</span>
                                {wholesalePrice && wholesalePrice > 0 ? (
                                    <span className="text-[9px] font-bold text-blue-400 font-mono bg-blue-500/10 px-1 py-0.2 rounded border border-blue-500/20" title="Wholesale Price">
                                        WS: {wholesalePrice}
                                    </span>
                                ) : null}
                                {companyPrice && companyPrice > 0 ? (
                                    <span className="text-[9px] font-bold text-emerald-400 font-mono bg-emerald-500/10 px-1 py-0.2 rounded border border-emerald-500/20" title="Company Price">
                                        CP: {companyPrice}
                                    </span>
                                ) : null}
                                {!isOpenPrice && hasDiscount ? (
                                    <span className="text-[9px] text-text-muted line-through opacity-40">{price}</span>
                                ) : (
                                    !isOpenPrice && costPrice > 0 && (
                                        <span className="text-[9px] text-text-muted line-through opacity-40">{costPrice}</span>
                                    )
                                )}
                                {!isOpenPrice && hasDiscount && (
                                    <span className="text-[8px] bg-red-500/10 text-red-500 px-1 py-0.2 rounded font-black uppercase">
                                        {discountType === 'percentage' ? `-${discountValue}%` : `-${discountValue} Off`}
                                    </span>
                                )}
                            </div>
                        </div>

                        <div className="flex flex-col">
                            <span className="text-[8px] font-black text-text-muted uppercase tracking-widest mb-0.5">Profit Est.</span>
                            <div className={`flex items-center gap-1 text-[11px] font-black ${isOpenPrice ? 'text-text-muted' : (profit >= 0 ? 'text-green-500' : 'text-red-500')}`}>
                                {!isOpenPrice && <TrendingUp size={10} className={profit < 0 ? 'rotate-180' : ''} />}
                                {isOpenPrice ? '-' : profit.toFixed(0)}
                            </div>
                        </div>

                        <div className="flex flex-col">
                            <span className="text-[8px] font-black text-text-muted uppercase tracking-widest mb-0.5">Availability</span>
                            <label className="flex items-center gap-1.5 cursor-pointer">
                                <input
                                    type="checkbox"
                                    className="sr-only peer"
                                    checked={isAvailable}
                                    onChange={() => onToggle(item.id, isAvailable)}
                                />
                                <div className="relative w-8 h-4 bg-border-subtle rounded-full peer peer-checked:bg-primary/20 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:size-3 after:bg-text-muted after:rounded-full after:transition-all peer-checked:after:translate-x-4 peer-checked:after:bg-primary"></div>
                            </label>
                        </div>

                        <div className="flex items-center justify-end gap-1.5">
                            {features.barcodePrinting && (
                                <button
                                    onClick={() => navigate(`/barcode-printer?productId=${item.id}`)}
                                    className="size-9 rounded-xl bg-surface-lighter flex items-center justify-center text-text-muted hover:text-primary transition-all cursor-pointer border border-transparent hover:border-primary/20"
                                    title="Print Barcodes"
                                >
                                    <Barcode size={14} />
                                </button>
                            )}
                            <button
                                onClick={() => onViewStock(item)}
                                className="size-9 rounded-xl bg-surface-lighter flex items-center justify-center text-text-muted hover:text-primary transition-all cursor-pointer border border-transparent hover:border-primary/20"
                                title="Insights"
                            >
                                <BarChart3 size={14} />
                            </button>
                            <button
                                onClick={() => onEdit(item)}
                                className="px-3 h-9 rounded-xl bg-surface-lighter flex items-center gap-2 text-text-muted hover:text-white transition-all cursor-pointer border border-transparent hover:border-white/10"
                            >
                                <Edit2 size={12} />
                                <span className="text-[9px] font-black uppercase tracking-widest">Edit</span>
                            </button>
                            <button
                                onClick={() => onDelete(item.id)}
                                className="size-9 rounded-xl bg-surface-lighter flex items-center justify-center text-text-muted hover:text-red-500 transition-all cursor-pointer border border-transparent hover:border-red-500/20"
                            >
                                <Trash2 size={14} />
                            </button>
                        </div>
                    </div>

                    {/* Mobile View: Row with Expand */}
                    <div className="md:hidden flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div className="size-12 rounded-xl overflow-hidden shrink-0 bg-surface-lighter shadow-sm border border-white/5">
                                <img src={imageUrl} alt="" className="w-full h-full object-cover" />
                            </div>
                            <div className="min-w-0 flex-1">
                                <h3 className="text-[13px] font-black text-text-main leading-tight uppercase tracking-tight break-words">{title}</h3>
                                <div className="flex items-center gap-2 mt-0.5">
                                    <span className={`text-[12px] font-black ${priceColor}`}>{isOpenPrice ? 'Open Price' : price}</span>
                                    {(() => {
                                        const isSynced = (item as any).isSynced !== false && (item as any).sync !== false && (item as any).synced !== false;
                                        return (
                                            <span
                                                title={isSynced ? 'Synced' : 'Sync Pending'}
                                                className={isSynced ? 'text-green-500' : 'text-red-500 animate-pulse'}
                                            >
                                                <Server size={10} />
                                            </span>
                                        );
                                    })()}
                                    <div className={`flex items-center gap-1 text-[9px] font-black ${mainStock.color} uppercase tracking-tighter`}>
                                        <div className={`size-1 rounded-full ${mainStock.isLimited ? (mainStock.qty && mainStock.qty > 0 ? 'bg-orange-500' : 'bg-red-500') : 'bg-green-500'}`} />
                                        {mainStock.label}
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                             <label className="flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    className="sr-only peer"
                                    checked={isAvailable}
                                    onChange={() => onToggle(item.id, isAvailable)}
                                />
                                <div className="relative w-7 h-3.5 bg-border-subtle rounded-full peer peer-checked:bg-primary/20 after:content-[''] after:absolute after:top-[1.5px] after:left-[1.5px] after:size-2.5 after:bg-text-muted after:rounded-full after:transition-all peer-checked:after:translate-x-3.5 peer-checked:after:bg-primary"></div>
                            </label>
                            
                            <button
                                onClick={() => setIsExpanded(!isExpanded)}
                                className={`size-8 rounded-lg bg-surface-lighter flex items-center justify-center text-primary transition-all ${isExpanded ? 'rotate-180 bg-primary/10' : ''}`}
                            >
                                <ChevronDown size={14} />
                            </button>
                        </div>
                    </div>

                    {/* Mobile Expanded Details */}
                    {isExpanded && (
                        <div className="md:hidden mt-3 pt-3 border-t border-white/5 animate-in slide-in-from-top-2 duration-300">
                             <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 mb-4">
                                <div className="space-y-1">
                                    <span className="text-[8px] font-black text-text-muted uppercase tracking-widest">Category</span>
                                    <p className="text-[10px] font-black text-text-main uppercase">{categoryLabel}</p>
                                </div>
                                {companyLabel && (
                                    <div className="space-y-1">
                                        <span className="text-[8px] font-black text-text-muted uppercase tracking-widest">Company</span>
                                        <p className="text-[10px] font-black text-primary uppercase">{companyLabel}</p>
                                    </div>
                                )}
                                <div className="space-y-1">
                                    <span className="text-[8px] font-black text-text-muted uppercase tracking-widest">Profit Est.</span>
                                    <div className={`flex items-center gap-1 text-[10px] font-black ${isOpenPrice ? 'text-text-muted' : (profit >= 0 ? 'text-green-500' : 'text-red-500')}`}>
                                        {!isOpenPrice && <TrendingUp size={10} className={profit < 0 ? 'rotate-180' : ''} />}
                                        {isOpenPrice ? '-' : profit.toFixed(0)}
                                    </div>
                                </div>
                                {warningsList.length > 0 && (
                                    <div className="space-y-1 col-span-2">
                                        <span className="text-[8px] font-black text-text-muted uppercase tracking-widest">Alerts</span>
                                        <div className="flex flex-wrap gap-1">
                                            {warningsList.map((warn, wIdx) => {
                                                const badgeColor = warn.type === 'expired' 
                                                    ? 'bg-red-500/10 text-red-500 border-red-500/20' 
                                                    : warn.type === 'near_expiry'
                                                        ? 'bg-yellow-500/10 text-yellow-500 border-yellow-500/20'
                                                        : 'bg-amber-500/10 text-amber-500 border-amber-500/20';
                                                return (
                                                    <span key={wIdx} className={`px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-tight border ${badgeColor}`}>
                                                        {warn.message}
                                                    </span>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}
                                {description && (
                                    <div className="space-y-1 col-span-2">
                                        <span className="text-[8px] font-black text-text-muted uppercase tracking-widest">Description</span>
                                        <p className="text-[10px] font-medium text-text-muted leading-relaxed line-clamp-3">{description}</p>
                                    </div>
                                )}
                            </div>

                            <div className="flex items-center gap-2">
                                <button
                                    onClick={() => onViewStock(item)}
                                    className="flex-1 h-10 rounded-xl bg-surface-lighter flex items-center justify-center gap-2 text-text-muted text-[9px] font-black uppercase tracking-widest border border-white/5"
                                >
                                    <BarChart3 size={14} />
                                    Stats
                                </button>
                                <button
                                    onClick={() => onEdit(item)}
                                    className="flex-[1.5] h-10 rounded-xl bg-primary text-black flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-widest shadow-lg shadow-primary/20"
                                >
                                    <Edit2 size={14} />
                                    Edit Item
                                </button>
                                <button
                                    onClick={() => onDelete(item.id)}
                                    className="size-10 rounded-xl bg-red-500/10 text-red-500 flex items-center justify-center border border-red-500/20"
                                >
                                    <Trash2 size={16} />
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div className={`group relative bg-surface rounded-[2rem] border transition-all duration-300 overflow-hidden shadow-sm hover:shadow-[0_20px_40px_-15px_rgba(0,0,0,0.1)] dark:hover:shadow-[0_20px_40px_rgba(0,0,0,0.4)] flex flex-col ${isSelected ? 'border-primary ring-2 ring-primary/20 bg-primary/5' : 'border-border-subtle hover:border-primary/20'} ${!isAvailable ? 'opacity-70 hover:opacity-100' : ''}`}>
            {/* Top Bar Badges */}
            <div className="absolute top-3 left-3 right-3 z-10 flex justify-between items-start pointer-events-none">
                <div className="flex items-center gap-2 pointer-events-auto">
                    {onSelect && (
                        <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={(e) => onSelect(item.id, e.target.checked)}
                            className="size-5 rounded accent-primary border-border-subtle cursor-pointer shadow-md bg-surface"
                        />
                    )}
                    <div className="flex flex-col gap-1.5 items-start">
                        <span className={`px-2 py-0.5 rounded-lg backdrop-blur-md border border-white/10 text-[8px] md:text-[9px] font-black text-white uppercase tracking-widest shadow-sm ${!isAvailable ? 'bg-black/60' : 'bg-primary/90 text-black'}`}>
                            {categoryLabel}
                        </span>
                        {companyLabel && (
                            <span className="px-2 py-0.5 rounded-lg backdrop-blur-md border border-white/10 text-[8px] md:text-[9px] font-black bg-surface/80 text-primary uppercase tracking-widest shadow-sm">
                                {companyLabel}
                            </span>
                        )}
                    </div>
                </div>
                <button
                    onClick={() => onDelete(item.id)}
                    className="size-7 md:size-8 rounded-xl bg-surface-lighter/80 backdrop-blur-md border border-border-subtle text-text-muted hover:text-red-500 hover:bg-surface flex items-center justify-center transition-all cursor-pointer opacity-100 md:opacity-0 md:group-hover:opacity-100 transform md:translate-y-2 md:group-hover:translate-y-0 pointer-events-auto shadow-sm"
                >
                    <Trash2 className="w-4 h-4" />
                </button>
            </div>

            {/* Image section */}
            <div className="relative h-32 sm:h-44 md:h-52 w-full overflow-hidden shrink-0">
                <div
                    className="w-full h-full bg-cover bg-center transition-transform duration-1000 md:group-hover:scale-110"
                    style={{ backgroundImage: `url("${imageUrl || 'https://placehold.co/600x400/121212/D4AF37?text=No+Image'}")` }}
                ></div>
                {/* Gradient fades into surface color (white in light, dark in dark) to blend with content area */}
                <div className="absolute inset-0 bg-gradient-to-t from-surface via-transparent to-transparent opacity-90"></div>
                {!isAvailable && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur-[2px]">
                        <span className="px-4 py-1 bg-black/80 border border-white/10 text-white text-[9px] md:text-[10px] font-black rounded-full uppercase tracking-[0.2em] shadow-2xl">Unavailable</span>
                    </div>
                )}
            </div>

            {/* Content section */}
            <div className="px-3.5 py-3.5 md:p-6 flex flex-col flex-1 -mt-6 md:-mt-10 relative z-20 min-w-0">
                <div className="flex justify-between items-start gap-2 mb-1 md:mb-2">
                    <div>
                        <h3 className="text-xs sm:text-base md:text-lg lg:text-xl font-black text-text-main drop-shadow-sm leading-tight tracking-tight line-clamp-1 min-w-0">{title}</h3>
                        {displayUrdu && <p className="text-[10px] md:text-xs font-bold text-primary font-serif leading-none mt-0.5" dir="rtl">{displayUrdu}</p>}
                    </div>
                    <div className="flex flex-col items-end shrink-0">
                        <span className="text-[7px] md:text-[9px] text-text-muted font-bold uppercase tracking-tight leading-none mb-0.5">
                            {variants && variants.length > 0 ? 'Options' : 'Profit'}
                        </span>
                        {variants && variants.length > 0 ? (
                            <div className="flex flex-col items-end">
                                <span className="text-xs md:text-lg lg:text-xl font-black text-primary drop-shadow-sm leading-none whitespace-nowrap">
                                    {variants.length} Sizes
                                </span>
                                {variants.some((v: any) => v.price && v.costPrice) && (
                                    <span className="text-[7px] md:text-[10px] font-black text-green-500 mt-1">
                                        Max {Math.max(...variants.map((v: any) => (v.price || 0) - (v.costPrice || 0))).toFixed(0)} Prof.
                                    </span>
                                )}
                            </div>
                        ) : (
                            <div className="flex flex-col items-end">
                                <span className="text-xs md:text-lg lg:text-xl font-black text-primary drop-shadow-sm leading-none whitespace-nowrap">
                                    {isOpenPrice ? 'Open Price' : discountedPrice}
                                </span>
                                {!isOpenPrice && hasDiscount && (
                                    <span className="text-[9px] text-text-muted line-through opacity-40 leading-none mt-1">
                                        {price}
                                    </span>
                                )}
                                {!isOpenPrice && hasDiscount && (
                                    <span className="text-[7.5px] bg-red-500/10 text-red-500 px-1 py-0.2 rounded font-black uppercase mt-1 leading-none">
                                        {discountType === 'percentage' ? `-${discountValue}%` : `-${discountValue} Off`}
                                    </span>
                                )}
                                {!isOpenPrice && item.costPrice > 0 && (
                                    <span className={`text-[7px] md:text-[10px] font-black mt-1 ${(discountedPrice - item.costPrice) >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                                        {(discountedPrice - item.costPrice).toFixed(0)} Prof.
                                    </span>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                {/* Stock Indicators */}
                <div className="flex flex-wrap gap-1.5 mb-2 md:mb-4">
                    {(!variants || variants.length === 0) ? (
                        <div className={`flex items-center gap-1 px-2 py-0.5 rounded-md bg-surface-lighter border border-border-subtle text-[8px] font-black uppercase tracking-widest ${mainStock.color}`}>
                            <div className={`size-1 rounded-full animate-pulse ${mainStock.isLimited ? (mainStock.qty && mainStock.qty > 0 ? 'bg-orange-500' : 'bg-red-500') : 'bg-green-500'}`} />
                            {mainStock.label}
                        </div>
                    ) : (
                        variants.map((v: any) => {
                            const vStock = getStockDisplay(v.inventoryConfig);
                            return (
                                <div key={v.id} title={`${v.label} Stock`} className={`flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-surface-lighter border border-border-subtle text-[7px] font-black uppercase tracking-tighter ${vStock.color}`}>
                                    <span className="text-text-muted opacity-60 mr-0.5">{v.label}:</span>
                                    {vStock.label}
                                </div>
                            );
                        })
                    )}
                </div>
                {warningsList.length > 0 && (
                    <div className="flex flex-wrap gap-1 mb-2">
                        {warningsList.map((warn, wIdx) => {
                            const badgeColor = warn.type === 'expired' 
                                ? 'bg-red-500/10 text-red-500 border-red-500/20' 
                                : warn.type === 'near_expiry'
                                    ? 'bg-yellow-500/10 text-yellow-500 border-yellow-500/20'
                                    : 'bg-amber-500/10 text-amber-500 border-amber-500/20';
                            return (
                                <span key={wIdx} className={`px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-tight border ${badgeColor}`}>
                                    {warn.message}
                                </span>
                            );
                        })}
                    </div>
                )}

                {/* Models, Formulas, Batches Chips */}
                {((item.models && item.models.length > 0) || (item.formulas && item.formulas.length > 0) || (item.batches && item.batches.length > 0)) && (
                    <div className="flex flex-wrap gap-1 mb-2">
                        {item.models?.map((m: string, idx: number) => (
                            <span key={`m-${idx}`} className="px-1.5 py-0.5 rounded text-[8px] font-mono font-bold bg-primary/10 text-primary border border-primary/20">
                                M: {m}
                            </span>
                        ))}
                        {item.formulas?.map((f: string, idx: number) => (
                            <span key={`f-${idx}`} className="px-1.5 py-0.5 rounded text-[8px] font-mono font-bold bg-blue-500/10 text-blue-500 border border-blue-500/20">
                                F: {f}
                            </span>
                        ))}
                        {item.batches?.map((b: string, idx: number) => (
                            <span key={`b-${idx}`} className="px-1.5 py-0.5 rounded text-[8px] font-mono font-bold bg-purple-500/10 text-purple-500 border border-purple-500/20">
                                B: {b}
                            </span>
                        ))}
                    </div>
                )}

                <p className="text-text-muted text-[9px] md:text-sm line-clamp-2 md:line-clamp-3 mb-4 md:mb-6 font-medium leading-relaxed mt-2 md:mt-4">
                    {description}
                </p>

                {/* Footer and Toggle */}
                <div className="mt-auto flex items-center justify-between gap-3 pt-3 md:pt-4 border-t border-border-subtle">
                    <div className="flex items-center gap-2.5">
                        <label className="flex items-center gap-2 cursor-pointer group/toggle">
                            <input
                                type="checkbox"
                                className="sr-only peer"
                                checked={isAvailable}
                                onChange={() => onToggle(item.id, isAvailable)}
                            />
                            <div className="relative w-8 h-4 bg-border-subtle rounded-full peer peer-checked:bg-primary/20 transition-all border border-border peer-checked:border-primary/30 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:size-2.5 after:bg-text-muted after:rounded-full after:transition-all peer-checked:after:translate-x-4 peer-checked:after:bg-primary"></div>
                            <span className={`text-[8px] md:text-[9px] font-black uppercase tracking-widest ${isAvailable ? 'text-primary' : 'text-text-muted'}`}>
                                {isAvailable ? 'Live' : 'Off'}
                            </span>
                        </label>
                        {(() => {
                            const isSynced = (item as any).isSynced !== false && (item as any).sync !== false && (item as any).synced !== false;
                            return (
                                <span
                                    title={isSynced ? 'Synced' : 'Sync Pending'}
                                    className={`shrink-0 ${isSynced ? 'text-green-500' : 'text-red-500 animate-pulse'}`}
                                >
                                    <Server size={12} />
                                </span>
                            );
                        })()}
                    </div>

                    <div className="flex items-center gap-1.5 md:gap-2">
                        {features.barcodePrinting && (
                            <button
                                onClick={() => navigate(`/barcode-printer?productId=${item.id}`)}
                                title="Print Barcodes"
                                className="flex items-center justify-center size-8 md:size-10 rounded-xl bg-surface-lighter border border-border-subtle text-text-muted hover:text-primary active:bg-surface-light hover:border-primary/50 transition-all cursor-pointer"
                            >
                                <Barcode className="w-4 h-4 md:w-5 md:h-5" />
                            </button>
                        )}
                        <button
                            onClick={() => onViewStock(item)}
                            title="View Detailed Stock Stats"
                            className="flex items-center justify-center size-8 md:size-10 rounded-xl bg-surface-lighter border border-border-subtle text-text-muted hover:text-primary active:bg-surface-light hover:border-primary/50 transition-all cursor-pointer"
                        >
                            <BarChart3 className="w-4 h-4 md:w-5 md:h-5" />
                        </button>
                        <button
                            onClick={() => onEdit(item)}
                            className="flex items-center gap-1.5 px-3 py-1.5 md:px-4 md:py-2 rounded-xl bg-surface-lighter border border-border-subtle text-text-muted hover:text-text-main active:bg-surface-light hover:border-primary/50 transition-all text-[8px] md:text-[9px] font-black uppercase tracking-widest cursor-pointer group-hover/btn:scale-105"
                        >
                            <Edit2 className="w-4 h-4 md:w-5 md:h-5" />
                            Edit
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
