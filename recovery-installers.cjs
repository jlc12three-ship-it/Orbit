const { randomUUID, createHash } = require('node:crypto');
const { mkdir, lstat, open, rename, rm, readdir, mkdtemp, rmdir } = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { validateInstallerInfo, verifyInstaller } = require('./installer-integrity.cjs');

// The previous, successfully published and independently verified release.
// Never follow a renderer-supplied URL, file path, version or hash.
const previousRelease = Object.freeze({
  version: '0.36.79', size: 397421815, algorithm: 'sha256',
  digest: '08aef5786e893747fbd73af24da6da2e8df6cff92468128070b160acce186cc2',
});
const hosts = new Set(['github.com', 'release-assets.githubusercontent.com',
  'objects.githubusercontent.com', 'github-releases.githubusercontent.com']);
const nameFor = version => 'Orbit-Setup-' + version + '.exe';
const assetUrl = version => 'https://github.com/jlc12three-ship-it/Orbit/releases/download/v' + version + '/' + nameFor(version);
const versionPattern = /^\d+\.\d+\.\d+$/;
const isReleaseVersion = version => typeof version === 'string' && versionPattern.test(version);
const headers = { 'User-Agent': 'Orbit-Desktop', 'Accept-Encoding': 'identity' };

function validateDescriptor(value) {
  if (!isReleaseVersion(value?.version) || value.algorithm !== 'sha256') throw Error('Invalid recovery release.');
  validateInstallerInfo(value);
  return { version: value.version, size: value.size, algorithm: value.algorithm, digest: value.digest };
}

async function boundedJson(response, limit = 1024 * 1024) {
  if (response.status !== 200 || !response.body) {
    await response.body?.cancel().catch(() => {});
    throw Error('The recovery release is unavailable.');
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > limit) throw Error('The recovery release metadata is too large.');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

async function readRepairRelease(version, fetcher, signal) {
  if (!isReleaseVersion(version)) throw Error('Invalid installed Orbit release.');
  const response = await fetcher('https://api.github.com/repos/jlc12three-ship-it/Orbit/releases/tags/v' + version, {
    redirect: 'error', headers: { ...headers, Accept: 'application/vnd.github+json' }, signal,
  });
  const release = await boundedJson(response);
  if (release?.tag_name !== 'v' + version || release.draft !== false || release.prerelease !== false ||
      !Array.isArray(release.assets)) throw Error('The installed Orbit release could not be verified.');
  const matches = release.assets.filter(asset => asset?.name === nameFor(version));
  const asset = matches[0];
  if (matches.length !== 1 || asset.state !== 'uploaded' || asset.browser_download_url !== assetUrl(version) ||
      typeof asset.digest !== 'string' || !asset.digest.startsWith('sha256:'))
    throw Error('No verified recovery installer is available.');
  return validateDescriptor({ version, size: asset.size, algorithm: 'sha256', digest: asset.digest.slice(7) });
}

async function downloadResponse(version, fetcher, signal) {
  let location = new URL(assetUrl(version));
  for (let i = 0; i <= 5; i++) {
    if (location.protocol !== 'https:' || location.username || location.password || location.port ||
        !hosts.has(location.hostname)) throw Error('Unexpected recovery download location.');
    const response = await fetcher(location.href, { redirect: 'manual', headers, signal });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const next = response.headers.get('location');
      await response.body?.cancel().catch(() => {});
      if (!next) throw Error('Invalid recovery download redirect.');
      location = new URL(next, location);
      continue;
    }
    if (response.status !== 200 || !response.body) {
      await response.body?.cancel().catch(() => {});
      throw Error('Recovery download unavailable.');
    }
    return response;
  }
  throw Error('Too many recovery download redirects.');
}

