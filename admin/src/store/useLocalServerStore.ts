import { create } from 'zustand';

interface LocalServerState {
    isLocalFirst: boolean;
    localServerIp: string;
    isServerOnline: boolean;
    autoSync: boolean; // 🔄 New: Controls automatic synchronization
    setLocalFirst: (enabled: boolean) => void;
    setLocalServerIp: (ip: string) => void;
    setServerOnline: (online: boolean) => void;
    setAutoSync: (enabled: boolean) => void;
}

export const useLocalServerStore = create<LocalServerState>((set, get) => ({
    isLocalFirst: localStorage.getItem('local_first_mode') === 'true',
    localServerIp: localStorage.getItem('local_server_ip') || 'localhost',
    isServerOnline: false,
    autoSync: localStorage.getItem('local_auto_sync') !== 'false', // Default to true if not explicitly set to false
    
    setLocalFirst: (enabled) => {
        if (get().isLocalFirst === enabled) return;
        localStorage.setItem('local_first_mode', String(enabled));
        set({ isLocalFirst: enabled });
    },
    
    setLocalServerIp: (ip) => {
        if (get().localServerIp === ip) return;
        localStorage.setItem('local_server_ip', ip);
        set({ localServerIp: ip });
    },
    
    setServerOnline: (online) => {
        if (get().isServerOnline === online) return;
        set({ isServerOnline: online });
    },
    
    setAutoSync: (enabled) => {
        if (get().autoSync === enabled) return;
        localStorage.setItem('local_auto_sync', String(enabled));
        set({ autoSync: enabled });
    },
}));
