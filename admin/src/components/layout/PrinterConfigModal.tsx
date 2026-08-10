import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Printer, Bluetooth, Wifi, Plus, Trash2, RefreshCcw, Scan, Settings2, Monitor } from 'lucide-react';
import { PrintingService } from '../../services/printing/PrintingService';
import { usePrinterStore, type PrinterDevice, type PrinterRole } from '../../store/usePrinterStore';
import { useNotificationStore } from '../../store/useNotificationStore';
import { useLocalServerStore } from '../../store/useLocalServerStore';
import { useMenuStore } from '../../store/useMenuStore';
import { ReceiptGenerator } from '../../services/printing/ReceiptGenerator';
import { VideoIconButton } from '../common/VideoIconButton';
import { usePlan } from '../../context/PlanContext';
import { isTauriEnvironment } from '../../utils/tauriUtils';


interface PrinterConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PrinterConfigModal: React.FC<PrinterConfigModalProps> = ({ isOpen, onClose }) => {
  const { plan } = usePlan();
  const isRestaurant = !plan?.businessType || plan?.businessType.toLowerCase() === 'restaurant';
  const [isScanning, setIsScanning] = useState(false);
  const [ipAddress, setIpAddress] = useState('');
  const [printerName, setPrinterName] = useState('');
  const [activeTab, setActiveTab] = useState<'saved' | 'add'>('saved');

  const { savedPrinters, addPrinter, removePrinter, updatePrinter, toggleRole } = usePrinterStore();
  const { sync, unsync } = useMenuStore();
  const { addNotification } = useNotificationStore();
  const { isServerOnline, localServerUrl, isPrintBridgeEnabled, isPrintBridgeOnline } = useLocalServerStore();
  const isTauri = isTauriEnvironment();
  const canScanLocalPrinters = isTauri || isServerOnline || (isPrintBridgeEnabled && isPrintBridgeOnline);
  const printingService = PrintingService.getInstance();

  const [isScanningLocal, setIsScanningLocal] = useState(false);
  const [localPrinters, setLocalPrinters] = useState<string[]>([]);
  const [discoveredBtPorts, setDiscoveredBtPorts] = useState<PrinterDevice[]>([]);

  useEffect(() => {
    if (isOpen) {
      sync('printer-modal');
    } else {
      unsync('printer-modal');
    }
  }, [isOpen, sync, unsync]);

  if (!isOpen) return null;

  const handleScanBluetooth = async () => {
    setIsScanning(true);
    setDiscoveredBtPorts([]);
    try {
      const devices = await printingService.scanBluetoothPrinters();
      if (devices.length > 0) {
        if (isTauri) {
          setDiscoveredBtPorts(devices);
          addNotification({ title: 'Success', message: `Discovered ${devices.length} Serial / Bluetooth ports`, type: 'success' });
        } else {
          devices.forEach(d => {
              if (!savedPrinters.find(p => p.id === d.id)) {
                  addPrinter({ ...d, roles: ['counter'], width: 80 });
              }
          });
          addNotification({ title: 'Success', message: 'Bluetooth printer added', type: 'success' });
        }
      } else {
        addNotification({ title: 'No Devices', message: 'No Bluetooth devices or COM ports found', type: 'info' });
      }
    } catch (error) {
      addNotification({ title: 'Error', message: 'Bluetooth Scan failed', type: 'error' });
    } finally {
      setIsScanning(false);
    }
  };

  const handleAddManualPrinter = () => {
    if (!ipAddress || !printerName) {
      addNotification({ title: 'Missing Info', message: 'Please enter Address and Name', type: 'error' });
      return;
    }

    const isComPort = /^COM\d+/i.test(ipAddress.trim());

    const newPrinter: PrinterDevice & { roles: PrinterRole[] } = {
      id: `${isComPort ? 'bt' : 'net'}-${Date.now()}`,
      name: printerName,
      address: ipAddress.trim(),
      type: isComPort ? 'bluetooth' : 'network',
      isConnected: false,
      width: 80,
      roles: ['counter']
    };

    addPrinter(newPrinter);
    setIpAddress('');
    setPrinterName('');
    setActiveTab('saved');
    addNotification({ title: 'Success', message: `${isComPort ? 'Bluetooth COM Port' : 'Network'} printer registered`, type: 'success' });
  };


