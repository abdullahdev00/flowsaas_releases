import React, { useState, useRef } from 'react';
import { 
    Trash2, 
    Edit3, 
    Sparkles,
    Save,
    RotateCcw,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Plus,
    Loader2,
    SlidersHorizontal
} from 'lucide-react';
import { useNotificationStore } from '../../store/useNotificationStore';

interface Category {
    id: string;
    label: string;
    name?: string;
}

interface Company {
    id: string;
    name: string;
}

export interface MenuItem {
    id: string;
    title: string;
    titleUrdu?: string;
    nameUrdu?: string;
    description?: string;
    price: number;
    wholesalePrice?: number;
    companyPrice?: number;
    costPrice?: number;
    category: string;
    company?: string;
    companyId?: string;
    isAvailable: boolean;
    barcode?: string;
    imageUrl?: string;
    models?: string[];
    formulas?: string[];
    batches?: string[];
    discountType?: 'percentage' | 'fixed';
    discountValue?: number;
    inventoryConfig?: any;
    [key: string]: any;
}

interface MenuSheetViewProps {
    items: MenuItem[];
    categories: Category[];
    companies?: Company[];
    selectedItemIds: string[];
    onSelectAll: () => void;
    onSelectItem: (id: string, selected: boolean) => void;
    onEditFull: (item: any) => void;
    onDelete: (id: string) => void;
    onToggleStatus: (id: string, currentStatus: boolean) => void;
    onBatchUpdate: (updatesMap: Record<string, Partial<MenuItem>>) => Promise<void>;
    hasMore?: boolean;
    remainingCount?: number;
    onLoadMore?: () => void;
}

const ALL_TOGGLEABLE_COLUMNS = [
    { key: 'barcode', label: 'Barcode', defaultWidth: 120 },
    { key: 'title', label: 'Title (English)', defaultWidth: 190 },
    { key: 'titleUrdu', label: 'نام (Urdu)', defaultWidth: 150 },
    { key: 'category', label: 'Category', defaultWidth: 130 },
    { key: 'company', label: 'Company', defaultWidth: 130 },
    { key: 'price', label: 'Retail Price', defaultWidth: 95 },
    { key: 'wholesalePrice', label: 'Wholesale Price', defaultWidth: 110 },
    { key: 'companyPrice', label: 'Company Price', defaultWidth: 110 },
    { key: 'costPrice', label: 'Cost Price', defaultWidth: 95 },
    { key: 'stock', label: 'Stock', defaultWidth: 80 },
    { key: 'discountValue', label: 'Discount Val', defaultWidth: 95 },
    { key: 'discountType', label: 'Discount Type', defaultWidth: 105 },
    { key: 'models', label: 'Models', defaultWidth: 110 },
    { key: 'formulas', label: 'Formulas', defaultWidth: 110 },
    { key: 'batches', label: 'Batches', defaultWidth: 110 },
    { key: 'status', label: 'Status', defaultWidth: 100 }
];

