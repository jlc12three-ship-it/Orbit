const { app, BrowserWindow, Menu, dialog, ipcMain, screen, shell, clipboard } = require('electron');
const { existsSync, readFileSync } = require('node:fs');
const path = require('node:path');
const { readFile } = require('node:fs/promises');
const { createDiagnostics } = require('./diagnostics.cjs');
const { readStableFile } = require('./file-read.cjs');
const { createUpdates } = require('./updates.cjs');
const { createRecoveryInstallers, startRecoveryInstaller } = require('./recovery-installers.cjs');
const { createDesktopSaves } = require('./desktop-save.cjs');

const launcherPath = path.join(__dirname, 'launcher.html');
const rendererDir = path.join(__dirname, 'renderer');
const rendererPath = path.join(rendererDir, app.isPackaged ? 'index.html' : 'generated/index.html');

if (!app.requestSingleInstanceLock()) {
  app.quit();
  return;
}
const { autoUpdater } = require('electron-updater');
const graphicsAvailable = app.isPackaged && process.platform === 'win32';
const safeGraphics = graphicsAvailable && process.argv.includes('--orbit-safe-graphics');
if (safeGraphics) {
  app.commandLine.appendSwitch('use-gl', 'angle');
  app.commandLine.appendSwitch('use-angle', 'swiftshader');
}
const graphics = { available: graphicsAvailable, safe: safeGraphics, status: 'starting' };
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
const diagnostics = createDiagnostics(path.join(app.getPath('userData'), 'diagnostics'), {
  version: app.getVersion(), electron: process.versions.electron, chrome: process.versions.chrome,
  node: process.versions.node, platform: process.platform, arch: process.arch, installed: installedOnWindows,
});
let quitting = false;
let recoveryMessage = '';
let reopening;
let lastUpdateStatus;
let cinemaOwner;
const busyWork = () => desktopSaves.busy() || Boolean(cinemaOwner);
function releaseCinema(owner) { if (cinemaOwner === owner) cinemaOwner = undefined; }
process.on('uncaughtExceptionMonitor', (_error, origin) => {
  diagnostics.record('main-exception', { kind: origin });
});
app.on('before-quit', event => {
  if (busyWork()) {
    event.preventDefault();
    return;
  }
  quitting = true;
});
app.on('will-quit', () => diagnostics.end());
app.on('child-process-gone', (_event, details) => {
  if (!quitting) {
    diagnostics.record('child-process-gone', details);
    if (details.type === 'GPU' && details.reason !== 'clean-exit') reportGraphics('gpu-exit');
  }
});

function sendWindow(window, channel, value) {
  if (!window || window.isDestroyed()) return;
  try {
    if (!window.webContents.isDestroyed() && !window.webContents.isCrashed())
      window.webContents.send(channel, value);
  } catch { diagnostics.record('ipc-notify-failed'); }
}

function reportGraphics(status) {
  if (graphics.status === status) return;
  graphics.status = status;
  diagnostics.record('graphics-state', { status, safe: safeGraphics });
  for (const window of [desktopWindow, launcherWindow]) sendWindow(window, 'orbit-graphics-state', { ...graphics });
}

const updates = createUpdates(autoUpdater, {
  version: app.getVersion(),
  supported: installedOnWindows,
  onChange(state) {
    if (state.status !== lastUpdateStatus) {
      lastUpdateStatus = state.status;
      diagnostics.record('update-state', { status: state.status });
    }
    for (const window of [desktopWindow, launcherWindow]) sendWindow(window, 'update-state', state);
  },
});

const desktopSaves = createDesktopSaves({
  async choose(spec, owner) {
    const window = [desktopWindow, launcherWindow].find(candidate => candidate?.webContents === owner);
    if (!window || window.isDestroyed()) throw Error('The save window is unavailable.');
    const result = await dialog.showSaveDialog(window, {
      defaultPath: spec.defaultPath, filters: [{ name: spec.label, extensions: [spec.extension] }],
    });
    return result.canceled ? null : result.filePath;
  },
  onEvent: (kind, status) => diagnostics.record('desktop-save', { kind, status }),
});

