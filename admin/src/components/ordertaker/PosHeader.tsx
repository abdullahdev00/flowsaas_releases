import { useState, memo, type FC, type RefObject } from 'react';
import { UserCheck } from 'lucide-react';
import { useConfig } from '../../context/ConfigContext';
import { usePlan } from '../../context/PlanContext';
import {
    Utensils,
    ShoppingBag,
    Bike,
    X,
    History,
    UserPlus,
    Maximize,
    Minimize,
    ChevronDown,
    Settings,
    Wallet,
    Check
} from 'lucide-react';
import type { OrderType, Table, Customer, DeliveryPartner } from './types';
import CustomerModal from '../ui/ordertaker/CustomerModal';

interface PosHeaderProps {
    orderType: OrderType;
    setOrderType: (type: OrderType) => void;
    tableNumber: string;
    setTableNumber: (num: string) => void;
    tables: Table[];
    selectedCustomer: Customer | null;
    setSelectedCustomer: (customer: Customer | null) => void;
    customerSearchQuery: string;
    setCustomerSearchQuery: (query: string) => void;
    onSearchCustomers: (query: string) => void;
    isCustomerLoading: boolean;
    showCustomerSearch: boolean;
    setShowCustomerSearch: (show: boolean) => void;
    filteredCustomers: Customer[];
    formData: {
        fullName: string;
        phoneNumber: string;
        whatsappNumber: string;
        address: string;
    };
    setFormData: (data: any) => void;
    searchRef: RefObject<HTMLDivElement>;
    onShowActiveOrders: () => void;
    activeOrdersCount: number;
    isFullScreen: boolean;
    setIsFullScreen: (val: boolean) => void;
    isDetailsHidden: boolean;
    setIsDetailsHidden: (val: boolean) => void;
    stationConfig: {
        requireTableForDineIn: boolean;
        showWallet?: boolean;
        showServeQueue?: boolean;
        showPartnerDropdown?: boolean;
    };
    onOpenSettings: () => void;
    restaurantSettings: any;
    deliveryMethodAccess?: string[];
    onCreateCustomer?: () => void;
    isCreatingCustomer?: boolean;
    onUpdateCustomer?: () => void;
    isUpdatingCustomer?: boolean;
    customerActionStatus?: 'idle' | 'loading' | 'success' | 'error';
    onOpenCustomerEditModal?: () => void;
    onOpenLedgerModal?: () => void;
    onShowServeQueue?: () => void;
    readyOrdersCount?: number;
    onShowWallet?: () => void;
    canAssignStaff?: boolean;
    isCustomerModalOpen?: boolean;
    setIsCustomerModalOpen?: (open: boolean) => void;
    deliveryPartners: DeliveryPartner[];
    selectedPartner: DeliveryPartner | null;
    setSelectedPartner: (partner: DeliveryPartner | null) => void;
}

