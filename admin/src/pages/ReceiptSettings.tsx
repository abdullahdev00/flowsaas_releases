import { useState, useEffect } from 'react';
import { useConfig } from '../context/ConfigContext';
import { db } from '../firebase';
import { doc, setDoc } from 'firebase/firestore';
import { Printer, Save, RefreshCcw, Layout, Smartphone } from 'lucide-react';
import OrderReceipts from '../components/orders/OrderReceipts';

type OrderType = 'delivery' | 'dine_in' | 'pickup' | 'kiosk' | 'default';

interface ReceiptSectionSettings {
    showRestaurantInfo: boolean;
    showOrderNumber: boolean;
    showOrderInfo: boolean;
    showCustomerDetails: boolean;
    showItems: boolean;
    showTotals: boolean;
    showFooter: boolean;
    showQRCode: boolean;
    footerMessage: string;
}

interface ReceiptSettingsData {
    printWidth: '80mm';
    receiptDesign: 'classic' | 'modern';
    common: {
        footerMessage: string;
    };
    types: {
        [key in OrderType]: ReceiptSectionSettings;
    };
}

const DEFAULT_SECTION_SETTINGS: ReceiptSectionSettings = {
    showRestaurantInfo: true,
    showOrderNumber: true,
    showOrderInfo: true,
    showCustomerDetails: true,
    showItems: true,
    showTotals: true,
    showFooter: true,
    showQRCode: true,
    footerMessage: '',
};

const DEFAULT_SETTINGS: ReceiptSettingsData = {
    printWidth: '80mm',
    receiptDesign: 'classic',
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
};

