import {
    render,
    Printer,
    Text,
    Row,
    Line,
    Br,
    QRCode,
} from 'react-thermal-printer';

/**
 * Generates the ESC/POS binary data for a thermal receipt.
 */
export const generateThermalReceiptData = async (
    order: any,
    settings: any,
    receiptSettings: any,
    type: 'customer' | 'kot' = 'customer'
): Promise<Uint8Array> => {
    const isKOT = type === 'kot';
    const restaurantName = settings?.restaurantName || 'HAFIZ SONS';

    // Resolve Settings based on Order Type
    const orderType = order.deliveryMethod === 'kiosk' ? 'kiosk' : (order.deliveryMethod || 'default');
    const typeSettings = receiptSettings?.types?.[orderType] || receiptSettings?.types?.default || {};

    // Backward compatibility or fallback to global flags if types not found
    const showRestaurantInfo = typeSettings.showRestaurantInfo ?? receiptSettings?.showRestaurantInfo ?? true;
    const showOrderNumber = typeSettings.showOrderNumber ?? receiptSettings?.showOrderNumber ?? true;
    const showCustomerDetails = typeSettings.showCustomerDetails ?? receiptSettings?.showCustomerDetails ?? true;
    const showFooter = typeSettings.showFooter ?? receiptSettings?.showFooter ?? true;
    const showQRCode = typeSettings.showQRCode ?? receiptSettings?.showQRCode ?? true;
    const footerMessage = typeSettings.footerMessage || receiptSettings?.common?.footerMessage || receiptSettings?.footerMessage || 'Thank you! Visit again.';
    const printerWidth = receiptSettings?.printWidth === '58mm' ? 32 : 46;

    // Receipt generation logic
    const receipt = (
        <Printer type="epson" width={printerWidth}>
            {/* Header - Controlled by Settings */}
            {(showRestaurantInfo || isKOT) && (
                <>
                    <Text align="center" size={{ width: 2, height: 2 }} bold>
                        {isKOT ? '*** K.O.T ***' : restaurantName}
                    </Text>

                    {!isKOT && settings?.address && (
                        <Text align="center">
                            {settings.address}
                        </Text>
                    )}

                    {!isKOT && settings?.phone && (
                        <Text align="center">
                            PH: {settings.phone}
                        </Text>
                    )}
                    <Br />
                    <Line />
                </>
            )}

            {/* Large Order Number Block - Controlled by Settings */}
            {showOrderNumber && (
                <>
                    <Text align="center" size={{ width: 2, height: 2 }} bold>
                        #{order.orderNumber ? order.orderNumber.toString().padStart(3, '0') : order.id.slice(-6).toUpperCase()}
                    </Text>
                    <Br />
                </>
            )}

            {/* Order Info */}
            <Row
                left={`DATE: ${new Date().toLocaleDateString()}`}
                right={new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })}
            />
            {settings?.fbrSettings?.enabled && (
                <>
                    <Row left="NTN:" right={settings.fbrSettings.ntn} />
                    <Row left="STRN:" right={settings.fbrSettings.strn} />
                </>
            )}
            <Row
                left={`TYPE: ${order.deliveryMethod?.toUpperCase()}`}
                right={order.tableNumber ? `TABLE: ${order.tableNumber}` : ''}
            />
            {!isKOT && (
                <Row
                    left="PAYMENT:"
                    right={order.paymentStatus === 'paid' ? 'PAID/ONLINE' : (order.deliveryMethod === 'delivery' ? 'CASH ON DELIVERY' : 'UNPAID/CASH')}
                />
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
                    {!isKOT && order.deliveryMethod === 'delivery' && order.deliveryInstructions && (
                        <Text>INSTR: {order.deliveryInstructions}</Text>
                    )}
                </>
            )}

            <Line />

            {/* Items */}
            <Text bold size={isKOT ? { width: 1, height: 2 } : undefined}>
                ITEMS & QTY
            </Text>
            <Line />

            {order.items.map((item: any, idx: number) => (
                <div key={idx}>
                    <Row
                        left={`${item.quantity} x ${item.title.toUpperCase()}`}
                        right={isKOT ? '' : (item.price * item.quantity).toFixed(0)}
                    />

                    {/* Variant Details */}
                    {item.selectedVariant && (
                        <Text>  {'>'} {item.selectedVariant.label || item.selectedVariant.name}</Text>
                    )}

                    {/* Deal Contents Breakdown - CRITICAL for Kitchen */}
                    {item.category === 'deals' && item.items && (
                        <div className="pl-4">
                            {item.items.map((sub: any, sIdx: number) => (
                                <Text key={sIdx}>  - {sub.quantity}x {sub.productTitle} {sub.variantLabel ? `(${sub.variantLabel})` : ''}</Text>
                            ))}
                        </div>
                    )}

                    {/* Cooking/Special Notes */}
                    {item.notes && (
                        <Text bold>  NOTE: {item.notes}</Text>
                    )}

                    <Br />
                </div>
            ))}

            <Line />

            {/* Kitchen Instructions for the whole order */}
            {(order.kitchenInstructions || order.instructions) && (
                <>
                    <Text bold>KITCHEN MSG:</Text>
                    <Text>{order.kitchenInstructions || order.instructions}</Text>
                    <Line />
                </>
            )}

            {/* Totals - Only for customer receipt */}
            {!isKOT && (
                <>
                    <Row left="SUBTOTAL" right={`Rs. ${order.subtotal?.toFixed(0)}`} />
                    {order.discount > 0 && <Row left="DISCOUNT" right={`-Rs. ${order.discount?.toFixed(0)}`} />}
                    {order.tax > 0 && <Row left={`TAX (${settings?.taxPercentage}%)`} right={`Rs. ${order.tax?.toFixed(0)}`} />}
                    {order.deliveryFee > 0 && <Row left="DELIVERY" right={`Rs. ${order.deliveryFee?.toFixed(0)}`} />}
                    {order.packagingCharges > 0 && <Row left="PACKAGING" right={`Rs. ${order.packagingCharges?.toFixed(0)}`} />}
                    <Line />
                    <Row
                        left={<Text bold>TOTAL</Text>}
                        right={<Text bold>{`Rs. ${order.total?.toFixed(0)}`}</Text>}
                    />
                    <Line />

                    {/* FBR Compliance Section */}
                    {order.fbr_invoice_number && (
                        <>
                            <Br />
                            <Text align="center" bold>*** FBR FISCAL INVOICE ***</Text>
                            <Row left="FBR INVOICE:" right={order.fbr_invoice_number} />
                            <Row left="POS ID:" right={settings?.fbrSettings?.posId || 'N/A'} />
                            {order.fbr_qr_data && (
                                <>
                                    <Br />
                                    <QRCode content={order.fbr_qr_data} align="center" />
                                    <Br />
                                </>
                            )}
                            <Text align="center" size={{ width: 1, height: 1 }}>Verify at FBR Tax Asaan App</Text>
                            <Line />
                        </>
                    )}


                    {showQRCode && !order.fbr_invoice_number && (
                        <>
                            <Br />
                            <QRCode content={order.id} align="center" />
                            <Br />
                        </>
                    )}

                    {showFooter ? (
                        <Text align="center">{footerMessage}</Text>
                    ) : null}
                    <Br />
                </>
            )}

            {/* Footer for KOT */}
            {isKOT && (
                <>
                    <Text align="center" bold size={{ width: 1, height: 2 }}>* END OF KOT *</Text>
                </>
            )}

            <Br />
            <Br />
        </Printer>
    );

    return await render(receipt);
};
