const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { tmpdir } = require('node:os');
const { test } = require('node:test');
const { createCollectionSettings, maxSettingsBytes, validateCollectionSettings } = require('../collection-settings.cjs');
const { createCollectionFolders } = require('../collection-folders.cjs');

async function setup(t) {
  const dir = await fs.mkdtemp(path.join(tmpdir(), 'orbit-prefs-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const folder = await fs.realpath(dir);
  const models = path.join(folder, 'Models');
  await fs.mkdir(models);
  const file = path.join(folder, 'collection.json');
  const value = { last: { root: models, trail: [] }, pins: [{ id: randomUUID(), path: models }] };
  return { folder, models, file, backup: file + '.bak', value };
}

test('legacy settings are validated and backed up byte-for-byte in structure without changing the primary', async t => {
  const { file, backup, value } = await setup(t);
  await fs.writeFile(file, JSON.stringify(value, null, 2));
  const store = createCollectionSettings(file);
  assert.deepEqual(await store.load(), value);
  assert.deepEqual(JSON.parse(await fs.readFile(backup, 'utf8')), value);
  assert.equal(await fs.readFile(file, 'utf8'), JSON.stringify(value, null, 2));
  assert.equal(store.notice, '');
});

test('a corrupt primary recovers latest pins and preserves exact damaged original', async t => {
  const { file, backup, models, folder } = await setup(t);
  let collection = createCollectionFolders(file, 1024);
  await collection.choose(models);
  const pinned = await collection.pin(true);
  const bytes = Buffer.from('{"broken":');
  await fs.writeFile(file, bytes);
  const events = [];
  collection = createCollectionFolders(file, 1024, { onEvent: event => events.push(event) });
  const state = await collection.state();
  assert.deepEqual(state.pins, pinned.pins);
  assert.match(state.notice, /recovered from a backup/);
  assert.deepEqual(await fs.readFile(file), await fs.readFile(backup));
  const archived = (await fs.readdir(folder)).find(name => name.startsWith('collection.json.damaged-'));
  assert.deepEqual(await fs.readFile(path.join(folder, archived)), bytes);
  assert.deepEqual((await collection.browse('last')).pins, pinned.pins);
  assert.deepEqual(events, ['recovered']);
  assert.equal((await createCollectionFolders(file, 1024).state()).notice, '');
});

test('missing primary recovers the backup without inventing a damaged file', async t => {
  const { file, backup, value, folder } = await setup(t);
  await fs.writeFile(backup, JSON.stringify(value));
  const store = createCollectionSettings(file);
  assert.deepEqual(await store.load(), value);
  assert.deepEqual(JSON.parse(await fs.readFile(file, 'utf8')), value);
  assert(!(await fs.readdir(folder)).some(name => name.includes('.damaged-')));
});

test('two damaged settings files offer a fresh state without discarding either original', async t => {
  const { file, backup, value, folder } = await setup(t);
  const one = '{"last":"bad","pins":[]}';
  const two = '{"last":null,"pins":[{}]}';
  await fs.writeFile(file, one);
  await fs.writeFile(backup, two);
  const store = createCollectionSettings(file);
  assert.deepEqual(await store.load(), { last: null, pins: [] });
  assert.match(store.notice, /Original settings are retained/);
  assert.equal(await fs.readFile(file, 'utf8'), one);
  assert.equal(await fs.readFile(backup, 'utf8'), two);
  assert.deepEqual(await store.save(value), value);
  const archived = (await fs.readdir(folder)).filter(name => name.includes('.damaged-'));
  assert.equal(archived.length, 2);
  assert.deepEqual((await Promise.all(archived.map(name => fs.readFile(path.join(folder, name), 'utf8')))).sort(), [one, two].sort());
  assert.deepEqual(JSON.parse(await fs.readFile(backup, 'utf8')), value);
});

test('a non-regular primary is never replaced or treated as missing', async t => {
  const { file, backup, value } = await setup(t);
  await fs.mkdir(file);
  await fs.writeFile(backup, JSON.stringify(value));
  const store = createCollectionSettings(file);
  await assert.rejects(store.load(), /regular file/);
  assert((await fs.lstat(file)).isDirectory());
  assert.deepEqual(JSON.parse(await fs.readFile(backup, 'utf8')), value);
});

test('failure to refresh backup does not prevent using a valid primary or commit', async t => {
  const { file, backup, value } = await setup(t);
  await fs.writeFile(file, JSON.stringify(value));
  await fs.mkdir(backup);
  const events = [];
  const store = createCollectionSettings(file, { onEvent: s => events.push(s) });
  assert.deepEqual(await store.load(), value);
  assert.match(store.notice, /could not be backed up/);
  const changed = { ...value, pins: [] };
  assert.deepEqual(await store.save(changed), changed);
  assert.deepEqual(JSON.parse(await fs.readFile(file, 'utf8')), changed);
  assert((await fs.lstat(backup)).isDirectory());
  assert.deepEqual(events, ['backup-failed', 'backup-failed']);
  await fs.rmdir(backup);
  await store.save(value);
  assert.equal(store.notice, '');
  assert.deepEqual(JSON.parse(await fs.readFile(backup, 'utf8')), value);
});

test('failed primary save leaves the current state and backup intact, allowing retry', async t => {
  const { file, backup, value } = await setup(t);
  const store = createCollectionSettings(file);
  await store.load();
  await store.save(value);
  await fs.rename(file, file + '.old');
  await fs.mkdir(file);
  await assert.rejects(store.save({ last: null, pins: [] }), /regular file/);
  assert.deepEqual(await store.load(), value);
  assert.deepEqual(JSON.parse(await fs.readFile(backup, 'utf8')), value);
  await fs.rmdir(file);
  await fs.rename(file + '.old', file);
  const changed = { last: value.last, pins: [] };
  await store.save(changed);
  assert.deepEqual(await store.load(), changed);
});

test('oversized metadata is not loaded into memory and can be restored from backup', async t => {
  const { file, backup, value, folder } = await setup(t);
  const handle = await fs.open(file, 'w');
  await handle.truncate(maxSettingsBytes + 1);
  await handle.close();
  await fs.writeFile(backup, JSON.stringify(value));
  assert.deepEqual(await createCollectionSettings(file).load(), value);
  const damaged = (await fs.readdir(folder)).find(name => name.includes('.damaged-'));
  assert.equal((await fs.stat(path.join(folder, damaged))).size, maxSettingsBytes + 1);
});

test('relative roots, traversal segments and duplicate pin identities are rejected', async t => {
  const { value } = await setup(t);
  for (const invalid of [
    { last: { root: 'relative-folder', trail: [] }, pins: [] },
    { last: { ...value.last, trail: ['..'] }, pins: [] },
    { ...value, pins: [value.pins[0], value.pins[0]] },
    { ...value, pins: [{ ...value.pins[0], id: 'last' }] },
    { ...value, pins: [{ ...value.pins[0], path: 'relative' }] },
  ]) assert.throws(() => validateCollectionSettings(invalid), /Invalid Collection/);
});
