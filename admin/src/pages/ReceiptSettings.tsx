import { useState, useEffect } from 'react';
import { useConfig } from '../context/ConfigContext';
import { db } from '../firebase';
import { doc, setDoc, addDoc, collection } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { usePlan } from '../context/PlanContext';
import { useLocalServerStore } from '../store/useLocalServerStore';
import { Printer, Save, RefreshCcw, Layout, Type, Italic, CaseUpper } from 'lucide-react';
import OrderReceipts from '../components/orders/OrderReceipts';
import ConfirmationModal from '../components/ui/ConfirmationModal';
import { isTauriEnvironment } from '../utils/tauriUtils';

type OrderType = 'delivery' | 'dine_in' | 'pickup' | 'kiosk' | 'default';

interface TypographySettings {
    fontSize: number;
    fontWeight: 'normal' | 'medium' | 'bold' | 'black';
    isItalic: boolean;
    isUppercase: boolean;
    lineHeight: number;
    spacing: number;
}

interface DesignTypography {
    restaurantName: TypographySettings;
    addressInfo: TypographySettings;
    orderNumber: TypographySettings;
    orderInfo: TypographySettings;
    customerInfo: TypographySettings;
    itemTitle: TypographySettings;
    itemContent: TypographySettings;
    itemSubContent: TypographySettings;
    financialRows: TypographySettings;
    totalRow: TypographySettings;
    footerText: TypographySettings;
}

interface KOTTypography {
    header: TypographySettings;
    meta: TypographySettings;
    orderNumber: TypographySettings;
    itemQty: TypographySettings;
    itemDescription: TypographySettings;
    itemSubContent: TypographySettings;
    instructions: TypographySettings;
}

interface ReceiptSectionSettings {
    showLogo: boolean;
    showRestaurantInfo: boolean;
    showOrderNumber: boolean;
    showInvoiceNumber: boolean;
    showOrderInfo: boolean;
    showCustomerDetails: boolean;
    showItems: boolean;
    showTotals: boolean;
    showFooter: boolean;
    showQRCode: boolean;
    showCashierName: boolean;
    showRiderName: boolean;
    showLedgerBalance: boolean;
    footerMessage: string;
}

interface ReceiptSettingsData {
    printWidth: '80mm' | 'letter';
    receiptDesign: 'classic' | 'modern' | 'letter';
    common: {
        footerMessage: string;
    };
    types: {
        [key in OrderType]: ReceiptSectionSettings;
    };
    typography?: {
        modern: DesignTypography;
        classic: DesignTypography;
        letter?: DesignTypography;
        kot: KOTTypography;
    };
    pagePadding?: number;
    kotPrintMode?: 'consolidated' | 'incremental';
    showItemNotesOnReceipt?: boolean;
    showGeneralNotesOnReceipt?: boolean;
    showItemNotesOnKOT?: boolean;
    showGeneralNotesOnKOT?: boolean;
}

const DEFAULT_TYPO = (size: number, weight: 'normal' | 'medium' | 'bold' | 'black' = 'bold', up: boolean = true, lh: number = 1.2, sp: number = 0): TypographySettings => ({
    fontSize: size,
    fontWeight: weight,
    isItalic: false,
    isUppercase: up,
    lineHeight: lh,
    spacing: sp
});

const DEFAULT_MODERN_TYPO: DesignTypography = {
    restaurantName: DEFAULT_TYPO(18, 'bold'),
    addressInfo: DEFAULT_TYPO(11, 'bold', false),
    orderNumber: DEFAULT_TYPO(38, 'bold'),
    orderInfo: DEFAULT_TYPO(12, 'bold', false),
    customerInfo: DEFAULT_TYPO(12, 'bold'),
    itemTitle: DEFAULT_TYPO(16, 'black'),
    itemContent: DEFAULT_TYPO(14, 'black', false),
    itemSubContent: DEFAULT_TYPO(11, 'bold'),
    financialRows: DEFAULT_TYPO(13, 'black', false),
    totalRow: DEFAULT_TYPO(19, 'black'),
    footerText: DEFAULT_TYPO(11, 'bold', false),
};

const DEFAULT_CLASSIC_TYPO: DesignTypography = {
    restaurantName: DEFAULT_TYPO(20, 'black'),
    addressInfo: DEFAULT_TYPO(12, 'bold', false),
    orderNumber: DEFAULT_TYPO(30, 'black'),
    orderInfo: DEFAULT_TYPO(14, 'bold', false),
    customerInfo: DEFAULT_TYPO(14, 'black'),
    itemTitle: DEFAULT_TYPO(13, 'black'),
    itemContent: DEFAULT_TYPO(14, 'black', false),
    itemSubContent: DEFAULT_TYPO(11, 'bold'),
    financialRows: DEFAULT_TYPO(14, 'black', false),
    totalRow: DEFAULT_TYPO(18, 'black'),
    footerText: DEFAULT_TYPO(12, 'black', false),
};

