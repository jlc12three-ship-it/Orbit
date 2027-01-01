const themes = new Map([
  ['slate', 'Slate'],
  ['midnight', 'Midnight'],
  ['light', 'Light'],
  ['forest', 'Forest'],
  ['aubergine', 'Aubergine'],
  ['sand', 'Sand'],
]);
const preference = 'orbit-desktop-theme';
let saveRecoveryBeforeInstall;

if (typeof require === 'function') {
  const { contextBridge, ipcRenderer } = require('electron');
  contextBridge?.exposeInMainWorld('orbitRecoveryBridge', {
    register: handler => { if (typeof handler === 'function') saveRecoveryBeforeInstall = handler; },
  });
  contextBridge?.exposeInMainWorld('orbitGraphics', {
    safe: process.argv.includes('--orbit-safe-graphics-active'),
    report: status => ipcRenderer.invoke('orbit-report-graphics', status),
  });
  contextBridge?.exposeInMainWorld('orbitNativeSave', {
    beginVideo: () => ipcRenderer.invoke('orbit-cinema-begin'),
    endVideo: () => ipcRenderer.invoke('orbit-cinema-end'),
    begin: (kind, filename, size) => ipcRenderer.invoke('orbit-save-begin', kind, filename, size),
    write: (id, offset, data) => ipcRenderer.invoke('orbit-save-write', id, offset, data),
    finish: id => ipcRenderer.invoke('orbit-save-finish', id),
    cancel: id => ipcRenderer.invoke('orbit-save-cancel', id),
  });
  contextBridge?.exposeInMainWorld('orbitCollection', {
    state: () => ipcRenderer.invoke('orbit-collection-state'),
    search: (query, format) => ipcRenderer.invoke('orbit-collection-search', query, format),
    cancelSearch: () => ipcRenderer.invoke('orbit-collection-cancelSearch'),
    choose: () => ipcRenderer.invoke('orbit-collection-choose'),
    browse: (id, trail) => ipcRenderer.invoke('orbit-collection-browse', id, trail),
    pin: (enabled, id) => ipcRenderer.invoke('orbit-collection-pin', enabled, id),
    getThumbnail: id => ipcRenderer.invoke('orbit-collection-getThumbnail', id),
    saveThumbnail: (id, revision, image) => ipcRenderer.invoke('orbit-collection-saveThumbnail', id, revision, image),
    async readPreview(id) {
      const { data, revision } = await ipcRenderer.invoke('orbit-collection-readPreview', id);
      return { buffer: data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), revision };
    },
    async read(id) {
      const bytes = await ipcRenderer.invoke('orbit-collection-read', id);
      return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    },
  });
  if (contextBridge) contextBridge.exposeInMainWorld('orbitEmbeddedAssets', {
    read: id => ipcRenderer.sendSync('orbit-embedded-asset', id),
    readTexture: id => ipcRenderer.invoke('orbit-scene-texture', id),
  });
}

document.addEventListener('DOMContentLoaded', () => {
  const settings = [...document.querySelectorAll('dialog.dialog194')]
    .find(dialog => dialog.querySelector('h3')?.textContent === 'Settings');
  const closeForm = settings?.querySelector('form[method="dialog"]');
  if (!closeForm) return;

  const stylesheet = document.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = new URL('theme.css', document.URL).href;
  document.head.append(stylesheet);

  const label = document.createElement('label');
  label.className = 'orbit-theme-setting';
  label.append('Theme');

  const select = document.createElement('select');
  for (const [value, title] of themes) select.add(new Option(title, value));
  label.append(select);
  closeForm.before(label);

  let saved;
  try {
    saved = localStorage.getItem(preference);
  } catch {
    // Orbit can change the theme for this session when storage is unavailable.
  }

  select.value = themes.has(saved) ? saved : 'slate';
  document.documentElement.dataset.orbitTheme = select.value;
  if (typeof require === 'function') setupDesktop(closeForm);
  select.addEventListener('change', () => {
    document.documentElement.dataset.orbitTheme = select.value;
    try {
      localStorage.setItem(preference, select.value);
    } catch {
      // Keep the selected theme active for the current window.
    }
  });
});

