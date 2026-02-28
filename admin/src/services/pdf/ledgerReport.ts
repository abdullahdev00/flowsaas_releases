import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format } from 'date-fns';

interface LedgerOrder {
    id: string;
    createdAt: any;
    orderNumber?: string;
    items: any[];
    total: number;
    paymentMethod?: string;
    settlement?: any;
}

interface Settlement {
    at: any;
    type: string;
    settledBy: {
        name: string;
    };
    amount: number;
}

interface LedgerConfig {
    brandName?: string;
    customer: {
        displayName: string;
        phoneNumber: string;
        ledgerBalance: number;
    };
    unpaidOrders: LedgerOrder[];
    settlements: Settlement[];
}

export const generateLedgerPDF = (config: LedgerConfig) => {
    const { customer, unpaidOrders, settlements, brandName = "TechDine Customer" } = config;
    const doc = new jsPDF();
    const primaryColor: [number, number, number] = [153, 101, 21]; // Professional Gold/Brown
    const accentColor: [number, number, number] = [255, 252, 230]; // Light Creamy Yellow

    // Header Background
    doc.setFillColor(accentColor[0], accentColor[1], accentColor[2]);
    doc.rect(0, 0, 210, 45, 'F');

    // Brand Name
    doc.setFontSize(28);
    doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
    doc.setFont('helvetica', 'bold');
    doc.text(brandName, 105, 20, { align: 'center' });

    doc.setFontSize(14);
    doc.setTextColor(80, 70, 40); // Darker brownish gold for subtitle
    doc.text("KHATA STATEMENT", 105, 32, { align: 'center' });

    // Customer Info Section
    doc.setFontSize(10);
    doc.setTextColor(0, 0, 0); // Content stays black
    doc.setFont('helvetica', 'bold');
    doc.text(`Customer: ${customer.displayName}`, 15, 55);
    doc.setFont('helvetica', 'normal');
    doc.text(`Phone: ${customer.phoneNumber || 'N/A'}`, 15, 61);
    doc.text(`Date Generated: ${format(new Date(), 'dd MMM yyyy, hh:mm a')}`, 15, 67);

    // Outstanding Balance
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
    doc.text(`${customer.ledgerBalance?.toLocaleString()}`, 195, 67, { align: 'right' });
    doc.setFontSize(8);
    doc.text("TOTAL OUTSTANDING", 195, 60, { align: 'right' });
    doc.setTextColor(0, 0, 0);

    let currentY = 80;

    // Unpaid Orders Table
    if (unpaidOrders.length > 0) {
        doc.setFontSize(11);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
        doc.text("PENDING TRANSACTIONS", 15, currentY);
        doc.setTextColor(0, 0, 0);

        const tableData = unpaidOrders.map(o => {
            const amount = o.paymentMethod === 'split' ? (o.settlement?.ledger || 0) : (o.total || 0);
            return [
                o.createdAt ? format(o.createdAt.toDate ? o.createdAt.toDate() : new Date(o.createdAt.seconds * 1000), 'dd/MM/yyyy') : 'N/A',
                o.orderNumber || o.id.slice(-6).toUpperCase(),
                (o.items?.map((i: any) => `${i.quantity}x ${i.title}`).join(', ') || '').slice(0, 60),
                amount.toLocaleString()
            ];
        });

        autoTable(doc, {
            startY: currentY + 5,
            head: [['Date', 'Order #', 'Items', 'Amount']],
            body: tableData,
            theme: 'striped',
            headStyles: {
                fillColor: primaryColor,
                textColor: [255, 255, 255],
                fontStyle: 'bold'
            },
            styles: {
                textColor: [0, 0, 0],
                fontSize: 9
            },
            alternateRowStyles: {
                fillColor: [255, 254, 245] // Very light yellow for stripes
            },
            didDrawPage: (data) => {
                currentY = data.cursor?.y || currentY;
            }
        });

        currentY = (doc as any).lastAutoTable.finalY + 15;
    }

    // Recent Settlements Table
    if (settlements.length > 0) {
        if (currentY > 240) {
            doc.addPage();
            currentY = 20;
        }

        doc.setFontSize(11);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
        doc.text("SETTLEMENT HISTORY", 15, currentY);
        doc.setTextColor(0, 0, 0);

        const settleData = settlements.slice(0, 20).map(s => {
            let managedBy = s.settledBy?.name || 'Staff';
            if (managedBy.includes('@')) {
                managedBy = managedBy.split('@')[0].toUpperCase();
            }

            return [
                s.at ? format(s.at.toDate ? s.at.toDate() : new Date(s.at.seconds * 1000), 'dd/MM/yyyy') : 'N/A',
                s.type === 'order_settlement' ? 'Invoice Payment' : 'Internal Payment',
                managedBy,
                s.amount.toLocaleString()
            ];
        });

        autoTable(doc, {
            startY: currentY + 5,
            head: [['Date', 'Description', 'Managed By', 'Settled']],
            body: settleData,
            theme: 'grid',
            headStyles: {
                fillColor: [100, 90, 70], // Brownish gray for history
                textColor: [255, 255, 255]
            },
            styles: {
                textColor: [0, 0, 0],
                fontSize: 9
            }
        });
    }

    // Footer
    const pageCount = (doc as any).internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);

        // techdine branding
        doc.setFontSize(9);
        doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]); // Match Gold/Yellow
        doc.setFont('helvetica', 'bold');
        doc.text("Generated by TechDine System", 105, doc.internal.pageSize.height - 15, { align: 'center' });

        doc.setFontSize(7);
        doc.setTextColor(150, 150, 150);
        doc.setFont('helvetica', 'normal');
        doc.text("This is an electronically generated statement. No signature required.", 105, doc.internal.pageSize.height - 10, { align: 'center' });
        doc.text(`Page ${i} of ${pageCount}`, 195, doc.internal.pageSize.height - 10, { align: 'right' });
    }

    return doc;
};
