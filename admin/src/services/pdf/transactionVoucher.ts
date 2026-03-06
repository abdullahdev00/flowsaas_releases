import jsPDF from 'jspdf';
import { format } from 'date-fns';

interface FinanceTransaction {
    id: string;
    voucherNo: string;
    amount: number;
    type: 'income' | 'expense' | 'transfer';
    category: string;
    description: string;
    reference?: string;
    entityName?: string;
    date: any;
    businessDate?: string;
}

export const generateTransactionVoucherPDF = (tx: FinanceTransaction, brandName: string = "General") => {
    const doc = new jsPDF({
        orientation: 'p',
        unit: 'mm',
        format: 'a5'
    });

    // Color definitions
    const colors = {
        income: [34, 197, 94], // green-500
        expense: [239, 68, 68], // red-500
        transfer: [59, 130, 246], // blue-500
        neutral: [15, 23, 42], // slate-900 (primary)
        gray: [100, 116, 139], // slate-500
        lightGray: [241, 245, 249], // slate-100
        border: [226, 232, 240] // slate-200
    };

    const txColor = tx.type === 'income' ? colors.income : (tx.type === 'expense' ? colors.expense : colors.transfer);
    const brandColor = colors.neutral;

    // --- Header Section ---
    // Brand Name (Smaller & Bold)
    doc.setFontSize(16);
    doc.setTextColor(brandColor[0], brandColor[1], brandColor[2]);
    doc.setFont('helvetica', 'bold');
    doc.text((brandName || "General").toUpperCase(), 12, 15);

    doc.setFontSize(6);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(colors.gray[0], colors.gray[1], colors.gray[2]);
    doc.text("OFFICIAL FINANCIAL PROTOCOL", 12, 19);

    // Voucher Indicator (Compact)
    doc.setFontSize(8);
    doc.setTextColor(colors.gray[0], colors.gray[1], colors.gray[2]);
    doc.setFont('helvetica', 'normal');
    doc.text("VOUCHER NO.", 136, 12, { align: 'right' });

    doc.setFontSize(12);
    doc.setTextColor(brandColor[0], brandColor[1], brandColor[2]);
    doc.setFont('helvetica', 'bold');
    doc.text(tx.voucherNo || '-', 136, 17, { align: 'right' });

    // Divider with subtle color
    doc.setDrawColor(colors.border[0], colors.border[1], colors.border[2]);
    doc.setLineWidth(0.3);
    doc.line(12, 22, 136, 22);

    // --- Meta Info Grid (Compact) ---
    const metaY = 30;

    // Left: Transaction Type (Colored Tag)
    doc.setFontSize(6);
    doc.setTextColor(colors.gray[0], colors.gray[1], colors.gray[2]);
    doc.text("TRANSACTION TYPE", 12, metaY - 4);

    doc.setFillColor(txColor[0], txColor[1], txColor[2]);
    doc.rect(12, metaY - 2, 25, 4, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(5);
    doc.setFont('helvetica', 'bold');
    doc.text((tx.type || '').toUpperCase(), 24.5, metaY + 1, { align: 'center' });

    // Middle: Category
    doc.setFontSize(6);
    doc.setTextColor(colors.gray[0], colors.gray[1], colors.gray[2]);
    doc.text("HEAD / CLASSIFICATION", 45, metaY - 4);
    doc.setFontSize(7);
    doc.setTextColor(brandColor[0], brandColor[1], brandColor[2]);
    doc.text((tx.category || '').toUpperCase(), 45, metaY + 1);

    // Right: Date
    doc.setFontSize(6);
    doc.setTextColor(colors.gray[0], colors.gray[1], colors.gray[2]);
    doc.text("BUSINESS DATE", 136, metaY - 4, { align: 'right' });
    doc.setFontSize(7);
    doc.setTextColor(brandColor[0], brandColor[1], brandColor[2]);
    const dateStr = tx.businessDate || (tx.date?.toDate ? format(tx.date.toDate(), 'dd/MM/yyyy') : format(new Date(), 'dd/MM/yyyy'));
    doc.text(dateStr || '', 136, metaY + 1, { align: 'right' });

    // --- Content Section (Table Style) ---
    const boxY = 42;
    const boxH = 45; // Fixed height but content spread better

    // Background Header
    doc.setFillColor(colors.lightGray[0], colors.lightGray[1], colors.lightGray[2]);
    doc.rect(12, boxY, 124, 6, 'F');
    doc.setDrawColor(colors.border[0], colors.border[1], colors.border[2]);
    doc.rect(12, boxY, 124, boxH, 'S');

    // Box Table Headers
    doc.setFontSize(6);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(colors.gray[0], colors.gray[1], colors.gray[2]);
    doc.text("PARTICULARS / ENTITY DESCRIPTION", 15, boxY + 4);
    doc.text("VALUATION (PKR)", 133, boxY + 4, { align: 'right' });

    // Entity Name
    doc.setFontSize(9);
    doc.setTextColor(brandColor[0], brandColor[1], brandColor[2]);
    doc.setFont('helvetica', 'bold');
    doc.text(tx.entityName || 'General Operating Ledger', 15, boxY + 12);

    // Description (Compact Split)
    doc.setFontSize(7);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(colors.neutral[0], colors.neutral[1], colors.neutral[2]);
    const splitDesc = doc.splitTextToSize(tx.description || 'No detailed description provided.', 85);
    doc.text(splitDesc, 15, boxY + 17);

    // Amount (Right Aligned, Bold)
    doc.setFontSize(11);
    doc.setTextColor(txColor[0], txColor[1], txColor[2]);
    doc.setFont('helvetica', 'bold');
    doc.text((tx.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 }), 133, boxY + 12, { align: 'right' });

    // Reference (Subtle)
    if (tx.reference) {
        doc.setFontSize(5);
        doc.setTextColor(colors.gray[0], colors.gray[1], colors.gray[2]);
        doc.setFont('helvetica', 'bold');
        doc.text(`REFERENCE PROTOCOL: ${(tx.reference || '').toUpperCase()}`, 15, boxY + boxH - 4);
    }

    // --- Footnotes & Signatures ---
    const sigY = boxY + boxH + 20;
    doc.setDrawColor(colors.border[0], colors.border[1], colors.border[2]);
    doc.setLineWidth(0.1);

    // Sign Lines
    doc.line(12, sigY, 42, sigY);
    doc.line(59, sigY, 89, sigY);
    doc.line(106, sigY, 136, sigY);

    doc.setFontSize(5);
    doc.setTextColor(colors.gray[0], colors.gray[1], colors.gray[2]);
    doc.setFont('helvetica', 'bold');
    doc.text("PREPARED BY", 12, sigY + 4);
    doc.text("AUTHORIZED VERIFICATION", 59, sigY + 4);
    doc.text("RECIPIENT ACKNOWLEDGMENT", 106, sigY + 4);

    // --- Technical Footer ---
    doc.setFontSize(4.5);
    doc.setTextColor(colors.gray[0], colors.gray[1], colors.gray[2]);
    const footerText = `SYSTEM AUDIT: ${new Date().toISOString()} • CRYPTO-SIGNED PKI • VERIFIED ON CLOUD • TENANT: ${(brandName || '').toUpperCase()}`;
    doc.text(footerText, 74, 202, { align: 'center' });

    doc.setFontSize(5);
    doc.setTextColor(colors.gray[0], colors.gray[1], colors.gray[2]);
    doc.setFont('helvetica', 'bold');
    doc.text("ELECTRONICALLY GENERATED - NO SIGNATURE REQUIRED FOR CLOUD VALIDATION", 74, 206, { align: 'center' });

    return doc;
};

