import { X, LayoutGrid, Monitor, CheckCircle2, Circle, Wallet, Utensils, ShoppingBag, Bike, Eye, EyeOff, DollarSign, CreditCard, BookOpen, Users, List, Type, Globe, UserCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useConfig } from '../../context/ConfigContext';
import { usePlan } from '../../context/PlanContext';
import type { FC } from 'react';

interface StationSettingsModalProps {
    isOpen: boolean;
    onClose: () => void;
    config: {
        requireTableForDineIn: boolean;
        defaultPaymentPaid: boolean;
        defaultOrderType: 'dine_in' | 'pickup' | 'delivery' | 'kiosk';
        hideHeader: boolean;
        hideCategories: boolean;
        defaultPaymentMethod: 'cash' | 'card' | 'ledger';
        enabledPaymentMethods: ('cash' | 'card' | 'ledger')[];
        defaultAssignToMe: boolean;
        hideAssignToMe: boolean;
        assignStaffDineIn: boolean;
        assignStaffPickup: boolean;
        assignStaffDelivery: boolean;
        visibleStaffRoles: string[];
        itemCardDesign?: 'classic' | 'modern' | 'compact' | 'text';
        gridColumns?: number;
        showCartImages?: boolean;
        showWallet?: boolean;
        showServeQueue?: boolean;
        showOutOfStockItems?: boolean;
        showPartnerDropdown?: boolean;
        showItemNotes?: boolean;
        stationId?: string;
        useCheckoutCalculator?: boolean;
    };
    onSave: (config: any) => void;
    deliveryMethodAccess?: string[];
}

