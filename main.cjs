const { app, BrowserWindow, Menu, dialog, ipcMain, screen, shell } = require('electron');
const { existsSync, readFileSync } = require('node:fs');
const path = require('node:path');
const { open, readFile } = require('node:fs/promises');
const { createUpdates } = require('./updates.cjs');

const launcherPath = path.join(__dirname, 'launcher.html');
const rendererDir = path.join(__dirname, 'renderer');
const rendererPath = path.join(rendererDir, app.isPackaged ? 'index.html' : 'generated/index.html');

if (!app.requestSingleInstanceLock()) {
  app.quit();
  return;
}
const { autoUpdater } = require('electron-updater');
const maxModelBytes = 150 * 1024 * 1024;
const maxProjectBytes = 360 * 1024 * 1024;
const models = [];

function enqueueModels(args, workingDirectory) {
  for (const argument of args) {
    if (!argument.startsWith('-') && /\.(stl|obj|orbit)$/i.test(argument)) {
      models.push(path.resolve(workingDirectory, argument));
    }
  }
}
enqueueModels(process.argv.slice(process.defaultApp ? 2 : 1), process.cwd());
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
  launcherWindow.once('closed', () => { launcherWindow = undefined; });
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
    viewer.once('closed', () => { desktopWindow = undefined; });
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

  if (existsSync(rendererPath)) {
    try {
      await openViewer(rendererPath);
      void updates.check();
      return;
    } catch (error) {
      dialog.showErrorBox('Orbit could not start', error.message);
    }
  }
  openLauncher();
  void updates.check();
});

ipcMain.handle('choose-orbit', async () => {
  const result = await dialog.showOpenDialog(launcherWindow, {
    properties: ['openFile'],
    filters: [{ name: 'Orbit HTML', extensions: ['html'] }],
  });
  if (!result.canceled) await openViewer(result.filePaths[0]);
});

function fromOrbit(event) {
  // These windows load only the bundled pages and reject page-initiated navigation.
  const frame = event.senderFrame;
  return frame?.parent === null
    && [desktopWindow, launcherWindow].some(window => window?.webContents === event.sender);
}

function handleOrbit(channel, handler) {
  ipcMain.handle(channel, (event) => {
    if (!fromOrbit(event)) throw new Error('Orbit desktop controls are unavailable.');
    return handler();
  });
}

let collectionFolders;
for (const name of ['state', 'choose', 'browse', 'pin', 'read', 'search', 'cancelSearch', 'readPreview', 'getThumbnail', 'saveThumbnail']) {
  ipcMain.handle('orbit-collection-' + name, async (event, ...args) => {
    if (!fromOrbit(event) || event.sender !== desktopWindow?.webContents) throw Error('Collection is unavailable.');
    if (!collectionFolders) {
      const { createCollectionFolders } = require('./collection-folders.cjs');
      collectionFolders = createCollectionFolders(path.join(app.getPath('userData'), 'collection-folders.json'), maxModelBytes);
    }
    if (name === 'choose') {
      const result = await dialog.showOpenDialog(desktopWindow, { properties: ['openDirectory'] });
      return result.canceled ? null : collectionFolders.choose(result.filePaths[0]);
    }
    return collectionFolders[name](...args);
  });
}

app.on('second-instance', (_event, args, workingDirectory) => {
  enqueueModels(args.slice(process.defaultApp ? 2 : 1), workingDirectory);
  if (desktopWindow && !desktopWindow.isDestroyed()) {
    if (desktopWindow.isMinimized()) desktopWindow.restore();
    desktopWindow.focus();
    desktopWindow.webContents.send('orbit-model-queued');
  }
});

ipcMain.on('orbit-embedded-asset', (event, id) => {
  let contents = '';
  if (fromOrbit(event) && event.sender === desktopWindow?.webContents && typeof id === 'string' && /^[\w-]+$/.test(id)) {
    try {
      contents = readFileSync(path.join(rendererDir, 'assets', id + '.txt'), 'utf8');
    } catch (error) {
      console.error('Could not read packaged Orbit asset', id, error.message);
    }
  }
  // Assigning returnValue sends the synchronous IPC reply immediately.
  event.returnValue = contents;
});
ipcMain.handle('orbit-scene-texture', async (event, id) => {
  if (!fromOrbit(event) || event.sender !== desktopWindow?.webContents ||
      typeof id !== 'string' || !/^(?:(?:ph-|envAsset-|tile15_)[\w-]+|scenery-fire)$/.test(id)) {
    throw Error('Invalid Orbit scene texture.');
  }
  return readFile(path.join(rendererDir, 'assets', id + '.txt'), 'utf8');
});
handleOrbit('orbit-next-model', async () => {
  const file = models.shift();
  if (!file) return null;
  const name = path.basename(file);
  try {
    const handle = await open(file, 'r');
    try {
      const info = await handle.stat();
      if (!info.isFile()) throw new Error('The selected path is not a file.');
      const { size } = info;
      const project = /\.orbit$/i.test(name);
      if (size < (project ? 12 : 15) || size > (project ? maxProjectBytes : maxModelBytes)) {
        throw new Error(project ? 'Invalid project size (360 MB maximum).' : 'File must be between 15 bytes and 150 MB.');
      }
      return { name, project, data: await handle.readFile() };
    } finally {
      await handle.close();
    }
  } catch (error) {
    return { error: `Could not open ${name}: ${error.message}` };
  }
});
handleOrbit('orbit-defaults-available', () => installedOnWindows);
handleOrbit('orbit-open-defaults', () => {
  if (installedOnWindows) return shell.openExternal('ms-settings:defaultapps');
});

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
