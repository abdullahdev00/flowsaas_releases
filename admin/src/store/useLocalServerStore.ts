import { create } from 'zustand';

// Helper to derive the correct server URL based on active mode priority
function deriveServerUrl(mongoEnabled: boolean, mongoIp: string, printBridgeEnabled: boolean, printBridgeIp: string, localServerIp: string): string {
    if (mongoEnabled) return `http://${mongoIp}:3001`;
    if (printBridgeEnabled) return `http://${printBridgeIp}:3001`;
    return `http://${localServerIp || 'localhost'}:3001`;
}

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
    isLocalServerEnabled: boolean;
    isMongoLocalEnabled: boolean;
    isMongoOnline: boolean;
    mongoIp: string;
    localServerUrl: string;
    // Print Bridge (print-only connection to TechDine server)
    isPrintBridgeEnabled: boolean;
    printBridgeIp: string;
    isPrintBridgeOnline: boolean;
    isSqliteLocalEnabled: boolean;
    isTauriSqliteEnabled: boolean;
    isSqliteCloudSyncEnabled: boolean;
    connectionMode: 'direct' | 'tunnel';
    databaseType: 'mongodb' | 'sqlite';
    setConnectionMode: (mode: 'direct' | 'tunnel') => void;
    setDatabaseType: (type: 'mongodb' | 'sqlite') => void;
    setForceLocal: (enabled: boolean) => void;
    setLocalServerEnabled: (enabled: boolean) => void;
    setMongoLocalEnabled: (enabled: boolean) => void;
    setMongoOnline: (online: boolean) => void;
    setMongoIp: (ip: string) => void;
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
    setPrintBridgeEnabled: (enabled: boolean) => void;
    setPrintBridgeIp: (ip: string) => void;
    setPrintBridgeOnline: (online: boolean) => void;
    setSqliteLocalEnabled: (enabled: boolean) => void;
    setTauriSqliteEnabled: (enabled: boolean) => void;
    setSqliteCloudSyncEnabled: (enabled: boolean) => void;
}

