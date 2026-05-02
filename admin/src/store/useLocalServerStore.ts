import { create } from 'zustand';

interface LocalServerState {
    isLocalFirst: boolean;
    localServerIp: string;
    isServerOnline: boolean;
    broadcastedIp: string;
    lastBroadcastTime: string | null;
    detectedInterface: string | null;
    detectedIps: { address: string; name: string }[];
    autoSync: boolean;
    autoDiscover: boolean;
    deviceRole: 'server' | 'client';
    isForceLocal: boolean;
    setForceLocal: (enabled: boolean) => void;
    setLocalFirst: (enabled: boolean) => void;
    setLocalServerIp: (ip: string) => void;
    setServerOnline: (online: boolean) => void;
    setAutoSync: (enabled: boolean) => void;
    setAutoDiscover: (enabled: boolean) => void;
    setDeviceRole: (role: 'server' | 'client') => void;
    setBroadcastedIp: (ip: string) => void;
    setLastBroadcastTime: (time: string | null) => void;
    setDetectedInterface: (name: string | null) => void;
    setDetectedIps: (ips: { address: string; name: string }[]) => void;
}

export const useLocalServerStore = create<LocalServerState>((set, get) => ({
    isLocalFirst: localStorage.getItem('local_first_mode') === 'true',
    isForceLocal: localStorage.getItem('local_force_mode') === 'true',
    localServerIp: localStorage.getItem('local_server_ip') || 'localhost',
    broadcastedIp: localStorage.getItem('local_broadcasted_ip') || '',
    lastBroadcastTime: localStorage.getItem('local_last_broadcast_time') || null,
    detectedInterface: null,
    detectedIps: [],
    isServerOnline: false,
    autoSync: localStorage.getItem('local_auto_sync') !== 'false',
    autoDiscover: localStorage.getItem('local_auto_discover') !== 'false',
    deviceRole: (localStorage.getItem('local_device_role') as 'server' | 'client') || (!!window.isElectron ? 'server' : 'client'),
    
    setLocalFirst: (enabled) => {
        if (get().isLocalFirst === enabled) return;
        localStorage.setItem('local_first_mode', String(enabled));
        set({ isLocalFirst: enabled });
    },

    setForceLocal: (enabled) => {
        if (get().isForceLocal === enabled) return;
        localStorage.setItem('local_force_mode', String(enabled));
        set({ isForceLocal: enabled });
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

    setAutoDiscover: (enabled) => {
        if (get().autoDiscover === enabled) return;
        localStorage.setItem('local_auto_discover', String(enabled));
        set({ autoDiscover: enabled });
    },

    setDeviceRole: (role) => {
        if (get().deviceRole === role) return;
        localStorage.setItem('local_device_role', role);
        set({ deviceRole: role });
    },

    setBroadcastedIp: (ip) => {
        if (get().broadcastedIp === ip) return;
        localStorage.setItem('local_broadcasted_ip', ip);
        set({ broadcastedIp: ip });
    },

    setLastBroadcastTime: (time) => {
        if (get().lastBroadcastTime === time) return;
        if (time) localStorage.setItem('local_last_broadcast_time', time);
        else localStorage.removeItem('local_last_broadcast_time');
        set({ lastBroadcastTime: time });
    },

    setDetectedInterface: (name) => {
        set({ detectedInterface: name });
    },

    setDetectedIps: (ips) => {
        set({ detectedIps: ips });
    },
}));
