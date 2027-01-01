const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('orbit', {
  choose: () => ipcRenderer.invoke('choose-orbit'),
  recoveryState: () => ipcRenderer.invoke('orbit-recovery-state'),
  onRecoveryState: callback => ipcRenderer.on('orbit-recovery-state', (_event, message) => callback(message)),
  reopen: () => ipcRenderer.invoke('orbit-reopen-viewer'),
  copyDiagnostics: () => ipcRenderer.invoke('orbit-diagnostics-copy'),
  openDiagnostics: () => ipcRenderer.invoke('orbit-diagnostics-folder'),
  exportDiagnostics: () => ipcRenderer.invoke('orbit-diagnostics-export'),
  updateState: () => ipcRenderer.invoke('get-update-state'),
  check: () => ipcRenderer.invoke('check-update'),
  download: () => ipcRenderer.invoke('download-update'),
  install: () => ipcRenderer.invoke('install-update'),
  onUpdateState: (callback) => {
    ipcRenderer.on('update-state', (_event, state) => callback(state));
  },
});
