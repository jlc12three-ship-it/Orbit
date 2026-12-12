function createUpdates(updater, { version, supported, onChange }) {
  let state = {
    status: supported ? 'idle' : 'unsupported',
    message: supported ? 'Ready to check for updates.' : 'Updates require the Orbit Windows installer.',
  };
  let candidate;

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
  updater.on('error', (error) => {
    if (state.status === 'installing') {
      set('ready', `Could not start the installer. ${error.message}`);
    }
  });
  updater.on('download-progress', ({ percent }) => {
    if (state.status === 'downloading' && Number.isFinite(percent)) {
      const progress = Math.max(0, Math.min(100, Math.floor(percent)));
      set('downloading', `Downloading Orbit ${candidate}… ${progress}%`);
    }
  });

  return {
    getState: () => state,
    async check() {
      if (!['idle', 'current', 'check-failed', 'available'].includes(state.status)) return state;
      set('checking', 'Checking for updates…');
      try {
        const result = await updater.checkForUpdates();
        if (!result) return set('check-failed', 'The update check could not start. Try again.');
        if (!result.isUpdateAvailable) return set('current', `Orbit ${version} is up to date.`);
        candidate = result.updateInfo.version;
        return set('available', `Orbit ${candidate} is available.`);
      } catch (error) {
        return set('check-failed', `Could not check for updates. ${error.message}`);
      }
    },
    async download() {
      if (state.status !== 'available') return state;
      set('downloading', `Downloading Orbit ${candidate}…`);
      try {
        await updater.downloadUpdate();
        return set('ready', `Orbit ${candidate} is ready. Save your work before restarting.`);
      } catch (error) {
        return set('available', `Download failed. ${error.message}`);
      }
    },
    install() {
      if (state.status !== 'ready') return state;
      set('installing', 'Starting the installer…');
      try {
        updater.quitAndInstall(true, true);
      } catch (error) {
        set('ready', `Could not start the installer. ${error.message}`);
      }
      return state;
    },
  };
}

module.exports = { createUpdates };
