import { useState, useCallback, useEffect, memo, type FC, type RefObject, type KeyboardEvent } from 'react';
import { useSpeechToText } from '../../hooks/useSpeechToText';
import {
    Utensils,
    ShoppingBag,
    Bike,
    Edit,
    X,
    History,
    UserPlus,
    Maximize,
    Minimize,
    Search,
    PlusCircle,
    MapPin,
    ChevronDown,
    Loader2,
    Settings,
    Mic,
    MicOff,
    Check,
    AlertCircle,
    Wallet
} from 'lucide-react';
import type { OrderType, Table, Customer } from './types';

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
    isEditing: boolean;
    onCancelEdit: () => void;
    isFullScreen: boolean;
    setIsFullScreen: (val: boolean) => void;
    isDetailsHidden: boolean;
    setIsDetailsHidden: (val: boolean) => void;
    stationConfig: {
        requireTableForDineIn: boolean;
        showWallet?: boolean;
        showServeQueue?: boolean;
    };
    onOpenSettings: () => void;
    restaurantSettings: any;
    deliveryMethodAccess?: string[];
    onCreateCustomer?: () => void;
    isCreatingCustomer?: boolean;
    onUpdateCustomer?: () => void;
    isUpdatingCustomer?: boolean;
    customerActionStatus?: 'idle' | 'loading' | 'success' | 'error';
    onShowServeQueue?: () => void;
    readyOrdersCount?: number;
    onShowWallet?: () => void;
    canAssignStaff?: boolean;
    isOnline?: boolean;
}

