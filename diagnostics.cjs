'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

// Local-only lifecycle events. Never accept project content, paths, command
// lines, URLs, arbitrary messages, stack traces, or renderer-supplied fields.
const SCHEMA = Object.freeze({
  'session-start': { version: 'version', electron: 'version', chrome: 'version', node: 'version', platform: 'platform', arch: 'arch', installed: 'bool', previousUnclean: 'bool' },
  'session-end': {},
  'main-exception': { kind: 'exception' },
  'window-ready': { window: 'window' },
  'window-load-failed': { window: 'window', code: 'number' },
  'renderer-gone': { window: 'window', reason: 'reason', exitCode: 'number' },
  'renderer-unresponsive': { window: 'window' },
  'renderer-responsive': { window: 'window' },
  'child-process-gone': { type: 'child', reason: 'reason', exitCode: 'number' },
  'update-state': { status: 'status' },
  'model-read-failed': { kind: 'model', code: 'error' },
  'asset-read-failed': { code: 'error' },
  'collection-settings': { status: 'collection' },
  'graphics-state': { status: 'graphics', safe: 'bool' },
  'desktop-save': { kind: 'export', status: 'save' },
  'installer-recovery': { status: 'recovery', version: 'version' },
  'reopen-requested': {},
  'ipc-notify-failed': {},
});
const enums = {
  window: ['viewer', 'launcher', 'external'],
  platform: ['win32', 'darwin', 'linux', 'freebsd', 'openbsd', 'aix', 'sunos'],
  arch: ['x64', 'arm64', 'ia32', 'arm', 'riscv64', 'ppc64', 's390x', 'loong64'],
  reason: ['clean-exit', 'abnormal-exit', 'killed', 'crashed', 'oom', 'launch-failed', 'integrity-failure', 'memory-eviction'],
  child: ['Utility', 'Zygote', 'Sandbox helper', 'GPU', 'Pepper Plugin', 'Pepper Plugin Broker', 'Unknown', 'Network Service'],
  status: ['idle', 'unsupported', 'checking', 'current', 'check-failed', 'available', 'downloading', 'cancelling', 'ready', 'verifying', 'installing'],
  graphics: ['starting', 'ready', 'context-lost', 'context-restored', 'creation-failed', 'gpu-exit'],
  export: ['project', 'video', 'rig', 'mesh', 'report'],
  save: ['choosing', 'writing', 'saved', 'cancelled', 'failed'],
  recovery: ['idle', 'unsupported', 'preparing', 'cancelling', 'ready', 'verifying', 'installing', 'failed'],
  collection: ['recovered', 'repair-failed', 'backup-failed', 'damaged'],
  exception: ['uncaughtException', 'unhandledRejection'],
  model: ['project', 'model'],
  error: ['ENOENT', 'EACCES', 'EPERM', 'EBUSY', 'EIO', 'ENOSPC', 'EINVAL', 'EISDIR', 'EMFILE', 'ENFILE', 'ENOTDIR', 'UNKNOWN'],
};
function cleanDetails(event, input) {
  const out = {};
  for (const [key, type] of Object.entries(SCHEMA[event] || {})) {
    const value = input?.[key];
    if (type === 'number' && Number.isSafeInteger(value)) out[key] = value;
    else if (type === 'bool' && typeof value === 'boolean') out[key] = value;
    else if (type === 'version' && typeof value === 'string' && /^\d+(?:\.\d+){1,3}(?:-[A-Za-z0-9.-]{1,20})?$/.test(value)) out[key] = value;
    else if (enums[type]?.includes(value)) out[key] = value;
  }
  return out;
}
function parseLine(line) {
  try {
    const entry = JSON.parse(line);
    if (!Object.hasOwn(SCHEMA, entry.event) ||
        typeof entry.time !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(entry.time) ||
        typeof entry.session !== 'string' || !/^[0-9a-f-]{36}$/.test(entry.session)) return null;
    return { time: entry.time, session: entry.session, event: entry.event, ...cleanDetails(entry.event, entry) };
  } catch { return null; }
}

function createDiagnostics(directory, metadata, options = {}) {
  const maxBytes = options.maxBytes ?? 256 * 1024;
  const backups = options.backups ?? 2;
  if (!Number.isInteger(maxBytes) || maxBytes < 512 || maxBytes > 1024 * 1024 ||
      !Number.isInteger(backups) || backups < 0 || backups > 5) throw Error('Invalid diagnostic retention.');
  const session = randomUUID();
  const file = index => path.join(directory, index ? 'orbit-' + index + '.jsonl' : 'orbit.jsonl');
  let warned = false;
  let ended = false;
  function unavailable() {
    if (!warned) { warned = true; console.warn('Orbit diagnostic storage is unavailable.'); }
  }
  function tail(index) {
    let fd;
    try {
      fd = fs.openSync(file(index), 'r');
      const size = fs.fstatSync(fd).size;
      const length = Math.min(size, maxBytes);
      const bytes = Buffer.alloc(length);
      const read = fs.readSync(fd, bytes, 0, length, size - length);
      const lines = bytes.subarray(0, read).toString('utf8').split('\n');
      // A bounded tail can begin part-way through a record.
      if (size > length) lines.shift();
      return lines.map(parseLine).filter(Boolean);
    } catch (error) {
      if (error.code === 'ENOENT') return [];
      throw error;
    } finally { if (fd !== undefined) fs.closeSync(fd); }
  }
  function history() {
    const entries = [];
    for (let i = backups; i >= 0; i--) entries.push(...tail(i));
    return entries;
  }
  function record(event, details = {}) {
    if (ended || !Object.hasOwn(SCHEMA, event)) return false;
    const line = JSON.stringify({ time: new Date().toISOString(), session, event, ...cleanDetails(event, details) }) + '\n';
    const size = Buffer.byteLength(line);
    if (size > maxBytes) return false;
    try {
      fs.mkdirSync(directory, { recursive: true });
      let existing = 0;
      try { existing = fs.statSync(file(0)).size; } catch (error) { if (error.code !== 'ENOENT') throw error; }
      if (existing > maxBytes) {
        // A damaged or externally enlarged file is not worth retaining.
        fs.rmSync(file(0), { force: true });
      } else if (existing + size > maxBytes) {
        if (backups) {
          fs.rmSync(file(backups), { force: true });
          for (let i = backups - 1; i >= 0; i--) {
            try { fs.renameSync(file(i), file(i + 1)); } catch (error) { if (error.code !== 'ENOENT') throw error; }
          }
        } else fs.rmSync(file(0), { force: true });
      }
      fs.appendFileSync(file(0), line, { encoding: 'utf8', mode: 0o600 });
      return true;
    } catch { unavailable(); return false; }
  }
  let previousUnclean = false;
  try {
    const previous = history().at(-1);
    previousUnclean = Boolean(previous && previous.event !== 'session-end');
  } catch { unavailable(); }
  record('session-start', { ...metadata, previousUnclean });
  return {
    directory, previousUnclean, record,
    end() { if (!ended) { record('session-end'); ended = true; } },
    report() {
      // Sanitize again on read; never export arbitrary or damaged log lines.
      return ['Orbit local diagnostics (lifecycle events only)', ...history().map(entry => JSON.stringify(entry))].join('\n') + '\n';
    },
    ensureDirectory() { fs.mkdirSync(directory, { recursive: true }); return directory; },
  };
}

module.exports = { createDiagnostics };
