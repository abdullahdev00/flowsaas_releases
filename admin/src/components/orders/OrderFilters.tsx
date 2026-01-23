import { useState } from 'react';
import { Calendar, Layers, ChevronDown, Filter, X, ArrowLeft } from 'lucide-react';

interface OrderFiltersProps {
    selectedMethod: string;
    onMethodChange: (method: string) => void;
    selectedStatus: string;
    onStatusChange: (status: string) => void;
    selectedTimeRange: string;
    onTimeRangeChange: (range: string) => void;
    selectedPaymentStatus: string;
    onPaymentStatusChange: (status: string) => void;
}

export default function OrderFilters({
    selectedMethod,
    onMethodChange,
    selectedStatus,
    onStatusChange,
    selectedTimeRange,
    onTimeRangeChange,
    selectedPaymentStatus,
    onPaymentStatusChange
}: OrderFiltersProps) {
    const [isExpanded, setIsExpanded] = useState(false);

    const handleClear = () => {
        onMethodChange('All');
        onStatusChange('All');
        onTimeRangeChange('Last 24 Hours');
        onPaymentStatusChange('All');
        setIsExpanded(false);
    };

    const methods = ['All', 'Delivery', 'Pickup', 'Dine In', 'Kiosk'];
    const statuses = ['All', 'waiting_payment', 'pending', 'cooking', 'ready', 'out_for_delivery', 'completed', 'returned', 'cancelled'];
    const timeRanges = ['Last 24 Hours', 'Yesterday', 'Last 7 Days', 'Last 30 Days', 'All Time'];
    const paymentStatuses = ['All', 'Paid', 'Unpaid'];

    return (
        <div className="border-b border-border-subtle bg-surface/30 backdrop-blur-md overflow-hidden min-h-[70px] md:min-h-[80px] flex items-center">
            {/* View 1: Default Fulfillment Tabs + Filter Button */}
            {!isExpanded ? (
                <div className="w-full p-3 md:p-6 flex flex-col lg:flex-row justify-between items-center gap-4 animate-in fade-in slide-in-from-left-4 duration-500">
                    <div className="w-full lg:w-auto overflow-x-auto no-scrollbar -mx-3 px-3 md:mx-0 md:px-0">
                        <div className="flex items-center gap-1.5 p-1 md:p-1.5 bg-dark/40 rounded-xl md:rounded-[1.5rem] border border-border-subtle shadow-inner w-fit">
                            {methods.map(method => (
                                <button
                                    key={method}
                                    onClick={() => onMethodChange(method)}
                                    className={`px-4 md:px-7 py-2 md:py-3 rounded-lg md:rounded-2xl text-[9px] md:text-xs font-black uppercase tracking-widest transition-all duration-300 whitespace-nowrap cursor-pointer ${selectedMethod === method
                                        ? 'bg-primary text-black shadow-lg shadow-primary/20 scale-[1.02]'
                                        : 'text-text-muted hover:text-text-main hover:bg-surface-light/40'
                                        }`}
                                >
                                    {method}
                                </button>
                            ))}
                        </div>
                    </div>

                    <button
                        onClick={() => setIsExpanded(true)}
                        className="w-full lg:w-auto flex items-center justify-center gap-2 px-6 py-3 bg-surface-light border border-border-subtle hover:border-primary/50 text-text-main rounded-xl text-[10px] font-black uppercase tracking-widest transition-all hover:shadow-lg hover:shadow-primary/5 cursor-pointer group"
                    >
                        <Filter size={14} className="text-primary group-hover:rotate-12 transition-transform" />
                        Advanced Filters
                    </button>
                </div>
            ) : (
                /* View 2: Full Width Advanced Filters Bar */
                <div className="w-full p-3 md:p-6 flex flex-col md:flex-row items-stretch md:items-center gap-4 animate-in fade-in slide-in-from-right-4 duration-500">
                    <div className="flex items-center justify-between gap-3">
                        <button
                            onClick={() => setIsExpanded(false)}
                            className="p-2.5 md:p-3 bg-dark/40 border border-border-subtle hover:border-text-muted text-text-muted rounded-xl transition-all cursor-pointer group shrink-0"
                            title="Back to Categories"
                        >
                            <ArrowLeft size={18} className="group-hover:-translate-x-1 transition-transform" />
                        </button>
                        <span className="text-[10px] font-black text-primary uppercase tracking-widest md:hidden">Filters</span>
                        <button
                            onClick={handleClear}
                            className="p-2 text-text-muted hover:text-primary transition-colors cursor-pointer md:hidden"
                        >
                            <X size={20} />
                        </button>
                    </div>

                    <div className="flex-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                        {/* Time Range Filter */}
                        <div className="relative group flex-1">
                            <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 text-primary/60 group-focus-within:text-primary" size={14} />
                            <select
                                value={selectedTimeRange}
                                onChange={(e) => onTimeRangeChange(e.target.value)}
                                className="appearance-none w-full bg-surface-light border border-border-subtle text-text-main text-[9px] md:text-[10px] font-black uppercase tracking-widest rounded-xl pl-12 pr-10 py-3 md:py-3.5 focus:border-primary/50 outline-none cursor-pointer transition-all shadow-sm"
                            >
                                {timeRanges.map(range => (
                                    <option key={range} value={range} className="bg-surface">{range}</option>
                                ))}
                            </select>
                            <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 text-text-muted/40 pointer-events-none" size={12} />
                        </div>

                        {/* Status Filter */}
                        <div className="relative group flex-1">
                            <Layers className="absolute left-4 top-1/2 -translate-y-1/2 text-primary/60 group-focus-within:text-primary" size={14} />
                            <select
                                value={selectedStatus}
                                onChange={(e) => onStatusChange(e.target.value)}
                                className="appearance-none w-full bg-surface-light border border-border-subtle text-text-main text-[9px] md:text-[10px] font-black uppercase tracking-widest rounded-xl pl-12 pr-10 py-3 md:py-3.5 focus:border-primary/50 outline-none cursor-pointer transition-all shadow-sm"
                            >
                                {statuses.map(status => (
                                    <option key={status} value={status} className="bg-surface">
                                        {status === 'waiting_payment' ? 'Waiting Pay' : status.charAt(0).toUpperCase() + status.slice(1).replace('_', ' ')}
                                    </option>
                                ))}
                            </select>
                            <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 text-text-muted/40 pointer-events-none" size={12} />
                        </div>

                        {/* Payment Status Segmented Control */}
                        <div className="flex items-center gap-1 p-1 bg-dark/30 rounded-xl border border-border-subtle shadow-sm overflow-x-auto no-scrollbar shrink-0">
                            {paymentStatuses.map(status => (
                                <button
                                    key={status}
                                    onClick={() => onPaymentStatusChange?.(status)}
                                    className={`px-4 md:px-5 py-2 md:py-2.5 rounded-lg text-[9px] md:text-[10px] font-black uppercase tracking-tight transition-all duration-300 whitespace-nowrap cursor-pointer ${selectedPaymentStatus === status
                                        ? status === 'Paid' ? 'bg-green-500 text-white shadow-lg shadow-green-500/20' :
                                            status === 'Unpaid' ? 'bg-red-500 text-white shadow-lg shadow-red-500/20' :
                                                'bg-primary text-black shadow-lg shadow-primary/20'
                                        : 'text-text-muted/60 hover:text-text-main hover:bg-surface-light/40'
                                        }`}
                                >
                                    {status}
                                </button>
                            ))}
                        </div>
                    </div>

                    <button
                        onClick={handleClear}
                        className="hidden md:block p-2 text-text-muted hover:text-primary transition-colors cursor-pointer"
                    >
                        <X size={20} />
                    </button>
                </div>
            )}
        </div>
    );
}
