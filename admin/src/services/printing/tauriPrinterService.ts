import { invoke } from '@tauri-apps/api/core';
import { isTauriEnvironment } from '../../utils/tauriUtils';

export interface TauriPrinterInfo {
    name: string;
    is_default: boolean;
}

/**
 * Tauri Native Printer Helper Service
 * Invokes Rust backend commands for direct Windows & TCP network thermal printing.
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
     * Print raw ESC/POS string to Windows printer via Rust IPC
     */
    static async printRaw(printerName: string, rawDataStr: string): Promise<boolean> {
        if (!isTauriEnvironment()) return false;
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

            return await invoke<boolean>('print_raw', {
                printerName,
                dataBase64
            });
        } catch (error) {
            console.error(`[TauriPrinterService] printRaw failed for '${printerName}':`, error);
            return false;
        }
    }

    /**
     * Print raw ESC/POS string over TCP socket to network thermal printer (IP:Port) via Rust IPC
     */
    static async printNetwork(ip: string, port: number = 9100, rawDataStr: string): Promise<boolean> {
        if (!isTauriEnvironment()) return false;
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

            return await invoke<boolean>('print_network', {
                ip,
                port,
                dataBase64
            });
        } catch (error) {
            console.error(`[TauriPrinterService] printNetwork failed for '${ip}:${port}':`, error);
            return false;
        }
    }
}
