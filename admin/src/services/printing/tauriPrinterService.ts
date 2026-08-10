import { invoke } from '@tauri-apps/api/core';
import { isTauriEnvironment } from '../../utils/tauriUtils';

export interface TauriPrinterInfo {
    name: string;
    is_default: boolean;
}

export interface TauriSerialPortInfo {
    port_name: string;
    port_type: string;
}

/**
 * Tauri Native Printer Helper Service
 * Invokes Rust backend commands for direct Windows, TCP network, and Serial/Bluetooth SPP thermal printing.
 */
export class TauriPrinterService {
    /**
     * Get list of all installed local Windows printers via Rust IPC
     */
    static async getPrinters(): Promise<TauriPrinterInfo[]> {
        if (!isTauriEnvironment()) return [];
        try {
            return await invoke<TauriPrinterInfo[]>('get_printers');
        } catch (error) {
            console.error('[TauriPrinterService] getPrinters failed:', error);
            return [];
        }
    }

    /**
     * Get list of available Serial / Bluetooth COM ports via Rust IPC
     */
    static async getSerialPorts(): Promise<TauriSerialPortInfo[]> {
        if (!isTauriEnvironment()) return [];
        try {
            return await invoke<TauriSerialPortInfo[]>('get_serial_ports');
        } catch (error) {
            console.error('[TauriPrinterService] getSerialPorts failed:', error);
            return [];
        }
    }

    /**
     * Print raw ESC/POS string to Windows printer via Rust IPC
     */
    static async printRaw(printerName: string, rawDataStr: string): Promise<{ success: boolean; error?: string }> {
        if (!isTauriEnvironment()) return { success: false, error: 'Not in Tauri environment' };
        try {
            // Convert binary ESC/POS string to Base64 safely
            const bytes = new Uint8Array(rawDataStr.length);
            for (let i = 0; i < rawDataStr.length; i++) {
                bytes[i] = rawDataStr.charCodeAt(i) & 0xff;
            }
            let binary = '';
            for (let i = 0; i < bytes.byteLength; i++) {
                binary += String.fromCharCode(bytes[i]);
            }
            const dataBase64 = btoa(binary);

            const res = await invoke<boolean>('print_raw', {
                printerName,
                dataBase64
            });
            return { success: res };
        } catch (error: any) {
            const errMsg = String(error?.message || error || 'Windows Spooler print failed');
            console.error(`[TauriPrinterService] printRaw failed for '${printerName}':`, errMsg);
            return { success: false, error: errMsg };
        }
    }

    /**
     * Print raw ESC/POS string over Serial / Bluetooth SPP COM port via Rust IPC
     */
    static async printSerial(portName: string, rawDataStr: string, baudRate: number = 9600): Promise<{ success: boolean; error?: string }> {
        if (!isTauriEnvironment()) return { success: false, error: 'Not in Tauri environment' };
        try {
            const bytes = new Uint8Array(rawDataStr.length);
            for (let i = 0; i < rawDataStr.length; i++) {
                bytes[i] = rawDataStr.charCodeAt(i) & 0xff;
            }
            let binary = '';
            for (let i = 0; i < bytes.byteLength; i++) {
                binary += String.fromCharCode(bytes[i]);
            }
            const dataBase64 = btoa(binary);

            const res = await invoke<boolean>('print_serial', {
                portName,
                baudRate,
                dataBase64
            });
            return { success: res };
        } catch (error: any) {
            const errMsg = String(error?.message || error || 'Serial port print failed');
            console.error(`[TauriPrinterService] printSerial failed for '${portName}':`, errMsg);
            return { success: false, error: errMsg };
        }
    }

    /**
     * Print raw ESC/POS string over TCP socket to network thermal printer (IP:Port) via Rust IPC
     */
    static async printNetwork(ip: string, port: number = 9100, rawDataStr: string): Promise<{ success: boolean; error?: string }> {
        if (!isTauriEnvironment()) return { success: false, error: 'Not in Tauri environment' };
        try {
            const bytes = new Uint8Array(rawDataStr.length);
            for (let i = 0; i < rawDataStr.length; i++) {
                bytes[i] = rawDataStr.charCodeAt(i) & 0xff;
            }
            let binary = '';
            for (let i = 0; i < bytes.byteLength; i++) {
                binary += String.fromCharCode(bytes[i]);
            }
            const dataBase64 = btoa(binary);

            const res = await invoke<boolean>('print_network', {
                ip,
                port,
                dataBase64
            });
            return { success: res };
        } catch (error: any) {
            const errMsg = String(error?.message || error || 'Network socket print failed');
            console.error(`[TauriPrinterService] printNetwork failed for '${ip}:${port}':`, errMsg);
            return { success: false, error: errMsg };
        }
    }
}


