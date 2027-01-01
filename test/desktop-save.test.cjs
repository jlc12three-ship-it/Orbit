const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { createDesktopSaves, saveSpec, chunkLimit, formats } = require('../desktop-save.cjs');
const { saveOrbitBlob } = require('../scripts/save-blob.cjs');
const asArray = buffer => Uint8Array.from(buffer).buffer;

async function setup(t, options = {}) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-native-save-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const file = path.join(directory, 'saved.orbit');
  const owner = {};
  const events = [];
  const saves = createDesktopSaves({
    choose: async () => file, onEvent: (kind, state) => events.push([kind, state]), ...options,
  });
  return { directory, file, owner, saves, events };
}

test('suggested export names are sanitized and length and format are bounded', () => {
  assert.equal(saveSpec('project', '../unsafe.orbit', 1).defaultPath, '.._unsafe.orbit');
  assert.equal(saveSpec('project', 'CON.orbit', 1).defaultPath, 'Orbit.orbit');
  assert.equal(saveSpec('project', 'CON.model.orbit', 1).defaultPath, 'Orbit.orbit');
  assert.equal(saveSpec('video', 'movie.MP4', 12).extension, 'mp4');
  assert.equal(saveSpec('rig', 'creature.orbit-rig.json', 12).extension, 'json');
  assert.equal(saveSpec('mesh', 'painted.glb', 12).extension, 'glb');
  for (const args of [
    ['project','bad.exe',1], ['video','file.orbit',1], ['unknown','file.orbit',1],
    ['project','file.orbit',0], ['project','file.orbit',formats.project.limit + 1],
  ]) assert.throws(() => saveSpec(...args), /Invalid Orbit export/);
});

test('native project save commits exact multi-chunk bytes only after final flush', async t => {
  const { saves, file, directory, owner, events } = await setup(t);
  const first = Buffer.alloc(chunkLimit, 42), second = Buffer.from('last bytes');
  await fs.writeFile(file, 'original');
  const session = await saves.begin(owner, 'project', 'mesh.orbit', first.length + second.length);
  assert(saves.busy());
  assert.equal(await saves.write(owner, session.id, 0, asArray(first)), first.length);
  assert.equal(await fs.readFile(file, 'utf8'), 'original');
  assert.equal(await saves.write(owner, session.id, first.length, asArray(second)), first.length + second.length);
  assert.equal(await saves.finish(owner, session.id), true);
  assert.deepEqual(await fs.readFile(file), Buffer.concat([first, second]));
  assert.deepEqual(await fs.readdir(directory), ['saved.orbit']);
  assert(!saves.busy());
  assert.deepEqual(events.map(x => x[1]), ['choosing','writing','saved']);
});

test('cancelled and incomplete saves preserve an existing destination', async t => {
  const { saves, file, directory, owner } = await setup(t);
  await fs.writeFile(file, 'existing work');
  const session = await saves.begin(owner, 'project', 'mesh.orbit', 8);
  await saves.write(owner, session.id, 0, asArray(Buffer.from('part')));
  await saves.cancel(owner, session.id);
  assert.equal(await fs.readFile(file, 'utf8'), 'existing work');
  assert.deepEqual(await fs.readdir(directory), ['saved.orbit']);
  const incomplete = await saves.begin(owner, 'project', 'mesh.orbit', 8);
  await saves.write(owner, incomplete.id, 0, asArray(Buffer.from('part')));
  await assert.rejects(saves.finish(owner, incomplete.id), /incomplete/);
  assert.equal(await fs.readFile(file, 'utf8'), 'existing work');
  assert(!saves.busy());
});

test('save sessions cannot be hijacked, queue unlimited work or accept invalid offsets and chunks', async t => {
  const { saves, owner, directory } = await setup(t);
  const session = await saves.begin(owner, 'project', 'mesh.orbit', 8);
  await assert.rejects(saves.begin({}, 'project', 'mesh.orbit', 8), /already/);
  await assert.rejects(saves.write({}, session.id, 0, asArray(Buffer.from('part'))), /unavailable/);
  await assert.rejects(saves.write(owner, session.id, 0, new ArrayBuffer(chunkLimit + 1)), /chunk/);
  await assert.rejects(saves.write(owner, session.id, 0, 'not bytes'), /chunk/);
  const writing = saves.write(owner, session.id, 0, asArray(Buffer.from('part')));
  await assert.rejects(saves.write(owner, session.id, 4, asArray(Buffer.from('more'))), /in progress/);
  await writing;
  await assert.rejects(saves.write(owner, session.id, 2, asArray(Buffer.from('more'))), /sequence/);
  assert.deepEqual(await fs.readdir(directory), []);
  assert(!saves.busy());
});

