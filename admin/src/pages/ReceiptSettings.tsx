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
    printWidth: '58mm' | '80mm';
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
        printWidth: localSettings.printWidth,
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
        <div className="p-4 md:p-8 max-w-[1600px] mx-auto">
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                <div>
                    <h1 className="text-3xl font-black text-text-main uppercase tracking-tighter flex items-center gap-3">
                        <Printer className="w-8 h-8 md:w-10 md:h-10 text-primary" />
                        Receipt Architecture
                    </h1>
                    <p className="text-text-muted font-medium mt-1">Configure print layouts for every production flow.</p>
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

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 h-[calc(100vh-180px)]">
                {/* SETTINGS PANEL */}
                <div className="lg:col-span-5 flex flex-col gap-6 overflow-y-auto pr-2 custom-scrollbar pb-20">

                    {/* 1. Global Print Settings */}
                    <section className="bg-surface rounded-3xl p-6 border border-border-subtle shadow-sm">
                        <h3 className="text-xs font-black text-text-muted uppercase tracking-widest mb-4 flex items-center gap-2">
                            <span className="size-1.5 bg-text-muted rounded-full"></span>
                            Physical Format
                        </h3>
                        <div className="grid grid-cols-2 gap-4">
                            {(['58mm', '80mm'] as const).map(width => (
                                <button
                                    key={width}
                                    onClick={() => {
                                        setLocalSettings(prev => ({ ...prev, printWidth: width }));
                                        setHasChanges(true);
                                    }}
                                    className={`p-4 rounded-xl border-2 flex flex-col items-center justify-center gap-2 transition-all cursor-pointer ${localSettings.printWidth === width
                                        ? 'border-primary bg-primary/5'
                                        : 'border-border-subtle bg-surface-light hover:border-primary/50'}`}
                                >
                                    <Printer className={`w-6 h-6 ${localSettings.printWidth === width ? 'text-primary' : 'text-text-muted'}`} />
                                    <span className={`text-sm font-black uppercase ${localSettings.printWidth === width ? 'text-text-main' : 'text-text-muted'}`}>
                                        {width} Roll
                                    </span>
                                </button>
                            ))}
                        </div>
                    </section>

                    {/* 2. Receipt Design Selector */}
                    <section className="bg-surface rounded-3xl p-6 border border-border-subtle shadow-sm">
                        <h3 className="text-xs font-black text-text-muted uppercase tracking-widest mb-4 flex items-center gap-2">
                            <span className="size-1.5 bg-purple-500 rounded-full" />
                            Receipt Design
                        </h3>
                        <div className="grid grid-cols-2 gap-4">
                            {([{ key: 'classic', label: 'Classic', desc: 'Traditional table-based layout with structured data', Icon: Layout }, { key: 'modern', label: 'Modern', desc: 'Clean, spacious layout with prominent token number', Icon: Smartphone }] as const).map(design => (
                                <button
                                    key={design.key}
                                    onClick={() => {
                                        setLocalSettings(prev => ({ ...prev, receiptDesign: design.key }));
                                        setHasChanges(true);
                                    }}
                                    className={`p-4 rounded-xl border-2 flex flex-col items-center justify-center gap-2 transition-all cursor-pointer ${localSettings.receiptDesign === design.key
                                            ? 'border-primary bg-primary/5'
                                            : 'border-border-subtle bg-surface-light hover:border-primary/50'
                                        }`}
                                >
                                    <design.Icon className={`w-6 h-6 ${localSettings.receiptDesign === design.key ? 'text-primary' : 'text-text-muted'}`} />
                                    <span className={`text-sm font-black uppercase ${localSettings.receiptDesign === design.key ? 'text-text-main' : 'text-text-muted'}`}>
                                        {design.label}
                                    </span>
                                    <span className="text-[9px] text-text-muted font-medium text-center leading-tight">
                                        {design.desc}
                                    </span>
                                </button>
                            ))}
                        </div>
                    </section>

                    {/* 3. Order Context Selection */}
                    <section className="bg-surface rounded-3xl p-6 border border-border-subtle shadow-sm flex-1">
                        <h3 className="text-xs font-black text-primary uppercase tracking-widest mb-6 flex items-center gap-2">
                            <span className="size-1.5 bg-primary rounded-full"></span>
                            Context Configuration
                        </h3>

                        {/* Tabs */}
                        <div className="flex p-1 bg-surface-lighter rounded-xl border border-border-subtle mb-8 overflow-x-auto">
                            {(['delivery', 'dine_in', 'pickup', 'kiosk'] as OrderType[]).map(type => (
                                <button
                                    key={type}
                                    onClick={() => setActiveTab(type)}
                                    className={`flex-1 py-2 px-3 rounded-lg text-[10px] md:text-xs font-black uppercase tracking-widest transition-all whitespace-nowrap ${activeTab === type
                                        ? 'bg-primary text-black shadow-sm'
                                        : 'text-text-muted hover:text-text-main hover:bg-surface'}`}
                                >
                                    {type === 'kiosk' ? 'Counter Kiosk' : type.replace('_', ' ')}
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
                                <div key={item.id} className="flex items-center justify-between p-4 bg-surface-light rounded-xl border border-border-subtle hover:border-primary/30 transition-colors group">
                                    <span className="text-xs font-bold text-text-main uppercase tracking-tight group-hover:text-primary transition-colors">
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
                <div className="lg:col-span-7 bg-black/5 rounded-3xl p-6 border border-border-subtle flex flex-col items-center justify-center relative overflow-hidden">
                    <div className="absolute top-4 left-6 text-xs font-black text-text-muted uppercase tracking-widest flex items-center gap-2">
                        <span className="relative flex h-2 w-2">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
                        </span>
                        Live Output Simulation
                    </div>

                    <div className={`
                         bg-white shadow-2xl overflow-y-auto max-h-full custom-scrollbar transition-all duration-300 origin-top
                         ${localSettings.printWidth === '58mm' ? 'w-[300px]' : 'w-[400px]'}
                    `}>
                        {/* We use the OrderReceipts component but modify it to accept the raw flat settings object 
                            or we assume OrderReceipts updates are coming. 
                            For now, passing `receiptSettings` as `effectiveSettings` works because we removed the complex structure from OrderReceipts props
                            Wait, I modified OrderReceipts to assume flat flags. 
                            So `effectiveSettings` is perfect.
                        */}
                        <OrderReceipts
                            order={previewOrder}
                            settings={restaurantSettings}
                            receiptSettings={effectiveSettings}
                            printType="customer"
                            preview={true}
                        />
                    </div>

                    <div className="absolute bottom-6 text-[10px] font-bold text-text-muted uppercase tracking-widest bg-white/80 backdrop-blur px-3 py-1 rounded-full border border-black/5">
                        {localSettings.printWidth} Roll Preview
                    </div>
                </div>
            </div>
        </div>
    );
}
