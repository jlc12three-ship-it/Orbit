const assert = require('node:assert/strict');
const { mkdtemp, mkdir, realpath, rm, symlink, writeFile, readdir, truncate } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { createCollectionFolders } = require('../collection-folders.cjs');

test('Collection pins and the last nested location persist across launches', async t => {
  const temp = await mkdtemp(path.join(tmpdir(), 'orbit-collection-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const folder = await realpath(temp);
  const models = path.join(folder, 'Models');
  const nested = path.join(models, 'Nested');
  await mkdir(nested, { recursive: true });
  const mesh = 'v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n';
  await writeFile(path.join(nested, 'model.obj'), mesh);
  await writeFile(path.join(nested, 'notes.txt'), 'Notes');
  const settings = path.join(folder, 'collection.json');
  let collection = createCollectionFolders(settings, 1024);
  assert.deepEqual((await collection.choose(models)).dirs, ['Nested']);
  await assert.rejects(collection.browse('last', ['..']), /Invalid folder path/);
  const listed = await collection.browse('last', ['Nested']);
  assert.deepEqual(listed.files.map(file => file.name), ['model.obj']);
  assert.equal((await collection.read(listed.files[0].id)).toString(), mesh);
  const pinned = await collection.pin(true);
  assert.equal(pinned.pinned, true);

  collection = createCollectionFolders(settings, 1024);
  const restored = await collection.browse('last');
  assert.deepEqual(restored.last.trail, ['Nested']);
  assert.equal(restored.pins[0].path, nested);
  await collection.browse(pinned.pins[0].id);
  assert.equal((await collection.state()).last.label, nested);
  assert.deepEqual((await collection.pin(false)).pins, []);
  await rm(nested, { recursive: true });
  await assert.rejects(collection.browse('last'), { code: 'ENOENT' });
});

test('recursive Collection search stays in the selected folder and distinguishes duplicate names', async t => {
  const temp = await mkdtemp(path.join(tmpdir(), 'orbit-search-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const root = path.join(temp, 'Models');
  await mkdir(path.join(root, 'One', 'Two'), { recursive: true });
  const mesh = 'v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n';
  await writeFile(path.join(root, 'model.obj'), mesh);
  await writeFile(path.join(root, 'One', 'Two', 'model.obj'), mesh);
  await writeFile(path.join(root, 'One', 'model.stl'), mesh);
  await writeFile(path.join(root, 'One', 'model.txt'), mesh);
  await mkdir(path.join(temp, 'Outside'));
  await writeFile(path.join(temp, 'Outside', 'model.obj'), mesh);
  await symlink(path.join(temp, 'Outside'), path.join(root, 'Linked'), 'junction');

  const collection = createCollectionFolders(path.join(temp, 'prefs.json'), 1024);
  const listing = await collection.choose(root);
  const { files } = await collection.search('MODEL', 'OBJ');
  assert.deepEqual(files.map(file => file.relativeFolder).sort(), ['', 'One/Two']);
  assert.equal((await collection.read(files.find(file => file.relativeFolder).id)).toString(), mesh);
  assert.equal((await collection.read(listing.files[0].id)).toString(), mesh);
  await collection.browse('last', ['One']);
  assert.deepEqual((await collection.search('model', 'STL')).files.map(file => file.relativeFolder), ['']);
  const cancelled = collection.search('model', '');
  collection.cancelSearch();
  assert.equal(await cancelled, null);
  await assert.rejects(collection.read(files[0].id), /no longer in the current folder/);
});


test('desktop thumbnails are reused after restart and refreshed when a model changes', async t => {
  const temp = await mkdtemp(path.join(tmpdir(), 'orbit-thumbnails-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const root = path.join(temp, 'Models');
  const nested = path.join(root, 'Nested');
  await mkdir(nested, { recursive: true });
  const mesh = 'v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n';
  const name = 'model.obj';
  const source = path.join(nested, name);
  await writeFile(source, mesh);
  await writeFile(path.join(root, name), mesh);
  const settings = path.join(temp, 'prefs.json');
  const thumbnail = 'data:image/png;base64,AA==';
  let collection = createCollectionFolders(settings, 1024);

  await collection.choose(root);
  const { files } = await collection.search('model', 'OBJ');
  const match = files.find(file => file.relativeFolder === 'Nested');
  const preview = await collection.readPreview(match.id);
  assert.equal(preview.data.toString(), mesh);
  await collection.saveThumbnail(match.id, preview.revision, thumbnail);
  assert.equal(await collection.getThumbnail(files.find(file => !file.relativeFolder).id), null);

  collection = createCollectionFolders(settings, 1024);
  await collection.browse('last');
  const { files: [file] } = await collection.browse('last', ['Nested']);
  assert.equal(await collection.getThumbnail(file.id), thumbnail);
  await writeFile(source, mesh.replace('1 0 0', '2 0 0'));
  assert.equal(await collection.getThumbnail(file.id), null);
  await collection.saveThumbnail(file.id, preview.revision, thumbnail);
  assert.equal(await collection.getThumbnail(file.id), null);

  const updated = await collection.readPreview(file.id);
  await collection.saveThumbnail(file.id, updated.revision, thumbnail);
  assert.equal(await collection.getThumbnail(file.id), thumbnail);
  await rm(source);
  await assert.rejects(collection.getThumbnail(file.id), { code: 'ENOENT' });
});

test('bounded metadata batches retain all models, sizes and cancellation semantics', async t => {
  const temp = await mkdtemp(path.join(tmpdir(), 'orbit-batch-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const folder = path.join(temp, 'Models');
  await mkdir(folder);
  const names = Array.from({ length: 67 }, (_, i) => 'mesh-' + String(i).padStart(3, '0') + '.obj');
  await Promise.all(names.map(name => writeFile(path.join(folder, name), 'v 0 0 0\nv 1 0 0\nf 1 2 3\n')));
  const collection = createCollectionFolders(path.join(temp, 'prefs.json'), 1024);
  const listing = await collection.choose(folder);
  assert.deepEqual(listing.files.map(f => f.name).sort(), names);
  assert(listing.files.every(f => f.size === 24));
  const found = await collection.search('mesh-', '');
  assert.deepEqual(found.files.map(f => f.name), listing.files.map(f => f.name));
  const stale = collection.search('mesh-', '');
  const current = collection.search('mesh-005', '');
  assert.equal(await stale, null);
  assert.deepEqual((await current).files.map(f => f.name), ['mesh-005.obj']);
});

test('an oversized thumbnail is disposable and regenerates without touching the model', async t => {
  const temp = await mkdtemp(path.join(tmpdir(), 'orbit-thumbnail-cap-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const root = path.join(temp, 'Models');
  await mkdir(root);
  const mesh = 'v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n';
  await writeFile(path.join(root, 'fixture.obj'), mesh);
  const collection = createCollectionFolders(path.join(temp, 'prefs.json'), 1024);
  const { files: [file] } = await collection.choose(root);
  const preview = await collection.readPreview(file.id);
  const uri = 'data:image/png;base64,AA==';
  await collection.saveThumbnail(file.id, preview.revision, uri);
  const cache = path.join(temp, 'collection-thumbnails');
  const [entry] = await readdir(cache);
  await truncate(path.join(cache, entry), 3 * 1024 * 1024);
  assert.equal(await collection.getThumbnail(file.id), null);
  assert.equal((await collection.read(file.id)).toString(), mesh);
  await collection.saveThumbnail(file.id, preview.revision, uri);
  assert.equal(await collection.getThumbnail(file.id), uri);
});
