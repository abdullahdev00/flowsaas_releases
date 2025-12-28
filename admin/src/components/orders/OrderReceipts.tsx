import React from 'react';

interface OrderReceiptsProps {
    order: any;
    settings?: any;
    printType: 'customer' | 'kot' | 'all';
}

export default function OrderReceipts({ order, settings, printType }: OrderReceiptsProps) {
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
        restaurantName: 'HAFIS SONS',
        address: '123 Restaurant Street, City',
        phone: '+1 234 567 890',
        email: 'hello@hafizsons.com'
    };

    const showCustomer = printType === 'customer' || printType === 'all';
    const showKot = printType === 'kot' || printType === 'all';

    return (
        <div className="print-only receipt-container bg-white text-black font-mono">
            {/* 1. DELIVERY / CUSTOMER RECEIPT */}
            {showCustomer && (
                <div className={`mb-10 ${showKot ? 'border-b border-dashed border-black pb-8' : ''}`}>
                    <div className="text-center mb-4">
                        <h1 className="text-xl font-black uppercase m-0">{restaurantInfo.restaurantName}</h1>
                        <p className="text-[10px] m-0">{restaurantInfo.address}</p>
                        <p className="text-[10px] m-0">Tel: {restaurantInfo.phone}</p>
                        <div className="border-t border-b border-black my-2 py-0.5">
                            <h2 className="text-sm font-bold uppercase m-0">Customer Receipt</h2>
                        </div>
                    </div>

                    <div className="text-[10px] mb-4 space-y-0.5">
                        <p><span className="font-bold">Order #:</span> {orderNumber || 'N/A'}</p>
                        <p><span className="font-bold">Protocol ID:</span> {id.toUpperCase()}</p>
                        <p><span className="font-bold">Date:</span> {formattedDate}</p>
                        <p><span className="font-bold">Type:</span> {deliveryMethod === 'dine_in' ? 'DINE IN' : deliveryMethod.toUpperCase()}</p>
                        {deliveryMethod === 'dine_in' && order.tableNumber && (
                            <p className="text-sm font-black mt-2 border-2 border-black p-1 text-center">TABLE NO: {order.tableNumber}</p>
                        )}
                    </div>

                    <div className="border-t border-black pt-2 mb-4">
                        <p className="text-[10px] font-bold m-0">{contactInfo?.fullName}</p>
                        <p className="text-[10px] m-0">{contactInfo?.phoneNumber}</p>
                        {deliveryMethod === 'delivery' && (
                            <p className="text-[10px] m-0 italic mt-1">{shippingAddress}</p>
                        )}
                    </div>

                    <div className="mb-4">
                        <table className="w-full text-left text-[10px] border-collapse">
                            <thead>
                                <tr className="border-b border-black">
                                    <th className="py-1">Item</th>
                                    <th className="py-1 text-center">Qty</th>
                                    <th className="py-1 text-right">Price</th>
                                </tr>
                            </thead>
                            <tbody>
                                {items.map((item: any, idx: number) => (
                                    <React.Fragment key={idx}>
                                        <tr className="border-b border-gray-200">
                                            <td className="py-1 pr-2">
                                                <span className="font-bold">{item.title}</span>
                                                {item.selectedVariant && <span className="text-[8px] block italic">- {item.selectedVariant.label}</span>}
                                                {item.category === 'deals' && <span className="text-[7px] ml-1 uppercase">(Deal)</span>}
                                            </td>
                                            <td className="py-1 text-center">{item.quantity}</td>
                                            <td className="py-1 text-right">{(item.price * item.quantity).toFixed(0)}</td>
                                        </tr>
                                        {/* Show Deal breakdown if available */}
                                        {item.category === 'deals' && item.items && item.items.map((sub: any, sIdx: number) => (
                                            <tr key={`sub-${sIdx}`} className="bg-gray-50/50">
                                                <td colSpan={3} className="py-0.5 pl-4 text-[8px] text-gray-600">
                                                    - {sub.productTitle} x{sub.quantity} {sub.isFree ? '(Free)' : ''}
                                                </td>
                                            </tr>
                                        ))}
                                    </React.Fragment>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <div className="w-2/3 ml-auto text-[10px] space-y-0.5">
                        <div className="flex justify-between">
                            <span>Subtotal:</span>
                            <span>{subtotal?.toFixed(0)}</span>
                        </div>
                        {discount > 0 && (
                            <div className="flex justify-between text-red-600">
                                <span>Discount:</span>
                                <span>-{discount?.toFixed(0)}</span>
                            </div>
                        )}
                        {deliveryFee > 0 && (
                            <div className="flex justify-between">
                                <span>Delivery Fee:</span>
                                <span>{deliveryFee?.toFixed(0)}</span>
                            </div>
                        )}
                        {packagingCharges > 0 && (
                            <div className="flex justify-between">
                                <span>Packaging:</span>
                                <span>{packagingCharges?.toFixed(0)}</span>
                            </div>
                        )}
                        {tax > 0 && (
                            <div className="flex justify-between">
                                <span>Tax:</span>
                                <span>{tax?.toFixed(0)}</span>
                            </div>
                        )}
                        <div className="flex justify-between border-t border-black pt-1 font-bold">
                            <span className="text-xs uppercase">GRAND TOTAL:</span>
                            <span className="text-sm">Rs. {total?.toFixed(0)}</span>
                        </div>
                    </div>

                    {deliveryInstructions && (
                        <div className="mt-4 border border-black p-1">
                            <p className="text-[8px] font-bold uppercase">Note:</p>
                            <p className="text-[10px] italic">{deliveryInstructions}</p>
                        </div>
                    )}

                    <div className="text-center mt-6">
                        <p className="text-[8px]">Thank you for your visit!</p>
                    </div>
                </div>
            )}

            {/* SPACER IF BOTH */}
            {showCustomer && showKot && <div style={{ height: '30px' }} className="page-break"></div>}

            {/* 2. KOT (KITCHEN ORDER TICKET) */}
            {showKot && (
                <div className="p-2 border-2 border-black">
                    <div className="text-center mb-2">
                        <h1 className="text-2xl font-black m-0 border-b-2 border-black inline-block px-4">K.O.T</h1>
                        <p className="text-[10px] font-bold m-0 mt-1 uppercase">
                            {deliveryMethod === 'dine_in' ? 'DINE IN' : deliveryMethod} - #{orderNumber || id.slice(-6).toUpperCase()}
                        </p>
                        {deliveryMethod === 'dine_in' && order.tableNumber && (
                            <p className="text-lg font-black bg-black text-white px-2 mt-1">TABLE: {order.tableNumber}</p>
                        )}
                        <p className="text-[8px]">{formattedDate}</p>
                    </div>

                    <div className="border-t border-black pt-2 mb-2">
                        <table className="w-full text-left">
                            <thead>
                                <tr className="border-b border-black">
                                    <th className="py-1 text-sm font-black">QTY</th>
                                    <th className="py-1 text-sm font-black pl-2">ITEM</th>
                                </tr>
                            </thead>
                            <tbody>
                                {items.map((item: any, idx: number) => (
                                    <React.Fragment key={idx}>
                                        <tr className="border-b border-gray-300">
                                            <td className="py-2 text-xl font-black align-top">{item.quantity}</td>
                                            <td className="py-2 text-lg font-bold pl-2 leading-tight uppercase">
                                                {item.title}
                                                {item.selectedVariant && <span className="block text-sm font-black underline uppercase">Size: {item.selectedVariant.label}</span>}
                                                {item.category === 'deals' && <span className="block text-[8px] font-black underline">*** BUNDLE DEAL ***</span>}
                                                {item.variation && <span className="block text-xs font-normal">({item.variation})</span>}
                                            </td>
                                        </tr>
                                        {/* Show Deal breakdown for KOT */}
                                        {item.category === 'deals' && item.items && item.items.map((sub: any, sIdx: number) => (
                                            <tr key={`kot-sub-${sIdx}`} className="border-b border-gray-100">
                                                <td></td>
                                                <td className="py-1 pl-4 text-xs font-bold uppercase italic">
                                                    - {sub.productTitle} [QTY: {sub.quantity * item.quantity}]
                                                </td>
                                            </tr>
                                        ))}
                                    </React.Fragment>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {(kitchenInstructions || order.instructions) && (
                        <div className="bg-black text-white p-2 mt-2">
                            <h3 className="text-[8px] font-black uppercase mb-0.5">Instruction:</h3>
                            <p className="text-sm font-bold uppercase leading-tight">
                                {kitchenInstructions || order.instructions}
                            </p>
                        </div>
                    )}

                    <div className="mt-4 text-center">
                        <p className="text-[8px] uppercase font-bold">--- Kitchen Copy ---</p>
                    </div>
                </div>
            )}
        </div>
    );
}