let lastInstallerRecoveryStatus;
const installerRecovery = createRecoveryInstallers({
  directory: path.join(app.getPath('userData'), 'recovery-installers'),
  version: app.getVersion(), supported: installedOnWindows,
  onChange(state) {
    if (state.status !== lastInstallerRecoveryStatus) {
      lastInstallerRecoveryStatus = state.status;
      diagnostics.record('installer-recovery', { status: state.status, version: state.target });
    }
    for (const window of [desktopWindow, launcherWindow]) sendWindow(window, 'installer-recovery-state', state);
  },
  async confirm(mode, version) {
    const result = await dialog.showMessageBox(desktopWindow || launcherWindow, {
      type: 'warning',
      title: mode === 'rollback' ? 'Restore previous Orbit version' : 'Repair Orbit',
      message: mode === 'rollback' ? 'Restore Orbit ' + version + '?' : 'Repair Orbit ' + version + '?',
      detail: 'Orbit will close and reinstall into its registered installation. Projects and settings are not deleted. Save your work first.',
      buttons: ['Cancel', mode === 'rollback' ? 'Restore previous version' : 'Repair Orbit'],
      defaultId: 0, cancelId: 0, noLink: true,
    });
    return result.response === 1;
  },
  async launch(file) {
    const elevate = path.join(process.resourcesPath, 'elevate.exe');
    await startRecoveryInstaller(file, {
      elevatePath: existsSync(elevate) ? elevate : undefined,
      installDir: path.dirname(process.execPath),
    });
    app.quit();
  },
});

function createWindow(options = {}, role = 'external') {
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

  const contents = window.webContents;
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.on('will-navigate', (event) => event.preventDefault());
  contents.on('did-fail-load', (_event, code, _description, _url, mainFrame) => {
    if (mainFrame && code !== -3 && !quitting) diagnostics.record('window-load-failed', { window: role, code });
  });
  contents.on('unresponsive', () => {
    if (!quitting) diagnostics.record('renderer-unresponsive', { window: role });
  });
  contents.on('responsive', () => {
    if (!quitting) diagnostics.record('renderer-responsive', { window: role });
  });
  contents.on('render-process-gone', (_event, details) => {
    if (quitting) return;
    diagnostics.record('renderer-gone', { window: role, ...details });
    if (role === 'viewer' || role === 'launcher') {
      releaseCinema(contents);
      void desktopSaves.cancel(contents).catch(() => {});
    }
    // Defer opening another renderer until Electron has finished process teardown.
    if (role === 'viewer') setImmediate(() => {
      if (!quitting && desktopWindow === window && !window.isDestroyed()) {
        showRecovery(window, 'The Orbit viewer stopped unexpectedly. Reopen it, then restore your last saved session in Settings.');
      }
    });
    else if (role === 'launcher') setImmediate(() => {
      if (!quitting && launcherWindow === window && !window.isDestroyed()) {
        dialog.showErrorBox('Orbit recovery window stopped', 'Restart Orbit. Local diagnostics are stored in its application data folder.');
        window.destroy();
      }
    });
  });
  return window;
}

function openLauncher() {
  if (launcherWindow && !launcherWindow.isDestroyed()) {
    launcherWindow.focus();
    sendWindow(launcherWindow, 'orbit-recovery-state', recoveryMessage);
    return launcherWindow;
  }

  const window = createWindow({
    width: 660,
    height: 560,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs') },
  }, 'launcher');
  launcherWindow = window;
  const owner = window.webContents;
  window.once('closed', () => {
    void desktopSaves.cancel(owner).catch(() => {});
    if (launcherWindow === window) launcherWindow = undefined;
  });
  window.loadFile(launcherPath).then(() => {
    diagnostics.record('window-ready', { window: 'launcher' });
  }).catch(() => {
    dialog.showErrorBox('Orbit recovery could not open', 'Restart Orbit. Local diagnostics are stored in its application data folder.');
    if (!window.isDestroyed()) window.destroy();
  });
  return window;
}

