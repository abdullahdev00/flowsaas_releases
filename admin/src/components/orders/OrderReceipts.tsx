import React from 'react';
import { createPortal } from 'react-dom';
import { QRCodeSVG } from 'qrcode.react';
import { useMenuStore } from '../../store/useMenuStore';
import { useConfig } from '../../context/ConfigContext';
import { usePlan } from '../../context/PlanContext';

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
    const { features, branding } = useConfig();
    const { plan } = usePlan();
    const isRestaurant = !plan?.businessType || plan?.businessType.toLowerCase() === 'restaurant';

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

    const orderDate = createdAt ? (createdAt.seconds ? new Date(createdAt.seconds * 1000) : new Date(createdAt)) : new Date();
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

    // Resolve Settings (Enhanced Logic)
    const activeOrderType = order.deliveryMethod === 'kiosk' ? 'kiosk' : (order.deliveryMethod || 'default');
    const typeSettings = (receiptSettings?.types && receiptSettings.types[activeOrderType]) || 
                        (receiptSettings?.types && receiptSettings.types.default) || 
                        {};

    // Helper to resolve flag with proper fallback hierarchy
    const getFlag = (key: string, defaultValue: boolean = true) => {
        // 1. Check type-specific settings
        if (typeSettings[key] !== undefined) return typeSettings[key];
        // 2. Check root-level settings (used in preview/effectiveSettings)
        if (receiptSettings?.[key] !== undefined) return receiptSettings[key];
        // 3. Fallback to default
        return defaultValue;
    };

    const logoBase64 = receiptSettings?.logoBase64 || settings?.logoBase64 || branding?.logoBase64;

    const s = {
        showLogo: getFlag('showLogo', true),
        showRestaurantInfo: getFlag('showRestaurantInfo'),
        showOrderNumber: getFlag('showOrderNumber'),
        showInvoiceNumber: getFlag('showInvoiceNumber'),
        showOrderInfo: getFlag('showOrderInfo'),
        showCustomerDetails: getFlag('showCustomerDetails'),
        showItems: getFlag('showItems'),
        showTotals: getFlag('showTotals'),
        showFooter: getFlag('showFooter'),
        showQRCode: getFlag('showQRCode'),
        showCashierName: getFlag('showCashierName'),
        showRiderName: getFlag('showRiderName'),
        showLedgerBalance: getFlag('showLedgerBalance', false),
        footerMessage: typeSettings.footerMessage || receiptSettings?.showFooterMessage || receiptSettings?.footerMessage || receiptSettings?.common?.footerMessage || 'Thank you! Visit again.',
        design: typeSettings?.receiptDesign || receiptSettings?.receiptDesign || 'classic'
    };

    const showCustomer = printType === 'customer' || printType === 'all';
    const showKot = isRestaurant && s.design !== 'letter' && (printType === 'kot' || printType === 'all');

    const isLedgerOrder = order.paymentMethod === 'ledger' || 
                          order.paymentStatus === 'ledger' || 
                          (order.paymentMethod === 'split' && order.paymentSplits?.ledger > 0);

    const groupSubItems = (items: any[]) => {
        const groups: { item: any; quantity: number; key: string }[] = [];
        items.forEach((item) => {
            const id = item.id || item.productId;
            const title = item.title || item.productTitle;
            const price = item.price || 0;
            const variant = item.variantId || item.variantLabel || '';
            const flavor = item.flavorId || item.flavorLabel || '';
            
            const groupKey = `${id}-${title}-${price}-${variant}-${flavor}`;
            const existing = groups.find(g => g.key === groupKey);
            if (existing) {
                existing.quantity += 1;
            } else {
                groups.push({ item, quantity: 1, key: groupKey });
            }
        });
        return groups;
    };

    const getKOTItems = () => {
        const editHistory = order.editHistory || [];
        const currentItems = order.items || [];
        const kotPrintMode = receiptSettings?.kotPrintMode || 'consolidated';

        const getItemKey = (item: any) => {
            return `${item.id}-${item.selectedVariant?.id || item.selectedVariant?.label || ''}-${item.selectedFlavor?.id || item.selectedFlavor?.label || ''}`;
        };

        if (editHistory.length <= 1) {
            return currentItems.map((item: any) => ({
                ...item,
                changeType: 'added' as const,
                diffQty: item.quantity,
                displayQty: item.quantity,
            }));
        }

        const currentEdit = editHistory[editHistory.length - 1];
        const prevEdit = editHistory[editHistory.length - 2];

        const currentEditItems = currentEdit?.items || currentItems;
        const prevEditItems = prevEdit?.items || [];

        const prevItemsMap = new Map<string, any>();
        prevEditItems.forEach((item: any) => {
            prevItemsMap.set(getItemKey(item), item);
        });

        const printedItems: any[] = [];
        const processedKeys = new Set<string>();

        currentEditItems.forEach((item: any) => {
            const key = getItemKey(item);
            processedKeys.add(key);

            const prevItem = prevItemsMap.get(key);
            if (prevItem) {
                const diff = item.quantity - prevItem.quantity;
                if (diff > 0) {
                    printedItems.push({
                        ...item,
                        changeType: 'increased' as const,
                        diffQty: diff,
                        displayQty: item.quantity,
                    });
                } else if (diff < 0) {
                    printedItems.push({
                        ...item,
                        changeType: 'decreased' as const,
                        diffQty: diff,
                        displayQty: item.quantity,
                    });
                } else {
                    printedItems.push({
                        ...item,
                        changeType: 'unchanged' as const,
                        diffQty: 0,
                        displayQty: item.quantity,
                    });
                }
            } else {
                printedItems.push({
                    ...item,
                    changeType: 'added' as const,
                    diffQty: item.quantity,
                    displayQty: item.quantity,
                });
            }
        });

        prevEditItems.forEach((prevItem: any) => {
            const key = getItemKey(prevItem);
            if (!processedKeys.has(key)) {
                printedItems.push({
                    ...prevItem,
                    changeType: 'deleted' as const,
                    diffQty: -prevItem.quantity,
                    displayQty: 0,
                });
            }
        });

        if (kotPrintMode === 'incremental') {
            return printedItems.filter(item => item.changeType !== 'unchanged');
        }
        return printedItems;
    };

    const kotItems = getKOTItems();

    const getTypoStyle = (design: 'modern' | 'classic' | 'letter' | 'kot', element: string) => {
        const typo = receiptSettings?.typography?.[design]?.[element];
        if (!typo) return {};
        
        return {
            fontSize: `${typo.fontSize}px`,
            fontWeight: typo.fontWeight === 'black' ? '900' : (typo.fontWeight === 'bold' ? '700' : (typo.fontWeight === 'medium' ? '500' : '400')),
            fontStyle: typo.isItalic ? 'italic' : 'normal',
            textTransform: typo.isUppercase ? 'uppercase' : 'none',
            lineHeight: typo.lineHeight ? typo.lineHeight : 'normal',
            marginBottom: typo.spacing ? `${typo.spacing}px` : undefined,
            display: (typo.spacing > 0) ? 'block' : undefined
        };
    };



    const receiptContent = (
        <div style={{ padding: `${receiptSettings?.pagePadding || 0}px` }} data-design={s.design} className={`${!preview ? 'print-only' : ''} receipt-container ${s.design === 'letter' ? 'letter-mode w-full' : ''} bg-white text-black font-mono`}>

            {/* 1. CUSTOMER RECEIPT */}
            {showCustomer && (
                <div className={`${showKot ? 'mb-6 border-b-2 border-dashed border-black pb-6' : ''}`}>
                    {/* Header - Controlled by Settings */}
                    {s.design === 'letter' ? (
                        /* LETTER / A4 PAGE INVOICE DESIGN - PURE BLACK & WHITE HIGH CONTRAST */
                        <div className="letter-receipt letter-mode bg-white text-black font-sans p-6 md:p-8 border-2 border-black w-full">
                            {/* 1. Header Banner & Info */}
                            <div className="flex justify-between items-start border-b-2 border-black pb-4 mb-4">
                                {/* Left: Logo & Restaurant Branding */}
                                <div className="space-y-1 max-w-[55%]">
                                    {s.showLogo && logoBase64 && (
                                        <div className="mb-2">
                                            <img
                                                src={logoBase64}
                                                alt="Logo"
                                                className="max-h-20 max-w-[200px] object-contain filter grayscale"
                                            />
                                        </div>
                                    )}
                                    {s.showRestaurantInfo && (
                                        <>
                                            <h1 style={getTypoStyle('letter', 'restaurantName')} className="text-2xl font-black text-black tracking-tight leading-tight m-0 uppercase">
                                                {restaurantInfo.restaurantName}
                                            </h1>
                                            {(restaurantInfo.branchName || restaurantInfo.address) && (
                                                <p style={getTypoStyle('letter', 'addressInfo')} className="text-xs text-black m-0 leading-relaxed font-bold">
                                                    {restaurantInfo.branchName ? `${restaurantInfo.branchName.toUpperCase()} : ` : ''}{restaurantInfo.address}
                                                </p>
                                            )}
                                            {displayPhone && (
                                                <p style={getTypoStyle('letter', 'addressInfo')} className="text-xs text-black m-0 font-bold">
                                                    Phone: {displayPhone}
                                                </p>
                                            )}
                                        </>
                                    )}
                                </div>

                                {/* Right: Invoice Title, QR Code & Order Meta */}
                                <div className="text-right space-y-1">
                                    <div className="flex items-start justify-end gap-3">
                                        {s.showQRCode && (
                                            <div className="p-1 border border-black inline-block bg-white shrink-0">
                                                <QRCodeSVG
                                                    value={
                                                        features.receiptQrPayment 
                                                            ? `upi://pay?pa=merchant@upi&pn=${encodeURIComponent(settings?.restaurantName || 'TechDine')}&am=${order.total || 0}&tn=${encodeURIComponent(`Order #${order.orderNumber || order.id.slice(-6).toUpperCase()}`)}`
                                                            : (id || order.orderNumber?.toString() || '000')
                                                    }
                                                    size={52}
                                                    level="L"
                                                    includeMargin={false}
                                                />
                                            </div>
                                        )}
                                        <div className="text-right">
                                            <div className="inline-block bg-black text-white px-3 py-1 text-xs font-black tracking-widest uppercase mb-1">
                                                INVOICE
                                            </div>
                                            {s.showOrderNumber && (
                                                <div style={getTypoStyle('letter', 'orderNumber')} className="text-lg font-black text-black tracking-tight leading-none">
                                                    #{orderNumber ? orderNumber.toString().split('-').pop() : '000'}
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {s.showOrderInfo && (
                                        <div className="text-xs text-black font-bold space-y-0.5 mt-1">
                                            {s.showInvoiceNumber && order.invoiceNumber && (
                                                <p style={getTypoStyle('letter', 'orderInfo')} className="m-0">
                                                    <span>Invoice No:</span> <span className="uppercase font-black">{order.invoiceNumber}</span>
                                                </p>
                                            )}
                                            <p style={getTypoStyle('letter', 'orderInfo')} className="m-0">
                                                <span>Date:</span> {formattedDate}
                                            </p>
                                            <p style={getTypoStyle('letter', 'orderInfo')} className="m-0">
                                                <span>Payment:</span>{' '}
                                                <span className="uppercase font-black">
                                                    {order.paymentMethod === 'split' ? 'SPLIT (MIXED)' : (order.paymentMethod === 'ledger' || order.paymentStatus === 'ledger'
                                                        ? (order.paymentStatus === 'paid' ? 'PAID (KHATA)' : 'UNPAID (KHATA)')
                                                        : (order.paymentStatus === 'paid' ? 'PAID' : 'UNPAID'))}
                                                </span>
                                            </p>
                                            <p style={getTypoStyle('letter', 'orderInfo')} className="m-0">
                                                <span>Order Type:</span>{' '}
                                                <span className="uppercase font-black">
                                                    {deliveryMethod?.replace('_', ' ')}
                                                    {deliveryMethod === 'dine_in' && order.tableNumber ? ` (Table ${order.tableNumber})` : ''}
                                                </span>
                                            </p>
                                            {order.deliveryPartnerName && (
                                                <p style={getTypoStyle('letter', 'orderInfo')} className="m-0">
                                                    <span>Source:</span> <span className="uppercase font-black">{order.deliveryPartnerName}</span>
                                                </p>
                                            )}
                                            {s.showCashierName && (
                                                <p style={getTypoStyle('letter', 'orderInfo')} className="m-0">
                                                    <span>Cashier:</span> {order.processedBy?.name || order.assignedByName || 'Counter'}
                                                </p>
                                            )}
                                            {s.showRiderName && order.riderName && (
                                                <p style={getTypoStyle('letter', 'orderInfo')} className="m-0">
                                                    <span>Rider:</span> {order.riderName}
                                                </p>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* 2. Customer Information (Bill To Box) */}
                            {s.showCustomerDetails && (contactInfo?.fullName || contactInfo?.phoneNumber || shippingAddress) && (
                                <div className="mb-4 border-2 border-black p-3 grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <h3 className="text-[11px] font-black text-black uppercase tracking-wider mb-1 border-b border-black pb-0.5">Billed To</h3>
                                        <p style={getTypoStyle('letter', 'customerInfo')} className="text-sm font-black text-black m-0">
                                            {contactInfo?.fullName || 'Walk-in Customer'}
                                        </p>
                                        {contactInfo?.phoneNumber && (
                                            <p style={getTypoStyle('letter', 'customerInfo')} className="text-xs text-black font-bold m-0 mt-0.5">
                                                Tel: {contactInfo?.phoneNumber}
                                            </p>
                                        )}
                                        {deliveryMethod === 'delivery' && shippingAddress && (
                                            <p style={getTypoStyle('letter', 'customerInfo')} className="text-xs text-black font-bold m-0 mt-1 leading-normal">
                                                Address: {shippingAddress}
                                            </p>
                                        )}
                                    </div>
                                    {deliveryInstructions && receiptSettings?.showGeneralNotesOnReceipt !== false && (
                                        <div>
                                            <h3 className="text-[11px] font-black text-black uppercase tracking-wider mb-1 border-b border-black pb-0.5">Customer Note</h3>
                                            <p className="text-xs text-black font-bold border border-black p-2 m-0 leading-normal uppercase">
                                                "{deliveryInstructions}"
                                            </p>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* 3. Itemized Manifest Table */}
                            {s.showItems && (
                                <div className="mb-3">
                                    <table className="w-full text-left text-xs border-collapse border-2 border-black">
                                        <thead>
                                            <tr className="border-b-2 border-black text-black font-black uppercase tracking-wider bg-white">
                                                <th className="py-2 px-3 w-10 text-center border-r border-black">SR#</th>
                                                <th className="py-2 px-3 border-r border-black">Item Name</th>
                                                <th className="py-2 px-3 w-12 text-center border-r border-black">Qty</th>
                                                <th className="py-2 px-3 w-20 text-right border-r border-black">Price</th>
                                                <th className="py-2 px-3 w-16 text-right border-r border-black">Disc</th>
                                                <th className="py-2 px-3 w-24 text-right">Total</th>
                                            </tr>
                                        </thead>
                                        <tbody className="border-b-2 border-black text-black font-bold">
                                            {items.map((item: any, idx: number) => {
                                                const effectiveUnitPrice = item.price + (item.subItems?.reduce((acc: number, si: any) => acc + (si.price || 0), 0) || 0);
                                                const itemDiscount = (item.discount !== undefined && item.discount > 0) ? item.discount : 
                                                    (item.itemDiscount !== undefined && item.itemDiscount > 0) ? item.itemDiscount :
                                                    (item.cartDiscountValue ? (item.cartDiscountType === 'percentage' ? (effectiveUnitPrice * item.quantity * (item.cartDiscountValue / 100)) : item.cartDiscountValue) : 0);
                                                const itemTotal = (effectiveUnitPrice * item.quantity) - itemDiscount;

                                                return (
                                                    <tr key={idx} className="border-b border-black">
                                                        <td className="py-2 px-3 text-center font-bold text-black border-r border-black align-top">
                                                            {idx + 1}
                                                        </td>
                                                        <td className="py-2 px-3 border-r border-black align-top">
                                                            <div style={getTypoStyle('letter', 'itemTitle')} className="font-black text-black text-xs leading-snug">
                                                                {item.title} {(item.titleUrdu || item.nameUrdu) ? `(${item.titleUrdu || item.nameUrdu})` : ''}
                                                            </div>
                                                            <div className="flex flex-wrap gap-2 mt-0.5 text-[10px] text-black font-bold">
                                                                {item.selectedVariant && (
                                                                    <span>- Size: {item.selectedVariant.label} {(item.selectedVariant.labelUrdu || item.selectedVariant.nameUrdu) ? `(${item.selectedVariant.labelUrdu || item.selectedVariant.nameUrdu})` : ''}</span>
                                                                )}
                                                                {item.selectedFlavor && (
                                                                    <span>- Flavor: {item.selectedFlavor.label}</span>
                                                                )}
                                                            </div>

                                                            {/* Deal Contents */}
                                                            {item.category === 'deals' && item.items && item.items
                                                                .filter((sub: any, sIdx: number) => {
                                                                    if (sub.selectionType === 'category' || sub.isFlavorDynamic) return false;
                                                                    return !item.selectedSelections?.some((sel: any) => sel && sel.itemIndex === sIdx);
                                                                })
                                                                .map((sub: any, sIdx: number) => (
                                                                    <div key={sIdx} style={getTypoStyle('letter', 'itemSubContent')} className="text-black text-[10px] font-bold mt-0.5 pl-2">
                                                                        + {sub.productTitle} (x{sub.quantity})
                                                                    </div>
                                                                ))}

                                                            {/* Dynamic Selections */}
                                                            {item.selectedSelections && item.selectedSelections.length > 0 && groupSubItems(item.selectedSelections).map((group, sIdx) => {
                                                                const variantText = group.item.selectedVariant?.label || group.item.variantLabel;
                                                                const flavorText = group.item.selectedFlavor?.label || group.item.flavorLabel;
                                                                return (
                                                                    <div key={`sel-${sIdx}`} style={getTypoStyle('letter', 'itemSubContent')} className="text-black text-[10px] font-bold mt-0.5 pl-2">
                                                                        + {group.item.productTitle || group.item.title} (x{group.quantity})
                                                                        {variantText && <span className="ml-1">- {variantText}</span>}
                                                                        {flavorText && <span className="ml-1">/ {flavorText}</span>}
                                                                    </div>
                                                                );
                                                            })}

                                                            {/* Bundled Items */}
                                                            {item.subItems && item.subItems.length > 0 && groupSubItems(item.subItems).map((group, sIdx) => (
                                                                <div key={sIdx} style={getTypoStyle('letter', 'itemSubContent')} className="text-black text-[10px] font-bold mt-0.5 pl-2">
                                                                    + {group.quantity > 1 ? `${group.quantity}x ` : ''}{group.item.title} {group.item.price > 0 && `(+${(group.item.price * group.quantity).toFixed(0)})`}
                                                                </div>
                                                            ))}

                                                            {/* Notes */}
                                                            {(item.notes || item.instructions) && receiptSettings?.showItemNotesOnReceipt !== false && (
                                                                <div style={getTypoStyle('letter', 'itemSubContent')} className="text-black italic text-[10px] mt-0.5 font-bold">
                                                                    * Note: {item.notes || item.instructions}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td style={getTypoStyle('letter', 'itemContent')} className="py-2 px-3 text-center font-black text-black border-r border-black align-top">
                                                            {item.quantity}
                                                        </td>
                                                        <td style={getTypoStyle('letter', 'itemContent')} className="py-2 px-3 text-right font-bold text-black border-r border-black align-top">
                                                            {effectiveUnitPrice.toFixed(0)}
                                                        </td>
                                                        <td style={getTypoStyle('letter', 'itemContent')} className="py-2 px-3 text-right font-bold text-black border-r border-black align-top">
                                                            {itemDiscount > 0 ? itemDiscount.toFixed(0) : '0'}
                                                        </td>
                                                        <td style={getTypoStyle('letter', 'itemContent')} className="py-2 px-3 text-right font-black text-black align-top">
                                                            {itemTotal.toFixed(0)}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}

                            {/* 4. Financial Summary & Footer (Directly under Items Table) */}
                            <div className="flex justify-between items-start pt-1 gap-4">
                                {/* Left Side: Footer Note */}
                                <div className="flex-1 text-xs text-black font-bold pt-1">
                                    {s.showFooter && (
                                        <p style={getTypoStyle('letter', 'footerText')} className="m-0">{s.footerMessage}</p>
                                    )}
                                </div>

                                {/* Right Side: Financial Calculation Box (Directly under table) */}
                                {s.showTotals && (
                                    <div className="w-64 border-2 border-black p-2.5 space-y-1 text-black font-bold text-xs shrink-0">
                                        <div className="flex justify-between">
                                            <span style={getTypoStyle('letter', 'financialRows')}>Subtotal:</span>
                                            <span style={getTypoStyle('letter', 'financialRows')}>{(subtotal || 0).toFixed(0)}</span>
                                        </div>
                                        {discount > 0 && (
                                            <div className="flex justify-between">
                                                <span style={getTypoStyle('letter', 'financialRows')}>Total Discount:</span>
                                                <span style={getTypoStyle('letter', 'financialRows')}>-{(discount || 0).toFixed(0)}</span>
                                            </div>
                                        )}
                                        {tax > 0 && (
                                            <div className="flex justify-between">
                                                <span style={getTypoStyle('letter', 'financialRows')}>Tax:</span>
                                                <span style={getTypoStyle('letter', 'financialRows')}>{(tax || 0).toFixed(0)}</span>
                                            </div>
                                        )}
                                        {deliveryFee > 0 && (
                                            <div className="flex justify-between">
                                                <span style={getTypoStyle('letter', 'financialRows')}>Delivery Fee:</span>
                                                <span style={getTypoStyle('letter', 'financialRows')}>{(deliveryFee || 0).toFixed(0)}</span>
                                            </div>
                                        )}
                                        {packagingCharges > 0 && (
                                            <div className="flex justify-between">
                                                <span style={getTypoStyle('letter', 'financialRows')}>Service Charge:</span>
                                                <span style={getTypoStyle('letter', 'financialRows')}>{(packagingCharges || 0).toFixed(0)}</span>
                                            </div>
                                        )}

                                        <div className="border-t-2 border-black pt-1.5 mt-1 flex justify-between items-center text-black">
                                            <span style={getTypoStyle('letter', 'totalRow')} className="text-xs font-black uppercase">
                                                Total:
                                            </span>
                                            <span style={getTypoStyle('letter', 'totalRow')} className="text-base font-black">
                                                {(total || 0).toFixed(0)}
                                            </span>
                                        </div>

                                        {s.showLedgerBalance && isLedgerOrder && order.customerLedgerBalance !== undefined && (
                                            <div className="border-t border-dashed border-black pt-1 mt-1 flex justify-between text-[11px] font-black">
                                                <span style={getTypoStyle('letter', 'financialRows')}>Remaining Khata:</span>
                                                <span style={getTypoStyle('letter', 'financialRows')}>{order.customerLedgerBalance.toLocaleString()}</span>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    ) : s.design === 'modern' ? (
                        <div className="modern-receipt bg-white text-black font-sans px-2 pt-0">

                            {/* 1. Restaurant Branding - Controlled by showRestaurantInfo & showLogo */}
                            {(s.showRestaurantInfo || (s.showLogo && logoBase64)) && (
                                <div className="text-center mb-2 pb-2 border-b border-black">
                                    {s.showLogo && logoBase64 && (
                                        <div className="flex justify-center mb-1.5">
                                            <img
                                                src={logoBase64}
                                                alt="Logo"
                                                className="max-h-16 max-w-[140px] object-contain filter grayscale"
                                            />
                                        </div>
                                    )}
                                    {s.showRestaurantInfo && (
                                        <>
                                            <h1 style={getTypoStyle('modern', 'restaurantName')} className="tracking-tight leading-tight m-0">{restaurantInfo.restaurantName}</h1>
                                            {(restaurantInfo.branchName || restaurantInfo.address) && (
                                                <p style={getTypoStyle('modern', 'addressInfo')} className="m-0 mt-0.5">
                                                    {restaurantInfo.branchName ? `${restaurantInfo.branchName.toUpperCase()} : ` : ''}{restaurantInfo.address}
                                                </p>
                                            )}
                                            {displayPhone && <p style={getTypoStyle('modern', 'addressInfo')} className="m-0">{displayPhone}</p>}
                                        </>
                                    )}
                                </div>
                            )}

                            {/* 2. Order Number (Tight Spacing) */}
                            {s.showOrderNumber && (
                                <div className="mt-0 mb-1 py-0 flex items-center justify-center">
                                    <span style={getTypoStyle('modern', 'orderNumber')} className="leading-none tracking-tighter">
                                        #{orderNumber ? orderNumber.toString().split('-').pop() : '000'}
                                        {String(orderNumber).includes('-') && <span style={{ fontSize: '0.5em' }}>.</span>}
                                    </span>
                                </div>
                            )}




                            {/* 3. Order Metadata (Fully Black) */}
                            {s.showOrderInfo && (
                                <div className={`space-y-1 mt-0 mb-3 py-2 border-black ${
                                    s.showRestaurantInfo && !s.showOrderNumber 
                                        ? 'border-b' 
                                        : 'border-y'
                                }`}>
                                    <div className="flex justify-between">
                                        <span style={getTypoStyle('modern', 'orderInfo')}>Date & Time:</span>
                                        <span style={getTypoStyle('modern', 'orderInfo')}>{formattedDate}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span style={getTypoStyle('modern', 'orderInfo')}>Payment:</span>
                                        <span style={getTypoStyle('modern', 'orderInfo')}>
                                            {order.paymentMethod === 'split' ? 'SPLIT (MIXED)' : (order.paymentMethod === 'ledger' || order.paymentStatus === 'ledger'
                                                ? (order.paymentStatus === 'paid' ? 'PAID (KHATA)' : 'UNPAID (KHATA)')
                                                : (order.paymentStatus === 'paid' ? 'PAID' : 'UNPAID'))}
                                        </span>
                                    </div>
                                    {order.paymentMethod === 'split' && order.paymentSplits && (
                                        <div className="flex justify-between border-t border-dashed border-black mt-1 pt-1 ml-4">
                                            <span style={getTypoStyle('modern', 'orderInfo')}>Split Breakdown:</span>
                                            <span style={getTypoStyle('modern', 'orderInfo')} className="text-right tracking-tight">
                                                {order.paymentSplits.cash > 0 && `Cash:${order.paymentSplits.cash} `}
                                                {order.paymentSplits.card > 0 && `Card:${order.paymentSplits.card} `}
                                                {order.paymentSplits.ledger > 0 && `Khata:${order.paymentSplits.ledger}`}
                                            </span>
                                        </div>
                                    )}
                                    <div className="flex justify-between">
                                        <span style={getTypoStyle('modern', 'orderInfo')}>Type:</span>
                                        <span style={getTypoStyle('modern', 'orderInfo')} className="tracking-tight">
                                            {deliveryMethod?.replace('_', ' ')}
                                        {deliveryMethod === 'dine_in' && order.tableNumber ? ` (Table: ${order.tableNumber})` : ''}
                                        </span>
                                    </div>
                                    {order.deliveryPartnerName && (
                                        <div className="flex justify-between border-t border-dashed border-black mt-1 pt-1">
                                            <span style={getTypoStyle('modern', 'orderInfo')}>Order Source:</span>
                                            <span style={getTypoStyle('modern', 'orderInfo')} className="tracking-tight font-black uppercase">{order.deliveryPartnerName}</span>
                                        </div>
                                    )}
                                    <div className="flex justify-between">
                                        <span style={getTypoStyle('modern', 'orderInfo')}>Receipt No.:</span>
                                        <span style={getTypoStyle('modern', 'orderInfo')} className="tracking-tight">{orderNumber ? orderNumber.toString().split('-').pop()?.padStart(3, '0') : '000'}</span>
                                    </div>
                                    {s.showInvoiceNumber && order.invoiceNumber && (
                                        <div className="flex justify-between">
                                            <span style={getTypoStyle('modern', 'orderInfo')}>Invoice No.:</span>
                                            <span style={getTypoStyle('modern', 'orderInfo')} className="tracking-tight font-black">{order.invoiceNumber}</span>
                                        </div>
                                    )}
                                    {String(orderNumber).includes('-') && (
                                        <div className="flex justify-between">
                                            <span style={getTypoStyle('modern', 'orderInfo')}>Local Counter:</span>
                                            <span style={getTypoStyle('modern', 'orderInfo')} className="tracking-tight font-black uppercase">
                                                {String(orderNumber).split('-')[0]}
                                            </span>
                                        </div>
                                    )}
                                    {(s.showCashierName) && (
                                        <div className="flex justify-between border-t border-dashed border-black mt-1 pt-1">
                                            <span style={getTypoStyle('modern', 'orderInfo')}>Cashier:</span>
                                            <span style={getTypoStyle('modern', 'orderInfo')} className="tracking-tight">{order.processedBy?.name || order.assignedByName || 'Counter'}</span>
                                        </div>
                                    )}
                                    {(s.showRiderName && order.riderName) && (
                                        <div className="flex justify-between">
                                            <span style={getTypoStyle('modern', 'orderInfo')}>Rider:</span>
                                            <span style={getTypoStyle('modern', 'orderInfo')} className="tracking-tight">{order.riderName}</span>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* 4. Customer Details (Fully Black) */}
                            {s.showCustomerDetails && (
                                <div className="my-3 pb-3 border-b border-black">
                                    <p style={getTypoStyle('modern', 'customerInfo')} className="m-0 leading-normal">{contactInfo?.fullName}</p>
                                    <p style={getTypoStyle('modern', 'customerInfo')} className="m-0">{contactInfo?.phoneNumber}</p>
                                    {deliveryMethod === 'delivery' && (
                                        <p style={getTypoStyle('modern', 'customerInfo')} className="mt-1 leading-tight m-0">{shippingAddress}</p>
                                    )}
                                </div>
                            )}

                            {/* 5. Itemized Manifest (Fully Black) */}
                            {s.showItems && (
                                <div className="space-y-4 my-4">
                                    {items.map((item: any, idx: number) => {
                                        const effectiveUnitPrice = item.price + (item.subItems?.reduce((acc: number, si: any) => acc + (si.price || 0), 0) || 0);
                                        return (
                                            <div key={idx} className="flex flex-col border-b border-black/5 pb-2">
                                                <span style={getTypoStyle('modern', 'itemTitle')} className="tracking-tight mb-0.5 leading-normal text-black">{item.title} {(item.titleUrdu || item.nameUrdu) ? `(${item.titleUrdu || item.nameUrdu})` : ''}</span>
                                                <div className="flex justify-between items-baseline">
                                                    <div style={getTypoStyle('modern', 'itemContent')} className="text-black">
                                                        {item.quantity}x {effectiveUnitPrice.toFixed(0)}
                                                        {item.selectedVariant && <span className="ml-1">- {item.selectedVariant.label} {(item.selectedVariant.labelUrdu || item.selectedVariant.nameUrdu) ? `(${item.selectedVariant.labelUrdu || item.selectedVariant.nameUrdu})` : ''}</span>}
                                                        {item.selectedFlavor && <span className="ml-1 pl-1"> / {item.selectedFlavor.label}</span>}
                                                    </div>
                                                    <span style={getTypoStyle('modern', 'itemContent')} className="text-black">{(effectiveUnitPrice * item.quantity).toFixed(0)}</span>
                                                </div>
                                                 {item.category === 'deals' && item.items && item.items
                                             .filter((sub: any, idx: number) => {
                                                 if (sub.selectionType === 'category' || sub.isFlavorDynamic) return false;
                                                 return !item.selectedSelections?.some((sel: any) => sel && sel.itemIndex === idx);
                                             })
                                             .map((sub: any, sIdx: number) => (
                                                    <div key={sIdx} style={getTypoStyle('modern', 'itemSubContent')} className="pl-3 text-black">
                                                        + {sub.productTitle} (x{sub.quantity})
                                                    </div>
                                                ))}
                                                {/* [Dynamic Deal Selections] */}
                                                {item.selectedSelections && item.selectedSelections.length > 0 && groupSubItems(item.selectedSelections).map((group, sIdx) => {
                                                     const variantText = group.item.selectedVariant?.label || group.item.variantLabel;
                                                     const flavorText = group.item.selectedFlavor?.label || group.item.flavorLabel;
                                                     return (
                                                         <div key={`sel-${sIdx}`} style={getTypoStyle('modern', 'itemSubContent')} className="pl-3 text-black">
                                                             + {group.item.productTitle || group.item.title} (x{group.quantity})
                                                             {variantText && <span className="ml-1">- {variantText}</span>}
                                                             {flavorText && <span className="ml-1">/ {flavorText}</span>}
                                                         </div>
                                                     );
                                                 })}
                                                {/* [Bundled Sub-Items] */}
                                                {item.subItems && item.subItems.length > 0 && groupSubItems(item.subItems).map((group, sIdx) => (
                                                    <div key={sIdx} style={getTypoStyle('modern', 'itemSubContent')} className="pl-3 tracking-tight leading-tight mt-0.5">
                                                        + {group.quantity > 1 ? `${group.quantity}x ` : ''}{group.item.title} {group.item.price > 0 && `(+${(group.item.price * group.quantity).toFixed(0)})`}
                                                    </div>
                                                ))}
                                                {/* [Item Notes] */}
                                                {(item.notes || item.instructions) && receiptSettings?.showItemNotesOnReceipt !== false && (
                                                    <div style={getTypoStyle('modern', 'itemSubContent')} className="pl-3 text-black italic font-bold">
                                                        * NOTE: {item.notes || item.instructions}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}

                            {/* 6. Financial Summary (Fully Black) */}
                            {s.showTotals && (
                                <div className="mt-4 pt-3 border-t border-dashed border-black space-y-1.5">
                                    <div className="flex justify-between text-black">
                                        <span style={getTypoStyle('modern', 'financialRows')}>Subtotal:</span>
                                        <span style={getTypoStyle('modern', 'financialRows')}>{(subtotal || 0).toFixed(0)}</span>
                                    </div>
                                    {discount > 0 && (
                                        <div className="flex justify-between text-black">
                                            <span style={getTypoStyle('modern', 'financialRows')}>Discount:</span>
                                            <span style={getTypoStyle('modern', 'financialRows')}>-{(discount || 0).toFixed(0)}</span>
                                        </div>
                                    )}
                                    {tax > 0 && (
                                        <div className="flex justify-between text-black">
                                            <span style={getTypoStyle('modern', 'financialRows')}>Tax:</span>
                                            <span style={getTypoStyle('modern', 'financialRows')}>{(tax || 0).toFixed(0)}</span>
                                        </div>
                                    )}
                                    {deliveryFee > 0 && (
                                        <div className="flex justify-between text-black">
                                            <span style={getTypoStyle('modern', 'financialRows')}>Delivery Fee:</span>
                                            <span style={getTypoStyle('modern', 'financialRows')}>{(deliveryFee || 0).toFixed(0)}</span>
                                        </div>
                                    )}
                                    {packagingCharges > 0 && (
                                        <div className="flex justify-between text-black">
                                            <span style={getTypoStyle('modern', 'financialRows')}>Service Charge:</span>
                                            <span style={getTypoStyle('modern', 'financialRows')}>{(packagingCharges || 0).toFixed(0)}</span>
                                        </div>
                                    )}
                                    <div className="flex justify-between border-t-2 border-black pt-2 mt-2 text-black">
                                        <span style={getTypoStyle('modern', 'totalRow')} className="tracking-tighter">Total:</span>
                                        <span style={getTypoStyle('modern', 'totalRow')}>{(total || 0).toFixed(0)}</span>
                                    </div>
                                    {s.showLedgerBalance && isLedgerOrder && order.customerLedgerBalance !== undefined && (
                                        <div className="flex justify-between border-t border-dashed border-black pt-2 mt-2 text-black">
                                            <span style={getTypoStyle('modern', 'financialRows')} className="font-bold">Remaining:</span>
                                            <span style={getTypoStyle('modern', 'financialRows')} className="font-bold">{order.customerLedgerBalance.toLocaleString()}</span>
                                        </div>
                                    )}
                                </div>
                            )}

                            {deliveryInstructions && receiptSettings?.showGeneralNotesOnReceipt !== false && (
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
                                            value={
                                                features.receiptQrPayment 
                                                    ? `upi://pay?pa=merchant@upi&pn=${encodeURIComponent(settings?.restaurantName || 'TechDine')}&am=${order.total || 0}&tn=${encodeURIComponent(`Order #${order.orderNumber || order.id.slice(-6).toUpperCase()}`)}`
                                                    : (id || order.orderNumber?.toString() || '000')
                                            }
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
                                    <p style={getTypoStyle('modern', 'footerText')} className="m-0">{s.footerMessage}</p>
                                </div>
                            )}
                        </div>
                    ) : (
                        /* CLASSIC DESIGN (Original) */
                        <div className="px-2"> {/* Added wrapper div */}
                            <div className="classic-receipt bg-white text-black font-sans pt-0">
                                {(s.showRestaurantInfo || (s.showLogo && logoBase64)) && (
                                    <div className="text-center mb-4">
                                        {s.showLogo && logoBase64 && (
                                            <div className="flex justify-center mb-2">
                                                <img
                                                    src={logoBase64}
                                                    alt="Logo"
                                                    className="max-h-16 max-w-[140px] object-contain filter grayscale"
                                                />
                                            </div>
                                        )}
                                        {s.showRestaurantInfo && (
                                            <>
                                                <h1 style={getTypoStyle('classic', 'restaurantName')} className="m-0 leading-tight">{restaurantInfo.restaurantName}</h1>
                                                {(restaurantInfo.branchName || restaurantInfo.address) && (
                                                    <p style={getTypoStyle('classic', 'addressInfo')} className="m-0 mt-1">
                                                        {restaurantInfo.branchName ? `${restaurantInfo.branchName.toUpperCase()} : ` : ''}{restaurantInfo.address}
                                                    </p>
                                                )}
                                                {displayPhone && <p style={getTypoStyle('classic', 'addressInfo')} className="m-0">Tel: {displayPhone}</p>}
                                            </>
                                        )}
                                    </div>
                                )}

                                {s.showOrderNumber && (
                                    <div className="border-t-2 border-b-2 border-black my-2 py-1 flex items-center justify-center">
                                        <span style={getTypoStyle('classic', 'orderNumber')} className="leading-none">
                                            #{orderNumber ? orderNumber.toString().split('-').pop() : '000'}
                                            {String(orderNumber).includes('-') && <span style={{ fontSize: '0.5em' }}>.</span>}
                                        </span>
                                    </div>
                                )}




                                {s.showOrderInfo && (
                                    <div className="mb-3 space-y-1">
                                        {s.showInvoiceNumber && order.invoiceNumber && (
                                            <div className="flex justify-between gap-2">
                                                <span style={getTypoStyle('classic', 'orderInfo')} className="shrink-0">Invoice No:</span>
                                                <span style={getTypoStyle('classic', 'orderInfo')} className="text-right font-black">{order.invoiceNumber}</span>
                                            </div>
                                        )}
                                        <div className="flex justify-between gap-2">
                                            <span style={getTypoStyle('classic', 'orderInfo')} className="shrink-0">Date:</span>
                                            <span style={getTypoStyle('classic', 'orderInfo')} className="text-right">{formattedDate}</span>
                                        </div>
                                        <div className="flex justify-between gap-2">
                                            <span style={getTypoStyle('classic', 'orderInfo')} className="shrink-0">Payment:</span>
                                            <span style={getTypoStyle('classic', 'orderInfo')} className="text-right">
                                                {order.paymentMethod === 'split' ? 'SPLIT (MIXED)' : (order.paymentMethod === 'ledger' || order.paymentStatus === 'ledger'
                                                    ? (order.paymentStatus === 'paid' ? 'PAID (KHATA)' : 'UNPAID (KHATA)')
                                                    : (order.paymentStatus === 'paid' ? 'PAID' : 'UNPAID'))}
                                            </span>
                                        </div>
                                        {order.paymentMethod === 'split' && order.paymentSplits && (
                                            <div className="flex justify-between gap-2 border-t border-dashed border-black mt-1 pt-1 ml-4">
                                                <span style={getTypoStyle('classic', 'orderInfo')} className="shrink-0">Splits:</span>
                                                <span style={getTypoStyle('classic', 'orderInfo')} className="text-right">
                                                    {order.paymentSplits.cash > 0 && `Cash:${order.paymentSplits.cash} `}
                                                    {order.paymentSplits.card > 0 && `Card:${order.paymentSplits.card} `}
                                                    {order.paymentSplits.ledger > 0 && `Khata:${order.paymentSplits.ledger}`}
                                                </span>
                                            </div>
                                        )}
                                        <div className="flex justify-between gap-2 py-1">
                                            <span style={getTypoStyle('classic', 'orderInfo')} className="shrink-0">Type:</span>
                                            <span style={getTypoStyle('classic', 'orderInfo')} className="text-right">
                                                {deliveryMethod?.replace('_', ' ')}
                                                {deliveryMethod === 'dine_in' && order.tableNumber ? ` (${order.tableNumber})` : ''}
                                            </span>
                                        </div>
                                        {order.deliveryPartnerName && (
                                            <div className="flex justify-between gap-2 py-1 border-t border-dashed border-black">
                                                <span style={getTypoStyle('classic', 'orderInfo')} className="shrink-0">Order Source:</span>
                                                <span style={getTypoStyle('classic', 'orderInfo')} className="text-right font-black uppercase">{order.deliveryPartnerName}</span>
                                            </div>
                                        )}
                                        {String(orderNumber).includes('-') && (
                                            <div className="flex justify-between gap-2 py-1 border-t border-dashed border-black">
                                                <span style={getTypoStyle('classic', 'orderInfo')} className="shrink-0">Local Counter:</span>
                                                <span style={getTypoStyle('classic', 'orderInfo')} className="text-right font-black uppercase">
                                                    {String(orderNumber).split('-')[0]}
                                                </span>
                                            </div>
                                        )}
                                        {s.showCashierName && (
                                            <div className="flex justify-between gap-2 py-1 border-t border-dashed border-black">
                                                <span style={getTypoStyle('classic', 'orderInfo')} className="shrink-0">Cashier:</span>
                                                <span style={getTypoStyle('classic', 'orderInfo')} className="text-right">{order.processedBy?.name || order.assignedByName || 'Counter'}</span>
                                            </div>
                                        )}
                                        {(s.showRiderName && order.riderName) && (
                                            <div className="flex justify-between gap-2 py-1 border-t border-dashed border-black">
                                                <span style={getTypoStyle('classic', 'orderInfo')} className="shrink-0">Rider:</span>
                                                <span style={getTypoStyle('classic', 'orderInfo')} className="text-right">{order.riderName}</span>
                                            </div>
                                        )}
                                        <div className="border-b border-black w-full" />
                                    </div>
                                )}

                                {/* Customer Info - Controlled by Settings */}
                                {s.showCustomerDetails && (
                                    <div className="mb-3 border-b border-black pb-2">
                                        <p style={getTypoStyle('classic', 'customerInfo')} className="">{contactInfo?.fullName}</p>
                                        <p style={getTypoStyle('classic', 'customerInfo')} className="">{contactInfo?.phoneNumber}</p>
                                        {deliveryMethod === 'delivery' && (
                                            <p style={getTypoStyle('classic', 'customerInfo')} className="mt-1 leading-tight">{shippingAddress}</p>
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
                                                {items.map((item: any, idx: number) => {
                                                    const effectiveUnitPrice = item.price + (item.subItems?.reduce((acc: number, si: any) => acc + (si.price || 0), 0) || 0);
                                                    return (
                                                        <React.Fragment key={idx}>
                                                            <tr className="border-b border-black">
                                                                <td className="py-1.5 pr-2 align-top">
                                                                    <span style={getTypoStyle('classic', 'itemTitle')} className="leading-tight block break-words">{item.title} {(item.titleUrdu || item.nameUrdu) ? `(${item.titleUrdu || item.nameUrdu})` : ''}</span>
                                                                    {item.selectedVariant && <span style={getTypoStyle('classic', 'itemSubContent')} className="block">- SIZE: {item.selectedVariant.label} {(item.selectedVariant.labelUrdu || item.selectedVariant.nameUrdu) ? `(${item.selectedVariant.labelUrdu || item.selectedVariant.nameUrdu})` : ''}</span>}
                                                                    {item.selectedFlavor && <span style={getTypoStyle('classic', 'itemSubContent')} className="block">- FLAVOR: {item.selectedFlavor.label}</span>}
                                                                    {(item.notes || item.instructions) && receiptSettings?.showItemNotesOnReceipt !== false && <span style={getTypoStyle('classic', 'itemSubContent')} className="block italic font-bold">* NOTE: {item.notes || item.instructions}</span>}
                                                                </td>
                                                                 <td className="py-1.5 align-top">
                                                                     <div style={getTypoStyle('classic', 'itemContent')} className="text-center">{item.quantity}</div>
                                                                 </td>
                                                                 <td className="py-1.5 align-top">
                                                                     <div style={getTypoStyle('classic', 'itemContent')} className="text-center">{effectiveUnitPrice.toFixed(0)}</div>
                                                                 </td>
                                                                 <td className="py-1.5 align-top">
                                                                     <div style={getTypoStyle('classic', 'itemContent')} className="text-right">{(effectiveUnitPrice * item.quantity).toFixed(0)}</div>
                                                                 </td>
                                                            </tr>
                                                             {item.category === 'deals' && item.items && item.items
                                                                 .filter((sub: any, idx: number) => {
                                                                     if (sub.selectionType === 'category' || sub.isFlavorDynamic) return false;
                                                                     return !item.selectedSelections?.some((sel: any) => sel && sel.itemIndex === idx);
                                                                 })
                                                                 .map((sub: any, sIdx: number) => (
                                                                 <tr key={`sub-${sIdx}`} className="bg-white">
                                                                     <td colSpan={4} style={getTypoStyle('classic', 'itemSubContent')} className="py-1 pl-4">
                                                                         + {sub.productTitle} (x{sub.quantity})
                                                                     </td>
                                                                 </tr>
                                                             ))}
                                                            {/* [Dynamic Deal Selections] */}
                                                            {item.selectedSelections && item.selectedSelections.length > 0 && groupSubItems(item.selectedSelections).map((group, sIdx) => {
                                                                 const variantText = group.item.selectedVariant?.label || group.item.variantLabel;
                                                                 const flavorText = group.item.selectedFlavor?.label || group.item.flavorLabel;
                                                                 return (
                                                                <tr key={`sel-${sIdx}`} className="bg-white">
                                                                    <td colSpan={4} style={getTypoStyle('classic', 'itemSubContent')} className="py-1 pl-4">
                                                                        + {group.item.productTitle || group.item.title} (x{group.quantity})
                                                                        {variantText && <span className="ml-1">- {variantText}</span>}
                                                                        {flavorText && <span className="ml-1">/ {flavorText}</span>}
                                                                    </td>
                                                                </tr>
                                                                );
                                                            })}
                                                            {/* [Bundled Sub-Items] */}
                                                            {item.subItems && item.subItems.length > 0 && groupSubItems(item.subItems).map((group, sIdx) => (
                                                                <tr key={`sub-bundled-${sIdx}`} className="bg-white">
                                                                    <td colSpan={4} className="py-0.5 pl-4 border-none">
                                                                        <span style={getTypoStyle('classic', 'itemSubContent')} className="leading-tight">
                                                                            + {group.quantity > 1 ? `${group.quantity}x ` : ''}{group.item.title} {group.item.price > 0 && `(+${(group.item.price * group.quantity).toFixed(0)})`}
                                                                        </span>
                                                                    </td>
                                                                </tr>
                                                            ))}
                                                        </React.Fragment>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                )}

                                {s.showTotals && (
                                    <div className="w-full space-y-1.5">
                                        <div className="flex justify-between">
                                            <span style={getTypoStyle('classic', 'financialRows')}>SUBTOTAL:</span>
                                            <span style={getTypoStyle('classic', 'financialRows')}>{(subtotal || 0).toFixed(0)}</span>
                                        </div>
                                        {discount > 0 && (
                                            <div className="flex justify-between">
                                                <span style={getTypoStyle('classic', 'financialRows')}>Discount:</span>
                                                <span style={getTypoStyle('classic', 'financialRows')}>-{(discount || 0).toFixed(0)}</span>
                                            </div>
                                        )}
                                        {deliveryFee > 0 && (
                                            <div className="flex justify-between">
                                                <span style={getTypoStyle('classic', 'financialRows')}>DELIVERY FEE:</span>
                                                <span style={getTypoStyle('classic', 'financialRows')}>{(deliveryFee || 0).toFixed(0)}</span>
                                            </div>
                                        )}
                                        {packagingCharges > 0 && (
                                            <div className="flex justify-between">
                                                <span style={getTypoStyle('classic', 'financialRows')}>PACKAGING:</span>
                                                <span style={getTypoStyle('classic', 'financialRows')}>{(packagingCharges || 0).toFixed(0)}</span>
                                            </div>
                                        )}
                                        {tax > 0 && (
                                            <div className="flex justify-between">
                                                <span style={getTypoStyle('classic', 'financialRows')}>TAX:</span>
                                                <span style={getTypoStyle('classic', 'financialRows')}>{(tax || 0).toFixed(0)}</span>
                                            </div>
                                        )}
                                        <div className="flex justify-between border-t-2 border-black pt-1.5 !mt-3">
                                            <span style={getTypoStyle('classic', 'totalRow')} className="tracking-tighter shrink-0">TOTAL:</span>
                                            <span style={getTypoStyle('classic', 'totalRow')} className="text-right">{(total || 0).toFixed(0)}</span>
                                        </div>
                                        {s.showLedgerBalance && isLedgerOrder && order.customerLedgerBalance !== undefined && (
                                            <div className="flex justify-between border-t border-dashed border-black pt-1.5 !mt-2">
                                                <span style={getTypoStyle('classic', 'financialRows')} className="shrink-0 font-bold">Remaining:</span>
                                                <span style={getTypoStyle('classic', 'financialRows')} className="text-right font-bold">{order.customerLedgerBalance.toLocaleString()}</span>
                                            </div>
                                        )}
                                    </div>
                                )}

                                {deliveryInstructions && receiptSettings?.showGeneralNotesOnReceipt !== false && (
                                    <div className="mt-4 border-2 border-black p-2 bg-black text-white">
                                        <p className="text-[10px] font-black uppercase">Customer Note:</p>
                                        <p className="text-[12px] font-bold uppercase leading-tight">{deliveryInstructions}</p>
                                    </div>
                                )}


                                <div className="text-center mt-8 mb-4 flex flex-col items-center justify-center gap-4">
                                    {s.showQRCode && (
                                        <div className="bg-white p-2 border-2 border-black inline-block">
                                            <QRCodeSVG
                                                value={
                                                    features.receiptQrPayment 
                                                        ? `upi://pay?pa=merchant@upi&pn=${encodeURIComponent(settings?.restaurantName || 'TechDine')}&am=${order.total || 0}&tn=${encodeURIComponent(`Order #${order.orderNumber || order.id.slice(-6).toUpperCase()}`)}`
                                                        : (id || order.orderNumber?.toString() || '000')
                                                }
                                                size={80}
                                                level="L"
                                                includeMargin={false}
                                            />
                                        </div>
                                    )}
                                    <div>
                                        {s.showFooter && (
                                            <p style={getTypoStyle('classic', 'footerText')} className="">{s.footerMessage}</p>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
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
                <div className="p-1 px-2 mt-0 text-black">
                    {/* Simple Header: Order Type & # */}
                    <div className="flex justify-between items-center border-b-2 border-black pb-1 mb-1">
                        <span style={getTypoStyle('kot', 'header')}>
                            {deliveryMethod?.replace('_', ' ')}
                        </span>
                        <span style={getTypoStyle('kot', 'orderNumber')} className="tracking-tighter">#{orderNumber ? orderNumber.toString().split('-').pop()?.padStart(3, '0') : id?.slice(-6)?.toUpperCase() || '000'}</span>
                    </div>




                    <div className="flex justify-between items-center mb-2 px-1 text-black">
                        <span style={getTypoStyle('kot', 'meta')}>DATE: {formattedDate}</span>
                        {order.tableNumber && <span style={getTypoStyle('kot', 'meta')}>TABLE: {order.tableNumber}</span>}
                    </div>

                    {order.deliveryPartnerName && (
                        <div className="flex justify-between items-center mb-2 px-1 text-black border-y border-dashed border-black py-1">
                            <span style={getTypoStyle('kot', 'meta')}>SOURCE:</span>
                            <span style={getTypoStyle('kot', 'meta')} className="font-black uppercase tracking-widest">{order.deliveryPartnerName}</span>
                        </div>
                    )}

                    <div className="mb-2">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b-2 border-black">
                                    <th style={getTypoStyle('kot', 'meta')} className="py-1 uppercase pr-4 w-12 font-black">QTY</th>
                                    <th style={getTypoStyle('kot', 'meta')} className="py-1 uppercase font-black">ITEM DESCRIPTION</th>
                                </tr>
                            </thead>
                            <tbody>
                                {kotItems.map((item: any, idx: number) => {
                                    const isAdded = item.changeType === 'added';
                                    const isDeleted = item.changeType === 'deleted';
                                    const isIncreased = item.changeType === 'increased';
                                    const isDecreased = item.changeType === 'decreased';
                                    
                                    const kotPrintMode = receiptSettings?.kotPrintMode || 'consolidated';
                                    
                                    let qtyDisplay = '';
                                    if (kotPrintMode === 'incremental') {
                                        if (isAdded) qtyDisplay = `+${item.diffQty}`;
                                        else if (isIncreased) qtyDisplay = `+${item.diffQty}`;
                                        else if (isDecreased) qtyDisplay = `${item.diffQty}`;
                                        else if (isDeleted) qtyDisplay = `${item.diffQty}`;
                                    } else {
                                        qtyDisplay = `${item.displayQty}`;
                                    }

                                    let suffix = '';
                                    if (order.editHistory && order.editHistory.length > 1) {
                                        if (isAdded) suffix = ' (ADDED)';
                                        else if (isDeleted) suffix = ' (DELETED)';
                                        else if (isIncreased) suffix = ` (+${item.diffQty})`;
                                        else if (isDecreased) suffix = ` (${item.diffQty})`;
                                    }

                                    return (
                                        <React.Fragment key={idx}>
                                            <tr className="border-b border-black text-black">
                                                <td style={getTypoStyle('kot', 'itemQty')} className="py-2 text-center align-top leading-none font-black text-black">
                                                    {qtyDisplay}
                                                </td>
                                                <td className="py-2 pl-3 leading-tight break-words">
                                                    <span style={getTypoStyle('kot', 'itemDescription')} className="text-black">
                                                        {item.title} {(item.titleUrdu || item.nameUrdu) ? `(${item.titleUrdu || item.nameUrdu})` : ''}
                                                        {suffix && (
                                                            <span className="ml-1 text-[9px] font-black tracking-tight text-black">
                                                                {suffix}
                                                            </span>
                                                        )}
                                                    </span>
                                                    <div className="flex flex-wrap gap-x-2 mt-0.5">
                                                        {item.selectedVariant && <span style={getTypoStyle('kot', 'itemSubContent')}>- {item.selectedVariant.label} {(item.selectedVariant.labelUrdu || item.selectedVariant.nameUrdu) ? `(${item.selectedVariant.labelUrdu || item.selectedVariant.nameUrdu})` : ''}</span>}
                                                        {item.selectedFlavor && <span style={getTypoStyle('kot', 'itemSubContent')}>- {item.selectedFlavor.label}</span>}
                                                    </div>
                                                    {(item.notes || item.instructions) && receiptSettings?.showItemNotesOnKOT !== false && (
                                                        <div className="mt-1 text-xs font-black uppercase">
                                                            NOTE: {item.notes || item.instructions}
                                                        </div>
                                                    )}
                                                </td>
                                            </tr>
                                            {item.category === 'deals' && item.items && item.items
                                                 .filter((sub: any, idx: number) => {
                                                     if (sub.selectionType === 'category' || sub.isFlavorDynamic) return false;
                                                     return !item.selectedSelections?.some((sel: any) => sel && sel.itemIndex === idx);
                                                 })
                                                 .map((sub: any, sIdx: number) => (
                                                     <tr key={`kot-sub-${sIdx}`} className="border-b border-black">
                                                         <td colSpan={2} style={getTypoStyle('kot', 'itemSubContent')} className="py-1 pl-3">
                                                             + {sub.productTitle} (x{sub.quantity})
                                                         </td>
                                                     </tr>
                                                 ))}
                                            {/* [Dynamic Deal Selections] */}
                                            {item.selectedSelections && item.selectedSelections.length > 0 && groupSubItems(item.selectedSelections).map((group, sIdx) => {
                                                const variantText = group.item.selectedVariant?.label || group.item.variantLabel;
                                                const flavorText = group.item.selectedFlavor?.label || group.item.flavorLabel;
                                                return (
                                                    <tr key={`kot-sel-${sIdx}`} className="border-b border-black">
                                                        <td colSpan={2} style={getTypoStyle('kot', 'itemSubContent')} className="py-1 pl-3">
                                                            + {group.item.productTitle || group.item.title} (x{group.quantity})
                                                            {variantText && <span className="ml-1">- {variantText}</span>}
                                                            {flavorText && <span className="ml-1">/ {flavorText}</span>}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                            {/* [Bundled Sub-Items] */}
                                            {item.subItems && item.subItems.length > 0 && groupSubItems(item.subItems).map((group, sIdx) => (
                                                <tr key={`kot-bundled-${sIdx}`} className="border-b border-black">
                                                    <td colSpan={2} style={getTypoStyle('kot', 'itemSubContent')} className="py-1 pl-3 leading-none">
                                                        + {group.quantity > 1 ? `${group.quantity}x ` : ''}{group.item.title}
                                                    </td>
                                                </tr>
                                            ))}
                                        </React.Fragment>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {(kitchenInstructions || order.instructions) && receiptSettings?.showGeneralNotesOnKOT !== false && (
                        <div className="border-t border-black pt-2 mt-1 uppercase text-black">
                            <h3 style={getTypoStyle('kot', 'instructions')} className="font-black underline">MSG:</h3>
                            <p style={getTypoStyle('kot', 'instructions')} className="font-black leading-tight tracking-tight">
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

    if (preview) {
        return receiptContent;
    }

    return createPortal(receiptContent, document.body);
}
