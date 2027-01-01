const path = require('node:path');
const { rm } = require('node:fs/promises');
const { validateInstallerInfo, verifyInstaller } = require('./installer-integrity.cjs');

function candidateFrom(info) {
  if (!info || typeof info.version !== 'string' || !/^\d+\.\d+\.\d+$/.test(info.version) ||
      !Array.isArray(info.files) || info.files.length !== 1) throw Error('Invalid Orbit release manifest.');
  const file = info.files[0];
  const name = 'Orbit-Setup-' + info.version + '.exe';
  // The approved Orbit feed only distributes one full NSIS installer.
  if (file?.url !== name || info.path !== name || file.sha512 !== info.sha512)
    throw Error('The release manifest does not identify a single Orbit installer.');
  const integrity = { size: file.size, algorithm: 'sha512', digest: file.sha512 };
  validateInstallerInfo(integrity);
  return { version: info.version, name, integrity };
}

function createUpdates(updater, { version, supported, onChange }) {
  let state = {
    status: supported ? 'idle' : 'unsupported',
    message: supported ? 'Ready to check for updates.' : 'Updates require the Orbit Windows installer.',
  };
  let candidate;
  let downloaded;
  let token;

  function set(status, message) {
    if (state.status === status && state.message === message) return state;
    state = { status, message };
    onChange(state);
    return state;
  }

  updater.autoDownload = false;
  updater.autoInstallOnAppQuit = false;
  updater.allowPrerelease = false;
  updater.allowDowngrade = false;
  updater.disableWebInstaller = true;
  updater.on('error', (error) => {
    if (state.status === 'installing') {
      set('ready', 'Could not start the installer. Check Windows permissions and try again.');
    }
  });
  updater.on('download-progress', ({ percent }) => {
    if (state.status === 'downloading' && Number.isFinite(percent)) {
      const progress = Math.max(0, Math.min(100, Math.floor(percent)));
      set('downloading', `Downloading Orbit ${candidate.version}… ${progress}%`);
    }
  });

  return {
    getState: () => state,
    async check() {
      if (!['idle', 'current', 'check-failed', 'available'].includes(state.status)) return state;
      set('checking', 'Checking for updates…');
      candidate = downloaded = token = undefined;
      try {
        const result = await updater.checkForUpdates();
        if (!result) return set('check-failed', 'The update check could not start. Try again.');
        if (!result.isUpdateAvailable) return set('current', `Orbit ${version} is up to date.`);
        candidate = candidateFrom(result.updateInfo);
        token = result.cancellationToken;
        return set('available', `Orbit ${candidate.version} is available.`);
      } catch {
        return set('check-failed', 'Could not check for updates. Check your connection or try again later.');
      }
    },
    async download() {
      if (state.status !== 'available') return state;
      const target = candidate;
      set('downloading', `Downloading Orbit ${target.version}…`);
      try {
        const files = await updater.downloadUpdate(token);
        if (state.status === 'cancelling') return set('check-failed', 'Download cancelled. Check for updates to retry.');
        if (!Array.isArray(files) || files.length !== 1 || typeof files[0] !== 'string' ||
            !path.isAbsolute(files[0]) || path.basename(files[0]) !== target.name)
          throw Error('Invalid downloaded installer.');
        downloaded = files[0];
        return set('ready', `Orbit ${target.version} is ready. Save your work before restarting.`);
      } catch {
        if (state.status === 'cancelling') return set('check-failed', 'Download cancelled. Check for updates to retry.');
        return set('available', 'Download failed. Check your connection or local storage and retry.');
      }
    },
    cancel() {
      if (state.status !== 'downloading' || typeof token?.cancel !== 'function') return state;
      set('cancelling', 'Cancelling the update download…');
      token.cancel();
      return state;
    },
    async install() {
      if (state.status !== 'ready') return state;
      set('verifying', 'Verifying the downloaded installer…');
      try {
        await verifyInstaller(downloaded, candidate.integrity);
        if (updater.installerPath !== undefined && updater.installerPath !== downloaded)
          throw Error('The downloaded installer changed.');
      } catch {
        // electron-updater may reuse a previously downloaded file within the
        // same process without hashing it. Remove only its returned installer
        // to force a fresh download; never remove application or user data.
        await rm(downloaded, { force: true }).catch(() => {});
        downloaded = undefined;
        return set('available', 'Installer verification failed. Download the update again.');
      }
      set('installing', 'Starting the installer…');
      try {
        updater.quitAndInstall(true, true);
      } catch {
        set('ready', 'Could not start the installer. Check Windows permissions and try again.');
      }
      return state;
    },
  };
}

module.exports = { createUpdates, candidateFrom };