async function downloadVerifiedInstaller(file, descriptor, { fetcher, signal, onProgress = () => {} }) {
  const expected = validateDescriptor(descriptor);
  const temporary = file + '.' + randomUUID() + '.tmp';
  try {
    const response = await downloadResponse(expected.version, fetcher, signal);
    const length = response.headers.get('content-length');
    if (length !== null && Number(length) !== expected.size) {
      await response.body.cancel().catch(() => {});
      throw Error('Unexpected recovery installer size.');
    }
    let handle;
    try {
      handle = await open(temporary, 'wx', 0o600);
      const hash = createHash('sha256');
      let received = 0;
      for await (const chunk of response.body) {
        signal?.throwIfAborted();
        if (chunk.length > expected.size - received) throw Error('Recovery installer exceeded its verified size.');
        hash.update(chunk);
        let offset = 0;
        while (offset < chunk.length) {
          const { bytesWritten } = await handle.write(chunk, offset, chunk.length - offset, received + offset);
          if (!bytesWritten) throw Error('Recovery installer write failed.');
          offset += bytesWritten;
        }
        received += chunk.length;
        onProgress(received, expected.size);
      }
      if (received !== expected.size || hash.digest('hex') !== expected.digest)
        throw Error('Recovery installer checksum did not match.');
      signal?.throwIfAborted();
      await handle.sync();
    } finally {
      await handle?.close();
      await response.body.cancel().catch(() => {});
    }
    signal?.throwIfAborted();
    await rename(temporary, file);
  } finally { await rm(temporary, { force: true }).catch(() => {}); }
}

async function startRecoveryInstaller(file, { elevatePath, installDir, spawnProcess = spawn, environment = process.env, platform = process.platform, makeTemp = mkdtemp } = {}) {
  // Same NSIS upgrade/relaunch arguments used by the normal updater. No shell,
  // no arbitrary arguments, and only a verified installer reaches this method.
  const args = ['--updated', '/S', '--force-run'];
  const env = { ...environment };
  const cwd = path.dirname(path.resolve(file));
  let temporary;
  // The previous NSIS uninstaller stages installed files with Rename, which
  // cannot cross volumes. Give it a temporary directory on the registered
  // installation volume whenever possible; never start it from inside Orbit.
  if (platform === 'win32' && installDir) {
    const volume = value => path.win32.parse(value).root.toLowerCase();
    const temp = env.TEMP || env.TMP || os.tmpdir();
    if (volume(installDir) !== volume(temp)) {
      // Previous successful runs may leave an empty folder after NSIS exits.
      // Never recursively delete a directory in the customer's installation parent.
      const parent = path.win32.dirname(installDir);
      try {
        for (const name of await readdir(parent)) {
          if (/^\.orbit-recovery-[A-Za-z0-9]{6}$/.test(name))
            await rmdir(path.win32.join(parent, name)).catch(() => {});
        }
      } catch {}
      try {
        temporary = await makeTemp(path.win32.join(path.win32.dirname(installDir), '.orbit-recovery-'));
        env.TEMP = env.TMP = temporary;
      } catch {
        throw Error('Recovery requires a temporary folder on the installation drive.');
      }
    }
  }
  const start = async (executable, commandArgs) => {
    const child = spawnProcess(executable, commandArgs, { cwd, env, detached: true, stdio: 'ignore', windowsHide: true, shell: false });
    await once(child, 'spawn');
    child.on('error', () => {});
    child.unref();
  };
  try {
    try { await start(file, args); }
    catch (error) {
      if (!elevatePath || !['EACCES', 'EPERM', 'UNKNOWN'].includes(error.code)) throw error;
      await start(elevatePath, [file, ...args]);
    }
  } catch (error) {
    if (temporary) await rmdir(temporary).catch(() => {});
    throw error;
  }
}

