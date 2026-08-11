import { useState, useEffect, useRef } from 'react';
import { useMenuStore } from '../store/useMenuStore';
import { useConfig } from '../context/ConfigContext';
import { useAuth } from '../context/AuthContext';
import { createPortal } from 'react-dom';
import { 
    Search, Plus, Trash2, Printer, Settings2, Barcode as BarcodeIcon, 
    Store, Tag, HelpCircle, List, Save, RefreshCcw
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import JsBarcode from 'jsbarcode';
import { db } from '../firebase';
import { useNotificationStore } from '../store/useNotificationStore';
import { doc, setDoc, addDoc, collection } from 'firebase/firestore';
import { useLocalServerStore } from '../store/useLocalServerStore';
import { isTauriEnvironment } from '../utils/tauriUtils';

// Barcode rendering sub-component
interface BarcodeProps {
    value: string;
    width?: number;
    height?: number;
    fontSize?: number;
    displayValue?: boolean;
}

function BarcodeImage({ value, width = 1.5, height = 40, fontSize = 10, displayValue = true }: BarcodeProps) {
    const elementRef = useRef<SVGSVGElement>(null);

    useEffect(() => {
        if (elementRef.current && value) {
            try {
                JsBarcode(elementRef.current, value, {
                    format: "CODE128",
                    width,
                    height,
                    displayValue,
                    fontSize,
                    margin: 0,
                    background: "#ffffff",
                    lineColor: "#000000"
                });
                
                // Enforce responsive sizing to prevent SVG overflow
                if (elementRef.current) {
                    elementRef.current.style.maxWidth = '100%';
                    elementRef.current.style.height = 'auto';
                    elementRef.current.style.display = 'block';
                }
            } catch (err) {
                console.warn("JsBarcode error (likely empty/invalid barcode):", err);
            }
        }
    }, [value, width, height, fontSize, displayValue]);

    return <svg ref={elementRef} className="mx-auto" style={{ maxWidth: '100%', height: 'auto' }} />;
}

interface QueuedItem {
    id: string; // unique queue row ID (item.id + variant.id)
    productId: string;
    productTitle: string;
    variantId?: string;
    variantLabel?: string;
    price: number;
    barcode: string;
    quantity: number;
}

export default function BarcodePrinter() {
    const navigate = useNavigate();
    const { activeBranchId, businessId, isFirebaseLegacy } = useAuth();
    const { branding, settings, receiptSettings } = useConfig();
    const { products: menuItems, sync: syncMenu } = useMenuStore();

    // Ensure menu is synced
    useEffect(() => {
        syncMenu('barcode-printer-page', activeBranchId, businessId, isFirebaseLegacy);
    }, [activeBranchId, businessId, isFirebaseLegacy]);

    // Search and Queue state
    const [searchQuery, setSearchQuery] = useState('');
    const [printQueue, setPrintQueue] = useState<QueuedItem[]>([]);
    
    // Print configuration and persistence status
    const [isSaving, setIsSaving] = useState(false);
    const [hasChanges, setHasChanges] = useState(false);

    const [shopName, setShopName] = useState(settings?.restaurantName || branding?.restaurantName || 'My Store');
    const [showShopName, setShowShopName] = useState(true);
    const [showPrice, setShowPrice] = useState(true);
    const [showProductTitle] = useState(true);
    const [showVariantLabel, setShowVariantLabel] = useState(true);
    const [labelSize, setLabelSize] = useState<'compact' | 'standard'>('standard'); // compact: 50x25mm, standard: 57x32mm
    const [rollLayout, setRollLayout] = useState<'1-across' | '3-across'>('3-across'); // 3-across by default for Baba Fareed multi-column labels
    const [isPrinting, setIsPrinting] = useState(false);

    // Keyboard navigation and scanner states
    const [lastActiveQueueId, setLastActiveQueueId] = useState<string | null>(null);
    const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
    const searchInputRef = useRef<HTMLInputElement>(null);

    // Global keyboard shortcut: Ctrl + ArrowRight to increase, Ctrl + ArrowLeft to decrease quantity of active label
    useEffect(() => {
        const handleGlobalKeyDown = (e: KeyboardEvent) => {
            if (e.ctrlKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
                e.preventDefault();
                if (!lastActiveQueueId) return;
                const delta = e.key === 'ArrowRight' ? 1 : -1;
                updateQuantity(lastActiveQueueId, delta);
            }
        };

        window.addEventListener('keydown', handleGlobalKeyDown);
        return () => window.removeEventListener('keydown', handleGlobalKeyDown);
    }, [lastActiveQueueId, printQueue]);

    // Auto-focus search input on page load
    useEffect(() => {
        if (searchInputRef.current) {
            searchInputRef.current.focus();
        }
    }, []);

    // Currency and Alignments configuration with persistent localStorage settings
    const [showCurrency, setShowCurrency] = useState<boolean>(true);
    const [currencySymbol, setCurrencySymbol] = useState<string>('Rs.');
    const [footerLayout, setFooterLayout] = useState<'side-by-side' | 'stacked-center' | 'stacked-left'>('side-by-side');

    useEffect(() => {
        localStorage.setItem('hafizsons_barcode_show_currency', String(showCurrency));
    }, [showCurrency]);

    useEffect(() => {
        localStorage.setItem('hafizsons_barcode_currency_symbol', currencySymbol);
    }, [currencySymbol]);

    useEffect(() => {
        localStorage.setItem('hafizsons_barcode_footer_layout', footerLayout);
    }, [footerLayout]);

    // Calibration settings interface
    interface PrintSettings {
        labelWidth: number;
        labelHeight: number;
        columnGap: number;
        leftMargin: number;
        rightMargin: number;
        topMargin: number;
        bottomMargin: number;
        barcodeHeight: number;
        barcodeWidth: number;
        fontSize: number;
        shopFontSize: number;
        footerFontSize: number;
        priceFontSize: number;
    }

    const PRESETS: Record<string, PrintSettings> = {
        '3-across-standard': {
            labelWidth: 32,
            labelHeight: 32,
            columnGap: 2.5,
            leftMargin: 1.5,
            rightMargin: 1.5,
            topMargin: 1.0,
            bottomMargin: 1.0,
            barcodeHeight: 18,
            barcodeWidth: 0.8,
            fontSize: 7,
            shopFontSize: 6.5,
            footerFontSize: 6.5,
            priceFontSize: 7.5
        },
        '3-across-compact': {
            labelWidth: 32,
            labelHeight: 25,
            columnGap: 2.5,
            leftMargin: 1.5,
            rightMargin: 1.5,
            topMargin: 1.0,
            bottomMargin: 1.0,
            barcodeHeight: 14,
            barcodeWidth: 0.8,
            fontSize: 6,
            shopFontSize: 6.0,
            footerFontSize: 6.0,
            priceFontSize: 7.0
        },
        '1-across-standard': {
            labelWidth: 57,
            labelHeight: 32,
            columnGap: 0,
            leftMargin: 2.0,
            rightMargin: 2.0,
            topMargin: 2.0,
            bottomMargin: 2.0,
            barcodeHeight: 22,
            barcodeWidth: 1.3,
            fontSize: 8,
            shopFontSize: 8.0,
            footerFontSize: 8.0,
            priceFontSize: 9.0
        },
        '1-across-compact': {
            labelWidth: 50,
            labelHeight: 25,
            columnGap: 0,
            leftMargin: 2.0,
            rightMargin: 2.0,
            topMargin: 2.0,
            bottomMargin: 2.0,
            barcodeHeight: 16,
            barcodeWidth: 1.1,
            fontSize: 7,
            shopFontSize: 7.0,
            footerFontSize: 7.0,
            priceFontSize: 8.0
        }
    };

    // Load saved custom profiles from localStorage
    const [savedProfiles, setSavedProfiles] = useState<Record<string, PrintSettings>>(() => {
        const saved = localStorage.getItem('hafizsons_barcode_print_profiles');
        if (saved) {
            try {
                return JSON.parse(saved);
            } catch (e) {
                console.error("Error loading barcode profiles:", e);
            }
        }
        return {};
    });

    const activePresetKey = `${rollLayout}-${labelSize}`;
    const activeSettings = savedProfiles[activePresetKey] || PRESETS[activePresetKey] || PRESETS['3-across-standard'];

    const updateActiveSetting = (key: keyof PrintSettings, value: number) => {
        setSavedProfiles(prev => {
            const updated = {
                ...prev,
                [activePresetKey]: {
                    ...(prev[activePresetKey] || PRESETS[activePresetKey]),
                    [key]: value
                }
            };
            localStorage.setItem('hafizsons_barcode_print_profiles', JSON.stringify(updated));
            return updated;
        });
        setHasChanges(true);
    };

    const resetActiveProfile = () => {
        setSavedProfiles(prev => {
            const updated = { ...prev };
            delete updated[activePresetKey];
            localStorage.setItem('hafizsons_barcode_print_profiles', JSON.stringify(updated));
            return updated;
        });
        setHasChanges(true);
    };

    // Initialize configuration from DB receiptSettings.barcode (or localStorage fallback)
    useEffect(() => {
        if (receiptSettings?.barcode) {
            const bc = receiptSettings.barcode;
            if (bc.shopName !== undefined) setShopName(bc.shopName);
            if (bc.showShopName !== undefined) setShowShopName(bc.showShopName);
            if (bc.showPrice !== undefined) setShowPrice(bc.showPrice);
            if (bc.showVariantLabel !== undefined) setShowVariantLabel(bc.showVariantLabel);
            if (bc.labelSize !== undefined) setLabelSize(bc.labelSize);
            if (bc.rollLayout !== undefined) setRollLayout(bc.rollLayout);
            if (bc.showCurrency !== undefined) setShowCurrency(bc.showCurrency);
            if (bc.currencySymbol !== undefined) setCurrencySymbol(bc.currencySymbol);
            if (bc.footerLayout !== undefined) setFooterLayout(bc.footerLayout);
            if (bc.savedProfiles !== undefined) setSavedProfiles(bc.savedProfiles);
        } else {
            // Local fallback
            const savedCurrency = localStorage.getItem('hafizsons_barcode_show_currency');
            if (savedCurrency !== null) setShowCurrency(savedCurrency !== 'false');

            const savedSymbol = localStorage.getItem('hafizsons_barcode_currency_symbol');
            if (savedSymbol) setCurrencySymbol(savedSymbol);

            const savedLayout = localStorage.getItem('hafizsons_barcode_footer_layout');
            if (savedLayout) setFooterLayout(savedLayout as any);

            const savedProfilesLocal = localStorage.getItem('hafizsons_barcode_print_profiles');
            if (savedProfilesLocal) {
                try {
                    setSavedProfiles(JSON.parse(savedProfilesLocal));
                } catch (e) {
                    console.error("Error loading local barcode print profiles:", e);
                }
            }

            if (settings?.restaurantName || branding?.restaurantName) {
                setShopName(settings?.restaurantName || branding?.restaurantName || 'My Store');
            }
        }
    }, [receiptSettings, settings, branding]);

    const handleSaveSettings = async () => {
        setIsSaving(true);
        try {
            const barcodePayload = {
                shopName,
                showShopName,
                showPrice,
                showVariantLabel,
                labelSize,
                rollLayout,
                showCurrency,
                currencySymbol,
                footerLayout,
                savedProfiles
            };

            const payload = {
                ...receiptSettings,
                barcode: barcodePayload,
                businessId: businessId || null,
                updatedAt: new Date().toISOString(),
            };

            const { isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled, isSqliteCloudSyncEnabled } = useLocalServerStore.getState();

            // --- Local SQLite Mode ---
            if (isSqliteLocalEnabled) {
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.initialize();

                const existingLocalId = (receiptSettings as any)?.id || (receiptSettings as any)?._id || 'default';
                const now = new Date().toISOString();
                const syncStatus = isSqliteCloudSyncEnabled ? 'pending' : 'synced';

                await sqliteService.run(
                    'INSERT INTO receiptsettings (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                    [existingLocalId, JSON.stringify(payload), now, syncStatus]
                );

                localStorage.setItem('receipt_settings', JSON.stringify(payload));
                setHasChanges(false);
                useNotificationStore.getState().addNotification({
                    title: 'Settings Saved',
                    message: 'Barcode settings saved successfully to Local SQLite database!',
                    type: 'success'
                });
                return;
            }

            // --- Local MongoDB Mode ---
            if (isMongoLocalEnabled) {
                const targetIp = (mongoIp === 'localhost' || mongoIp === '127.0.0.1' || !mongoIp) ? '127.0.0.1' : mongoIp;
                const existingLocalId = (receiptSettings as any)?.id || 'default';
                const { _id: _pId, _docId: _pDocId, __v: _pV, ...cleanPayload } = payload as any;

                const isTauri = isTauriEnvironment();
                let saved = false;

                if (isTauri) {
                    try {
                        const { mongoService } = await import('../services/mongoService');
                        await mongoService.updateOne(
                            'receiptsettings',
                            { id: existingLocalId },
                            { ...cleanPayload, id: existingLocalId, isSynced: false },
                            true
                        );
                        saved = true;
                    } catch (tauriErr) {
                        console.warn('[BarcodePrinter] Native Tauri mongo save failed, falling back to HTTP API:', tauriErr);
                    }
                }

                if (!saved) {
                    const res = await Promise.race([
                        fetch(`http://${targetIp}:3001/api/receipt_settings/${existingLocalId}`, {
                            method: 'PUT',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ ...cleanPayload, id: existingLocalId }),
                        }),
                        new Promise<Response>((_, reject) => setTimeout(() => reject(new Error('TIMEOUT')), 5000))
                    ]);

                    if (!res.ok) {
                        throw new Error(`Local server responded with ${res.status}`);
                    }
                }

                localStorage.setItem('receipt_settings', JSON.stringify(payload));
                setHasChanges(false);
                useNotificationStore.getState().addNotification({
                    title: 'Settings Saved',
                    message: 'Barcode settings saved successfully to Local MongoDB!',
                    type: 'success'
                });
                return;
            }

            // --- Firestore Mode ---
            const existingDocId = (receiptSettings as any)?._docId;
            if (existingDocId) {
                await setDoc(doc(db, 'receiptSettings', existingDocId), payload, { merge: true });
            } else {
                await addDoc(collection(db, 'receiptSettings'), {
                    ...payload,
                    createdAt: new Date().toISOString(),
                });
            }

            localStorage.setItem('receipt_settings', JSON.stringify(payload));
            setHasChanges(false);
            useNotificationStore.getState().addNotification({
                title: 'Settings Saved',
                message: 'Barcode settings saved successfully to Cloud Database!',
                type: 'success'
            });
        } catch (error: any) {
            console.error("Failed to save barcode settings:", error);
            useNotificationStore.getState().addNotification({
                title: 'Save Failed',
                message: 'Failed to save barcode settings. Please try again.',
                type: 'error'
            });
        } finally {
            setIsSaving(false);
        }
    };

    // Parse pre-queued item from query parameter
    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const productId = params.get('productId');
        if (productId && menuItems.length > 0) {
            const item = menuItems.find(p => p.id === productId);
            if (item) {
                // Add item (or its variants) to queue
                if (item.variants && item.variants.length > 0) {
                    const toAdd = item.variants.map((v: any) => ({
                        id: `${item.id}-${v.id}`,
                        productId: item.id,
                        productTitle: item.title,
                        variantId: v.id,
                        variantLabel: v.label,
                        price: v.price || 0,
                        barcode: v.barcode || '',
                        quantity: 1
                    })).filter((q: any) => q.barcode);
                    
                    if (toAdd.length > 0) {
                        setPrintQueue(prev => {
                            const filtered = prev.filter(p => !toAdd.some((a: any) => a.id === p.id));
                            return [...filtered, ...toAdd];
                        });
                    } else {
                        // fallback if variants have no barcodes
                        if (item.barcode) {
                            addToQueue(item);
                        }
                    }
                } else if (item.barcode) {
                    addToQueue(item);
                }
                // Clear query param to prevent re-adding on refresh
                navigate('/barcode-printer', { replace: true });
            }
        }
    }, [menuItems]);

    // Dynamically inject printing CSS into document head prior to triggering window.print()
    useEffect(() => {
        if (isPrinting) {
            const existing = document.getElementById('barcode-print-styles');
            if (existing) existing.remove();

            const style = document.createElement('style');
            style.id = 'barcode-print-styles';

            const totalHeight = activeSettings.labelHeight;
            const totalWidth = rollLayout === '3-across'
                ? (activeSettings.leftMargin + (activeSettings.labelWidth * 3) + (activeSettings.columnGap * 2) + activeSettings.rightMargin)
                : (activeSettings.leftMargin + activeSettings.labelWidth + activeSettings.rightMargin);

            style.innerHTML = `
                @media print {
                    @page {
                        size: ${totalWidth}mm ${totalHeight}mm;
                        margin: 0;
                    }
                    #root {
                        display: none !important;
                    }
                    * {
                        box-sizing: border-box !important;
                    }
                    body, html {
                        width: ${totalWidth}mm !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        background: #ffffff !important;
                        overflow: visible !important;
                    }
                    .barcode-print-container {
                        display: block !important;
                        margin: 0 !important;
                        padding: 0 !important;
                    }
                }
            `;
            document.head.appendChild(style);
            
            return () => {
                const el = document.getElementById('barcode-print-styles');
                if (el) el.remove();
            };
        }
    }, [isPrinting, rollLayout, labelSize, activeSettings]);

    // Filter products
    const filteredProducts = searchQuery.trim() === '' 
        ? [] 
        : menuItems.filter(p => 
            p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
            (p.barcode && String(p.barcode).toLowerCase().includes(searchQuery.toLowerCase())) ||
            (p.barcodes && Array.isArray(p.barcodes) && p.barcodes.some((bc: string) => String(bc).toLowerCase().includes(searchQuery.toLowerCase()))) ||
            (p.variants && p.variants.some((v: any) => v.barcode && String(v.barcode).toLowerCase().includes(searchQuery.toLowerCase())))
          ).slice(0, 10);

    const addToQueue = (product: any, variant?: any, specificBarcode?: string) => {
        const barcode = variant 
            ? variant.barcode 
            : (specificBarcode || product.barcode || (product.barcodes && product.barcodes[0]) || '');

        const queueId = variant ? `${product.id}-${variant.id}` : `${product.id}-${barcode}`;
        const price = variant ? variant.price : product.price;
        const label = variant ? variant.label : undefined;

        if (!barcode) {
            useNotificationStore.getState().addNotification({
                title: 'No Barcode',
                message: 'This item/variant does not have a barcode. Please assign one in Menu management first.',
                type: 'warning'
            });
            return;
        }

        setLastActiveQueueId(queueId);

        setPrintQueue(prev => {
            const exists = prev.find(q => q.id === queueId);
            if (exists) {
                return prev.map(q => q.id === queueId ? { ...q, quantity: q.quantity + 1 } : q);
            }
            return [...prev, {
                id: queueId,
                productId: product.id,
                productTitle: product.title,
                variantId: variant?.id,
                variantLabel: label,
                price: price || 0,
                barcode: barcode,
                quantity: 1
            }];
        });
    };

    // Construct flat list of selectable search results for clean arrow key navigation
    const selectableSearchResults: Array<{ product: any; variant?: any; key: string; label: string; price: number; barcode?: string }> = [];
    filteredProducts.forEach(product => {
        if (product.variants && product.variants.length > 0) {
            product.variants.forEach((v: any) => {
                if (v.barcode) {
                    selectableSearchResults.push({
                        product,
                        variant: v,
                        key: `${product.id}-${v.id}`,
                        label: `${product.title} (${v.label})`,
                        price: v.price || 0,
                        barcode: v.barcode
                    });
                }
            });
        } else {
            if (product.barcode) {
                selectableSearchResults.push({
                    product,
                    key: `${product.id}-primary`,
                    label: product.title,
                    price: product.price || 0,
                    barcode: product.barcode
                });
            }
            if (product.barcodes && Array.isArray(product.barcodes)) {
                product.barcodes.forEach((bc: string) => {
                    selectableSearchResults.push({
                        product,
                        key: `${product.id}-${bc}`,
                        label: `${product.title} (Barcode: ${bc})`,
                        price: product.price || 0,
                        barcode: bc
                    });
                });
            }
        }
    });

    useEffect(() => {
        setHighlightedIndex(selectableSearchResults.length > 0 ? 0 : -1);
    }, [searchQuery, filteredProducts.length]);

    const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setHighlightedIndex(prev => 
                selectableSearchResults.length > 0
                    ? (prev + 1) % selectableSearchResults.length
                    : -1
            );
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setHighlightedIndex(prev => 
                selectableSearchResults.length > 0
                    ? (prev - 1 + selectableSearchResults.length) % selectableSearchResults.length
                    : -1
            );
        } else if (e.key === 'Enter') {
            e.preventDefault();
            const query = searchQuery.trim();
            if (!query) return;

            // 1. Check for exact barcode match first (essential for fast barcode gun scanning)
            const exactMatch = menuItems.find(p => 
                (p.barcode && String(p.barcode) === query) ||
                (p.barcodes && Array.isArray(p.barcodes) && p.barcodes.some((bc: string) => String(bc) === query)) ||
                (p.variants && p.variants.some((v: any) => v.barcode && String(v.barcode) === query))
            );

            if (exactMatch) {
                if (exactMatch.variants && exactMatch.variants.length > 0) {
                    const matchedVariant = exactMatch.variants.find((v: any) => v.barcode && String(v.barcode) === query);
                    if (matchedVariant) {
                        addToQueue(exactMatch, matchedVariant);
                    } else {
                        const isMainBcMatched = (exactMatch.barcode && String(exactMatch.barcode) === query) ||
                            (exactMatch.barcodes && Array.isArray(exactMatch.barcodes) && exactMatch.barcodes.some((bc: string) => String(bc) === query));
                        if (isMainBcMatched) {
                            addToQueue(exactMatch, undefined, query);
                        } else {
                            addToQueue(exactMatch);
                        }
                    }
                } else {
                    addToQueue(exactMatch, undefined, query);
                }
                setSearchQuery('');
                return;
            }

            // 2. If no exact barcode match, select the highlighted item in dropdown list
            if (highlightedIndex >= 0 && highlightedIndex < selectableSearchResults.length) {
                const selection = selectableSearchResults[highlightedIndex];
                addToQueue(selection.product, selection.variant, selection.barcode);
                setSearchQuery('');
            }
        }
    };

    const updateQuantity = (id: string, delta: number) => {
        setPrintQueue(prev => prev.map(q => {
            if (q.id === id) {
                return { ...q, quantity: Math.max(1, q.quantity + delta) };
            }
            return q;
        }));
    };

    const removeFromQueue = (id: string) => {
        setPrintQueue(prev => prev.filter(q => q.id !== id));
    };

    const clearQueue = () => {
        setPrintQueue([]);
    };

    const handlePrint = async () => {
        if (printQueue.length === 0) return;
        
        setIsPrinting(true);

        // Allow DOM to render print portal
        await new Promise<void>(resolve => {
            setTimeout(() => {
                let isResolved = false;
                const cleanup = () => {
                    if (isResolved) return;
                    isResolved = true;
                    setTimeout(() => {
                        setIsPrinting(false);
                    }, 5000);
                    window.removeEventListener('afterprint', cleanup);
                    resolve();
                };

                window.addEventListener('afterprint', cleanup);
                window.print();
                setTimeout(cleanup, 4000);
            }, 500);
        });
    };

    // Build flat array of single label items to render for printing
    const labelItems = printQueue.flatMap(q => 
        Array.from({ length: q.quantity }, (_, idx) => ({
            ...q,
            uniqueIdx: `${q.id}-${idx}`
        }))
    );

    // Reusable, highly configurable footer area (Product Title + Price)
    const renderFooter = (item: QueuedItem, footerFontSize: number, priceFontSize: number) => {
        const currencyText = showCurrency ? `${currencySymbol}${item.price.toFixed(0)}` : item.price.toFixed(0);

        if (footerLayout === 'stacked-center') {
            return (
                <div className="w-full flex flex-col items-center justify-center min-w-0 leading-tight mt-0.5">
                    {showProductTitle && (
                        <div 
                            className="font-black uppercase truncate w-full text-center"
                            style={{ fontSize: `${footerFontSize}px`, color: '#000000' }}
                        >
                            {item.productTitle}
                            {showVariantLabel && item.variantLabel && (
                                <span 
                                    className="font-bold text-black block leading-none mt-0.5 truncate text-center"
                                    style={{ fontSize: `${footerFontSize - 1}px`, color: '#000000' }}
                                >
                                    {item.variantLabel}
                                </span>
                            )}
                        </div>
                    )}
                    {showPrice && (
                        <div 
                            className="font-extrabold text-center whitespace-nowrap w-full mt-0.5"
                            style={{ fontSize: `${priceFontSize}px`, color: '#000000' }}
                        >
                            {currencyText}
                        </div>
                    )}
                </div>
            );
        }

        if (footerLayout === 'stacked-left') {
            return (
                <div className="w-full flex flex-col items-start justify-center min-w-0 leading-tight mt-0.5 px-0.5">
                    {showProductTitle && (
                        <div 
                            className="font-black uppercase truncate w-full text-left"
                            style={{ fontSize: `${footerFontSize}px`, color: '#000000' }}
                        >
                            {item.productTitle}
                            {showVariantLabel && item.variantLabel && (
                                <span 
                                    className="font-bold text-black block leading-none mt-0.5 truncate text-left"
                                    style={{ fontSize: `${footerFontSize - 1}px`, color: '#000000' }}
                                >
                                    {item.variantLabel}
                                </span>
                            )}
                        </div>
                    )}
                    {showPrice && (
                        <div 
                            className="font-extrabold text-left whitespace-nowrap w-full mt-0.5"
                            style={{ fontSize: `${priceFontSize}px`, color: '#000000' }}
                        >
                            {currencyText}
                        </div>
                    )}
                </div>
            );
        }

        // Default 'side-by-side'
        return (
            <div className="w-full flex justify-between items-center px-1 shrink-0 mt-0.5 min-w-0 gap-0.5">
                {showProductTitle && (
                    <div 
                        className="font-black uppercase leading-tight text-left truncate flex-1 pr-1"
                        style={{ fontSize: `${footerFontSize}px`, color: '#000000' }}
                    >
                        {item.productTitle}
                        {showVariantLabel && item.variantLabel && (
                            <span 
                                className="font-bold text-black block leading-none mt-0.5 truncate text-left"
                                style={{ fontSize: `${footerFontSize - 1}px`, color: '#000000' }}
                            >
                                {item.variantLabel}
                            </span>
                        )}
                    </div>
                )}
                {showPrice && (
                    <div 
                        className="font-extrabold text-right whitespace-nowrap leading-none pl-0.5 shrink-0"
                        style={{ fontSize: `${priceFontSize}px`, color: '#000000' }}
                    >
                        {currencyText}
                    </div>
                )}
            </div>
        );
    };

    // Printable label element layout
    const renderLabelContent = (item: QueuedItem, _forceMini = false) => {
        // Use active settings for dimensions and padding
        return (
            <div 
                className="bg-white text-black font-sans flex flex-col justify-center items-center text-center overflow-hidden border border-gray-200 select-none shadow-sm rounded-md transition-shadow hover:shadow gap-0.5"
                style={{
                    width: `${activeSettings.labelWidth}mm`,
                    height: `${activeSettings.labelHeight}mm`,
                    paddingLeft: `${activeSettings.leftMargin}mm`,
                    paddingRight: `${activeSettings.rightMargin}mm`,
                    paddingTop: `${activeSettings.topMargin}mm`,
                    paddingBottom: `${activeSettings.bottomMargin}mm`,
                    boxSizing: 'border-box',
                    pageBreakInside: 'avoid'
                }}
            >
                {/* 1. Shop Header */}
                {showShopName && (
                    <div 
                        className="font-extrabold uppercase tracking-wider line-clamp-1 w-full"
                        style={{ fontSize: `${activeSettings.shopFontSize}px`, color: '#000000' }}
                    >
                        {shopName}
                    </div>
                )}

                {/* 2. Barcode Visual */}
                <div className="w-full flex justify-center items-center overflow-hidden py-0.5">
                    <BarcodeImage 
                        value={item.barcode} 
                        width={activeSettings.barcodeWidth} 
                        height={activeSettings.barcodeHeight} 
                        fontSize={activeSettings.fontSize} 
                        displayValue={true} 
                    />
                </div>

                {/* 3. Footer Area (Title + Price) */}
                {renderFooter(item, activeSettings.footerFontSize, activeSettings.priceFontSize)}
            </div>
        );
    };

    const chunkArray = (arr: any[], size: number) => {
        const chunks = [];
        for (let i = 0; i < arr.length; i += size) {
            chunks.push(arr.slice(i, i + size));
        }
        return chunks;
    };

    // Portal content rendered directly on document.body for browser printing
    const printPortalContent = (
        <div 
            className="print-only barcode-print-container"
            style={{
                width: '100%',
                backgroundColor: '#ffffff',
                margin: 0,
                padding: 0
            }}
        >
            {rollLayout === '3-across' ? (
                // 3-Across Grouped Layout
                chunkArray(labelItems, 3).map((row, rowIdx) => (
                    <div 
                        key={`row-${rowIdx}`}
                        className="bg-white flex items-center"
                        style={{
                            width: `${activeSettings.leftMargin + (activeSettings.labelWidth * 3) + (activeSettings.columnGap * 2) + activeSettings.rightMargin}mm`,
                            height: `${activeSettings.labelHeight}mm`,
                            pageBreakAfter: rowIdx === chunkArray(labelItems, 3).length - 1 ? 'avoid' : 'always',
                            pageBreakInside: 'avoid',
                            margin: 0,
                            paddingLeft: `${activeSettings.leftMargin}mm`,
                            paddingRight: `${activeSettings.rightMargin}mm`,
                            paddingTop: `${activeSettings.topMargin}mm`,
                            paddingBottom: `${activeSettings.bottomMargin}mm`,
                            display: 'flex',
                            flexDirection: 'row',
                            gap: `${activeSettings.columnGap}mm`,
                            boxSizing: 'border-box'
                        }}
                    >
                        {row.map(item => (
                            <div 
                                key={item.uniqueIdx}
                                style={{
                                    width: `${activeSettings.labelWidth}mm`,
                                    height: '100%',
                                    display: 'flex',
                                    justifyContent: 'center',
                                    alignItems: 'center',
                                    boxSizing: 'border-box'
                                }}
                            >
                                <div 
                                    className="bg-white text-black font-sans flex flex-col justify-center items-center text-center overflow-hidden"
                                    style={{
                                        width: '100%',
                                        height: '100%',
                                        boxSizing: 'border-box',
                                        padding: '1px',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        gap: '0.5px'
                                    } as any}
                                >
                                    {showShopName && (
                                        <div style={{ fontSize: `${activeSettings.shopFontSize}px`, fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.05em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', width: '100%', color: '#000000' }}>
                                            {shopName}
                                        </div>
                                    )}
                                    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', width: '100%', overflow: 'hidden' }}>
                                        <BarcodeImage 
                                            value={item.barcode} 
                                            width={activeSettings.barcodeWidth} 
                                            height={activeSettings.barcodeHeight} 
                                            fontSize={activeSettings.fontSize} 
                                            displayValue={true} 
                                        />
                                    </div>
                                    {renderFooter(item, activeSettings.footerFontSize, activeSettings.priceFontSize)}
                                </div>
                            </div>
                        ))}
                        {row.length < 3 && Array.from({ length: 3 - row.length }).map((_, idx) => (
                            <div key={`empty-${idx}`} style={{ width: `${activeSettings.labelWidth}mm`, height: '100%' }} />
                        ))}
                    </div>
                ))
            ) : (
                // 1-Across Layout
                labelItems.map((item, idx) => (
                    <div 
                        key={item.uniqueIdx} 
                        className="flex items-center justify-center bg-white"
                        style={{
                            width: `${activeSettings.leftMargin + activeSettings.labelWidth + activeSettings.rightMargin}mm`,
                            height: `${activeSettings.labelHeight}mm`,
                            pageBreakAfter: idx === labelItems.length - 1 ? 'avoid' : 'always',
                            pageBreakInside: 'avoid',
                            margin: 0,
                            paddingLeft: `${activeSettings.leftMargin}mm`,
                            paddingRight: `${activeSettings.rightMargin}mm`,
                            paddingTop: `${activeSettings.topMargin}mm`,
                            paddingBottom: `${activeSettings.bottomMargin}mm`,
                            boxSizing: 'border-box'
                        }}
                    >
                        <div 
                            className="bg-white text-black font-sans flex flex-col justify-center items-center text-center overflow-hidden"
                            style={{
                                width: '100%',
                                height: '100%',
                                boxSizing: 'border-box',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '1px'
                            }}
                        >
                            {showShopName && (
                                <div style={{ fontSize: `${activeSettings.shopFontSize}px`, fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.05em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', width: '100%', color: '#000000' }}>
                                    {shopName}
                                </div>
                            )}
                            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', width: '100%', overflow: 'hidden' }}>
                                <BarcodeImage 
                                    value={item.barcode} 
                                    width={activeSettings.barcodeWidth} 
                                    height={activeSettings.barcodeHeight} 
                                    fontSize={activeSettings.fontSize} 
                                    displayValue={true} 
                                />
                            </div>
                            {renderFooter(item, activeSettings.footerFontSize, activeSettings.priceFontSize)}
                        </div>
                    </div>
                ))
            )}
        </div>
    );

    return (
        <div className="space-y-6 md:space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 px-2 sm:px-4 md:px-0 w-full overflow-hidden min-w-0">
            {/* Header section */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-surface border border-border-subtle p-6 rounded-[2rem] shadow-xl">
                <div className="flex items-center gap-3.5">
                    <div className="size-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                        <BarcodeIcon className="w-6 h-6" />
                    </div>
                    <div>
                        <h1 className="text-xl md:text-2xl font-black text-text-main uppercase tracking-widest leading-none">Barcode Printer</h1>
                        <p className="text-[10px] text-text-muted font-bold uppercase tracking-widest mt-1">Design & queue barcodes for thermal label printers</p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    {hasChanges && (
                        <span className="text-[10px] font-black text-orange-500 uppercase tracking-widest animate-pulse mr-2 font-mono">
                            Unsaved Settings
                        </span>
                    )}
                    <button
                        onClick={handleSaveSettings}
                        disabled={isSaving}
                        className={`px-5 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer flex items-center gap-1.5 active:scale-95 border ${
                            hasChanges
                                ? 'bg-primary border-primary text-black hover:scale-[1.02] shadow-lg shadow-primary/20 shadow-primary/25'
                                : 'bg-surface border-border-subtle text-text-muted hover:border-primary/20 hover:text-primary'
                        }`}
                    >
                        {isSaving ? <RefreshCcw size={12} className="animate-spin" /> : <Save size={12} />}
                        {isSaving ? 'Saving...' : 'Save Settings'}
                    </button>
                    <button
                        onClick={handlePrint}
                        disabled={printQueue.length === 0}
                        className="px-6 py-2.5 rounded-xl bg-primary text-black text-[10px] font-black uppercase tracking-widest hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-primary/25"
                    >
                        <Printer size={12} />
                        Print Labels ({labelItems.length})
                    </button>
                </div>
            </div>

            {/* Main content grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 md:gap-8 items-start">
                
                {/* Left side: Queue & Search (col 7) */}
                <div className="lg:col-span-7 space-y-6">
                    {/* Add products panel */}
                    <div className="bg-surface border border-border-subtle rounded-[2rem] p-6 shadow-xl space-y-4">
                        <h2 className="text-xs md:text-sm font-black text-text-main uppercase tracking-widest flex items-center gap-2">
                            <Plus size={14} className="text-primary" />
                            Search & Add Products
                        </h2>
                        
                        <div className="relative">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
                            <input 
                                ref={searchInputRef}
                                type="text"
                                placeholder="Type product name or scan barcode to add..."
                                className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-3 pl-12 pr-4 text-text-main text-sm focus:ring-1 focus:ring-primary outline-none"
                                value={searchQuery}
                                onChange={e => setSearchQuery(e.target.value)}
                                onKeyDown={handleSearchKeyDown}
                            />
                        </div>

                        {/* Search Results list */}
                        {searchQuery.trim() !== '' && (
                            <div className="border border-border-subtle rounded-2xl overflow-hidden divide-y divide-border-subtle bg-surface shadow-2xl animate-in fade-in slide-in-from-top-2 duration-200 max-h-80 overflow-y-auto">
                                {selectableSearchResults.length === 0 ? (
                                    <div className="p-4 text-center text-xs text-text-muted uppercase font-bold tracking-widest">
                                        No items with barcodes matched.
                                    </div>
                                ) : (
                                    selectableSearchResults.map((selection, idx) => {
                                        const isHighlighted = idx === highlightedIndex;
                                        return (
                                            <div 
                                                key={selection.key} 
                                                onClick={() => {
                                                    addToQueue(selection.product, selection.variant);
                                                    setSearchQuery('');
                                                }}
                                                className={`p-3.5 transition-colors cursor-pointer flex justify-between items-center ${
                                                    isHighlighted ? 'bg-primary/20 border-l-4 border-primary' : 'hover:bg-surface-lighter'
                                                }`}
                                            >
                                                <div>
                                                    <span className="text-[11px] font-black text-text-main uppercase tracking-tight block">
                                                        {selection.label}
                                                    </span>
                                                    <span className="text-[9px] text-text-muted font-bold uppercase">
                                                        {selection.product.category} {selection.variant?.barcode ? `| Barcode: ${selection.variant.barcode}` : selection.product.barcode ? `| Barcode: ${selection.product.barcode}` : ''}
                                                    </span>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <span className="text-[10px] font-black text-primary bg-primary/10 px-2.5 py-1 rounded-lg border border-primary/20">
                                                        Rs.{selection.price}
                                                    </span>
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        )}
                    </div>

                    {/* Print Queue list */}
                    <div className="bg-surface border border-border-subtle rounded-[2rem] p-6 shadow-xl space-y-4">
                        <div className="flex justify-between items-center">
                            <h2 className="text-xs md:text-sm font-black text-text-main uppercase tracking-widest flex items-center gap-2">
                                <List size={14} className="text-primary" />
                                Active Printing Queue ({printQueue.length})
                            </h2>
                            {printQueue.length > 0 && (
                                <button
                                    onClick={clearQueue}
                                    className="text-[9px] font-black uppercase text-red-500 hover:underline flex items-center gap-1 cursor-pointer"
                                >
                                    <Trash2 size={10} /> Clear Queue
                                </button>
                            )}
                        </div>

                        {printQueue.length === 0 ? (
                            <div className="py-16 text-center border-2 border-dashed border-border-subtle rounded-2xl space-y-3">
                                <BarcodeIcon className="w-10 h-10 text-text-muted/30 mx-auto animate-pulse" />
                                <div className="text-center">
                                    <p className="text-[10px] text-text-muted font-extrabold uppercase tracking-widest">Your printing queue is empty.</p>
                                    <p className="text-[9px] text-text-muted/60 mt-1 font-bold uppercase tracking-wider">Search for products above to add labels to print.</p>
                                </div>
                            </div>
                        ) : (
                            <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1 thin-scrollbar">
                                {printQueue.map((item) => {
                                    const isActive = item.id === lastActiveQueueId;
                                    return (
                                        <div 
                                            key={item.id} 
                                            onClick={() => setLastActiveQueueId(item.id)}
                                            className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-surface-lighter border rounded-2xl transition-all shadow-sm cursor-pointer ${
                                                isActive ? 'border-primary ring-1 ring-primary/20 shadow-md' : 'border-border-subtle hover:border-primary/30'
                                            }`}
                                        >
                                        <div className="min-w-0 flex-1">
                                            <span className="text-[11px] font-black text-text-main uppercase tracking-tight block truncate">
                                                {item.productTitle}
                                            </span>
                                            <div className="flex items-center gap-2 mt-1">
                                                {item.variantLabel && (
                                                    <span className="px-1.5 py-0.5 rounded text-[8px] font-black bg-primary/10 text-primary border border-primary/20 uppercase tracking-tighter">
                                                        {item.variantLabel}
                                                    </span>
                                                )}
                                                <span className="text-[9px] font-mono text-text-muted bg-surface-light border border-border-subtle/50 px-1.5 py-0.5 rounded font-medium">
                                                    {item.barcode}
                                                </span>
                                                <span className="text-[9px] font-bold text-text-body">
                                                    Rs.{item.price}
                                                </span>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-4 shrink-0 justify-between sm:justify-start">
                                            {/* Quantity editor */}
                                            <div className="flex items-center bg-surface border border-border-subtle rounded-xl overflow-hidden shadow-inner h-9">
                                                <button
                                                    onClick={() => updateQuantity(item.id, -1)}
                                                    className="px-2.5 h-full text-text-muted hover:text-red-500 hover:bg-surface-lighter transition-all text-xs font-black cursor-pointer"
                                                >
                                                    -
                                                </button>
                                                <span className="w-10 text-center font-mono font-black text-xs text-text-main">
                                                    {item.quantity}
                                                </span>
                                                <button
                                                    onClick={() => updateQuantity(item.id, 1)}
                                                    className="px-2.5 h-full text-text-muted hover:text-primary hover:bg-surface-lighter transition-all text-xs font-black cursor-pointer"
                                                >
                                                    +
                                                </button>
                                            </div>
                                            
                                            {/* Delete button */}
                                            <button
                                                onClick={() => removeFromQueue(item.id)}
                                                className="size-9 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 hover:bg-red-500 hover:text-white transition-all flex items-center justify-center cursor-pointer shadow-sm"
                                                title="Delete"
                                            >
                                                <Trash2 size={14} />
                                            </button>
                                        </div>
                                    </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>

                {/* Right side: Options Panel & Preview (col 5) */}
                <div className="lg:col-span-5 space-y-6">
                    {/* Label Options */}
                    <div className="bg-surface border border-border-subtle rounded-[2rem] p-6 shadow-xl space-y-5">
                        <h2 className="text-xs md:text-sm font-black text-text-main uppercase tracking-widest flex items-center gap-2">
                            <Settings2 size={14} className="text-primary" />
                            Label Layout Config
                        </h2>

                        <div className="space-y-4">
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest ml-1">Shop Name Header</label>
                                <div className="relative">
                                    <Store className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
                                    <input 
                                        type="text"
                                        className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-2.5 pl-11 pr-4 text-text-main text-xs focus:ring-1 focus:ring-primary outline-none"
                                        value={shopName}
                                        onChange={e => {
                                            setShopName(e.target.value);
                                            setHasChanges(true);
                                        }}
                                        placeholder="Customize Shop Name"
                                    />
                                </div>
                            </div>

                             <div className="space-y-2">
                                <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest ml-1">Zebra Label Preset Size</label>
                                <select
                                    className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-2.5 px-4 text-text-main text-xs focus:ring-1 focus:ring-primary outline-none"
                                    value={labelSize}
                                    onChange={e => {
                                        setLabelSize(e.target.value as any);
                                        setHasChanges(true);
                                    }}
                                >
                                    <option value="standard">Standard Size: 2.25" x 1.25" (57mm x 32mm)</option>
                                    <option value="compact">Compact Size: 2.00" x 1.00" (50mm x 25mm)</option>
                                </select>
                            </div>

                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest ml-1">Roll Layout Type</label>
                                <select
                                    className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-2.5 px-4 text-text-main text-xs focus:ring-1 focus:ring-primary outline-none"
                                    value={rollLayout}
                                    onChange={e => {
                                        setRollLayout(e.target.value as any);
                                        setHasChanges(true);
                                    }}
                                >
                                    <option value="3-across">3-Across Roll (Triple Column - 100mm width)</option>
                                    <option value="1-across">1-Across Roll (Single Column - 50mm/57mm width)</option>
                                </select>
                            </div>

                            {/* Footer text alignment setting */}
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest ml-1">Footer Text Alignment</label>
                                <select
                                    className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-2.5 px-4 text-text-main text-xs focus:ring-1 focus:ring-primary outline-none"
                                    value={footerLayout}
                                    onChange={e => {
                                        setFooterLayout(e.target.value as any);
                                        setHasChanges(true);
                                    }}
                                >
                                    <option value="side-by-side">Side-by-Side (Name Left, Price Right)</option>
                                    <option value="stacked-center">Stacked & Centered</option>
                                    <option value="stacked-left">Stacked & Left-Aligned</option>
                                </select>
                            </div>

                            {/* Currency settings */}
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest ml-1">Show Currency</label>
                                    <select
                                        className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-2.5 px-4 text-text-main text-xs focus:ring-1 focus:ring-primary outline-none"
                                        value={showCurrency ? 'true' : 'false'}
                                        onChange={e => {
                                            setShowCurrency(e.target.value === 'true');
                                            setHasChanges(true);
                                        }}
                                    >
                                        <option value="true">Yes, Show Symbol</option>
                                        <option value="false">No Symbol (Price Only)</option>
                                    </select>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest ml-1">Currency Symbol</label>
                                    <input 
                                        type="text"
                                        className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-2.5 px-4 text-text-main text-xs focus:ring-1 focus:ring-primary outline-none"
                                        value={currencySymbol}
                                        onChange={e => {
                                            setCurrencySymbol(e.target.value);
                                            setHasChanges(true);
                                        }}
                                        placeholder="e.g. Rs., $, £"
                                        disabled={!showCurrency}
                                    />
                                </div>
                            </div>

                            {/* Toggles */}
                            <div className="space-y-2.5 bg-surface-lighter/50 p-4 rounded-2xl border border-border-subtle/50">
                                <div className="flex justify-between items-center">
                                    <span className="text-[9px] font-black text-text-body uppercase tracking-wider flex items-center gap-1.5"><Store size={10} className="text-primary" /> Show Shop Header</span>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input 
                                            type="checkbox" 
                                            className="sr-only peer" 
                                            checked={showShopName}
                                            onChange={e => {
                                                setShowShopName(e.target.checked);
                                                setHasChanges(true);
                                            }}
                                        />
                                        <div className="relative w-8 h-4.5 bg-border-subtle peer-focus:outline-none rounded-full peer peer-checked:bg-primary/20 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:size-3.5 after:bg-text-muted after:rounded-full after:transition-all peer-checked:after:translate-x-3.5 peer-checked:after:bg-primary"></div>
                                    </label>
                                </div>
                                <div className="flex justify-between items-center">
                                    <span className="text-[9px] font-black text-text-body uppercase tracking-wider flex items-center gap-1.5"><Tag size={10} className="text-primary" /> Show Variant Name</span>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input 
                                            type="checkbox" 
                                            className="sr-only peer" 
                                            checked={showVariantLabel}
                                            onChange={e => {
                                                setShowVariantLabel(e.target.checked);
                                                setHasChanges(true);
                                            }}
                                        />
                                        <div className="relative w-8 h-4.5 bg-border-subtle peer-focus:outline-none rounded-full peer peer-checked:bg-primary/20 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:size-3.5 after:bg-text-muted after:rounded-full after:transition-all peer-checked:after:translate-x-3.5 peer-checked:after:bg-primary"></div>
                                    </label>
                                </div>
                                <div className="flex justify-between items-center">
                                    <span className="text-[9px] font-black text-text-body uppercase tracking-wider flex items-center gap-1.5"><Store size={10} className="text-primary" /> Show Price</span>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input 
                                            type="checkbox" 
                                            className="sr-only peer" 
                                            checked={showPrice}
                                            onChange={e => {
                                                setShowPrice(e.target.checked);
                                                setHasChanges(true);
                                            }}
                                        />
                                        <div className="relative w-8 h-4.5 bg-border-subtle peer-focus:outline-none rounded-full peer peer-checked:bg-primary/20 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:size-3.5 after:bg-text-muted after:rounded-full after:transition-all peer-checked:after:translate-x-3.5 peer-checked:after:bg-primary"></div>
                                    </label>
                                </div>
                            </div>

                            {/* Calibration details accordion */}
                            <details className="group border border-border-subtle rounded-2xl bg-surface-lighter/30 overflow-hidden">
                                <summary className="flex justify-between items-center p-4 text-[10px] font-black uppercase tracking-widest cursor-pointer list-none select-none hover:bg-surface-lighter/50 transition-colors">
                                    <div className="flex items-center gap-2">
                                        <Settings2 size={12} className="text-primary" />
                                        Print Alignment Calibration
                                    </div>
                                    <span className="transition-transform group-open:rotate-180">▼</span>
                                </summary>
                                <div className="p-4 border-t border-border-subtle space-y-4 text-xs">
                                    <div className="flex justify-between items-center">
                                        <span className="text-[9px] font-bold text-text-muted uppercase tracking-wider">Calibration Presets</span>
                                        <button
                                            type="button"
                                            onClick={resetActiveProfile}
                                            className="text-[8px] font-black uppercase text-primary hover:underline cursor-pointer"
                                        >
                                            Reset Profile
                                        </button>
                                    </div>

                                    {/* Grid of Sliders */}
                                    <div className="grid grid-cols-2 gap-4">
                                        {/* Label Height */}
                                        <div className="space-y-1">
                                            <div className="flex justify-between text-[9px] font-bold text-text-body uppercase">
                                                <span>Label Height</span>
                                                <span className="font-mono">{activeSettings.labelHeight}mm</span>
                                            </div>
                                            <input 
                                                type="range" min="15" max="50" step="0.5"
                                                className="w-full accent-primary bg-surface-lighter rounded-lg appearance-none h-1 cursor-pointer"
                                                value={activeSettings.labelHeight}
                                                onChange={e => updateActiveSetting('labelHeight', parseFloat(e.target.value))}
                                            />
                                        </div>

                                        {/* Label Width */}
                                        <div className="space-y-1">
                                            <div className="flex justify-between text-[9px] font-bold text-text-body uppercase">
                                                <span>Label Width</span>
                                                <span className="font-mono">{activeSettings.labelWidth}mm</span>
                                            </div>
                                            <input 
                                                type="range" min="20" max="80" step="0.5"
                                                className="w-full accent-primary bg-surface-lighter rounded-lg appearance-none h-1 cursor-pointer"
                                                value={activeSettings.labelWidth}
                                                onChange={e => updateActiveSetting('labelWidth', parseFloat(e.target.value))}
                                            />
                                        </div>

                                        {/* Top Margin */}
                                        <div className="space-y-1">
                                            <div className="flex justify-between text-[9px] font-bold text-text-body uppercase">
                                                <span>Top Margin</span>
                                                <span className="font-mono">{activeSettings.topMargin}mm</span>
                                            </div>
                                            <input 
                                                type="range" min="0" max="15" step="0.1"
                                                className="w-full accent-primary bg-surface-lighter rounded-lg appearance-none h-1 cursor-pointer"
                                                value={activeSettings.topMargin}
                                                onChange={e => updateActiveSetting('topMargin', parseFloat(e.target.value))}
                                            />
                                        </div>

                                        {/* Bottom Margin */}
                                        <div className="space-y-1">
                                            <div className="flex justify-between text-[9px] font-bold text-text-body uppercase">
                                                <span>Bottom Margin</span>
                                                <span className="font-mono">{activeSettings.bottomMargin}mm</span>
                                            </div>
                                            <input 
                                                type="range" min="0" max="15" step="0.1"
                                                className="w-full accent-primary bg-surface-lighter rounded-lg appearance-none h-1 cursor-pointer"
                                                value={activeSettings.bottomMargin}
                                                onChange={e => updateActiveSetting('bottomMargin', parseFloat(e.target.value))}
                                            />
                                        </div>

                                        {/* Left Margin */}
                                        <div className="space-y-1">
                                            <div className="flex justify-between text-[9px] font-bold text-text-body uppercase">
                                                <span>Left Margin</span>
                                                <span className="font-mono">{activeSettings.leftMargin}mm</span>
                                            </div>
                                            <input 
                                                type="range" min="0" max="15" step="0.1"
                                                className="w-full accent-primary bg-surface-lighter rounded-lg appearance-none h-1 cursor-pointer"
                                                value={activeSettings.leftMargin}
                                                onChange={e => updateActiveSetting('leftMargin', parseFloat(e.target.value))}
                                            />
                                        </div>

                                        {/* Right Margin */}
                                        <div className="space-y-1">
                                            <div className="flex justify-between text-[9px] font-bold text-text-body uppercase">
                                                <span>Right Margin</span>
                                                <span className="font-mono">{activeSettings.rightMargin}mm</span>
                                            </div>
                                            <input 
                                                type="range" min="0" max="15" step="0.1"
                                                className="w-full accent-primary bg-surface-lighter rounded-lg appearance-none h-1 cursor-pointer"
                                                value={activeSettings.rightMargin}
                                                onChange={e => updateActiveSetting('rightMargin', parseFloat(e.target.value))}
                                            />
                                        </div>

                                        {/* Column Gap (only for 3-across) */}
                                        {rollLayout === '3-across' && (
                                            <div className="space-y-1 col-span-2">
                                                <div className="flex justify-between text-[9px] font-bold text-text-body uppercase">
                                                    <span>Column Gap</span>
                                                    <span className="font-mono">{activeSettings.columnGap}mm</span>
                                                </div>
                                                <input 
                                                    type="range" min="0" max="10" step="0.1"
                                                    className="w-full accent-primary bg-surface-lighter rounded-lg appearance-none h-1 cursor-pointer"
                                                    value={activeSettings.columnGap}
                                                    onChange={e => updateActiveSetting('columnGap', parseFloat(e.target.value))}
                                                />
                                            </div>
                                        )}

                                        {/* Barcode Width Scale */}
                                        <div className="space-y-1">
                                            <div className="flex justify-between text-[9px] font-bold text-text-body uppercase">
                                                <span>Barcode Width</span>
                                                <span className="font-mono">{activeSettings.barcodeWidth}x</span>
                                            </div>
                                            <input 
                                                type="range" min="0.4" max="2.0" step="0.05"
                                                className="w-full accent-primary bg-surface-lighter rounded-lg appearance-none h-1 cursor-pointer"
                                                value={activeSettings.barcodeWidth}
                                                onChange={e => updateActiveSetting('barcodeWidth', parseFloat(e.target.value))}
                                            />
                                        </div>

                                        {/* Barcode Height */}
                                        <div className="space-y-1">
                                            <div className="flex justify-between text-[9px] font-bold text-text-body uppercase">
                                                <span>Barcode Height</span>
                                                <span className="font-mono">{activeSettings.barcodeHeight}px</span>
                                            </div>
                                            <input 
                                                type="range" min="8" max="40" step="1"
                                                className="w-full accent-primary bg-surface-lighter rounded-lg appearance-none h-1 cursor-pointer"
                                                value={activeSettings.barcodeHeight}
                                                onChange={e => updateActiveSetting('barcodeHeight', parseFloat(e.target.value))}
                                            />
                                        </div>

                                        {/* Font Size Shop Name */}
                                        <div className="space-y-1">
                                            <div className="flex justify-between text-[9px] font-bold text-text-body uppercase">
                                                <span>Shop Font</span>
                                                <span className="font-mono">{activeSettings.shopFontSize}px</span>
                                            </div>
                                            <input 
                                                type="range" min="5" max="15" step="0.5"
                                                className="w-full accent-primary bg-surface-lighter rounded-lg appearance-none h-1 cursor-pointer"
                                                value={activeSettings.shopFontSize}
                                                onChange={e => updateActiveSetting('shopFontSize', parseFloat(e.target.value))}
                                            />
                                        </div>

                                        {/* Font Size Product Name */}
                                        <div className="space-y-1">
                                            <div className="flex justify-between text-[9px] font-bold text-text-body uppercase">
                                                <span>Product Font</span>
                                                <span className="font-mono">{activeSettings.footerFontSize}px</span>
                                            </div>
                                            <input 
                                                type="range" min="5" max="15" step="0.5"
                                                className="w-full accent-primary bg-surface-lighter rounded-lg appearance-none h-1 cursor-pointer"
                                                value={activeSettings.footerFontSize}
                                                onChange={e => updateActiveSetting('footerFontSize', parseFloat(e.target.value))}
                                            />
                                        </div>
                                    </div>
                                    <p className="text-[8px] text-text-muted leading-relaxed uppercase font-bold tracking-tight">
                                        💡 Tip: Adjust Top/Left margins to shift your printed elements and center them perfectly on your sticker. Settings automatically save to this device.
                                    </p>
                                </div>
                            </details>
                        </div>
                    </div>

                    {/* Live Preview */}
                    <div className="bg-surface border border-border-subtle rounded-[2rem] p-6 shadow-xl space-y-4">
                        <h2 className="text-xs md:text-sm font-black text-text-main uppercase tracking-widest flex items-center gap-2">
                            <Printer size={14} className="text-primary" />
                            Live Label Preview
                        </h2>

                        <div className="bg-surface-lighter border border-border-subtle rounded-2xl p-8 flex items-center justify-center min-h-60 relative overflow-hidden group">
                             {printQueue.length === 0 ? (
                                <div className="text-center text-text-muted text-[10px] font-bold uppercase tracking-widest select-none">
                                    Add items to queue to see preview
                                </div>
                            ) : rollLayout === '3-across' ? (
                                <div className="flex gap-2 scale-90 sm:scale-100 transition-transform duration-300">
                                    {renderLabelContent(printQueue[0], true)}
                                    {renderLabelContent(printQueue[1] || printQueue[0], true)}
                                    {renderLabelContent(printQueue[2] || printQueue[0], true)}
                                </div>
                            ) : (
                                <div className="scale-110 sm:scale-125 transition-transform duration-300">
                                    {renderLabelContent(printQueue[0], false)}
                                </div>
                            )}
                            {printQueue.length > 1 && (
                                <div className="absolute bottom-3 right-3 text-[8px] bg-black/60 border border-white/10 px-2 py-0.5 rounded-full text-white uppercase font-black tracking-widest opacity-80 group-hover:opacity-100 transition-opacity">
                                    Showing 1 of {printQueue.length} items
                                </div>
                            )}
                        </div>
                        
                        <div className="flex gap-2.5 items-start p-3 bg-surface-lighter rounded-xl border border-border-subtle/50 text-[9px] font-bold text-text-muted uppercase tracking-tight">
                            <HelpCircle size={14} className="text-primary shrink-0 mt-0.5" />
                            <div className="space-y-0.5">
                                <p>Pro Tip for Thermal Label printers:</p>
                                <p className="font-normal italic leading-relaxed text-text-muted/80">In the print dialog, select your thermal printer as target. Set paper size to match your label preset, margins to "None", and scale to "100%" or "Fit to printable area".</p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

             {/* Print Portal Mount point */}
            {isPrinting && createPortal(printPortalContent, document.body)}
        </div>
    );
}
