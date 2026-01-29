import React from 'react';
import { QRCodeSVG } from 'qrcode.react';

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

    // Resolve Settings (Enhanced Logic)
    const activeOrderType = order.deliveryMethod === 'kiosk' ? 'kiosk' : (order.deliveryMethod || 'default');
    const typeSettings = (receiptSettings?.types && receiptSettings.types[activeOrderType]) || (receiptSettings?.types && receiptSettings.types.default) || {};

    const s = {
        showRestaurantInfo: typeSettings.showRestaurantInfo ?? receiptSettings?.showRestaurantInfo ?? true,
        showOrderNumber: typeSettings.showOrderNumber ?? receiptSettings?.showOrderNumber ?? true,
        showOrderInfo: typeSettings.showOrderInfo ?? receiptSettings?.showOrderInfo ?? true,
        showCustomerDetails: typeSettings.showCustomerDetails ?? receiptSettings?.showCustomerDetails ?? true,
        showItems: typeSettings.showItems ?? receiptSettings?.showItems ?? true,
        showTotals: typeSettings.showTotals ?? receiptSettings?.showTotals ?? true,
        showFooter: typeSettings.showFooter ?? receiptSettings?.showFooter ?? true,
        showQRCode: typeSettings.showQRCode ?? receiptSettings?.showQRCode ?? true,
        footerMessage: typeSettings.footerMessage || receiptSettings?.common?.footerMessage || receiptSettings?.footerMessage || 'Thank you! Visit again.'
    };


    return (
        <div className={`${!preview ? 'print-only' : ''} receipt-container bg-white text-black font-mono`}>

            {/* 1. CUSTOMER RECEIPT */}
            {showCustomer && (
                <div className={`${showKot ? 'mb-12 border-b-2 border-dashed border-black pb-12' : ''}`}>
                    {/* Header - Controlled by Settings */}
                    {s.showRestaurantInfo && (
                        <div className="text-center mb-4">
                            <h1 className="text-xl font-black uppercase m-0 leading-tight">{restaurantInfo.restaurantName}</h1>
                            <p className="text-[12px] m-0 font-bold">{restaurantInfo.address}</p>
                            <p className="text-[12px] m-0 font-bold">Tel: {restaurantInfo.phone}</p>
                        </div>
                    )}

                    {s.showOrderNumber && (
                        <div className="border-t-2 border-b-2 border-black my-2 py-1 flex items-center justify-center">
                            <span className="text-3xl font-black leading-none">#{orderNumber ? orderNumber.toString().padStart(3, '0') : '000'}</span>
                        </div>
                    )}

                    {s.showOrderInfo && (
                        <div className="text-sm mb-3 space-y-1 font-bold">
                            <div className="flex justify-between gap-2">
                                <span className="shrink-0">Date:</span>
                                <span className="text-right">{formattedDate}</span>
                            </div>
                            {settings?.fbrSettings?.enabled && (
                                <>
                                    <div className="flex justify-between gap-2 text-[12px]">
                                        <span className="shrink-0">NTN:</span>
                                        <span className="text-right">{settings.fbrSettings.ntn}</span>
                                    </div>
                                    <div className="flex justify-between gap-2 text-[12px]">
                                        <span className="shrink-0">STRN:</span>
                                        <span className="text-right">{settings.fbrSettings.strn}</span>
                                    </div>
                                </>
                            )}
                            <div className="flex justify-between gap-2 text-[15px] font-black uppercase border-b border-black py-1">
                                <span className="shrink-0">Type:</span>
                                <span className="text-right">
                                    {deliveryMethod?.replace('_', ' ')}
                                    {deliveryMethod === 'dine_in' && order.tableNumber ? ` (${order.tableNumber})` : ''}
                                </span>
                            </div>
                        </div>
                    )}

                    {/* Customer Info - Controlled by Settings */}
                    {s.showCustomerDetails && (
                        <div className="mb-3 text-sm border-b border-black pb-2">
                            <p className="font-black uppercase text-[14px]">{contactInfo?.fullName}</p>
                            <p className="font-bold">{contactInfo?.phoneNumber}</p>
                            {deliveryMethod === 'delivery' && (
                                <p className="mt-1 font-bold uppercase leading-tight text-[12px]">{shippingAddress}</p>
                            )}
                        </div>
                    )}

                    {s.showItems && (
                        <div className="mb-4">
                            <table className="w-full text-left text-sm border-collapse">
                                <thead>
                                    <tr className="border-b-2 border-black">
                                        <th className="py-1.5 font-black uppercase">Item</th>
                                        <th className="py-1.5 text-center font-black w-8">Qty</th>
                                        <th className="py-1.5 text-right font-black w-16">Total</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {items.map((item: any, idx: number) => (
                                        <React.Fragment key={idx}>
                                            <tr className="border-b border-black">
                                                <td className="py-1.5 pr-2 align-top">
                                                    <span className="font-black uppercase leading-tight block text-[13px] break-words">{item.title}</span>
                                                    {item.selectedVariant && <span className="text-[11px] block font-bold">- SIZE: {item.selectedVariant.label}</span>}
                                                </td>
                                                <td className="py-1.5 text-center align-top font-black text-[15px]">{item.quantity}</td>
                                                <td className="py-1.5 text-right align-top font-black text-[15px]">{(item.price * item.quantity).toFixed(0)}</td>
                                            </tr>
                                            {item.category === 'deals' && item.items && item.items.map((sub: any, sIdx: number) => (
                                                <tr key={`sub-${sIdx}`} className="bg-white">
                                                    <td colSpan={3} className="py-1 pl-4 text-[11px] font-black uppercase italic">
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
                        <div className="w-full text-[12px] space-y-1.5 font-bold">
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
                            <div className="flex justify-between border-t-2 border-black pt-1.5 !mt-3 font-black">
                                <span className="text-base uppercase tracking-tighter shrink-0">TOTAL:</span>
                                <span className="text-lg text-right">Rs. {total?.toFixed(0)}</span>
                            </div>
                        </div>
                    )}

                    {deliveryInstructions && (
                        <div className="mt-4 border-2 border-black p-2 bg-black text-white">
                            <p className="text-[10px] font-black uppercase">Customer Note:</p>
                            <p className="text-[12px] font-bold uppercase leading-tight">{deliveryInstructions}</p>
                        </div>
                    )}

                    {/* FBR Compliance Section */}
                    {order.fbr_invoice_number && (
                        <div className="mt-6 border-t font-bold text-center pt-4">
                            <p className="text-sm uppercase font-black">*** FBR Fiscal Invoice ***</p>
                            <div className="flex justify-between text-xs mt-2">
                                <span>FBR INVOICE:</span>
                                <span>{order.fbr_invoice_number}</span>
                            </div>
                            <div className="flex justify-between text-xs">
                                <span>POS ID:</span>
                                <span>{settings?.fbrSettings?.posId || 'N/A'}</span>
                            </div>
                            {order.fbr_qr_data && (
                                <div className="flex flex-col items-center justify-center mt-4 gap-2">
                                    <div className="bg-white p-2 border-2 border-black inline-block">
                                        <QRCodeSVG
                                            value={order.fbr_qr_data}
                                            size={100}
                                            level="L"
                                            includeMargin={false}
                                        />
                                    </div>
                                    <p className="text-[10px] uppercase">Verify via FBR Tax Asaan App</p>
                                </div>
                            )}
                            <div className="border-b-2 border-dashed border-black mt-4"></div>
                        </div>
                    )}

                    <div className="text-center mt-8 mb-4 flex flex-col items-center justify-center gap-4">
                        {s.showQRCode && !order.fbr_invoice_number && (
                            <div className="bg-white p-2 border-2 border-black inline-block">
                                <QRCodeSVG
                                    value={id}
                                    size={80}
                                    level="L"
                                    includeMargin={false}
                                />
                            </div>
                        )}
                        <div>
                            {s.showFooter && (
                                <p className="text-[12px] font-black">{s.footerMessage}</p>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* SPACER IF BOTH */}
            {showCustomer && showKot && <div className="page-break"></div>}

            {/* 2. KOT (KITCHEN ORDER TICKET) */}
            {showKot && (
                <div className="p-2 pt-4">
                    <div className="text-center mb-4 border-b-4 border-black pb-4">
                        <h1 className="text-2xl font-black m-0 mb-2 leading-none">K.O.T</h1>
                        <div className="flex justify-between items-center bg-black text-white px-2 py-1 mt-2 gap-2">
                            <span className="text-xs font-black uppercase shrink-0">
                                {deliveryMethod?.replace('_', ' ')}
                                {deliveryMethod === 'dine_in' && order.tableNumber ? ` (T${order.tableNumber})` : ''}
                            </span>
                            <span className="text-lg font-black shrink-0">#{orderNumber ? orderNumber.toString().padStart(3, '0') : id.slice(-6).toUpperCase()}</span>
                        </div>
                        <p className="text-[9px] font-bold mt-2 uppercase">{formattedDate}</p>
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
                                            <td className="py-3 text-2xl font-black align-top leading-none w-10">{item.quantity}</td>
                                            <td className="py-3 text-xl font-black pl-2 leading-none uppercase break-words">
                                                {item.title}
                                                {item.selectedVariant && <span className="block text-[11px] font-black border-2 border-black inline-block px-1 mt-1 lowercase italic">! SIZE: {item.selectedVariant.label}</span>}
                                                {item.variation && <span className="block text-[11px] font-bold mt-1">({item.variation})</span>}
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
