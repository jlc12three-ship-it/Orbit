const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('orbit', {
  choose: () => ipcRenderer.invoke('choose-orbit'),
  recoveryState: () => ipcRenderer.invoke('orbit-recovery-state'),
  onRecoveryState: callback => ipcRenderer.on('orbit-recovery-state', (_event, message) => callback(message)),
  graphics: () => ipcRenderer.invoke('orbit-graphics-state'),
  restartGraphics: safe => ipcRenderer.invoke('orbit-restart-graphics', safe),
  onGraphics: callback => ipcRenderer.on('orbit-graphics-state', (_event, state) => callback(state)),
  reopen: () => ipcRenderer.invoke('orbit-reopen-viewer'),
  copyDiagnostics: () => ipcRenderer.invoke('orbit-diagnostics-copy'),
  openDiagnostics: () => ipcRenderer.invoke('orbit-diagnostics-folder'),
  exportDiagnostics: () => ipcRenderer.invoke('orbit-diagnostics-export'),
  updateState: () => ipcRenderer.invoke('get-update-state'),
  installerRecovery: () => ipcRenderer.invoke('get-installer-recovery'),
  prepareRecovery: mode => ipcRenderer.invoke('prepare-installer-recovery', mode),
  cancelRecovery: () => ipcRenderer.invoke('cancel-installer-recovery'),
  installRecovery: () => ipcRenderer.invoke('install-recovery'),
  onInstallerRecovery: callback => ipcRenderer.on('installer-recovery-state', (_event, state) => callback(state)),
  check: () => ipcRenderer.invoke('check-update'),
  download: () => ipcRenderer.invoke('download-update'),
  cancel: () => ipcRenderer.invoke('cancel-update'),
  install: () => ipcRenderer.invoke('install-update'),
  onUpdateState: (callback) => {
    ipcRenderer.on('update-state', (_event, state) => callback(state));
  },
});
