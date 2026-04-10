/**
 * Utility for direct thermal printing via Web Serial or WebUSB API.
 * This allows silent printing by bypassing the browser's print dialog.
 */
import { useNotificationStore } from '../store/useNotificationStore';

export type PrinterConnection = {
    type: 'serial' | 'usb';
    device: any;
    status: string;
};

export const PRINTER_COMMANDS = {
    ESC: 0x1b,
    GS: 0x1d,
    CASH_DRAWER: new Uint8Array([0x1b, 0x70, 0x00, 0x19, 0xfa]),
    CUT: new Uint8Array([0x1d, 0x56, 0x01]), // Partial cut (better for manual tearing/holding)
    FEED_3: new Uint8Array([0x1b, 0x64, 0x03]),
    INIT: new Uint8Array([0x1b, 0x40]),
};

export const mergeUint8Arrays = (...arrays: Uint8Array[]): Uint8Array => {
    const totalLength = arrays.reduce((acc, arr) => acc + arr.length, 0);
    const result = new Uint8Array(totalLength);
    let offset = 0;
    for (const arr of arrays) {
        result.set(arr, offset);
        offset += arr.length;
    }
    return result;
};

let activeConnections: Record<string, PrinterConnection | null> = {
    counter: null,
    kitchen: null,
};

export const connectSerial = async (role: 'counter' | 'kitchen' = 'counter'): Promise<PrinterConnection | null> => {
    if (!('serial' in navigator)) {
        useNotificationStore.getState().addNotification({
            title: 'Not Supported',
            message: 'Web Serial API is not supported in this browser.',
            type: 'error',
            persistent: true
        });
        return null;
    }
    try {
        const port = await (navigator as any).serial.requestPort();
        await port.open({ baudRate: 9600 });
        const connection: PrinterConnection = { type: 'serial', device: port, status: 'connected' };
        activeConnections[role] = connection;
        return connection;
    } catch (err) {
        useNotificationStore.getState().addNotification({
            title: 'Connection Failed',
            message: `${role} serial connection failed. Please check the cable and try again.`,
            type: 'error',
            persistent: true
        });
        return null;
    }
};

export const connectUSB = async (role: 'counter' | 'kitchen' = 'counter'): Promise<PrinterConnection | null> => {
    if (!('usb' in navigator)) {
        useNotificationStore.getState().addNotification({
            title: 'Not Supported',
            message: 'WebUSB API is not supported in this browser.',
            type: 'error',
            persistent: true
        });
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
            useNotificationStore.getState().addNotification({
                title: 'Driver Conflict',
                message: `CRITICAL: Windows is blocking the ${role} USB printer. \n\nSolution: \n1. Go to Device Manager \n2. Find "USB Printing Support" \n3. Uninstall it OR use "Virtual COM Driver".`,
                type: 'error',
                persistent: true
            });
            return null;
        }

        const connection: PrinterConnection = { type: 'usb', device: device, status: 'connected' };
        activeConnections[role] = connection;
        return connection;
    } catch (err: any) {
        if (err.name === 'NotFoundError') return null;
        useNotificationStore.getState().addNotification({
            title: 'USB Error',
            message: `${role} USB connection failed: ${err.message}`,
            type: 'error',
            persistent: true
        });
        return null;
    }
};

export const connectPrinter = async (role: 'counter' | 'kitchen' = 'counter'): Promise<PrinterConnection | null> => {
    return await connectSerial(role);
};

export const sendToPrinter = async (connection: PrinterConnection, data: Uint8Array) => {
    if (!connection || !connection.device) return;

    try {
        if (connection.type === 'serial') {
            const port = connection.device;
            if (!port.writable) return;
            const writer = port.writable.getWriter();
            try {
                // Send as a single chunk to avoid printer job-break logic
                await writer.write(data);
            } finally {
                writer.releaseLock();
            }
        } else if (connection.type === 'usb') {
            const device = connection.device;
            const endpoint = device.configuration.interfaces[0].alternates[0].endpoints.find((e: any) => e.direction === 'out');
            if (endpoint) {
                // Send as a single chunk
                await device.transferOut(endpoint.endpointNumber, data);
            }
        }
    } catch (err) {
        useNotificationStore.getState().addNotification({
            title: 'Printing Failed',
            message: 'Print failed. Please reconnect the printer.',
            type: 'error',
            persistent: true
        });
        // Clear all connections if one fails (or just the specific one?)
        // For now, let's just log it.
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
        // Silent failure for cash drawer as it's secondary to printing
    }
};

export const isPrinterActive = (role: 'counter' | 'kitchen' = 'counter'): boolean => {
    return activeConnections[role] !== null;
};

export const getActivePrinter = (role: 'counter' | 'kitchen' = 'counter'): PrinterConnection | null => {
    return activeConnections[role];
};

export const getOrConnectPrinter = async (role: 'counter' | 'kitchen' = 'counter'): Promise<PrinterConnection | null> => {
    if (activeConnections[role]) return activeConnections[role];

    // Auto-reconnect logic for Serial
    if ('serial' in navigator) {
        const ports = await (navigator as any).serial.getPorts();
        // This is generic, ideally we need to match the previous port
        const openedPort = ports.find((p: any) => p.readable);
        if (openedPort) {
            activeConnections[role] = { type: 'serial', device: openedPort, status: 'connected' };
            return activeConnections[role];
        }
    }

    // Auto-reconnect logic for USB
    if ('usb' in navigator) {
        const devices = await (navigator as any).usb.getDevices();
        if (devices.length > 0) {
            // Pick the first one for now, or use some mapping
            const device = devices[0];
            try {
                await device.open();
                if (device.configuration === null) await device.selectConfiguration(1);
                await device.claimInterface(0);
                activeConnections[role] = { type: 'usb', device: device, status: 'connected' };
                return activeConnections[role];
            } catch (e) {
                // Ignore silent auto-reconnect failures
            }
        }
    }

    return null;
};

