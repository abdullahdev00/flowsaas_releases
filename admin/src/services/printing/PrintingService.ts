import { BleClient } from '@capacitor-community/bluetooth-le';
import { CapacitorThermalPrinter } from 'capacitor-thermal-printer';
import { Capacitor } from '@capacitor/core';
import type { PrinterRole } from '../../store/usePrinterStore';

export interface PrinterDevice {
  id: string;
  name: string;
  address: string;
  type: 'bluetooth' | 'network' | 'usb' | 'local';
  isConnected: boolean;
  width: 58 | 80;
  roles: PrinterRole[];
}

interface PrintJob {
    data: string;
    printer: PrinterDevice;
    resolve: (success: boolean) => void;
}

export class PrintingService {
  private static instance: PrintingService;
  private queue: PrintJob[] = [];
  private isProcessing = false;

  private constructor() {}

  public static getInstance(): PrintingService {
    if (!PrintingService.instance) {
      PrintingService.instance = new PrintingService();
    }
    return PrintingService.instance;
  }

  /**
   * Check if we are running in a native environment (Android/iOS)
   */
  public isNative(): boolean {
    return Capacitor.isNativePlatform();
  }

  /**
   * Scan for Bluetooth Printers
   */
  public async scanBluetoothPrinters(): Promise<PrinterDevice[]> {
    const isTauri = (await import('../../utils/tauriUtils')).isTauriEnvironment();
    if (isTauri) {
      try {
        const { TauriPrinterService } = await import('./tauriPrinterService');
        const serialPorts = await TauriPrinterService.getSerialPorts();
        return serialPorts.map(p => ({
          id: `serial-${p.port_name}`,
          name: `${p.port_name} (${p.port_type})`,
          address: p.port_name,
          type: 'bluetooth',
          isConnected: true,
          width: 80,
          roles: []
        }));
      } catch (err) {
        console.error('Failed to scan serial ports in Tauri:', err);
        return [];
      }
    }

    if (!this.isNative()) {
      console.warn('Bluetooth scanning is only available on native platforms.');
      return [];
    }

    try {
      await BleClient.initialize();
      const devices: PrinterDevice[] = [];
      
      const device = await BleClient.requestDevice({
        // optionalServices: ['000018f0-0000-1000-8000-00805f9b34fb']
      });

      if (device) {
        devices.push({
          id: device.deviceId,
          name: device.name || 'Unknown Printer',
          address: device.deviceId,
          type: 'bluetooth',
          isConnected: false,
          width: 80,
          roles: []
        });
      }
      return devices;
    } catch (error) {
      console.error('Error scanning Bluetooth devices:', error);
      return [];
    }
  }

  /**
   * Print Raw ESC/POS commands with Queue management
   */
  public async printRaw(data: string, printer: PrinterDevice): Promise<boolean> {
    return new Promise((resolve) => {
        this.queue.push({ data, printer, resolve });
        this.processQueue();
    });
  }

  private async processQueue() {
    if (this.isProcessing || this.queue.length === 0) return;

    this.isProcessing = true;
    const job = this.queue.shift();

    if (!job) {
        this.isProcessing = false;
        return;
    }

    try {
        let success = false;

        // Route to Tauri Native Service if running in Tauri desktop environment
        const isTauri = (await import('../../utils/tauriUtils')).isTauriEnvironment();
        if (isTauri) {
            const { TauriPrinterService } = await import('./tauriPrinterService');
            if (job.printer.type === 'network') {
                const port = 9100; // Default ESC/POS thermal printer raw port
                const res = await TauriPrinterService.printNetwork(job.printer.address, port, job.data);
                success = res.success;
            } else if (job.printer.address && /^COM\d+/i.test(job.printer.address.trim())) {
                // Direct Serial / Bluetooth SPP COM port (e.g. COM3)
                const res = await TauriPrinterService.printSerial(job.printer.address.trim().toUpperCase(), job.data);
                success = res.success;
            } else {
                // USB / Local / Serial Windows spooler printer
                const targetPrinter = job.printer.address || job.printer.name;
                const res = await TauriPrinterService.printRaw(targetPrinter, job.data);
                success = res.success;
            }

        }
 else if (job.printer.type === 'local') {
            // Route to Local Server Node app if type is 'local'
            const { useLocalServerStore } = await import('../../store/useLocalServerStore');
            const localServerUrl = useLocalServerStore.getState().localServerUrl;
            
            try {
                const response = await fetch(`${localServerUrl}/api/system/print`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        printerName: job.printer.address, // address stores the Windows printer name
                        content: job.data,
                        title: 'Print Job'
                    })
                });
                const result = await response.json();
                success = result.success;
            } catch (err) {
                console.error('Failed to print via local server:', err);
                success = false;
            }
        } else if (!this.isNative()) {
            console.log('--- BROWSER PRINT SIMULATION ---');
            console.log('Printer:', job.printer.name);
            console.log('Data:', job.data);
            success = true;
        } else {
            if (job.printer.type === 'bluetooth') {
                const isConnected = await CapacitorThermalPrinter.isConnected();
                if (!isConnected) {
                    await CapacitorThermalPrinter.connect({ address: job.printer.address });
                }

                // Convert ESC/POS binary string to Uint8Array to prevent UTF-8 corruption during transmission
                const dataStr = job.data;
                const bytes = new Uint8Array(dataStr.length);
                for (let i = 0; i < dataStr.length; i++) {
                    bytes[i] = dataStr.charCodeAt(i) & 0xff;
                }

                await CapacitorThermalPrinter.begin();
                await CapacitorThermalPrinter.raw(bytes);
                await CapacitorThermalPrinter.write();
                await CapacitorThermalPrinter.disconnect();
                success = true;
            } else if (job.printer.type === 'network') {
                console.warn('Network printing (TCP/IP) is not supported natively by the current Capacitor plugin.');
                success = false;
            }
        }
        job.resolve(success);
    } catch (error) {
        console.error('Printing failed:', error);
        job.resolve(false);
    } finally {
        this.isProcessing = false;
        this.processQueue();
    }
  }

  /**
   * Test a printer connection
   */
  public async testPrinter(printer: PrinterDevice): Promise<boolean> {
      const testData = `\x1b\x40\x1b\x61\x01TEST PRINT\n${printer.name}\n${printer.address}\n\x1b\x61\x00Role: ${printer.roles.join(', ')}\nWidth: ${printer.width}mm\n\n\n\n\x1d\x56\x41\x00`;
      return this.printRaw(testData, printer);
  }
}