const PosHeader: FC<PosHeaderProps> = memo(({
    orderType,
    setOrderType,
    tableNumber,
    setTableNumber,
    tables,
    selectedCustomer,
    setSelectedCustomer,
    customerSearchQuery,
    setCustomerSearchQuery,
    onSearchCustomers,
    isCustomerLoading,
    showCustomerSearch,
    setShowCustomerSearch,
    filteredCustomers,
    formData,
    setFormData,
    searchRef,
    onShowActiveOrders,
    activeOrdersCount,
    isEditing,
    onCancelEdit,
    isFullScreen,
    setIsFullScreen,
    isDetailsHidden,
    setIsDetailsHidden,
    stationConfig,
    onOpenSettings,
    restaurantSettings,
    deliveryMethodAccess,
    onCreateCustomer,
    isCreatingCustomer,
    onUpdateCustomer,
    isUpdatingCustomer,
    customerActionStatus = 'idle',
    onShowServeQueue,
    readyOrdersCount = 0,
    onShowWallet,
    canAssignStaff = false,
    isOnline = true
}) => {
    const [focusedIndex, setFocusedIndex] = useState(-1);
    const [activeSpeechField, setActiveSpeechField] = useState<string | null>(null);

    // Debounced search logic: Trigger search if user stops typing for 1 second
    useEffect(() => {
        const cleanVal = customerSearchQuery.trim();
        if (!cleanVal || selectedCustomer) return;

        const timer = setTimeout(() => {
            onSearchCustomers(cleanVal);
        }, 1000);

        return () => clearTimeout(timer);
    }, [customerSearchQuery, onSearchCustomers, selectedCustomer]);

    const handleInputChange = (val: string) => {
        setCustomerSearchQuery(val);
        setFocusedIndex(-1);

        const cleanVal = val.trim();
        if (!cleanVal) {
            setShowCustomerSearch(false);
            return;
        }
    };

    const handleSpeechResult = useCallback((transcript: string, isFinal: boolean) => {
        if (!isFinal || !activeSpeechField) return;

        if (activeSpeechField === 'search') {
            handleInputChange(transcript);
        } else if (activeSpeechField === 'fullName') {
            setFormData({ ...formData, fullName: transcript });
        } else if (activeSpeechField === 'phoneNumber') {
            // Clean phone number: remove non-digits
            const digits = transcript.replace(/\D/g, '');
            setFormData({ ...formData, phoneNumber: digits });
        } else if (activeSpeechField === 'address') {
            setFormData({ ...formData, address: transcript });
        }

        setActiveSpeechField(null);
    }, [activeSpeechField, formData, setFormData]);

    const { isListening, isSupported, startListening } = useSpeechToText(handleSpeechResult);

    const triggerSpeech = (field: string) => {
        setActiveSpeechField(field);
        startListening();
    };


    const handleSelectCustomer = (customer: Customer) => {
        setSelectedCustomer(customer);
        setShowCustomerSearch(false);
        setCustomerSearchQuery('');
        setFocusedIndex(-1);

        setFormData((prev: any) => ({
            ...prev,
            fullName: customer.displayName || '',
            phoneNumber: customer.phoneNumber || '',
            whatsappNumber: customer.whatsappNumber || '',
            address: (customer.addresses && customer.addresses.length > 0)
                ? (customer.addresses[0].address || customer.addresses[0])
                : prev.address
        }));
    };

    const handleFieldNavigation = (e: React.KeyboardEvent<HTMLInputElement>, prevId?: string, nextId?: string) => {
        const input = e.currentTarget;
        const isAtEnd = input.selectionStart === input.value.length;
        const isAtStart = input.selectionStart === 0;

        if (e.key === 'ArrowRight' && isAtEnd && nextId) {
            e.preventDefault();
            document.getElementById(nextId)?.focus();
        } else if (e.key === 'ArrowLeft' && isAtStart && prevId) {
            e.preventDefault();
            document.getElementById(prevId)?.focus();
        } else if (e.key === 'Enter' && nextId) {
            e.preventDefault();
            document.getElementById(nextId)?.focus();
        }
    };

    const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setFocusedIndex(prev => Math.min(prev + 1, filteredCustomers.length - 1));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setFocusedIndex(prev => Math.max(prev - 1, 0));
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (focusedIndex >= 0 && filteredCustomers[focusedIndex]) {
                handleSelectCustomer(filteredCustomers[focusedIndex]);
            } else if (customerSearchQuery) {
                onSearchCustomers(customerSearchQuery);
            } else {
                // If search is empty, move to next field
                document.getElementById('customer-fullname')?.focus();
            }
        } else if (e.key === 'ArrowRight' && !customerSearchQuery) {
            document.getElementById('customer-fullname')?.focus();
        } else if (e.key === 'Escape') {
            setShowCustomerSearch(false);
            setFocusedIndex(-1);
        } else if ((e.key === 'Backspace' || e.key === 'Delete') && selectedCustomer) {
            setSelectedCustomer(null);
            setCustomerSearchQuery('');
            setFormData((prev: any) => ({
                ...prev,
                fullName: '',
                phoneNumber: '',
                whatsappNumber: '',
                address: ''
            }));
        }
    };

    return (
        <div className="flex flex-col gap-2.5 lg:gap-5 bg-surface p-3 lg:p-7 rounded-2xl lg:rounded-3xl border border-border-subtle shadow-2xl">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 lg:gap-8">
                <div className="flex bg-dark/40 p-1 rounded-xl border border-border-subtle overflow-x-auto no-scrollbar min-w-0 flex-shrink">
                    {[
                        { id: 'dine_in', label: 'Dine-In', icon: Utensils, key: 'dineIn' },
                        { id: 'pickup', label: 'Pickup', icon: ShoppingBag, key: 'pickup' },
                        { id: 'delivery', label: 'Delivery', icon: Bike, key: 'delivery' }
                    ].filter(type => {
                        // 1. Check Global Restaurant Settings
                        const isMethodEnabled = !restaurantSettings?.orderMethods ||
                            restaurantSettings.orderMethods[type.key as keyof typeof restaurantSettings.orderMethods];

                        if (!isMethodEnabled) return false;

                        // 2. Check Staff Permissions (if restricted)
                        if (deliveryMethodAccess && deliveryMethodAccess.length > 0) {
                            return deliveryMethodAccess.includes(type.id);
                        }

                        return true;
                    }).map(type => (
                        <button
                            key={type.id}
                            disabled={isEditing}
                            onClick={() => setOrderType(type.id as OrderType)}
                            className={`flex items-center gap-1.5 px-3 lg:px-6 py-2.5 lg:py-3.5 rounded-lg text-[9px] lg:text-sm font-bold transition-all uppercase tracking-widest whitespace-nowrap cursor-pointer ${orderType === type.id
                                ? 'bg-primary text-black'
                                : 'text-text-muted hover:text-text-main'
                                } ${isEditing ? 'opacity-50 cursor-not-allowed' : ''}`}
                        >
                            <type.icon className="w-3.5 h-3.5 lg:w-[18px] lg:h-[18px]" />
                            {type.label}
                        </button>
                    ))}
                </div>

                {isEditing ? (
                    <div className="flex items-center gap-3 bg-primary/10 border border-primary/20 px-5 py-3 rounded-xl">
                        <Edit className="w-4 h-4 text-primary animate-pulse" />
                        <span className="text-xs font-black text-primary uppercase tracking-widest">Editing Mode Active</span>
                        <button
                            onClick={onCancelEdit}
                            className="bg-red-500/10 hover:bg-red-500/20 text-red-500 p-1.5 rounded-lg transition-all cursor-pointer"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                ) : (
                    <div className="flex items-center gap-2 lg:gap-4">
                        <div className="flex bg-surface-lighter/50 p-1 rounded-2xl border border-border-subtle shadow-inner gap-1">
                            <button
                                onClick={onShowActiveOrders}
                                className="relative flex items-center justify-center size-10 lg:size-12 bg-surface rounded-xl text-text-muted hover:text-text-main transition-all cursor-pointer group border border-transparent hover:border-border-subtle"
                                title="Active Orders"
                            >
                                <History className="w-4 h-4 group-hover:rotate-12 transition-transform" />
                                {activeOrdersCount > 0 && (
                                    <span className="absolute -top-1 -right-1 size-5 bg-primary text-black font-black text-[10px] flex items-center justify-center rounded-full animate-bounce shadow-lg shadow-primary/20">
                                        {activeOrdersCount}
                                    </span>
                                )}
                            </button>

                            {stationConfig.showServeQueue && (
                                <button
                                    onClick={onShowServeQueue}
                                    className={`relative flex items-center justify-center size-10 lg:size-12 rounded-xl transition-all cursor-pointer group border ${readyOrdersCount > 0 ? 'bg-primary/20 text-primary border-primary animate-pulse shadow-lg shadow-primary/20' : 'bg-surface text-text-muted hover:text-text-main border-transparent hover:border-border-subtle'}`}
                                    title="Serve Queue"
                                >
                                    <Utensils className={`w-4 h-4 ${readyOrdersCount > 0 ? '' : 'group-hover:rotate-12 transition-transform'}`} />
                                    {readyOrdersCount > 0 && (
                                        <span className="absolute -top-1 -right-1 size-5 bg-red-500 text-white font-black text-[10px] flex items-center justify-center rounded-full shadow-lg shadow-red-500/20">
                                            {readyOrdersCount}
                                        </span>
                                    )}
                                </button>
                            )}

                            {/* Wallet Button */}
                            {canAssignStaff && stationConfig.showWallet && (
                                <button
                                    onClick={onShowWallet}
                                    className="relative flex items-center justify-center size-10 lg:size-12 bg-surface border border-transparent hover:border-border-subtle rounded-xl text-text-muted hover:text-primary transition-all cursor-pointer group"
                                    title="Wallet"
                                >
                                    <Wallet className="w-4 h-4 group-hover:scale-110 transition-transform" />
                                </button>
                            )}
                        </div>

                        {orderType === 'dine_in' && stationConfig.requireTableForDineIn && tables.length > 0 && (
                            <div className="flex items-center gap-2 px-1">
                                <div className="relative flex-1 sm:flex-none">
                                    <select
                                        id="table-number-select"
                                        name="tableNumber"
                                        aria-label="Select Table Number"
                                        value={tableNumber}
                                        disabled={isEditing}
                                        onChange={(e) => setTableNumber(e.target.value)}
                                        className={`w-full sm:w-32 lg:w-40 bg-surface border border-border-subtle rounded-xl py-2.5 lg:py-3.5 pl-4 pr-10 text-text-main font-black focus:border-primary focus:ring-1 focus:ring-primary/20 outline-none text-[12px] lg:text-sm cursor-pointer appearance-none transition-all shadow-xl ${isEditing ? 'opacity-50 cursor-not-allowed' : ''}`}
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
                                    <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-primary opacity-50 pointer-events-none w-4 h-4" />
                                </div>
                            </div>
                        )}
                    </div>
                )}

                <div className="flex-1"></div>

                <div className="flex-1"></div>

                <div className="flex bg-surface-light rounded-xl border border-border-subtle overflow-hidden shrink-0">
                    <button
                        onClick={onOpenSettings}
                        title="Station Settings"
                        className="flex items-center justify-center p-2.5 lg:p-3.5 transition-all cursor-pointer border-r border-border-subtle text-text-muted hover:text-primary hover:bg-surface-light relative"
                    >
                        <Settings className="w-4 h-4 lg:w-[18px] lg:h-[18px]" />
                        <div className={`absolute -top-1 -right-1 size-2.5 rounded-full border-2 border-surface ${isOnline ? 'bg-green-500 shadow-lg shadow-green-500/50' : 'bg-red-500 animate-pulse shadow-lg shadow-red-500/50'}`}></div>
                    </button>


                    <button
                        onClick={() => setIsDetailsHidden(!isDetailsHidden)}
                        title={isDetailsHidden ? "Show Details" : "Hide Details"}
                        className={`flex items-center justify-center p-2.5 lg:p-3.5 transition-all cursor-pointer border-r border-border-subtle ${isDetailsHidden
                            ? 'bg-red-500/20 text-red-500'
                            : 'text-text-muted hover:text-text-main hover:bg-surface-light'
                            }`}
                    >
                        {isDetailsHidden ? <PlusCircle size={40} className="w-4 h-4" /> : <X size={40} className="w-4 h-4" />}
                    </button>

                    <button
                        onClick={() => setIsFullScreen(!isFullScreen)}
                        title={isFullScreen ? "Exit Fullscreen" : "Enter Fullscreen"}
                        className={`flex items-center justify-center p-2.5 lg:p-3.5 transition-all cursor-pointer ${isFullScreen
                            ? 'bg-amber-500/20 text-amber-500'
                            : 'text-text-muted hover:text-text-main hover:bg-surface-light'
                            }`}
                    >
                        {isFullScreen ? <Minimize className="w-4 h-4 lg:w-[18px] lg:h-[18px]" /> : <Maximize className="w-4 h-4 lg:w-[18px] lg:h-[18px]" />}
                    </button>
                </div>
            </div >

            {
                !isDetailsHidden && (
                    <div className="flex flex-col gap-2.5 lg:gap-4 animate-in fade-in slide-in-from-top-2 duration-300">
                        <div className="relative" ref={searchRef}>
                            <div className="flex items-center gap-2">
                                <div className="relative flex-1 group">
                                    <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 w-4 h-4 z-10">
                                        {isCustomerLoading ? <Loader2 className="animate-spin text-primary" size={16} /> : <Search size={16} />}
                                    </div>
                                    <input
                                        id="customer-search-input"
                                        name="customerSearch"
                                        aria-label="Search Customers"
                                        type="text"
                                        inputMode="search"
                                        enterKeyHint="search"
                                        value={selectedCustomer ? selectedCustomer.displayName : customerSearchQuery}
                                        onChange={(e) => handleInputChange(e.target.value)}
                                        onKeyDown={handleKeyDown}
                                        onFocus={() => customerSearchQuery && setShowCustomerSearch(true)}
                                        placeholder="Name or Phone Number..."
                                        className="w-full bg-dark/40 border border-border-subtle rounded-2xl py-3.5 lg:py-4.5 pl-10 pr-22 text-[10px] lg:text-sm text-text-main placeholder-text-muted focus:border-primary outline-none transition-all"
                                    />
                                    <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1 z-10">
                                        {isSupported && (
                                            <button
                                                onClick={() => triggerSpeech('search')}
                                                className={`p-1.5 rounded-lg transition-all cursor-pointer ${isListening && activeSpeechField === 'search' ? 'bg-red-500 text-white animate-pulse' : 'bg-primary/10 text-primary hover:bg-primary/20'}`}
                                                title="Voice Search"
                                            >
                                                {isListening && activeSpeechField === 'search' ? <MicOff size={14} /> : <Mic size={14} />}
                                            </button>
                                        )}
                                        {customerSearchQuery && (
                                            <button
                                                onClick={() => {
                                                    setCustomerSearchQuery('');
                                                    setSelectedCustomer(null);
                                                    setShowCustomerSearch(false);
                                                }}
                                                className="p-1.5 text-text-muted hover:text-red-500 cursor-pointer"
                                            >
                                                <X size={14} />
                                            </button>
                                        )}
                                        <button
                                            onClick={() => onSearchCustomers(customerSearchQuery)}
                                            className="p-1.5 bg-primary/10 hover:bg-primary/20 text-primary rounded-lg transition-all cursor-pointer"
                                            title="Start Search"
                                        >
                                            <Search size={14} />
                                        </button>
                                    </div>
                                </div>

                                {/* Dynamic Action Button Outside Right */}
                                {selectedCustomer ? (
                                    <button
                                        onClick={onUpdateCustomer}
                                        disabled={isUpdatingCustomer || (customerActionStatus !== 'idle' && customerActionStatus !== 'loading')}
                                        className={`flex items-center justify-center gap-2 h-[44px] lg:h-[54px] rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer shadow-lg shrink-0 ${customerActionStatus === 'success'
                                            ? 'bg-green-500 text-white shadow-green-500/20 px-3.5 lg:px-6'
                                            : customerActionStatus === 'error'
                                                ? 'bg-red-500 text-white shadow-red-500/20 px-3.5 lg:px-6'
                                                : selectedCustomer.isBlocked
                                                    ? 'bg-red-500/20 text-red-500 hover:bg-red-500/30 shadow-red-500/10 px-3.5 lg:px-6'
                                                    : 'bg-blue-500/20 text-blue-500 hover:bg-blue-500/30 shadow-blue-500/20 px-3.5 lg:px-6'
                                            }`}
                                        title={selectedCustomer.isBlocked ? 'Blocked User' : 'Update Profile'}
                                    >
                                        {customerActionStatus === 'loading' ? <Loader2 className="animate-spin" size={16} /> :
                                            customerActionStatus === 'success' ? <Check size={16} /> :
                                                customerActionStatus === 'error' ? <AlertCircle size={16} /> :
                                                    <Edit size={16} />}

                                        <span className="hidden lg:inline">
                                            {customerActionStatus === 'success' ? 'Saved!' :
                                                customerActionStatus === 'error' ? 'Failed' :
                                                    selectedCustomer.isBlocked ? 'Blocked User' : 'Update Profile'}
                                        </span>
                                    </button>
                                ) : (
                                    formData.fullName && formData.phoneNumber && onCreateCustomer && (
                                        <button
                                            onClick={onCreateCustomer}
                                            disabled={isCreatingCustomer || (customerActionStatus !== 'idle' && customerActionStatus !== 'loading')}
                                            className={`flex items-center justify-center gap-2 h-[44px] lg:h-[54px] rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all shadow-lg cursor-pointer shrink-0 px-3.5 lg:px-6 ${customerActionStatus === 'success'
                                                ? 'bg-green-500 text-white shadow-green-500/20'
                                                : customerActionStatus === 'error'
                                                    ? 'bg-red-500 text-white shadow-red-500/20'
                                                    : 'bg-primary text-black hover:bg-primary-dark shadow-primary/10'
                                                }`}
                                            title="Create Profile"
                                        >
                                            {customerActionStatus === 'loading' ? <Loader2 className="animate-spin" size={16} /> :
                                                customerActionStatus === 'success' ? <Check size={16} /> :
                                                    customerActionStatus === 'error' ? <AlertCircle size={16} /> :
                                                        <UserPlus size={16} />}
                                            <span className="hidden lg:inline">
                                                {customerActionStatus === 'success' ? 'Created!' :
                                                    customerActionStatus === 'error' ? 'Failed' :
                                                        'Create Profile'}
                                            </span>
                                        </button>
                                    )
                                )}
                            </div>

                            {showCustomerSearch && (
                                <div className="absolute top-full left-0 right-0 mt-2 bg-surface border border-border-subtle rounded-2xl shadow-2xl p-1 z-[100] max-h-64 overflow-y-auto custom-scrollbar">
                                    {filteredCustomers.length > 0 ? (
                                        filteredCustomers.map((c, index) => (
                                            <button
                                                key={c.id}
                                                onMouseEnter={() => setFocusedIndex(index)}
                                                onClick={() => handleSelectCustomer(c)}
                                                className={`w-full flex items-center justify-between p-3.5 rounded-xl transition-colors text-left cursor-pointer ${focusedIndex === index ? 'bg-primary/20 border border-primary/20' : 'hover:bg-surface-light border border-transparent'}`}
                                            >
                                                <div>
                                                    <p className="text-text-main font-bold text-[10px] lg:text-xs uppercase tracking-tight">{c.displayName || 'Anonymous'}</p>
                                                    <p className="text-[9px] text-text-muted font-bold tracking-widest">{c.phoneNumber}</p>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    {focusedIndex === index && <span className="text-[8px] font-black text-primary uppercase animate-pulse">Press Enter</span>}
                                                    <PlusCircle className="text-primary w-4 h-4" />
                                                </div>
                                            </button>
                                        ))
                                    ) : !isCustomerLoading && customerSearchQuery.trim() ? (
                                        <div className="p-8 text-center flex flex-col items-center gap-3 animate-in fade-in duration-300">
                                            <div className="size-12 rounded-2xl bg-surface-lighter flex items-center justify-center text-text-muted/40">
                                                <AlertCircle size={24} />
                                            </div>
                                            <div>
                                                <p className="text-text-main font-black text-[10px] uppercase tracking-[0.2em]">No customer found</p>
                                                <p className="text-text-muted text-[8px] font-bold uppercase tracking-widest mt-1">Try another name or number</p>
                                            </div>
                                        </div>
                                    ) : null}
                                </div>
                            )}

                        </div>

                        <div className="flex flex-col gap-2.5">
                            <div className="flex flex-col sm:flex-row gap-2.5">
                                <div className="relative w-full sm:w-1/2">
                                    <input
                                        id="customer-fullname"
                                        name="fullName"
                                        aria-label="Customer Full Name"
                                        type="text"
                                        placeholder="Full Name"
                                        value={formData.fullName}
                                        onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                                        onKeyDown={(e) => handleFieldNavigation(e, 'customer-search-input', 'customer-phone')}
                                        className="w-full bg-dark/40 border border-border-subtle rounded-2xl px-4 py-3.5 lg:py-4.5 text-[10px] lg:text-sm text-text-main focus:border-primary outline-none transition-all pr-12"
                                    />
                                    {isSupported && (
                                        <button
                                            onClick={() => triggerSpeech('fullName')}
                                            className={`absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-xl transition-all cursor-pointer ${isListening && activeSpeechField === 'fullName' ? 'bg-red-500 text-white animate-pulse' : 'text-text-muted hover:text-primary'}`}
                                            title="Voice Input"
                                        >
                                            {isListening && activeSpeechField === 'fullName' ? <MicOff size={14} /> : <Mic size={14} />}
                                        </button>
                                    )}
                                </div>
                                <div className="relative w-full sm:w-1/2">
                                    <input
                                        id="customer-phone"
                                        name="phoneNumber"
                                        aria-label="Customer Phone Number"
                                        type="text"
                                        placeholder="Phone Number"
                                        value={formData.phoneNumber}
                                        onChange={(e) => setFormData({ ...formData, phoneNumber: e.target.value })}
                                        onKeyDown={(e) => handleFieldNavigation(e, 'customer-fullname', orderType === 'delivery' ? 'delivery-address' : undefined)}
                                        className="w-full bg-dark/40 border border-border-subtle rounded-2xl px-4 py-3.5 lg:py-4.5 text-[10px] lg:text-sm text-text-main focus:border-primary outline-none transition-all pr-12"
                                    />
                                    {isSupported && (
                                        <button
                                            onClick={() => triggerSpeech('phoneNumber')}
                                            className={`absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-xl transition-all cursor-pointer ${isListening && activeSpeechField === 'phoneNumber' ? 'bg-red-500 text-white animate-pulse' : 'text-text-muted hover:text-primary'}`}
                                            title="Voice Input"
                                        >
                                            {isListening && activeSpeechField === 'phoneNumber' ? <MicOff size={14} /> : <Mic size={14} />}
                                        </button>
                                    )}
                                </div>
                            </div>

                            {orderType === 'delivery' && (
                                <div className="relative group">
                                    <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted w-[18px] h-[18px] group-focus-within:text-primary transition-colors" />
                                    <input
                                        id="delivery-address"
                                        name="address"
                                        aria-label="Delivery Address"
                                        type="text"
                                        placeholder="Full Delivery Address"
                                        value={formData.address}
                                        onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                                        onKeyDown={(e) => handleFieldNavigation(e, 'customer-phone', undefined)}
                                        className="w-full bg-dark/40 border border-border-subtle rounded-2xl py-3.5 lg:py-4.5 pl-10 pr-12 text-[10px] lg:text-sm text-text-main focus:border-primary outline-none transition-all"
                                    />
                                    {isSupported && (
                                        <button
                                            onClick={() => triggerSpeech('address')}
                                            className={`absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-xl transition-all cursor-pointer ${isListening && activeSpeechField === 'address' ? 'bg-red-500 text-white animate-pulse' : 'text-text-muted hover:text-primary'}`}
                                            title="Voice Input"
                                        >
                                            {isListening && activeSpeechField === 'address' ? <MicOff size={14} /> : <Mic size={14} />}
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                )
            }
        </div >
    );
});

export default PosHeader;
