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
    const { features, settings, branding } = useConfig();
    const { getPrintersByRole } = usePrinterStore();
    const [isPrinting, setIsPrinting] = useState(false);
    const [lastOrder, setLastOrder] = useState<any>(null);
    const [activePrintType, setActivePrintType] = useState<'customer' | 'kot' | 'all'>('all');
    const { addNotification } = useNotificationStore();

    const printingService = PrintingService.getInstance();

    const printOrder = async (order: any, type: 'customer' | 'kot' | 'all' = 'all') => {
        if (!order) return;
        
        // Manual check for feature flag
        if (!features.directPrinting) {
            window.print();
            return;
        }

        setIsPrinting(true);
        setLastOrder(order);
        setActivePrintType(type);

        try {
            // Strategy 1: Direct Native Printing (Professional Queue System)
            if (printingService.isNative()) {
                const results: boolean[] = [];

                // 1. Handle Customer Receipt (Counter Printers)
                if (type === 'customer' || type === 'all') {
                    const counterPrinters = getPrintersByRole('counter');
                    for (const printer of counterPrinters) {
                        const printData = ReceiptGenerator.generateOrderReceipt(order, settings, branding, { 
                            width: printer.width, 
                            showQR: true 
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

                        // Only generate KOT once per role if multiple printers exist, 
                        // but actually we might want different widths.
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
                }
            } 
            // Strategy 2: Local Relay API (Desktop/Web fallback)
            else {
                const response = await fetch('http://localhost:3001/print/order', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ order, type, settings, branding })
                }).catch(() => null);

                if (!response || !response.ok) {
                    // Final fallback
                    console.warn('Local relay not found, falling back to window.print');
                    window.print();
                }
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

