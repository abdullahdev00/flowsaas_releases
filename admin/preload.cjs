const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    getClientConfigSync: () => ipcRenderer.sendSync('get-client-config'),
    setClientConfig: (config) => ipcRenderer.invoke('set-client-config', config),
    clearClientConfig: () => ipcRenderer.invoke('clear-client-config'),
});

contextBridge.exposeInMainWorld('isElectron', true);
