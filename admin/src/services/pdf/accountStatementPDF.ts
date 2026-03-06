import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format } from 'date-fns';
import type { FinanceAccount, FinanceTransaction } from '../../types/finance';

interface AccountStatementConfig {
    account: FinanceAccount;
    transactions: FinanceTransaction[];
    brandName?: string;
}

export const generateAccountStatementPDF = (config: AccountStatementConfig) => {
    const { account, transactions, brandName = "Restaurant Name" } = config;
    const doc = new jsPDF();

    // Design Tokens - Refined & Professional
    const colors = {
        primary: [15, 23, 42] as [number, number, number],      // Slate 900
        secondary: [100, 116, 139] as [number, number, number], // Slate 500
        accent: [191, 155, 48] as [number, number, number],     // Brand Gold
        success: [21, 128, 61] as [number, number, number],     // Dark Green
        danger: [185, 28, 28] as [number, number, number],      // Dark Red
        border: [226, 232, 240] as [number, number, number]     // Slate 200
    };

    // 1. Compact Minimal Header
    doc.setFillColor(colors.primary[0], colors.primary[1], colors.primary[2]);
    doc.rect(0, 0, 210, 30, 'F'); // Smaller header (30mm)

    // Brand / Restaurant Name
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text((brandName || "Restaurant").toUpperCase(), 15, 18);

    // Sub-title
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(colors.accent[0], colors.accent[1], colors.accent[2]);
    doc.text("ACCOUNT STATEMENT — SYSTEM PROTOCOL LOG", 15, 24);

    // Generation Details
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(7);
    const dateStr = format(new Date(), 'dd MMM yyyy, hh:mm a');
    doc.text(`DATE GENERATED: ${(dateStr || '').toUpperCase()}`, 195, 18, { align: 'right' });

    // 2. Account Information Block (Slim)
    doc.setTextColor(colors.primary[0], colors.primary[1], colors.primary[2]);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text((account.name || 'Account').toUpperCase(), 15, 45);

    doc.setFontSize(7);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(colors.secondary[0], colors.secondary[1], colors.secondary[2]);
    doc.text(`ID: ${(account.id || '').toUpperCase()} | CATEGORY: ${(account.category || '').toUpperCase()} | TYPE: ${(account.type || '').toUpperCase()}`, 15, 50);

    // 3. Compact Numeric Summary (Horizontal Bar)
    const totalIn = transactions.reduce((sum, tx) => {
        if (tx.type === 'income' || (tx.type === 'transfer' && tx.toAccountId === account.id)) return sum + tx.amount;
        return sum;
    }, 0);

    const totalOut = transactions.reduce((sum, tx) => {
        if (tx.type === 'expense' || (tx.type === 'transfer' && tx.fromAccountId === account.id)) return sum + tx.amount;
        return sum;
    }, 0);

    const summaryY = 58;
    doc.setDrawColor(colors.border[0], colors.border[1], colors.border[2]);
    doc.setLineWidth(0.1);
    doc.line(15, summaryY, 195, summaryY);
    doc.line(15, summaryY + 15, 195, summaryY + 15);

    // Inflow
    doc.setFontSize(6);
    doc.setTextColor(colors.secondary[0], colors.secondary[1], colors.secondary[2]);
    doc.text("TOTAL CREDITS (+)", 20, summaryY + 5);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(colors.success[0], colors.success[1], colors.success[2]);
    doc.text(totalIn.toLocaleString(), 20, summaryY + 11);

    // Outflow
    doc.setFontSize(6);
    doc.setTextColor(colors.secondary[0], colors.secondary[1], colors.secondary[2]);
    doc.text("TOTAL DEBITS (-)", 80, summaryY + 5);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(colors.danger[0], colors.danger[1], colors.danger[2]);
    doc.text(totalOut.toLocaleString(), 80, summaryY + 11);

    // Balance
    doc.setFontSize(6);
    doc.setTextColor(colors.secondary[0], colors.secondary[1], colors.secondary[2]);
    doc.text("CLOSING BALANCE", 140, summaryY + 5);
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(colors.primary[0], colors.primary[1], colors.primary[2]);
    doc.text((account.balance || 0).toLocaleString(), 140, summaryY + 11);

    // 4. Professional Detailed Table
    let currentY = summaryY + 25;

    const tableData = transactions.map(tx => {
        const isTransfer = tx.type === 'transfer';
        const isInflow = tx.toAccountId === account.id;

        const type = isTransfer ? 'TRF' : (tx.type || '').slice(0, 3).toUpperCase();
        const date = tx.date ? format(tx.date.toDate ? tx.date.toDate() : new Date((tx.date as any).seconds * 1000), 'dd/MM/yy') : '-';
        const description = (tx.description || tx.category || 'General').toUpperCase();
        const entity = (tx.entityName || (isTransfer ? (isInflow ? 'TRF FROM' : 'TRF TO') : 'GENERAL')).toUpperCase();

        let debit = "";
        let credit = "";

        if (tx.type === 'income') {
            credit = (tx.amount || 0).toLocaleString();
        } else if (tx.type === 'expense') {
            debit = (tx.amount || 0).toLocaleString();
        } else if (isTransfer) {
            if (isInflow) credit = (tx.amount || 0).toLocaleString();
            else debit = (tx.amount || 0).toLocaleString();
        }

        return [
            date,
            tx.voucherNo || '-',
            { content: `${type} | ${description.slice(0, 35)}`, styles: { fontSize: 6 } },
            entity.slice(0, 20),
            { content: debit, styles: { textColor: colors.danger, halign: 'right' as const } },
            { content: credit, styles: { textColor: colors.success, halign: 'right' as const } }
        ];
    });

    autoTable(doc, {
        startY: currentY,
        head: [['DATE', 'VOUCHER', 'DESCRIPTION', 'ENTITY/REF', 'DEBIT (-)', 'CREDIT (+)']],
        body: tableData,
        theme: 'striped',
        headStyles: {
            fillColor: [241, 245, 249],
            textColor: [51, 65, 85],
            fontSize: 7,
            fontStyle: 'bold',
            halign: 'center'
        },
        styles: {
            fontSize: 7,
            cellPadding: 2,
            lineColor: [226, 232, 240],
            lineWidth: 0.05
        },
        columnStyles: {
            0: { cellWidth: 15 },
            1: { cellWidth: 20 },
            4: { cellWidth: 30, halign: 'right' },
            5: { cellWidth: 30, halign: 'right' }
        },
        alternateRowStyles: {
            fillColor: [248, 250, 252]
        }
    });

    // 5. Minimal Footer
    const pageCount = (doc as any).internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFontSize(6);
        doc.setTextColor(148, 163, 184);
        doc.text(`SYSTEM VERIFIED STATEMENT • PAGE ${i} OF ${pageCount}`, 105, 290, { align: 'center' });
        doc.text(`RESTRICTED DOCUMENT — UNAUTHORIZED SHARING PROHIBITED`, 15, 290);
    }

    return doc;
};
