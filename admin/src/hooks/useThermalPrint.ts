import { useState } from 'react';
import { useConfig } from '../context/ConfigContext';
import { PrintingService } from '../services/printing/PrintingService';
import { ReceiptGenerator } from '../services/printing/ReceiptGenerator';
import { usePrinterStore } from '../store/usePrinterStore';
import { useNotificationStore } from '../store/useNotificationStore';

/**
 * Reusable hook for professional thermal printing.
 * Supports:
 * 1. Native Direct Printing (Bluetooth/TCP) via Capacitor
 * 2. Local Relay API (Electron/Desktop Station)
 * 3. Fallback Browser Printing
 */
export const useThermalPrint = () => {
    const { features, settings, branding, receiptSettings } = useConfig();
    const { getPrintersByRole } = usePrinterStore();
    const [isPrinting, setIsPrinting] = useState(false);
    const [lastOrder, setLastOrder] = useState<any>(null);
    const [activePrintType, setActivePrintType] = useState<'customer' | 'kot' | 'all'>('all');
    const { addNotification } = useNotificationStore();

    const printingService = PrintingService.getInstance();

    const printOrder = async (order: any, type: 'customer' | 'kot' | 'all' = 'all') => {
        if (!order) return;
        
        // Browser-based printing (non-direct): render receipt first, then print
        if (!features.directPrinting) {
            setLastOrder(order);
            setActivePrintType(type);
            setIsPrinting(true);
            // Give React time to render the OrderReceipts component before printing
            await new Promise<void>(resolve => {
                setTimeout(() => {
                    let isResolved = false;
                    const cleanup = () => {
                        if (isResolved) return;
                        isResolved = true;
                        
                        // Keep the receipt component mounted in the DOM for a generous 15 seconds.
                        // This allows Chrome/Electron print layout engines to compile the preview
                        // and re-compile it if the user changes settings (margins, paper size, orientation).
                        setTimeout(() => {
                            setIsPrinting(false);
                        }, 15000);

                        window.removeEventListener('afterprint', cleanup);
                        resolve();
                    };

                    window.addEventListener('afterprint', cleanup);

                    console.log('useThermalPrint: Timeout finished, calling window.print()');
                    window.print();

                    // Safety fallback
                    setTimeout(cleanup, 10000);
                }, 1000); // 1000ms delay to let the DOM update
            });
            return;
        }

        setIsPrinting(true);
        setLastOrder(order);
        setActivePrintType(type);

        try {
            // Unified Printing Strategy: Direct Native OR Local Server Relay
            const results: boolean[] = [];

            // 1. Handle Customer Receipt (Counter Printers)
            if (type === 'customer' || type === 'all') {
                const counterPrinters = getPrintersByRole('counter');
                for (const printer of counterPrinters) {
                    const printData = ReceiptGenerator.generateOrderReceipt(order, settings, branding, { 
                        width: printer.width, 
                        showQR: true,
                        receiptSettings // Pass the dynamic settings here
                    });
                    results.push(await printingService.printRaw(printData, printer as any));
                }
            }

            // 2. Handle Station KOTs (Kitchen, Bar, Pizza, Bakery, Grill)
            if (type === 'kot' || type === 'all') {
                const stationRoles: ('kitchen' | 'bar' | 'pizza' | 'bakery' | 'grill')[] = 
                    ['kitchen', 'bar', 'pizza', 'bakery', 'grill'];

                for (const role of stationRoles) {
                    const printers = getPrintersByRole(role as any);
                    if (printers.length === 0) continue;

                    for (const printer of printers) {
                        const printData = ReceiptGenerator.generateKOT(
                            order, 
                            { width: printer.width }, 
                            role,
                            usePrinterStore.getState().categoryMappings
                        );
                        
                        if (printData) {
                            results.push(await printingService.printRaw(printData, printer as any));
                        }
                    }
                }
            }

            // Final check for overall success
            const failedCount = results.filter(r => !r).length;
            if (failedCount > 0) {
                addNotification({
                    title: 'Printing Issues',
                    message: `Failed to print on ${failedCount} device(s). Check connections.`,
                    type: 'warning'
                });
            } else if (results.length === 0 && features.directPrinting) {
                // If direct printing is enabled but no printers found, fallback to window.print
                window.print();
            }
        } catch (error) {
            console.error('Printing error:', error);
            addNotification({
                title: 'System Error',
                message: 'An unexpected error occurred while printing.',
                type: 'error'
            });
            window.print();
        } finally {
            setIsPrinting(false);
        }
    };


    return {
        isPrinting,
        lastOrder,
        activePrintType,
        printOrder
    };
};

