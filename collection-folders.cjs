const { createHash, randomUUID } = require('node:crypto');
const { lstat, mkdir, readdir, readFile, realpath, rename, rm, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { modelRevision, readStableFile } = require('./file-read.cjs');

const thumbnailLimit = 512;
const maxThumbnailLength = 384 * 1024;
const previewVersion = 1;

// Limit outstanding filesystem work, retaining directory order and cancellation.
const metadataBatchSize = 16;

async function mapMetadata(items, describe, current = () => true) {
  const results = [];
  for (let i = 0; i < items.length && current(); i += metadataBatchSize) {
    const batch = await Promise.all(items.slice(i, i + metadataBatchSize).map(describe));
    for (const result of batch) if (result) results.push(result);
  }
  return results;
}

function createCollectionFolders(settingsFile, maxModelBytes) {
  const thumbnailDirectory = path.join(path.dirname(settingsFile), 'collection-thumbnails');
  const thumbnailFiles = new Set();
  let thumbnailWrites = Promise.resolve();
  let thumbnailIndexReady = false;
  let state;
  let pending = Promise.resolve();
  let visibleModels = new Map();
  let searchModels = new Map();
  let searchRevision = 0;

  function cancelSearch() {
    searchRevision++;
    searchModels = new Map();
  }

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
    const temporary = settingsFile + '.' + randomUUID() + '.tmp';
    try {
      await writeFile(temporary, JSON.stringify(next));
      await rename(temporary, settingsFile);
      state = next;
    } finally {
      await rm(temporary, { force: true });
    }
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

  async function resolveFolder(root, trail) {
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
    return directory;
  }

  async function list(root, trail) {
    cancelSearch();
    const directory = await resolveFolder(root, trail);
    const entries = await readdir(directory, { withFileTypes: true });
    const dirs = [];
    const names = [];
    const models = new Map();
    for (const entry of entries) {
      if (!isSegment(entry.name)) continue;
      if (entry.isDirectory()) dirs.push(entry.name);
      if (!entry.isFile() || !/\.(stl|obj)$/i.test(entry.name)) continue;
      names.push(entry.name);
    }
    const files = await mapMetadata(names, name => describeModel(models, root, directory, name));
    if (state.last?.root !== root || state.last.trail.join('/') !== trail.join('/')) {
      await save({ ...state, last: { root, trail } });
    }
    visibleModels = models;
    return { ...publicState(), dirs, files };
  }

  async function describeModel(models, root, directory, name) {
    const location = path.join(directory, name);
    let info;
    try { info = await lstat(location); } catch { return null; }
    if (!info.isFile()) return null;
    const id = randomUUID();
    models.set(id, { location, root });
    return { id, name, size: info.size, lastModified: info.mtimeMs };
  }

  async function search(query, format) {
    if (typeof query !== 'string' || query.length > 500 || !['', 'OBJ', 'STL'].includes(format)) {
      throw Error('Invalid Collection search.');
    }
    cancelSearch();
    const revision = searchRevision;
    const last = await queue(() => state.last);
    const matches = [];
    const models = new Map();
    let skipped = 0;
    if (!last || !query.trim() || revision !== searchRevision) return null;
    const start = await resolveFolder(last.root, last.trail);
    const pendingFolders = [start];
    const needle = query.trim().toLowerCase();

    while (pendingFolders.length && revision === searchRevision) {
      const folder = pendingFolders.pop();
      let entries;
      try {
        const actual = await realpath(folder);
        if (!isWithin(start, actual) || path.relative(folder, actual)) continue;
        entries = await readdir(folder, { withFileTypes: true });
      } catch (error) {
        if (folder === start) throw error;
        skipped++;
        continue;
      }
      const relativeFolder = path.relative(start, folder).split(path.sep).join('/');
      const names = [];
      for (const entry of entries) {
        if (revision !== searchRevision) return null;
        if (!isSegment(entry.name)) continue;
        if (entry.isDirectory()) pendingFolders.push(path.join(folder, entry.name));
        if (!entry.isFile() || !entry.name.toLowerCase().includes(needle)) continue;
        const extension = /\.(stl|obj)$/i.exec(entry.name)?.[1].toUpperCase();
        if (!extension || (format && format !== extension)) continue;
        names.push(entry.name);
      }
      const files = await mapMetadata(names, name => describeModel(models, last.root, folder, name),
        () => revision === searchRevision);
      if (revision !== searchRevision) return null;
      for (const file of files) matches.push({ ...file, relativeFolder });
    }

    if (revision !== searchRevision) return null;
    searchModels = models;
    return { files: matches, skipped };
  }

  async function resolveModel(id) {
    const model = visibleModels.get(id) ?? searchModels.get(id);
    if (!model) throw Error('This model is no longer in the current folder.');
    const actual = await realpath(model.location);
    if (!isWithin(model.root, actual) || path.relative(model.location, actual)) throw Error('Linked models are unavailable.');
    return actual;
  }

  function thumbnailPath(location) {
    const key = createHash('sha256').update(location).digest('hex');
    return path.join(thumbnailDirectory, key + '.json');
  }

  async function readModel(id, forPreview = false) {
    const actual = await resolveModel(id);
    const result = await readStableFile(actual, {
      minimum: 15, maximum: maxModelBytes, invalidMessage: 'Invalid model size.',
      changedMessage: 'The model changed while it was being read.',
    });
    return forPreview ? result : result.data;
  }

  async function getThumbnail(id) {
    const location = await resolveModel(id);
    const info = await lstat(location, { bigint: true });
    if (!info.isFile()) return null;
    try {
      const record = JSON.parse(await readFile(thumbnailPath(location), 'utf8'));
      return record.version === previewVersion && record.revision === modelRevision(info)
        && validThumbnail(record.image) ? record.image : null;
    } catch {
      return null;
    }
  }

  function validThumbnail(image) {
    return typeof image === 'string' && image.length <= maxThumbnailLength
      && /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(image);
  }

  function saveThumbnail(id, revision, image) {
    if (!validThumbnail(image)) throw Error('Invalid Collection thumbnail.');
    const write = thumbnailWrites.then(async () => {
      const location = await resolveModel(id);
      const info = await lstat(location, { bigint: true });
      if (!info.isFile() || modelRevision(info) !== revision) return;
      await mkdir(thumbnailDirectory, { recursive: true });
      if (!thumbnailIndexReady) {
        const files = (await readdir(thumbnailDirectory)).filter(name => /^[a-f0-9]{64}\.json$/.test(name));
        const entries = await mapMetadata(files, async name => {
          const file = path.join(thumbnailDirectory, name);
          try { return { file, modified: (await lstat(file)).mtimeMs }; }
          catch (error) { if (error.code !== 'ENOENT') throw error; return null; }
        });
        entries.sort((a, b) => a.modified - b.modified);
        for (const entry of entries) thumbnailFiles.add(entry.file);
        thumbnailIndexReady = true;
      }
      const file = thumbnailPath(location);
      const temporary = file + '.tmp';
      try {
        await writeFile(temporary, JSON.stringify({ version: previewVersion, revision, image }));
        await rename(temporary, file);
      } finally {
        await rm(temporary, { force: true });
      }
      thumbnailFiles.delete(file);
      thumbnailFiles.add(file);
      while (thumbnailFiles.size > thumbnailLimit) {
        const oldest = thumbnailFiles.values().next().value;
        await rm(oldest, { force: true });
        thumbnailFiles.delete(oldest);
      }
    });
    thumbnailWrites = write.catch(() => {});
    return write;
  }

  return {
    state: () => queue(publicState),
    search,
    cancelSearch,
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
    read: id => readModel(id),
    readPreview: id => readModel(id, true),
    getThumbnail,
    saveThumbnail,
  };
}

module.exports = { createCollectionFolders };