const DEFAULT_LETTER_TYPO: DesignTypography = {
    restaurantName: DEFAULT_TYPO(22, 'bold', false),
    addressInfo: DEFAULT_TYPO(12, 'bold', false),
    orderNumber: DEFAULT_TYPO(26, 'bold', true),
    orderInfo: DEFAULT_TYPO(13, 'bold', false),
    customerInfo: DEFAULT_TYPO(13, 'bold', false),
    itemTitle: DEFAULT_TYPO(14, 'bold', false),
    itemContent: DEFAULT_TYPO(13, 'normal', false),
    itemSubContent: DEFAULT_TYPO(11, 'normal', false),
    financialRows: DEFAULT_TYPO(13, 'normal', false),
    totalRow: DEFAULT_TYPO(18, 'bold', true),
    footerText: DEFAULT_TYPO(12, 'normal', false),
};

const DEFAULT_KOT_TYPO: KOTTypography = {
    header: DEFAULT_TYPO(24, 'black'),
    meta: DEFAULT_TYPO(11, 'black'),
    orderNumber: DEFAULT_TYPO(30, 'black'),
    itemQty: DEFAULT_TYPO(20, 'black'),
    itemDescription: DEFAULT_TYPO(18, 'bold'),
    itemSubContent: DEFAULT_TYPO(12, 'bold'),
    instructions: DEFAULT_TYPO(18, 'black'),
};

const DEFAULT_SECTION_SETTINGS: ReceiptSectionSettings = {
    showLogo: true,
    showRestaurantInfo: true,
    showOrderNumber: true,
    showInvoiceNumber: true,
    showOrderInfo: true,
    showCustomerDetails: true,
    showItems: true,
    showTotals: true,
    showFooter: true,
    showQRCode: true,
    showCashierName: true,
    showRiderName: true,
    showLedgerBalance: false,
    footerMessage: '',
};

const DEFAULT_SETTINGS: ReceiptSettingsData = {
    printWidth: '80mm',
    receiptDesign: 'classic',
    kotPrintMode: 'consolidated',
    showItemNotesOnReceipt: true,
    showGeneralNotesOnReceipt: true,
    showItemNotesOnKOT: true,
    showGeneralNotesOnKOT: true,
    common: {
        footerMessage: 'Thank you! Visit again.',
    },
    types: {
        default: { ...DEFAULT_SECTION_SETTINGS },
        delivery: { ...DEFAULT_SECTION_SETTINGS },
        dine_in: { ...DEFAULT_SECTION_SETTINGS, showCustomerDetails: false },
        pickup: { ...DEFAULT_SECTION_SETTINGS },
        kiosk: { ...DEFAULT_SECTION_SETTINGS, showCustomerDetails: false },
    },
    typography: {
        modern: DEFAULT_MODERN_TYPO,
        classic: DEFAULT_CLASSIC_TYPO,
        letter: DEFAULT_LETTER_TYPO,
        kot: DEFAULT_KOT_TYPO
    },
    pagePadding: 8
};

// Mock Order for Preview
const MOCK_ORDER = {
    id: 'ord-123456',
    orderNumber: 101,
    invoiceNumber: '20260809101',
    status: 'pending',
    deliveryMethod: 'delivery', // dynamic
    paymentStatus: 'paid',
    paymentMethod: 'ledger',
    uid: 'mock-customer-123',
    customerLedgerBalance: 2500,
    subtotal: 1200,
    deliveryFee: 150,
    packagingCharges: 50,
    tax: 0,
    discount: 0,
    total: 1400,
    items: [
        { title: 'Zinger Burger', quantity: 2, price: 450, total: 900, selectedVariant: { label: 'Large' }, selectedFlavor: { label: 'Spicy' } },
        { title: 'Regular Fries', quantity: 1, price: 300, total: 300 }
    ],
    contactInfo: {
        fullName: 'John Doe',
        phoneNumber: '0300-1234567',
    },
    shippingAddress: 'House 123, Street 4, Phase 5, DHA',
    deliveryInstructions: 'Ring the bell twice',
    createdAt: new Date(),
    tableNumber: 5,
};

