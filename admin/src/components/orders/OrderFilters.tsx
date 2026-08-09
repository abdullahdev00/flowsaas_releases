import { useState, memo } from 'react';
import { Calendar, Layers, ChevronDown, Filter, X, ArrowLeft, Settings } from 'lucide-react';
import { useOrderStore } from '../../store/useOrderStore';
import { useAuth } from '../../context/AuthContext';

interface OrderFiltersProps {
    selectedMethod: string;
    onMethodChange: (method: string) => void;
    selectedStatus: string;
    onStatusChange: (status: string) => void;
    selectedTimeRange: string;
    onTimeRangeChange: (range: string) => void;
    selectedCustomDate: string;
    onCustomDateChange: (date: string) => void;
    selectedPaymentStatus: string;
    onPaymentStatusChange: (status: string) => void;
    selectedPaymentMethod: string;
    onPaymentMethodChange: (method: string) => void;
    selectedDiscountFilter: string;
    onDiscountFilterChange: (filter: string) => void;
    selectedEditFilter: string;
    onEditFilterChange: (filter: string) => void;
    onScrollToBottom?: () => void;
    onOpenSettings?: () => void;
}

const OrderFilters = memo(({
    selectedMethod,
    onMethodChange,
    selectedStatus,
    onStatusChange,
    selectedTimeRange,
    onTimeRangeChange,
    selectedCustomDate,
    onCustomDateChange,
    selectedPaymentStatus,
    onPaymentStatusChange,
    selectedPaymentMethod,
    onPaymentMethodChange,
    selectedDiscountFilter,
    onDiscountFilterChange,
    selectedEditFilter,
    onEditFilterChange,
    onScrollToBottom,
    onOpenSettings
}: OrderFiltersProps) => {
    const { role, deliveryMethodAccess } = useAuth();
    const { currentResetTimestamp } = useOrderStore();
    const [isExpanded, setIsExpanded] = useState(false);

    const handleClear = () => {
        onMethodChange('All');
        onStatusChange('All');
        onTimeRangeChange('Last 24 Hours');
        onCustomDateChange('');
        onPaymentStatusChange('All');
        onPaymentMethodChange('All');
        onDiscountFilterChange('All');
        onEditFilterChange('All');
        setIsExpanded(false);
    };

    const allMethods = ['All', 'Delivery', 'Pickup', 'Dine In', 'Kiosk'];
    const methods = allMethods.filter(method => {
        if (method === 'All') return true;
        if (role === 'superadmin' || role === 'admin') return true;
        if (!deliveryMethodAccess || deliveryMethodAccess.length === 0) return true;

        const methodMap: { [key: string]: string } = {
            'Delivery': 'delivery',
            'Pickup': 'pickup',
            'Dine In': 'dine_in',
            'Kiosk': 'kiosk'
        };
        return deliveryMethodAccess.includes(methodMap[method]);
    });
    const statuses = ['All', 'waiting_payment', 'on_hold', 'verifying', 'pending', 'cooking', 'ready', 'out_for_delivery', 'completed', 'returned', 'cancelled', 'void', 'refunded'];
    const timeRanges = ['Business Date', 'Current Session', 'Last 24 Hours', 'Yesterday', 'Last 7 Days', 'Last 30 Days', 'All Time'];
    const paymentStatuses = ['All', 'Paid', 'Unpaid', 'Ledger'];
    const discountFilters = ['All', 'Applied', 'No Discount'];
    const editFilters = ['All', 'Edited', 'Not Edited'];
    // ... rest of the component remains the same ...
    return (
        <div className="sticky top-0 z-20 border-b border-border-subtle bg-surface/80 backdrop-blur-xl overflow-hidden min-h-[60px] md:min-h-[80px] flex items-center shadow-sm">
            {/* View 1: Default Fulfillment Tabs + Filter Button */}
            {!isExpanded ? (
                <div className="w-full p-2 md:p-6 flex flex-col lg:flex-row justify-between items-center gap-3 md:gap-4 animate-in fade-in slide-in-from-left-4 duration-500">
                    <div className="w-full lg:w-auto overflow-x-auto no-scrollbar -mx-2 px-2 md:-mx-4 md:px-4">
                        <div className="flex items-center gap-1 p-1 bg-dark/20 rounded-xl md:rounded-2xl border border-border-subtle/50 shadow-inner w-fit">
                            {methods.map(method => (
                                <button
                                    key={method}
                                    onClick={() => onMethodChange(method)}
                                    className={`px-3.5 md:px-7 py-2 md:py-3 rounded-lg md:rounded-xl text-[9px] md:text-xs font-black uppercase tracking-wider transition-all duration-300 whitespace-nowrap cursor-pointer ${selectedMethod === method
                                        ? 'bg-primary text-black shadow-lg shadow-primary/20 scale-[1.02]'
                                        : 'text-text-muted hover:text-text-main hover:bg-surface-light/40'
                                        }`}
                                >
                                    {method}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="flex items-center gap-2 w-full lg:w-auto overflow-x-auto no-scrollbar">
                        {/* Date Picker Input */}
                        <div className={`flex items-center gap-1.5 px-3 py-2.5 rounded-xl border transition-all shrink-0 ${
                            selectedCustomDate ? 'bg-primary/10 border-primary text-primary' : 'bg-surface-light border-border-subtle text-text-main hover:border-primary/40'
                        }`}>
                            <Calendar size={14} className={selectedCustomDate ? 'text-primary' : 'text-text-muted'} />
                            <input
                                type="date"
                                value={selectedCustomDate}
                                onChange={(e) => onCustomDateChange(e.target.value)}
                                className="bg-transparent text-text-main font-black text-[9px] md:text-[10px] uppercase tracking-wider outline-none cursor-pointer"
                                title="Filter by Business Date"
                            />
                            {selectedCustomDate && (
                                <button
                                    type="button"
                                    onClick={() => onCustomDateChange('')}
                                    className="p-0.5 text-text-muted hover:text-red-500 transition-colors cursor-pointer"
                                    title="Clear Date Filter"
                                >
                                    <X size={12} />
                                </button>
                            )}
                        </div>

                        <button
                            onClick={onOpenSettings}
                            className="flex-[2] lg:flex-none flex items-center justify-center gap-2 px-5 py-2.5 bg-surface-light border border-border-subtle hover:border-primary/50 text-text-main rounded-xl text-[9px] md:text-[10px] font-black uppercase tracking-widest transition-all hover:shadow-lg hover:shadow-primary/5 cursor-pointer group shrink-0"
                            title="Order Settings & Sync"
                        >
                            <Settings size={14} className="text-primary group-hover:rotate-45 transition-transform" />
                            Settings
                        </button>
                        <button
                            onClick={onScrollToBottom}
                            className="hidden lg:flex items-center justify-center size-10 bg-surface-light border border-border-subtle hover:border-primary/50 text-text-muted hover:text-primary rounded-xl transition-all cursor-pointer group"
                            title="Go to Bottom"
                        >
                            <ChevronDown size={18} className="group-hover:translate-y-0.5 transition-transform" />
                        </button>
                        <button
                            onClick={() => setIsExpanded(true)}
                            className="flex-[2] lg:flex-none flex items-center justify-center gap-2 px-5 py-2.5 bg-surface-light border border-border-subtle hover:border-primary/50 text-text-main rounded-xl text-[9px] md:text-[10px] font-black uppercase tracking-widest transition-all hover:shadow-lg hover:shadow-primary/5 cursor-pointer group shrink-0"
                        >
                            <Filter size={14} className="text-primary group-hover:rotate-12 transition-transform" />
                            Options
                        </button>
                    </div>
                </div>
            ) : (
                /* View 2: Full Width Advanced Filters Bar */
                <div className="w-full p-2 md:p-6 flex flex-col md:flex-row items-stretch md:items-center gap-3 animate-in fade-in slide-in-from-right-4 duration-500">
                    <div className="flex items-center justify-between gap-3">
                        <button
                            onClick={() => setIsExpanded(false)}
                            className="p-2 md:p-3 bg-dark/20 border border-border-subtle hover:border-primary text-text-muted hover:text-primary rounded-lg transition-all cursor-pointer group shrink-0"
                        >
                            <ArrowLeft size={16} className="group-hover:-translate-x-0.5 transition-transform" />
                        </button>
                        <span className="text-[9px] font-black text-primary uppercase tracking-widest md:hidden">Advanced Matrix Filters</span>
                        <div className="flex items-center gap-2 md:hidden">
                            <button
                                onClick={handleClear}
                                className="p-2 text-text-muted hover:text-danger transition-colors cursor-pointer"
                            >
                                <X size={18} />
                            </button>
                        </div>
                    </div>

                    <div className="flex-1 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 md:gap-3">
                        {/* Custom Date Input */}
                        <div className="relative group flex-1">
                            <input
                                type="date"
                                value={selectedCustomDate}
                                onChange={(e) => onCustomDateChange(e.target.value)}
                                className={`w-full bg-surface-light border text-text-main text-[9px] md:text-[10px] font-black uppercase tracking-widest rounded-lg px-3 py-2.5 md:py-3 focus:border-primary outline-none cursor-pointer transition-all shadow-sm ${
                                    selectedCustomDate ? 'border-primary text-primary' : 'border-border-subtle'
                                }`}
                            />
                        </div>

                        {/* Time Range Filter */}
                        <div className="relative group flex-1">
                            <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 text-primary/60 group-focus-within:text-primary" size={12} />
                            <select
                                value={selectedTimeRange}
                                onChange={(e) => {
                                    onTimeRangeChange(e.target.value);
                                    if (e.target.value !== 'Specific Date') onCustomDateChange('');
                                }}
                                className="appearance-none w-full bg-surface-light border border-border-subtle text-text-main text-[9px] md:text-[10px] font-black uppercase tracking-widest rounded-lg pl-9 pr-8 py-2.5 md:py-3 focus:border-primary/50 outline-none cursor-pointer transition-all shadow-sm"
                            >
                                {selectedCustomDate && <option value="Specific Date" className="bg-surface">Date: {selectedCustomDate}</option>}
                                {timeRanges.map(range => {
                                    const isDisabled = range === 'Current Session' && !currentResetTimestamp;
                                    return (
                                        <option
                                            key={range}
                                            value={range}
                                            disabled={isDisabled}
                                            className="bg-surface disabled:opacity-30"
                                        >
                                            {range}{isDisabled ? ' (Not Available)' : ''}
                                        </option>
                                    );
                                })}
                            </select>
                            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted/40 pointer-events-none" size={10} />
                        </div>

                        {/* Status Filter */}
                        <div className="relative group flex-1">
                            <Layers className="absolute left-3 top-1/2 -translate-y-1/2 text-primary/60 group-focus-within:text-primary" size={12} />
                            <select
                                value={selectedStatus}
                                onChange={(e) => onStatusChange(e.target.value)}
                                className="appearance-none w-full bg-surface-light border border-border-subtle text-text-main text-[9px] md:text-[10px] font-black uppercase tracking-widest rounded-lg pl-9 pr-8 py-2.5 md:py-3 focus:border-primary/50 outline-none cursor-pointer transition-all shadow-sm"
                            >
                                {statuses.map(status => (
                                    <option key={status} value={status} className="bg-surface">
                                        {status === 'waiting_payment' ? 'Waiting Pay' : status.charAt(0).toUpperCase() + status.slice(1).replace('_', ' ')}
                                    </option>
                                ))}
                            </select>
                            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted/40 pointer-events-none" size={10} />
                        </div>

                        {/* Payment Status Segmented Control */}
                        <div className="flex items-center gap-1 p-1 bg-dark/20 rounded-lg border border-border-subtle shadow-inner overflow-x-auto no-scrollbar shrink-0">
                            {paymentStatuses.map(status => (
                                <button
                                    key={status}
                                    onClick={() => onPaymentStatusChange?.(status)}
                                    className={`px-3 md:px-5 py-2 md:py-2 rounded-md text-[8px] md:text-[10px] font-black uppercase tracking-tight transition-all duration-300 whitespace-nowrap cursor-pointer ${selectedPaymentStatus === status
                                        ? status === 'Paid' ? 'bg-green-500 text-white shadow-lg shadow-green-500/20' :
                                            status === 'Unpaid' ? 'bg-red-500 text-white shadow-lg shadow-red-500/20' :
                                                status === 'Ledger' ? 'bg-blue-500 text-white shadow-lg shadow-blue-500/20' :
                                                    'bg-primary text-black shadow-lg shadow-primary/20'
                                        : 'text-text-muted/60 hover:text-text-main hover:bg-surface-light/40'
                                        }`}
                                >
                                    {status}
                                </button>
                            ))}
                        </div>

                        {selectedPaymentStatus === 'Paid' && (
                            <div className="flex items-center gap-1 p-1 bg-dark/20 rounded-lg border border-border-subtle shadow-inner overflow-x-auto no-scrollbar shrink-0 animate-in fade-in zoom-in-95 duration-200">
                                {['All', 'Cash', 'Online', 'Split'].map(method => (
                                    <button
                                        key={method}
                                        onClick={() => onPaymentMethodChange?.(method)}
                                        className={`px-3 md:px-5 py-2 md:py-2 rounded-md text-[8px] md:text-[10px] font-black uppercase tracking-tight transition-all duration-300 whitespace-nowrap cursor-pointer ${selectedPaymentMethod === method
                                            ? method === 'Cash' ? 'bg-green-600 text-white shadow-lg shadow-green-600/20' :
                                                method === 'Online' ? 'bg-orange-500 text-white shadow-lg shadow-orange-500/20' :
                                                    method === 'Split' ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20' :
                                                        'bg-primary text-black shadow-lg shadow-primary/20'
                                            : 'text-text-muted/60 hover:text-text-main hover:bg-surface-light/40'
                                            }`}
                                    >
                                        {method === 'All' ? 'All Paid' : method}
                                    </button>
                                ))}
                            </div>
                        )}

                        {/* Discount Filter Segmented Control */}
                        <div className="flex items-center gap-1 p-1 bg-dark/20 rounded-lg border border-border-subtle shadow-inner overflow-x-auto no-scrollbar shrink-0">
                            {discountFilters.map(filter => (
                                <button
                                    key={filter}
                                    onClick={() => onDiscountFilterChange(filter)}
                                    className={`px-3 md:px-5 py-2 md:py-2 rounded-md text-[8px] md:text-[10px] font-black uppercase tracking-tight transition-all duration-300 whitespace-nowrap cursor-pointer ${selectedDiscountFilter === filter
                                        ? 'bg-primary text-black shadow-lg shadow-primary/20 scale-[1.02]'
                                        : 'text-text-muted/60 hover:text-text-main hover:bg-surface-light/40'
                                        }`}
                                >
                                    {filter === 'All' ? 'All Discounts' : filter}
                                </button>
                            ))}
                        </div>

                        {/* Edit Status Segmented Control */}
                        <div className="flex items-center gap-1 p-1 bg-dark/20 rounded-lg border border-border-subtle shadow-inner overflow-x-auto no-scrollbar shrink-0">
                            {editFilters.map(filter => (
                                <button
                                    key={filter}
                                    onClick={() => onEditFilterChange(filter)}
                                    className={`px-3 md:px-5 py-2 md:py-2 rounded-md text-[8px] md:text-[10px] font-black uppercase tracking-tight transition-all duration-300 whitespace-nowrap cursor-pointer ${selectedEditFilter === filter
                                        ? 'bg-primary text-black shadow-lg shadow-primary/20 scale-[1.02]'
                                        : 'text-text-muted/60 hover:text-text-main hover:bg-surface-light/40'
                                        }`}
                                >
                                    {filter === 'All' ? 'All Edits' : filter === 'Not Edited' ? 'Original' : filter}
                                </button>
                            ))}
                        </div>
                    </div>

                    <button
                        onClick={handleClear}
                        className="hidden md:block p-2 text-text-muted hover:text-danger transition-colors cursor-pointer"
                        title="Reset Filters"
                    >
                        <X size={20} />
                    </button>

                    <button
                        onClick={() => setIsExpanded(false)}
                        className="md:hidden w-full py-2.5 bg-primary text-black font-black uppercase text-[10px] tracking-widest rounded-lg shadow-lg shadow-primary/20 cursor-pointer"
                    >
                        Apply Filters
                    </button>
                </div>
            )}
        </div>
    );
});

export default OrderFilters;