  const handleScanLocalPrinters = async () => {
    if (!canScanLocalPrinters) {
      addNotification({ title: 'Error', message: 'No print server connected. Enable Print Bridge or run in Desktop App.', type: 'error' });
      return;
    }

    setIsScanningLocal(true);
    try {
      if (isTauri) {
        const { TauriPrinterService } = await import('../../services/printing/tauriPrinterService');
        const printers = await TauriPrinterService.getPrinters();
        const printerNames = printers.map(p => p.name);
        setLocalPrinters(printerNames);
        if (printerNames.length === 0) {
          addNotification({ title: 'No Printers', message: 'No printers found', type: 'info' });
        } else {
          addNotification({ title: 'Success', message: `Found ${printerNames.length} printers`, type: 'success' });
        }
      } else if (localServerUrl) {
        const response = await fetch(`${localServerUrl}/api/system/printers`);
        if (!response.ok) throw new Error('Failed to fetch printers');
        const data = await response.json();
        setLocalPrinters(data.printers || []);
        if (data.printers?.length === 0) {
          addNotification({ title: 'No Printers', message: 'No system printers found', type: 'info' });
        } else {
          addNotification({ title: 'Success', message: `Found ${data.printers?.length} system printers`, type: 'success' });
        }
      }
    } catch (error) {
      console.error('Scan error:', error);
      addNotification({ title: 'Scan Failed', message: 'Failed to scan local printers', type: 'error' });
    } finally {
      setIsScanningLocal(false);
    }
  };

  const handleAddLocalPrinter = (name: string) => {
    const newPrinter: PrinterDevice & { roles: PrinterRole[] } = {
      id: `local-${Date.now()}`,
      name: name,
      address: name, // The backend uses the name for Out-Printer
      type: 'local',
      isConnected: true,
      width: 80,
      roles: ['counter']
    };

    addPrinter(newPrinter);
    setLocalPrinters(prev => prev.filter(p => p !== name));
    addNotification({ title: 'Success', message: 'Local printer registered', type: 'success' });
  };

  const handleTestPrint = async (printer: any) => {
    try {
        const testData = ReceiptGenerator.generateKOT({
            orderNumber: 'TEST',
            items: [{ title: 'STATION TEST', quantity: 1, category: 'Test' }],
            kitchenInstructions: 'Routing logic online. Hardware verified.'
        }, { width: printer.width }, printer.roles[0] || 'kitchen', {});
        
        const success = await printingService.printRaw(testData, printer);
        if (success) {
            addNotification({ title: 'Test Success', message: 'Test print sent successfully', type: 'success' });
        } else {
            const isCom = /^COM\d+/i.test(printer.address || '');
            const msg = isCom 
              ? `Could not print to ${printer.address}. Windows creates 2 COM ports (Ingoing/Outgoing). Try testing the other COM port or install Speed-X driver in Windows.` 
              : 'Could not print. Check printer connection.';
            addNotification({ title: 'Test Failed', message: msg, type: 'error' });
        }
    } catch (err) {
        addNotification({ title: 'Error', message: 'Print command failed', type: 'error' });
    }
  };


