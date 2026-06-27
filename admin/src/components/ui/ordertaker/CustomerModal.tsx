import { useState, useCallback, useEffect, type FC, type RefObject, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useSpeechToText } from '../../../hooks/useSpeechToText';
import {
    X,
    User,
    Search,
    PlusCircle,
    MapPin,
    Loader2,
    Mic,
    MicOff,
    Check,
    AlertCircle,
    UserPlus,
    Edit,
    MoreVertical,
    BookOpen
} from 'lucide-react';
import type { OrderType, Customer } from '../../ordertaker/types';

interface CustomerModalProps {
    isOpen: boolean;
    onClose: () => void;
    orderType: OrderType;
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
    onCreateCustomer?: () => void;
    isCreatingCustomer?: boolean;
    onUpdateCustomer?: () => void;
    isUpdatingCustomer?: boolean;
    customerActionStatus?: 'idle' | 'loading' | 'success' | 'error';
    onOpenCustomerEditModal?: () => void;
    onOpenLedgerModal?: () => void;
}

const CustomerModal: FC<CustomerModalProps> = ({
    isOpen,
    onClose,
    orderType,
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
    onCreateCustomer,
    isCreatingCustomer,
    onUpdateCustomer,
    isUpdatingCustomer,
    customerActionStatus = 'idle',
    onOpenCustomerEditModal,
    onOpenLedgerModal,
}) => {
    const [focusedIndex, setFocusedIndex] = useState(-1);
    const [activeSpeechField, setActiveSpeechField] = useState<string | null>(null);
    const [isCustomerDropdownOpen, setIsCustomerDropdownOpen] = useState(false);
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
        if (isOpen) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = 'unset';
        }
        return () => {
            document.body.style.overflow = 'unset';
        };
    }, [isOpen]);

    // Debounced search logic: Trigger search if user stops typing for 1 second
    useEffect(() => {
        const cleanVal = customerSearchQuery.trim();
        if (!cleanVal || selectedCustomer || !isOpen) return;

        const timer = setTimeout(() => {
            onSearchCustomers(cleanVal);
        }, 1000);

        return () => clearTimeout(timer);
    }, [customerSearchQuery, onSearchCustomers, selectedCustomer, isOpen]);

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
        onClose();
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
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (nextId) {
                document.getElementById(nextId)?.focus();
            } else {
                onClose();
            }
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
            } else if (selectedCustomer) {
                onClose();
            } else if (customerSearchQuery) {
                onSearchCustomers(customerSearchQuery);
            } else {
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

    if (!mounted || !isOpen) return null;

    return createPortal(
        <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4"
            onClick={(e) => e.stopPropagation()}
        >
            {/* Backdrop */}
            <div
                className="absolute inset-0 bg-surface/90 backdrop-blur-sm animate-in fade-in duration-200"
                onClick={onClose}
            />

            {/* Modal Container */}
            <div className="relative bg-surface border border-border-subtle rounded-2xl w-full max-w-lg p-6 shadow-2xl animate-in zoom-in-95 duration-200 flex flex-col gap-5 overflow-visible">
                {/* Header */}
                <div className="flex items-center justify-between pb-3 border-b border-border-subtle">
                    <div className="flex items-center gap-2">
                        <div className="p-2 rounded-lg bg-primary/10 text-primary">
                            <User size={18} />
                        </div>
                        <div>
                            <h3 className="text-sm lg:text-base font-black uppercase tracking-wider text-text-main">
                                Customer Details
                            </h3>
                            <p className="text-[10px] text-text-muted font-bold uppercase tracking-tight">
                                Link customer profile to this order
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-1.5 rounded-lg border border-border-subtle hover:border-red-500/30 hover:bg-red-500/10 text-text-muted hover:text-red-500 transition-colors cursor-pointer"
                        title="Close Modal"
                    >
                        <X size={16} />
                    </button>
                </div>

                {/* Body Content */}
                <div className="flex flex-col gap-4">
                    {/* Search Field */}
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
                                    className="w-full bg-surface-light border border-border-subtle rounded-2xl py-3 pl-10 pr-22 text-xs lg:text-sm text-text-main placeholder-text-muted focus:border-primary outline-none transition-all"
                                    autoFocus
                                />
                                <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1 z-10">
                                    {isSupported && (
                                        <button
                                            type="button"
                                            onClick={() => triggerSpeech('search')}
                                            className={`p-1.5 rounded-lg transition-all cursor-pointer ${isListening && activeSpeechField === 'search' ? 'bg-red-500 text-white animate-pulse' : 'bg-primary/10 text-primary hover:bg-primary/20'}`}
                                            title="Voice Search"
                                        >
                                            {isListening && activeSpeechField === 'search' ? <MicOff size={14} /> : <Mic size={14} />}
                                        </button>
                                    )}
                                    {customerSearchQuery && (
                                        <button
                                            type="button"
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
                                        type="button"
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
                                <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                        type="button"
                                        onClick={onUpdateCustomer}
                                        disabled={isUpdatingCustomer || (customerActionStatus !== 'idle' && customerActionStatus !== 'loading')}
                                        className={`flex items-center justify-center gap-2 h-[42px] rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer shadow-lg px-4 ${customerActionStatus === 'success'
                                            ? 'bg-green-500 text-white shadow-green-500/20 shadow-lg'
                                            : customerActionStatus === 'error'
                                                ? 'bg-red-500 text-white shadow-red-500/20 shadow-lg'
                                                : selectedCustomer?.isBlocked
                                                    ? 'bg-red-500/20 text-red-500 hover:bg-red-500/30 shadow-red-500/10 shadow-lg'
                                                    : 'bg-blue-500/20 text-blue-500 hover:bg-blue-500/30 shadow-blue-500/20 shadow-lg'
                                            }`}
                                        title={selectedCustomer?.isBlocked ? 'Blocked User' : 'Update Profile'}
                                    >
                                        {customerActionStatus === 'loading' ? <Loader2 className="animate-spin" size={16} /> :
                                            customerActionStatus === 'success' ? <Check size={16} /> :
                                                customerActionStatus === 'error' ? <AlertCircle size={16} /> :
                                                    <Edit size={16} />}

                                        <span className="hidden sm:inline">
                                            {customerActionStatus === 'success' ? 'Saved!' :
                                                customerActionStatus === 'error' ? 'Failed' :
                                                    selectedCustomer?.isBlocked ? 'Blocked User' : 'Update'}
                                        </span>
                                    </button>
                                    <div className="relative">
                                        <button
                                            type="button"
                                            onClick={() => setIsCustomerDropdownOpen(!isCustomerDropdownOpen)}
                                            className="group flex items-center justify-center size-[42px] rounded-2xl bg-surface-light border border-border-subtle text-text-muted hover:text-primary transition-all cursor-pointer shadow-lg hover:border-primary/50 hover:bg-primary/5"
                                            title="Customer Actions"
                                        >
                                            <MoreVertical className="w-5 h-5 group-hover:scale-110 transition-transform" />
                                        </button>
                                        {isCustomerDropdownOpen && (
                                            <>
                                                <div
                                                    className="fixed inset-0 z-[90]"
                                                    onClick={() => setIsCustomerDropdownOpen(false)}
                                                />
                                                <div className="absolute top-full right-0 mt-2 w-48 bg-surface border border-border-subtle rounded-2xl shadow-2xl p-1.5 z-[100] animate-in fade-in slide-in-from-top-2 duration-200">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setIsCustomerDropdownOpen(false);
                                                            onOpenCustomerEditModal?.();
                                                        }}
                                                        className="w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all cursor-pointer text-text-main hover:bg-surface-lighter hover:text-primary group/item"
                                                    >
                                                        <User className="w-4 h-4 text-text-muted group-hover/item:text-primary transition-colors" />
                                                        <span className="text-[10px] font-black uppercase tracking-wider">Profile</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setIsCustomerDropdownOpen(false);
                                                            onOpenLedgerModal?.();
                                                        }}
                                                        className="w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all cursor-pointer text-text-main hover:bg-surface-lighter hover:text-blue-500 group/item border-t border-border-subtle mt-1 pt-2"
                                                    >
                                                        <BookOpen className="w-4 h-4 text-text-muted group-hover/item:text-blue-500 transition-colors" />
                                                        <span className="text-[10px] font-black uppercase tracking-wider">Ledger / Khata</span>
                                                    </button>
                                                </div>
                                            </>
                                        )}
                                    </div>
                                </div>
                            ) : (
                                formData.fullName && formData.phoneNumber && onCreateCustomer && (
                                    <button
                                        type="button"
                                        onClick={onCreateCustomer}
                                        disabled={isCreatingCustomer || (customerActionStatus !== 'idle' && customerActionStatus !== 'loading')}
                                        className={`flex items-center justify-center gap-2 h-[42px] rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all shadow-lg cursor-pointer shrink-0 px-4 ${customerActionStatus === 'success'
                                            ? 'bg-green-500 text-white shadow-green-500/20 shadow-lg'
                                            : customerActionStatus === 'error'
                                                ? 'bg-red-500 text-white shadow-red-500/20 shadow-lg'
                                                : 'bg-primary text-black hover:bg-primary-dark shadow-primary/10'
                                            }`}
                                        title="Create Profile"
                                    >
                                        {customerActionStatus === 'loading' ? <Loader2 className="animate-spin" size={16} /> :
                                            customerActionStatus === 'success' ? <Check size={16} /> :
                                                customerActionStatus === 'error' ? <AlertCircle size={16} /> :
                                                    <UserPlus size={16} />}
                                        <span className="hidden sm:inline">
                                            {customerActionStatus === 'success' ? 'Created!' :
                                                customerActionStatus === 'error' ? 'Failed' :
                                                    'Create Profile'}
                                        </span>
                                    </button>
                                )
                            )}
                        </div>

                        {/* Search Results Dropdown */}
                        {showCustomerSearch && (
                            <div className="absolute top-full left-0 right-0 mt-2 bg-surface border border-border-subtle rounded-2xl shadow-2xl p-1 z-[100] max-h-60 overflow-y-auto custom-scrollbar">
                                {filteredCustomers.length > 0 ? (
                                    filteredCustomers.map((c, index) => (
                                        <button
                                            key={c.id}
                                            type="button"
                                            onMouseEnter={() => setFocusedIndex(index)}
                                            onClick={() => handleSelectCustomer(c)}
                                            className={`w-full flex items-center justify-between p-3 rounded-xl transition-colors text-left cursor-pointer ${focusedIndex === index ? 'bg-primary/20 border border-primary/20' : 'hover:bg-surface-lighter border border-transparent'}`}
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
                                    <div className="p-6 text-center flex flex-col items-center gap-3 animate-in fade-in duration-300">
                                        <div className="size-10 rounded-xl bg-surface-lighter flex items-center justify-center text-text-muted/40">
                                            <AlertCircle size={20} />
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

                    {/* Inputs Section */}
                    <div className="flex flex-col gap-3">
                        <div className="flex flex-col sm:flex-row gap-3">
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
                                    className="w-full bg-surface-light border border-border-subtle rounded-2xl px-4 py-3 text-xs lg:text-sm text-text-main focus:border-primary outline-none transition-all pr-10"
                                />
                                {isSupported && (
                                    <button
                                        type="button"
                                        onClick={() => triggerSpeech('fullName')}
                                        className={`absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg transition-all cursor-pointer ${isListening && activeSpeechField === 'fullName' ? 'bg-red-500 text-white animate-pulse' : 'text-text-muted hover:text-primary'}`}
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
                                    className="w-full bg-surface-light border border-border-subtle rounded-2xl px-4 py-3 text-xs lg:text-sm text-text-main focus:border-primary outline-none transition-all pr-10"
                                />
                                {isSupported && (
                                    <button
                                        type="button"
                                        onClick={() => triggerSpeech('phoneNumber')}
                                        className={`absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg transition-all cursor-pointer ${isListening && activeSpeechField === 'phoneNumber' ? 'bg-red-500 text-white animate-pulse' : 'text-text-muted hover:text-primary'}`}
                                        title="Voice Input"
                                    >
                                        {isListening && activeSpeechField === 'phoneNumber' ? <MicOff size={14} /> : <Mic size={14} />}
                                    </button>
                                )}
                            </div>
                        </div>

                        {orderType === 'delivery' && (
                            <div className="relative group">
                                <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted w-[16px] h-[16px] group-focus-within:text-primary transition-colors" />
                                <input
                                    id="delivery-address"
                                    name="address"
                                    aria-label="Delivery Address"
                                    type="text"
                                    placeholder="Full Delivery Address"
                                    value={formData.address}
                                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                                    onKeyDown={(e) => handleFieldNavigation(e, 'customer-phone', undefined)}
                                    className="w-full bg-surface-light border border-border-subtle rounded-2xl py-3 pl-10 pr-10 text-xs lg:text-sm text-text-main focus:border-primary outline-none transition-all"
                                />
                                {isSupported && (
                                    <button
                                        type="button"
                                        onClick={() => triggerSpeech('address')}
                                        className={`absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg transition-all cursor-pointer ${isListening && activeSpeechField === 'address' ? 'bg-red-500 text-white animate-pulse' : 'text-text-muted hover:text-primary'}`}
                                        title="Voice Input"
                                    >
                                        {isListening && activeSpeechField === 'address' ? <MicOff size={14} /> : <Mic size={14} />}
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                {/* Footer Buttons */}
                <div className="flex w-full gap-3 pt-3 border-t border-border-subtle">
                    {selectedCustomer && (
                        <button
                            type="button"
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
                            className="flex-1 px-4 py-2.5 rounded-xl border border-red-500/20 hover:border-red-500 bg-red-500/5 hover:bg-red-500/10 text-red-500 font-bold transition-all text-xs cursor-pointer"
                        >
                            Deselect Customer
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={onClose}
                        className="flex-1 px-4 py-2.5 rounded-xl border border-border-subtle text-text-main font-bold hover:bg-surface-light transition-colors text-xs cursor-pointer"
                    >
                        Done
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
};

export default CustomerModal;
