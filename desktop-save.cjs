const { randomUUID } = require('node:crypto');
const { open, lstat, rename, rm } = require('node:fs/promises');
const path = require('node:path');
const { modelRevision } = require('./file-read.cjs');

const chunkLimit = 1024 * 1024;
const formats = Object.freeze({
  project: { label: 'Orbit project', extensions: ['orbit'], limit: 360 * 1024 * 1024 },
  video: { label: 'Video', extensions: ['webm', 'mp4'], limit: 256 * 1024 * 1024 + 4 * 1024 * 1024 },
  rig: { label: 'Orbit rig', extensions: ['json'], limit: 8 * 1024 * 1024 },
  mesh: { label: '3D model', extensions: ['glb', 'stl'], limit: 360 * 1024 * 1024 },
  report: { label: 'Orbit diagnostics', extensions: ['txt'], limit: 1024 * 1024 },
});

function saveSpec(kind, proposedName, size) {
  const format = Object.hasOwn(formats, kind) && formats[kind];
  if (!format || typeof proposedName !== 'string' || proposedName.length > 300 ||
      !Number.isSafeInteger(size) || size < 1 || size > format.limit)
    throw Error('Invalid Orbit export.');
  const extension = path.extname(proposedName).slice(1).toLowerCase();
  if (!format.extensions.includes(extension)) throw Error('Invalid Orbit export type.');
  // Only a suggested basename is accepted, never a renderer-supplied path.
  let basename = proposedName.slice(0, -(extension.length + 1))
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/, '').trim().slice(0, 100);
  if (!basename || /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(basename.split('.')[0])) basename = 'Orbit';
  return { kind, extension, size, defaultPath: basename + '.' + extension, label: format.label };
}

function createDesktopSaves({ choose, onEvent = () => {} }) {
  let active;
  function signal(kind, status) { try { onEvent(kind, status); } catch {} }
  async function cleanup(session) {
    if (session.handle) {
      const handle = session.handle;
      session.handle = undefined;
      await handle.close().catch(() => {});
    }
    if (session.temporary) await rm(session.temporary, { force: true }).catch(() => {});
    if (active === session) active = undefined;
  }
  async function destinationRevision(file) {
    try {
      const info = await lstat(file, { bigint: true });
      if (!info.isFile()) throw Error('The save destination is not a regular file.');
      return modelRevision(info);
    } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  }
  function check(owner, id) {
    if (!active || active.owner !== owner || active.id !== id || active.phase === 'choosing')
      throw Error('Orbit save session is unavailable.');
    return active;
  }
  function enqueue(session, operation) {
    if (session.inFlight) throw Error('Another save operation is in progress.');
    session.inFlight = true;
    const result = session.pending.then(async () => {
      if (active !== session || session.cancelled) throw Error('Orbit save was cancelled.');
      try { return await operation(); }
      catch (error) {
        await cleanup(session);
        signal(session.spec.kind, session.cancelled ? 'cancelled' : 'failed');
        throw error;
      }
    });
    const settled = result.finally(() => { session.inFlight = false; });
    session.pending = settled.catch(() => {});
    return settled;
  }

  return {
    busy: () => Boolean(active),
    async begin(owner, kind, proposed, size) {
      if (active) throw Error('Another file is already being saved.');
      const spec = saveSpec(kind, proposed, size);
      const session = { owner, id: randomUUID(), spec, phase: 'choosing', pending: Promise.resolve(), bytes: 0 };
      active = session;
      signal(kind, 'choosing');
      try {
        const chosen = await choose(spec, owner);
        if (!chosen || session.cancelled) {
          await cleanup(session);
          signal(kind, 'cancelled');
          return null;
        }
        if (typeof chosen !== 'string' || !path.isAbsolute(chosen) ||
            path.extname(chosen).slice(1).toLowerCase() !== spec.extension) throw Error('Choose a .' + spec.extension + ' destination.');
        // Save only to a path selected in the native dialog. Refuse links,
        // directories and devices; preserve an existing regular file until the
        // new content is complete and flushed.
        session.destinationRevision = await destinationRevision(chosen);
        if (session.cancelled) { await cleanup(session); signal(kind, 'cancelled'); return null; }
        session.file = chosen;
        session.temporary = path.join(path.dirname(chosen), '.orbit-save-' + session.id + '.tmp');
        session.handle = await open(session.temporary, 'wx', 0o600);
        if (session.cancelled) {
          await cleanup(session);
          signal(kind, 'cancelled');
          return null;
        }
        session.phase = 'writing';
        signal(kind, 'writing');
        return { id: session.id };
      } catch (error) {
        await cleanup(session);
        signal(kind, 'failed');
        throw error;
      }
    },
    async write(owner, id, offset, data) {
      const session = check(owner, id);
      // Reject malformed or oversized IPC payloads before allocating a buffer.
      if (!(data instanceof ArrayBuffer) || data.byteLength < 1 || data.byteLength > chunkLimit ||
          !Number.isSafeInteger(offset)) throw Error('Invalid Orbit export chunk.');
      return enqueue(session, async () => {
        if (session.phase !== 'writing' || offset !== session.bytes || data.byteLength > session.spec.size - session.bytes)
          throw Error('Orbit export is out of sequence.');
        const buffer = Buffer.from(data);
        let written = 0;
        while (written < buffer.length) {
          const result = await session.handle.write(buffer, written, buffer.length - written, offset + written);
          if (!result.bytesWritten) throw Error('Orbit export could not be written.');
          written += result.bytesWritten;
        }
        session.bytes += written;
        return session.bytes;
      });
    },
    async finish(owner, id) {
      const session = check(owner, id);
      return enqueue(session, async () => {
        if (session.phase !== 'writing' || session.bytes !== session.spec.size) throw Error('Orbit export is incomplete.');
        session.phase = 'committing';
        await session.handle.sync();
        await session.handle.close();
        session.handle = undefined;
        if (session.cancelled) throw Error('Orbit save was cancelled.');
        if (await destinationRevision(session.file) !== session.destinationRevision) throw Error('The save destination changed. Choose it again.');
        if (session.cancelled) throw Error('Orbit save was cancelled.');
        // A successful same-directory rename is the commit point. Existing
        // content is never explicitly deleted as part of save or cancellation.
        await rename(session.temporary, session.file);
        session.temporary = undefined;
        await cleanup(session);
        signal(session.spec.kind, 'saved');
        return true;
      });
    },
    async cancel(owner, id) {
      if (!active || active.owner !== owner || (id !== undefined && active.id !== id)) return false;
      const session = active;
      session.cancelled = true;
      if (session.phase === 'choosing') return true; // dialog result will clean up
      await session.pending;
      if (active === session) {
        await cleanup(session);
        signal(session.spec.kind, 'cancelled');
      }
      return true;
    },
  };
}

module.exports = { createDesktopSaves, saveSpec, chunkLimit, formats };