  return createPortal(
    <div 
        className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-300"
        onClick={onClose}
    >
      <div 
        className="bg-surface border border-border-subtle w-full max-w-xl rounded-2xl md:rounded-3xl shadow-[0_16px_40px_-12px_rgba(0,0,0,0.8)] overflow-hidden animate-in zoom-in-95 duration-300 flex flex-col max-h-[85vh] mx-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-border-subtle flex items-center justify-between bg-gradient-to-r from-primary/5 via-surface to-primary/10 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center border border-primary/20 shadow-inner">
              <Printer className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h2 className="text-base font-black text-text-main tracking-tight uppercase leading-none mb-0.5">Hardware Studio</h2>
              <p className="text-[9px] text-text-muted font-bold tracking-[0.1em] uppercase opacity-70">Printer Ecosystem Control</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <VideoIconButton videoId="printer_setup_guide" size="sm" title="Printer Connection Tutorial Video" />
            <button 
              onClick={onClose}
              className="w-8 h-8 flex items-center justify-center hover:bg-surface-light rounded-full transition-all active:scale-95 text-text-muted hover:text-text-main border border-transparent hover:border-border-subtle"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

        </div>

        {/* Navigation Tabs */}
        <div className="px-5 pt-4 shrink-0">
          <div className="flex p-1 bg-dark/50 rounded-xl border border-border-subtle gap-1">
            {[
              { id: 'saved', label: 'Saved Devices', icon: Settings2 },
              { id: 'add', label: 'Add New', icon: Plus }
            ].map(tab => (
              <button 
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex-1 py-2 px-2 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all active:scale-[0.98] flex items-center justify-center gap-1.5 ${activeTab === tab.id ? 'bg-primary text-black shadow-md shadow-primary/20 scale-[1.02]' : 'text-text-muted hover:bg-surface-light hover:text-text-body'}`}
              >
                <tab.icon className="w-3.5 h-3.5" /> <span className="hidden sm:inline">{tab.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Content Area */}
        <div className="p-5 overflow-y-auto custom-scrollbar flex-1 min-h-0">
          {activeTab === 'saved' ? (
            <div className="space-y-4">
              {savedPrinters.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 px-4 text-center">
                  <div className="w-16 h-16 bg-surface-light rounded-full flex items-center justify-center mb-4 border border-border-subtle">
                    <Printer className="w-8 h-8 text-text-muted/30" />
                  </div>
                  <h3 className="text-base font-bold text-text-main mb-1.5">No Printers Configured</h3>
                  <p className="text-xs text-text-muted max-w-[260px] leading-relaxed">
                    Start by registering a network or Bluetooth thermal printer to handle receipts and KOTs.
                  </p>
                  <button 
                    onClick={() => setActiveTab('add')}
                    className="mt-5 px-5 py-2.5 bg-surface-light hover:bg-primary hover:text-black rounded-lg text-[10px] font-black uppercase tracking-wider transition-all active:scale-95 border border-border-subtle hover:border-primary"
                  >
                    Register First Device
                  </button>
                </div>
              ) : (
                savedPrinters.map((printer) => (
                  <div 
                    key={printer.id}
                    className="p-4 rounded-2xl border border-border-subtle bg-surface-light hover:bg-surface hover:shadow-lg transition-all group relative overflow-hidden"
                  >
                    {/* Status Indicator */}
                    <div className="absolute top-0 right-0 p-1.5">
                        <div className={`w-1.5 h-1.5 rounded-full ${printer.isConnected ? 'bg-success shadow-[0_0_8px_rgba(16,185,129,0.5)]' : 'bg-text-muted/30'}`}></div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-4">
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          printer.type === 'bluetooth' ? 'bg-blue-500/10 text-blue-500' : 
                          printer.type === 'local' ? 'bg-purple-500/10 text-purple-500' :
                          'bg-primary/10 text-primary'
                        } border border-current/20`}>
                          {printer.type === 'bluetooth' && <Bluetooth className="w-5 h-5" />}
                          {printer.type === 'local' && <Monitor className="w-5 h-5" />}
                          {printer.type === 'network' && <Wifi className="w-5 h-5" />}
                        </div>
                        <div>
                          <div className="text-sm font-bold text-text-main flex items-center gap-2 mb-0.5">
                            <span className="truncate max-w-[140px] sm:max-w-[180px]">{printer.name}</span>
                            <span className={`text-[8px] px-1.5 py-0.5 rounded uppercase tracking-wider font-bold shrink-0 ${
                              printer.type === 'bluetooth' ? 'bg-blue-500/10 text-blue-500' : 
                              printer.type === 'local' ? 'bg-purple-500/10 text-purple-500' :
                              'bg-primary/10 text-primary'
                            }`}>
                                {printer.type}
                            </span>
                          </div>
                          <div className="text-[10px] text-text-muted font-mono tracking-tight opacity-80">{printer.address}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 self-end sm:self-auto">
                        <button 
                          onClick={() => handleTestPrint(printer)}
                          className="w-8 h-8 flex items-center justify-center bg-surface border border-border-subtle hover:bg-primary hover:text-black rounded-lg text-text-muted transition-all active:scale-95 group-hover:shadow-sm"
                          title="Test Print"
                        >
                          <RefreshCcw className="w-3.5 h-3.5" />
                        </button>
                        <button 
                          onClick={() => removePrinter(printer.id)}
                          className="w-8 h-8 flex items-center justify-center bg-surface border border-border-subtle hover:bg-danger hover:text-white rounded-lg text-text-muted transition-all active:scale-95"
                          title="Remove Device"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-4">
                      {/* Width Selection */}
                      <div className="pt-2 flex items-center justify-between">
                        <label className="text-[9px] font-bold text-text-muted uppercase tracking-wider px-1">Paper Width</label>
                        <div className="flex gap-1 p-0.5 bg-surface rounded-lg border border-border-subtle">
                          {[58, 80].map(w => (
                            <button
                              key={w}
                              onClick={() => updatePrinter({ ...printer, width: w as 58 | 80 })}
                              className={`px-3 py-1 rounded-md text-[10px] font-bold transition-all active:scale-95 ${printer.width === w ? 'bg-primary text-black' : 'text-text-muted hover:text-text-main'}`}
                            >
                              {w}MM
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Role Selection */}
                      <div className="pt-2 space-y-2">
                        <label className="text-[9px] font-bold text-text-muted uppercase tracking-wider px-1">Active Roles (Where to print?)</label>
                        <div className="grid grid-cols-2 gap-2">
                          {[
                            { id: 'counter', label: 'Counter/Receipt' },
                            ...(isRestaurant ? [{ id: 'kitchen', label: 'Kitchen/KOT' }] : [])
                          ].map(role => (
                            <button
                              key={role.id}
                              onClick={() => toggleRole(printer.id, role.id as PrinterRole)}
                              className={`px-3 py-2.5 rounded-xl text-[9px] font-black uppercase transition-all border ${
                                printer.roles.includes(role.id as PrinterRole) 
                                ? 'bg-primary/20 border-primary text-primary shadow-[0_0_10px_rgba(var(--primary-rgb),0.1)]' 
                                : 'bg-surface border-border-subtle text-text-muted hover:border-text-muted/30'
                              }`}
                            >
                              {role.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-300">
              {/* Bluetooth Scan Section */}
              <div className="space-y-3">
                <div className="flex items-center gap-1.5 px-1">
                    <Bluetooth className="w-3.5 h-3.5 text-primary" />
                    <label className="text-[9px] font-bold text-text-muted uppercase tracking-wider">Mobile Direct Connect</label>
                </div>
                <button 
                  onClick={handleScanBluetooth}
                  disabled={isScanning}
                  className="w-full py-5 bg-surface-light hover:bg-primary hover:text-black text-text-main rounded-2xl font-bold uppercase text-[11px] tracking-wider transition-all active:scale-[0.98] border border-border-subtle hover:border-primary disabled:opacity-50 flex flex-col items-center justify-center gap-3 group"
                >
                  <div className={`p-3 rounded-full bg-surface border border-border-subtle transition-transform group-hover:scale-110 ${isScanning ? 'animate-pulse' : ''}`}>
                    {isScanning ? <RefreshCcw className="w-5 h-5 animate-spin" /> : <Scan className="w-5 h-5 text-primary" />}
                  </div>
                  {isScanning ? 'Scanning for Hardware...' : 'Scan Bluetooth Devices'}
                </button>

                {discoveredBtPorts.length > 0 && (
                  <div className="bg-dark/30 rounded-xl border border-border-subtle overflow-hidden animate-in slide-in-from-top-2">
                    <div className="px-3 py-2 bg-surface-light border-b border-border-subtle flex justify-between items-center">
                        <span className="text-[8px] font-black uppercase text-text-muted">Discovered Bluetooth / COM Ports</span>
                        <button onClick={() => setDiscoveredBtPorts([])} className="text-[8px] text-primary uppercase font-bold hover:underline">Clear</button>
                    </div>
                    <div className="max-h-[150px] overflow-y-auto custom-scrollbar">
                      {discoveredBtPorts.map(dev => (
                        <div key={dev.id} className="px-4 py-2.5 border-b border-border-subtle last:border-0 flex items-center justify-between hover:bg-primary/5 group">
                          <div className="flex flex-col">
                            <span className="text-xs font-bold text-text-main truncate max-w-[200px]">{dev.name}</span>
                            <span className="text-[8px] text-text-muted uppercase">Port: {dev.address}</span>
                          </div>
                          <button 
                            onClick={() => {
                              addPrinter({ ...dev, roles: ['counter'], width: 80 });
                              setDiscoveredBtPorts(prev => prev.filter(p => p.id !== dev.id));
                              addNotification({ title: 'Success', message: `Added ${dev.address}`, type: 'success' });
                            }}
                            className="px-3 py-1 bg-primary text-black rounded-lg text-[9px] font-black uppercase transition-all hover:scale-105 active:scale-95"
                          >
                            Add
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>


              <div className="relative py-1">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-border-subtle"></div>
                </div>
                <div className="relative flex justify-center">
                  <span className="bg-surface px-3 text-[9px] font-bold uppercase text-text-muted tracking-wider">Local System Discovery</span>
                </div>
              </div>

              {/* Local Server Scan Section */}
              <div className="space-y-3">
                <button 
                  onClick={handleScanLocalPrinters}
                  disabled={isScanningLocal || !canScanLocalPrinters}
                  className={`w-full py-4 rounded-2xl font-bold uppercase text-[10px] tracking-wider transition-all active:scale-[0.98] border border-border-subtle flex items-center justify-center gap-3 group ${canScanLocalPrinters ? 'bg-surface-light hover:bg-primary hover:text-black hover:border-primary' : 'bg-surface-light opacity-50 cursor-not-allowed'}`}
                >
                  {isScanningLocal ? <RefreshCcw className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4 text-primary" />}
                  {!canScanLocalPrinters ? 'No Print Server Connected' : isScanningLocal ? 'Scanning Printers...' : 'Scan System Printers'}
                </button>

                {localPrinters.length > 0 && (
                  <div className="bg-dark/30 rounded-xl border border-border-subtle overflow-hidden animate-in slide-in-from-top-2">
                    <div className="px-3 py-2 bg-surface-light border-b border-border-subtle flex justify-between items-center">
                        <span className="text-[8px] font-black uppercase text-text-muted">Discovered Printers</span>
                        <button onClick={() => setLocalPrinters([])} className="text-[8px] text-primary uppercase font-bold hover:underline">Clear</button>
                    </div>
                    <div className="max-h-[150px] overflow-y-auto custom-scrollbar">
                      {localPrinters.map(name => (
                        <div key={name} className="px-4 py-2.5 border-b border-border-subtle last:border-0 flex items-center justify-between hover:bg-primary/5 group">
                          <div className="flex flex-col">
                            <span className="text-xs font-bold text-text-main truncate max-w-[200px]">{name}</span>
                            <span className="text-[8px] text-text-muted uppercase">System Printer</span>
                          </div>
                          <button 
                            onClick={() => handleAddLocalPrinter(name)}
                            className="px-3 py-1 bg-primary text-black rounded-lg text-[9px] font-black uppercase transition-all hover:scale-105 active:scale-95"
                          >
                            Add
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="relative py-1">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-border-subtle"></div>
                </div>
                <div className="relative flex justify-center">
                  <span className="bg-surface px-3 text-[9px] font-bold uppercase text-text-muted tracking-wider">Manual IP / COM Hookup</span>
                </div>
              </div>

              {/* IP / Serial COM Input Section */}
              <div className="grid grid-cols-1 gap-4">
                <div className="space-y-1.5 px-1">
                  <label className="block text-[9px] font-bold text-text-muted uppercase tracking-wider">Device Name</label>
                  <input 
                    type="text" 
                    value={printerName}
                    onChange={(e) => setPrinterName(e.target.value)}
                    placeholder="e.g. Main Kitchen Printer / BT POS Printer"
                    className="w-full bg-surface-light border border-border-subtle rounded-xl px-4 py-2.5 text-text-main text-xs focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all placeholder:text-text-muted/30"
                  />
                </div>
                <div className="space-y-1.5 px-1">
                  <label className="block text-[9px] font-bold text-text-muted uppercase tracking-wider">Address (IP Address or COM Port)</label>
                  <input 
                    type="text" 
                    value={ipAddress}
                    onChange={(e) => setIpAddress(e.target.value)}
                    placeholder="192.168.1.100 or COM3"
                    className="w-full bg-surface-light border border-border-subtle rounded-xl px-4 py-2.5 text-text-main text-xs font-mono focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all placeholder:text-text-muted/30"
                  />
                </div>
                <button 
                  onClick={handleAddManualPrinter}
                  className="w-full py-3.5 bg-primary text-black rounded-xl font-bold uppercase text-[11px] tracking-wider transition-all active:scale-[0.98] hover:bg-primary-dark flex items-center justify-center gap-2 shadow-lg shadow-primary/20 mt-1"
                >
                  <Plus className="w-4 h-4" /> Register Printer (Network / Bluetooth COM)
                </button>
              </div>

            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-surface-light border-t border-border-subtle flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-1.5 h-1.5 bg-success rounded-full animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.5)]"></div>
            <span className="text-[9px] font-bold text-text-muted uppercase tracking-wider">Hardware Controller Online</span>
          </div>
          <span className="text-[9px] text-text-muted/50 font-bold tracking-tight">HYBRID CORE v2.0 • HAFIZSONS</span>
        </div>
      </div>
    </div>,
    document.body
  );
};

