const { randomUUID } = require('node:crypto');
const { mkdir, lstat, open, rename, rm } = require('node:fs/promises');
const path = require('node:path');
const { readStableHandle } = require('./file-read.cjs');

// The filesystem copy is small metadata, never a model or a project.
const maxSettingsBytes = 8 * 1024 * 1024;
const emptySettings = () => ({ last: null, pins: [] });
const isSegment = name => typeof name === 'string' && name !== '' && name !== '.' &&
  name !== '..' && !/[/\\:\0]/.test(name);
const isRoot = value => typeof value === 'string' && value.length <= 32767 &&
  !/[\x00-\x1f]/.test(value) && path.isAbsolute(value);
const isUUID = value => typeof value === 'string' && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value);

function validateCollectionSettings(value) {
  if (!value || typeof value !== 'object' || !Array.isArray(value.pins) ||
      value.pins.length > 20000 || (value.last !== null &&
      (!value.last || !isRoot(value.last.root) || !Array.isArray(value.last.trail) ||
       value.last.trail.length > 4096 || !value.last.trail.every(isSegment)))) {
    throw Error('Invalid Collection settings.');
  }
  const ids = new Set(), locations = new Set();
  const pins = value.pins.map(pin => {
    if (!pin || !isRoot(pin.path) || !isUUID(pin.id) || ids.has(pin.id) || locations.has(pin.path))
      throw Error('Invalid Collection pin.');
    ids.add(pin.id);
    locations.add(pin.path);
    return { path: pin.path, id: pin.id };
  });
  return { last: value.last && { root: value.last.root, trail: [...value.last.trail] }, pins };
}

// Only missing or positively identified corrupt files are eligible for recovery.
// Access errors, concurrent changes and non-regular files are not corruption.
async function inspect(file) {
  let info;
  try { info = await lstat(file); }
  catch (error) {
    if (error.code === 'ENOENT') return { kind: 'missing' };
    throw error;
  }
  if (!info.isFile()) throw Error('Collection settings must be a regular file.');
  if (!info.size || info.size > maxSettingsBytes) return { kind: 'damaged' };
  const handle = await open(file, 'r');
  let data;
  try {
    const current = await handle.stat();
    if (current.dev !== info.dev || current.ino !== info.ino || current.size !== info.size ||
        current.mtimeMs !== info.mtimeMs) throw Error('Collection settings changed while opening.');
    ({ data } = await readStableHandle(handle, {
      minimum: 1, maximum: maxSettingsBytes, invalidMessage: 'Invalid Collection settings size.',
      changedMessage: 'Collection settings changed while reading.',
    }));
  } finally { await handle.close(); }
  try { return { kind: 'valid', value: validateCollectionSettings(JSON.parse(data.toString('utf8'))) }; }
  catch { return { kind: 'damaged' }; }
}

async function writeAtomic(file, value, existing) {
  const data = JSON.stringify(validateCollectionSettings(value));
  if (Buffer.byteLength(data) > maxSettingsBytes) throw Error('Collection settings exceed their storage limit.');
  await mkdir(path.dirname(file), { recursive: true });
  const temporary = file + '.' + randomUUID() + '.tmp';
  try {
    const handle = await open(temporary, 'wx', 0o600);
    try {
      await handle.writeFile(data, 'utf8');
      await handle.sync();
    } finally { await handle.close(); }
    // Keep the original bytes before repairing corrupt metadata. Never overwrite
    // a damaged document with defaults, and never remove a model folder.
    if (existing.kind === 'damaged') await rename(file, file + '.damaged-' + randomUUID());
    await rename(temporary, file);
  } finally { await rm(temporary, { force: true }).catch(() => {}); }
}

function createCollectionSettings(file, { onEvent = () => {} } = {}) {
  const backup = file + '.bak';
  let notice = '';
  let loaded = false;
  let state;
  const signal = status => { try { onEvent(status); } catch {} };
  const refreshBackup = async (value, existing) => {
    try {
      if (!existing) existing = await inspect(backup);
      if (existing.kind !== 'valid' || JSON.stringify(existing.value) !== JSON.stringify(value))
        await writeAtomic(backup, value, existing);
      return true;
    } catch {
      notice = 'Collection settings could not be backed up. Check local storage.';
      signal('backup-failed');
      return false;
    }
  };

  return {
    get notice() { return notice; },
    async load() {
      if (loaded) return state;
      // An unreadable primary is NOT treated as lost data.
      const primary = await inspect(file);
      if (primary.kind === 'valid') {
        state = primary.value;
        await refreshBackup(state);
      } else {
        const spare = await inspect(backup);
        if (spare.kind === 'valid') {
          state = spare.value;
          notice = 'Collection settings recovered from a backup.';
          try {
            await writeAtomic(file, state, primary);
            signal('recovered');
          } catch {
            notice = 'Using a Collection backup. Settings could not be repaired on disk.';
            signal('repair-failed');
          }
        } else {
          state = emptySettings();
          if (primary.kind === 'damaged' || spare.kind === 'damaged') {
            // Delay writing defaults until a user changes their settings.
            notice = 'Collection settings are damaged. Choose a folder to start again. Original settings are retained.';
            signal('damaged');
          }
        }
      }
      loaded = true;
      return state;
    },
    async save(value) {
      if (!loaded) await this.load();
      const next = validateCollectionSettings(value);
      // Check again to avoid treating a changed, inaccessible or linked file as
      // a corrupt file. If this write fails, the in-memory state stays intact.
      const primary = await inspect(file);
      await writeAtomic(file, next, primary);
      state = next;
      const backedUp = await refreshBackup(next);
      if (backedUp && notice) notice = '';
      return state;
    },
  };
}

module.exports = { createCollectionSettings, validateCollectionSettings, isSegment, maxSettingsBytes };
