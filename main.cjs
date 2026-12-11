const { app, BrowserWindow, Menu, dialog, ipcMain, screen } = require('electron');
const { autoUpdater } = require('electron-updater');
const { existsSync } = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { createUpdates } = require('./updates.cjs');

const launcherPath = path.join(__dirname, 'launcher.html');
const rendererPath = path.join(__dirname, 'renderer', 'index.html');
const rendererURL = pathToFileURL(rendererPath).href;
const appIcon = path.join(__dirname, 'renderer', 'orbit.ico');
let launcherWindow;
let desktopWindow;
const installedOnWindows = app.isPackaged && process.platform === 'win32'
  && existsSync(path.join(path.dirname(process.execPath), 'Uninstall Orbit.exe'))
  && existsSync(path.join(process.resourcesPath, 'app-update.yml'));
const updates = createUpdates(autoUpdater, {
  version: app.getVersion(),
  supported: installedOnWindows,
  onChange(state) {
    for (const window of [desktopWindow, launcherWindow]) {
      if (window && !window.isDestroyed()) window.webContents.send('update-state', state);
    }
  },
});

function createWindow(options = {}) {
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    icon: appIcon,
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
  const bundled = file === rendererPath;
  const { width, height } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workAreaSize;
  const viewer = createWindow(bundled ? {
    width: Math.min(Math.round(1440 * 1.15), width),
    height: Math.min(Math.round(900 * 1.15), height),
    frame: false,
    backgroundColor: '#17212c',
    webPreferences: { preload: path.join(__dirname, 'renderer', 'theme.cjs') },
  } : undefined);
  if (bundled) {
    desktopWindow = viewer;
    for (const event of ['maximize', 'unmaximize']) {
      viewer.on(event, () => viewer.webContents.send('orbit-window-maximized', viewer.isMaximized()));
    }
  }
  try {
    await viewer.loadFile(file);
    return viewer;
  } catch (error) {
    viewer.destroy();
    throw error;
  }
}

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);

  void updates.check();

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

function fromOrbit(event) {
  const frame = event.senderFrame;
  if (!frame || frame !== event.sender.mainFrame) return false;
  return (event.sender === desktopWindow?.webContents && frame.url === rendererURL)
    || (event.sender === launcherWindow?.webContents && frame.url === pathToFileURL(launcherPath).href);
}

function handleOrbit(channel, handler) {
  ipcMain.handle(channel, (event) => {
    if (!fromOrbit(event)) throw new Error('Orbit desktop controls are unavailable.');
    return handler();
  });
}

handleOrbit('get-update-state', () => ({ ...updates.getState(), version: app.getVersion() }));
handleOrbit('check-update', () => updates.check());
handleOrbit('download-update', () => updates.download());
handleOrbit('install-update', () => updates.install());
handleOrbit('orbit-window-minimize', () => desktopWindow?.minimize());
handleOrbit('orbit-window-close', () => desktopWindow?.close());
handleOrbit('orbit-window-toggle-maximize', () => {
  if (desktopWindow?.isMaximized()) desktopWindow.unmaximize();
  else desktopWindow?.maximize();
});
app.on('window-all-closed', () => app.quit());
