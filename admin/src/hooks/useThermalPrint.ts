import { useState } from 'react';
import { useConfig } from '../context/ConfigContext';
import { usePlan } from '../context/PlanContext';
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
    const { plan } = usePlan();
    const isRestaurant = !plan?.businessType || plan?.businessType.toLowerCase() === 'restaurant';
    const { getPrintersByRole } = usePrinterStore();
    const [isPrinting, setIsPrinting] = useState(false);
    const [lastOrder, setLastOrder] = useState<any>(null);
    const [activePrintType, setActivePrintType] = useState<'customer' | 'kot' | 'all'>('all');
    const [isPrintingSummary, setIsPrintingSummary] = useState(false);
    const [lastSummary, setLastSummary] = useState<any>(null);
    const { addNotification } = useNotificationStore();

    const printingService = PrintingService.getInstance();

    const printOrder = async (order: any, type: 'customer' | 'kot' | 'all' = 'all') => {
        if (!order) return;
        
        // Helper function for browser fallback print
        const triggerBrowserPrint = async () => {
            setLastOrder(order);
            setActivePrintType(type);
            setIsPrinting(true);

            // Give React time to render the OrderReceipts component in the DOM
            await new Promise<void>(resolve => {
                setTimeout(() => {
                    let isResolved = false;
                    const cleanup = () => {
                        if (isResolved) return;
                        isResolved = true;
                        
                        // Keep the receipt component mounted in the DOM for a generous 15 seconds.
                        // This allows Chrome/Electron print layout engines to compile the preview.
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
                }, 800); // 800ms delay to let the DOM update
            });
        };

        // Check if Print Bridge has usable local printers (works even without directPrinting flag)
        const { isPrintBridgeOnline, isServerOnline, isMongoLocalEnabled } = 
            (await import('../store/useLocalServerStore')).useLocalServerStore.getState();
        const allSavedPrinters = usePrinterStore.getState().savedPrinters;
        const hasLocalPrinters = allSavedPrinters.some(p => p.type === 'local');
        const isAnyServerReady = isPrintBridgeOnline || isServerOnline || isMongoLocalEnabled;
        const canUsePrintBridge = hasLocalPrinters && isAnyServerReady;

        // Strategy A: Browser Fallback (Direct Printing Disabled AND no Print Bridge available)
        if (!features.directPrinting && !canUsePrintBridge) {
            await triggerBrowserPrint();
            return;
        }

        // Strategy B: Direct Printing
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
            if (isRestaurant && (type === 'kot' || type === 'all')) {
                const stationRoles: ('kitchen' | 'bar' | 'pizza' | 'bakery' | 'grill')[] = 
                    ['kitchen', 'bar', 'pizza', 'bakery', 'grill'];

                for (const role of stationRoles) {
                    const printers = getPrintersByRole(role as any);
                    if (printers.length === 0) continue;

                    for (const printer of printers) {
                        const printData = ReceiptGenerator.generateKOT(
                            order, 
                            { width: printer.width, receiptSettings }, 
                            role,
                            usePrinterStore.getState().categoryMappings
                        );
                        
                        if (printData) {
                            results.push(await printingService.printRaw(printData, printer as any));
                        }
                    }
                }
            }

            // Check results
            const failedCount = results.filter(r => !r).length;
            if (failedCount > 0) {
                addNotification({
                    title: 'Printing Issues',
                    message: `Failed to print on ${failedCount} device(s). Check connections.`,
                    type: 'warning'
                });
                // Fallback to browser print if some direct printers failed
                console.warn('Some direct printers failed, falling back to browser print');
                await triggerBrowserPrint();
            } else if (results.length === 0) {
                // No direct printers configured, fallback to browser print
                console.warn('No direct printers found, falling back to browser print');
                await triggerBrowserPrint();
            } else {
                // Direct printing completely succeeded! We can turn off isPrinting immediately
                setIsPrinting(false);
            }
        } catch (error) {
            console.error('Direct printing error, falling back to browser print:', error);
            addNotification({
                title: 'System Error',
                message: 'Direct printing failed. Falling back to browser print.',
                type: 'error'
            });
            await triggerBrowserPrint();
        }
    };

    const printSalesSummary = async (summaryData: any) => {
        if (!summaryData) return;

        const triggerBrowserPrint = async () => {
            setLastSummary(summaryData);
            setIsPrintingSummary(true);

            await new Promise<void>(resolve => {
                setTimeout(() => {
                    let isResolved = false;
                    const cleanup = () => {
                        if (isResolved) return;
                        isResolved = true;
                        setTimeout(() => {
                            setIsPrintingSummary(false);
                            setLastSummary(null);
                        }, 15000);
                        window.removeEventListener('afterprint', cleanup);
                        resolve();
                    };
                    window.addEventListener('afterprint', cleanup);
                    window.print();
                    setTimeout(cleanup, 10000);
                }, 800);
            });
        };

        const { isPrintBridgeOnline, isServerOnline, isMongoLocalEnabled } = 
            (await import('../store/useLocalServerStore')).useLocalServerStore.getState();
        const allSavedPrinters = usePrinterStore.getState().savedPrinters;
        const hasLocalPrinters = allSavedPrinters.some(p => p.type === 'local');
        const isAnyServerReady = isPrintBridgeOnline || isServerOnline || isMongoLocalEnabled;
        const canUsePrintBridge = hasLocalPrinters && isAnyServerReady;

        if (!features.directPrinting && !canUsePrintBridge) {
            await triggerBrowserPrint();
            return;
        }

        setIsPrintingSummary(true);
        setLastSummary(summaryData);

        try {
            const results: boolean[] = [];
            const counterPrinters = getPrintersByRole('counter');
            for (const printer of counterPrinters) {
                const printData = ReceiptGenerator.generateSalesSummary(summaryData, settings, branding, {
                    width: printer.width,
                    receiptSettings
                });
                results.push(await printingService.printRaw(printData, printer as any));
            }

            const failedCount = results.filter(r => !r).length;
            if (failedCount > 0 || results.length === 0) {
                console.warn('Some direct summary printers failed or none found, falling back to browser print');
                await triggerBrowserPrint();
            } else {
                setIsPrintingSummary(false);
                setLastSummary(null);
            }
        } catch (error) {
            console.error('Direct summary printing error, falling back to browser print:', error);
            await triggerBrowserPrint();
        }
    };


    return {
        isPrinting,
        lastOrder,
        activePrintType,
        printOrder,
        isPrintingSummary,
        lastSummary,
        printSalesSummary
    };
};

