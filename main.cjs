const { app, BrowserWindow, Menu, dialog, ipcMain } = require('electron');
const { autoUpdater } = require('electron-updater');
const { existsSync } = require('node:fs');
const path = require('node:path');

const launcherPath = path.join(__dirname, 'launcher.html');
const rendererPath = path.join(__dirname, 'renderer', 'index.html');
let launcherWindow;

function createWindow(options = {}) {
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    ...options,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      ...options.webPreferences,
    },
  });

  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  return window;
}

function openLauncher() {
  if (launcherWindow && !launcherWindow.isDestroyed()) {
    launcherWindow.focus();
    return launcherWindow;
  }

  launcherWindow = createWindow({
    width: 640,
    height: 430,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs') },
  });
  launcherWindow.loadFile(launcherPath).catch(console.error);
  return launcherWindow;
}

async function openViewer(file) {
  const viewer = createWindow();
  try {
    await viewer.loadFile(file);
    return viewer;
  } catch (error) {
    viewer.destroy();
    throw error;
  }
}

app.whenReady().then(async () => {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'File', submenu: [
      { label: 'Desktop options', click: openLauncher },
      { type: 'separator' },
      { role: 'quit' },
    ] },
    { role: 'editMenu' },
    { role: 'viewMenu' },
  ]));

  if (existsSync(rendererPath)) {
    try {
      await openViewer(rendererPath);
      return;
    } catch (error) {
      dialog.showErrorBox('Orbit could not start', error.message);
    }
  }
  openLauncher();
});

ipcMain.handle('choose-orbit', async () => {
  const result = await dialog.showOpenDialog(launcherWindow, {
    properties: ['openFile'],
    filters: [{ name: 'Orbit HTML', extensions: ['html'] }],
  });
  if (!result.canceled) await openViewer(result.filePaths[0]);
});

ipcMain.handle('check-update', async () => {
  if (!app.isPackaged) return 'Development build';
  autoUpdater.autoDownload = false;
  const result = await autoUpdater.checkForUpdates();
  return result?.updateInfo?.version || 'No update information';
});

ipcMain.handle('download-update', async () => {
  await autoUpdater.downloadUpdate();
  return 'Downloaded. Restart to install.';
});

ipcMain.handle('install-update', () => autoUpdater.quitAndInstall());
app.on('window-all-closed', () => app.quit());