const StationSettingsModal: FC<StationSettingsModalProps> = ({ isOpen, onClose, config, onSave, deliveryMethodAccess }) => {
    const { canAssignStaff, role, stationId: profileStationId } = useAuth();
    const { features } = useConfig();
    const { plan } = usePlan();
    const isRetailMode = features.scanCentricMode;

    if (!isOpen) return null;

    const isSuperAdmin = role === 'superadmin';

    const orderTypes = [
        { id: 'dine_in', label: isRetailMode ? 'Walk-in' : 'Dine-In', icon: isRetailMode ? UserCheck : Utensils },
        { id: 'pickup', label: 'Pickup', icon: ShoppingBag },
        { id: 'delivery', label: 'Delivery', icon: Bike }
    ].filter(type => {
        if (deliveryMethodAccess && deliveryMethodAccess.length > 0) {
            return deliveryMethodAccess.includes(type.id);
        }
        return true;
    });

    return (
        <div className="fixed inset-0 z-[300] flex items-center justify-center p-4 bg-dark/80 backdrop-blur-sm animate-in fade-in duration-200" onClick={onClose}>
            <div
                className="bg-surface border border-border-subtle w-full max-w-md rounded-3xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="p-6 border-b border-border-subtle flex justify-between items-center bg-surface">
                    <h2 className="text-xl font-black text-text-main uppercase tracking-tighter flex items-center gap-2">
                        <Monitor className="text-primary w-6 h-6" />
                        Station Config
                    </h2>
                    <button onClick={onClose} className="size-10 rounded-full hover:bg-surface-light flex items-center justify-center text-text-muted transition-colors cursor-pointer">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="p-6 space-y-6 max-h-[70vh] overflow-y-auto no-scrollbar">
                    <div className="bg-primary/5 p-4 rounded-3xl border border-primary/10">
                        <p className="text-[10px] font-black text-primary uppercase tracking-[0.2em] mb-3">Terminal Identification</p>
                        <div className="flex items-center gap-3">
                            <div className="flex-1">
                                <label className="text-[9px] font-bold text-text-muted uppercase tracking-widest block mb-1">Station ID (For Offline Sync)</label>
                                <input
                                    type="text"
                                    maxLength={3}
                                    disabled={!!profileStationId}
                                    value={config.stationId || 'S1'}
                                    onChange={(e) => onSave({ ...config, stationId: e.target.value.toUpperCase() })}
                                    className={`w-full bg-surface-lighter border border-border-subtle rounded-xl px-4 py-3 text-sm font-black text-text-main focus:border-primary outline-none uppercase ${profileStationId ? 'opacity-50 cursor-not-allowed' : ''}`}
                                    placeholder="e.g. S1"
                                />
                                {profileStationId && (
                                    <p className="text-[8px] text-primary font-black uppercase mt-1">Managed by Admin Profile</p>
                                )}
                            </div>
                            <div className="size-12 rounded-xl bg-primary/20 flex items-center justify-center text-primary shrink-0">
                                <Monitor size={24} />
                            </div>
                        </div>
                    </div>

                    <div>
                        <p className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em] mb-4">Default Order Type</p>
                        <div className="grid grid-cols-3 gap-2">
                            {orderTypes
                                .filter(type => isSuperAdmin || !deliveryMethodAccess || deliveryMethodAccess.length === 0 || deliveryMethodAccess.includes(type.id))
                                .map((type) => (
                                    <button
                                        key={type.id}
                                        onClick={() => onSave({ ...config, defaultOrderType: type.id })}
                                        className={`flex flex-col items-center gap-2 p-3 rounded-2xl border transition-all cursor-pointer ${config.defaultOrderType === type.id
                                            ? 'bg-primary/20 border-primary text-primary'
                                            : 'bg-surface-light border-border-subtle text-text-muted hover:border-primary/30'
                                            }`}
                                    >
                                        <type.icon size={20} />
                                        <span className="text-[9px] font-black uppercase tracking-wider">{type.label}</span>
                                    </button>
                                ))}
                        </div>
                    </div>



                    <div className="space-y-3">
                        <p className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em] mb-4">UI Layout</p>
                        <div className="grid grid-cols-2 gap-3">
                            <button
                                onClick={() => onSave({ ...config, hideHeader: !config.hideHeader })}
                                className={`flex items-center gap-3 p-3.5 rounded-2xl border transition-all cursor-pointer ${config.hideHeader ? 'bg-red-500/10 border-red-500/20 text-red-500' : 'bg-surface-light border-border-subtle text-text-muted transition-colors hover:border-primary/30'}`}
                            >
                                {config.hideHeader ? <EyeOff size={18} /> : <Eye size={18} />}
                                <span className="text-[10px] font-black uppercase tracking-wider">{config.hideHeader ? 'Header Hidden' : 'Show Header'}</span>
                            </button>
                            <button
                                onClick={() => onSave({ ...config, hideCategories: !config.hideCategories })}
                                className={`flex items-center gap-3 p-3.5 rounded-2xl border transition-all cursor-pointer ${config.hideCategories ? 'bg-red-500/10 border-red-500/20 text-red-500' : 'bg-surface-light border-border-subtle text-text-muted transition-colors hover:border-primary/30'}`}
                            >
                                {config.hideCategories ? <EyeOff size={18} /> : <Eye size={18} />}
                                <span className="text-[10px] font-black uppercase tracking-wider">{config.hideCategories ? 'Cats. Hidden' : 'Show Cats.'}</span>
                            </button>
                        </div>

                        <div className="grid grid-cols-2 gap-3 mt-3">
                            <button
                                onClick={() => onSave({ ...config, itemCardDesign: 'classic' })}
                                className={`flex flex-col items-center gap-2 p-3 rounded-2xl border transition-all cursor-pointer ${config.itemCardDesign === 'classic' || !config.itemCardDesign ? 'bg-primary/20 border-primary text-primary' : 'bg-surface-light border-border-subtle text-text-muted hover:border-primary/30'}`}
                            >
                                <Monitor size={20} />
                                <span className="text-[9px] font-black uppercase tracking-wider text-center">Full Image<br />(Classic)</span>
                            </button>
                            <button
                                onClick={() => onSave({ ...config, itemCardDesign: 'modern' })}
                                className={`flex flex-col items-center gap-2 p-3 rounded-2xl border transition-all cursor-pointer ${config.itemCardDesign === 'modern' ? 'bg-primary/20 border-primary text-primary' : 'bg-surface-light border-border-subtle text-text-muted hover:border-primary/30'}`}
                            >
                                <LayoutGrid size={20} />
                                <span className="text-[9px] font-black uppercase tracking-wider text-center">Image + Text<br />(Modern)</span>
                            </button>
                            <button
                                onClick={() => onSave({ ...config, itemCardDesign: 'compact' })}
                                className={`flex flex-col items-center gap-2 p-3 rounded-2xl border transition-all cursor-pointer ${config.itemCardDesign === 'compact' ? 'bg-primary/20 border-primary text-primary' : 'bg-surface-light border-border-subtle text-text-muted hover:border-primary/30'}`}
                            >
                                <List size={20} />
                                <span className="text-[9px] font-black uppercase tracking-wider text-center">Compact Grid<br />(List Mode)</span>
                            </button>
                            <button
                                onClick={() => onSave({ ...config, itemCardDesign: 'text' })}
                                className={`flex flex-col items-center gap-2 p-3 rounded-2xl border transition-all cursor-pointer ${config.itemCardDesign === 'text' ? 'bg-primary/20 border-primary text-primary' : 'bg-surface-light border-border-subtle text-text-muted hover:border-primary/30'}`}
                            >
                                <Type size={20} />
                                <span className="text-[9px] font-black uppercase tracking-wider text-center">Only Text<br />(Super Compact)</span>
                            </button>
                        </div>

                        <div className="bg-surface-light p-4 rounded-2xl border border-border-subtle mt-3">
                            <p className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em] mb-4">Grid Density ({config.gridColumns || 4} Columns)</p>
                            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
                                {[1, 2, 3, 4, 5, 6].map((num) => (
                                    <button
                                        key={num}
                                        onClick={() => onSave({ ...config, gridColumns: num })}
                                        className={`size-10 shrink-0 rounded-xl border flex items-center justify-center font-black transition-all cursor-pointer ${ (config.gridColumns || 4) === num ? 'bg-primary border-primary text-black' : 'bg-surface border-border-subtle text-text-muted hover:border-primary/20' }`}
                                    >
                                        {num}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>

                    <div className="space-y-3">
                        <p className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em] mb-4">Interface Behavior</p>

                        {!isRetailMode && (isSuperAdmin || !deliveryMethodAccess || deliveryMethodAccess.includes('dine_in')) && (
                            <button
                                onClick={() => onSave({ ...config, requireTableForDineIn: !config.requireTableForDineIn })}
                                className="w-full flex items-center gap-4 p-4 rounded-2xl bg-surface-light border border-border-subtle hover:border-primary/30 transition-all group cursor-pointer"
                            >
                                <div className={`size-12 rounded-xl flex items-center justify-center shrink-0 transition-colors ${config.requireTableForDineIn ? 'bg-primary text-black' : 'bg-surface-lighter text-text-muted'}`}>
                                    <LayoutGrid size={24} />
                                </div>
                                <div className="flex-1 text-left">
                                    <h4 className="text-text-main font-bold text-sm uppercase">Table Selection</h4>
                                    <p className="text-[10px] text-text-muted uppercase tracking-wider">Required for Dine-in orders</p>
                                </div>
                                {config.requireTableForDineIn ? <CheckCircle2 className="text-primary" /> : <Circle className="text-text-muted" />}
                            </button>
                        )}

                        <button
                            onClick={() => onSave({ ...config, defaultPaymentPaid: !config.defaultPaymentPaid })}
                            className="w-full flex items-center gap-4 p-4 rounded-2xl bg-surface-light border border-border-subtle hover:border-primary/30 transition-all group cursor-pointer"
                        >
                            <div className={`size-12 rounded-xl flex items-center justify-center shrink-0 transition-colors ${config.defaultPaymentPaid ? 'bg-green-500 text-white' : 'bg-surface-lighter text-text-muted'}`}>
                                <Wallet size={24} />
                            </div>
                            <div className="flex-1 text-left">
                                <h4 className="text-text-main font-bold text-sm uppercase">Payment Status</h4>
                                <p className="text-[10px] text-text-muted uppercase tracking-wider">New orders as {config.defaultPaymentPaid ? 'Paid' : 'Unpaid'}</p>
                            </div>
                            {config.defaultPaymentPaid ? <CheckCircle2 className="text-green-500" /> : <Circle className="text-text-muted" />}
                        </button>

                        <button
                            onClick={() => onSave({ ...config, useCheckoutCalculator: config.useCheckoutCalculator !== undefined ? !config.useCheckoutCalculator : false })}
                            className="w-full flex items-center gap-4 p-4 rounded-2xl bg-surface-light border border-border-subtle hover:border-primary/30 transition-all group cursor-pointer"
                        >
                            <div className={`size-12 rounded-xl flex items-center justify-center shrink-0 transition-colors ${(config.useCheckoutCalculator ?? true) ? 'bg-primary text-black' : 'bg-surface-lighter text-text-muted'}`}>
                                <DollarSign size={24} />
                            </div>
                            <div className="flex-1 text-left">
                                <h4 className="text-text-main font-bold text-sm uppercase">Checkout Calculator</h4>
                                <p className="text-[10px] text-text-muted uppercase tracking-wider">Use calculator on checkout for cash payments</p>
                            </div>
                            {(config.useCheckoutCalculator ?? true) ? <CheckCircle2 className="text-primary" /> : <Circle className="text-text-muted" />}
                        </button>

                        {plan?.allowedPermissions?.includes('staff') && (
                            <>
                                <button
                                    onClick={() => onSave({ ...config, defaultAssignToMe: !config.defaultAssignToMe })}
                                    className="w-full flex items-center gap-4 p-4 rounded-2xl bg-surface-light border border-border-subtle hover:border-primary/30 transition-all group cursor-pointer"
                                >
                                    <div className={`size-12 rounded-xl flex items-center justify-center shrink-0 transition-colors ${config.defaultAssignToMe ? 'bg-primary text-black' : 'bg-surface-lighter text-text-muted'}`}>
                                        <Bike size={24} />
                                    </div>
                                    <div className="flex-1 text-left">
                                        <h4 className="text-text-main font-bold text-sm uppercase">Self Assignment</h4>
                                        <p className="text-[10px] text-text-muted uppercase tracking-wider">Default: {config.defaultAssignToMe ? 'Assigned to Me' : 'Unassigned'}</p>
                                    </div>
                                    {config.defaultAssignToMe ? <CheckCircle2 className="text-primary" /> : <Circle className="text-text-muted" />}
                                </button>

                                <button
                                    onClick={() => onSave({ ...config, hideAssignToMe: !config.hideAssignToMe })}
                                    className="w-full flex items-center gap-4 p-4 rounded-2xl bg-surface-light border border-border-subtle hover:border-primary/30 transition-all group cursor-pointer"
                                >
                                    <div className={`size-12 rounded-xl flex items-center justify-center shrink-0 transition-colors ${config.hideAssignToMe ? 'bg-red-500/10 text-red-500' : 'bg-surface-lighter text-text-muted'}`}>
                                        {config.hideAssignToMe ? <EyeOff size={24} /> : <Eye size={24} />}
                                    </div>
                                    <div className="flex-1 text-left">
                                        <h4 className="text-text-main font-bold text-sm uppercase">Cart UI Cleaner</h4>
                                        <p className="text-[10px] text-text-muted uppercase tracking-wider">{config.hideAssignToMe ? 'Hide' : 'Show'} Assignment Toggle</p>
                                    </div>
                                    {config.hideAssignToMe ? <CheckCircle2 className="text-red-500" /> : <Circle className="text-text-muted" />}
                                </button>
                            </>
                        )}

                        <button
                            onClick={() => onSave({ ...config, showCartImages: config.showCartImages ?? true ? !config.showCartImages : true })}
                            className="w-full flex items-center gap-4 p-4 rounded-2xl bg-surface-light border border-border-subtle hover:border-primary/30 transition-all group cursor-pointer"
                        >
                            <div className={`size-12 rounded-xl flex items-center justify-center shrink-0 transition-colors ${config.showCartImages ?? true ? 'bg-primary text-black' : 'bg-surface-lighter text-text-muted'}`}>
                                <Monitor size={24} />
                            </div>
                            <div className="flex-1 text-left">
                                <h4 className="text-text-main font-bold text-sm uppercase">Cart Detail Level</h4>
                                <p className="text-[10px] text-text-muted uppercase tracking-wider">{config.showCartImages ?? true ? 'Hide' : 'Show'} Item Images in Cart</p>
                            </div>
                            {config.showCartImages ?? true ? <CheckCircle2 className="text-primary" /> : <Circle className="text-text-muted" />}
                        </button>

                        {canAssignStaff && plan?.allowedPermissions?.includes('staff') && (
                            <button
                                onClick={() => onSave({ ...config, showWallet: !config.showWallet })}
                                className="w-full flex items-center gap-4 p-4 rounded-2xl bg-surface-light border border-border-subtle hover:border-primary/30 transition-all group cursor-pointer"
                            >
                                <div className={`size-12 rounded-xl flex items-center justify-center shrink-0 transition-colors ${config.showWallet ? 'bg-primary text-black' : 'bg-surface-lighter text-text-muted'}`}>
                                    <Wallet size={24} />
                                </div>
                                <div className="flex-1 text-left">
                                    <h4 className="text-text-main font-bold text-sm uppercase">Quick Wallet</h4>
                                    <p className="text-[10px] text-text-muted uppercase tracking-wider">{config.showWallet ? 'Showing' : 'Hidden'} in Header (Ledger)</p>
                                </div>
                                {config.showWallet ? <CheckCircle2 className="text-primary" /> : <Circle className="text-text-muted" />}
                            </button>
                        )}

                        {!isRetailMode && (!plan?.businessType || plan?.businessType === 'restaurant') && (
                            <button
                                onClick={() => onSave({ ...config, showServeQueue: config.showServeQueue ?? true ? !config.showServeQueue : true })}
                                className="w-full flex items-center gap-4 p-4 rounded-2xl bg-surface-light border border-border-subtle hover:border-primary/30 transition-all group cursor-pointer"
                            >
                                <div className={`size-12 rounded-xl flex items-center justify-center shrink-0 transition-colors ${config.showServeQueue ?? true ? 'bg-primary text-black' : 'bg-surface-lighter text-text-muted'}`}>
                                    <Utensils size={24} />
                                </div>
                                <div className="flex-1 text-left">
                                    <h4 className="text-text-main font-bold text-sm uppercase">Serve Queue</h4>
                                    <p className="text-[10px] text-text-muted uppercase tracking-wider">{config.showServeQueue ?? true ? 'Showing' : 'Hidden'} in Header (Ready Orders)</p>
                                </div>
                                {config.showServeQueue ?? true ? <CheckCircle2 className="text-primary" /> : <Circle className="text-text-muted" />}
                            </button>
                        )}
                        <button
                            onClick={() => onSave({ ...config, showOutOfStockItems: !config.showOutOfStockItems })}
                            className="w-full flex items-center gap-4 p-4 rounded-2xl bg-surface-light border border-border-subtle hover:border-primary/30 transition-all group cursor-pointer"
                        >
                            <div className={`size-12 rounded-xl flex items-center justify-center shrink-0 transition-colors ${config.showOutOfStockItems ? 'bg-amber-500 text-white' : 'bg-surface-lighter text-text-muted'}`}>
                                <ShoppingBag size={24} />
                            </div>
                            <div className="flex-1 text-left">
                                <h4 className="text-text-main font-bold text-sm uppercase">Stock Visibility</h4>
                                <p className="text-[10px] text-text-muted uppercase tracking-wider">{config.showOutOfStockItems ? 'Showing' : 'Hidden'} Out of Stock Items</p>
                            </div>
                            {config.showOutOfStockItems ? <CheckCircle2 className="text-amber-500" /> : <Circle className="text-text-muted" />}
                        </button>

                        <button
                            onClick={() => onSave({ ...config, showPartnerDropdown: config.showPartnerDropdown ?? true ? false : true })}
                            className="w-full flex items-center gap-4 p-4 rounded-2xl bg-surface-light border border-border-subtle hover:border-primary/30 transition-all group cursor-pointer"
                        >
                            <div className={`size-12 rounded-xl flex items-center justify-center shrink-0 transition-colors ${config.showPartnerDropdown ?? true ? 'bg-primary text-black' : 'bg-surface-lighter text-text-muted'}`}>
                                <Globe size={24} />
                            </div>
                            <div className="flex-1 text-left">
                                <h4 className="text-text-main font-bold text-sm uppercase">Partner Dropdown</h4>
                                <p className="text-[10px] text-text-muted uppercase tracking-wider">{config.showPartnerDropdown ?? true ? 'Showing' : 'Hidden'} in Header</p>
                            </div>
                            {config.showPartnerDropdown ?? true ? <CheckCircle2 className="text-primary" /> : <Circle className="text-text-muted" />}
                        </button>

                        <button
                            onClick={() => {
                                const currentVal = config.showItemNotes !== undefined ? config.showItemNotes : (!plan?.businessType || plan?.businessType === 'restaurant');
                                onSave({ ...config, showItemNotes: !currentVal });
                            }}
                            className="w-full flex items-center gap-4 p-4 rounded-2xl bg-surface-light border border-border-subtle hover:border-primary/30 transition-all group cursor-pointer"
                        >
                            <div className={`size-12 rounded-xl flex items-center justify-center shrink-0 transition-colors ${(config.showItemNotes !== undefined ? config.showItemNotes : (!plan?.businessType || plan?.businessType === 'restaurant')) ? 'bg-primary text-black' : 'bg-surface-lighter text-text-muted'}`}>
                                <List size={24} />
                            </div>
                            <div className="flex-1 text-left">
                                <h4 className="text-text-main font-bold text-sm uppercase">Cart & Item Notes</h4>
                                <p className="text-[10px] text-text-muted uppercase tracking-wider">{(config.showItemNotes !== undefined ? config.showItemNotes : (!plan?.businessType || plan?.businessType === 'restaurant')) ? 'Showing' : 'Hidden'} in Cart (General & Item Notes)</p>
                            </div>
                            {(config.showItemNotes !== undefined ? config.showItemNotes : (!plan?.businessType || plan?.businessType === 'restaurant')) ? <CheckCircle2 className="text-primary" /> : <Circle className="text-text-muted" />}
                        </button>

                    </div>
                    {canAssignStaff && plan?.allowedPermissions?.includes('staff') && !isRetailMode && (
                        <div className="space-y-3">
                            <p className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em] mb-4">Staff Assignment (Popups)</p>
                            <div className="grid grid-cols-1 gap-2">
                                {(isSuperAdmin || !deliveryMethodAccess || deliveryMethodAccess.includes('dine_in')) && (
                                    <button
                                        onClick={() => onSave({ ...config, assignStaffDineIn: !config.assignStaffDineIn })}
                                        className={`w-full flex items-center gap-4 p-4 rounded-2xl bg-surface-light border transition-all group cursor-pointer ${config.assignStaffDineIn ? 'border-primary/50 bg-primary/5' : 'border-border-subtle hover:border-primary/30'}`}
                                    >
                                        <div className={`size-12 rounded-xl flex items-center justify-center shrink-0 transition-colors ${config.assignStaffDineIn ? 'bg-primary text-black' : 'bg-surface-lighter text-text-muted'}`}>
                                            <Users size={24} />
                                        </div>
                                        <div className="flex-1 text-left">
                                            <h4 className="text-text-main font-bold text-sm uppercase">Dine-In Staff</h4>
                                            <p className="text-[10px] text-text-muted uppercase tracking-wider">Ask for Waiter on checkout</p>
                                        </div>
                                        {config.assignStaffDineIn ? <CheckCircle2 className="text-primary" /> : <Circle className="text-text-muted" />}
                                    </button>
                                )}

                                {(isSuperAdmin || !deliveryMethodAccess || deliveryMethodAccess.includes('pickup')) && (
                                    <button
                                        onClick={() => onSave({ ...config, assignStaffPickup: !config.assignStaffPickup })}
                                        className={`w-full flex items-center gap-4 p-4 rounded-2xl bg-surface-light border transition-all group cursor-pointer ${config.assignStaffPickup ? 'border-primary/50 bg-primary/5' : 'border-border-subtle hover:border-primary/30'}`}
                                    >
                                        <div className={`size-12 rounded-xl flex items-center justify-center shrink-0 transition-colors ${config.assignStaffPickup ? 'bg-primary text-black' : 'bg-surface-lighter text-text-muted'}`}>
                                            <Users size={24} />
                                        </div>
                                        <div className="flex-1 text-left">
                                            <h4 className="text-text-main font-bold text-sm uppercase">Pickup Staff</h4>
                                            <p className="text-[10px] text-text-muted uppercase tracking-wider">Assign staff for Pickup orders</p>
                                        </div>
                                        {config.assignStaffPickup ? <CheckCircle2 className="text-primary" /> : <Circle className="text-text-muted" />}
                                    </button>
                                )}

                                {(isSuperAdmin || !deliveryMethodAccess || deliveryMethodAccess.includes('delivery')) && (
                                    <button
                                        onClick={() => onSave({ ...config, assignStaffDelivery: !config.assignStaffDelivery })}
                                        className={`w-full flex items-center gap-4 p-4 rounded-2xl bg-surface-light border transition-all group cursor-pointer ${config.assignStaffDelivery ? 'border-primary/50 bg-primary/5' : 'border-border-subtle hover:border-primary/30'}`}
                                    >
                                        <div className={`size-12 rounded-xl flex items-center justify-center shrink-0 transition-colors ${config.assignStaffDelivery ? 'bg-primary text-black' : 'bg-surface-lighter text-text-muted'}`}>
                                            <Users size={24} />
                                        </div>
                                        <div className="flex-1 text-left">
                                            <h4 className="text-text-main font-bold text-sm uppercase">Delivery Staff</h4>
                                            <p className="text-[10px] text-text-muted uppercase tracking-wider">Mandatory Rider selection</p>
                                        </div>
                                        {config.assignStaffDelivery ? <CheckCircle2 className="text-primary" /> : <Circle className="text-text-muted" />}
                                    </button>
                                )}
                            </div>
                        </div>
                    )}
                    <div className="space-y-4">
                        <p className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em]">Payment Methods Control</p>

                        <div className="space-y-2">
                            <p className="text-[8px] font-black text-text-muted/60 uppercase tracking-widest px-1">Default Method</p>
                            <div className="flex bg-dark/20 p-1 rounded-xl border border-border-subtle">
                                {[
                                    { id: 'cash', label: 'Cash' },
                                    { id: 'card', label: 'Online' },
                                    { id: 'ledger', label: 'Khata' }
                                ].map(method => (
                                    <button
                                        key={method.id}
                                        onClick={() => onSave({ ...config, defaultPaymentMethod: method.id })}
                                        className={`flex-1 py-2 text-[10px] font-black uppercase tracking-widest rounded-lg transition-all cursor-pointer ${config.defaultPaymentMethod === method.id ? 'bg-primary text-black' : 'text-text-muted hover:text-text-main'}`}
                                    >
                                        {method.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="space-y-2">
                            <p className="text-[8px] font-black text-text-muted/60 uppercase tracking-widest px-1">Enabled Methods</p>
                            <div className="grid grid-cols-1 gap-2">
                                {[
                                    { id: 'cash', label: 'Cash Payment', desc: 'Accept physical cash' },
                                    { id: 'card', label: 'Online Payment', desc: 'Card / Bank / Wallet' },
                                    { id: 'ledger', label: 'Khata (Ledger)', desc: 'Trust-based credit' }
                                ].map(method => {
                                    const isEnabled = config.enabledPaymentMethods?.includes(method.id as any) ?? true;
                                    return (
                                        <button
                                            key={method.id}
                                            onClick={() => {
                                                const current = config.enabledPaymentMethods || ['cash', 'card', 'ledger'];
                                                const next = isEnabled
                                                    ? current.filter(m => m !== method.id)
                                                    : [...current, method.id];
                                                if (next.length > 0) onSave({ ...config, enabledPaymentMethods: next });
                                            }}
                                            className={`flex items-center gap-3 p-3 rounded-xl border transition-all cursor-pointer ${isEnabled ? 'bg-surface-light border-primary/20' : 'bg-surface-lighter border-border-subtle'}`}
                                        >
                                            <div className={`size-8 rounded-lg flex items-center justify-center ${isEnabled ? 'bg-primary/10 text-primary' : 'bg-dark/20 text-text-muted'}`}>
                                                {method.id === 'cash' ? <DollarSign size={16} /> : method.id === 'card' ? <CreditCard size={16} /> : <BookOpen size={16} />}
                                            </div>
                                            <div className="flex-1 text-left">
                                                <p className="text-[10px] font-black text-text-main uppercase tracking-tight">{method.label}</p>
                                                <p className="text-[8px] text-text-muted font-medium">{method.desc}</p>
                                            </div>
                                            {isEnabled ? <CheckCircle2 size={16} className="text-primary" /> : <div className="size-4 rounded-full border border-border-subtle" />}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                </div>

                <div className="p-6 bg-dark/20 border-t border-border-subtle">
                    <button
                        onClick={onClose}
                        className="w-full py-4 bg-surface-light hover:bg-surface-lighter text-text-main font-black uppercase text-xs tracking-[0.2em] rounded-xl transition-all cursor-pointer"
                    >
                        Close Settings
                    </button>
                </div>
            </div>
        </div >
    );
};

export default StationSettingsModal;