function showRecovery(viewer, message) {
  recoveryMessage = message;
  // Create the recovery window before destroying the only viewer, otherwise
  // the window-all-closed handler can quit the entire application.
  try { openLauncher(); } catch {
    dialog.showErrorBox('Orbit recovery could not open', 'Restart Orbit. Local diagnostics are stored in its application data folder.');
    return;
  }
  if (viewer && !viewer.isDestroyed()) viewer.destroy();
}

async function openViewer(file) {
  const bundled = file === rendererPath;
  const { width, height } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workAreaSize;
  const viewer = createWindow(bundled ? {
    width: Math.min(Math.round(1440 * 1.15), width),
    height: Math.min(Math.round(900 * 1.15), height),
    frame: false,
    backgroundColor: '#17212c',
    webPreferences: {
      preload: path.join(__dirname, 'renderer', 'theme.cjs'),
      additionalArguments: safeGraphics ? ['--orbit-safe-graphics-active'] : [],
    },
  } : undefined, bundled ? 'viewer' : 'external');
  if (bundled) {
    desktopWindow = viewer;
    const owner = viewer.webContents;
    owner.on('did-start-navigation', (_event, urlOrDetails, inPlace, mainFrame) => {
      if (urlOrDetails && typeof urlOrDetails === 'object') {
        mainFrame = urlOrDetails.isMainFrame;
        inPlace = urlOrDetails.isSameDocument ?? urlOrDetails.isInPlace;
      }
      if (mainFrame && !inPlace) {
        releaseCinema(owner);
        void desktopSaves.cancel(owner).catch(() => {});
      }
    });
    viewer.on('close', event => {
      if (busyWork()) {
        event.preventDefault();
        void dialog.showMessageBox(viewer, { type: 'info', message: 'Orbit is saving or exporting.', detail: 'Wait for the operation to finish or cancel it before closing Orbit.', buttons: ['OK'] }).catch(() => {});
      }
    });
    viewer.once('closed', () => {
      releaseCinema(owner);
      void desktopSaves.cancel(owner).catch(() => {});
      if (desktopWindow === viewer) desktopWindow = undefined;
    });
    for (const event of ['maximize', 'unmaximize']) {
      viewer.on(event, () => sendWindow(viewer, 'orbit-window-maximized', viewer.isMaximized()));
    }
  }
  try {
    await viewer.loadFile(file);
    if (viewer.isDestroyed() || viewer.webContents.isCrashed()) throw Error('The viewer stopped during startup.');
    diagnostics.record('window-ready', { window: bundled ? 'viewer' : 'external' });
    return viewer;
  } catch (error) {
    if (bundled && !quitting) showRecovery(viewer, 'Orbit could not start the viewer. Reopen Orbit or check local diagnostics.');
    else if (!viewer.isDestroyed()) viewer.destroy();
    throw error;
  }
}

async function reopenViewer() {
  if (desktopWindow && !desktopWindow.isDestroyed() && !desktopWindow.webContents.isCrashed()) {
    desktopWindow.focus();
    return;
  }
  if (reopening) return reopening;
  const operation = (async () => {
    diagnostics.record('reopen-requested');
    if (!existsSync(rendererPath)) throw Error('The Orbit viewer is missing. Repair the installation.');
    await openViewer(rendererPath);
    recoveryMessage = '';
    if (launcherWindow && !launcherWindow.isDestroyed()) launcherWindow.close();
  })();
  reopening = operation;
  try { await operation; } finally { if (reopening === operation) reopening = undefined; }
}

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  if (existsSync(rendererPath)) {
    try { await openViewer(rendererPath); }
    catch { if (!launcherWindow || launcherWindow.isDestroyed()) showRecovery(null, 'Orbit could not start the viewer. Reopen Orbit or check local diagnostics.'); }
  } else showRecovery(null, 'The Orbit viewer is missing. Repair the installation or open diagnostics.');
  void updates.check();
}).catch(() => {
  if (!quitting) showRecovery(null, 'Orbit could not start. Reopen Orbit or check local diagnostics.');
});

