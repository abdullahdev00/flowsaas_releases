import { create } from 'zustand';
import { persist } from 'zustand/middleware';
export interface PrinterDevice {
  id: string;
  name: string;
  address: string;
  type: 'bluetooth' | 'network' | 'usb' | 'local';
  isConnected: boolean;
  width: 58 | 80;
}

export type PrinterRole = 'counter' | 'kitchen' | 'bar' | 'pizza' | 'bakery' | 'grill';

export interface CategoryMapping {
  categoryName: string;
  role: PrinterRole;
}

interface PrinterState {
  savedPrinters: (PrinterDevice & { roles: PrinterRole[] })[];
  categoryMappings: Record<string, PrinterRole>; // Category Name -> Role
  addPrinter: (printer: PrinterDevice & { roles: PrinterRole[] }) => void;
  removePrinter: (id: string) => void;
  updatePrinter: (printer: PrinterDevice & { roles: PrinterRole[] }) => void;
  getPrintersByRole: (role: PrinterRole) => (PrinterDevice & { roles: PrinterRole[] })[];
  toggleRole: (id: string, role: PrinterRole) => void;
  setCategoryMapping: (categoryName: string, role: PrinterRole) => void;
}

export const usePrinterStore = create<PrinterState>()(
  persist(
    (set, get) => ({
      savedPrinters: [],
      categoryMappings: {},
      addPrinter: (printer) => 
        set((state) => ({ 
          savedPrinters: [...state.savedPrinters.filter(p => p.id !== printer.id), printer] 
        })),
      removePrinter: (id) => 
        set((state) => ({ 
          savedPrinters: state.savedPrinters.filter((p) => p.id !== id),
        })),
      updatePrinter: (printer) =>
        set((state) => ({
          savedPrinters: state.savedPrinters.map((p) => p.id === printer.id ? printer : p),
        })),
      getPrintersByRole: (role) => {
        return get().savedPrinters.filter(p => p.roles.includes(role));
      },
      toggleRole: (id, role) =>
        set((state) => ({
          savedPrinters: state.savedPrinters.map((p) => {
            if (p.id !== id) return p;
            const hasRole = p.roles.includes(role);
            return {
              ...p,
              roles: hasRole ? p.roles.filter(r => r !== role) : [...p.roles, role]
            };
          })
        })),
      setCategoryMapping: (categoryName, role) =>
        set((state) => ({
          categoryMappings: {
            ...state.categoryMappings,
            [categoryName]: role
          }
        })),
    }),
    {
      name: 'printer-storage',
    }
  )
);
