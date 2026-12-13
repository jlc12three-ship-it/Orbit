const { randomUUID } = require('node:crypto');
const { lstat, open, readdir, readFile, realpath, rename, writeFile } = require('node:fs/promises');
const path = require('node:path');

function createCollectionFolders(settingsFile, maxModelBytes) {
  let state;
  let pending = Promise.resolve();
  let visibleModels = new Map();

  function queue(action) {
    const operation = pending.then(async () => {
      if (!state) {
        try { state = JSON.parse(await readFile(settingsFile, 'utf8')); }
        catch (error) {
          if (error.code !== 'ENOENT') throw error;
          state = { last: null, pins: [] };
        }
      }
      return action();
    });
    pending = operation.catch(() => {});
    return operation;
  }

  async function save(next) {
    const temporary = settingsFile + '.tmp';
    await writeFile(temporary, JSON.stringify(next));
    await rename(temporary, settingsFile);
    state = next;
  }

  function publicState() {
    const current = state.last && path.join(state.last.root, ...state.last.trail);
    return {
      last: state.last && { label: state.last.root, trail: state.last.trail },
      pins: state.pins,
      pinned: state.pins.some(pin => pin.path === current),
    };
  }

  function isWithin(root, candidate) {
    const relative = path.relative(root, candidate);
    return relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
  }

  function isSegment(name) {
    return typeof name === 'string' && name !== '' && name !== '.' && name !== '..' && !/[/\\:\0]/.test(name);
  }

  async function list(root, trail) {
    if (!Array.isArray(trail) || !trail.every(isSegment)) throw Error('Invalid folder path.');
    const realRoot = await realpath(root);
    if (path.relative(root, realRoot)) throw Error('The selected folder has moved.');
    let directory = realRoot;
    for (const name of trail) {
      const child = path.join(directory, name);
      const actual = await realpath(child);
      if (!isWithin(realRoot, actual) || path.relative(child, actual)) throw Error('Linked folders are unavailable.');
      directory = actual;
    }
    const entries = await readdir(directory, { withFileTypes: true });
    const dirs = [];
    const files = [];
    const models = new Map();
    for (const entry of entries) {
      if (!isSegment(entry.name)) continue;
      if (entry.isDirectory()) dirs.push(entry.name);
      if (!entry.isFile() || !/\.(stl|obj)$/i.test(entry.name)) continue;
      const location = path.join(directory, entry.name);
      let info;
      try { info = await lstat(location); } catch { continue; }
      if (!info.isFile()) continue;
      const id = randomUUID();
      files.push({ id, name: entry.name, size: info.size, lastModified: info.mtimeMs });
      models.set(id, { location, root: realRoot });
    }
    if (state.last?.root !== root || state.last.trail.join('/') !== trail.join('/')) {
      await save({ ...state, last: { root, trail } });
    }
    visibleModels = models;
    return { ...publicState(), dirs, files };
  }

  return {
    state: () => queue(publicState),
    choose: folder => queue(async () => list(await realpath(folder), [])),
    browse: (id, trail) => queue(() => {
      const pin = state.pins.find(entry => entry.id === id);
      if (pin) return list(pin.path, []);
      if (id === 'last' && state.last) return list(state.last.root, trail ?? state.last.trail);
      throw Error('Choose a folder first.');
    }),
    pin: (enabled, id) => queue(async () => {
      if (enabled && state.last) {
        const folder = path.join(state.last.root, ...state.last.trail);
        if (!state.pins.some(pin => pin.path === folder)) {
          await save({ ...state, pins: [...state.pins, { path: folder, id: randomUUID() }] });
        }
      } else {
        const folder = state.last && path.join(state.last.root, ...state.last.trail);
        const pins = state.pins.filter(pin => id ? pin.id !== id : pin.path !== folder);
        if (pins.length !== state.pins.length) await save({ ...state, pins });
      }
      return publicState();
    }),
    async read(id) {
      const model = visibleModels.get(id);
      if (!model) throw Error('This model is no longer in the current folder.');
      const actual = await realpath(model.location);
      if (!isWithin(model.root, actual) || path.relative(model.location, actual)) throw Error('Linked models are unavailable.');
      const handle = await open(actual, 'r');
      try {
        const info = await handle.stat();
        if (!info.isFile() || info.size < 15 || info.size > maxModelBytes) throw Error('Invalid model size.');
        const data = Buffer.allocUnsafe(info.size);
        const { bytesRead } = await handle.read(data, 0, info.size, 0);
        if (bytesRead !== info.size) throw Error('The model changed while it was being read.');
        return data;
      } finally {
        await handle.close();
      }
    },
  };
}

module.exports = { createCollectionFolders };