function setupDesktop(closeForm) {
  const { ipcRenderer } = require('electron');
  const header = document.querySelector('body > header');
  document.documentElement.classList.add('orbit-desktop');
  const legacyExit = [...document.querySelectorAll('button')]
    .find(button => button.textContent.trim() === 'Exit');
  legacyExit?.remove();

  function button(label, action, symbol = label) {
    const control = document.createElement('button');
    control.type = 'button';
    control.textContent = symbol;
    control.setAttribute('aria-label', label);
    control.title = label;
    control.addEventListener('click', action);
    return control;
  }

  if (header) {
    const windowControls = document.createElement('div');
    windowControls.className = 'orbit-window-controls';
    const minimize = button('Minimise window', () => ipcRenderer.invoke('orbit-window-minimize'), '−');
    const maximize = button('Maximise window', () => ipcRenderer.invoke('orbit-window-toggle-maximize'), '□');
    const close = button('Close Orbit', () => ipcRenderer.invoke('orbit-window-close'), '×');
    close.className = 'orbit-window-close';
    windowControls.append(minimize, maximize, close);
    header.append(windowControls);
    header.querySelector('small')?.classList.add('orbit-version');
    ipcRenderer.on('orbit-window-maximized', (_event, maximized) => {
      const label = maximized ? 'Restore window' : 'Maximise window';
      maximize.textContent = maximized ? '❐' : '□';
      maximize.title = label;
      maximize.setAttribute('aria-label', label);
    });
  }

  const updates = document.createElement('section');
  updates.className = 'orbit-settings-updates';
  const heading = document.createElement('h4');
  heading.textContent = 'Updates';
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  let preparingRestart = false;
  const run = async channel => {
    if (channel === 'install-update' && preparingRestart) return;
    try {
      if (channel === 'install-update' && saveRecoveryBeforeInstall) {
        preparingRestart = true;
        status.textContent = 'Saving a recovery copy...';
        const error = await saveRecoveryBeforeInstall();
        if (error) throw Error(error);
      }
      await ipcRenderer.invoke(channel);
    } catch (error) {
      status.textContent = error.message;
      const message = document.querySelector('.orbit-update-prompt:not([hidden]) [role="status"]');
      if (message) message.textContent = error.message;
    } finally {
      preparingRestart = false;
    }
  };
  const check = button('Check for updates', () => run('check-update'));
  const download = button('Download update', () => run('download-update'));
  const restart = button('Restart and install', () => run('install-update'));
  const cancelDownload = button('Cancel download', () => run('cancel-update'));
  cancelDownload.hidden = true;
  const actions = document.createElement('div');
  actions.className = 'orbit-update-actions';
  actions.append(check, download, cancelDownload, restart);
  updates.append(heading, status, actions);
  closeForm.before(updates);

  const diagnostics = document.createElement('section');
  diagnostics.className = 'orbit-settings-updates';
  const diagnosticsHeading = document.createElement('h4');
  diagnosticsHeading.textContent = 'Diagnostics';
  const diagnosticsStatus = document.createElement('p');
  diagnosticsStatus.setAttribute('role', 'status');
  const diagnosticsActions = document.createElement('div');
  diagnosticsActions.className = 'orbit-update-actions';
  for (const [label, channel, done] of [
    ['Copy diagnostics', 'orbit-diagnostics-copy', 'Diagnostics copied.'],
    ['Open log folder', 'orbit-diagnostics-folder', 'Log folder opened.'],
    ['Export diagnostics', 'orbit-diagnostics-export', 'Diagnostics exported.'],
  ]) {
    const control = button(label, async () => {
      control.disabled = true;
      try {
        const result = await ipcRenderer.invoke(channel);
        diagnosticsStatus.textContent = result === false ? 'Export cancelled.' : done;
      } catch { diagnosticsStatus.textContent = 'Diagnostics are unavailable. Check access to local storage.'; }
      finally { control.disabled = false; }
    });
    diagnosticsActions.append(control);
  }
  diagnostics.append(diagnosticsHeading, diagnosticsActions, diagnosticsStatus);
  closeForm.before(diagnostics);


  const graphicsSection = document.createElement('section');
  graphicsSection.className = 'orbit-settings-updates';
  graphicsSection.hidden = true;
  const graphicsHeading = document.createElement('h4');
  graphicsHeading.textContent = 'Graphics recovery';
  const graphicsStatus = document.createElement('p');
  graphicsStatus.setAttribute('role', 'status');
  let graphicsState;
  const graphicsRestart = button('Restart in graphics safe mode', async () => {
    graphicsRestart.disabled = true;
    try {
      if (saveRecoveryBeforeInstall) {
        graphicsStatus.textContent = 'Saving a recovery copy...';
        const error = await saveRecoveryBeforeInstall();
        if (error) throw Error(error);
      }
      await ipcRenderer.invoke('orbit-restart-graphics', !graphicsState.safe);
    } catch (error) { graphicsStatus.textContent = error.message; }
    finally { graphicsRestart.disabled = false; }
  });
  function renderGraphics(state) {
    graphicsState = state;
    graphicsSection.hidden = !state.available;
    graphicsRestart.textContent = state.safe ? 'Restart with normal graphics' : 'Restart in graphics safe mode';
    const messages = {
      'context-lost': 'Graphics were interrupted. Wait for recovery or restart in safe mode.',
      'gpu-exit': 'The graphics process stopped unexpectedly. Restart in safe mode if problems continue.',
      'context-restored': 'Graphics restored. Check your work before continuing.',
      'creation-failed': 'Graphics could not start.',
    };
    graphicsStatus.textContent = messages[state.status] || (state.safe
      ? 'Safe mode uses software graphics and Performance quality. Rendering may be slower.'
      : 'Normal graphics. Use safe mode if your graphics driver causes startup or rendering problems.');
  }
  graphicsSection.append(graphicsHeading, graphicsStatus, graphicsRestart);
  closeForm.before(graphicsSection);
  ipcRenderer.on('orbit-graphics-state', (_event, state) => renderGraphics(state));
  void ipcRenderer.invoke('orbit-graphics-state').then(renderGraphics).catch(() => {});

  const recovery = document.createElement('section');
  recovery.className = 'orbit-settings-updates';
  recovery.hidden = true;
  const recoveryHeading = document.createElement('h4');
  recoveryHeading.textContent = 'Installation recovery';
  const recoveryStatus = document.createElement('p');
  recoveryStatus.setAttribute('role', 'status');
  const recoveryActions = document.createElement('div');
  recoveryActions.className = 'orbit-update-actions';
  let preparingRecovery = false;
  async function recoveryAction(channel, ...args) {
    if (preparingRecovery) return;
    try {
      if (channel === 'install-recovery' && saveRecoveryBeforeInstall) {
        preparingRecovery = true;
        recoveryStatus.textContent = 'Saving a recovery copy...';
        const error = await saveRecoveryBeforeInstall();
        if (error) throw Error(error);
      }
      await ipcRenderer.invoke(channel, ...args);
    } catch (error) { recoveryStatus.textContent = error.message; }
    finally { preparingRecovery = false; }
  }
  const repair = button('Prepare repair', () => recoveryAction('prepare-installer-recovery', 'repair'));
  const rollback = button('Prepare previous version', () => recoveryAction('prepare-installer-recovery', 'rollback'));
  const recoveryCancel = button('Cancel recovery', () => recoveryAction('cancel-installer-recovery'));
  const recoveryInstall = button('Install verified recovery', () => recoveryAction('install-recovery'));
  recoveryActions.append(repair, rollback, recoveryCancel, recoveryInstall);
  recovery.append(recoveryHeading, recoveryStatus, recoveryActions);
  closeForm.before(recovery);
  function renderRecovery(state) {
    recovery.hidden = !state.available;
    recoveryStatus.textContent = state.message;
    rollback.hidden = !state.canRollback;
    rollback.textContent = state.canRollback ? 'Prepare Orbit ' + state.rollbackVersion : 'Prepare previous version';
    rollback.title = rollback.textContent;
    rollback.setAttribute('aria-label', rollback.textContent);
    repair.disabled = rollback.disabled = !['idle', 'failed'].includes(state.status);
    recoveryCancel.hidden = !['preparing', 'ready'].includes(state.status);
    recoveryInstall.hidden = state.status !== 'ready';
  }
  ipcRenderer.on('installer-recovery-state', (_event, state) => renderRecovery(state));
  void ipcRenderer.invoke('get-installer-recovery').then(renderRecovery).catch(() => {});

  const defaults = button('Choose Windows file defaults', () => run('orbit-open-defaults'));
  void ipcRenderer.invoke('orbit-defaults-available').then(available => {
    if (available) closeForm.before(defaults);
  }).catch(console.error);

  const input = document.querySelector('input#input[type="file"]');
  if (input) {
    let opening = false;
    let requested = false;
    async function openPendingModels() {
      requested = true;
      if (opening) return;
      opening = true;
      try {
        while (requested) {
          requested = false;
          let model;
          while ((model = await ipcRenderer.invoke('orbit-next-model'))) {
            if (model.error) {
              window.alert(model.error);
              continue;
            }
            const transfer = new DataTransfer();
            transfer.items.add(new File([model.data], model.name));
            const target = model.project ? document.getElementById('orbitProjectInput') : input;
            if (!target) throw Error('Orbit could not find the project opener.');
            const opened = new Promise(resolve => target.addEventListener('orbit-file-opened', resolve, { once: true }));
            target.files = transfer.files;
            target.dispatchEvent(new Event('orbit-open-file'));
            await opened;
          }
        }
      } catch (error) {
        window.alert(error.message);
      } finally {
        opening = false;
      }
    }
    ipcRenderer.on('orbit-model-queued', openPendingModels);
    void openPendingModels();
  }

  const prompt = document.createElement('aside');
  prompt.className = 'orbit-update-prompt';
  prompt.hidden = true;
  const promptMessage = document.createElement('span');
  promptMessage.setAttribute('role', 'status');
  let promptAction;
  const primary = button('Download update', () => run(promptAction));
  const dismissed = new Set();
  let activeStatus;
  const dismiss = button('Later', () => {
    dismissed.add(activeStatus);
    prompt.hidden = true;
  });
  prompt.append(promptMessage, primary, dismiss);
  document.body.append(prompt);

  function render(state) {
    activeStatus = state.status;
    status.textContent = state.message;
    check.disabled = !['idle', 'current', 'check-failed', 'available'].includes(state.status);
    download.hidden = state.status !== 'available';
    cancelDownload.hidden = state.status !== 'downloading';
    restart.hidden = state.status !== 'ready';
    prompt.hidden = !['available', 'ready'].includes(state.status) || dismissed.has(state.status);
    if (!prompt.hidden) {
      promptMessage.textContent = state.message;
      promptAction = state.status === 'available' ? 'download-update' : 'install-update';
      const label = state.status === 'available' ? 'Download update' : 'Restart and install';
      primary.textContent = label;
      primary.title = label;
      primary.setAttribute('aria-label', label);
    }
    if (state.version) {
      const badge = header?.querySelector('small');
      if (badge) badge.textContent = state.version;
    }
  }

  ipcRenderer.on('update-state', (_event, state) => render(state));
  void ipcRenderer.invoke('get-update-state').then(render).catch(error => { status.textContent = error.message; });
}
