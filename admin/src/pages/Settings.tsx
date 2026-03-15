import { useState, useEffect } from 'react';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import ConfirmationModal from '../components/ui/ConfirmationModal';
import { hashSecurityPin } from '../utils/security';
import {
    BellRing,
    BellOff,
    Save,
    Info,
    Wallet,
    Truck,
    Banknote,
    Shield,
    Diamond,
    History,
    Hash,
    RefreshCw,
    ShieldCheck,
    UtensilsCrossed,
    UserCheck,
    Calendar,
    Copy,
    CheckCircle2,
    AlertCircle,
    ChefHat,
    LayoutGrid
} from 'lucide-react';
import KitchenSections from '../components/settings/KitchenSections';
import ResetCounterModal from '../components/settings/ResetCounterModal';
import BusinessDateModal from '../components/settings/BusinessDateModal';
import BrandingSettings from '../components/settings/BrandingSettings';
import type { BrandingConfig } from '../components/settings/BrandingSettings';
import { FeatureToggle, useConfig, type Features } from '../context/ConfigContext';

interface DaySchedule {
    isOpen: boolean;
    openingTime: string;
    closingTime: string;
}

interface RestaurantSettings {
    // General Info
    restaurantName: string;
    address: string;
    phone: string;
    phone2?: string;
    email: string;

    // Tax & Charges
    taxEnabled: boolean;
    taxPercentage: number;
    serviceChargeEnabled: boolean;
    serviceChargePercentage: number;
    deliveryCharges: number;
    packagingCharges: number;

    // Delivery Settings
    freeDeliveryMinOrder: number;
    minimumOrderAmount: number;

    // Global Operating Hours
    isOpen: boolean;
    orderCutoffMinutes: number; // Minutes before closing time to stop accepting orders

    // Detailed Operating Days
    operatingDays: {
        monday: DaySchedule;
        tuesday: DaySchedule;
        wednesday: DaySchedule;
        thursday: DaySchedule;
        friday: DaySchedule;
        saturday: DaySchedule;
        sunday: DaySchedule;
    };

    // Order Methods & Payments
    orderMethods: {
        delivery: boolean;
        pickup: boolean;
        dineIn: boolean;
        counter: boolean;
    };
    paymentTiming: {
        delivery: 'before' | 'after';
        pickup: 'before' | 'after';
        dineIn: 'before' | 'after';
        counter: 'before' | 'after';
    };
    orderVerification: {
        delivery: boolean;
        pickup: boolean;
        dineIn: boolean;
        counter: boolean;
        staff: boolean;
    };
    promoAttemptsLimit: number;

    // VIP Protocol
    vipThresholdSpend: number;
    vipThresholdOrders: number;

    // Dispatch Protocol
    dispatchSettings: {
        assignmentMode: 'admin' | 'rider';
        maxActiveOrders: number;
    };

    businessDate: string;
    maintenancePin?: string;
    updatedAt?: any;

    // Tax Compliance (FBR/PRA)
    taxConfig?: {
        authority: 'FBR' | 'PRA' | 'NONE';
        posId: string;
        licenseKey: string;
        sandboxUrl: string;
        productionUrl: string;
        environment: 'sandbox' | 'production';
        ntn: string;
        strn: string;
    };
}

const DEFAULT_SCHEDULE: DaySchedule = {
    isOpen: true,
    openingTime: '12:00',
    closingTime: '00:00'
};

// Receipt Settings moved to ReceiptArchitecture page


const INITIAL_SETTINGS: RestaurantSettings = {
    restaurantName: 'Restaurant Name',
    address: 'City, Country',
    phone: '+92 000 0000000',
    phone2: '',
    email: 'contact@restaurant.com',
    taxEnabled: true,
    taxPercentage: 5,
    serviceChargeEnabled: false,
    serviceChargePercentage: 0,
    deliveryCharges: 150,
    packagingCharges: 0,
    freeDeliveryMinOrder: 2000,
    minimumOrderAmount: 500,
    isOpen: true,
    orderCutoffMinutes: 30,
    operatingDays: {
        monday: { ...DEFAULT_SCHEDULE },
        tuesday: { ...DEFAULT_SCHEDULE },
        wednesday: { ...DEFAULT_SCHEDULE },
        thursday: { ...DEFAULT_SCHEDULE },
        friday: { ...DEFAULT_SCHEDULE },
        saturday: { ...DEFAULT_SCHEDULE },
        sunday: { ...DEFAULT_SCHEDULE }
    },
    orderMethods: {
        delivery: true,
        pickup: true,
        dineIn: true,
        counter: true
    },
    paymentTiming: {
        delivery: 'after',
        pickup: 'after',
        dineIn: 'after',
        counter: 'after'
    },
    orderVerification: {
        delivery: false,
        pickup: false,
        dineIn: false,
        counter: true,
        staff: false
    },
    promoAttemptsLimit: 5,
    vipThresholdSpend: 5000,
    vipThresholdOrders: 10,
    dispatchSettings: {
        assignmentMode: 'rider',
        maxActiveOrders: 3
    },
    businessDate: new Date().toISOString().split('T')[0],
    maintenancePin: '1234',
    taxConfig: {
        authority: 'NONE',
        posId: '',
        licenseKey: '',
        sandboxUrl: 'https://ims.pral.com.pk/ims/sandbox/api/Live/PostData',
        productionUrl: 'https://ims.pral.com.pk/ims/production/api/Live/PostData',
        environment: 'sandbox',
        ntn: '',
        strn: ''
    }
};

const SETTINGS_LS_KEY = 'restaurant_settings_cache';



const DAYS_LIST = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;

