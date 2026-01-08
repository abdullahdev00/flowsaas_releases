/**
 * Utility for direct thermal printing via Web Serial API.
 * This allows silent printing by bypassing the browser's print dialog.
 */

export const connectPrinter = async (): Promise<any | null> => {
    if (!('serial' in navigator)) {
        console.error('Web Serial API not supported in this browser.');
        alert('Direct printing requires a modern browser like Chrome or Edge.');
        return null;
    }

    try {
        // Request a port and open it
        const port = await (navigator as any).serial.requestPort();
        await port.open({ baudRate: 9600 }); // Standard baud rate for most thermal printers
        return port;
    } catch (err) {
        console.error('Error connecting to printer:', err);
        return null;
    }
};

export const sendToPrinter = async (port: any, data: Uint8Array) => {
    if (!port || !port.writable) {
        console.error('Printer port is not writable');
        return;
    }

    const writer = port.writable.getWriter();
    try {
        await writer.write(data);
        // Add some line feeds at the end
        const feedCommand = new Uint8Array([0x1b, 0x64, 0x03]); // ESC d 3 (Feed 3 lines)
        await writer.write(feedCommand);

        // Standard ESC/POS Full Cut Command (GS V 0)
        const cutCommand = new Uint8Array([0x1d, 0x56, 0x00]);
        await writer.write(cutCommand);
    } catch (err) {
        console.error('Error sending data to printer:', err);
    } finally {
        writer.releaseLock();
    }
};

export const openCashDrawer = async (port: any) => {
    if (!port || !port.writable) {
        console.error('Printer port is not writable for drawer kick-out');
        return;
    }

    const writer = port.writable.getWriter();
    try {
        // ESC p m t1 t2 (Standard Cash Drawer Pulse Command)
        // 0x1b 0x70 0x00 0x19 0xfa
        const pulseCommand = new Uint8Array([0x1b, 0x70, 0x00, 0x19, 0xfa]);
        await writer.write(pulseCommand);
    } catch (err) {
        console.error('Error opening cash drawer:', err);
    } finally {
        writer.releaseLock();
    }
};

// Global state to keep track of the selected printer port
let activePrinterPort: any | null = null;

export const isPrinterActive = (): boolean => {
    return activePrinterPort !== null && activePrinterPort.writable !== undefined;
};

export const getOrConnectPrinter = async (): Promise<any | null> => {
    if (activePrinterPort && activePrinterPort.writable) {
        return activePrinterPort;
    }

    // Try to get already authorized ports
    const ports = await (navigator as any).serial.getPorts();
    if (ports.length > 0) {
        activePrinterPort = ports[0];
        try {
            if (!activePrinterPort?.readable) {
                await activePrinterPort?.open({ baudRate: 9600 });
            }
            return activePrinterPort;
        } catch (e) {
            console.warn("Failed to open existing port, asking for new permission", e);
        }
    }

    activePrinterPort = await connectPrinter();
    return activePrinterPort;
};
