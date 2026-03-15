import React from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useMenuStore } from '../../store/useMenuStore';

interface OrderReceiptsProps {
    order: any;
    settings?: any;
    receiptSettings?: any;
    printType: 'customer' | 'kot' | 'all';
    preview?: boolean;
    printSettings?: any;
}


export default function OrderReceipts({ order, settings, receiptSettings, printType, preview }: OrderReceiptsProps) {
    const branches = useMenuStore(state => state.branches);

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
    const formattedDate = new Intl.DateTimeFormat('en-GB', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
    }).format(orderDate);

    const branch = (order.branchId && order.branchId !== 'all') 
        ? branches.find(b => b.id === order.branchId)
        : null;

    const restaurantInfo = {
        restaurantName: settings?.restaurantName || 'Restaurant', // GLOBAL RESTAURANT NAME ALWAYS TARGETED
        branchName: branch?.name || '', // ONLY USED IF ITS A BRANCH
        address: branch?.address || settings?.address || '',
        phone: branch?.phone || settings?.phone || '',
        phone2: branch?.phone2 || settings?.phone2 || ''
    };

    const displayPhone = restaurantInfo.phone2 
        ? `${restaurantInfo.phone} / ${restaurantInfo.phone2}` 
        : restaurantInfo.phone;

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
        footerMessage: typeSettings.footerMessage || receiptSettings?.common?.footerMessage || receiptSettings?.footerMessage || 'Thank you! Visit again.',
        design: typeSettings?.receiptDesign || receiptSettings?.receiptDesign || 'classic'
    };


    return (
        <div className={`${!preview ? 'print-only' : ''} receipt-container bg-white text-black font-mono`}>

            {/* 1. CUSTOMER RECEIPT */}
            {showCustomer && (
                <div className={`${showKot ? 'mb-6 border-b-2 border-dashed border-black pb-6' : ''}`}>
                    {/* Header - Controlled by Settings */}
                    {/* MODERN DESIGN */}
                    {s.design === 'modern' ? (
                        <div className="modern-receipt bg-white text-black font-sans px-2 pt-0">

                            {/* 1. Restaurant Branding - Controlled by showRestaurantInfo */}
                            {s.showRestaurantInfo && (
                                <div className="text-center mb-2 pb-2 border-b border-black">
                                    <h1 className="text-[18px] font-bold uppercase tracking-tight leading-tight m-0">{restaurantInfo.restaurantName}</h1>
                                    {(restaurantInfo.branchName || restaurantInfo.address) && (
                                        <p className="text-[11px] font-semibold m-0 mt-0.5">
                                            {restaurantInfo.branchName ? `${restaurantInfo.branchName.toUpperCase()} : ` : ''}{restaurantInfo.address}
                                        </p>
                                    )}
                                    {displayPhone && <p className="text-[11px] font-semibold m-0">{displayPhone}</p>}
                                </div>
                            )}

                            {/* 2. Order Number (Tight Spacing) */}
                            {s.showOrderNumber && (
                                <div className="mt-0 mb-1 py-0 flex items-center justify-center">
                                    <span className="text-[38px] font-bold leading-none uppercase tracking-tighter">
                                        #{orderNumber ? orderNumber.toString().padStart(3, '0') : '000'}
                                    </span>
                                </div>
                            )}

                            {/* 3. Order Metadata (Fully Black) */}
                            {s.showOrderInfo && (
                                <div className="space-y-1 mt-0 mb-3 text-[12px] font-semibold border-y border-black py-2">
                                    <div className="flex justify-between">
                                        <span className="">Date & Time:</span>
                                        <span className="font-bold">{formattedDate}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="">Payment:</span>
                                        <span className="font-bold uppercase">
                                            {order.paymentMethod === 'split' ? 'SPLIT (MIXED)' : (order.paymentMethod === 'ledger' || order.paymentStatus === 'ledger'
                                                ? (order.paymentStatus === 'paid' ? 'PAID (KHATA)' : 'UNPAID (KHATA)')
                                                : (order.paymentStatus === 'paid' ? 'PAID' : 'UNPAID'))}
                                        </span>
                                    </div>
                                    {order.paymentMethod === 'split' && order.paymentSplits && (
                                        <div className="flex justify-between border-t border-dashed border-black mt-1 pt-1 ml-4 text-[11px]">
                                            <span className="">Split Breakdown:</span>
                                            <span className="font-bold text-right tracking-tight">
                                                {order.paymentSplits.cash > 0 && `Cash:${order.paymentSplits.cash} `}
                                                {order.paymentSplits.card > 0 && `Card:${order.paymentSplits.card} `}
                                                {order.paymentSplits.ledger > 0 && `Khata:${order.paymentSplits.ledger}`}
                                            </span>
                                        </div>
                                    )}
                                    <div className="flex justify-between">
                                        <span className="">Type:</span>
                                        <span className="font-bold uppercase tracking-tight">
                                            {deliveryMethod?.replace('_', ' ')}
                                            {deliveryMethod === 'dine_in' && order.tableNumber ? ` (T${order.tableNumber})` : ''}
                                        </span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="">Receipt No.:</span>
                                        <span className="font-bold tracking-tight">{orderNumber}-{formattedDate.split(',')[0].replace(/\//g, '-')}</span>
                                    </div>
                                </div>
                            )}

                            {/* 4. Customer Details (Fully Black) */}
                            {s.showCustomerDetails && (
                                <div className="my-3 pb-3 border-b border-black text-[12px]">
                                    <p className="font-bold uppercase text-[14px] m-0 leading-normal">{contactInfo?.fullName}</p>
                                    <p className="font-semibold m-0">{contactInfo?.phoneNumber}</p>
                                    {deliveryMethod === 'delivery' && (
                                        <p className="mt-1 font-bold uppercase leading-tight text-[11px] m-0">{shippingAddress}</p>
                                    )}
                                </div>
                            )}

                            {/* 5. Itemized Manifest (Fully Black) */}
                            {s.showItems && (
                                <div className="space-y-4 my-4">
                                    {items.map((item: any, idx: number) => (
                                        <div key={idx} className="flex flex-col border-b border-black/5 pb-2">
                                            <span className="text-[16px] font-black uppercase tracking-tight mb-0.5 leading-normal text-black">{item.title}</span>
                                            <div className="flex justify-between items-baseline">
                                                <div className="text-[14px] font-black text-black">
                                                    {item.quantity}x {item.price.toFixed(0)}
                                                    {item.selectedVariant && <span className="ml-1 italic text-[11px] font-bold text-black">- {item.selectedVariant.label}</span>}
                                                    {item.selectedFlavor && <span className="ml-1 italic text-[11px] font-bold text-black pl-1"> / {item.selectedFlavor.label}</span>}
                                                </div>
                                                <span className="text-[15px] font-black text-black">{(item.price * item.quantity).toFixed(0)}</span>
                                            </div>
                                            {item.category === 'deals' && item.items && item.items.map((sub: any, sIdx: number) => (
                                                <div key={sIdx} className="pl-3 text-[10px] font-semibold italic">
                                                    + {sub.productTitle} (x{sub.quantity})
                                                </div>
                                            ))}
                                        </div>
                                    ))}
                                </div>
                            )}

                            {/* 6. Financial Summary (Fully Black) */}
                            {s.showTotals && (
                                <div className="mt-4 pt-3 border-t border-dashed border-black space-y-1.5">
                                    <div className="flex justify-between text-[13px] font-black text-black">
                                        <span>Subtotal:</span>
                                        <span>{subtotal.toFixed(0)}</span>
                                    </div>
                                    {discount > 0 && (
                                        <div className="flex justify-between text-[13px] font-black text-black">
                                            <span>Discount:</span>
                                            <span>-{discount.toFixed(0)}</span>
                                        </div>
                                    )}
                                    {tax > 0 && (
                                        <div className="flex justify-between text-[13px] font-black text-black">
                                            <span>Tax:</span>
                                            <span>{tax.toFixed(0)}</span>
                                        </div>
                                    )}
                                    {deliveryFee > 0 && (
                                        <div className="flex justify-between text-[13px] font-black text-black">
                                            <span>Delivery Fee:</span>
                                            <span>{deliveryFee.toFixed(0)}</span>
                                        </div>
                                    )}
                                    {packagingCharges > 0 && (
                                        <div className="flex justify-between text-[13px] font-black text-black">
                                            <span>Service Charge:</span>
                                            <span>{packagingCharges.toFixed(0)}</span>
                                        </div>
                                    )}
                                    <div className="flex justify-between text-[16px] font-black border-t-2 border-black pt-2 mt-2 text-black">
                                        <span className="uppercase tracking-tighter">Total:</span>
                                        <span className="text-[19px]">{total.toFixed(0)}</span>
                                    </div>
                                </div>
                            )}

                            {/* Delivery Instructions */}
                            {deliveryInstructions && (
                                <div className="mt-4 p-2.5 bg-black text-white rounded-sm">
                                    <p className="text-[9px] font-black uppercase m-0">Customer Note:</p>
                                    <p className="text-[11px] font-bold uppercase leading-tight m-0 mt-0.5">{deliveryInstructions}</p>
                                </div>
                            )}

                            {/* 7. QR Code - Controlled by showQRCode */}
                            {s.showQRCode && (
                                <div className="flex justify-center mt-6">
                                    <div className="bg-white p-1.5 border border-black inline-block">
                                        <QRCodeSVG
                                            value={id}
                                            size={70}
                                            level="L"
                                            includeMargin={false}
                                        />
                                    </div>
                                </div>
                            )}

                            {/* 8. Footer (Fully Black) */}
                            {s.showFooter && (
                                <div className="text-center mt-4 mb-2">
                                    <p className="text-[11px] font-bold m-0">{s.footerMessage}</p>
                                </div>
                            )}
                        </div>
                    ) : (
                        /* CLASSIC DESIGN (Original) */
                        <>
                            {s.showRestaurantInfo && (
                                <div className="text-center mb-4">
                                    <h1 className="text-xl font-black uppercase m-0 leading-tight">{restaurantInfo.restaurantName}</h1>
                                    {(restaurantInfo.branchName || restaurantInfo.address) && (
                                        <p className="text-[12px] m-0 font-bold mt-1">
                                            {restaurantInfo.branchName ? `${restaurantInfo.branchName.toUpperCase()} : ` : ''}{restaurantInfo.address}
                                        </p>
                                    )}
                                    {displayPhone && <p className="text-[12px] m-0 font-bold">Tel: {displayPhone}</p>}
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
                                    <div className="flex justify-between gap-2">
                                        <span className="shrink-0">Payment:</span>
                                        <span className="text-right uppercase font-black">
                                            {order.paymentMethod === 'split' ? 'SPLIT (MIXED)' : (order.paymentMethod === 'ledger' || order.paymentStatus === 'ledger'
                                                ? (order.paymentStatus === 'paid' ? 'PAID (KHATA)' : 'UNPAID (KHATA)')
                                                : (order.paymentStatus === 'paid' ? 'PAID' : 'UNPAID'))}
                                        </span>
                                    </div>
                                    {order.paymentMethod === 'split' && order.paymentSplits && (
                                        <div className="flex justify-between gap-2 border-t border-dashed border-black mt-1 pt-1 ml-4 text-[12px]">
                                            <span className="shrink-0 italic">Splits:</span>
                                            <span className="text-right italic">
                                                {order.paymentSplits.cash > 0 && `Cash:${order.paymentSplits.cash} `}
                                                {order.paymentSplits.card > 0 && `Card:${order.paymentSplits.card} `}
                                                {order.paymentSplits.ledger > 0 && `Khata:${order.paymentSplits.ledger}`}
                                            </span>
                                        </div>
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
                                                <th className="py-1.5 text-center font-black w-12">Price</th>
                                                <th className="py-1.5 text-right font-black w-14">Total</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {items.map((item: any, idx: number) => (
                                                <React.Fragment key={idx}>
                                                    <tr className="border-b border-black">
                                                        <td className="py-1.5 pr-2 align-top">
                                                            <span className="font-black uppercase leading-tight block text-[13px] break-words">{item.title}</span>
                                                            {item.selectedVariant && <span className="text-[11px] block font-bold">- SIZE: {item.selectedVariant.label}</span>}
                                                            {item.selectedFlavor && <span className="text-[11px] block font-bold">- FLAVOR: {item.selectedFlavor.label}</span>}
                                                        </td>
                                                        <td className="py-1.5 text-center align-top font-black text-[14px]">{item.quantity}</td>
                                                        <td className="py-1.5 text-center align-top font-black text-[14px]">{item.price.toFixed(0)}</td>
                                                        <td className="py-1.5 text-right align-top font-black text-[14px]">{(item.price * item.quantity).toFixed(0)}</td>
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
                                        <span className="text-lg text-right">{total?.toFixed(0)}</span>
                                    </div>
                                </div>
                            )}

                            {deliveryInstructions && (
                                <div className="mt-4 border-2 border-black p-2 bg-black text-white">
                                    <p className="text-[10px] font-black uppercase">Customer Note:</p>
                                    <p className="text-[12px] font-bold uppercase leading-tight">{deliveryInstructions}</p>
                                </div>
                            )}


                            <div className="text-center mt-8 mb-4 flex flex-col items-center justify-center gap-4">
                                {s.showQRCode && (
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
                        </>
                    )}
                </div>
            )}

            {/* SPACER IF BOTH (Now continuous to prevent triple-cut issue) */}
            {showCustomer && showKot && (
                <div className="py-2 border-y-2 border-dashed border-black my-4 text-center text-[10px] font-bold">
                    [ TEAR HERE FOR KITCHEN ]
                </div>
            )}

            {/* 2. KOT (KITCHEN ORDER TICKET) */}
            {showKot && (
                <div className="p-1 mt-0">
                    {/* Simple Header: Order Type & # */}
                    <div className="flex justify-between items-center border-b-2 border-black pb-1 mb-1 font-black">
                        <span className="text-lg uppercase">
                            {deliveryMethod?.replace('_', ' ')}
                            {order.tableNumber ? ` (T${order.tableNumber})` : ''}
                        </span>
                        <span className="text-2xl tracking-tighter">#{orderNumber ? orderNumber.toString().padStart(3, '0') : id.slice(-6).toUpperCase()}</span>
                    </div>

                    <div className="flex justify-between items-center mb-2 px-1 text-[11px] font-black text-black">
                        <span>DATE: {formattedDate}</span>
                        {order.tableNumber && <span>TABLE: {order.tableNumber}</span>}
                    </div>

                    <div className="mb-2">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b-2 border-black text-[12px] font-black">
                                    <th className="py-1 uppercase pr-4 w-12">QTY</th>
                                    <th className="py-1 uppercase">ITEM DESCRIPTION</th>
                                </tr>
                            </thead>
                            <tbody>
                                {items.map((item: any, idx: number) => (
                                    <React.Fragment key={idx}>
                                        <tr className="border-b border-black">
                                            <td className="py-2 text-xl font-black align-top leading-none text-center">{item.quantity}</td>
                                            <td className="py-2 text-lg font-bold pl-3 leading-tight uppercase break-words">
                                                {item.title}
                                                <div className="flex flex-wrap gap-x-2 mt-0.5 text-[11px] font-black italic">
                                                    {item.selectedVariant && <span>- {item.selectedVariant.label}</span>}
                                                    {item.selectedFlavor && <span>- {item.selectedFlavor.label}</span>}
                                                </div>
                                                {item.notes && (
                                                    <div className="mt-1 text-xs font-black uppercase">
                                                        NOTE: {item.notes}
                                                    </div>
                                                )}
                                            </td>
                                        </tr>
                                        {item.category === 'deals' && item.items && item.items.map((sub: any, sIdx: number) => (
                                            <tr key={`kot-sub-${sIdx}`} className="border-b border-black">
                                                <td></td>
                                                <td className="py-1 pl-6 text-xs font-bold uppercase italic text-black">
                                                    + {sub.productTitle} (x{sub.quantity})
                                                </td>
                                            </tr>
                                        ))}
                                    </React.Fragment>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {(kitchenInstructions || order.instructions) && (
                        <div className="border-t border-black pt-2 mt-1 uppercase text-black">
                            <h3 className="text-[10px] font-black underline">MSG:</h3>
                            <p className="text-lg font-black leading-tight tracking-tight">
                                {kitchenInstructions || order.instructions}
                            </p>
                        </div>
                    )}

                    <div className="mt-4 text-center text-[10px] font-black italic text-black">
                        --- END OF KOT ---
                    </div>
                </div>
            )}
        </div>
    );
}
