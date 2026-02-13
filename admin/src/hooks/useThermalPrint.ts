import { useState } from 'react';
import { useConfig } from '../context/ConfigContext';
import { getOrConnectPrinter, sendToPrinter, PRINTER_COMMANDS, mergeUint8Arrays } from '../utils/printer';
import { generateThermalReceiptData } from '../components/orders/ThermalReceipt';

/**
 * Reusable hook for thermal printing.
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

        // Check if direct printing is enabled
        if (features.directPrinting) {
            try {
                const port = await getOrConnectPrinter();
                if (port) {
                    const dataParts: Uint8Array[] = [PRINTER_COMMANDS.INIT];

                    // 1. Customer Receipt Logic
                    if (type === 'customer' || type === 'all') {
                        // Prepend Cash Drawer pulse to the same job
                        dataParts.push(PRINTER_COMMANDS.CASH_DRAWER);

                        const customerData = await generateThermalReceiptData(order, settings, receiptSettings, 'customer');
                        dataParts.push(customerData);

                        // Add Feed and Cut after customer receipt
                        dataParts.push(PRINTER_COMMANDS.FEED_3);
                        dataParts.push(PRINTER_COMMANDS.CUT);
                    }

                    // 2. KOT Logic
                    if (type === 'kot' || type === 'all') {
                        const kotData = await generateThermalReceiptData(order, settings, receiptSettings, 'kot');
                        dataParts.push(kotData);

                        // Add Feed and Cut after KOT
                        dataParts.push(PRINTER_COMMANDS.FEED_3);
                        dataParts.push(PRINTER_COMMANDS.CUT);
                    }

                    // 3. Send as ONE single document/job
                    const finalBuffer = mergeUint8Arrays(...dataParts);
                    await sendToPrinter(port, finalBuffer);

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
