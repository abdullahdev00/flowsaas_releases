import { useState } from 'react';
import { useConfig } from '../context/ConfigContext';
import { dynamicEnv } from '../firebase';
import { getOrConnectPrinter, sendToPrinter, PRINTER_COMMANDS, mergeUint8Arrays } from '../utils/printer';
import { generateThermalReceiptData } from '../components/orders/ThermalReceipt';
import { useMenuStore } from '../store/useMenuStore';

/**
 * Reusable hook for thermal printing.
 * Updated to support both Local (WebUSB/Serial) and Local API Relay printing.
 */
export const useThermalPrint = () => {
    const { features, settings, receiptSettings, branding } = useConfig();
    const branches = useMenuStore(state => state.branches);
    const [lastOrder, setLastOrder] = useState<any>(null);
    const [isPrinting, setIsPrinting] = useState(false);
    const [activePrintType, setActivePrintType] = useState<'customer' | 'kot' | 'all'>('all');

    const printOrder = async (order: any, type: 'customer' | 'kot' | 'all' = 'all', delay: number = 50) => {
        if (!order) return;

        // 🟢 Get local relay preference from localStorage (Local Station Override)
        let isRelayEnabled = receiptSettings?.useCloudRelay;
        try {
            const localStored = localStorage.getItem('pos_print_settings');
            if (localStored) {
                const parsed = JSON.parse(localStored);
                if (parsed.useCloudRelay !== undefined) {
                    isRelayEnabled = parsed.useCloudRelay;
                }
            }
        } catch (e) {
            console.warn("Error reading local print settings:", e);
        }

        setLastOrder(order);
        setActivePrintType(type);
        setIsPrinting(true);

        console.log("🔍 Debug Print Flags:", {
            directPrinting: features.directPrinting,
            useCloudRelay: isRelayEnabled,
            type
        });

        // 🚀 Strategy 1: Local Relay API (Dynamic N-Printers)
        if (features.directPrinting) {
            let terminalPrinters = [];
            try {
                const stored = localStorage.getItem('pos_terminal_printers');
                if (stored) terminalPrinters = JSON.parse(stored);
            } catch (e) { }

            if (terminalPrinters.length > 0) {
                // Filter printers based on type (customer vs kot)
                const targets = terminalPrinters.filter((p: any) =>
                    p.role === 'all' || p.role === type || type === 'all'
                );

                if (targets.length > 0) {
                    const CLIENT_ID = dynamicEnv.adminSiteId || 'hafizsons';
                    try {
                        const response = await fetch('http://localhost:3001/print/dynamic', {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json',
                                'x-client-id': CLIENT_ID
                            },
                            body: JSON.stringify({
                                targets,
                                job: {
                                    type,
                                    orderId: order.id || order.orderNumber,
                                    restaurantName: (order.branchId && order.branchId !== 'all') 
                                        ? (branches.find((b: any) => b.id === order.branchId)?.name || branding.restaurantName) 
                                        : branding.restaurantName,
                                    table: order.tableNumber || '',
                                    itemsSummary: order.items?.map((i: any) => `${i.quantity}x ${i.name || 'Item'}`).join('\n'),
                                    itemsText: order.items?.map((i: any) => `${String(i.name || 'Item').padEnd(20)} ${String(i.price || 0).padStart(8)}`).join('\n'),
                                    total: order.total || order.grandTotal,
                                }
                            })
                        });

                        if (response.ok) {
                            console.log(`⚡ Dynamic Relay: Sent to ${targets.length} printers.`);
                            setIsPrinting(false);
                            return;
                        } else {
                            console.warn("Local Relay returned error.");
                        }
                    } catch (err) {
                        console.error("Local Relay not reachable (Make sure Electron is running):", err);
                    }
                }
            }
        }

        // 🚀 Strategy 2: Direct Local Printing (WebUSB/Serial) - Fallback
        if (features.directPrinting) {
            try {
                let printed = false;

                // 1. Customer Receipt (Counter Printer)
                if (type === 'customer' || type === 'all') {
                    const counterPort = await getOrConnectPrinter('counter');
                    if (counterPort) {
                        const dataParts: Uint8Array[] = [
                            PRINTER_COMMANDS.INIT,
                            PRINTER_COMMANDS.CASH_DRAWER
                        ];
                        const customerData = await generateThermalReceiptData(order, settings, receiptSettings, 'customer', branches);
                        dataParts.push(customerData);
                        dataParts.push(PRINTER_COMMANDS.FEED_3);
                        dataParts.push(PRINTER_COMMANDS.CUT);

                        await sendToPrinter(counterPort, mergeUint8Arrays(...dataParts));
                        printed = true;
                    }
                }

                // 2. KOT Logic (Kitchen Printer)
                if (type === 'kot' || type === 'all') {
                    // Try kitchen printer first
                    let kitchenPort = await getOrConnectPrinter('kitchen');

                    // Fallback to counter printer for KOT if kitchen printer is not connected
                    if (!kitchenPort) {
                        kitchenPort = await getOrConnectPrinter('counter');
                    }

                    if (kitchenPort) {
                        const dataParts: Uint8Array[] = [PRINTER_COMMANDS.INIT];
                        const kotData = await generateThermalReceiptData(order, settings, receiptSettings, 'kot', branches);
                        dataParts.push(kotData);
                        dataParts.push(PRINTER_COMMANDS.FEED_3);
                        dataParts.push(PRINTER_COMMANDS.CUT);

                        await sendToPrinter(kitchenPort, mergeUint8Arrays(...dataParts));
                        printed = true;
                    }
                }

                if (printed) {
                    setIsPrinting(false);
                    return; // Bypass window.print() only if we actually printed something
                }
            } catch (err) {
                console.error("Direct multi-printing failed, falling back to browser print:", err);
            }
        }

        // Fallback to standard browser printing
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