ipcMain.handle('choose-orbit', async event => {
  if (!fromOrbit(event) || event.sender !== launcherWindow?.webContents) throw Error('Orbit recovery is unavailable.');
  if (safeGraphics) throw Error('External HTML is unavailable in graphics safe mode.');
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
      collectionFolders = createCollectionFolders(path.join(app.getPath('userData'), 'collection-folders.json'), maxModelBytes, {
        onEvent: status => diagnostics.record('collection-settings', { status }),
      });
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
    sendWindow(desktopWindow, 'orbit-model-queued');
  }
});

ipcMain.on('orbit-embedded-asset', (event, id) => {
  let contents = '';
  if (fromOrbit(event) && event.sender === desktopWindow?.webContents && typeof id === 'string' && /^[\w-]+$/.test(id)) {
    try {
      contents = readFileSync(path.join(rendererDir, 'assets', id + '.txt'), 'utf8');
    } catch (error) {
      diagnostics.record('asset-read-failed', { code: error.code || 'UNKNOWN' });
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
  try { return await readFile(path.join(rendererDir, 'assets', id + '.txt'), 'utf8'); }
  catch (error) { diagnostics.record('asset-read-failed', { code: error.code || 'UNKNOWN' }); throw error; }
});
handleOrbit('orbit-next-model', async () => {
  const file = models.shift();
  if (!file) return null;
  const name = path.basename(file);
  try {
    const project = /\.orbit$/i.test(name);
    const { data } = await readStableFile(file, {
      minimum: project ? 12 : 15, maximum: project ? maxProjectBytes : maxModelBytes,
      notFileMessage: 'The selected path is not a file.',
      invalidMessage: project ? 'Invalid project size (360 MB maximum).' : 'File must be between 15 bytes and 150 MB.',
      changedMessage: 'The file changed while it was being read.',
    });
    return { name, project, data };
  } catch (error) {
    diagnostics.record('model-read-failed', { kind: /\.orbit$/i.test(name) ? 'project' : 'model', code: error.code || 'UNKNOWN' });
    return { error: `Could not open ${name}: ${error.message}` };
  }
});
handleOrbit('orbit-defaults-available', () => installedOnWindows);
handleOrbit('orbit-open-defaults', () => {
  if (installedOnWindows) return shell.openExternal('ms-settings:defaultapps');
});

handleOrbit('orbit-recovery-state', () => recoveryMessage);
handleOrbit('orbit-graphics-state', () => ({ ...graphics }));
ipcMain.handle('orbit-report-graphics', (event, status) => {
  if (!fromOrbit(event) || event.sender !== desktopWindow?.webContents ||
      !['ready', 'context-lost', 'context-restored', 'creation-failed'].includes(status))
    throw Error('Invalid graphics status.');
  reportGraphics(status);
  if (status === 'creation-failed') {
    const viewer = desktopWindow;
    setImmediate(() => {
      if (!quitting && viewer === desktopWindow && !viewer.isDestroyed())
        showRecovery(viewer, safeGraphics
          ? 'Graphics could not start in safe mode. Restart normally or check diagnostics.'
          : 'Graphics could not start. Try graphics safe mode or check diagnostics.');
    });
  }
});
ipcMain.handle('orbit-restart-graphics', (event, safe) => {
  if (!fromOrbit(event) || typeof safe !== 'boolean' || !graphicsAvailable || safe === safeGraphics)
    throw Error('Graphics restart is unavailable.');
  if (busyWork() || installerRecovery.active() ||
      ['downloading', 'cancelling', 'verifying', 'installing'].includes(updates.getState().status))
    throw Error('Finish or cancel saves and installation operations before restarting.');
  app.relaunch({ args: safe ? ['--orbit-safe-graphics'] : [] });
  app.quit();
});
ipcMain.handle('orbit-reopen-viewer', (event) => {
  if (!fromOrbit(event) || event.sender !== launcherWindow?.webContents) throw Error('Recovery is unavailable.');
  return reopenViewer();
});
handleOrbit('orbit-diagnostics-copy', () => { clipboard.writeText(diagnostics.report()); });
handleOrbit('orbit-diagnostics-folder', async () => {
  const error = await shell.openPath(diagnostics.ensureDirectory());
  if (error) throw Error('Could not open the diagnostic folder.');
});
ipcMain.handle('orbit-diagnostics-export', async event => {
  if (!fromOrbit(event) || busyWork() ||
      ['verifying', 'installing'].includes(updates.getState().status) ||
      ['verifying', 'installing'].includes(installerRecovery.getState().status))
    throw Error('Finish the current operation before exporting diagnostics.');
  const report = Uint8Array.from(Buffer.from(diagnostics.report(), 'utf8')).buffer;
  const owner = event.sender;
  const session = await desktopSaves.begin(owner, 'report', 'Orbit-diagnostics.txt', report.byteLength);
  if (!session) return false;
  let committed = false;
  try {
    await desktopSaves.write(owner, session.id, 0, report);
    committed = await desktopSaves.finish(owner, session.id);
    return committed;
  } finally { if (!committed) await desktopSaves.cancel(owner, session.id).catch(() => {}); }
});
handleOrbit('get-update-state', () => ({ ...updates.getState(), version: app.getVersion() }));
handleOrbit('check-update', () => updates.check());
function ensureNoRecovery() {
  if (installerRecovery.active()) throw Error('Finish or cancel installation recovery first.');
}
handleOrbit('download-update', () => { ensureNoRecovery(); return updates.download(); });
handleOrbit('cancel-update', () => updates.cancel());
handleOrbit('install-update', () => { ensureNoRecovery(); if (busyWork()) throw Error('Wait for the current save or export to finish.'); return updates.install(); });
handleOrbit('get-installer-recovery', () => installerRecovery.getState());
ipcMain.handle('prepare-installer-recovery', (event, mode) => {
  if (!fromOrbit(event)) throw Error('Recovery is unavailable.');
  if (['downloading', 'cancelling', 'verifying', 'installing'].includes(updates.getState().status))
    throw Error('Finish or cancel the update first.');
  return installerRecovery.prepare(mode);
});
handleOrbit('cancel-installer-recovery', () => installerRecovery.cancel());
handleOrbit('install-recovery', () => { if (busyWork()) throw Error('Wait for the current save or export to finish.'); return installerRecovery.install(); });
ipcMain.handle('orbit-cinema-begin', event => {
  if (!fromOrbit(event) || event.sender !== desktopWindow?.webContents) throw Error('Cinema export is unavailable.');
  if (busyWork() || ['verifying', 'installing'].includes(updates.getState().status) ||
      ['verifying', 'installing'].includes(installerRecovery.getState().status))
    throw Error('Finish the current save, export or installation first.');
  cinemaOwner = event.sender;
  return true;
});
ipcMain.handle('orbit-cinema-end', event => {
  if (!fromOrbit(event) || event.sender !== desktopWindow?.webContents) throw Error('Cinema export is unavailable.');
  releaseCinema(event.sender);
  return true;
});
for (const name of ['begin', 'write', 'finish', 'cancel']) {
  ipcMain.handle('orbit-save-' + name, (event, ...args) => {
    if (!fromOrbit(event) || event.sender !== desktopWindow?.webContents) throw Error('Orbit file save is unavailable.');
    if (name === 'begin') {
      if (!['project', 'video', 'rig', 'mesh'].includes(args[0])) throw Error('Invalid Orbit export.');
      if (['verifying', 'installing'].includes(updates.getState().status) ||
          ['verifying', 'installing'].includes(installerRecovery.getState().status))
        throw Error('Orbit is preparing installation recovery.');
    }
    return desktopSaves[name](event.sender, ...args);
  });
}
handleOrbit('orbit-window-minimize', () => desktopWindow?.minimize());
handleOrbit('orbit-window-close', () => desktopWindow?.close());
handleOrbit('orbit-window-toggle-maximize', () => {
  if (desktopWindow?.isMaximized()) desktopWindow.unmaximize();
  else desktopWindow?.maximize();
});
app.on('window-all-closed', () => app.quit());