export default function ReceiptSettings() {
    const { receiptSettings, settings: restaurantSettings } = useConfig();
    const { businessId } = useAuth();
    const { plan } = usePlan();
    const isRestaurant = !plan?.businessType || plan?.businessType.toLowerCase() === 'restaurant';
    const { isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled } = useLocalServerStore();
    const [localSettings, setLocalSettings] = useState<ReceiptSettingsData>(DEFAULT_SETTINGS);
    const [activeTab, setActiveTab] = useState<OrderType>('delivery');
    const [isSaving, setIsSaving] = useState(false);
    const [hasChanges, setHasChanges] = useState(false);
    const [activeTypoElement, setActiveTypoElement] = useState<string | null>(null);
    const [showResetConfirm, setShowResetConfirm] = useState(false);
    const [showOriginal, setShowOriginal] = useState(false);

    useEffect(() => {
        if (receiptSettings) {
            setLocalSettings({
                ...DEFAULT_SETTINGS,
                ...receiptSettings,
                kotPrintMode: receiptSettings.kotPrintMode || 'consolidated',
                showItemNotesOnReceipt: receiptSettings.showItemNotesOnReceipt !== false,
                showGeneralNotesOnReceipt: receiptSettings.showGeneralNotesOnReceipt !== false,
                showItemNotesOnKOT: receiptSettings.showItemNotesOnKOT !== false,
                showGeneralNotesOnKOT: receiptSettings.showGeneralNotesOnKOT !== false,
                types: {
                    ...DEFAULT_SETTINGS.types,
                    ...(receiptSettings.types || {})
                },
                typography: {
                    modern: { ...DEFAULT_MODERN_TYPO, ...receiptSettings.typography?.modern },
                    classic: { ...DEFAULT_CLASSIC_TYPO, ...receiptSettings.typography?.classic },
                    letter: { ...DEFAULT_LETTER_TYPO, ...receiptSettings.typography?.letter },
                    kot: { ...DEFAULT_KOT_TYPO, ...receiptSettings.typography?.kot },
                }
            });
        }
    }, [receiptSettings]);

    const handleSave = async () => {
        setIsSaving(true);
        try {
            const { _id, _docId, __v, ...cleanSettings } = localSettings as any;
            const payload = {
                ...cleanSettings,
                businessId: businessId || null,
                updatedAt: new Date().toISOString(),
            };

            // --- Local SQLite Mode: save to local SQLite database ONLY ---
            if (isSqliteLocalEnabled) {
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.initialize();

                const existingLocalId = (receiptSettings as any)?.id || 'default';
                const now = new Date().toISOString();
                const syncStatus = 'pending';

                // Upsert into receiptsettings
                const dataStr = JSON.stringify(payload);
                await sqliteService.run(
                    'INSERT INTO receiptsettings (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                    [existingLocalId, dataStr, now, syncStatus]
                );

                console.log('[ReceiptSettings] Local SQLite save successful');
                localStorage.setItem('receipt_settings', JSON.stringify(localSettings));
                setHasChanges(false);
                return;
            }

            // --- Local MongoDB Mode: save to local server ONLY (no Firebase fallback) ---
            if (isMongoLocalEnabled) {
                const { localServerIp } = useLocalServerStore.getState();
                const targetIp = (mongoIp === 'localhost' || mongoIp === '127.0.0.1' || !mongoIp) ? (localServerIp || '127.0.0.1') : mongoIp;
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
                        console.warn('[ReceiptSettings] Native Tauri mongo save failed, falling back to HTTP API:', tauriErr);
                    }
                }

                if (!saved) {
                    console.log(`[ReceiptSettings] Saving to local MongoDB: http://${targetIp}:3001/api/receipt_settings/${existingLocalId}`);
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

                console.log('[ReceiptSettings] Local MongoDB save successful');
                localStorage.setItem('receipt_settings', JSON.stringify(localSettings));
                setHasChanges(false);
                return;
            }

            // --- Firestore Mode (only when NOT in local MongoDB mode) ---
            const existingDocId = (receiptSettings as any)?._docId;
            if (existingDocId) {
                await setDoc(doc(db, 'receiptSettings', existingDocId), payload, { merge: true });
            } else {
                // First time save — create new doc with auto-ID
                await addDoc(collection(db, 'receiptSettings'), {
                    ...payload,
                    createdAt: new Date().toISOString(),
                });
            }

            localStorage.setItem('receipt_settings', JSON.stringify(localSettings));
            setHasChanges(false);
        } catch (error: any) {
            console.error("Save receipt settings error:", error);
            alert("Failed to save settings. Please try again.");
        } finally {
            setIsSaving(false);
        }
    };

    const updateTypeSetting = (key: keyof ReceiptSectionSettings, value: any) => {
        setLocalSettings(prev => ({
            ...prev,
            types: {
                ...prev.types,
                [activeTab]: {
                    ...prev.types[activeTab],
                    [key]: value
                }
            }
        }));
        setHasChanges(true);
    };

    const toggleTypeSetting = (key: keyof ReceiptSectionSettings) => {
        const current = localSettings.types[activeTab][key];
        updateTypeSetting(key, !current);
    };

    const updateTypography = (design: 'modern' | 'classic' | 'letter' | 'kot', element: string, key: keyof TypographySettings, value: any) => {
        setLocalSettings(prev => {
            const typoObj = {
                modern: DEFAULT_MODERN_TYPO,
                classic: DEFAULT_CLASSIC_TYPO,
                letter: DEFAULT_LETTER_TYPO,
                kot: DEFAULT_KOT_TYPO,
                ...(prev.typography || {})
            };
            const currentDesignObj = (typoObj[design] as any) || {};
            const currentElementObj = currentDesignObj[element] || {};

            return {
                ...prev,
                typography: {
                    ...typoObj,
                    [design]: {
                        ...currentDesignObj,
                        [element]: {
                            ...currentElementObj,
                            [key]: value
                        }
                    }
                }
            };
        });
        setHasChanges(true);
    };

    const handleResetTypography = () => {
        setLocalSettings(prev => ({
            ...prev,
            typography: {
                modern: { ...DEFAULT_MODERN_TYPO },
                classic: { ...DEFAULT_CLASSIC_TYPO },
                letter: { ...DEFAULT_LETTER_TYPO },
                kot: { ...DEFAULT_KOT_TYPO },
            },
            pagePadding: 8
        }));
        setHasChanges(true);
        setShowResetConfirm(false);
    };

    const effectiveSettings = {
        ...localSettings, // Pass full structure
        ...localSettings.types[activeTab], // Flatten current tab flags at root
        printWidth: (localSettings.receiptDesign === 'letter' ? 'letter' : '80mm') as '80mm' | 'letter',
        receiptDesign: localSettings.receiptDesign,
        footerMessage: localSettings.types[activeTab].footerMessage || localSettings.common.footerMessage,
        typography: localSettings.typography,
        pagePadding: localSettings.pagePadding,
        showItemNotesOnReceipt: localSettings.showItemNotesOnReceipt !== false,
        showGeneralNotesOnReceipt: localSettings.showGeneralNotesOnReceipt !== false,
        showItemNotesOnKOT: localSettings.showItemNotesOnKOT !== false,
        showGeneralNotesOnKOT: localSettings.showGeneralNotesOnKOT !== false,
    };

    const previewOrder = {
        ...MOCK_ORDER,
        deliveryMethod: activeTab === 'kiosk' ? 'kiosk' : activeTab,
        tableNumber: activeTab === 'dine_in' ? 5 : undefined,
    };

    return (
        <div className="p-2 md:p-4 max-w-[1600px] mx-auto h-screen flex flex-col bg-surface-light">
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                <div className="flex items-center gap-4">
                    <div className="bg-primary/10 p-3 rounded-2xl">
                        <Printer className="w-6 h-6 text-primary" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-black text-text-main uppercase tracking-tight">Receipt Settings</h1>
                        <p className="text-xs text-text-muted font-bold">Customize your print layout and typography</p>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    {hasChanges && (
                        <span className="text-xs font-black text-orange-500 uppercase animate-pulse">
                            Unsaved Changes
                        </span>
                    )}
                    <button
                        onClick={handleSave}
                        disabled={!hasChanges || isSaving}
                        className={`px-8 py-3 rounded-2xl font-black text-sm uppercase flex items-center gap-2 transition-all shadow-lg active:scale-95 ${hasChanges ? 'bg-primary text-black hover:bg-primary-light cursor-pointer shadow-primary/20' : 'bg-surface-lighter text-text-muted opacity-50 cursor-not-allowed'}`}
                    >
                        {isSaving ? <RefreshCcw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                        {isSaving ? 'Updating...' : 'Save Design'}
                    </button>
                </div>
            </header>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 flex-1 overflow-hidden">
                {/* SETTINGS PANEL */}
                <div className="lg:col-span-4 flex flex-col gap-4 overflow-y-auto pr-2 custom-scrollbar pb-10">
                    {/* 1. Design & Context */}
                    <div className="space-y-4">
                        <section className="bg-surface rounded-3xl p-5 border border-border-subtle shadow-sm">
                            <h3 className="text-[10px] font-black text-text-muted uppercase tracking-widest mb-4 flex items-center gap-2">
                                <Layout className="w-3 h-3 text-purple-500" />
                                Receipt Design & Context
                            </h3>
                            <div className="grid grid-cols-3 gap-2 mb-4">
                                {([
                                    { key: 'classic', label: 'Classic' },
                                    { key: 'modern', label: 'Modern' },
                                    { key: 'letter', label: 'Letter Invoice' }
                                ] as const).map(design => (
                                    <button
                                        key={design.key}
                                        onClick={() => {
                                            setLocalSettings(prev => ({ ...prev, receiptDesign: design.key }));
                                            setHasChanges(true);
                                        }}
                                        className={`p-2.5 rounded-2xl border-2 flex items-center justify-center gap-1.5 transition-all cursor-pointer font-black uppercase text-[9px] text-center ${localSettings.receiptDesign === design.key ? 'border-primary bg-primary/5 text-text-main' : 'border-border-subtle bg-surface-light text-text-muted hover:bg-surface'}`}
                                    >
                                        {design.label}
                                    </button>
                                ))}
                            </div>

                            {isRestaurant && (
                                <>
                                    <h3 className="text-[10px] font-black text-text-muted uppercase tracking-widest mt-4 mb-3 flex items-center gap-2">
                                        <Layout className="w-3 h-3 text-orange-500" />
                                        Kitchen Order Ticket (KOT) Mode
                                    </h3>
                                    <div className="grid grid-cols-2 gap-3 mb-4">
                                        {([
                                            { key: 'consolidated', label: 'Consolidated', desc: 'Full active item list' },
                                            { key: 'incremental', label: 'Incremental', desc: 'Edits only (+ / - / cancel)' }
                                        ] as const).map(mode => (
                                            <button
                                                key={mode.key}
                                                onClick={() => {
                                                    setLocalSettings(prev => ({ ...prev, kotPrintMode: mode.key }));
                                                    setHasChanges(true);
                                                }}
                                                className={`p-3 rounded-2xl border-2 flex flex-col items-center justify-center gap-1 transition-all cursor-pointer font-black text-center ${localSettings.kotPrintMode === mode.key || (!localSettings.kotPrintMode && mode.key === 'consolidated') ? 'border-primary bg-primary/5 text-text-main' : 'border-border-subtle bg-surface-light text-text-muted hover:bg-surface'}`}
                                            >
                                                <span className="uppercase text-[10px]">{mode.label}</span>
                                                <span className="text-[7px] text-text-muted font-medium lowercase tracking-normal">{mode.desc}</span>
                                            </button>
                                        ))}
                                    </div>
                                </>
                            )}

                            <div className="flex p-1 bg-surface-lighter rounded-xl border border-border-subtle overflow-x-auto gap-1">
                                {(['delivery', 'dine_in', 'pickup', 'kiosk'] as OrderType[]).map(type => (
                                    <button key={type} onClick={() => setActiveTab(type)} className={`flex-1 py-2 px-3 rounded-lg text-[9px] font-black uppercase transition-all whitespace-nowrap ${activeTab === type ? 'bg-primary text-black' : 'text-text-muted hover:bg-surface'}`}>{type.replace('_', ' ')}</button>
                                ))}
                            </div>
                        </section>

                        {/* 2. Content Toggles */}
                        <section className="bg-surface rounded-3xl p-5 border border-border-subtle shadow-sm">
                            <h3 className="text-[10px] font-black text-text-muted uppercase tracking-widest mb-4 flex items-center gap-2">
                                <span className="size-1.5 bg-primary rounded-full" />
                                Visibility Toggles
                            </h3>
                            <div className="grid grid-cols-2 gap-2">
                                {[
                                    { id: 'showLogo', label: 'Receipt Logo' },
                                    { id: 'showRestaurantInfo', label: 'Branding' },
                                    { id: 'showOrderNumber', label: 'Order #' },
                                    { id: 'showInvoiceNumber', label: 'Invoice #' },
                                    { id: 'showOrderInfo', label: 'Metadata' },
                                    { id: 'showCustomerDetails', label: 'Customer' },
                                    { id: 'showItems', label: 'Items' },
                                    { id: 'showTotals', label: 'Totals' },
                                    { id: 'showFooter', label: 'Footer' },
                                    { id: 'showQRCode', label: 'QR Code' },
                                    { id: 'showCashierName', label: 'Cashier' },
                                    { id: 'showRiderName', label: 'Rider' },
                                    { id: 'showLedgerBalance', label: 'Khata Balance' },
                                ].map((item) => (
                                    <button
                                        key={item.id}
                                        onClick={() => {
                                            toggleTypeSetting(item.id as keyof ReceiptSectionSettings);
                                        }}
                                        className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition-all cursor-pointer ${localSettings.types[activeTab][item.id as keyof ReceiptSectionSettings]
                                            ? 'border-primary/50 bg-primary/5'
                                            : 'border-border-subtle bg-surface-light opacity-60'
                                            }`}
                                    >
                                        <span className="text-[9px] font-bold text-text-main uppercase flex items-center gap-1.5">
                                            {item.label}
                                        </span>
                                        <div className={`size-2 rounded-full ${localSettings.types[activeTab][item.id as keyof ReceiptSectionSettings] ? 'bg-primary shadow-[0_0_8px_rgba(255,193,7,0.5)]' : 'bg-text-muted'
                                            }`} />
                                    </button>
                                ))}
                            </div>
                        </section>

                        {/* Notes & Instructions Visibility Toggles */}
                        <section className="bg-surface rounded-3xl p-5 border border-border-subtle shadow-sm">
                            <h3 className="text-[10px] font-black text-text-muted uppercase tracking-widest mb-4 flex items-center gap-2">
                                <span className="size-1.5 bg-primary rounded-full" />
                                Notes & MSG Visibility
                            </h3>
                            <div className="grid grid-cols-1 gap-3">
                                <div className="border-b border-border-subtle pb-2">
                                    <span className="text-[9px] font-black text-text-muted uppercase tracking-widest block mb-2">Customer Receipt</span>
                                    <div className="grid grid-cols-2 gap-2">
                                        <button
                                            onClick={() => {
                                                setLocalSettings(prev => ({ ...prev, showItemNotesOnReceipt: !prev.showItemNotesOnReceipt }));
                                                setHasChanges(true);
                                            }}
                                            className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition-all cursor-pointer ${localSettings.showItemNotesOnReceipt ? 'border-primary/50 bg-primary/5' : 'border-border-subtle bg-surface-light opacity-60'}`}
                                        >
                                            <span className="text-[9px] font-bold text-text-main uppercase">Item Notes</span>
                                            <div className={`size-2 rounded-full ${localSettings.showItemNotesOnReceipt ? 'bg-primary shadow-[0_0_8px_rgba(255,193,7,0.5)]' : 'bg-text-muted'}`} />
                                        </button>
                                        <button
                                            onClick={() => {
                                                setLocalSettings(prev => ({ ...prev, showGeneralNotesOnReceipt: !prev.showGeneralNotesOnReceipt }));
                                                setHasChanges(true);
                                            }}
                                            className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition-all cursor-pointer ${localSettings.showGeneralNotesOnReceipt ? 'border-primary/50 bg-primary/5' : 'border-border-subtle bg-surface-light opacity-60'}`}
                                        >
                                            <span className="text-[9px] font-bold text-text-main uppercase">General Note</span>
                                            <div className={`size-2 rounded-full ${localSettings.showGeneralNotesOnReceipt ? 'bg-primary shadow-[0_0_8px_rgba(255,193,7,0.5)]' : 'bg-text-muted'}`} />
                                        </button>
                                    </div>
                                </div>
                                {isRestaurant && (
                                    <div>
                                        <span className="text-[9px] font-black text-text-muted uppercase tracking-widest block mb-2">Kitchen Order Ticket (KOT)</span>
                                        <div className="grid grid-cols-2 gap-2">
                                            <button
                                                onClick={() => {
                                                    setLocalSettings(prev => ({ ...prev, showItemNotesOnKOT: !prev.showItemNotesOnKOT }));
                                                    setHasChanges(true);
                                                }}
                                                className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition-all cursor-pointer ${localSettings.showItemNotesOnKOT ? 'border-primary/50 bg-primary/5' : 'border-border-subtle bg-surface-light opacity-60'}`}
                                            >
                                                <span className="text-[9px] font-bold text-text-main uppercase">Item Notes</span>
                                                <div className={`size-2 rounded-full ${localSettings.showItemNotesOnKOT ? 'bg-primary shadow-[0_0_8px_rgba(255,193,7,0.5)]' : 'bg-text-muted'}`} />
                                            </button>
                                            <button
                                                onClick={() => {
                                                    setLocalSettings(prev => ({ ...prev, showGeneralNotesOnKOT: !prev.showGeneralNotesOnKOT }));
                                                    setHasChanges(true);
                                                }}
                                                className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition-all cursor-pointer ${localSettings.showGeneralNotesOnKOT ? 'border-primary/50 bg-primary/5' : 'border-border-subtle bg-surface-light opacity-60'}`}
                                            >
                                                <span className="text-[9px] font-bold text-text-main uppercase">General Note (MSG)</span>
                                                <div className={`size-2 rounded-full ${localSettings.showGeneralNotesOnKOT ? 'bg-primary shadow-[0_0_8px_rgba(255,193,7,0.5)]' : 'bg-text-muted'}`} />
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </section>

                        {/* 3. Typography Editor */}
                        <section className="bg-surface rounded-3xl p-5 border border-border-subtle shadow-sm">
                            <div className="flex items-center justify-between mb-4">
                                <h3 className="text-[10px] font-black text-text-muted uppercase tracking-widest flex items-center gap-2">
                                    <Type className="w-3 h-3 text-orange-500" />
                                    Layout & Typography
                                </h3>
                                <div className="flex gap-2 items-center">
                                    <button
                                        onClick={() => setShowResetConfirm(true)}
                                        className="px-2 py-1 bg-red-500/10 hover:bg-red-500/20 text-red-500 text-[8px] font-black uppercase rounded-lg border border-red-500/20 transition-all cursor-pointer flex items-center gap-1"
                                    >
                                        <RefreshCcw className="w-2.5 h-2.5" />
                                        Reset All
                                    </button>
                                    <div className="flex gap-1 bg-surface-lighter p-1 rounded-xl border border-border-subtle">
                                        <button onClick={() => setActiveTypoElement(null)} className={`px-2 py-1 rounded-lg text-[8px] font-black uppercase transition-all ${activeTypoElement !== 'kot' ? 'bg-primary text-black' : 'text-text-muted hover:text-text-main'}`}>Receipt</button>
                                        {isRestaurant && (
                                            <button onClick={() => setActiveTypoElement('kot')} className={`px-2 py-1 rounded-lg text-[8px] font-black uppercase transition-all ${activeTypoElement === 'kot' ? 'bg-primary text-black' : 'text-text-muted hover:text-text-main'}`}>KOT</button>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Outer Padding Control */}
                            <div className="mb-6 p-4 bg-surface-light rounded-2xl border border-border-subtle">
                                <div className="flex justify-between items-center mb-2">
                                    <span className="text-[9px] font-black text-text-muted uppercase">Global Page Padding</span>
                                    <span className="text-[10px] font-black text-primary px-2 py-0.5 bg-primary/10 rounded-full">{localSettings.pagePadding || 0}px</span>
                                </div>
                                <input
                                    type="range"
                                    min="0"
                                    max="50"
                                    value={localSettings.pagePadding || 0}
                                    onChange={(e) => {
                                        setLocalSettings(prev => ({ ...prev, pagePadding: parseInt(e.target.value) }));
                                        setHasChanges(true);
                                    }}
                                    className="w-full h-1.5 bg-slate-300 dark:bg-white/10 rounded-lg appearance-none cursor-pointer accent-primary"
                                />
                            </div>

                            <div className="space-y-3">
                                {(() => {
                                    const currentDesign = activeTypoElement === 'kot' ? 'kot' : localSettings.receiptDesign;
                                    const designTypo = localSettings.typography?.[currentDesign] || (
                                        currentDesign === 'kot' ? DEFAULT_KOT_TYPO :
                                        currentDesign === 'letter' ? DEFAULT_LETTER_TYPO :
                                        currentDesign === 'modern' ? DEFAULT_MODERN_TYPO : DEFAULT_CLASSIC_TYPO
                                    );
                                    return Object.keys(designTypo).map((elKey) => {
                                        const typo = (designTypo as any)[elKey] as TypographySettings;
                                        if (!typo) return null;

                                    return (
                                        <div key={elKey} className="group bg-surface-light border border-border-subtle rounded-2xl overflow-hidden transition-all duration-300">
                                            <div
                                                className={`p-3.5 flex items-center justify-between transition-all duration-300 cursor-pointer ${activeTypoElement === elKey ? 'bg-primary text-black shadow-lg shadow-primary/20 scale-[1.02]' : 'bg-surface-lighter/50 text-text-muted hover:bg-surface-lighter hover:text-text-main hover:scale-[1.01]'}`}
                                                onClick={() => setActiveTypoElement(elKey === activeTypoElement ? null : elKey)}
                                            >
                                                <span className="text-[10px] font-black uppercase tracking-tight">{elKey.replace(/([A-Z])/g, ' $1')}</span>
                                                <div className="flex items-center gap-2">
                                                    <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full transition-colors ${activeTypoElement === elKey ? 'bg-black/20 text-black' : 'bg-primary/10 text-primary group-hover:bg-primary group-hover:text-black'}`}>{typo.fontSize}px</span>
                                                    <Layout className={`w-3 h-3 transition-all ${activeTypoElement === elKey ? 'rotate-180 text-black' : 'text-text-muted group-hover:text-primary'}`} />
                                                </div>
                                            </div>

                                            {activeTypoElement === elKey && (
                                                <div className="bg-surface-light p-5 border-t border-border-subtle">
                                                    {/* Triple Slider Grid */}
                                                    <div className="grid grid-cols-1 gap-5">
                                                        <div className="space-y-2">
                                                            <div className="flex justify-between text-[8px] font-bold text-text-muted uppercase mb-1">
                                                                <span>Font Size</span>
                                                                <span className="text-text-main">{typo.fontSize}px</span>
                                                            </div>
                                                            <input
                                                                type="range" min="8" max="60" value={typo.fontSize}
                                                                onChange={(e) => updateTypography(currentDesign, elKey, 'fontSize', parseInt(e.target.value))}
                                                                className="w-full h-1 bg-slate-300 dark:bg-white/10 rounded-lg appearance-none cursor-pointer accent-primary"
                                                            />
                                                        </div>

                                                        <div className="space-y-2">
                                                            <div className="flex justify-between text-[8px] font-bold text-text-muted uppercase mb-1">
                                                                <span>Line Height</span>
                                                                <span className="text-text-main">{typo.lineHeight}x</span>
                                                            </div>
                                                            <input
                                                                type="range" min="0.8" max="2.5" step="0.1" value={typo.lineHeight}
                                                                onChange={(e) => updateTypography(currentDesign, elKey, 'lineHeight', parseFloat(e.target.value))}
                                                                className="w-full h-1 bg-slate-300 dark:bg-white/10 rounded-lg appearance-none cursor-pointer accent-primary"
                                                            />
                                                        </div>

                                                        <div className="space-y-2">
                                                            <div className="flex justify-between text-[8px] font-bold text-text-muted uppercase mb-1">
                                                                <span>Vertical Spacing</span>
                                                                <span className="text-text-main">{typo.spacing}px</span>
                                                            </div>
                                                            <input
                                                                type="range" min="0" max="40" step="1" value={typo.spacing}
                                                                onChange={(e) => updateTypography(currentDesign, elKey, 'spacing', parseInt(e.target.value))}
                                                                className="w-full h-1 bg-slate-300 dark:bg-white/10 rounded-lg appearance-none cursor-pointer accent-primary"
                                                            />
                                                        </div>
                                                    </div>

                                                    <div className="flex gap-2 pt-2">
                                                        <div className="flex-1 flex bg-surface-lighter p-1 rounded-xl border border-border-subtle">
                                                            {(['normal', 'medium', 'bold', 'black'] as const).map(w => (
                                                                <button
                                                                    key={w} onClick={() => updateTypography(currentDesign, elKey, 'fontWeight', w)}
                                                                    className={`flex-1 py-1.5 rounded-lg text-[8px] font-black uppercase transition-all ${typo.fontWeight === w ? 'bg-white text-black shadow-sm' : 'text-text-muted hover:text-text-main'}`}
                                                                >
                                                                    {w[0]}
                                                                </button>
                                                            ))}
                                                        </div>
                                                        <button
                                                            onClick={() => updateTypography(currentDesign, elKey, 'isItalic', !typo.isItalic)}
                                                            className={`size-9 flex items-center justify-center rounded-xl border-2 transition-all ${typo.isItalic ? 'border-primary bg-primary/10 text-primary shadow-lg shadow-primary/10' : 'border-border-subtle text-text-muted'}`}
                                                        >
                                                            <Italic size={14} />
                                                        </button>
                                                        <button
                                                            onClick={() => updateTypography(currentDesign, elKey, 'isUppercase', !typo.isUppercase)}
                                                            className={`size-9 flex items-center justify-center rounded-xl border-2 transition-all ${typo.isUppercase ? 'border-primary bg-primary/10 text-primary shadow-lg shadow-primary/10' : 'border-border-subtle text-text-muted'}`}
                                                        >
                                                            <CaseUpper size={14} />
                                                        </button>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    );
                                    });
                                })()}
                            </div>
                        </section>
                    </div>
                </div>

                {/* VISUALIZER PANEL */}
                <div className="lg:col-span-8 bg-black/5 dark:bg-white/5 rounded-[40px] border border-border-subtle flex flex-col relative overflow-hidden group shadow-inner transition-colors duration-300">
                    <div className="flex-1 bg-white/50 dark:bg-surface-dark/50 border border-border-subtle rounded-3xl overflow-hidden relative shadow-2xl shadow-black/5 flex flex-col">
                        <div className="p-4 flex items-center justify-between border-b border-border-subtle bg-white dark:bg-zinc-50 backdrop-blur-2xl sticky top-0 z-10 transition-colors duration-300">
                            <div>
                                <h3 className="text-xs font-black uppercase tracking-widest text-zinc-800 flex items-center gap-2">
                                    <Layout className="w-4 h-4 text-primary" />
                                    Live Visualizer
                                </h3>
                                <p className="text-[10px] text-zinc-500 font-bold uppercase tracking-tight">Real-time print preview ({localSettings.receiptDesign === 'letter' ? 'Letter Page / A4' : '80mm'})</p>
                            </div>

                            <div className="flex items-center gap-2">
                                <button
                                    onClick={() => setShowOriginal(!showOriginal)}
                                    className={`px-5 py-2.5 transition-all cursor-pointer flex items-center gap-2 active:scale-95 select-none rounded-2xl font-black text-[10px] uppercase tracking-wider ${showOriginal ? 'bg-primary text-black shadow-lg shadow-primary/40' : 'bg-black/5 text-zinc-700 border border-black/10 hover:bg-black/10'}`}
                                >
                                    <RefreshCcw className={`w-3.5 h-3.5 ${showOriginal ? 'rotate-180 text-black' : 'text-primary'} transition-transform duration-500`} />
                                    {showOriginal ? 'Hide Original' : 'Compare Original'}
                                </button>
                            </div>
                        </div>

                        <div className="flex-1 p-4 md:p-8 flex justify-center overflow-auto relative custom-scrollbar bg-[radial-gradient(#888_1px,transparent_1px)] dark:bg-[radial-gradient(#333_1px,transparent_1px)] [background-size:16px_16px]">
                            {showOriginal && (
                                <div className="absolute top-10 left-1/2 -translate-x-1/2 bg-black dark:bg-primary text-white dark:text-black px-6 py-2.5 rounded-full text-[10px] font-black uppercase shadow-2xl z-50 animate-bounce flex items-center gap-2 border-2 border-primary dark:border-white">
                                    <span className="size-2 bg-primary dark:bg-black rounded-full animate-pulse" />
                                    Viewing Database Settings
                                </div>
                            )}
                            <div className={`${localSettings.receiptDesign === 'letter' ? 'w-full max-w-[780px]' : 'w-[350px] sm:w-[400px]'} h-fit bg-white shadow-[0_30px_60px_-15px_rgba(0,0,0,0.3)] rounded-sm border border-black/5 origin-top transition-all duration-300`}>
                                <OrderReceipts
                                    order={previewOrder}
                                    settings={restaurantSettings}
                                    receiptSettings={showOriginal ? (receiptSettings || DEFAULT_SETTINGS) : effectiveSettings}
                                    preview={true}
                                    printType={activeTypoElement === 'kot' ? 'kot' : (isRestaurant ? 'all' : 'customer')}
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <ConfirmationModal
                isOpen={showResetConfirm}
                onClose={() => setShowResetConfirm(false)}
                onConfirm={handleResetTypography}
                title="Reset Typography Defaults?"
                message="Are you sure you want to reset ALL typography settings to system defaults for all receipt designs? This action cannot be undone."
                confirmText="Reset Now"
                cancelText="Keep My Changes"
                variant="danger"
            />
        </div>
    );
}
