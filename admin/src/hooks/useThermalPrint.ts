import { useState } from 'react';
import { useConfig } from '../context/ConfigContext';
import { getOrConnectPrinter, sendToPrinter, openCashDrawer } from '../utils/printer';
import { generateThermalReceiptData } from '../components/orders/ThermalReceipt';

/**
 * Reusable hook for thermal printing.
 * Handles setting the active order and triggering the window.print() after a short delay
 * to ensure the DOM is updated for the print dialog.
 */
export const useThermalPrint = () => {
    const { features, settings, receiptSettings } = useConfig();
    const [lastOrder, setLastOrder] = useState<any>(null);
    const [isPrinting, setIsPrinting] = useState(false);
    const [activePrintType, setActivePrintType] = useState<'customer' | 'kot' | 'all'>('all');

    const printOrder = async (order: any, type: 'customer' | 'kot' | 'all' = 'all', delay: number = 50) => {
        if (!order) return;

        setLastOrder(order);
        setActivePrintType(type);
        setIsPrinting(true);

        // Check if direct printing is enabled in features
        if (features.directPrinting) {
            try {
                const port = await getOrConnectPrinter();
                if (port) {
                    if (type === 'customer' || type === 'all') {
                        // Open Cash Drawer first
                        await openCashDrawer(port);

                        const customerData = await generateThermalReceiptData(order, settings, receiptSettings, 'customer');
                        await sendToPrinter(port, customerData);
                    }

                    if (type === 'kot' || type === 'all') {
                        const kotData = await generateThermalReceiptData(order, settings, receiptSettings, 'kot');
                        await sendToPrinter(port, kotData);
                    }
                    setIsPrinting(false);
                    return; // Bypass window.print()
                }
            } catch (err) {
                console.error("Direct printing failed, falling back to browser print:", err);
            }
        }

        // Fallback to standard browser printing
        // We need a tiny delay (50ms) to allow React to render the OrderReceipts component with the new data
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
