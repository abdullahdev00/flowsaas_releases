import type { FC, RefObject } from 'react';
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
}

const PosHeader: FC<PosHeaderProps> = ({
    orderType,
    setOrderType,
    tableNumber,
    setTableNumber,
    tables,
    selectedCustomer,
    setSelectedCustomer,
    customerSearchQuery,
    setCustomerSearchQuery,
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
    setIsDetailsHidden
}) => {
    return (
        <div className="flex flex-col gap-2.5 lg:gap-5 bg-[#121212] p-3 lg:p-7 rounded-2xl lg:rounded-3xl border border-white/5 overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 lg:gap-8 overflow-hidden">
                <div className="flex bg-black/40 p-1 rounded-xl border border-white/5 overflow-x-auto no-scrollbar min-w-0 flex-shrink">
                    {[
                        { id: 'dine_in', label: 'Dine-In', icon: 'restaurant' },
                        { id: 'pickup', label: 'Pickup', icon: 'takeout_dining' },
                        { id: 'delivery', label: 'Delivery', icon: 'delivery_dining' }
                    ].map(type => (
                        <button
                            key={type.id}
                            disabled={isEditing}
                            onClick={() => setOrderType(type.id as OrderType)}
                            className={`flex items-center gap-1.5 px-3 lg:px-6 py-2.5 lg:py-3.5 rounded-lg text-[9px] lg:text-sm font-bold transition-all uppercase tracking-widest whitespace-nowrap cursor-pointer ${orderType === type.id
                                ? 'bg-primary text-black'
                                : 'text-gray-500 hover:text-white'
                                } ${isEditing ? 'opacity-50 cursor-not-allowed' : ''}`}
                        >
                            <span className="material-symbols-outlined text-[14px] lg:text-lg">{type.icon}</span>
                            {type.label}
                        </button>
                    ))}
                </div>

                {isEditing ? (
                    <div className="flex items-center gap-3 bg-primary/10 border border-primary/20 px-5 py-3 rounded-xl">
                        <span className="material-symbols-outlined text-primary text-base animate-pulse">edit</span>
                        <span className="text-xs font-black text-primary uppercase tracking-widest">Editing Mode Active</span>
                        <button
                            onClick={onCancelEdit}
                            className="bg-red-500/10 hover:bg-red-500/20 text-red-500 p-1.5 rounded-lg transition-all"
                        >
                            <span className="material-symbols-outlined text-base">close</span>
                        </button>
                    </div>
                ) : (
                    <div className="flex items-center gap-2 lg:gap-4">
                        <button
                            onClick={onShowActiveOrders}
                            className="relative flex items-center gap-2.5 px-4 lg:px-5 py-3 lg:py-3.5 bg-white/5 border border-white/10 rounded-xl text-gray-400 hover:text-white transition-all cursor-pointer group"
                        >
                            <span className="material-symbols-outlined text-base group-hover:rotate-12 transition-transform">history</span>
                            <span className="text-[11px] font-black uppercase tracking-widest">Active</span>
                            {activeOrdersCount > 0 && (
                                <span className="absolute -top-1 -right-1 size-5 bg-primary text-black font-black text-[10px] flex items-center justify-center rounded-full animate-bounce shadow-lg shadow-primary/20">
                                    {activeOrdersCount}
                                </span>
                            )}
                        </button>

                        {orderType === 'dine_in' && (
                            <div className="flex items-center gap-2 px-1">
                                <span className="text-[8px] font-black text-gray-500 uppercase tracking-widest whitespace-nowrap">TABLE:</span>
                                <div className="relative flex-1 sm:flex-none">
                                    <select
                                        value={tableNumber}
                                        disabled={isEditing}
                                        onChange={(e) => setTableNumber(e.target.value)}
                                        className={`w-full sm:w-32 lg:w-40 bg-[#1a1a1a] border border-white/10 rounded-xl py-2.5 lg:py-3.5 pl-4 pr-10 text-white font-black focus:border-primary focus:ring-1 focus:ring-primary/20 outline-none text-[12px] lg:text-sm cursor-pointer appearance-none transition-all shadow-xl ${isEditing ? 'opacity-50 cursor-not-allowed' : ''}`}
                                        style={{
                                            backgroundImage: 'url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' fill=\'none\' viewBox=\'0 0 24 24\' stroke=\'%23D4AF37\'%3E%3Cpath stroke-linecap=\'round\' stroke-linejoin=\'round\' stroke-width=\'3\' d=\'M19 9l-7 7-7-7\' /%3E%3C/svg%3E")',
                                            backgroundRepeat: 'no-repeat',
                                            backgroundPosition: 'right 0.75rem center',
                                            backgroundSize: '1rem'
                                        }}
                                    >
                                        <option value="" className="bg-[#1a1a1a]">TABLE</option>
                                        {tables.map(t => (
                                            <option
                                                key={t.id}
                                                value={t.number}
                                                className={`bg-[#1a1a1a] ${t.status === 'occupied' ? 'text-red-500' : 'text-white'}`}
                                            >
                                                #{t.number} {t.status === 'occupied' ? '(OCC.)' : ''}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                <div className="flex-1"></div>

                <div className="flex bg-white/5 rounded-xl border border-white/10 overflow-hidden shrink-0">
                    <button
                        onClick={() => setIsDetailsHidden(!isDetailsHidden)}
                        title={isDetailsHidden ? "Show Details" : "Hide Details"}
                        className={`flex items-center justify-center p-2.5 lg:p-3.5 transition-all cursor-pointer border-r border-white/10 ${isDetailsHidden
                            ? 'bg-red-500/20 text-red-500'
                            : 'text-gray-400 hover:text-white hover:bg-white/5'
                            }`}
                    >
                        <span className="material-symbols-outlined text-base lg:text-lg">{isDetailsHidden ? 'person_add' : 'person_off'}</span>
                    </button>

                    <button
                        onClick={() => setIsFullScreen(!isFullScreen)}
                        title={isFullScreen ? "Exit Fullscreen" : "Enter Fullscreen"}
                        className={`flex items-center justify-center p-2.5 lg:p-3.5 transition-all cursor-pointer ${isFullScreen
                            ? 'bg-amber-500/20 text-amber-500'
                            : 'text-gray-400 hover:text-white hover:bg-white/5'
                            }`}
                    >
                        <span className="material-symbols-outlined text-base lg:text-lg">{isFullScreen ? 'fullscreen_exit' : 'fullscreen'}</span>
                    </button>
                </div>
            </div>

            {!isDetailsHidden && (
                <div className="flex flex-col gap-2.5 lg:gap-4 animate-in fade-in slide-in-from-top-2 duration-300">
                    {/* Customer Selection */}
                    <div className="relative" ref={searchRef}>
                        <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-gray-500 text-base">person_search</span>
                            <input
                                type="text"
                                value={selectedCustomer ? selectedCustomer.displayName : customerSearchQuery}
                                onChange={(e) => {
                                    setCustomerSearchQuery(e.target.value);
                                    setShowCustomerSearch(true);
                                    if (selectedCustomer) setSelectedCustomer(null);
                                }}
                                placeholder="Customer Lookup..."
                                className="w-full bg-black/40 border border-white/10 rounded-2xl py-3.5 lg:py-4.5 pl-10 pr-10 text-[10px] lg:text-sm text-white placeholder-gray-600 focus:border-primary outline-none transition-all"
                            />
                            {selectedCustomer && (
                                <button
                                    onClick={() => setSelectedCustomer(null)}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-gray-400 hover:text-red-500 text-base cursor-pointer"
                                >
                                    close
                                </button>
                            )}
                        </div>

                        {showCustomerSearch && filteredCustomers.length > 0 && (
                            <div className="absolute top-full left-0 right-0 mt-2 bg-[#1A1A1A] border border-white/10 rounded-2xl shadow-2xl p-1 z-[100] overflow-hidden">
                                {filteredCustomers.map(c => (
                                    <button
                                        key={c.id}
                                        onClick={() => {
                                            setSelectedCustomer(c);
                                            setShowCustomerSearch(false);
                                            setCustomerSearchQuery('');
                                            // If it's a delivery order and customer has an address, pre-fill it
                                            if (orderType === 'delivery' && c.addresses && c.addresses.length > 0) {
                                                setFormData((prev: any) => ({ ...prev, address: c.addresses![0].address || c.addresses![0] }));
                                            }
                                        }}
                                        className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-white/5 transition-colors text-left cursor-pointer"
                                    >
                                        <div>
                                            <p className="text-white font-bold text-[10px] lg:text-xs">{c.displayName || 'Anonymous'}</p>
                                            <p className="text-[9px] text-gray-500">{c.phoneNumber}</p>
                                        </div>
                                        <span className="material-symbols-outlined text-primary text-base">add_circle</span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="flex flex-col gap-2.5">
                        {!selectedCustomer && (
                            <div className="flex flex-col sm:flex-row gap-2.5">
                                <input
                                    type="text"
                                    placeholder="Full Name"
                                    value={formData.fullName}
                                    onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                                    className="w-full sm:w-1/2 bg-black/40 border border-white/10 rounded-2xl px-4 py-3.5 lg:py-4.5 text-[10px] lg:text-sm text-white focus:border-primary outline-none transition-all"
                                />
                                <input
                                    type="text"
                                    placeholder="Phone Number"
                                    value={formData.phoneNumber}
                                    onChange={(e) => setFormData({ ...formData, phoneNumber: e.target.value })}
                                    className="w-full sm:w-1/2 bg-black/40 border border-white/10 rounded-2xl px-4 py-3.5 lg:py-4.5 text-[10px] lg:text-sm text-white focus:border-primary outline-none transition-all"
                                />
                            </div>
                        )}

                        {orderType === 'delivery' && (
                            <div className="relative group">
                                <span className="absolute left-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-gray-500 text-lg group-focus-within:text-primary transition-colors">location_on</span>
                                <input
                                    type="text"
                                    placeholder="Full Delivery Address"
                                    value={formData.address}
                                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                                    className="w-full bg-black/40 border border-white/10 rounded-2xl py-3.5 lg:py-4.5 pl-10 pr-4 text-[10px] lg:text-sm text-white focus:border-primary outline-none transition-all"
                                />
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

export default PosHeader;