test('a competing write to the destination is never overwritten', async t => {
  const { saves, owner, file, directory } = await setup(t);
  await fs.writeFile(file, 'old bytes');
  const session = await saves.begin(owner, 'project', 'mesh.orbit', 4);
  await saves.write(owner, session.id, 0, asArray(Buffer.from('new!')));
  await fs.writeFile(file, 'new external edit');
  await assert.rejects(saves.finish(owner, session.id), /destination changed/);
  assert.equal(await fs.readFile(file, 'utf8'), 'new external edit');
  assert.deepEqual(await fs.readdir(directory), ['saved.orbit']);
});

test('native Save As cancellation and renderer loss clean staged files without changing the destination', async t => {
  let choose;
  const { saves, owner, file, directory } = await setup(t, {
    choose: () => new Promise(resolve => { choose = resolve; }),
  });
  const pending = saves.begin(owner, 'project', 'mesh.orbit', 4);
  assert(saves.busy());
  await saves.cancel(owner); // renderer closed while native chooser is active
  choose(file);
  assert.equal(await pending, null);
  assert(!saves.busy());
  assert.deepEqual(await fs.readdir(directory), []);
  const cancelled = saves.begin(owner, 'project', 'mesh.orbit', 4);
  choose(null);
  assert.equal(await cancelled, null);
  assert.deepEqual(await fs.readdir(directory), []);
});

test('destination directory and newly created conflicting file cannot be overwritten', async t => {
  const { saves, owner, file } = await setup(t);
  await fs.mkdir(file);
  await assert.rejects(saves.begin(owner, 'project', 'mesh.orbit', 4), /regular file/);
  assert((await fs.lstat(file)).isDirectory());
  await fs.rmdir(file);
  const session = await saves.begin(owner, 'project', 'mesh.orbit', 4);
  await saves.write(owner, session.id, 0, asArray(Buffer.from('test')));
  await fs.writeFile(file, 'another process created this');
  await assert.rejects(saves.finish(owner, session.id), /changed/);
  assert.equal(await fs.readFile(file, 'utf8'), 'another process created this');
});

test('renderer blob helper sends bounded sequential chunks, waits for commit and cancels on error', async t => {
  const { saves, file, owner, directory } = await setup(t);
  globalThis.orbitNativeSave = {
    begin: (...args) => saves.begin(owner, ...args),
    write: (...args) => saves.write(owner, ...args),
    finish: (...args) => saves.finish(owner, ...args),
    cancel: (...args) => saves.cancel(owner, ...args),
  };
  t.after(() => { delete globalThis.orbitNativeSave; });
  const blob = new Blob([Buffer.alloc(chunkLimit, 1), Buffer.from('last')]);
  const progress = [];
  assert.equal(await saveOrbitBlob(blob, 'mesh.orbit', 'project', undefined, (bytes, size) => progress.push([bytes,size])), 'saved');
  assert.deepEqual(await fs.readFile(file), Buffer.from(await blob.arrayBuffer()));
  assert.deepEqual(progress, [[chunkLimit,blob.size],[blob.size,blob.size]]);
  const cancel = new AbortController();
  const original = await fs.readFile(file);
  await assert.rejects(saveOrbitBlob(blob, 'mesh.orbit', 'project', cancel.signal, () => cancel.abort()), { name: 'AbortError' });
  assert.deepEqual(await fs.readFile(file), original);
  assert.deepEqual(await fs.readdir(directory), ['saved.orbit']);
});

test('diagnostic reports use the same bounded writer and preserve an interrupted existing report', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-native-report-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'Orbit-diagnostics.txt');
  const owner = {};
  const saves = createDesktopSaves({ choose: async (spec, caller) => {
    assert.equal(spec.kind, 'report');
    assert.equal(caller, owner);
    return file;
  } });
  await fs.writeFile(file, 'prior report');
  const session = await saves.begin(owner, 'report', 'Orbit-diagnostics.txt', 3);
  await saves.write(owner, session.id, 0, asArray(Buffer.from('new')));
  await saves.cancel(owner, session.id);
  assert.equal(await fs.readFile(file, 'utf8'), 'prior report');
  const retry = await saves.begin(owner, 'report', 'Orbit-diagnostics.txt', 3);
  await saves.write(owner, retry.id, 0, asArray(Buffer.from('new')));
  await saves.finish(owner, retry.id);
  assert.equal(await fs.readFile(file, 'utf8'), 'new');
});