export default function MenuSheetView({
    items,
    categories,
    companies = [],
    selectedItemIds,
    onSelectAll,
    onSelectItem,
    onEditFull,
    onDelete,
    onToggleStatus,
    onBatchUpdate,
    hasMore = false,
    remainingCount = 0,
    onLoadMore
}: MenuSheetViewProps) {
    // Staged changes: itemId -> Partial<MenuItem>
    const [stagedEdits, setStagedEdits] = useState<Record<string, Partial<MenuItem>>>({});
    const [isSavingBatch, setIsSavingBatch] = useState(false);

    // Active editing cell: { itemId, field }
    const [activeCell, setActiveCell] = useState<{ itemId: string; field: string } | null>(null);
    const [cellValue, setCellValue] = useState<string>('');

    // Column Visibility State
    const [visibleColumns, setVisibleColumns] = useState<Record<string, boolean>>({
        barcode: true,
        title: true,
        titleUrdu: true,
        category: true,
        company: true,
        price: true,
        wholesalePrice: true,
        companyPrice: true,
        costPrice: true,
        stock: true,
        discountValue: true,
        discountType: true,
        models: true,
        formulas: true,
        batches: true,
        status: true
    });
    const [isColumnPickerOpen, setIsColumnPickerOpen] = useState(false);

    const inputRef = useRef<HTMLInputElement | HTMLSelectElement | null>(null);
    const tableScrollRef = useRef<HTMLDivElement | null>(null);

    const scrollTable = (direction: 'left' | 'right') => {
        if (tableScrollRef.current) {
            const scrollAmount = direction === 'left' ? -350 : 350;
            tableScrollRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
        }
    };

    // Column Widths State (for draggable resizer)
    const [colWidths, setColWidths] = useState<Record<string, number>>({
        select: 40,
        index: 40,
        barcode: 120,
        title: 190,
        titleUrdu: 150,
        category: 130,
        company: 130,
        price: 95,
        wholesalePrice: 110,
        companyPrice: 110,
        costPrice: 95,
        stock: 80,
        discountValue: 95,
        discountType: 105,
        models: 110,
        formulas: 110,
        batches: 110,
        status: 100,
        actions: 85
    });

    // Column resizing drag state
    const resizingCol = useRef<{ field: string; startX: number; startWidth: number } | null>(null);

    const handleMouseDownResize = (field: string, e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        resizingCol.current = {
            field,
            startX: e.clientX,
            startWidth: colWidths[field] || 120
        };

        const targetField = field;

        const handleMouseMove = (moveEvent: MouseEvent) => {
            if (!resizingCol.current) return;
            const diff = moveEvent.clientX - resizingCol.current.startX;
            const newWidth = Math.max(50, resizingCol.current.startWidth + diff);
            setColWidths((prev: Record<string, number>) => ({ ...prev, [targetField]: newWidth }));
        };

        const handleMouseUp = () => {
            resizingCol.current = null;
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };

        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleMouseUp);
    };

    const isAllSelected = items.length > 0 && items.every(i => selectedItemIds.includes(i.id));
    const stagedItemIds = Object.keys(stagedEdits);
    const stagedCount = stagedItemIds.length;

    // Helper to get current display value (staged vs original)
    const getItemFieldVal = (item: MenuItem, field: string) => {
        const staged = stagedEdits[item.id];
        if (staged && field in staged) {
            if (field === 'currentStock') {
                return staged.inventoryConfig?.currentStock ?? item.inventoryConfig?.currentStock ?? 0;
            }
            return (staged as any)[field];
        }

        if (field === 'currentStock') {
            return item.inventoryConfig?.currentStock ?? 0;
        }
        if (field === 'models') {
            return Array.isArray(item.models) ? item.models.join(', ') : item.models || '';
        }
        if (field === 'formulas') {
            return Array.isArray(item.formulas) ? item.formulas.join(', ') : item.formulas || '';
        }
        if (field === 'batches') {
            return Array.isArray(item.batches) ? item.batches.join(', ') : item.batches || '';
        }
        if (field === 'discountValue') {
            return item.discountValue ?? 0;
        }
        if (field === 'discountType') {
            return item.discountType || 'percentage';
        }
        if (field === 'wholesalePrice') {
            return item.wholesalePrice ?? 0;
        }
        if (field === 'companyPrice') {
            return item.companyPrice ?? 0;
        }
        if (field === 'company') {
            return item.company || item.companyId || '';
        }
        return item[field];
    };

    const isCellStaged = (itemId: string, field: string) => {
        const staged = stagedEdits[itemId];
        if (!staged) return false;
        if (field === 'currentStock') return staged.inventoryConfig !== undefined;
        return field in staged;
    };

    const handleCellClick = (itemId: string, field: string, item: MenuItem) => {
        const val = getItemFieldVal(item, field);
        setActiveCell({ itemId, field });
        setCellValue(val !== undefined && val !== null ? String(val) : '');
        setTimeout(() => {
            if (inputRef.current) {
                inputRef.current.focus();
                if ('setSelectionRange' in inputRef.current && typeof (inputRef.current as HTMLInputElement).setSelectionRange === 'function') {
                    const len = (inputRef.current as HTMLInputElement).value.length;
                    (inputRef.current as HTMLInputElement).setSelectionRange(len, len);
                }
            }
        }, 10);
    };

    const handleStageEdit = (item: MenuItem, field: string, overrideVal?: any) => {
        const rawVal = overrideVal !== undefined ? overrideVal : cellValue;
        setActiveCell(null);

        let parsedVal: any = rawVal;

        if (field === 'price' || field === 'costPrice' || field === 'wholesalePrice' || field === 'companyPrice' || field === 'discountValue') {
            parsedVal = parseFloat(rawVal);
            if (isNaN(parsedVal) || parsedVal < 0) parsedVal = 0;
        } else if (field === 'currentStock') {
            parsedVal = parseInt(rawVal, 10);
            if (isNaN(parsedVal)) parsedVal = 0;
        } else if (field === 'discountType') {
            parsedVal = rawVal === 'fixed' ? 'fixed' : 'percentage';
        } else if (field === 'company') {
            parsedVal = rawVal;
        } else if (field === 'models' || field === 'formulas' || field === 'batches') {
            parsedVal = rawVal.split(',').map((s: string) => s.trim()).filter(Boolean);
        } else if (typeof rawVal === 'string') {
            parsedVal = rawVal.trim();
        }

        // Check if value didn't change from original item
        let originalItemVal = item[field];
        if (field === 'titleUrdu') originalItemVal = item.titleUrdu || item.nameUrdu || '';
        if (field === 'currentStock') originalItemVal = item.inventoryConfig?.currentStock ?? 0;
        if (field === 'discountType') originalItemVal = item.discountType || 'percentage';
        if (field === 'company') originalItemVal = item.company || item.companyId || '';
        if (field === 'wholesalePrice') originalItemVal = item.wholesalePrice ?? 0;
        if (field === 'companyPrice') originalItemVal = item.companyPrice ?? 0;
        if (field === 'models' || field === 'formulas' || field === 'batches') {
            originalItemVal = Array.isArray(item[field]) ? (item[field] as string[]).join(', ') : item[field] || '';
        }

        const isSameAsOriginal = String(parsedVal) === String(originalItemVal);

        setStagedEdits((prev: Record<string, Partial<MenuItem>>) => {
            const currentItemStaged = { ...(prev[item.id] || {}) };

            if (isSameAsOriginal) {
                delete (currentItemStaged as any)[field];
                if (field === 'titleUrdu') delete currentItemStaged.nameUrdu;
                if (field === 'currentStock') delete currentItemStaged.inventoryConfig;

                if (Object.keys(currentItemStaged).length === 0) {
                    const next = { ...prev };
                    delete next[item.id];
                    return next;
                }
                return { ...prev, [item.id]: currentItemStaged };
            }

            if (field === 'titleUrdu') {
                currentItemStaged.titleUrdu = parsedVal;
                currentItemStaged.nameUrdu = parsedVal;
            } else if (field === 'currentStock') {
                currentItemStaged.inventoryConfig = {
                    ...(item.inventoryConfig || { mode: 'stock' }),
                    mode: item.inventoryConfig?.mode || 'stock',
                    currentStock: parsedVal
                };
            } else {
                (currentItemStaged as any)[field] = parsedVal;
            }

            return { ...prev, [item.id]: currentItemStaged };
        });
    };

    const handleKeyDown = (e: React.KeyboardEvent, item: MenuItem, field: string, index: number) => {
        const ALL_FIELDS_ORDER = ['barcode', 'title', 'titleUrdu', 'category', 'company', 'price', 'wholesalePrice', 'companyPrice', 'costPrice', 'stock', 'discountValue', 'discountType', 'models', 'formulas', 'batches'];
        const fieldsOrder = ALL_FIELDS_ORDER.filter(f => visibleColumns[f] !== false);
        const currentIdx = fieldsOrder.indexOf(field);

        if (e.key === 'Enter') {
            e.preventDefault();
            handleStageEdit(item, field);
        } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            handleStageEdit(item, field);
            if (index < items.length - 1) {
                const nextItem = items[index + 1];
                handleCellClick(nextItem.id, field, nextItem);
            }
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            handleStageEdit(item, field);
            if (index > 0) {
                const prevItem = items[index - 1];
                handleCellClick(prevItem.id, field, prevItem);
            }
        } else if (e.key === 'ArrowRight' || e.key === 'Tab') {
            e.preventDefault();
            handleStageEdit(item, field);
            if (currentIdx >= 0 && currentIdx < fieldsOrder.length - 1) {
                const nextField = fieldsOrder[currentIdx + 1];
                handleCellClick(item.id, nextField, item);
            } else if (index < items.length - 1) {
                const nextItem = items[index + 1];
                handleCellClick(nextItem.id, fieldsOrder[0], nextItem);
            }
        } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            handleStageEdit(item, field);
            if (currentIdx > 0) {
                const prevField = fieldsOrder[currentIdx - 1];
                handleCellClick(item.id, prevField, item);
            } else if (index > 0) {
                const prevItem = items[index - 1];
                handleCellClick(prevItem.id, fieldsOrder[fieldsOrder.length - 1], prevItem);
            }
        } else if (e.key === 'Escape') {
            setActiveCell(null);
        }
    };

    const handleSaveAllBatch = async () => {
        if (stagedCount === 0) return;
        setIsSavingBatch(true);
        try {
            await onBatchUpdate(stagedEdits);
            setStagedEdits({});
            useNotificationStore.getState().addNotification({
                title: 'Changes Saved',
                message: `Successfully saved changes for ${stagedCount} product(s).`,
                type: 'success'
            });
        } catch (err: any) {
            useNotificationStore.getState().addNotification({
                title: 'Save Failed',
                message: `Failed to save changes: ${err.message}`,
                type: 'error'
            });
        } finally {
            setIsSavingBatch(false);
        }
    };

    const handleDiscardAll = () => {
        setStagedEdits({});
        useNotificationStore.getState().addNotification({
            title: 'Changes Discarded',
            message: 'All unsaved cell changes have been reverted.',
            type: 'info'
        });
    };

    const isColVisible = (key: string) => visibleColumns[key] !== false;
    const activeVisibleKeys = Object.keys(visibleColumns).filter(k => visibleColumns[k] !== false);
    const activeColumnCount = activeVisibleKeys.length;
    const totalToggleableCount = ALL_TOGGLEABLE_COLUMNS.length;

    const totalTableWidth = (colWidths.select || 40) + (colWidths.index || 40) + (colWidths.actions || 85) +
        activeVisibleKeys.reduce((acc: number, k: string) => acc + (colWidths[k] || 110), 0);

    return (
        <div className="w-full max-w-full overflow-hidden bg-surface border border-border-subtle rounded-3xl shadow-xl animate-in fade-in duration-500 flex flex-col relative">
            {/* Top Toolbar - Batch Action Controls */}
            <div className="w-full max-w-full px-6 py-3.5 bg-surface-lighter/90 border-b border-border-subtle flex flex-wrap items-center justify-between gap-4 text-xs font-bold shrink-0">
                <div className="flex items-center gap-3">
                    <span className="flex items-center gap-1.5 bg-primary/10 text-primary px-3 py-1.5 rounded-xl uppercase tracking-wider font-black text-[10px]">
                        <Sparkles size={14} /> Excel Quick-Edit Mode
                    </span>
                    {stagedCount > 0 ? (
                        <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30 text-[11px] font-black uppercase tracking-wider animate-pulse">
                            <span className="size-2 rounded-full bg-amber-400 animate-ping" />
                            {stagedCount} Item{stagedCount > 1 ? 's' : ''} Modified (Unsaved)
                        </span>
                    ) : (
                        <span className="hidden sm:inline text-text-muted/70 text-[11px]">
                            Click any cell • Use <kbd className="px-1.5 py-0.5 bg-surface border border-border-subtle rounded text-text-main font-mono">↑ ↓ ← →</kbd> Arrow Keys to move cells
                        </span>
                    )}
                </div>

                {/* Save / Discard Controls & Column Selector */}
                <div className="flex items-center gap-3">
                    {/* Column Hiding/Selector Popover Button */}
                    <div className="relative">
                        <button
                            type="button"
                            onClick={() => setIsColumnPickerOpen(!isColumnPickerOpen)}
                            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface-light border border-border-subtle hover:bg-white/5 text-text-main text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer shadow-sm"
                            title="Hide / Show Columns"
                        >
                            <SlidersHorizontal size={13} className="text-primary" />
                            <span>Columns ({activeColumnCount}/{totalToggleableCount})</span>
                            <ChevronDown size={12} className={`transition-transform duration-200 ${isColumnPickerOpen ? 'rotate-180' : ''}`} />
                        </button>

                        {isColumnPickerOpen && (
                            <>
                                <div className="fixed inset-0 z-40" onClick={() => setIsColumnPickerOpen(false)} />
                                <div className="absolute right-0 mt-2 w-64 bg-surface border border-border-subtle rounded-2xl shadow-2xl z-50 p-3 space-y-2 animate-in fade-in zoom-in-95 duration-200">
                                    <div className="flex items-center justify-between border-b border-border-subtle/60 pb-2 px-1">
                                        <span className="font-bold text-[11px] uppercase tracking-wider text-text-muted">Show / Hide Columns</span>
                                        <div className="flex gap-2 text-[10px]">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const allOn = ALL_TOGGLEABLE_COLUMNS.reduce((acc, col) => ({ ...acc, [col.key]: true }), {});
                                                    setVisibleColumns(allOn);
                                                }}
                                                className="text-primary hover:underline font-bold"
                                            >
                                                Show All
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const minimal = ALL_TOGGLEABLE_COLUMNS.reduce((acc, col) => ({ ...acc, [col.key]: col.key === 'title' || col.key === 'price' }), {});
                                                    setVisibleColumns(minimal);
                                                }}
                                                className="text-text-muted hover:text-text-main font-bold"
                                            >
                                                Minimal
                                            </button>
                                        </div>
                                    </div>

                                    <div className="max-h-64 overflow-y-auto custom-scrollbar space-y-1 pr-1">
                                        {ALL_TOGGLEABLE_COLUMNS.map(col => (
                                            <label
                                                key={col.key}
                                                className="flex items-center justify-between p-2 rounded-xl hover:bg-surface-lighter cursor-pointer text-xs select-none transition-colors"
                                            >
                                                <span className="font-medium text-text-main">{col.label}</span>
                                                <input
                                                    type="checkbox"
                                                    checked={visibleColumns[col.key] !== false}
                                                    onChange={(e) => {
                                                        setVisibleColumns((prev: Record<string, boolean>) => ({ ...prev, [col.key]: e.target.checked }));
                                                    }}
                                                    className="rounded border-border-subtle text-primary focus:ring-primary size-4 accent-primary cursor-pointer"
                                                />
                                            </label>
                                        ))}
                                    </div>
                                </div>
                            </>
                        )}
                    </div>

                    {/* Fast Column Scroll Buttons */}
                    <div className="flex items-center gap-1 bg-surface-light p-1 rounded-xl border border-border-subtle">
                        <button
                            type="button"
                            onClick={() => scrollTable('left')}
                            className="p-1 px-2 rounded-lg text-text-muted hover:text-primary hover:bg-white/5 transition-all cursor-pointer flex items-center gap-1 text-[10px] font-black uppercase"
                            title="Scroll Columns Left"
                        >
                            <ChevronLeft size={13} /> Left
                        </button>
                        <div className="w-[1px] h-3.5 bg-border-subtle opacity-50" />
                        <button
                            type="button"
                            onClick={() => scrollTable('right')}
                            className="p-1 px-2 rounded-lg text-text-muted hover:text-primary hover:bg-white/5 transition-all cursor-pointer flex items-center gap-1 text-[10px] font-black uppercase"
                            title="Scroll Columns Right"
                        >
                            Right <ChevronRight size={13} />
                        </button>
                    </div>

                    {stagedCount > 0 && (
                        <>
                            <button
                                type="button"
                                onClick={handleDiscardAll}
                                disabled={isSavingBatch}
                                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-surface-light border border-border-subtle text-red-400 hover:text-red-300 hover:bg-red-500/10 text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50"
                            >
                                <RotateCcw size={14} />
                                Discard ({stagedCount})
                            </button>
                            <button
                                type="button"
                                onClick={handleSaveAllBatch}
                                disabled={isSavingBatch}
                                className="flex items-center gap-2 px-5 py-2 rounded-xl bg-primary text-black hover:scale-[1.02] active:scale-[0.98] text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer shadow-lg shadow-primary/20 disabled:opacity-50"
                            >
                                {isSavingBatch ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                                Save All Changes ({stagedCount})
                            </button>
                        </>
                    )}
                    <span className="text-[10px] uppercase font-black tracking-widest text-text-muted/60">
                        Total {items.length} items
                    </span>
                </div>
            </div>

            {/* Scroll Viewport Container - Constrained strictly to card width */}
            <div ref={tableScrollRef} className="w-full max-w-full overflow-x-auto overflow-y-auto max-h-[68vh] custom-scrollbar relative">
                <div style={{ width: `${totalTableWidth}px`, minWidth: `${totalTableWidth}px` }} className="min-h-full">
                    <table className="w-full text-left border-collapse table-fixed">
                    {/* Define Column Widths */}
                    <colgroup>
                        <col style={{ width: `${colWidths.select}px` }} />
                        <col style={{ width: `${colWidths.index}px` }} />
                        {isColVisible('barcode') && <col style={{ width: `${colWidths.barcode}px` }} />}
                        {isColVisible('title') && <col style={{ width: `${colWidths.title}px` }} />}
                        {isColVisible('titleUrdu') && <col style={{ width: `${colWidths.titleUrdu}px` }} />}
                        {isColVisible('category') && <col style={{ width: `${colWidths.category}px` }} />}
                        {isColVisible('company') && <col style={{ width: `${colWidths.company}px` }} />}
                        {isColVisible('price') && <col style={{ width: `${colWidths.price}px` }} />}
                        {isColVisible('wholesalePrice') && <col style={{ width: `${colWidths.wholesalePrice}px` }} />}
                        {isColVisible('companyPrice') && <col style={{ width: `${colWidths.companyPrice}px` }} />}
                        {isColVisible('costPrice') && <col style={{ width: `${colWidths.costPrice}px` }} />}
                        {isColVisible('stock') && <col style={{ width: `${colWidths.stock}px` }} />}
                        {isColVisible('discountValue') && <col style={{ width: `${colWidths.discountValue}px` }} />}
                        {isColVisible('discountType') && <col style={{ width: `${colWidths.discountType}px` }} />}
                        {isColVisible('models') && <col style={{ width: `${colWidths.models}px` }} />}
                        {isColVisible('formulas') && <col style={{ width: `${colWidths.formulas}px` }} />}
                        {isColVisible('batches') && <col style={{ width: `${colWidths.batches}px` }} />}
                        {isColVisible('status') && <col style={{ width: `${colWidths.status}px` }} />}
                        <col style={{ width: `${colWidths.actions}px` }} />
                    </colgroup>

                    <thead className="bg-surface-lighter/90 backdrop-blur-md sticky top-0 z-20 border-b border-border-subtle text-[10px] font-black uppercase tracking-widest text-text-muted select-none">
                        <tr>
                            <HeaderTh id="select" title="" className="text-center">
                                <input
                                    type="checkbox"
                                    checked={isAllSelected}
                                    onChange={onSelectAll}
                                    className="rounded border-border-subtle text-primary focus:ring-primary size-4 cursor-pointer accent-primary"
                                />
                            </HeaderTh>
                            <HeaderTh id="index" title="#" className="text-center">#</HeaderTh>
                            {isColVisible('barcode') && <HeaderTh id="barcode" title="Barcode" onResize={handleMouseDownResize}>Barcode</HeaderTh>}
                            {isColVisible('title') && <HeaderTh id="title" title="Title (English)" onResize={handleMouseDownResize}>Title (English)</HeaderTh>}
                            {isColVisible('titleUrdu') && <HeaderTh id="titleUrdu" title="نام (Urdu)" className="text-right" onResize={handleMouseDownResize}>نام (Urdu)</HeaderTh>}
                            {isColVisible('category') && <HeaderTh id="category" title="Category" onResize={handleMouseDownResize}>Category</HeaderTh>}
                            {isColVisible('company') && <HeaderTh id="company" title="Company" onResize={handleMouseDownResize}>Company</HeaderTh>}
                            {isColVisible('price') && <HeaderTh id="price" title="Retail Price" className="text-right" onResize={handleMouseDownResize}>Retail Price</HeaderTh>}
                            {isColVisible('wholesalePrice') && <HeaderTh id="wholesalePrice" title="Wholesale Price" className="text-right" onResize={handleMouseDownResize}>Wholesale Price</HeaderTh>}
                            {isColVisible('companyPrice') && <HeaderTh id="companyPrice" title="Company Price" className="text-right" onResize={handleMouseDownResize}>Company Price</HeaderTh>}
                            {isColVisible('costPrice') && <HeaderTh id="costPrice" title="Cost Price" className="text-right" onResize={handleMouseDownResize}>Cost Price</HeaderTh>}
                            {isColVisible('stock') && <HeaderTh id="stock" title="Stock" className="text-center" onResize={handleMouseDownResize}>Stock</HeaderTh>}
                            {isColVisible('discountValue') && <HeaderTh id="discountValue" title="Discount Val" className="text-right" onResize={handleMouseDownResize}>Discount Val</HeaderTh>}
                            {isColVisible('discountType') && <HeaderTh id="discountType" title="Discount Type" className="text-center" onResize={handleMouseDownResize}>Discount Type</HeaderTh>}
                            {isColVisible('models') && <HeaderTh id="models" title="Models" onResize={handleMouseDownResize}>Models</HeaderTh>}
                            {isColVisible('formulas') && <HeaderTh id="formulas" title="Formulas" onResize={handleMouseDownResize}>Formulas</HeaderTh>}
                            {isColVisible('batches') && <HeaderTh id="batches" title="Batches" onResize={handleMouseDownResize}>Batches</HeaderTh>}
                            {isColVisible('status') && <HeaderTh id="status" title="Status" className="text-center" onResize={handleMouseDownResize}>Status</HeaderTh>}
                            <HeaderTh id="actions" title="Actions" className="text-center">Actions</HeaderTh>
                        </tr>
                    </thead>

                    <tbody className="divide-y divide-border-subtle/40 text-xs text-text-main font-medium">
                        {items.map((item, index) => {
                            const isSelected = selectedItemIds.includes(item.id);
                            const categoryLabel = categories.find(c => c.id === item.category || ((c.label || c.name || '').toLowerCase() === (item.category || '').toLowerCase()))?.label || (item.category && item.category !== 'General' ? item.category : 'Uncategorized');
                            const companyLabel = companies.find(c => c.id === (item.company || item.companyId))?.name || 'None';

                            const valBarcode = getItemFieldVal(item, 'barcode');
                            const valTitle = getItemFieldVal(item, 'title');
                            const valTitleUrdu = getItemFieldVal(item, 'titleUrdu') || getItemFieldVal(item, 'nameUrdu');
                            const valCategory = getItemFieldVal(item, 'category');
                            const valCompany = getItemFieldVal(item, 'company');
                            const valPrice = getItemFieldVal(item, 'price');
                            const valWholesalePrice = getItemFieldVal(item, 'wholesalePrice');
                            const valCompanyPrice = getItemFieldVal(item, 'companyPrice');
                            const valCostPrice = getItemFieldVal(item, 'costPrice');
                            const valStock = getItemFieldVal(item, 'currentStock');
                            const valModels = getItemFieldVal(item, 'models');
                            const valFormulas = getItemFieldVal(item, 'formulas');
                            const valBatches = getItemFieldVal(item, 'batches');
                            const valDiscountValue = getItemFieldVal(item, 'discountValue');
                            const valDiscountType = getItemFieldVal(item, 'discountType');

                            const isEditing = (field: string) => activeCell?.itemId === item.id && activeCell?.field === field;

                            // Cell Container Styling (Single Outer Border)
                            const getTdStyle = (field: string, extraClasses = '') => {
                                const editing = isEditing(field);
                                const staged = isCellStaged(item.id, field);

                                let borderBg = 'hover:bg-surface-light/40 border-r border-border-subtle/30';
                                if (editing) {
                                    borderBg = 'bg-surface-lighter ring-2 ring-primary ring-inset z-10';
                                } else if (staged) {
                                    borderBg = 'bg-amber-500/10 text-amber-300 ring-1 ring-amber-500/40 ring-inset border-r border-amber-500/30';
                                }

                                return `p-0 relative font-normal overflow-hidden transition-colors cursor-cell select-none ${borderBg} ${extraClasses}`;
                            };

                            return (
                                <tr key={item.id} className={`group transition-colors ${isSelected ? 'bg-primary/5' : 'hover:bg-surface-light/20'}`}>
                                    {/* Selection Checkbox */}
                                    <td className="p-0 text-center border-r border-border-subtle/30 h-10">
                                        <div className="w-full h-full flex items-center justify-center">
                                            <input
                                                type="checkbox"
                                                checked={isSelected}
                                                onChange={(e) => onSelectItem(item.id, e.target.checked)}
                                                className="rounded border-border-subtle text-primary focus:ring-primary size-4 cursor-pointer accent-primary"
                                            />
                                        </div>
                                    </td>

                                    {/* Index */}
                                    <td className="p-0 text-center text-[11px] font-mono text-text-muted/60 border-r border-border-subtle/30 h-10">
                                        <div className="w-full h-full flex items-center justify-center">
                                            {index + 1}
                                        </div>
                                    </td>

                                    {/* Barcode */}
                                    {isColVisible('barcode') && (
                                        <td 
                                            onClick={() => !isEditing('barcode') && handleCellClick(item.id, 'barcode', item)}
                                            className={getTdStyle('barcode', 'font-mono text-[11px]')}
                                        >
                                            {isEditing('barcode') ? (
                                                <input
                                                    ref={inputRef as any}
                                                    type="text"
                                                    value={cellValue}
                                                    onChange={(e) => setCellValue(e.target.value)}
                                                    onBlur={() => handleStageEdit(item, 'barcode')}
                                                    onKeyDown={(e) => handleKeyDown(e, item, 'barcode', index)}
                                                    className="w-full h-10 px-3 bg-transparent border-0 outline-none ring-0 shadow-none font-mono text-[11px] text-text-main"
                                                />
                                            ) : (
                                                <div className="w-full h-10 px-3 flex items-center justify-between text-text-muted truncate">
                                                    <span className="truncate">{valBarcode || <span className="text-text-muted/30 italic">No code</span>}</span>
                                                    {isCellStaged(item.id, 'barcode') && <span className="size-1.5 rounded-full bg-amber-400 shrink-0 ml-1" title="Unsaved change" />}
                                                </div>
                                            )}
                                        </td>
                                    )}

                                    {/* Title English */}
                                    {isColVisible('title') && (
                                        <td 
                                            onClick={() => !isEditing('title') && handleCellClick(item.id, 'title', item)}
                                            className={getTdStyle('title', 'font-bold')}
                                        >
                                            {isEditing('title') ? (
                                                <input
                                                    ref={inputRef as any}
                                                    type="text"
                                                    value={cellValue}
                                                    onChange={(e) => setCellValue(e.target.value)}
                                                    onBlur={() => handleStageEdit(item, 'title')}
                                                    onKeyDown={(e) => handleKeyDown(e, item, 'title', index)}
                                                    className="w-full h-10 px-3 bg-transparent border-0 outline-none ring-0 shadow-none font-bold text-xs text-text-main"
                                                />
                                            ) : (
                                                <div className="w-full h-10 px-3 flex items-center justify-between gap-2 truncate">
                                                    <span className="truncate">{valTitle}</span>
                                                    {isCellStaged(item.id, 'title') && <span className="size-1.5 rounded-full bg-amber-400 shrink-0" title="Unsaved change" />}
                                                </div>
                                            )}
                                        </td>
                                    )}

                                    {/* Title Urdu */}
                                    {isColVisible('titleUrdu') && (
                                        <td 
                                            onClick={() => !isEditing('titleUrdu') && handleCellClick(item.id, 'titleUrdu', item)}
                                            className={getTdStyle('titleUrdu', 'text-right font-serif')}
                                        >
                                            {isEditing('titleUrdu') ? (
                                                <input
                                                    ref={inputRef as any}
                                                    type="text"
                                                    dir="rtl"
                                                    value={cellValue}
                                                    onChange={(e) => setCellValue(e.target.value)}
                                                    onBlur={() => handleStageEdit(item, 'titleUrdu')}
                                                    onKeyDown={(e) => handleKeyDown(e, item, 'titleUrdu', index)}
                                                    className="w-full h-10 px-3 bg-transparent border-0 outline-none ring-0 shadow-none font-serif text-xs text-text-main text-right"
                                                />
                                            ) : (
                                                <div className="w-full h-10 px-3 flex items-center justify-end gap-2 truncate">
                                                    {isCellStaged(item.id, 'titleUrdu') && <span className="size-1.5 rounded-full bg-amber-400 shrink-0" title="Unsaved change" />}
                                                    <span className="truncate">{valTitleUrdu || <span className="text-text-muted/30 italic">N/A</span>}</span>
                                                </div>
                                            )}
                                        </td>
                                    )}

                                    {/* Category Selector */}
                                    {isColVisible('category') && (
                                        <td 
                                            onClick={() => !isEditing('category') && handleCellClick(item.id, 'category', item)}
                                            className={getTdStyle('category')}
                                        >
                                            {isEditing('category') ? (
                                                <select
                                                    ref={inputRef as any}
                                                    value={cellValue}
                                                    onChange={(e) => {
                                                        setCellValue(e.target.value);
                                                        handleStageEdit(item, 'category', e.target.value);
                                                    }}
                                                    onBlur={() => handleStageEdit(item, 'category')}
                                                    onKeyDown={(e) => handleKeyDown(e, item, 'category', index)}
                                                    className="w-full h-10 px-3 bg-surface-lighter border-0 outline-none ring-0 shadow-none text-xs text-text-main cursor-pointer"
                                                >
                                                    {categories.map(cat => (
                                                        <option key={cat.id} value={cat.id}>{cat.label}</option>
                                                    ))}
                                                </select>
                                            ) : (
                                                <div className="w-full h-10 px-3 flex items-center justify-between text-text-muted font-semibold truncate">
                                                    <span className="bg-surface-lighter px-2 py-0.5 rounded border border-border-subtle/60 text-[11px] truncate">
                                                        {categories.find(c => c.id === valCategory || ((c.label || c.name || '').toLowerCase() === (String(valCategory) || '').toLowerCase()))?.label || (valCategory && valCategory !== 'General' ? valCategory : categoryLabel)}
                                                    </span>
                                                    <ChevronDown size={12} className="opacity-40 shrink-0" />
                                                </div>
                                            )}
                                        </td>
                                    )}

                                    {/* Company Selector */}
                                    {isColVisible('company') && (
                                        <td 
                                            onClick={() => !isEditing('company') && handleCellClick(item.id, 'company', item)}
                                            className={getTdStyle('company')}
                                        >
                                            {isEditing('company') ? (
                                                <select
                                                    ref={inputRef as any}
                                                    value={cellValue}
                                                    onChange={(e) => {
                                                        setCellValue(e.target.value);
                                                        handleStageEdit(item, 'company', e.target.value);
                                                    }}
                                                    onBlur={() => handleStageEdit(item, 'company')}
                                                    onKeyDown={(e) => handleKeyDown(e, item, 'company', index)}
                                                    className="w-full h-10 px-3 bg-surface-lighter border-0 outline-none ring-0 shadow-none text-xs text-text-main cursor-pointer"
                                                >
                                                    <option value="">None</option>
                                                    {companies.map(comp => (
                                                        <option key={comp.id} value={comp.id}>{comp.name}</option>
                                                    ))}
                                                </select>
                                            ) : (
                                                <div className="w-full h-10 px-3 flex items-center justify-between text-text-muted font-semibold truncate">
                                                    <span className="bg-surface-lighter px-2 py-0.5 rounded border border-border-subtle/60 text-[11px] truncate">
                                                        {companies.find(c => c.id === valCompany)?.name || companyLabel}
                                                    </span>
                                                    <ChevronDown size={12} className="opacity-40 shrink-0" />
                                                </div>
                                            )}
                                        </td>
                                    )}

                                    {/* Selling Retail Price */}
                                    {isColVisible('price') && (
                                        <td 
                                            onClick={() => !isEditing('price') && handleCellClick(item.id, 'price', item)}
                                            className={getTdStyle('price', 'text-right font-mono font-bold text-primary')}
                                        >
                                            {isEditing('price') ? (
                                                <input
                                                    ref={inputRef as any}
                                                    type="number"
                                                    step="any"
                                                    value={cellValue}
                                                    onChange={(e) => setCellValue(e.target.value)}
                                                    onBlur={() => handleStageEdit(item, 'price')}
                                                    onKeyDown={(e) => handleKeyDown(e, item, 'price', index)}
                                                    className="w-full h-10 px-3 bg-transparent border-0 outline-none ring-0 shadow-none font-mono text-xs font-bold text-primary text-right"
                                                />
                                            ) : (
                                                <div className="w-full h-10 px-3 flex items-center justify-end gap-1.5 truncate">
                                                    {isCellStaged(item.id, 'price') && <span className="size-1.5 rounded-full bg-amber-400 shrink-0" title="Unsaved change" />}
                                                    <span>{Number(valPrice || 0).toLocaleString()}</span>
                                                </div>
                                            )}
                                        </td>
                                    )}

                                    {/* Wholesale Price */}
                                    {isColVisible('wholesalePrice') && (
                                        <td 
                                            onClick={() => !isEditing('wholesalePrice') && handleCellClick(item.id, 'wholesalePrice', item)}
                                            className={getTdStyle('wholesalePrice', 'text-right font-mono font-semibold text-blue-400')}
                                        >
                                            {isEditing('wholesalePrice') ? (
                                                <input
                                                    ref={inputRef as any}
                                                    type="number"
                                                    step="any"
                                                    value={cellValue}
                                                    onChange={(e) => setCellValue(e.target.value)}
                                                    onBlur={() => handleStageEdit(item, 'wholesalePrice')}
                                                    onKeyDown={(e) => handleKeyDown(e, item, 'wholesalePrice', index)}
                                                    className="w-full h-10 px-3 bg-transparent border-0 outline-none ring-0 shadow-none font-mono text-xs font-bold text-blue-400 text-right"
                                                />
                                            ) : (
                                                <div className="w-full h-10 px-3 flex items-center justify-end gap-1.5 truncate">
                                                    {isCellStaged(item.id, 'wholesalePrice') && <span className="size-1.5 rounded-full bg-amber-400 shrink-0" title="Unsaved change" />}
                                                    <span>{Number(valWholesalePrice || 0).toLocaleString()}</span>
                                                </div>
                                            )}
                                        </td>
                                    )}

                                    {/* Company Price */}
                                    {isColVisible('companyPrice') && (
                                        <td 
                                            onClick={() => !isEditing('companyPrice') && handleCellClick(item.id, 'companyPrice', item)}
                                            className={getTdStyle('companyPrice', 'text-right font-mono font-semibold text-emerald-400')}
                                        >
                                            {isEditing('companyPrice') ? (
                                                <input
                                                    ref={inputRef as any}
                                                    type="number"
                                                    step="any"
                                                    value={cellValue}
                                                    onChange={(e) => setCellValue(e.target.value)}
                                                    onBlur={() => handleStageEdit(item, 'companyPrice')}
                                                    onKeyDown={(e) => handleKeyDown(e, item, 'companyPrice', index)}
                                                    className="w-full h-10 px-3 bg-transparent border-0 outline-none ring-0 shadow-none font-mono text-xs font-bold text-emerald-400 text-right"
                                                />
                                            ) : (
                                                <div className="w-full h-10 px-3 flex items-center justify-end gap-1.5 truncate">
                                                    {isCellStaged(item.id, 'companyPrice') && <span className="size-1.5 rounded-full bg-amber-400 shrink-0" title="Unsaved change" />}
                                                    <span>{Number(valCompanyPrice || 0).toLocaleString()}</span>
                                                </div>
                                            )}
                                        </td>
                                    )}

                                    {/* Cost Price */}
                                    {isColVisible('costPrice') && (
                                        <td 
                                            onClick={() => !isEditing('costPrice') && handleCellClick(item.id, 'costPrice', item)}
                                            className={getTdStyle('costPrice', 'text-right font-mono text-text-muted')}
                                        >
                                            {isEditing('costPrice') ? (
                                                <input
                                                    ref={inputRef as any}
                                                    type="number"
                                                    step="any"
                                                    value={cellValue}
                                                    onChange={(e) => setCellValue(e.target.value)}
                                                    onBlur={() => handleStageEdit(item, 'costPrice')}
                                                    onKeyDown={(e) => handleKeyDown(e, item, 'costPrice', index)}
                                                    className="w-full h-10 px-3 bg-transparent border-0 outline-none ring-0 shadow-none font-mono text-xs text-text-main text-right"
                                                />
                                            ) : (
                                                <div className="w-full h-10 px-3 flex items-center justify-end gap-1.5 truncate">
                                                    {isCellStaged(item.id, 'costPrice') && <span className="size-1.5 rounded-full bg-amber-400 shrink-0" title="Unsaved change" />}
                                                    <span>{Number(valCostPrice || 0).toLocaleString()}</span>
                                                </div>
                                            )}
                                        </td>
                                    )}

                                    {/* Stock */}
                                    {isColVisible('stock') && (
                                        <td 
                                            onClick={() => !isEditing('currentStock') && handleCellClick(item.id, 'currentStock', item)}
                                            className={getTdStyle('currentStock', 'text-center font-mono')}
                                        >
                                            {isEditing('currentStock') ? (
                                                <input
                                                    ref={inputRef as any}
                                                    type="number"
                                                    value={cellValue}
                                                    onChange={(e) => setCellValue(e.target.value)}
                                                    onBlur={() => handleStageEdit(item, 'currentStock')}
                                                    onKeyDown={(e) => handleKeyDown(e, item, 'currentStock', index)}
                                                    className="w-full h-10 px-3 bg-transparent border-0 outline-none ring-0 shadow-none font-mono text-xs text-text-main text-center font-bold"
                                                />
                                            ) : (
                                                <div className="w-full h-10 flex items-center justify-center">
                                                    <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${valStock > 5 ? 'bg-emerald-500/10 text-emerald-400' : valStock > 0 ? 'bg-amber-500/10 text-amber-400' : 'bg-red-500/10 text-red-400'}`}>
                                                        {valStock}
                                                    </span>
                                                </div>
                                            )}
                                        </td>
                                    )}

                                    {/* Discount Value */}
                                    {isColVisible('discountValue') && (
                                        <td 
                                            onClick={() => !isEditing('discountValue') && handleCellClick(item.id, 'discountValue', item)}
                                            className={getTdStyle('discountValue', 'text-right font-mono')}
                                        >
                                            {isEditing('discountValue') ? (
                                                <input
                                                    ref={inputRef as any}
                                                    type="number"
                                                    step="any"
                                                    value={cellValue}
                                                    onChange={(e) => setCellValue(e.target.value)}
                                                    onBlur={() => handleStageEdit(item, 'discountValue')}
                                                    onKeyDown={(e) => handleKeyDown(e, item, 'discountValue', index)}
                                                    className="w-full h-10 px-3 bg-transparent border-0 outline-none ring-0 shadow-none font-mono text-xs text-text-main text-right"
                                                />
                                            ) : (
                                                <div className="w-full h-10 px-3 flex items-center justify-end gap-1.5 truncate">
                                                    {isCellStaged(item.id, 'discountValue') && <span className="size-1.5 rounded-full bg-amber-400 shrink-0" title="Unsaved change" />}
                                                    <span>{valDiscountValue || 0}</span>
                                                </div>
                                            )}
                                        </td>
                                    )}

                                    {/* Discount Type Selector */}
                                    {isColVisible('discountType') && (
                                        <td 
                                            onClick={() => !isEditing('discountType') && handleCellClick(item.id, 'discountType', item)}
                                            className={getTdStyle('discountType', 'text-center font-mono')}
                                        >
                                            {isEditing('discountType') ? (
                                                <select
                                                    ref={inputRef as any}
                                                    value={cellValue}
                                                    onChange={(e) => {
                                                        setCellValue(e.target.value);
                                                        handleStageEdit(item, 'discountType', e.target.value);
                                                    }}
                                                    onBlur={() => handleStageEdit(item, 'discountType')}
                                                    onKeyDown={(e) => handleKeyDown(e, item, 'discountType', index)}
                                                    className="w-full h-10 px-2 bg-surface-lighter border-0 outline-none ring-0 shadow-none text-xs text-text-main cursor-pointer text-center font-bold"
                                                >
                                                    <option value="percentage">% Percentage</option>
                                                    <option value="fixed">Fixed Amount</option>
                                                </select>
                                            ) : (
                                                <div className="w-full h-10 flex items-center justify-center">
                                                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-primary/10 text-primary border border-primary/20">
                                                        {valDiscountType === 'fixed' ? 'Fixed Amount' : '% Percent'}
                                                    </span>
                                                </div>
                                            )}
                                        </td>
                                    )}

                                    {/* Models */}
                                    {isColVisible('models') && (
                                        <td 
                                            onClick={() => !isEditing('models') && handleCellClick(item.id, 'models', item)}
                                            className={getTdStyle('models', 'font-mono text-[11px]')}
                                        >
                                            {isEditing('models') ? (
                                                <input
                                                    ref={inputRef as any}
                                                    type="text"
                                                    value={cellValue}
                                                    placeholder="Model1, Model2"
                                                    onChange={(e) => setCellValue(e.target.value)}
                                                    onBlur={() => handleStageEdit(item, 'models')}
                                                    onKeyDown={(e) => handleKeyDown(e, item, 'models', index)}
                                                    className="w-full h-10 px-3 bg-transparent border-0 outline-none ring-0 shadow-none font-mono text-[11px] text-text-main"
                                                />
                                            ) : (
                                                <div className="w-full h-10 px-3 flex items-center justify-between text-text-muted truncate">
                                                    <span className="truncate">{valModels || <span className="text-text-muted/30 italic">None</span>}</span>
                                                </div>
                                            )}
                                        </td>
                                    )}

                                    {/* Formulas */}
                                    {isColVisible('formulas') && (
                                        <td 
                                            onClick={() => !isEditing('formulas') && handleCellClick(item.id, 'formulas', item)}
                                            className={getTdStyle('formulas', 'font-mono text-[11px]')}
                                        >
                                            {isEditing('formulas') ? (
                                                <input
                                                    ref={inputRef as any}
                                                    type="text"
                                                    value={cellValue}
                                                    placeholder="Form1, Form2"
                                                    onChange={(e) => setCellValue(e.target.value)}
                                                    onBlur={() => handleStageEdit(item, 'formulas')}
                                                    onKeyDown={(e) => handleKeyDown(e, item, 'formulas', index)}
                                                    className="w-full h-10 px-3 bg-transparent border-0 outline-none ring-0 shadow-none font-mono text-[11px] text-text-main"
                                                />
                                            ) : (
                                                <div className="w-full h-10 px-3 flex items-center justify-between text-text-muted truncate">
                                                    <span className="truncate">{valFormulas || <span className="text-text-muted/30 italic">None</span>}</span>
                                                </div>
                                            )}
                                        </td>
                                    )}

                                    {/* Batches */}
                                    {isColVisible('batches') && (
                                        <td 
                                            onClick={() => !isEditing('batches') && handleCellClick(item.id, 'batches', item)}
                                            className={getTdStyle('batches', 'font-mono text-[11px]')}
                                        >
                                            {isEditing('batches') ? (
                                                <input
                                                    ref={inputRef as any}
                                                    type="text"
                                                    value={cellValue}
                                                    placeholder="Batch1, Batch2"
                                                    onChange={(e) => setCellValue(e.target.value)}
                                                    onBlur={() => handleStageEdit(item, 'batches')}
                                                    onKeyDown={(e) => handleKeyDown(e, item, 'batches', index)}
                                                    className="w-full h-10 px-3 bg-transparent border-0 outline-none ring-0 shadow-none font-mono text-[11px] text-text-main"
                                                />
                                            ) : (
                                                <div className="w-full h-10 px-3 flex items-center justify-between text-text-muted truncate">
                                                    <span className="truncate">{valBatches || <span className="text-text-muted/30 italic">None</span>}</span>
                                                </div>
                                            )}
                                        </td>
                                    )}

                                    {/* Status */}
                                    {isColVisible('status') && (
                                        <td className="p-0 text-center border-r border-border-subtle/30 h-10">
                                            <button
                                                type="button"
                                                onClick={() => onToggleStatus(item.id, item.isAvailable)}
                                                className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${item.isAvailable ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30' : 'bg-red-500/15 text-red-400 border border-red-500/30'}`}
                                            >
                                                {item.isAvailable ? 'Available' : 'Disabled'}
                                            </button>
                                        </td>
                                    )}

                                    {/* Actions */}
                                    <td className="p-0 text-center h-10">
                                        <div className="w-full h-full flex items-center justify-center gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => onEditFull(item)}
                                                className="p-1 rounded-lg bg-surface-lighter hover:bg-primary/20 text-text-muted hover:text-primary transition-colors cursor-pointer"
                                                title="Full Edit Modal"
                                            >
                                                <Edit3 size={13} />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => onDelete(item.id)}
                                                className="p-1 rounded-lg bg-surface-lighter hover:bg-red-500/20 text-text-muted hover:text-red-400 transition-colors cursor-pointer"
                                                title="Delete Item"
                                            >
                                                <Trash2 size={13} />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>

            {/* Load More Pagination Section */}
            {hasMore && onLoadMore && (
                <div className="p-4 bg-surface-lighter/60 border-t border-border-subtle flex justify-center">
                    <button
                        type="button"
                        onClick={onLoadMore}
                        className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-primary text-black text-[10px] font-black uppercase tracking-widest hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer shadow-lg shadow-primary/20"
                    >
                        <Plus size={14} />
                        Load More Items ({remainingCount} remaining)
                    </button>
                </div>
            )}
        </div>
    );
}

// Resizable Header Table Cell helper
function HeaderTh({ id, className = '', children, onResize }: { id: string; title?: string; className?: string; children: React.ReactNode; onResize?: (id: string, e: React.MouseEvent) => void }) {
    return (
        <th className={`py-3 px-3 relative border-r border-border-subtle/50 group/th ${className}`}>
            <div className="truncate">{children}</div>
            {onResize && (
                <div
                    onMouseDown={(e) => onResize(id, e)}
                    className="absolute right-0 top-0 bottom-0 w-2 cursor-col-resize hover:bg-primary/60 transition-colors z-20 opacity-0 group-hover/th:opacity-100"
                    title="Drag to resize column"
                />
            )}
        </th>
    );
}
