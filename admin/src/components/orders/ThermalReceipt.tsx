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
                {isKOT ? 'KITCHEN ORDER' : restaurantName}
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
                left={`Order: #${order.orderNumber || '000'}`}
                right={new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            />
            <Row
                left={`Type: ${order.deliveryMethod?.toUpperCase()}`}
                right={order.tableNumber ? `Table: ${order.tableNumber}` : ''}
            />
            {order.contactInfo?.fullName && (
                <Text>Customer: {order.contactInfo.fullName}</Text>
            )}

            <Line />

            {/* Items */}
            <Text bold>ITEMS QTY / PRICE</Text>
            <Line />

            {order.items.map((item: any, idx: number) => (
                <div key={idx}>
                    <Row
                        left={item.title}
                        right={`${item.quantity} x ${item.price}`}
                    />
                    {item.selectedVariant && (
                        <Text>- {item.selectedVariant.label || item.selectedVariant.name}</Text>
                    )}
                    {item.notes && (
                        <Text>Note: {item.notes}</Text>
                    )}
                </div>
            ))}

            <Line />

            {/* Totals - Only for customer receipt */}
            {!isKOT && (
                <>
                    <Row left="Subtotal" right={`Rs. ${order.subtotal}`} />
                    {order.tax > 0 && <Row left={`Tax (${settings?.taxPercentage}%)`} right={`Rs. ${order.tax}`} />}
                    {order.deliveryFee > 0 && <Row left="Delivery" right={`Rs. ${order.deliveryFee}`} />}
                    {order.packagingCharges > 0 && <Row left="Packaging" right={`Rs. ${order.packagingCharges}`} />}
                    <Line />
                    <Row
                        left="TOTAL"
                        right={`Rs. ${order.total}`}
                    />
                    <Line />
                    <Br />
                    <Text align="center">Thank you for your visit!</Text>
                    <Br />
                    <QRCode align="center" content={`order-${order.id}`} />
                </>
            )}

            {/* Footer for KOT */}
            {isKOT && (
                <>
                    <Br />
                    <Text align="center" bold size={{ width: 1, height: 2 }}>*** KOT ***</Text>
                    <Br />
                </>
            )}

            <Br />
            <Br />
        </Printer>
    );

    return await render(receipt);
};