const PosHeader: FC<PosHeaderProps> = memo(({
    orderType,
    setOrderType,
    tableNumber,
    setTableNumber,
    tables = [],
    selectedCustomer,
    setSelectedCustomer,
    customerSearchQuery,
    setCustomerSearchQuery,
    onSearchCustomers,
    isCustomerLoading,
    showCustomerSearch,
    setShowCustomerSearch,
    filteredCustomers = [],
    formData,
    setFormData,
    searchRef,
    onShowActiveOrders,
    activeOrdersCount,
    isFullScreen,
    setIsFullScreen,
    stationConfig,
    onOpenSettings,
    restaurantSettings,
    deliveryMethodAccess,
    onCreateCustomer,
    isCreatingCustomer,
    onUpdateCustomer,
    isUpdatingCustomer,
    customerActionStatus = 'idle',
    onOpenCustomerEditModal,
    onOpenLedgerModal,
    onShowServeQueue,
    readyOrdersCount = 0,
    onShowWallet,
    canAssignStaff = false,
    deliveryPartners = [],
    selectedPartner,
    setSelectedPartner,
    isCustomerModalOpen: externalIsCustomerModalOpen,
    setIsCustomerModalOpen: externalSetIsCustomerModalOpen,
}) => {
    const { features } = useConfig();
    const { plan } = usePlan();
    const [isTypeDropdownOpen, setIsTypeDropdownOpen] = useState(false);
    const [localIsCustomerModalOpen, setLocalIsCustomerModalOpen] = useState(false);
    const isCustomerModalOpen = externalIsCustomerModalOpen !== undefined ? externalIsCustomerModalOpen : localIsCustomerModalOpen;
    const setIsCustomerModalOpen = externalSetIsCustomerModalOpen !== undefined ? externalSetIsCustomerModalOpen : setLocalIsCustomerModalOpen;

    return (
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 lg:gap-3 bg-surface py-2 lg:py-2.5 px-3 lg:px-5 rounded-2xl lg:rounded-3xl border border-border-subtle shadow-2xl">
            {/* Left Side: Order Type Dropdown + Action Buttons + Table/Partner selection */}
            <div className="flex flex-wrap items-center gap-2 lg:gap-3 flex-1">
                {/* Row 1: Type Dropdown */}
                <div className="relative">
                    <button
                        onClick={() => setIsTypeDropdownOpen(!isTypeDropdownOpen)}
                        className="group flex items-center gap-2.5 px-3 lg:px-4 py-2 lg:py-2.5 bg-surface-light border border-border-subtle rounded-xl lg:rounded-2xl text-[10px] lg:text-xs font-black transition-all uppercase tracking-[0.2em] shadow-lg cursor-pointer min-w-[130px] lg:min-w-[160px] justify-between hover:border-primary/50"
                    >
                        <div className="flex items-center gap-2">
                            {(() => {
                                const active = [
                                    { id: 'dine_in', label: features.scanCentricMode ? 'Walk-in' : 'Dine-In', icon: features.scanCentricMode ? UserCheck : Utensils },
                                    { id: 'pickup', label: 'Pickup', icon: ShoppingBag },
                                    { id: 'delivery', label: 'Delivery', icon: Bike }
                                ].find(t => t.id === orderType);
                                if (!active) return null;
                                return (
                                    <>
                                        <active.icon className="w-3.5 h-3.5 text-primary" />
                                        <span className="text-text-main">{active.label}</span>
                                    </>
                                );
                            })()}
                        </div>
                        <ChevronDown className={`w-3.5 h-3.5 text-text-muted transition-transform duration-300 ${isTypeDropdownOpen ? 'rotate-180' : ''}`} />
                    </button>

                    {isTypeDropdownOpen && (
                        <>
                            <div
                                className="fixed inset-0 z-[90]"
                                onClick={() => setIsTypeDropdownOpen(false)}
                            />
                            <div className="absolute top-full left-0 mt-1.5 w-full min-w-[180px] bg-surface border border-border-subtle rounded-2xl shadow-2xl p-1 z-[100] animate-in fade-in slide-in-from-top-2 duration-200">
                                {[
                                    { id: 'dine_in', label: features.scanCentricMode ? 'Walk-in' : 'Dine-In', icon: features.scanCentricMode ? UserCheck : Utensils, key: 'dineIn', color: 'text-amber-500' },
                                    { id: 'pickup', label: 'Pickup', icon: ShoppingBag, key: 'pickup', color: 'text-blue-500' },
                                    { id: 'delivery', label: 'Delivery', icon: Bike, key: 'delivery', color: 'text-green-500' }
                                ].filter(type => {
                                    const isMethodEnabled = !restaurantSettings?.orderMethods ||
                                        restaurantSettings.orderMethods[type.key as keyof typeof restaurantSettings.orderMethods];
                                    if (!isMethodEnabled) return false;
                                    if (deliveryMethodAccess && deliveryMethodAccess.length > 0) {
                                        return deliveryMethodAccess.includes(type.id);
                                    }
                                    return true;
                                }).map(type => (
                                    <button
                                        key={type.id}
                                        onClick={() => {
                                            setOrderType(type.id as OrderType);
                                            setIsTypeDropdownOpen(false);
                                        }}
                                        className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl transition-all cursor-pointer group/item ${orderType === type.id
                                            ? 'bg-primary/10 border border-primary/20 text-primary'
                                            : 'hover:bg-surface-lighter border border-transparent text-text-main'
                                            }`}
                                    >
                                        <div className={`p-1.5 rounded-lg ${orderType === type.id ? 'bg-primary text-black' : 'bg-surface-lighter text-text-muted group-hover/item:text-text-main group-hover/item:bg-surface-dark'}`}>
                                            <type.icon className="w-3.5 h-3.5" />
                                        </div>
                                        <div className="flex flex-col items-start translate-y-[-1px]">
                                            <span className={`text-[9px] font-black uppercase tracking-widest ${orderType === type.id ? 'text-primary' : 'text-text-main'}`}>
                                                {type.label}
                                            </span>
                                            <span className="text-[7px] font-bold text-text-muted uppercase tracking-tight">Select for {type.label.toLowerCase()}</span>
                                        </div>
                                        {orderType === type.id && (
                                            <div className="ml-auto">
                                                <Check className="w-3 h-3 text-primary" strokeWidth={3} />
                                            </div>
                                        )}
                                    </button>
                                ))}
                            </div>
                        </>
                    )}
                </div>

                {/* Utility Buttons (Mobile Only) */}
                <div className="flex sm:hidden bg-surface-lighter/50 rounded-xl border border-border-subtle overflow-hidden shrink-0 shadow-sm ml-auto">
                    <button
                        onClick={onOpenSettings}
                        title="Station Settings"
                        className="flex items-center justify-center p-2 transition-all cursor-pointer border-r border-border-subtle text-text-muted hover:text-primary hover:bg-surface-light"
                    >
                        <Settings className="w-3.5 h-3.5" />
                    </button>

                    <button
                        onClick={() => setIsCustomerModalOpen(true)}
                        title="Customer Information"
                        className={`flex items-center justify-center p-2 transition-all cursor-pointer border-r border-border-subtle ${selectedCustomer
                            ? 'bg-primary/20 text-primary'
                            : 'text-text-muted hover:text-text-main hover:bg-surface-light'
                            }`}
                    >
                        {selectedCustomer ? <UserCheck className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                    </button>

                    <button
                        onClick={() => setIsFullScreen(!isFullScreen)}
                        title={isFullScreen ? "Exit Fullscreen" : "Enter Fullscreen"}
                        className={`flex items-center justify-center p-2 transition-all cursor-pointer ${isFullScreen
                            ? 'bg-amber-500/20 text-amber-500'
                            : 'text-text-muted hover:text-text-main hover:bg-surface-light'
                            }`}
                    >
                        {isFullScreen ? <Minimize className="w-3.5 h-3.5" /> : <Maximize className="w-3.5 h-3.5" />}
                    </button>
                </div>

                {/* Row 2: Actions + Table Selection */}
                <div className="flex items-center gap-2 lg:gap-3 w-full sm:w-auto">
                    <div className="flex bg-surface-lighter/50 p-0.5 rounded-xl border border-border-subtle shadow-inner gap-0.5">
                        <button
                            onClick={onShowActiveOrders}
                            className="relative flex items-center justify-center size-8 lg:size-9.5 bg-surface rounded-lg text-text-muted hover:text-text-main transition-all cursor-pointer group border border-transparent hover:border-border-subtle"
                            title="Active Orders"
                        >
                            <History className="w-3.5 h-3.5 group-hover:rotate-12 transition-transform" />
                            {activeOrdersCount > 0 && (
                                <span className="absolute -top-1 -right-1 size-4 bg-primary text-black font-black text-[9px] flex items-center justify-center rounded-full animate-bounce shadow-lg shadow-primary/20">
                                    {activeOrdersCount}
                                </span>
                            )}
                        </button>

                        {stationConfig.showServeQueue && (!plan?.businessType || plan?.businessType === 'restaurant') && (
                            <button
                                onClick={onShowServeQueue}
                                className={`relative flex items-center justify-center size-8 lg:size-9.5 rounded-lg transition-all cursor-pointer group border ${readyOrdersCount > 0 ? 'bg-primary/20 text-primary border-primary animate-pulse shadow-lg shadow-primary/20' : 'bg-surface text-text-muted hover:text-text-main border-transparent hover:border-border-subtle'}`}
                                title="Serve Queue"
                            >
                                <Utensils className={`w-3.5 h-3.5 ${readyOrdersCount > 0 ? '' : 'group-hover:rotate-12 transition-transform'}`} />
                                {readyOrdersCount > 0 && (
                                    <span className="absolute -top-1 -right-1 size-4 bg-red-500 text-white font-black text-[9px] flex items-center justify-center rounded-full shadow-lg shadow-red-500/20">
                                        {readyOrdersCount}
                                    </span>
                                )}
                            </button>
                        )}

                        {/* Wallet Button */}
                        {canAssignStaff && stationConfig.showWallet && plan?.allowedPermissions?.includes('staff') && (
                            <button
                                onClick={onShowWallet}
                                className="relative flex items-center justify-center size-8 lg:size-9.5 bg-surface border border-transparent hover:border-border-subtle rounded-lg text-text-muted hover:text-primary transition-all cursor-pointer group"
                                title="Wallet"
                            >
                                <Wallet className="w-3.5 h-3.5 group-hover:scale-110 transition-transform" />
                            </button>
                        )}
                    </div>

                    {orderType === 'dine_in' && stationConfig.requireTableForDineIn && tables.length > 0 && (
                        <div className="flex items-center gap-1.5 px-0.5">
                            <div className="relative flex-1 sm:flex-none">
                                <select
                                    id="table-number-select"
                                    name="tableNumber"
                                    aria-label="Select Table Number"
                                    value={tableNumber}
                                    onChange={(e) => setTableNumber(e.target.value)}
                                    className="w-full sm:w-28 lg:w-36 bg-surface border border-border-subtle rounded-xl py-1.5 lg:py-2 pl-3 pr-8 text-text-main font-black focus:border-primary focus:ring-1 focus:ring-primary/20 outline-none text-[11px] lg:text-xs cursor-pointer appearance-none transition-all shadow-xl"
                                >
                                    <option value="" className="bg-surface">TABLE</option>
                                    {tables.filter(t => t.isActive).map(t => (
                                        <option
                                            key={t.id}
                                            value={t.number}
                                            className="bg-surface text-text-main"
                                        >
                                            #{t.number}
                                        </option>
                                    ))}
                                </select>
                                <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 text-primary opacity-50 pointer-events-none w-3.5 h-3.5" />
                            </div>
                        </div>
                    )}

                    {Array.isArray(deliveryPartners) && deliveryPartners.length > 0 && stationConfig?.showPartnerDropdown !== false && (
                        <div className="flex items-center gap-1.5 px-0.5">
                            <div className="relative flex-1 sm:flex-none">
                                <select
                                    id="partner-select"
                                    name="partner"
                                    aria-label="Select Delivery Partner"
                                    value={selectedPartner?.id || ''}
                                    onChange={(e) => {
                                        const partner = deliveryPartners.find(p => p.id === e.target.value);
                                        setSelectedPartner(partner || null);
                                    }}
                                    className={`w-full sm:w-28 lg:w-36 bg-surface border rounded-xl py-1.5 lg:py-2 pl-3 pr-8 font-black focus:ring-1 focus:ring-primary/20 outline-none text-[11px] lg:text-xs cursor-pointer appearance-none transition-all shadow-xl ${selectedPartner ? 'border-primary text-primary' : 'border-border-subtle text-text-main'}`}
                                >
                                    <option value="" className="bg-surface">DIRECT</option>
                                    {deliveryPartners.filter(p => p.isActive !== false).map(p => (
                                        <option
                                            key={p.id}
                                            value={p.id}
                                            className="bg-surface text-text-main"
                                        >
                                            {p.name.toUpperCase()}
                                        </option>
                                    ))}
                                </select>
                                <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 text-primary opacity-50 pointer-events-none w-3.5 h-3.5" />
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Right Side: Selected Customer Badge + Utility Buttons */}
            <div className="flex items-center justify-between lg:justify-end gap-2.5 shrink-0">
                {selectedCustomer && (
                    <div className="flex items-center gap-1.5 px-2.5 py-1 bg-primary/10 border border-primary/20 rounded-xl text-[9px] lg:text-[11px] font-black uppercase text-primary tracking-wider animate-in fade-in zoom-in-95 duration-200 animate-pulse">
                        <span className="truncate max-w-[120px] lg:max-w-[180px]">
                            👤 {selectedCustomer.displayName || selectedCustomer.phoneNumber}
                        </span>
                        <button
                            onClick={() => {
                                setSelectedCustomer(null);
                                setCustomerSearchQuery('');
                                setFormData((prev: any) => ({
                                    ...prev,
                                    fullName: '',
                                    phoneNumber: '',
                                    whatsappNumber: '',
                                    address: ''
                                }));
                            }}
                            className="hover:text-red-500 transition-colors p-0.5 rounded-full hover:bg-red-500/10 cursor-pointer"
                            title="Clear Customer"
                        >
                            <X className="w-3 h-3" />
                        </button>
                    </div>
                )}

                <div className="hidden sm:flex bg-surface-light rounded-xl border border-border-subtle overflow-hidden shrink-0">
                    <button
                        onClick={onOpenSettings}
                        title="Station Settings"
                        className="flex items-center justify-center p-2 lg:p-2.5 transition-all cursor-pointer border-r border-border-subtle text-text-muted hover:text-primary hover:bg-surface-light relative"
                    >
                        <Settings className="w-3.5 h-3.5 lg:w-4 lg:h-4" />
                    </button>

                    <button
                        onClick={() => setIsCustomerModalOpen(true)}
                        title="Customer Information"
                        className={`flex items-center justify-center p-2 lg:p-2.5 transition-all cursor-pointer border-r border-border-subtle ${selectedCustomer
                            ? 'bg-primary/20 text-primary hover:bg-primary/30'
                            : 'text-text-muted hover:text-text-main hover:bg-surface-light'
                            }`}
                    >
                        {selectedCustomer ? (
                            <UserCheck className="w-3.5 h-3.5 lg:w-4 lg:h-4" />
                        ) : (
                            <UserPlus className="w-3.5 h-3.5 lg:w-4 lg:h-4" />
                        )}
                    </button>

                    <button
                        onClick={() => setIsFullScreen(!isFullScreen)}
                        title={isFullScreen ? "Exit Fullscreen" : "Enter Fullscreen"}
                        className={`flex items-center justify-center p-2 lg:p-2.5 transition-all cursor-pointer ${isFullScreen
                            ? 'bg-amber-500/20 text-amber-500'
                            : 'text-text-muted hover:text-text-main hover:bg-surface-light'
                            }`}
                    >
                        {isFullScreen ? <Minimize className="w-3.5 h-3.5 lg:w-4 lg:h-4" /> : <Maximize className="w-3.5 h-3.5 lg:w-4 lg:h-4" />}
                    </button>
                </div>
            </div>

            {/* Customer Modal Component */}
            <CustomerModal
                isOpen={isCustomerModalOpen}
                onClose={() => setIsCustomerModalOpen(false)}
                orderType={orderType}
                selectedCustomer={selectedCustomer}
                setSelectedCustomer={setSelectedCustomer}
                customerSearchQuery={customerSearchQuery}
                setCustomerSearchQuery={setCustomerSearchQuery}
                onSearchCustomers={onSearchCustomers}
                isCustomerLoading={isCustomerLoading}
                showCustomerSearch={showCustomerSearch}
                setShowCustomerSearch={setShowCustomerSearch}
                filteredCustomers={filteredCustomers}
                formData={formData}
                setFormData={setFormData}
                searchRef={searchRef}
                onCreateCustomer={onCreateCustomer}
                isCreatingCustomer={isCreatingCustomer}
                onUpdateCustomer={onUpdateCustomer}
                isUpdatingCustomer={isUpdatingCustomer}
                customerActionStatus={customerActionStatus}
                onOpenCustomerEditModal={onOpenCustomerEditModal}
                onOpenLedgerModal={onOpenLedgerModal}
            />
        </div>
    );
});

export default PosHeader;
