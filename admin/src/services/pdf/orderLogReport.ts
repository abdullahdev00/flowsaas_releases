import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format } from 'date-fns';

interface OrderItem {
    id: string;
    title: string;
    quantity: number;
    price: number;
    costPrice?: number;
    selectedVariant?: {
        id: string;
        costPrice?: number;
    };
    tax?: number;
}

interface Order {
    id: string;
    orderNumber?: number | string;
    deliveryMethod: string;
    status: string;
    paymentStatus?: string;
    total: number;
    tax?: number;
    deliveryFee?: number;
    packagingCharges?: number;
    createdAt: any;
    contactInfo?: {
        fullName?: string;
        phoneNumber?: string;
    };
    items: OrderItem[];
}

interface ExportConfig {
    restaurantName: string;
    primaryColor: string;
    filterMethod: string;
    filterStatus: string;
    timeRange: string;
}

export const generateOrderLogPDF = (orders: Order[], config: ExportConfig) => {
    const doc = new jsPDF('l', 'mm', 'a4'); // Landscape A4
    const { restaurantName, primaryColor, filterMethod, filterStatus, timeRange } = config;

    const hexToRgb = (hex: string): [number, number, number] => {
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        return [r, g, b];
    };

    const brandColor = hexToRgb(primaryColor || '#D4AF37');

    // Header
    doc.setFontSize(22);
    doc.setTextColor(20, 20, 20);
    doc.text('ORDER TRANSACTION LOG', 14, 20);

    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(restaurantName || 'Point of Sale System', 14, 27);
    doc.text(`Range: ${timeRange} | Method: ${filterMethod} | Status: ${filterStatus}`, 14, 33);
    doc.text(`Generated: ${format(new Date(), 'dd MMM yyyy, hh:mm a')}`, 14, 38);

    const tableBody = orders.map(order => {
        const orderNum = order.orderNumber ? order.orderNumber.toString().padStart(3, '0') : order.id.slice(-6).toUpperCase();
        const customer = order.contactInfo?.fullName || 'Guest';
        const method = order.deliveryMethod?.toUpperCase();
        const status = order.status?.toUpperCase();
        const payment = order.paymentStatus === 'partial_ledger' ? 'PARTIAL' : (order.paymentStatus || 'unpaid').toUpperCase();
        const amount = order.total || 0;

        // Calculate Profit
        const totalTax = order.tax || 0;
        const totalDelivery = order.deliveryFee || 0;
        const totalPackaging = order.packagingCharges || 0;
        const netAmount = amount - (totalTax + totalDelivery + totalPackaging);

        let totalCost = 0;
        order.items?.forEach(item => {
            const cp = item.costPrice || item.selectedVariant?.costPrice || 0;
            totalCost += cp * (item.quantity || 1);
        });

        const profit = netAmount - totalCost;
        const getFormattedDate = (val: any) => {
            if (!val) return 'N/A';
            try {
                // Firebase Timestamp
                if (val.seconds) return format(new Date(val.seconds * 1000), 'dd/MM HH:mm');
                // ISO String or Date object
                return format(new Date(val), 'dd/MM HH:mm');
            } catch (e) {
                return 'N/A';
            }
        };

        const date = getFormattedDate(order.createdAt);

        return [
            `#${orderNum}`,
            date,
            customer,
            method,
            payment,
            status,
            amount.toLocaleString(),
            profit.toLocaleString()
        ];
    });

    autoTable(doc, {
        startY: 45,
        head: [['Order #', 'Date/Time', 'Customer', 'Method', 'Payment', 'Status', 'Total (PKR)', 'Profit (PKR)']],
        body: tableBody,
        theme: 'grid',
        headStyles: {
            fillColor: brandColor,
            textColor: [255, 255, 255],
            fontStyle: 'bold'
        },
        styles: { fontSize: 8, font: 'helvetica' },
        columnStyles: {
            6: { halign: 'right' },
            7: { halign: 'right' }
        },
        didDrawPage: (data) => {
            // Footer
            const pageCount = (doc as any).internal.getNumberOfPages();
            doc.setFontSize(8);
            doc.text(
                `Page ${data.pageNumber} of ${pageCount}`,
                doc.internal.pageSize.width / 2,
                doc.internal.pageSize.height - 10,
                { align: 'center' }
            );
        }
    });

    const fileName = `${(restaurantName || 'POS').replace(/\s+/g, '-')}-Orders-${format(new Date(), 'yyyy-MM-dd')}.pdf`;
    doc.save(fileName);
};
