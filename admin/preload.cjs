const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    getClientConfigSync: () => ipcRenderer.sendSync('get-client-config'),
    setClientConfig: (config) => ipcRenderer.invoke('set-client-config', config),
    clearClientConfig: () => ipcRenderer.invoke('clear-client-config'),
    getLocalIP: () => ipcRenderer.invoke('get-local-ip'),
    isMainHost: () => ipcRenderer.sendSync('is-main-host'), // Check if this is the central server
});

contextBridge.exposeInMainWorld('isElectron', true);
