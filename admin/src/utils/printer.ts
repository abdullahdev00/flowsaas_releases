/**
 * Utility for direct thermal printing via Web Serial or WebUSB API.
 * This allows silent printing by bypassing the browser's print dialog.
 */

export type PrinterConnection = {
    type: 'serial' | 'usb';
    device: any;
    status: string;
};

let activeConnection: PrinterConnection | null = null;

export const connectSerial = async (): Promise<PrinterConnection | null> => {
    if (!('serial' in navigator)) {
        alert('Web Serial API is not supported in this browser.');
        return null;
    }
    try {
        const port = await (navigator as any).serial.requestPort();
        await port.open({ baudRate: 9600 });
        activeConnection = { type: 'serial', device: port, status: 'connected' };
        return activeConnection;
    } catch (err) {
        console.warn('Serial connection failed:', err);
        return null;
    }
};

export const connectUSB = async (): Promise<PrinterConnection | null> => {
    if (!('usb' in navigator)) {
        alert('WebUSB API is not supported in this browser.');
        return null;
    }
    try {
        const device = await (navigator as any).usb.requestDevice({ filters: [] });
        await device.open();

        // POS printers usually have 1 configuration
        if (device.configuration === null) {
            await device.selectConfiguration(1);
        }

        // This is where it usually fails if Windows Driver is active
        try {
            await device.claimInterface(0);
        } catch (claimErr) {
            console.error('Could not claim interface:', claimErr);
            alert('CRITICAL: Windows is blocking this USB printer. \n\nSolution: \n1. Go to Device Manager \n2. Find "USB Printing Support" \n3. Uninstall it OR use "Virtual COM Driver".');
            return null;
        }

        activeConnection = { type: 'usb', device: device, status: 'connected' };
        return activeConnection;
    } catch (err: any) {
        console.error('USB connection failed:', err);
        if (err.name === 'NotFoundError') return null;
        alert(`USB Error: ${err.message}`);
        return null;
    }
};

export const connectPrinter = async (): Promise<PrinterConnection | null> => {
    return await connectSerial();
};

export const sendToPrinter = async (connection: PrinterConnection, data: Uint8Array) => {
    if (!connection || !connection.device) return;

    try {
        if (connection.type === 'serial') {
            const port = connection.device;
            if (!port.writable) return;
            const writer = port.writable.getWriter();
            try {
                await writer.write(data);
                await writer.write(new Uint8Array([0x1b, 0x64, 0x03, 0x1d, 0x56, 0x00]));
            } finally {
                writer.releaseLock();
            }
        } else if (connection.type === 'usb') {
            const device = connection.device;
            const interfaceNum = 0;
            const endpoint = device.configuration.interfaces[0].alternates[0].endpoints.find((e: any) => e.direction === 'out');
            if (endpoint) {
                await device.transferOut(endpoint.endpointNumber, data);
                await device.transferOut(endpoint.endpointNumber, new Uint8Array([0x1b, 0x64, 0x03, 0x1d, 0x56, 0x00]));
            }
        }
    } catch (err) {
        console.error('Printing failed:', err);
        alert('Print failed. Please reconnect the printer.');
        activeConnection = null;
    }
};

export const openCashDrawer = async (connection: PrinterConnection) => {
    if (!connection || !connection.device) return;
    const pulseCommand = new Uint8Array([0x1b, 0x70, 0x00, 0x19, 0xfa]);

    try {
        if (connection.type === 'serial') {
            const port = connection.device;
            const writer = port.writable.getWriter();
            try {
                await writer.write(pulseCommand);
            } finally {
                writer.releaseLock();
            }
        } else if (connection.type === 'usb') {
            const device = connection.device;
            const endpoint = device.configuration.interfaces[0].alternates[0].endpoints.find((e: any) => e.direction === 'out');
            if (endpoint) {
                await device.transferOut(endpoint.endpointNumber, pulseCommand);
            }
        }
    } catch (err) {
        console.error('Cash drawer failed:', err);
    }
};

export const isPrinterActive = (): boolean => {
    return activeConnection !== null;
};

export const getOrConnectPrinter = async (): Promise<PrinterConnection | null> => {
    if (activeConnection) return activeConnection;

    if ('serial' in navigator) {
        const ports = await (navigator as any).serial.getPorts();
        const openedPort = ports.find((p: any) => p.readable);
        if (openedPort) {
            activeConnection = { type: 'serial', device: openedPort, status: 'connected' };
            return activeConnection;
        }
    }

    if ('usb' in navigator) {
        const devices = await (navigator as any).usb.getDevices();
        if (devices.length > 0) {
            const device = devices[0];
            try {
                await device.open();
                if (device.configuration === null) await device.selectConfiguration(1);
                await device.claimInterface(0);
                activeConnection = { type: 'usb', device: device, status: 'connected' };
                return activeConnection;
            } catch (e) {
                console.warn("Existing USB device failed to open", e);
            }
        }
    }

    return null;
};
