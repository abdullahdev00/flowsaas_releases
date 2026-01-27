import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format } from 'date-fns';

interface CashSettlement {
    staffName: string;
    amount: number;
    settledAt: any;
    settledBy: {
        name: string;
    };
}

interface ExportConfig {
    restaurantName: string;
    primaryColor: string;
    filter: string;
}

export const generateCashTracePDF = (settlements: CashSettlement[], config: ExportConfig) => {
    const doc = new jsPDF();
    const { restaurantName, primaryColor, filter } = config;

    // Convert hex to RGB for jspdf-autotable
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
    doc.text('CASH TRACE REPORT', 14, 25);

    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(restaurantName || 'Point of Sale System', 14, 32);
    doc.text(`Period: ${filter.toUpperCase()}`, 14, 38);
    doc.text(`Generated: ${format(new Date(), 'dd MMM yyyy, hh:mm a')}`, 14, 43);

    const tableBody = settlements.map(s => [
        s.staffName || 'Unknown',
        (Number(s.amount) || 0).toLocaleString(),
        s.settledAt ? (typeof s.settledAt.toDate === 'function' ? format(s.settledAt.toDate(), 'dd MMM yyyy, hh:mm a') : 'Now') : 'Now',
        s.settledBy?.name || 'Admin',
        '' // Notes column
    ]);

    autoTable(doc, {
        startY: 50,
        head: [['Staff Member', 'Amount (PKR)', 'Date & Time', 'Settled By', 'Notes / Sig.']],
        body: tableBody,
        theme: 'grid',
        headStyles: {
            fillColor: brandColor,
            textColor: [255, 255, 255],
            fontStyle: 'bold'
        },
        styles: { fontSize: 7, font: 'helvetica' },
        columnStyles: {
            1: { halign: 'right' },
            4: { cellWidth: 30 }
        }
    });

    // Footer
    const pageCount = (doc as any).internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.text(`Page ${i} of ${pageCount}`, doc.internal.pageSize.width / 2, doc.internal.pageSize.height - 10, { align: 'center' });
    }

    doc.save(`${(restaurantName || 'POS').replace(/\s+/g, '-')}-Cash-Trace-${filter}-${format(new Date(), 'yyyy-MM-dd')}.pdf`);
};

export const generatePendingCashPDF = (staffList: any[], config: ExportConfig) => {
    const doc = new jsPDF();
    const { restaurantName, primaryColor } = config;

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
    doc.text('PENDING CASH REPORT', 14, 25);

    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(restaurantName || 'Point of Sale System', 14, 32);
    doc.text(`Status: OUTSTANDING BALANCES`, 14, 38);
    doc.text(`As of: ${format(new Date(), 'dd MMM yyyy, hh:mm a')}`, 14, 43);

    const tableBody = staffList
        .filter(s => (Number(s.walletBalance) || 0) > 0)
        .map(s => [
            s.displayName || s.name || 'Unknown',
            s.role || 'Staff',
            (Number(s.settledToday) || 0).toLocaleString(),
            (Number(s.walletBalance) || 0).toLocaleString(),
            '' // Notes column
        ]);

    autoTable(doc, {
        startY: 50,
        head: [['Staff Member', 'Role', 'Settled Today', 'Net Pending (PKR)', 'Receiver Sig / Notes']],
        body: tableBody,
        theme: 'grid',
        headStyles: {
            fillColor: brandColor,
            textColor: [255, 255, 255],
            fontStyle: 'bold'
        },
        styles: { fontSize: 8, font: 'helvetica' },
        columnStyles: {
            2: { halign: 'right' },
            3: { halign: 'right' },
            4: { cellWidth: 40 }
        }
    });

    // Footer
    const pageCount = (doc as any).internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.text(`Page ${i} of ${pageCount}`, doc.internal.pageSize.width / 2, doc.internal.pageSize.height - 10, { align: 'center' });
    }

    doc.save(`${(restaurantName || 'POS').replace(/\s+/g, '-')}-Pending-Cash-${format(new Date(), 'yyyy-MM-dd')}.pdf`);
};
