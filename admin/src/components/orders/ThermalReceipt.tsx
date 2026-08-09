import {
    render,
    Printer,
    Text,
    Row,
    Line,
    Br,
    QRCode,
} from 'react-thermal-printer';

const groupSubItems = (items: any[]): { item: any; quantity: number; key: string }[] => {
    const groups: { item: any; quantity: number; key: string }[] = [];
    if (!items) return groups;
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

/**
 * Generates the ESC/POS binary data for a thermal receipt.
 */
export const generateThermalReceiptData = async (
    order: any,
    settings: any,
    receiptSettings: any,
    type: 'customer' | 'kot' = 'customer',
    branches: any[] = []
): Promise<Uint8Array> => {
    const isKOT = type === 'kot';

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

    const kotItems = isKOT ? getKOTItems() : [];

    const branch = (order.branchId && order.branchId !== 'all') 
        ? branches.find((b: any) => b.id === order.branchId)
        : null;

    const restaurantName = settings?.restaurantName || 'RESTAURANT';
    const branchName = branch?.name || '';
    const address = branch?.address || settings?.address || '';
    const phone = branch?.phone || settings?.phone || '';
    const phone2 = branch?.phone2 || settings?.phone2 || '';
    const displayPhone = phone2 ? `${phone} / ${phone2}` : phone;
    const addressLine = branchName ? `${branchName.toUpperCase()} : ${address}` : address;

    // Resolve Settings based on Order Type
    const orderType = order.deliveryMethod === 'kiosk' ? 'kiosk' : (order.deliveryMethod || 'default');
    const typeSettings = receiptSettings?.types?.[orderType] || receiptSettings?.types?.default || {};

    // Helper to resolve flag with proper fallback hierarchy
    const getFlag = (key: string, defaultValue: boolean = true) => {
        if (typeSettings[key] !== undefined) return typeSettings[key];
        if (receiptSettings?.[key] !== undefined) return receiptSettings[key];
        return defaultValue;
    };

    const design = typeSettings?.receiptDesign || receiptSettings?.receiptDesign || 'classic';

    // Resolved flags
    const showRestaurantInfo = getFlag('showRestaurantInfo');
    const showOrderNumber = getFlag('showOrderNumber');
    const showInvoiceNumber = getFlag('showInvoiceNumber');
    const showOrderInfo = getFlag('showOrderInfo');
    const showCustomerDetails = getFlag('showCustomerDetails');
    const showItems = getFlag('showItems');
    const showTotals = getFlag('showTotals');
    const showFooter = getFlag('showFooter');
    const showQRCode = getFlag('showQRCode');
    const showCashierName = getFlag('showCashierName');
    const showRiderName = getFlag('showRiderName');
    const showLedgerBalance = getFlag('showLedgerBalance', false);
    
    const isLedgerOrder = order.paymentMethod === 'ledger' || 
                          order.paymentStatus === 'ledger' || 
                          (order.paymentMethod === 'split' && order.paymentSplits?.ledger > 0);

    const footerMessage = typeSettings.footerMessage || receiptSettings?.showFooterMessage || receiptSettings?.footerMessage || receiptSettings?.common?.footerMessage || 'Thank you! Visit again.';
    const printerWidth = 46; // Hardcoded to 80mm (Approx 46-48 characters)

    // Receipt generation logic
    const receipt = (
        <Printer type="epson" width={printerWidth}>
            {design === 'modern' && !isKOT ? (
                // MODERN THERMAL DESIGN
                <>
                    {/* 1. Restaurant Branding */}
                    {showRestaurantInfo && (
                        <>
                            <Text align="center" size={{ width: 1, height: 1 }} bold>{restaurantName}</Text>
                            {addressLine && <Text align="center" size={{ width: 1, height: 1 }}>{addressLine}</Text>}
                            {displayPhone && <Text align="center" size={{ width: 1, height: 1 }}>{displayPhone}</Text>}
                            <Br />
                            <Line />
                        </>
                    )}

                    {/* 2. Order Number (Simplified - No lines) */}
                    {showOrderNumber && (
                        <>
                            <Br />
                            <Text align="center" size={{ width: 2, height: 2 }} bold>
                                #{order.orderNumber ? order.orderNumber.toString().padStart(3, '0') : '000'}
                            </Text>
                            <Br />
                            <Br />
                        </>
                    )}

                    {/* 3. Order Metadata */}
                    {showOrderInfo && (
                        <>
                            {(showOrderNumber || !showRestaurantInfo) && <Line />}
                            <Row left="DATE/TIME:" right={`${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`} />
                            <Row left="PAYMENT:" right={order.paymentMethod === 'split' ? 'SPLIT (MIXED)' : (order.paymentMethod || 'Cash').toUpperCase()} />
                            {order.paymentMethod === 'split' && order.paymentSplits && (
                                <>
                                    {order.paymentSplits.cash > 0 && <Row left="> Cash:" right={`${order.paymentSplits.cash}`} />}
                                    {order.paymentSplits.card > 0 && <Row left="> Card:" right={`${order.paymentSplits.card}`} />}
                                    {order.paymentSplits.ledger > 0 && <Row left="> Khata:" right={`${order.paymentSplits.ledger}`} />}
                                </>
                            )}
                            <Row left="TYPE:" right={order.deliveryMethod?.toUpperCase() || 'DEFAULT'} />
                            <Row left="RECEIPT:" right={order.orderNumber ? order.orderNumber.toString().split('-').pop()?.padStart(3, '0') : '000'} />
                            {showInvoiceNumber && order.invoiceNumber && (
                                <Row left="INVOICE NO:" right={order.invoiceNumber} />
                            )}
                            {showCashierName && (
                                <Row left="CASHIER:" right={(order.processedBy?.name || order.assignedByName || 'Counter').toUpperCase()} />
                            )}
                            {(showRiderName && order.riderName) && (
                                <Row left="RIDER:" right={order.riderName.toUpperCase()} />
                            )}
                            <Line />
                            <Br />
                        </>
                    )}

                    {/* 4. Customer Details */}
                    {showCustomerDetails && (
                        <>
                            <Text bold>{order.contactInfo?.fullName?.toUpperCase() || 'WALK-IN CUSTOMER'}</Text>
                            {order.contactInfo?.phoneNumber && <Text>{order.contactInfo.phoneNumber}</Text>}
                            {order.deliveryMethod === 'delivery' && order.shippingAddress && (
                                <Text>{order.shippingAddress.toUpperCase()}</Text>
                            )}
                            <Br />
                            <Line />
                            <Br />
                        </>
                    )}

                    {/* 5. Items */}
                    {showItems && (
                        <>
                            {order.items.map((item: any, idx: number) => (
                                <div key={idx}>
                                    <Text bold>{item.title.toUpperCase()}</Text>
                                    <Row
                                        left={`${item.quantity} x ${item.price.toFixed(0)}`}
                                        right={`${(item.price * item.quantity).toFixed(0)}`}
                                    />
                                    {item.selectedVariant && (
                                        <Text>  {'>'} {item.selectedVariant.label || item.selectedVariant.name}</Text>
                                    )}
                                     {item.category === 'deals' && item.items && item.items
                                         .filter((sub: any, idx: number) => {
                                             if (sub.selectionType === 'category' || sub.isFlavorDynamic) return false;
                                             return !item.selectedSelections?.some((sel: any) => sel && sel.itemIndex === idx);
                                         })
                                         .map((sub: any, sIdx: number) => (
                                             <Text key={sIdx}>  - {sub.quantity}x {sub.productTitle}</Text>
                                         ))
                                     }
                                    {item.category === 'deals' && item.selectedSelections && item.selectedSelections.length > 0 && 
                                        groupSubItems(item.selectedSelections).map((group: any, sIdx: number) => {
                                            const variantText = group.item.selectedVariant?.label || group.item.variantLabel;
                                            const flavorText = group.item.selectedFlavor?.label || group.item.flavorLabel;
                                            let label = `  - ${group.quantity}x ${group.item.productTitle || group.item.title}`;
                                            if (variantText) label += ` - ${variantText}`;
                                            if (flavorText) label += ` / ${flavorText}`;
                                            return <Text key={`sel-${sIdx}`}>{label}</Text>;
                                        })
                                    }
                                    {(item.notes || item.instructions) && receiptSettings?.showItemNotesOnReceipt !== false && (
                                        <Text>  * NOTE: {(item.notes || item.instructions).toUpperCase()}</Text>
                                    )}
                                    <Br />
                                </div>
                            ))}
                        </>
                    )}

                    {/* 6. Totals */}
                    {showTotals && (
                        <>
                            <Line />
                            <Br />
                            <Row left="SUBTOTAL" right={`${order.subtotal?.toFixed(0)}`} />
                            {order.discount > 0 && <Row left="DISCOUNT" right={`-${order.discount?.toFixed(0)}`} />}
                            {order.tax > 0 && <Row left="TAX" right={`${order.tax?.toFixed(0)}`} />}
                            {order.deliveryFee > 0 && <Row left="DELIVERY" right={`${order.deliveryFee?.toFixed(0)}`} />}
                            {order.packagingCharges > 0 && <Row left="SERVICE" right={`${order.packagingCharges?.toFixed(0)}`} />}
                            <Line />
                            <Row
                                left={<Text bold size={{ width: 1, height: 1 }}>TOTAL</Text>}
                                right={<Text bold size={{ width: 1, height: 1 }}>{`${order.total?.toFixed(0)}`}</Text>}
                            />
                            {showLedgerBalance && isLedgerOrder && order.customerLedgerBalance !== undefined && (
                                <Row left="REMAINING" right={`${order.customerLedgerBalance.toLocaleString()}`} />
                            )}
                            <Br />
                        </>
                    )}

                    {/* Instructions */}
                    {(order.deliveryInstructions || order.instructions) && receiptSettings?.showGeneralNotesOnReceipt !== false && (
                        <>
                            <Text bold>NOTES:</Text>
                            <Text>{order.deliveryInstructions || order.instructions}</Text>
                            <Br />
                        </>
                    )}

                    {/* Tax Compliance (FBR/PRA) */}
                    {order.taxRegistration && (
                        <>
                            <Line />
                            <Text align="center" bold>{order.taxRegistration.authority} COMPLIANT INVOICE</Text>
                            <Text align="center">POS ID: {order.taxRegistration.posId}</Text>
                            <Text align="center">IRN: {order.taxRegistration.irn}</Text>
                            {order.taxRegistration.qrData && (
                                <>
                                    <Br />
                                    <QRCode content={order.taxRegistration.qrData} align="center" />
                                    <Br />
                                </>
                            )}
                            <Line />
                            <Br />
                        </>
                    )}

                    {/* 7. QR Code */}
                    {showQRCode && (
                        <>
                            <Br />
                            <QRCode content={order.id} align="center" />
                            <Br />
                        </>
                    )}

                    {/* 8. Footer */}
                    {showFooter && (
                        <>
                            <Br />
                            <Text align="center">{footerMessage}</Text>
                        </>
                    )}
                </>
            ) : (
                // CLASSIC THERMAL DESIGN (ORIGINAL)
                <>
                    {/* Simple Header for KOT */}
                    {isKOT ? (
                        <>
                            <Row
                                left={<Text bold>{order.deliveryMethod?.toUpperCase()}</Text>}
                                right={<Text bold>{`#${order.orderNumber ? order.orderNumber.toString().padStart(3, '0') : order.id.slice(-6).toUpperCase()}`}</Text>}
                            />
                            <Br />
                        </>
                    ) : (
                        // Standard Receipt Header
                        <>
                            {(showRestaurantInfo) && (
                                <>
                                    <Text align="center" size={{ width: 2, height: 2 }} bold>
                                        {restaurantName}
                                    </Text>
                                    {addressLine && <Text align="center">{addressLine}</Text>}
                                    {displayPhone && <Text align="center">PH: {displayPhone}</Text>}
                                    <Br />
                                    <Line />
                                </>
                            )}
                            {showOrderNumber && (
                                 <>
                                     <Text align="center" size={{ width: 2, height: 2 }} bold>
                                         #{order.orderNumber ? order.orderNumber.toString().padStart(3, '0') : order.id.slice(-6).toUpperCase()}
                                     </Text>
                                     <Br />
                                     <Line />
                                 </>
                             )}
                        </>
                    )}

                    {/* Order Info */}
                    <Row
                        left={`DATE: ${new Date().toLocaleDateString()}`}
                        right={new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })}
                    />
                    {showInvoiceNumber && order.invoiceNumber && (
                        <Row left="INVOICE NO:" right={order.invoiceNumber} />
                    )}
                    {!isKOT && (
                        <>
                            <Row
                                left={`TYPE: ${order.deliveryMethod?.toUpperCase()}`}
                                right={order.tableNumber ? `TABLE: ${order.tableNumber}` : ''}
                            />
                            {showCashierName && (
                                <Row left="CASHIER:" right={(order.processedBy?.name || order.assignedByName || 'Counter').toUpperCase()} />
                            )}
                            {(showRiderName && order.riderName) && (
                                <Row left="RIDER:" right={order.riderName.toUpperCase()} />
                            )}
                        </>
                    )}
                    {isKOT && order.tableNumber && (
                        <Text bold>TABLE: {order.tableNumber}</Text>
                    )}

                    {!isKOT && (
                        <>
                            <Row
                                left="PAYMENT:"
                                right={order.paymentMethod === 'split' ? 'SPLIT (MIXED)' : (order.paymentStatus === 'paid' ? 'PAID/ONLINE' : (order.deliveryMethod === 'delivery' ? 'CASH ON DELIVERY' : 'UNPAID/CASH'))}
                            />
                            {order.paymentMethod === 'split' && order.paymentSplits && (
                                <>
                                    {order.paymentSplits.cash > 0 && <Row left="> Cash:" right={`${order.paymentSplits.cash}`} />}
                                    {order.paymentSplits.card > 0 && <Row left="> Card:" right={`${order.paymentSplits.card}`} />}
                                    {order.paymentSplits.ledger > 0 && <Row left="> Khata:" right={`${order.paymentSplits.ledger}`} />}
                                </>
                            )}
                        </>
                    )}

                    {/* Customer Details - Controlled by Settings */}
                    {(showCustomerDetails || isKOT) && (
                        <>
                            {order.contactInfo?.fullName && (
                                <Text bold={isKOT}>NAME: {order.contactInfo.fullName.toUpperCase()}</Text>
                            )}
                            {!isKOT && order.contactInfo?.phoneNumber && (
                                <Text>PHONE: {order.contactInfo.phoneNumber}</Text>
                            )}
                            {!isKOT && order.deliveryMethod === 'delivery' && order.shippingAddress && (
                                <Text>ADDRESS: {order.shippingAddress}</Text>
                            )}
                        </>
                    )}

                    <Line />

                    {/* Items */}
                    {isKOT ? (
                        <Row left={<Text bold>QTY ITEM DESCRIPTION</Text>} right="" />
                    ) : (
                        <Text bold>ITEMS & QTY</Text>
                    )}
                    <Line />

                    {(isKOT ? kotItems : order.items).map((item: any, idx: number) => {
                        const isAdded = item.changeType === 'added';
                        const isDeleted = item.changeType === 'deleted';
                        const isIncreased = item.changeType === 'increased';
                        const isDecreased = item.changeType === 'decreased';
                        
                        const kotPrintMode = receiptSettings?.kotPrintMode || 'consolidated';

                        let qtyStr = '';
                        if (isKOT) {
                            if (kotPrintMode === 'incremental') {
                                if (isAdded) qtyStr = `+${item.diffQty}`;
                                else if (isIncreased) qtyStr = `+${item.diffQty}`;
                                else if (isDecreased) qtyStr = `${item.diffQty}`;
                                else if (isDeleted) qtyStr = `${item.diffQty}`;
                            } else {
                                qtyStr = `${item.displayQty}`;
                            }
                        } else {
                            qtyStr = `${item.quantity}`;
                        }

                        let titleSuffix = '';
                        if (isKOT && order.editHistory && order.editHistory.length > 1) {
                            if (isAdded) titleSuffix = ' (ADDED)';
                            else if (isDeleted) titleSuffix = ' (DELETED)';
                            else if (isIncreased) titleSuffix = ` (+${item.diffQty})`;
                            else if (isDecreased) titleSuffix = ` (${item.diffQty})`;
                        }

                        const displayTitle = `${item.title.toUpperCase()}${titleSuffix}`;

                        return (
                            <div key={idx}>
                                {isKOT ? (
                                    <Row
                                        left={<Text bold>{`${qtyStr}  ${displayTitle}`}</Text>}
                                        right=""
                                    />
                                ) : (
                                    <Row
                                        left={`${qtyStr} x ${displayTitle}`}
                                        right={(item.price * item.quantity).toFixed(0)}
                                    />
                                )}

                                {/* Variant Details */}
                                {item.selectedVariant && (
                                    <Text>  - {item.selectedVariant.label || item.selectedVariant.name}</Text>
                                )}
                                {item.selectedFlavor && (
                                    <Text>  - {item.selectedFlavor.label || item.selectedFlavor.name}</Text>
                                )}

                                {/* Deal Contents Breakdown */}
                                {item.category === 'deals' && (
                                    <div className="pl-4">
                                        {item.items && item.items
                                            .filter((sub: any, idx: number) => {
                                                if (sub.selectionType === 'category' || sub.isFlavorDynamic) return false;
                                                return !item.selectedSelections?.some((sel: any) => sel && sel.itemIndex === idx);
                                            })
                                            .map((sub: any, sIdx: number) => (
                                                <Text key={sIdx}>  + {sub.quantity}x {sub.productTitle}</Text>
                                            ))
                                        }
                                        {item.selectedSelections && item.selectedSelections.length > 0 && 
                                            groupSubItems(item.selectedSelections).map((group: any, sIdx: number) => {
                                                const variantText = group.item.selectedVariant?.label || group.item.variantLabel;
                                                const flavorText = group.item.selectedFlavor?.label || group.item.flavorLabel;
                                                let label = `  + ${group.quantity}x ${group.item.productTitle || group.item.title}`;
                                                if (variantText) label += ` - ${variantText}`;
                                                if (flavorText) label += ` / ${flavorText}`;
                                                return <Text key={`sel-${sIdx}`}>{label}</Text>;
                                            })
                                        }
                                    </div>
                                )}

                                {/* Cooking/Special Notes */}
                                {(item.notes || item.instructions) && (isKOT ? receiptSettings?.showItemNotesOnKOT !== false : receiptSettings?.showItemNotesOnReceipt !== false) && (
                                    <Text bold> NOTE: {(item.notes || item.instructions).toUpperCase()} </Text>
                                )}

                                {!isKOT && <Br />}
                            </div>
                        );
                    })}

                    <Line />

                    {/* Kitchen Instructions */}
                    {(order.kitchenInstructions || order.instructions) && receiptSettings?.showGeneralNotesOnKOT !== false && (
                        <>
                            <Text bold> MSG: {String(order.kitchenInstructions || order.instructions).toUpperCase()} </Text>
                            <Line />
                        </>
                    )}

                    {/* Totals - Only for customer receipt */}
                    {!isKOT && (
                        <>
                            <Row left="SUBTOTAL" right={`${order.subtotal?.toFixed(0)}`} />
                            {order.discount > 0 && <Row left="DISCOUNT" right={`-${order.discount?.toFixed(0)}`} />}
                            {order.tax > 0 && <Row left={`TAX (${settings?.taxPercentage}%)`} right={`${order.tax?.toFixed(0)}`} />}
                            {order.deliveryFee > 0 && <Row left="DELIVERY" right={`${order.deliveryFee?.toFixed(0)}`} />}
                            <Line />
                            <Row
                                left={<Text bold>TOTAL</Text>}
                                right={<Text bold>{`${order.total?.toFixed(0)}`}</Text>}
                            />
                            {showLedgerBalance && isLedgerOrder && order.customerLedgerBalance !== undefined && (
                                <Row left="REMAINING" right={`${order.customerLedgerBalance.toLocaleString()}`} />
                            )}
                            <Line />
                            {showFooter ? <Text align="center">{footerMessage}</Text> : null}
                            <Br />
                        </>
                    )}

                    {/* Footer for KOT */}
                    {isKOT && (
                        <Text align="center">--- KOT END ---</Text>
                    )}
                </>
            )}

            <Br />
            <Br />
        </Printer>
    );

    return await render(receipt);
};
