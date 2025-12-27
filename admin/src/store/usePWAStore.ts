import { create } from 'zustand';

interface PWAStore {
    deferredPrompt: any;
    isInstallable: boolean;
    setDeferredPrompt: (prompt: any) => void;
    clearPrompt: () => void;
}

export const usePWAStore = create<PWAStore>((set) => ({
    deferredPrompt: null,
    isInstallable: false,
    setDeferredPrompt: (prompt: any) => set({ deferredPrompt: prompt, isInstallable: true }),
    clearPrompt: () => set({ deferredPrompt: null, isInstallable: false }),
}));
