import React from 'react';

interface OrderReceiptsProps {
    order: any;
    settings?: any;
    receiptSettings?: any;
    printType: 'customer' | 'kot' | 'all';
    preview?: boolean;
}


export default function OrderReceipts({ order, settings, receiptSettings, printType, preview }: OrderReceiptsProps) {

    if (!order) return null;

    const {
        id,
        contactInfo,
        items,
        deliveryMethod,
        shippingAddress,
        kitchenInstructions,
        deliveryInstructions,
        subtotal,
        deliveryFee,
        tax,
        total,
        discount,
        packagingCharges,
        createdAt,
        orderNumber
    } = order;

    const orderDate = createdAt?.seconds ? new Date(createdAt.seconds * 1000) : new Date(createdAt);
    const formattedDate = new Intl.DateTimeFormat('en-US', {
        dateStyle: 'short',
        timeStyle: 'short'
    }).format(orderDate);

    const restaurantInfo = settings || {
        restaurantName: 'HAFIZ SONS',
        address: 'Main Boulevard, G-Block, Phase 5 DHA',
        phone: '0300-1234567',
    };

    const showCustomer = printType === 'customer' || printType === 'all';
    const showKot = printType === 'kot' || printType === 'all';

    // Resolve Settings
    let rSettings = receiptSettings || {};
    if (rSettings.types && !rSettings.showRestaurantInfo) {
        // Heuristic: if it has `types` but missing root flags, it's a Full Config. 
        // Actually, safer to check if `types` exists.
        const orderType = order.deliveryMethod === 'kiosk' ? 'on_spot' : (order.deliveryMethod || 'default');
        const typeSettings = rSettings.types[orderType] || rSettings.types.default || {};
        rSettings = {
            ...typeSettings,
            footerMessage: typeSettings.footerMessage || rSettings.common?.footerMessage || rSettings.footerMessage
        };
    }
    // Default Fallbacks if flat object or resolved object is missing keys
    const s = {
        showRestaurantInfo: rSettings.showRestaurantInfo ?? true,
        showOrderInfo: rSettings.showOrderInfo ?? true,
        showCustomerDetails: rSettings.showCustomerDetails ?? true,
        showItems: rSettings.showItems ?? true,
        showTotals: rSettings.showTotals ?? true,
        showFooter: rSettings.showFooter ?? true,
        footerMessage: rSettings.footerMessage || 'Thank you! Visit again.'
    };

    return (
        <div className={`${!preview ? 'print-only' : ''} receipt-container bg-white text-black font-mono`}>

            {/* 1. CUSTOMER RECEIPT */}
            {showCustomer && (
                <div className={`${showKot ? 'mb-12 border-b-2 border-dashed border-black pb-12' : ''}`}>
                    {/* Header - Controlled by Settings */}
                    {s.showRestaurantInfo && (
                        <div className="text-center mb-6">
                            <h1 className="text-2xl font-black uppercase m-0 leading-tight">{restaurantInfo.restaurantName}</h1>
                            <p className="text-[12px] m-0 font-bold">{restaurantInfo.address}</p>
                            <p className="text-[12px] m-0 font-bold">Tel: {restaurantInfo.phone}</p>
                            <div className="border-t-2 border-b-2 border-black my-4 py-1">
                                <h2 className="text-base font-black uppercase m-0 tracking-widest text-center">SALE RECEIPT</h2>
                            </div>
                        </div>
                    )}

                    {s.showOrderInfo && (
                        <div className="text-[11px] mb-6 space-y-1 font-bold">
                            <div className="flex justify-between uppercase">
                                <span>Order No:</span>
                                <span className="text-sm font-black">#{orderNumber ? orderNumber.toString().padStart(3, '0') : '000'}</span>
                            </div>
                            <div className="flex justify-between">
                                <span>Date:</span>
                                <span>{formattedDate}</span>
                            </div>
                            <div className="flex justify-between text-xs font-black uppercase border-y border-black py-1">
                                <span>Type:</span>
                                <span>
                                    {deliveryMethod?.replace('_', ' ')}
                                    {deliveryMethod === 'dine_in' && order.tableNumber ? ` (${order.tableNumber})` : ''}
                                </span>
                            </div>
                        </div>
                    )}

                    {/* Customer Info - Controlled by Settings */}
                    {s.showCustomerDetails && (
                        <div className="mb-4 text-[11px] border-b border-black pb-4">
                            <p className="font-black uppercase">{contactInfo?.fullName}</p>
                            <p className="font-bold">{contactInfo?.phoneNumber}</p>
                            {deliveryMethod === 'delivery' && (
                                <p className="mt-1 font-bold uppercase leading-tight">{shippingAddress}</p>
                            )}
                        </div>
                    )}

                    {s.showItems && (
                        <div className="mb-6">
                            <table className="w-full text-left text-[11px] border-collapse">
                                <thead>
                                    <tr className="border-b-2 border-black">
                                        <th className="py-2 font-black uppercase">Item</th>
                                        <th className="py-2 text-center font-black">Qty</th>
                                        <th className="py-2 text-right font-black">Total</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {items.map((item: any, idx: number) => (
                                        <React.Fragment key={idx}>
                                            <tr className="border-b border-black">
                                                <td className="py-2 pr-2 align-top">
                                                    <span className="font-black uppercase leading-tight block">{item.title}</span>
                                                    {item.selectedVariant && <span className="text-[10px] block font-bold">- SIZE: {item.selectedVariant.label}</span>}
                                                </td>
                                                <td className="py-2 text-center align-top font-bold text-sm">{item.quantity}</td>
                                                <td className="py-2 text-right align-top font-bold">{(item.price * item.quantity).toFixed(0)}</td>
                                            </tr>
                                            {item.category === 'deals' && item.items && item.items.map((sub: any, sIdx: number) => (
                                                <tr key={`sub-${sIdx}`} className="bg-white">
                                                    <td colSpan={3} className="py-1 pl-4 text-[10px] font-bold uppercase italic">
                                                        + {sub.productTitle} (x{sub.quantity})
                                                    </td>
                                                </tr>
                                            ))}
                                        </React.Fragment>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {s.showTotals && (
                        <div className="w-full text-[11px] space-y-1 font-bold">
                            <div className="flex justify-between">
                                <span>SUBTOTAL:</span>
                                <span>{subtotal?.toFixed(0)}</span>
                            </div>
                            {discount > 0 && (
                                <div className="flex justify-between">
                                    <span className="uppercase">Discount:</span>
                                    <span>-{discount?.toFixed(0)}</span>
                                </div>
                            )}
                            {deliveryFee > 0 && (
                                <div className="flex justify-between">
                                    <span className="uppercase">DELIVERY FEE:</span>
                                    <span>{deliveryFee?.toFixed(0)}</span>
                                </div>
                            )}
                            {packagingCharges > 0 && (
                                <div className="flex justify-between">
                                    <span className="uppercase">PACKAGING:</span>
                                    <span>{packagingCharges?.toFixed(0)}</span>
                                </div>
                            )}
                            {tax > 0 && (
                                <div className="flex justify-between">
                                    <span className="uppercase">TAX:</span>
                                    <span>{tax?.toFixed(0)}</span>
                                </div>
                            )}
                            <div className="flex justify-between border-t-2 border-black pt-2 !mt-4 font-black">
                                <span className="text-base uppercase tracking-tighter">NET PAYABLE:</span>
                                <span className="text-lg">Rs. {total?.toFixed(0)}</span>
                            </div>
                        </div>
                    )}

                    {deliveryInstructions && (
                        <div className="mt-4 border-2 border-black p-2 bg-black text-white">
                            <p className="text-[10px] font-black uppercase">Customer Note:</p>
                            <p className="text-[12px] font-bold uppercase leading-tight">{deliveryInstructions}</p>
                        </div>
                    )}

                    <div className="text-center mt-12 mb-4">
                        {s.showFooter && (
                            <p className="text-[10px] font-black">{s.footerMessage}</p>
                        )}
                        <p className="text-[8px] font-bold uppercase mt-1">Order Ref: {id.toUpperCase()}</p>
                    </div>
                </div>
            )}

            {/* SPACER IF BOTH */}
            {showCustomer && showKot && <div className="page-break h-10"></div>}

            {/* 2. KOT (KITCHEN ORDER TICKET) */}
            {showKot && (
                <div className="p-2 pt-4">
                    <div className="text-center mb-4 border-b-4 border-black pb-4">
                        <h1 className="text-4xl font-black m-0 mb-2 leading-none">K.O.T</h1>
                        <div className="flex justify-between items-center bg-black text-white px-2 py-1 mt-2">
                            <span className="text-sm font-black uppercase">
                                {deliveryMethod?.replace('_', ' ')}
                                {deliveryMethod === 'dine_in' && order.tableNumber ? ` (T${order.tableNumber})` : ''}
                            </span>
                            <span className="text-xl font-black">#{orderNumber ? orderNumber.toString().padStart(3, '0') : id.slice(-6).toUpperCase()}</span>
                        </div>
                        <p className="text-[10px] font-bold mt-2 uppercase">{formattedDate}</p>
                    </div>

                    <div className="mb-6">
                        <table className="w-full text-left">
                            <thead>
                                <tr className="border-b-4 border-black">
                                    <th className="py-2 text-xl font-black uppercase pr-4">QTY</th>
                                    <th className="py-2 text-xl font-black uppercase">ITEM</th>
                                </tr>
                            </thead>
                            <tbody>
                                {items.map((item: any, idx: number) => (
                                    <React.Fragment key={idx}>
                                        <tr className="border-b-2 border-black">
                                            <td className="py-3 text-4xl font-black align-top leading-none">{item.quantity}</td>
                                            <td className="py-3 text-2xl font-black pl-2 leading-none uppercase">
                                                {item.title}
                                                {item.selectedVariant && <span className="block text-sm font-black border-2 border-black inline-block px-1 mt-1 lowercase italic">! SIZE: {item.selectedVariant.label}</span>}
                                                {item.variation && <span className="block text-sm font-bold mt-1">({item.variation})</span>}
                                            </td>
                                        </tr>
                                        {/* Show Deal breakdown for KOT */}
                                        {item.category === 'deals' && item.items && item.items.map((sub: any, sIdx: number) => (
                                            <tr key={`kot-sub-${sIdx}`} className="border-b border-black">
                                                <td></td>
                                                <td className="py-2 pl-4 text-base font-black uppercase italic">
                                                    &gt;&gt; {sub.productTitle} (QTY: {sub.quantity * item.quantity})
                                                </td>
                                            </tr>
                                        ))}
                                    </React.Fragment>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {(kitchenInstructions || order.instructions) && (
                        <div className="border-4 border-black p-4 mt-4 bg-black text-white animate-pulse">
                            <h3 className="text-xs font-black uppercase mb-1 underline">KITCHEN INSTRUCTIONS:</h3>
                            <p className="text-2xl font-black uppercase leading-none">
                                {kitchenInstructions || order.instructions}
                            </p>
                        </div>
                    )}

                    <div className="mt-8 text-center border-t-2 border-black pt-4">
                        <p className="text-sm font-black uppercase tracking-widest">--- FOR KITCHEN USE ONLY ---</p>
                        <p className="text-[10px] font-bold mt-2">Protocol ID: {id.toUpperCase()}</p>
                    </div>
                </div>
            )}
        </div>
    );
}
