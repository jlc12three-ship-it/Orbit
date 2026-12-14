const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('orbit', {
  choose: () => ipcRenderer.invoke('choose-orbit'),
  updateState: () => ipcRenderer.invoke('get-update-state'),
  check: () => ipcRenderer.invoke('check-update'),
  download: () => ipcRenderer.invoke('download-update'),
  install: () => ipcRenderer.invoke('install-update'),
  onUpdateState: (callback) => {
    ipcRenderer.on('update-state', (_event, state) => callback(state));
  },
});
