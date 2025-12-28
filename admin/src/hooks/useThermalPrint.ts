import { useState } from 'react';

/**
 * Reusable hook for thermal printing.
 * Handles setting the active order and triggering the window.print() after a short delay
 * to ensure the DOM is updated for the print dialog.
 */
export const useThermalPrint = () => {
    const [lastOrder, setLastOrder] = useState<any>(null);
    const [isPrinting, setIsPrinting] = useState(false);
    const [activePrintType, setActivePrintType] = useState<'customer' | 'kot' | 'all'>('all');

    const printOrder = (order: any, type: 'customer' | 'kot' | 'all' = 'all', delay: number = 500) => {
        if (!order) return;

        setLastOrder(order);
        setActivePrintType(type);
        setIsPrinting(true);

        // Timeout ensures React has updated the receipt component 
        // with the new order data before the print dialog freezes the page.
        setTimeout(() => {
            window.print();
            setIsPrinting(false);
        }, delay);
    };

    return {
        lastOrder,
        isPrinting,
        activePrintType,
        printOrder
    };
};