export default function Settings() {
    const { role, activeBranchId } = useAuth();
    const { branding: globalBranding, features: globalFeatures } = useConfig();
    const [features, setFeatures] = useState<Features>(globalFeatures);
    const [settings, setSettings] = useState<RestaurantSettings>(() => {
        // Try local cache first
        const cache = localStorage.getItem(SETTINGS_LS_KEY);
        return cache ? JSON.parse(cache) : INITIAL_SETTINGS;
    });

    const [branding, setBranding] = useState<BrandingConfig>(globalBranding);

    // State management


    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState('');

    // Modal states
    const [showSaveConfirm, setShowSaveConfirm] = useState(false);
    const [showStatusConfirm, setShowStatusConfirm] = useState(false);
    const [showCounterResetConfirm, setShowCounterResetConfirm] = useState(false);
    const [showBusinessDateModal, setShowBusinessDateModal] = useState(false);
    const [tempStatusToggle, setTempStatusToggle] = useState(false);
    const [currentCounter, setCurrentCounter] = useState<number>(0);
    const [isResetting, setIsResetting] = useState(false);
    const [maintenancePin, setMaintenancePin] = useState('00-00');

    useEffect(() => {
        const fetchSettings = async () => {
            try {
                const docRef = doc(db, 'settings', 'restaurant');
                const docSnap = await getDoc(docRef);
                if (docSnap.exists()) {
                    const fetchedData = docSnap.data() as RestaurantSettings;
                    setSettings(prev => ({ ...prev, ...fetchedData }));
                    if (fetchedData.maintenancePin) {
                        setMaintenancePin(fetchedData.maintenancePin);
                    }
                    localStorage.setItem(SETTINGS_LS_KEY, JSON.stringify(fetchedData));
                }
            } catch (err) {
                console.error("Error fetching settings:", err);
            } finally {
                setLoading(false);
            }
        };

        const fetchCounter = async () => {
            try {
                const counterSnap = await getDoc(doc(db, 'settings', 'counters'));
                if (counterSnap.exists()) {
                    const data = counterSnap.data();
                    setCurrentCounter(data.lastOrderNumber || 0);
                    if (data.lastResetAt) {
                        // lastResetAt was used for vault checks, now unnecessary but keep for metadata if needed
                    }
                }
            } catch (err) {
                console.error("Error fetching counter:", err);
            }
        };

        const fetchSecurity = async () => {
            try {
                const secSnap = await getDoc(doc(db, 'settings', 'security'));
                if (secSnap.exists()) {
                    setMaintenancePin('');
                }
            } catch (err) {
                console.error("Error fetching security:", err);
            }
        };

        const fetchBranding = async () => {
            try {
                const docRef = doc(db, 'settings', 'config');
                const docSnap = await getDoc(docRef);
                if (docSnap.exists() && docSnap.data().branding) {
                    setBranding(docSnap.data().branding);
                }
            } catch (err) {
                console.error("Error fetching branding:", err);
            }
        };

        fetchSettings();
        fetchCounter();
        fetchSecurity();
        fetchBranding();
    }, []);


    const handleResetCounter = async (params: { resetCounter: boolean }) => {
        setIsResetting(true);
        try {
            if (params.resetCounter) {
                // Wipe Counter - Atomic Transaction
                const counterRef = doc(db, 'settings', 'counters');
                await setDoc(counterRef, { 
                    lastOrderNumber: 0, 
                    lastResetAt: serverTimestamp(),
                    updatedAt: serverTimestamp()
                }, { merge: true });
                setCurrentCounter(0);
            }

            setMessage('Order sequence has been reset successfully!');
            setTimeout(() => setMessage(''), 3000);
            setShowCounterResetConfirm(false);
        } catch (err) {
            console.error("Error resetting counter:", err);
            setMessage('Counter reset failed. Please try again.');
        } finally {
            setIsResetting(false);
        }
    };

    const performSave = async () => {
        setSaving(true);
        setMessage('');
        setShowSaveConfirm(false);
        try {
            const settingsToSave = {
                ...settings,
                maintenancePin: maintenancePin,
                updatedAt: serverTimestamp()
            };
            await setDoc(doc(db, 'settings', 'restaurant'), settingsToSave);


            // Save PIN to private document - HASHED
            if (maintenancePin) {
                const hashedPin = await hashSecurityPin(maintenancePin);
                await setDoc(doc(db, 'settings', 'security'), {
                    pin: hashedPin,
                    updatedAt: serverTimestamp(),
                    isHashed: true
                });
            }

            // Save Branding to config - Preserve logoUrl while updating color & name
            await setDoc(doc(db, 'settings', 'config'), {
                branding: {
                    ...globalBranding,
                    ...branding,
                    restaurantName: settings.restaurantName
                },
                features: {
                    ...globalFeatures,
                    ...features
                },
                updatedAt: serverTimestamp()
            }, { merge: true });

            // Sync local storage
            localStorage.setItem(SETTINGS_LS_KEY, JSON.stringify(settingsToSave));

            setMessage('Settings saved successfully!');
            setTimeout(() => setMessage(''), 3000);
        } catch (err) {
            console.error("Error saving settings:", err);
            setMessage('Failed to save settings.');
        } finally {
            setSaving(false);
        }
    };

    const confirmStatusToggle = async () => {
        const newSettings = { ...settings, isOpen: tempStatusToggle };
        setSettings(newSettings);
        setShowStatusConfirm(false);

        try {
            setSaving(true);
            await setDoc(doc(db, 'settings', 'restaurant'), {
                ...newSettings,
                updatedAt: serverTimestamp()
            });
            localStorage.setItem(SETTINGS_LS_KEY, JSON.stringify(newSettings));
            setMessage(`Restaurant is now ${tempStatusToggle ? 'OPEN' : 'CLOSED'}`);
            setTimeout(() => setMessage(''), 3000);
        } catch (err) {
            console.error("Error toggling status:", err);
            setMessage('Failed to update status.');
        } finally {
            setSaving(false);
        }
    };

    const applyMondayToAll = () => {
        const mondaySchedule = { ...settings.operatingDays.monday };
        const updatedDays = { ...settings.operatingDays };

        DAYS_LIST.forEach(day => {
            updatedDays[day] = { ...mondaySchedule };
        });

        setSettings(prev => ({ ...prev, operatingDays: updatedDays }));
        setMessage('Monday schedule applied to all days!');
        setTimeout(() => setMessage(''), 3000);
    };

    const updateBusinessDateAndReport = async (targetNextDate: string) => {
        if (!targetNextDate) return;

        setIsResetting(true);
        const activeDate = settings.businessDate; // The current session date we are reporting on
        setMessage(`Generating report for ${activeDate} and switching session to ${targetNextDate}...`);

        try {
            // 1. Generate Report for the ACTIVE date first (Closing the day)
            const { recalculateAnalyticsForRange } = await import('../utils/analytics_vault');

            const start = new Date(activeDate);
            start.setHours(0, 0, 0, 0);
            const end = new Date(activeDate);
            end.setHours(23, 59, 59, 999);

            await recalculateAnalyticsForRange(start, end, activeDate, true, activeBranchId || 'all');

            // 2. Now Update system to the Target (Next) date
            const updatedSettings = {
                ...settings,
                businessDate: targetNextDate,
                updatedAt: serverTimestamp()
            };
            setSettings(updatedSettings);

            // 3. Save to Firestore
            await setDoc(doc(db, 'settings', 'restaurant'), updatedSettings, { merge: true });

            // 4. Sync local storage
            localStorage.setItem(SETTINGS_LS_KEY, JSON.stringify(updatedSettings));

            setMessage(`✅ Day ${activeDate} Closed. Next Session: ${targetNextDate}.`);
            setTimeout(() => setMessage(''), 5000);
            setShowBusinessDateModal(false);
        } catch (err: any) {
            console.error("Error updating business date:", err);
            setMessage(`❌ Error: ${err.message || 'Operation failed'}`);
        } finally {
            setIsResetting(false);
        }
    };

    const handleGenerateReportOnly = async () => {
        const activeDate = settings.businessDate;

        setIsResetting(true);
        setMessage(`Updating shift report for ${activeDate}...`);

        try {
            const { recalculateAnalyticsForRange } = await import('../utils/analytics_vault');

            const start = new Date(activeDate);
            start.setHours(0, 0, 0, 0);
            const end = new Date(activeDate);
            end.setHours(23, 59, 59, 999);

            await recalculateAnalyticsForRange(start, end, activeDate, true, activeBranchId || 'all');

            setMessage(`✅ Success: Report for ${activeDate} has been updated.`);
            setTimeout(() => setMessage(''), 5000);
            setShowBusinessDateModal(false);
        } catch (err: any) {
            console.error("Error generating report:", err);
            setMessage(`❌ Error: ${err.message || 'Operation failed'}`);
        } finally {
            setIsResetting(false);
        }
    };

    const updateDaySchedule = (day: keyof RestaurantSettings['operatingDays'], field: keyof DaySchedule, value: any) => {
        setSettings(prev => ({
            ...prev,
            operatingDays: {
                ...prev.operatingDays,
                [day]: {
                    ...prev.operatingDays[day],
                    [field]: value
                }
            }
        }));
    };

    if (loading && !localStorage.getItem(SETTINGS_LS_KEY)) {
        return (
            <div className="flex items-center justify-center py-20">
                <div className="size-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div>
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-6 md:gap-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20 md:pb-0">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-2xl md:text-3xl font-black text-text-main tracking-tight uppercase">Settings</h1>
                    <p className="text-text-muted text-xs md:text-sm mt-1">Operational controls & Pricing configuration</p>
                </div>
                <div className="flex items-center gap-3 w-full md:w-auto">
                    <button
                        type="button"
                        onClick={() => {
                            setTempStatusToggle(!settings.isOpen);
                            setShowStatusConfirm(true);
                        }}
                        className={`flex-1 md:flex-none px-4 md:px-6 py-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-center gap-2 ${settings.isOpen
                            ? 'bg-green-500/10 border-green-500/20 text-green-500 hover:bg-green-500/20'
                            : 'bg-red-500/10 border-red-500/20 text-red-500 hover:bg-red-500/20'
                            }`}
                    >
                        {settings.isOpen ? <BellRing className="size-5" /> : <BellOff className="size-5" />}
                        <span className="text-[10px] md:text-xs font-black uppercase whitespace-nowrap">{settings.isOpen ? 'Shop is Open' : 'Shop is Closed'}</span>
                    </button>

                    <button
                        onClick={() => setShowSaveConfirm(true)}
                        disabled={saving}
                        className="flex-1 md:flex-none px-6 md:px-8 py-3 bg-primary text-black font-black uppercase tracking-widest rounded-2xl hover:scale-105 transition-all shadow-lg shadow-primary/20 disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
                    >
                        {saving ? (
                            <div className="size-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                        ) : (
                            <Save className="size-4" />
                        )}
                        <span className="text-[10px] md:text-xs font-black uppercase tracking-widest">{saving ? 'Saving...' : 'Save'}</span>
                    </button>
                </div>
            </div>

            {/* General Info */}
            <div className="bg-surface border border-border-subtle rounded-[1.5rem] md:rounded-[2.5rem] p-5 md:p-8 shadow-2xl">
                <div className="flex items-center gap-3 mb-6 pb-4 border-b border-border-subtle">
                    <Info className="text-primary size-6" />
                    <h2 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight">Identity & Contact</h2>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
                    <div className="space-y-2">
                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Name</label>
                        <input
                            type="text"
                            value={settings.restaurantName}
                            onChange={(e) => setSettings({ ...settings, restaurantName: e.target.value })}
                            className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                        />
                    </div>
                    <div className="space-y-2">
                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Phone 1</label>
                        <input
                            type="text"
                            value={settings.phone}
                            onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
                            className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                        />
                    </div>
                    <div className="space-y-2">
                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Phone 2 <span className="lowercase text-[8px] opacity-70 italic">(optional)</span></label>
                        <input
                            type="text"
                            value={settings.phone2}
                            onChange={(e) => setSettings({ ...settings, phone2: e.target.value })}
                            className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                        />
                    </div>
                    <div className="space-y-2">
                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Email</label>
                        <input
                            type="email"
                            value={settings.email}
                            onChange={(e) => setSettings({ ...settings, email: e.target.value })}
                            className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                        />
                    </div>
                    <div className="space-y-2">
                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Address</label>
                        <input
                            type="text"
                            value={settings.address}
                            onChange={(e) => setSettings({ ...settings, address: e.target.value })}
                            className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                        />
                    </div>
                </div>
            </div>

            {/* Branding & Theme */}
            <div className="bg-surface border border-border-subtle rounded-[1.5rem] md:rounded-[2.5rem] p-5 md:p-8 shadow-2xl">
                <BrandingSettings
                    branding={branding}
                    onChange={setBranding}
                />
            </div>


            {/* Feature Management */}
            <div className="bg-surface border border-border-subtle rounded-[1.5rem] md:rounded-[2.5rem] p-5 md:p-8 shadow-2xl">
                <div className="flex items-center gap-3 mb-8 pb-4 border-b border-border-subtle">
                    <LayoutGrid className="text-primary size-6" />
                    <h2 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight">Feature Management</h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {/* Menu Grid Mode Toggle */}
                    <div className="p-6 bg-surface-light rounded-2xl border border-border-subtle group hover:border-primary/30 transition-all flex flex-col justify-between">
                        <div className="space-y-4">
                            <div className="flex items-center justify-between">
                                <div className="space-y-1">
                                    <span className="text-[10px] font-black text-text-main uppercase tracking-widest block">Menu Grid Mode</span>
                                    <p className="text-[9px] text-text-muted font-medium">Allow customers to toggle between List and Grid view (2 items per row) on the menu page.</p>
                                </div>
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={features.menuGridMode}
                                        onChange={(e) => setFeatures({ ...features, menuGridMode: e.target.checked })}
                                        className="sr-only peer"
                                    />
                                    <div className="w-11 h-6 bg-gray-400 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                                </label>
                            </div>
                        </div>
                        <div className="mt-4 p-3 bg-primary/5 rounded-xl border border-primary/10 border-dashed">
                            <p className="text-[8px] text-primary/60 font-black uppercase tracking-widest text-center">Recommended for images-rich menus</p>
                        </div>
                    </div>

                </div>
            </div>


            {/* Financials & Delivery */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8">
                <div className="bg-surface border border-border-subtle rounded-[1.5rem] md:rounded-[2.5rem] p-5 md:p-8 shadow-2xl h-full">
                    <div className="flex items-center gap-3 mb-6 pb-4 border-b border-border-subtle">
                        <Wallet className="text-primary size-6" />
                        <h2 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight">Financials</h2>
                    </div>
                    <div className="space-y-6">
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Tax (%)</label>
                                <input
                                    type="number"
                                    value={settings.taxPercentage}
                                    onChange={(e) => setSettings({ ...settings, taxPercentage: parseFloat(e.target.value) })}
                                    className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                                />
                            </div>
                            <div className="flex items-center gap-3 pt-6">
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={settings.taxEnabled}
                                        onChange={(e) => setSettings({ ...settings, taxEnabled: e.target.checked })}
                                        className="sr-only peer"
                                    />
                                    <div className="w-10 h-5.5 bg-surface-light peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4.5 after:w-4.5 after:transition-all peer-checked:bg-primary"></div>
                                </label>
                                <span className="text-[10px] font-bold text-text-muted uppercase">Apply</span>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Service (%)</label>
                                <input
                                    type="number"
                                    value={settings.serviceChargePercentage}
                                    onChange={(e) => setSettings({ ...settings, serviceChargePercentage: parseFloat(e.target.value) })}
                                    className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                                />
                            </div>
                            <div className="flex items-center gap-3 pt-6">
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={settings.serviceChargeEnabled}
                                        onChange={(e) => setSettings({ ...settings, serviceChargeEnabled: e.target.checked })}
                                        className="sr-only peer"
                                    />
                                    <div className="w-10 h-5.5 bg-surface-light peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-text-main after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-text-main after:rounded-full after:h-4.5 after:w-4.5 after:transition-all peer-checked:bg-primary"></div>
                                </label>
                                <span className="text-[10px] font-bold text-text-muted uppercase">Apply</span>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="bg-surface border border-border-subtle rounded-[1.5rem] md:rounded-[2.5rem] p-5 md:p-8 shadow-2xl h-full">
                    <div className="flex items-center gap-3 mb-6 pb-4 border-b border-border-subtle">
                        <Truck className="text-primary size-6" />
                        <h2 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight">Delivery</h2>
                    </div>
                    <div className="grid grid-cols-2 gap-4 md:gap-6">
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Fee</label>
                            <input
                                type="number"
                                value={settings.deliveryCharges}
                                onChange={(e) => setSettings({ ...settings, deliveryCharges: parseFloat(e.target.value) })}
                                className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Free Above</label>
                            <input
                                type="number"
                                value={settings.freeDeliveryMinOrder}
                                onChange={(e) => setSettings({ ...settings, freeDeliveryMinOrder: parseFloat(e.target.value) })}
                                className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Min. Order</label>
                            <input
                                type="number"
                                value={settings.minimumOrderAmount}
                                onChange={(e) => setSettings({ ...settings, minimumOrderAmount: parseFloat(e.target.value) })}
                                className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Packaging</label>
                            <input
                                type="number"
                                value={settings.packagingCharges}
                                onChange={(e) => setSettings({ ...settings, packagingCharges: parseFloat(e.target.value) })}
                                className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                            />
                        </div>
                    </div>
                </div>
            </div>

            {/* Order Methods & Payments */}
            <div className="bg-surface border border-border-subtle rounded-[1.5rem] md:rounded-[2.5rem] p-5 md:p-8 shadow-2xl">
                <div className="flex items-center gap-3 mb-6 pb-4 border-b border-border-subtle">
                    <Banknote className="text-primary size-6" />
                    <h2 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight">Order Methods & Payments</h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {/* Delivery Settings */}
                    <div className="p-4 bg-surface-light rounded-2xl border border-border-subtle space-y-4">
                        <div className="flex items-center justify-between">
                            <span className="text-sm font-black text-text-main uppercase tracking-wide">Delivery</span>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={settings.orderMethods?.delivery ?? true}
                                    onChange={(e) => setSettings({
                                        ...settings,
                                        orderMethods: { ...settings.orderMethods, delivery: e.target.checked }
                                    })}
                                    className="sr-only peer"
                                />
                                <div className="w-10 h-5.5 bg-surface-lighter peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4.5 after:w-4.5 after:transition-all peer-checked:bg-primary"></div>
                            </label>
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1 flex items-center gap-2">
                                Collect Payment
                                <span className="text-[7px] bg-primary/10 text-primary/60 px-1.5 py-0.5 rounded-full border border-primary/20 tracking-normal">Online Coming Soon</span>
                            </label>
                            <select
                                value={settings.paymentTiming?.delivery ?? 'after'}
                                onChange={(e) => setSettings({
                                    ...settings,
                                    paymentTiming: { ...settings.paymentTiming, delivery: e.target.value as 'before' | 'after' }
                                })}
                                className="w-full bg-surface-lighter border border-border-subtle rounded-xl p-3 text-text-main font-bold text-xs focus:border-primary outline-none"
                            >
                                <option value="before" disabled className="bg-surface opacity-50">Before Placing Order (Coming Soon)</option>
                                <option value="after" className="bg-surface">After (On Delivery)</option>
                            </select>
                        </div>
                    </div>

                    {/* Pickup Settings */}
                    <div className="p-4 bg-surface-light rounded-2xl border border-border-subtle space-y-4">
                        <div className="flex items-center justify-between">
                            <span className="text-sm font-black text-text-main uppercase tracking-wide">Pickup</span>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={settings.orderMethods?.pickup ?? true}
                                    onChange={(e) => setSettings({
                                        ...settings,
                                        orderMethods: { ...settings.orderMethods, pickup: e.target.checked }
                                    })}
                                    className="sr-only peer"
                                />
                                <div className="w-10 h-5.5 bg-surface-lighter peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4.5 after:w-4.5 after:transition-all peer-checked:bg-primary"></div>
                            </label>
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1 flex items-center gap-2">
                                Collect Payment
                                <span className="text-[7px] bg-primary/10 text-primary/60 px-1.5 py-0.5 rounded-full border border-primary/20 tracking-normal">Online Coming Soon</span>
                            </label>
                            <select
                                value={settings.paymentTiming?.pickup ?? 'after'}
                                onChange={(e) => setSettings({
                                    ...settings,
                                    paymentTiming: { ...settings.paymentTiming, pickup: e.target.value as 'before' | 'after' }
                                })}
                                className="w-full bg-surface-lighter border border-border-subtle rounded-xl p-3 text-text-main font-bold text-xs focus:border-primary outline-none"
                            >
                                <option value="before" disabled className="bg-surface opacity-50">Before Placing Order (Coming Soon)</option>
                                <option value="after" className="bg-surface">After (At Counter)</option>
                            </select>
                        </div>
                    </div>

                    {/* Dine-in Settings */}
                    <div className="p-4 bg-surface-light rounded-2xl border border-border-subtle space-y-4">
                        <div className="flex items-center justify-between">
                            <span className="text-sm font-black text-text-main uppercase tracking-wide">Dine-in (Table)</span>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={settings.orderMethods?.dineIn ?? true}
                                    onChange={(e) => setSettings({
                                        ...settings,
                                        orderMethods: { ...settings.orderMethods, dineIn: e.target.checked }
                                    })}
                                    className="sr-only peer"
                                />
                                <div className="w-10 h-5.5 bg-surface-lighter peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4.5 after:w-4.5 after:transition-all peer-checked:bg-primary"></div>
                            </label>
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1 flex items-center gap-2">
                                Collect Payment
                                <span className="text-[7px] bg-primary/10 text-primary/60 px-1.5 py-0.5 rounded-full border border-primary/20 tracking-normal">Online Coming Soon</span>
                            </label>
                            <select
                                value={settings.paymentTiming?.dineIn ?? 'after'}
                                onChange={(e) => setSettings({
                                    ...settings,
                                    paymentTiming: { ...settings.paymentTiming, dineIn: e.target.value as 'before' | 'after' }
                                })}
                                className="w-full bg-surface-lighter border border-border-subtle rounded-xl p-3 text-text-main font-bold text-xs focus:border-primary outline-none"
                            >
                                <option value="before" disabled className="bg-surface opacity-50">Before (Advanced Pay) - Coming Soon</option>
                                <option value="after" className="bg-surface">After (On Table Finish)</option>
                            </select>
                        </div>
                    </div>

                    {/* Counter Kiosk Settings */}
                    <div className="p-4 bg-primary/5 rounded-2xl border border-primary/10 space-y-4">
                        <div className="flex items-center justify-between">
                            <span className="text-sm font-black text-primary uppercase tracking-wide">Self-Service Kiosk</span>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={settings.orderMethods?.counter ?? true}
                                    onChange={(e) => setSettings({
                                        ...settings,
                                        orderMethods: { ...settings.orderMethods, counter: e.target.checked }
                                    })}
                                    className="sr-only peer"
                                />
                                <div className="w-10 h-5.5 bg-surface-light peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4.5 after:w-4.5 after:transition-all peer-checked:bg-primary"></div>
                            </label>
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-primary/60 uppercase tracking-widest pl-1 flex items-center gap-2">
                                Collect Payment
                                <span className="text-[7px] bg-primary/10 text-primary/60 px-1.5 py-0.5 rounded-full border border-primary/20 tracking-normal">At Counter</span>
                            </label>
                            <select
                                value={settings.paymentTiming?.counter ?? 'after'}
                                disabled
                                className="w-full bg-surface-light border border-border-subtle rounded-xl p-3 text-primary font-bold text-xs focus:border-primary outline-none opacity-80"
                            >
                                <option value="after" className="bg-surface">Fixed: Pay at Counter First</option>
                            </select>
                        </div>
                    </div>
                </div>
            </div>

            {/* Promo Code Security */}
            <div className="bg-surface border border-border-subtle rounded-[1.5rem] md:rounded-[2.5rem] p-5 md:p-8 shadow-2xl">
                <div className="flex items-center gap-3 mb-6 pb-4 border-b border-border-subtle">
                    <Shield className="text-primary size-6" />
                    <h2 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight">Promo Code Security</h2>
                </div>

                <div className="flex flex-col md:flex-row items-center justify-between p-6 bg-surface-light rounded-2xl border border-border-subtle gap-6">
                    <div className="flex-1 space-y-2 text-center md:text-left">
                        <h3 className="text-text-main font-black uppercase text-xs tracking-widest flex items-center justify-center md:justify-start gap-2">
                            Anti-Spam Threshold
                        </h3>
                        <p className="text-[10px] text-text-muted font-medium uppercase tracking-wide">
                            Maximum failed attempts allowed before a 24-hour block is applied to the customer's account.
                        </p>
                    </div>

                    <div className="flex items-center gap-4 bg-surface-lighter p-4 rounded-2xl border border-border-subtle">
                        <div className="flex flex-col items-center gap-1">
                            <input
                                type="number"
                                min="1"
                                max="20"
                                value={settings.promoAttemptsLimit}
                                onChange={(e) => setSettings({ ...settings, promoAttemptsLimit: parseInt(e.target.value) || 5 })}
                                className="w-20 bg-surface border border-border-subtle rounded-xl p-3 text-text-main text-center font-bold text-xl focus:border-primary outline-none transition-all"
                            />
                            <span className="text-[10px] text-text-muted font-black uppercase tracking-widest">Attempts</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* VIP Protocol */}
            <div className="bg-surface border border-border-subtle rounded-[1.5rem] md:rounded-[2.5rem] p-5 md:p-8 shadow-2xl">
                <div className="flex items-center gap-3 mb-6 pb-4 border-b border-border-subtle">
                    <Diamond className="text-primary size-6" />
                    <h2 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight">VIP Protocol</h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="p-6 bg-surface-light rounded-2xl border border-border-subtle space-y-4">
                        <div className="flex items-center gap-3 mb-1">
                            <Banknote className="text-primary size-4" />
                            <h3 className="text-text-main font-black uppercase text-xs tracking-widest">Spending Threshold</h3>
                        </div>
                        <p className="text-[10px] text-text-muted font-medium uppercase tracking-wide leading-relaxed">
                            Customers who spend more than this amount () will be automatically tagged as <span className="text-primary font-black">VIP Members</span>.
                        </p>
                        <div className="pt-2">
                            <input
                                type="number"
                                value={settings.vipThresholdSpend}
                                onChange={(e) => setSettings({ ...settings, vipThresholdSpend: parseFloat(e.target.value) || 0 })}
                                className="w-full bg-surface-lighter border border-border-subtle rounded-xl p-4 text-text-main font-bold text-lg focus:border-primary outline-none transition-all"
                                placeholder="e.g. 5000"
                            />
                        </div>
                    </div>

                    <div className="p-6 bg-surface-light rounded-2xl border border-border-subtle space-y-4">
                        <div className="flex items-center gap-3 mb-1">
                            <History className="text-primary size-4" />
                            <h3 className="text-text-main font-black uppercase text-xs tracking-widest">Order Frequency</h3>
                        </div>
                        <p className="text-[10px] text-text-muted font-medium uppercase tracking-wide leading-relaxed">
                            Customers with more than this number of cycles (completed orders) will be considered <span className="text-primary font-black">VIP</span>.
                        </p>
                        <div className="pt-2">
                            <input
                                type="number"
                                value={settings.vipThresholdOrders}
                                onChange={(e) => setSettings({ ...settings, vipThresholdOrders: parseInt(e.target.value) || 0 })}
                                className="w-full bg-surface-lighter border border-border-subtle rounded-xl p-4 text-text-main font-bold text-lg focus:border-primary outline-none transition-all"
                                placeholder="e.g. 10"
                            />
                        </div>
                    </div>
                </div>
            </div>

            {/* Order Numbering Control */}
            <div className="bg-surface border border-border-subtle rounded-[1.5rem] md:rounded-[2.5rem] p-5 md:p-8 shadow-2xl">
                <div className="flex items-center gap-3 mb-6 pb-4 border-b border-border-subtle">
                    <Hash className="text-primary size-6" />
                    <h2 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight">Order Numbering</h2>
                </div>

                <div className="flex flex-col md:flex-row items-center justify-between p-6 bg-surface-light rounded-2xl border border-border-subtle gap-6">
                    <div className="flex-1 space-y-2 text-center md:text-left">
                        <h3 className="text-text-main font-black uppercase text-xs tracking-widest flex items-center justify-center md:justify-start gap-2">
                            Daily Sequence Reset
                        </h3>
                        <p className="text-[10px] text-text-muted font-medium uppercase tracking-wide">
                            Current Order Count: <span className="text-primary font-black ml-1">{currentCounter}</span>. Resetting will start fresh from <span className="text-text-main font-black">001</span>.
                        </p>
                    </div>

                    <button
                        onClick={() => setShowCounterResetConfirm(true)}
                        className="px-6 py-3 bg-red-500/10 hover:bg-red-500 text-red-500 hover:text-white border border-red-500/20 rounded-xl transition-all cursor-pointer text-[10px] font-black uppercase tracking-widest flex items-center gap-2 group"
                    >
                        <RefreshCw className="size-4 group-hover:rotate-180 transition-transform duration-500" />
                        Reset Counter to 001
                    </button>
                </div>

                <div className="mt-6 p-6 bg-primary/5 rounded-2xl border border-primary/20 flex flex-col md:flex-row items-center justify-between gap-6">
                    <div className="flex-1 space-y-2">
                        <h3 className="text-primary font-black uppercase text-xs tracking-widest flex items-center gap-2">
                            <Calendar className="size-4" />
                            Official Business Date
                        </h3>
                        <p className="text-[10px] text-text-muted font-medium uppercase tracking-wide leading-relaxed">
                            All orders placed will be tagged with this date for accounting. <span className="text-primary font-black">Change this daily</span> before starting operations.
                        </p>
                    </div>
                    <div className="w-full md:w-auto flex flex-col md:flex-row items-center gap-4">
                        <div className="px-6 py-4 bg-surface-lighter border-2 border-border-subtle rounded-2xl flex items-center gap-3 shadow-inner">
                            <Calendar className="size-5 text-primary" />
                            <div className="flex flex-col">
                                <span className="text-[8px] font-black text-text-muted uppercase">ACTIVE BUSINESS DATE</span>
                                <span className="text-sm font-black text-text-main">{settings.businessDate}</span>
                            </div>
                        </div>

                        <button
                            onClick={() => setShowBusinessDateModal(true)}
                            className="w-full md:w-auto px-8 py-4 bg-primary text-black font-black uppercase tracking-widest rounded-2xl hover:scale-[1.02] active:scale-95 transition-all shadow-xl shadow-primary/30 cursor-pointer flex items-center justify-center gap-3 group relative overflow-hidden"
                        >
                            <Calendar className="size-5 group-hover:rotate-12 transition-transform" />
                            <div className="flex flex-col items-start leading-none text-left">
                                <span className="text-[11px] font-black uppercase tracking-tighter">
                                    Update Date & Sync
                                </span>
                                <span className="text-[8px] opacity-70 font-bold uppercase">Generate Shift Report</span>
                            </div>
                        </button>
                    </div>
                </div>

                <BusinessDateModal
                    isOpen={showBusinessDateModal}
                    onClose={() => setShowBusinessDateModal(false)}
                    onConfirm={updateBusinessDateAndReport}
                    onGenerateOnly={handleGenerateReportOnly}
                    isLoading={isResetting}
                    currentDate={settings.businessDate}
                />
            </div>


            {/* Operational Protocol */}
            <div className="bg-surface border border-border-subtle rounded-[1.5rem] md:rounded-[2.5rem] p-5 md:p-8 shadow-2xl">
                <div className="flex items-center gap-3 mb-6 pb-4 border-b border-border-subtle">
                    <ShieldCheck className="text-primary size-6" />
                    <h2 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight">Operational Protocol</h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Customer Method Verification */}
                    <div className="p-6 bg-surface-light rounded-2xl border border-border-subtle space-y-4">
                        <h3 className="text-text-main font-black uppercase text-xs tracking-widest flex items-center gap-2 mb-2">
                            <UtensilsCrossed className="size-4" />
                            Customer Order Verification
                        </h3>

                        <div className="space-y-4">
                            <div className="flex items-center justify-between p-3 bg-surface-lighter rounded-xl border border-border-subtle">
                                <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">Delivery Orders</span>
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={settings.orderVerification?.delivery}
                                        onChange={(e) => setSettings({
                                            ...settings,
                                            orderVerification: { ...settings.orderVerification, delivery: e.target.checked }
                                        })}
                                        className="sr-only peer"
                                    />
                                    <div className="w-10 h-5.5 bg-gray-400 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4.5 after:w-4.5 after:transition-all peer-checked:bg-primary"></div>
                                </label>
                            </div>

                            <div className="flex items-center justify-between p-3 bg-surface-lighter rounded-xl border border-border-subtle">
                                <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">Pickup Orders</span>
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={settings.orderVerification?.pickup}
                                        onChange={(e) => setSettings({
                                            ...settings,
                                            orderVerification: { ...settings.orderVerification, pickup: e.target.checked }
                                        })}
                                        className="sr-only peer"
                                    />
                                    <div className="w-10 h-5.5 bg-gray-400 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4.5 after:w-4.5 after:transition-all peer-checked:bg-primary"></div>
                                </label>
                            </div>

                            <div className="flex items-center justify-between p-3 bg-surface-lighter rounded-xl border border-border-subtle">
                                <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">Dine-in Orders</span>
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={settings.orderVerification?.dineIn}
                                        onChange={(e) => setSettings({
                                            ...settings,
                                            orderVerification: { ...settings.orderVerification, dineIn: e.target.checked }
                                        })}
                                        className="sr-only peer"
                                    />
                                    <div className="w-10 h-5.5 bg-gray-400 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4.5 after:w-4.5 after:transition-all peer-checked:bg-primary"></div>
                                </label>
                            </div>

                            <div className="flex items-center justify-between p-3 bg-primary/5 rounded-xl border border-primary/20">
                                <span className="text-[10px] font-black text-primary uppercase tracking-widest">Counter Kiosk Orders</span>
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={settings.orderVerification?.counter}
                                        onChange={(e) => setSettings({
                                            ...settings,
                                            orderVerification: { ...settings.orderVerification, counter: e.target.checked }
                                        })}
                                        className="sr-only peer"
                                    />
                                    <div className="w-10 h-5.5 bg-surface-lighter peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-text-main after:rounded-full after:h-4.5 after:w-4.5 after:transition-all peer-checked:bg-primary"></div>
                                </label>
                            </div>
                        </div>
                    </div>

                    {/* Staff Verification */}
                    <div className="p-6 bg-surface-light rounded-2xl border border-border-subtle space-y-6 flex flex-col justify-between">
                        <div className="space-y-4">
                            <h3 className="text-text-main font-black uppercase text-xs tracking-widest flex items-center gap-2 mb-2">
                                <UserCheck className="size-4" />
                                Admin / Staff Verification
                            </h3>

                            <div className="flex items-center justify-between p-4 bg-surface-lighter rounded-xl border border-border-subtle group hover:border-primary/30 transition-all">
                                <div className="space-y-1">
                                    <span className="text-[10px] font-black text-text-main uppercase tracking-widest block">Counter Staff Verification</span>
                                    <p className="text-[9px] text-text-muted font-medium">Verify orders placed via Order Taker page</p>
                                </div>
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={settings.orderVerification?.staff}
                                        onChange={(e) => setSettings({
                                            ...settings,
                                            orderVerification: { ...settings.orderVerification, staff: e.target.checked }
                                        })}
                                        className="sr-only peer"
                                    />
                                    <div className="w-11 h-6 bg-gray-400 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                                </label>
                            </div>
                        </div>

                        <div className="p-4 bg-primary/5 rounded-xl border border-primary/10 border-dashed">
                            <p className="text-[9px] text-primary/60 font-black uppercase tracking-widest text-center leading-relaxed">
                                Note: If enabled, all staff-placed orders will require approval in the Order Log before hit the kitchen.
                            </p>
                        </div>
                    </div>
                    {/* Dispatch Protocol */}
                    <div className="p-6 bg-blue-500/5 rounded-2xl border border-blue-500/10 space-y-6">
                        <div className="flex items-center justify-between">
                            <h3 className="text-blue-500 font-black uppercase text-xs tracking-widest flex items-center gap-2">
                                <Truck className="size-4" />
                                Dispatch Protocol
                            </h3>
                            <div className="bg-blue-500/10 text-blue-500 text-[8px] font-black px-2 py-1 rounded-full border border-blue-500/20 uppercase">
                                Logistics Control
                            </div>
                        </div>

                        <div className="space-y-4">
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Assignment Mode</label>
                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setSettings({
                                            ...settings,
                                            dispatchSettings: { ...settings.dispatchSettings, assignmentMode: 'admin' }
                                        })}
                                        className={`p-3 rounded-xl border text-[10px] font-black uppercase tracking-widest transition-all ${settings.dispatchSettings?.assignmentMode === 'admin'
                                            ? 'bg-blue-600 border-blue-600 text-white'
                                            : 'bg-surface border-border-subtle text-text-muted hover:border-blue-500/30'
                                            }`}
                                    >
                                        Admin Assigned
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setSettings({
                                            ...settings,
                                            dispatchSettings: { ...settings.dispatchSettings, assignmentMode: 'rider' }
                                        })}
                                        className={`p-3 rounded-xl border text-[10px] font-black uppercase tracking-widest transition-all ${settings.dispatchSettings?.assignmentMode === 'rider'
                                            ? 'bg-blue-600 border-blue-600 text-white'
                                            : 'bg-surface border-border-subtle text-text-muted hover:border-blue-500/30'
                                            }`}
                                    >
                                        Rider Self-Pick
                                    </button>
                                </div>
                                <p className="text-[9px] text-text-muted font-medium italic mt-1 px-1">
                                    {settings.dispatchSettings?.assignmentMode === 'admin'
                                        ? "Admin manually assigns riders to each order."
                                        : "Riders can claim available 'Ready' orders themselves."}
                                </p>
                            </div>

                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Max Active Orders per Rider</label>
                                <div className="flex items-center gap-4 bg-surface p-3 rounded-xl border border-border-subtle">
                                    <input
                                        type="number"
                                        min="1"
                                        max="10"
                                        value={settings.dispatchSettings?.maxActiveOrders || 3}
                                        onChange={(e) => setSettings({
                                            ...settings,
                                            dispatchSettings: { ...settings.dispatchSettings, maxActiveOrders: parseInt(e.target.value) || 1 }
                                        })}
                                        className="w-16 bg-surface-light border border-border-subtle rounded-lg p-2 text-text-main text-center font-bold text-sm outline-none focus:border-blue-500 transition-all"
                                    />
                                    <span className="text-[9px] text-text-muted font-black uppercase tracking-widest">Active Deliveries Limit</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {role === 'superadmin' && (
                        <div className="p-6 bg-red-500/5 rounded-2xl border border-red-500/10 space-y-6">
                            <div className="flex items-center justify-between">
                                <h3 className="text-red-500 font-black uppercase text-xs tracking-widest flex items-center gap-2">
                                    <ShieldCheck className="size-4" />
                                    Maintenance Protocol
                                </h3>
                                <div className="bg-red-500/10 text-red-500 text-[8px] font-black px-2 py-1 rounded-full border border-red-500/20 uppercase">
                                    Superadmin Only
                                </div>
                            </div>

                            <div className="space-y-4">
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Master Security Pin</label>
                                    <div className="relative group">
                                        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-text-muted group-focus-within:text-primary transition-colors">
                                            <Hash size={16} />
                                        </div>
                                        <input
                                            type="password"
                                            maxLength={6}
                                            value={maintenancePin}
                                            onChange={(e) => setMaintenancePin(e.target.value)}
                                            placeholder="Enter New 4-6 Digit PIN"
                                            className="w-full bg-surface border border-border-subtle rounded-xl py-4 pl-12 pr-4 text-text-main font-bold text-lg outline-none focus:border-red-500 transition-all placeholder:text-[10px] placeholder:font-black placeholder:uppercase placeholder:tracking-widest"
                                        />
                                    </div>
                                    <p className="text-[9px] text-text-muted font-medium italic mt-1 px-1 leading-relaxed">
                                        This PIN is required for critical operations like resetting counters, deleting logs, or changing sensitive terminal settings.
                                    </p>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Daily Schedule */}
            <div className="bg-surface border border-border-subtle rounded-[1.5rem] md:rounded-[2.5rem] p-5 md:p-8 shadow-2xl">
                <div className="flex flex-col md:flex-row md:items-center justify-between mb-8 pb-4 border-b border-border-subtle gap-4">
                    <div className="flex flex-col md:flex-row md:items-center gap-4">
                        <div className="flex items-center gap-3">
                            <Calendar className="text-primary size-6" />
                            <h2 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight">Schedule</h2>
                        </div>
                        <button
                            type="button"
                            onClick={applyMondayToAll}
                            className="w-fit text-[9px] md:text-[10px] font-black text-primary px-3 py-2 rounded-lg border border-primary/20 hover:bg-primary/10 transition-colors uppercase tracking-widest flex items-center gap-2 cursor-pointer"
                        >
                            <Copy className="size-3" />
                            Apply Mon to All
                        </button>
                    </div>
                    <div className="flex items-center justify-between md:justify-end gap-4 w-full md:w-auto p-3 bg-surface-light rounded-xl border border-border-subtle">
                        <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest">Order Cutoff</label>
                        <div className="flex items-center gap-2">
                            <input
                                type="number"
                                value={settings.orderCutoffMinutes}
                                onChange={(e) => setSettings({ ...settings, orderCutoffMinutes: parseInt(e.target.value) })}
                                className="w-12 md:w-16 bg-surface-lighter border border-border-subtle rounded-lg p-2 text-text-main text-center font-bold text-xs"
                            />
                            <span className="text-[10px] text-text-muted font-bold uppercase">Mins</span>
                        </div>
                    </div>
                </div>

                <div className="space-y-3 md:space-y-4">
                    {DAYS_LIST.map(day => (
                        <div key={day} className={`flex flex-col lg:grid lg:grid-cols-4 gap-4 p-4 md:p-6 rounded-2xl md:rounded-3xl border transition-all ${settings.operatingDays[day].isOpen ? 'bg-surface-light border-border-subtle' : 'bg-red-500/5 border-red-500/10 opacity-60 grayscale'
                            }`}>
                            <div className="flex items-center justify-between lg:justify-start gap-4">
                                <div className="flex items-center gap-3">
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={settings.operatingDays[day].isOpen}
                                            onChange={(e) => updateDaySchedule(day, 'isOpen', e.target.checked)}
                                            className="sr-only peer"
                                        />
                                        <div className="w-10 h-5.5 bg-gray-400 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4.5 after:w-4.5 after:transition-all peer-checked:bg-primary"></div>
                                    </label>
                                    <span className="text-xs md:text-sm font-black text-text-main uppercase tracking-wide">{day}</span>
                                </div>
                                <span className={`lg:hidden text-[8px] font-black px-2 py-1 rounded-full border ${settings.operatingDays[day].isOpen ? 'bg-primary/10 border-primary/20 text-primary' : 'bg-red-500/10 border-red-500/20 text-red-500'
                                    } uppercase tracking-widest`}>
                                    {settings.operatingDays[day].isOpen ? 'Open' : 'Holiday'}
                                </span>
                            </div>

                            <div className="grid grid-cols-2 lg:contents gap-4">
                                <div className="space-y-1">
                                    <label className="text-[8px] font-bold text-text-muted uppercase">Open</label>
                                    <input
                                        type="time"
                                        disabled={!settings.operatingDays[day].isOpen}
                                        value={settings.operatingDays[day].openingTime}
                                        onChange={(e) => updateDaySchedule(day, 'openingTime', e.target.value)}
                                        className="w-full bg-surface-lighter border border-border-subtle rounded-xl p-2.5 text-text-main font-bold text-xs"
                                    />
                                </div>

                                <div className="space-y-1">
                                    <label className="text-[8px] font-bold text-text-muted uppercase">Close</label>
                                    <input
                                        type="time"
                                        disabled={!settings.operatingDays[day].isOpen}
                                        value={settings.operatingDays[day].closingTime}
                                        onChange={(e) => updateDaySchedule(day, 'closingTime', e.target.value)}
                                        className="w-full bg-surface-lighter border border-border-subtle rounded-xl p-2.5 text-text-main font-bold text-xs"
                                    />
                                </div>
                            </div>

                            <div className="hidden lg:flex items-center justify-end">
                                <span className={`text-[10px] font-black px-3 py-1.5 rounded-full border ${settings.operatingDays[day].isOpen ? 'bg-primary/10 border-primary/20 text-primary' : 'bg-red-500/10 border-red-500/20 text-red-500'
                                    } uppercase tracking-widest`}>
                                    {settings.operatingDays[day].isOpen ? 'Operational' : 'Holiday'}
                                </span>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* Kitchen Sections */}
            <FeatureToggle feature="kitchenSections">
                <div className="bg-surface border border-border-subtle rounded-[1.5rem] md:rounded-[2.5rem] p-5 md:p-8 shadow-2xl relative overflow-hidden group">
                    <div className="flex items-center gap-3 mb-6 pb-4 border-b border-border-subtle">
                        <ChefHat className="text-primary size-6" />
                        <h2 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight">Kitchen Workflow</h2>
                    </div>
                    <KitchenSections />
                </div>
            </FeatureToggle>



            {/* Success Message Mobile */}
            {
                message && (
                    <div className={`fixed bottom-6 left-4 right-4 md:left-1/2 md:right-auto md:-translate-x-1/2 flex items-center justify-center gap-3 px-6 py-4 rounded-2xl border backdrop-blur-xl animate-in fade-in slide-in-from-bottom-4 z-[100] ${message.includes('success') || message.includes('applied') || message.includes('OPEN') || message.includes('CLOSED') ? 'bg-green-500/10 border-green-500/20 text-green-500' : 'bg-red-500/10 border-red-500/20 text-red-500'
                        }`}>
                        {message.includes('success') || message.includes('applied') || message.includes('OPEN') || message.includes('CLOSED') ? <CheckCircle2 className="size-4" /> : <AlertCircle className="size-4" />}
                        <span className="text-xs font-bold">{message}</span>
                    </div>
                )
            }

            {/* Modals */}
            <ConfirmationModal
                isOpen={showStatusConfirm}
                onClose={() => setShowStatusConfirm(false)}
                onConfirm={confirmStatusToggle}
                title={tempStatusToggle ? "Open Restaurant?" : "Close Restaurant?"}
                message={tempStatusToggle ? "Are you sure you want to open the restaurant for orders?" : "Caution: This will stop all incoming orders immediately. Are you sure?"}
                confirmText={tempStatusToggle ? "Open Now" : "Close Now"}
                variant={tempStatusToggle ? "primary" : "danger"}
            />

            <ConfirmationModal
                isOpen={showSaveConfirm}
                onClose={() => setShowSaveConfirm(false)}
                onConfirm={performSave}
                title="Save Changes"
                message="Are you sure you want to update the restaurant operational parameters?"
                confirmText="Yes, Save All"
                variant="primary"
                isLoading={saving}
            />

            <ResetCounterModal
                isOpen={showCounterResetConfirm}
                onClose={() => setShowCounterResetConfirm(false)}
                onConfirm={handleResetCounter}
                isLoading={isResetting}
                currentCount={currentCounter}
            />
        </div>
    );
}