export const useLocalServerStore = create<LocalServerState>((set, get) => ({
    isLocalFirst: localStorage.getItem('local_first_mode') === 'true',
    isForceLocal: localStorage.getItem('local_force_mode') === 'true',
    isLocalServerEnabled: localStorage.getItem('local_server_enabled') === 'true',
    isMongoLocalEnabled: localStorage.getItem('mongo_local_enabled') === 'true',
    isMongoOnline: false,
    mongoIp: localStorage.getItem('mongo_ip') || 'localhost',
    localServerUrl: deriveServerUrl(
        localStorage.getItem('mongo_local_enabled') === 'true',
        localStorage.getItem('mongo_ip') || 'localhost',
        localStorage.getItem('print_bridge_enabled') === 'true',
        localStorage.getItem('print_bridge_ip') || 'localhost',
        localStorage.getItem('local_server_ip') || 'localhost'
    ),
    localServerIp: localStorage.getItem('local_server_ip') || 'localhost',
    broadcastedIp: localStorage.getItem('local_broadcasted_ip') || '',
    lastBroadcastTime: localStorage.getItem('local_last_broadcast_time') || null,
    detectedInterface: null,
    detectedIps: [],
    isServerOnline: false,
    autoSync: localStorage.getItem('local_auto_sync') !== 'false',
    autoDiscover: localStorage.getItem('local_auto_discover') !== 'false',
    deviceRole: (localStorage.getItem('local_device_role') as 'server' | 'client') || 'client',
    // Print Bridge state
    isPrintBridgeEnabled: localStorage.getItem('print_bridge_enabled') === 'true',
    printBridgeIp: localStorage.getItem('print_bridge_ip') || 'localhost',
    isPrintBridgeOnline: false,
    isSqliteLocalEnabled: localStorage.getItem('sqlite_local_enabled') === 'true',
    isTauriSqliteEnabled: localStorage.getItem('tauri_sqlite_enabled') === 'true',
    isSqliteCloudSyncEnabled: localStorage.getItem('sqlite_cloud_sync_enabled') !== 'false',
    connectionMode: (localStorage.getItem('techdine_connection_mode') as 'direct' | 'tunnel') || 'direct',
    databaseType: (localStorage.getItem('local_database_type') as 'mongodb' | 'sqlite') || 'mongodb',
    setConnectionMode: (mode) => {
        if (get().connectionMode === mode) return;
        localStorage.setItem('techdine_connection_mode', mode);
        set({ connectionMode: mode });
    },
    setDatabaseType: (type) => {
        if (get().databaseType === type) return;
        localStorage.setItem('local_database_type', type);
        set({ databaseType: type });
    },
    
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

    setLocalServerEnabled: (enabled) => {
        if (get().isLocalServerEnabled === enabled) return;
        localStorage.setItem('local_server_enabled', String(enabled));
        set({ isLocalServerEnabled: enabled });
    },

    setMongoLocalEnabled: (enabled) => {
        if (get().isMongoLocalEnabled === enabled) return;
        localStorage.setItem('mongo_local_enabled', String(enabled));
        const s = get();
        set({ 
            isMongoLocalEnabled: enabled,
            localServerUrl: deriveServerUrl(enabled, s.mongoIp, s.isPrintBridgeEnabled, s.printBridgeIp, s.localServerIp)
        });
    },
    
    setMongoOnline: (online) => {
        if (get().isMongoOnline === online) return;
        set({ isMongoOnline: online });
    },
    
    setMongoIp: (ip) => {
        if (get().mongoIp === ip) return;
        localStorage.setItem('mongo_ip', ip);
        const s = get();
        set({ mongoIp: ip, localServerUrl: deriveServerUrl(s.isMongoLocalEnabled, ip, s.isPrintBridgeEnabled, s.printBridgeIp, s.localServerIp) });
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

    // Print Bridge setters
    setPrintBridgeEnabled: (enabled) => {
        if (get().isPrintBridgeEnabled === enabled) return;
        localStorage.setItem('print_bridge_enabled', String(enabled));
        const s = get();
        set({ 
            isPrintBridgeEnabled: enabled,
            localServerUrl: deriveServerUrl(s.isMongoLocalEnabled, s.mongoIp, enabled, s.printBridgeIp, s.localServerIp)
        });
    },

    setPrintBridgeIp: (ip) => {
        if (get().printBridgeIp === ip) return;
        localStorage.setItem('print_bridge_ip', ip);
        const s = get();
        set({ 
            printBridgeIp: ip,
            localServerUrl: deriveServerUrl(s.isMongoLocalEnabled, s.mongoIp, s.isPrintBridgeEnabled, ip, s.localServerIp)
        });
    },

    setPrintBridgeOnline: (online) => {
        if (get().isPrintBridgeOnline === online) return;
        set({ isPrintBridgeOnline: online });
    },

    setSqliteLocalEnabled: (enabled) => {
        if (get().isSqliteLocalEnabled === enabled) return;
        localStorage.setItem('sqlite_local_enabled', String(enabled));
        set({ isSqliteLocalEnabled: enabled });
    },

    setTauriSqliteEnabled: (enabled) => {
        localStorage.setItem('tauri_sqlite_enabled', String(enabled));
        localStorage.setItem('sqlite_local_enabled', String(enabled));
        if (enabled) {
            localStorage.setItem('local_database_type', 'sqlite');
            set({ 
                isTauriSqliteEnabled: true,
                isSqliteLocalEnabled: true,
                databaseType: 'sqlite',
                isMongoLocalEnabled: false,
                isLocalServerEnabled: false,
                isPrintBridgeEnabled: false
            });
        } else {
            set({ isTauriSqliteEnabled: false });
        }
    },

    setSqliteCloudSyncEnabled: (enabled) => {
        if (get().isSqliteCloudSyncEnabled === enabled) return;
        localStorage.setItem('sqlite_cloud_sync_enabled', String(enabled));
        set({ isSqliteCloudSyncEnabled: enabled });
    },
}));
