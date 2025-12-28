interface OrderFiltersProps {
    selectedMethod: string;
    onMethodChange: (method: string) => void;
    selectedStatus: string;
    onStatusChange: (status: string) => void;
    selectedTimeRange: string;
    onTimeRangeChange: (range: string) => void;
}

export default function OrderFilters({
    selectedMethod,
    onMethodChange,
    selectedStatus,
    onStatusChange,
    selectedTimeRange,
    onTimeRangeChange
}: OrderFiltersProps) {
    const methods = ['All', 'Delivery', 'Pickup', 'Dine In', 'Kiosk'];
    const statuses = ['All', 'waiting_payment', 'pending', 'cooking', 'ready', 'out_for_delivery', 'completed', 'returned', 'cancelled'];
    const timeRanges = ['Last 24 Hours', 'Yesterday', 'Last 7 Days', 'Last 30 Days', 'All Time'];

    return (
        <div className="p-3 md:p-6 border-b border-white/5 flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4 md:gap-6">
            <div className="w-full xl:w-auto overflow-x-auto no-scrollbar -mx-3 px-3 xl:mx-0 xl:px-0">
                <div className="flex items-center gap-1.5 p-1 bg-black/40 rounded-2xl border border-white/5 shadow-inner">
                    {methods.map(method => (
                        <button
                            key={method}
                            onClick={() => onMethodChange(method)}
                            className={`px-3 md:px-5 py-2 md:py-2.5 rounded-xl text-[9px] md:text-xs font-black uppercase tracking-[0.15em] transition-all cursor-pointer whitespace-nowrap ${selectedMethod === method
                                ? 'bg-primary text-black shadow-lg shadow-primary/20 scale-[1.02]'
                                : 'text-gray-500 hover:text-white hover:bg-white/5'
                                }`}
                        >
                            {method}
                        </button>
                    ))}
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-2 w-full xl:w-auto">
                {/* Time Range Filter */}
                <div className="relative w-full sm:w-48">
                    <span className="absolute left-3 md:left-4 top-1/2 -translate-y-1/2 material-symbols-outlined text-primary text-base md:text-lg z-10">calendar_today</span>
                    <select
                        value={selectedTimeRange}
                        onChange={(e) => onTimeRangeChange(e.target.value)}
                        className="appearance-none w-full bg-black/40 border border-white/10 text-white text-[9px] md:text-xs font-black uppercase tracking-wider md:tracking-[0.2em] rounded-xl md:rounded-2xl pl-10 md:pl-12 pr-8 md:pr-10 py-3 md:py-3 focus:ring-1 focus:ring-primary/50 outline-none cursor-pointer transition-all shadow-inner"
                    >
                        {timeRanges.map(range => (
                            <option key={range} value={range} className="bg-[#121212]">{range}</option>
                        ))}
                    </select>
                    <span className="absolute right-3 md:right-4 top-1/2 -translate-y-1/2 material-symbols-outlined text-gray-500 pointer-events-none text-base md:text-lg opacity-50">expand_more</span>
                </div>

                {/* Status Filter */}
                <div className="relative w-full sm:w-48">
                    <span className="absolute left-3 md:left-4 top-1/2 -translate-y-1/2 material-symbols-outlined text-primary text-base md:text-lg z-10">layers</span>
                    <select
                        value={selectedStatus}
                        onChange={(e) => onStatusChange(e.target.value)}
                        className="appearance-none w-full bg-black/40 border border-white/10 text-white text-[9px] md:text-xs font-black uppercase tracking-wider md:tracking-[0.2em] rounded-xl md:rounded-2xl pl-10 md:pl-12 pr-8 md:pr-10 py-3 md:py-3 focus:ring-1 focus:ring-primary/50 outline-none cursor-pointer transition-all shadow-inner"
                    >
                        {statuses.map(status => (
                            <option key={status} value={status} className="bg-[#121212]">
                                {status.charAt(0).toUpperCase() + status.slice(1)}
                            </option>
                        ))}
                    </select>
                    <span className="absolute right-3 md:right-4 top-1/2 -translate-y-1/2 material-symbols-outlined text-gray-500 pointer-events-none text-base md:text-lg opacity-50">expand_more</span>
                </div>
            </div>
        </div>
    );
}
