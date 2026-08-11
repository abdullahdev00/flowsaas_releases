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
  private lastConnectedAddress: string | null = null;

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
      // Initialize BleClient to request Android runtime Bluetooth & Location permissions
      try {
        await BleClient.initialize();
      } catch (e) {
        console.warn('BleClient initialize warning:', e);
      }

      const devices: PrinterDevice[] = [];
      const addedAddresses = new Set<string>();

      // Register discovery listener on CapacitorThermalPrinter native plugin
      let listenerHandle: any = null;
      try {
        listenerHandle = await CapacitorThermalPrinter.addListener('discoverDevices', ({ devices: discDevices }) => {
          discDevices.forEach(d => {
            if (d.address && !addedAddresses.has(d.address)) {
              addedAddresses.add(d.address);
              devices.push({
                id: `bt-${d.address}`,
                name: d.name || 'Bluetooth Thermal Printer',
                address: d.address,
                type: 'bluetooth',
                isConnected: false,
                width: 80,
                roles: []
              });
            }
          });
        });

        // Start scanning via native thermal printer plugin
        await CapacitorThermalPrinter.startScan();
        // Wait 4 seconds for devices to be discovered
        await new Promise(resolve => setTimeout(resolve, 4000));
        await CapacitorThermalPrinter.stopScan();
      } catch (scanErr) {
        console.error('CapacitorThermalPrinter scan error:', scanErr);
      } finally {
        if (listenerHandle && typeof listenerHandle.remove === 'function') {
          await listenerHandle.remove();
        }
      }

      // Fallback: If no devices found via startScan, try BLE requestDevice picker
      if (devices.length === 0) {
        try {
          const device = await BleClient.requestDevice({});
          if (device && device.deviceId && !addedAddresses.has(device.deviceId)) {
            devices.push({
              id: `bt-${device.deviceId}`,
              name: device.name || 'Bluetooth Printer',
              address: device.deviceId,
              type: 'bluetooth',
              isConnected: false,
              width: 80,
              roles: []
            });
          }
        } catch (bleErr) {
          console.warn('BLE requestDevice skipped or cancelled:', bleErr);
        }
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
                try {
                    const targetAddress = job.printer.address;
                    let isConnected = false;

                    try {
                        isConnected = await CapacitorThermalPrinter.isConnected();
                    } catch (_) {
                        isConnected = false;
                    }

                    // Re-connect only if disconnected or if switching to a different printer address
                    if (!isConnected || this.lastConnectedAddress !== targetAddress) {
                        if (isConnected && this.lastConnectedAddress !== targetAddress) {
                            try {
                                await CapacitorThermalPrinter.disconnect();
                            } catch (_) {}
                        }

                        const conn = await CapacitorThermalPrinter.connect({ address: targetAddress });
                        if (conn === null) {
                            console.error('Failed to connect to Bluetooth printer:', targetAddress);
                            this.lastConnectedAddress = null;
                            job.resolve(false);
                            return;
                        }
                        this.lastConnectedAddress = targetAddress;
                    }

                    // Convert ESC/POS binary string to Uint8Array to prevent UTF-8 corruption during transmission
                    const dataStr = job.data;
                    const bytes = new Uint8Array(dataStr.length);
                    for (let i = 0; i < dataStr.length; i++) {
                        bytes[i] = dataStr.charCodeAt(i) & 0xff;
                    }

                    CapacitorThermalPrinter.begin();
                    CapacitorThermalPrinter.raw(Array.from(bytes));
                    await CapacitorThermalPrinter.write();
                    success = true;
                } catch (err) {
                    console.error('Capacitor Bluetooth print error:', err);
                    this.lastConnectedAddress = null;
                    try {
                        await CapacitorThermalPrinter.disconnect();
                    } catch (_) {}
                    success = false;
                }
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