function createRecoveryInstallers({
  directory, version, supported, fetcher = globalThis.fetch, previous = previousRelease,
  onChange = () => {}, launch, confirm = async () => false,
}) {
  const rollback = validateDescriptor(previous);
  const compareVersions = (left, right) => {
    const a = left.split('.').map(Number), b = right.split('.').map(Number);
    return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
  };
  const canRollback = supported && isReleaseVersion(version) && compareVersions(rollback.version, version) < 0;
  let state = {
    status: supported ? 'idle' : 'unsupported', available: Boolean(supported),
    canRollback: Boolean(canRollback), rollbackVersion: rollback.version,
    message: supported ? '' : 'Recovery requires the Orbit Windows installer.',
  };
  let operation;
  let prepared;
  const set = (status, message, target) => {
    state = { status, available: state.available, canRollback: state.canRollback,
      rollbackVersion: state.rollbackVersion, message, ...(target ? { target } : {}) };
    onChange(state);
    return state;
  };
  const active = () => ['preparing', 'cancelling', 'ready', 'verifying', 'installing'].includes(state.status);

  return {
    getState: () => state,
    active,
    async prepare(mode) {
      if (!supported || !['idle', 'failed'].includes(state.status)) return state;
      if (mode !== 'repair' && (mode !== 'rollback' || !canRollback)) throw Error('Recovery option unavailable.');
      const target = mode === 'rollback' ? rollback.version : version;
      const controller = new AbortController();
      operation = controller;
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(10 * 60 * 1000)]);
      prepared = undefined;
      set('preparing', 'Preparing Orbit ' + target + ' recovery…', target);
      try {
        const release = mode === 'rollback' ? rollback : await readRepairRelease(version, fetcher, signal);
        signal.throwIfAborted();
        await mkdir(directory, { recursive: true });
        if (!(await lstat(directory)).isDirectory()) throw Error('Recovery cache is unavailable.');
        // A killed process can leave an incomplete download. Only our fixed,
        // UUID-suffixed temporary installer files are eligible for cleanup.
        for (const entry of await readdir(directory)) {
          if (/^Orbit-Setup-\d+\.\d+\.\d+\.exe\.[0-9a-f-]{36}\.tmp$/i.test(entry))
            await rm(path.join(directory, entry), { force: true }).catch(() => {});
        }
        const file = path.join(directory, nameFor(release.version));
        // An offline rollback works if the pinned installer is already cached.
        // Repair requires current release metadata because its own hash cannot
        // be embedded inside the installer it identifies.
        let cached = false;
        try { await verifyInstaller(file, release); cached = true; }
        catch { await rm(file, { force: true }); }
        if (!cached) {
          let last = -1;
          await downloadVerifiedInstaller(file, release, {
            fetcher, signal, onProgress(received, total) {
              if (signal.aborted) return;
              const percent = Math.floor(received / total * 100);
              if (percent !== last) { last = percent; set('preparing', 'Downloading recovery installer… ' + percent + '%', target); }
            },
          });
        }
        signal.throwIfAborted();
        prepared = { file, release, mode };
        // Only remove obsolete files in our own installer cache. Keep the
        // current and previous known release, not user work.
        try {
          const retain = new Set([nameFor(version), nameFor(rollback.version)]);
          for (const name of await readdir(directory)) {
            if (/^Orbit-Setup-\d+\.\d+\.\d+\.exe$/.test(name) && !retain.has(name))
              await rm(path.join(directory, name), { force: true }).catch(() => {});
          }
        } catch {}
        signal.throwIfAborted();
        return set('ready', 'Orbit ' + target + ' recovery installer is verified and ready.', target);
      } catch {
        prepared = undefined;
        return controller.signal.aborted
          ? set('idle', 'Recovery preparation cancelled.')
          : set('failed', 'Could not prepare a verified recovery installer. Check your connection and storage, then retry.');
      } finally { if (operation === controller) operation = undefined; }
    },
    cancel() {
      if (state.status === 'preparing') {
        set('cancelling', 'Cancelling recovery preparation…', state.target);
        operation?.abort();
      } else if (state.status === 'ready') {
        prepared = undefined;
        set('idle', 'Recovery cancelled.');
      }
      return state;
    },
    async install() {
      if (state.status !== 'ready' || !prepared) return state;
      const { file, release, mode } = prepared;
      set('verifying', 'Checking recovery installer…', release.version);
      try {
        if (!await confirm(mode, release.version)) return set('ready', 'Recovery cancelled. The verified installer is ready.', release.version);
        await verifyInstaller(file, release);
        set('installing', 'Starting Orbit ' + release.version + ' recovery…', release.version);
        await launch(file);
        return state;
      } catch {
        prepared = undefined;
        return set('failed', 'Recovery could not start. Prepare and verify the installer again.');
      }
    },
  };
}

module.exports = { createRecoveryInstallers, previousRelease, readRepairRelease, downloadVerifiedInstaller, startRecoveryInstaller };
