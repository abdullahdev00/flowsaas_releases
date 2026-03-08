import { useState } from 'react';
import { useConfig } from '../context/ConfigContext';
import { getOrConnectPrinter, sendToPrinter, PRINTER_COMMANDS, mergeUint8Arrays } from '../utils/printer';
import { generateThermalReceiptData } from '../components/orders/ThermalReceipt';

/**
 * Reusable hook for thermal printing.
 * Updated to support both Local (WebUSB/Serial) and Local API Relay printing.
 */
export const useThermalPrint = () => {
    const { features, settings, receiptSettings, branding } = useConfig();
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

        // 🚀 Strategy 1: Local Relay API (No Firebase needed)
        if (features.directPrinting && isRelayEnabled) {
            const CLIENT_ID = import.meta.env.VITE_FIREBASE_ADMIN_SITE_ID || 'hafizsons';

            try {
                const response = await fetch('http://localhost:3001/print', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'x-client-id': CLIENT_ID
                    },
                    body: JSON.stringify({
                        type,
                        orderId: order.id || order.orderNumber,
                        restaurantName: branding.restaurantName,
                        table: order.tableNumber || '',
                        itemsSummary: order.items?.map((i: any) => `${i.quantity}x ${i.name}`).join('\n'),
                        itemsText: order.items?.map((i: any) => `${i.name.padEnd(20)} ${String(i.price).padStart(8)}`).join('\n'),
                        total: order.total || order.grandTotal,
                    })
                });

                if (response.ok) {
                    console.log("⚡ Local Relay Printed successfully");
                    setIsPrinting(false);
                    return;
                } else {
                    console.warn("Local Relay returned error, trying fallback...");
                }
            } catch (err) {
                console.error("Local Relay not reachable (Make sure HafizsonsRelay.exe is running):", err);
                // Fallback to direct local or window.print
            }
        }

        // 🚀 Strategy 2: Direct Local Printing (WebUSB/Serial)
        if (features.directPrinting) {
            try {
                // 1. Customer Receipt (Counter Printer)
                if (type === 'customer' || type === 'all') {
                    const counterPort = await getOrConnectPrinter('counter');
                    if (counterPort) {
                        const dataParts: Uint8Array[] = [
                            PRINTER_COMMANDS.INIT,
                            PRINTER_COMMANDS.CASH_DRAWER
                        ];
                        const customerData = await generateThermalReceiptData(order, settings, receiptSettings, 'customer');
                        dataParts.push(customerData);
                        dataParts.push(PRINTER_COMMANDS.FEED_3);
                        dataParts.push(PRINTER_COMMANDS.CUT);

                        await sendToPrinter(counterPort, mergeUint8Arrays(...dataParts));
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
                        const kotData = await generateThermalReceiptData(order, settings, receiptSettings, 'kot');
                        dataParts.push(kotData);
                        dataParts.push(PRINTER_COMMANDS.FEED_3);
                        dataParts.push(PRINTER_COMMANDS.CUT);

                        await sendToPrinter(kitchenPort, mergeUint8Arrays(...dataParts));
                    }
                }

                setIsPrinting(false);
                return; // Bypass window.print()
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