// Mock Order for Preview
const MOCK_ORDER = {
    id: 'ord-123456',
    orderNumber: 101,
    status: 'pending',
    deliveryMethod: 'delivery', // dynamic
    paymentStatus: 'paid',
    subtotal: 1200,
    deliveryFee: 150,
    packagingCharges: 50,
    tax: 0,
    discount: 0,
    total: 1400,
    items: [
        { title: 'Zinger Burger', quantity: 2, price: 450, total: 900 },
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
    const [localSettings, setLocalSettings] = useState<ReceiptSettingsData>(DEFAULT_SETTINGS);
    const [activeTab, setActiveTab] = useState<OrderType>('delivery');
    const [isSaving, setIsSaving] = useState(false);
    const [hasChanges, setHasChanges] = useState(false);

    useEffect(() => {
        if (receiptSettings) {
            // Merge defaults in case new fields were added
            setLocalSettings(() => ({
                ...DEFAULT_SETTINGS,
                ...receiptSettings,
                types: {
                    ...DEFAULT_SETTINGS.types,
                    ...(receiptSettings.types || {})
                }
            }));
        }
    }, [receiptSettings]);

    const handleSave = async () => {
        setIsSaving(true);
        try {
            await setDoc(doc(db, 'settings', 'receipt'), localSettings);
            // Also save to LS for offline backup
            localStorage.setItem('receipt_settings', JSON.stringify(localSettings));
            setHasChanges(false);
        } catch (error) {
            console.error("Failed to save receipt settings:", error);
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

    // Calculate the effective settings for the preview
    // We pass the currently edited type's settings to the preview component
    // but the preview component expects a structure.
    // Actually, `OrderReceipts` expects `receiptSettings` which contains flags.
    // We need to update `OrderReceipts` to accept a `mergedSettings` object or update it to read from `types`.
    // For now, let's create a flat "effective" settings object to pass to the preview.
    const effectiveSettings = {
        ...localSettings.types[activeTab],
        printWidth: '80mm' as const,
        receiptDesign: localSettings.receiptDesign,
        footerMessage: localSettings.types[activeTab].footerMessage || localSettings.common.footerMessage // Accessing tab specific or fallback
    };

    // Prepare mock order with correct type
    const previewOrder = {
        ...MOCK_ORDER,
        deliveryMethod: activeTab === 'kiosk' ? 'kiosk' : activeTab,
        tableNumber: activeTab === 'dine_in' ? 5 : undefined,
    };


    return (
        <div className="p-2 md:p-4 max-w-[1600px] mx-auto">
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-2 mb-4">
                <div>
                    <h1 className="text-xl font-black text-text-main uppercase tracking-tighter flex items-center gap-2">
                        <Printer className="w-6 h-6 text-primary" />
                        Receipt Settings
                    </h1>
                </div>

                <div className="flex items-center gap-3">
                    {hasChanges && (
                        <span className="text-xs font-black text-orange-500 uppercase animate-pulse">
                            Unsaved Changes
                        </span>
                    )}
                    <button
                        onClick={() => setLocalSettings(DEFAULT_SETTINGS)}
                        className="px-4 py-2 bg-surface text-text-muted hover:text-text-main font-bold uppercase text-[10px] tracking-widest rounded-xl border border-border-subtle hover:bg-surface-light transition-all cursor-pointer flex items-center gap-2"
                    >
                        <RefreshCcw className="w-3 h-3" />
                        Reset
                    </button>
                    <button
                        onClick={handleSave}
                        disabled={isSaving || !hasChanges}
                        className={`px-6 py-3 bg-primary text-black font-black uppercase text-xs tracking-widest rounded-xl hover:bg-primary-dark transition-all cursor-pointer flex items-center gap-2 shadow-lg shadow-primary/20 ${isSaving || !hasChanges ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                        {isSaving ? (
                            <>Saving...</>
                        ) : (
                            <>
                                <Save className="w-4 h-4" />
                                Save
                            </>
                        )}
                    </button>
                </div>
            </header>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-[calc(100vh-80px)]">
                {/* SETTINGS PANEL */}
                <div className="lg:col-span-4 flex flex-col gap-4 overflow-y-auto pr-2 custom-scrollbar pb-20">

                    {/* 2. Receipt Design Selector */}
                    <section className="bg-surface rounded-2xl p-4 border border-border-subtle shadow-sm">
                        <h3 className="text-[10px] font-black text-text-muted uppercase tracking-widest mb-3 flex items-center gap-2">
                            <span className="size-1 bg-purple-500 rounded-full" />
                            Receipt Design
                        </h3>
                        <div className="grid grid-cols-2 gap-3">
                            {([{ key: 'classic', label: 'Classic', desc: 'Table-based', Icon: Layout }, { key: 'modern', label: 'Modern', desc: 'Token-based', Icon: Smartphone }] as const).map(design => (
                                <button
                                    key={design.key}
                                    onClick={() => {
                                        setLocalSettings(prev => ({ ...prev, receiptDesign: design.key }));
                                        setHasChanges(true);
                                    }}
                                    className={`p-3 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${localSettings.receiptDesign === design.key
                                        ? 'border-primary bg-primary/5'
                                        : 'border-border-subtle bg-surface-light hover:border-primary/50'
                                        }`}
                                >
                                    <design.Icon className={`w-4 h-4 ${localSettings.receiptDesign === design.key ? 'text-primary' : 'text-text-muted'}`} />
                                    <span className={`text-[10px] font-black uppercase ${localSettings.receiptDesign === design.key ? 'text-text-main' : 'text-text-muted'}`}>
                                        {design.label}
                                    </span>
                                </button>
                            ))}
                        </div>
                    </section>

                    {/* 3. Order Context Selection */}
                    <section className="bg-surface rounded-2xl p-4 border border-border-subtle shadow-sm flex-1">
                        <h3 className="text-[10px] font-black text-primary uppercase tracking-widest mb-4 flex items-center gap-2">
                            <span className="size-1 bg-primary rounded-full"></span>
                            Context
                        </h3>

                        {/* Tabs */}
                        <div className="flex p-1 bg-surface-lighter rounded-xl border border-border-subtle mb-4 overflow-x-auto">
                            {(['delivery', 'dine_in', 'pickup', 'kiosk'] as OrderType[]).map(type => (
                                <button
                                    key={type}
                                    onClick={() => setActiveTab(type)}
                                    className={`flex-1 py-1.5 px-3 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all whitespace-nowrap ${activeTab === type
                                        ? 'bg-primary text-black shadow-sm'
                                        : 'text-text-muted hover:text-text-main hover:bg-surface'}`}
                                >
                                    {type === 'kiosk' ? 'Kiosk' : type.replace('_', ' ')}
                                </button>
                            ))}
                        </div>

                        {/* Toggles List */}
                        <div className="space-y-4">
                            {[
                                { id: 'showRestaurantInfo', label: 'Restaurant Branding (Header)' },
                                { id: 'showOrderNumber', label: 'Large Order ID (#001)' },
                                { id: 'showOrderInfo', label: 'Order Metadata (Date, Type)' },
                                { id: 'showCustomerDetails', label: 'Customer Bio & Logistics' },
                                { id: 'showItems', label: 'Itemized Manifest' },
                                { id: 'showTotals', label: 'Financial Summary' },
                                { id: 'showFooter', label: 'Footer & Greeting' },
                                { id: 'showQRCode', label: 'Scan QR Code (Footer)' },
                            ].map((item) => (
                                <div key={item.id} className="flex items-center justify-between p-3 bg-surface-light rounded-xl border border-border-subtle hover:border-primary/30 transition-colors group">
                                    <span className="text-[10px] font-bold text-text-main uppercase tracking-tight group-hover:text-primary transition-colors">
                                        {item.label}
                                    </span>

                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={!!localSettings.types[activeTab][item.id as keyof ReceiptSectionSettings]}
                                            onChange={() => toggleTypeSetting(item.id as keyof ReceiptSectionSettings)}
                                            className="sr-only peer"
                                        />
                                        <div className="w-11 h-6 bg-surface-lighter peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-text-muted after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary peer-checked:after:bg-black peer-checked:after:border-black"></div>
                                    </label>
                                </div>
                            ))}
                        </div>

                        {/* Footer Message Input (Specific to tab if we allow valid overrides, currently assumes global logic slightly mixed) */}
                        {localSettings.types[activeTab].showFooter && (
                            <div className="mt-6 pt-6 border-t border-border-subtle">
                                <label className="block text-[10px] font-black text-text-muted uppercase tracking-widest mb-2">
                                    Footer Message ({activeTab.replace('_', ' ')})
                                </label>
                                <textarea
                                    value={localSettings.types[activeTab].footerMessage || ''}
                                    onChange={(e) => updateTypeSetting('footerMessage', e.target.value)}
                                    placeholder="Thank you for dining with us!"
                                    className="w-full bg-surface-light border border-border-subtle rounded-xl p-3 text-sm text-text-main focus:outline-none focus:border-primary resize-none h-20 placeholder:text-text-muted/50 font-medium"
                                />
                                <p className="text-[10px] text-text-muted mt-2 italic">* Leave empty to use global default.</p>
                            </div>
                        )}
                    </section>
                </div>

                {/* VISUALIZER PANEL */}
                <div className="lg:col-span-8 bg-black/5 rounded-3xl border border-border-subtle flex flex-col items-center justify-center relative overflow-hidden h-full">
                    <div className="bg-white shadow-2xl overflow-y-auto max-h-full custom-scrollbar transition-all duration-300 origin-center w-[400px] scale-[0.8] lg:scale-[0.85] rounded-xl">
                        <OrderReceipts
                            order={previewOrder}
                            settings={restaurantSettings}
                            receiptSettings={effectiveSettings}
                            printType="customer"
                            preview={true}
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}
