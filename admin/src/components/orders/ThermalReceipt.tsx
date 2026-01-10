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
    type: 'customer' | 'kot' = 'customer'
): Promise<Uint8Array> => {
    const isKOT = type === 'kot';
    const restaurantName = settings?.restaurantName || 'HAFIZ SONS';

    // Receipt generation logic
    const receipt = (
        <Printer type="epson" width={42}>
            {/* Header */}
            <Text align="center" size={{ width: 2, height: 2 }} bold>
                {isKOT ? '*** K.O.T ***' : restaurantName}
            </Text>

            {!isKOT && settings?.address && (
                <Text align="center">
                    {settings.address}
                </Text>
            )}

            <Br />
            <Line />

            {/* Order Info */}
            <Row
                left={`ID: #${order.orderNumber || order.id.slice(-6).toUpperCase()}`}
                right={new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })}
            />
            <Row
                left={`TYPE: ${order.deliveryMethod?.toUpperCase()}`}
                right={order.tableNumber ? `TABLE: ${order.tableNumber}` : ''}
            />

            {/* Customer Details for Delivery/Customer Slip */}
            {order.contactInfo?.fullName && (
                <Text bold={isKOT}>NAME: {order.contactInfo.fullName.toUpperCase()}</Text>
            )}

            {!isKOT && order.contactInfo?.phoneNumber && (
                <Text>PHONE: {order.contactInfo.phoneNumber}</Text>
            )}

            {/* Address ONLY for Delivery and NOT for KOT to save space, but KOT might need it for rider tagging */}
            {!isKOT && order.deliveryMethod === 'delivery' && order.shippingAddress && (
                <Text>ADDR: {order.shippingAddress}</Text>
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
                    <Text align="right" size={{ width: 1, height: 1 }} bold>
                        TOTAL: Rs. {order.total?.toFixed(0)}
                    </Text>
                    <Line />

                    {/* Payment Status */}
                    <Br />
                    <Text align="center" bold>
                        PAYMENT: {(order.paymentStatus === 'paid') ? 'PAID / ONLINE' : 'CASH ON DELIVERY'}
                    </Text>
                    <Br />

                    <Text align="center">Thank you! Visit again.</Text>
                    <QRCode align="center" content={`order-${order.id}`} />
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
