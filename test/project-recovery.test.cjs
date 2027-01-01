const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const raw = readFileSync(path.join(__dirname, '../scripts/project-runtime.cjs'), 'utf8');
const source = raw.slice(0, raw.indexOf("document.addEventListener('DOMContentLoaded'"));
function runtime(extra = {}) {
  return vm.runInNewContext(source + '\n({ readOrbitProject, restoreOrbitProject, validateOrbitRigData, recoveryDatabase, recoveryTransaction, setRevision(value) { Rh = value; } });',
    { Blob, File, TextEncoder, TextDecoder, ...extra });
}
function project(modelBytes, actualBytes = modelBytes, extra = {}) {
  const manifest = JSON.stringify({ version: 1, name: 'model.obj', modelBytes, vertices: 3, ...extra });
  const size = new ArrayBuffer(4);
  new DataView(size).setUint32(0, manifest.length, true);
  return new Blob(['ORBITP1\n', size, manifest, new Uint8Array(actualBytes)]);
}
test('truncated models are rejected before allocating paint layers', async () => {
  await assert.rejects(runtime().readOrbitProject(project(50, 20)), /Incomplete project data/);
  assert.equal((await runtime().readOrbitProject(project(50))).model.size, 50);
});
test('duplicate project opens reject instead of reporting a false success', async () => {
  const api = runtime({ Rh: 1, Uh: () => assert.fail('Invalid data reached model loader') });
  let finish;
  const pending = new Promise(resolve => { finish = resolve; });
  const input = { size: 12, slice: () => ({ arrayBuffer: () => pending }) };
  const first = api.restoreOrbitProject(input);
  await assert.rejects(api.restoreOrbitProject(input), /already opening/);
  finish(new ArrayBuffer(12));
  await assert.rejects(first, /not an Orbit project/);
});
test('blocked recovery storage rejects and closes a late connection', async () => {
  const request = {};
  const api = runtime({ indexedDB: { open: () => request } });
  const opening = api.recoveryDatabase();
  request.onblocked();
  await assert.rejects(opening, /blocked/);
  let closed = false;
  request.result = { close: () => { closed = true; } };
  request.onsuccess();
  assert(closed);
});
test('a failed recovery callback aborts its transaction and closes storage', async () => {
  const request = {};
  let aborted = false, closed = false;
  const api = runtime({ indexedDB: { open: () => request } });
  const operation = api.recoveryTransaction('readwrite', () => { throw Error('Write failed'); });
  request.result = {
    transaction: () => ({ objectStore: () => ({}), abort: () => { aborted = true; } }),
    close: () => { closed = true; },
  };
  request.onsuccess();
  await assert.rejects(operation, /Write failed/);
  assert(aborted && closed);
});

test('a model selected during project decoding is not overwritten by the older project', async () => {
  const api = runtime({ Rh: 1, Uh: () => assert.fail('Stale project reached model loader') });
  const blob = project(50);
  let unblock;
  const gate = new Promise(resolve => { unblock = resolve; });
  const input = { size: blob.size, slice(start, end) {
    const part = blob.slice(start, end);
    return start === 0 ? { async arrayBuffer() { await gate; return part.arrayBuffer(); } } : part;
  } };
  const opening = api.restoreOrbitProject(input);
  api.setRevision(2);
  unblock();
  await assert.rejects(opening, /replaced by another model/);
});


test('recovery writes explicitly request strict durability and wait for transaction completion', async () => {
  const request = {};
  let args, complete, closed = false;
  const transaction = { objectStore: () => ({}) };
  const api = runtime({ indexedDB: { open: () => request } });
  const writing = api.recoveryTransaction('readwrite', () => ({ result: 'committed' })).then(value => { complete = value; return value; });
  request.result = {
    transaction: (...params) => { args = params; return transaction; },
    close: () => { closed = true; },
  };
  request.onsuccess();
  await Promise.resolve();
  assert.equal(args[0], 'recovery');
  assert.equal(args[1], 'readwrite');
  assert.equal(args[2].durability, 'strict');
  assert.equal(complete, undefined);
  transaction.oncomplete();
  assert.equal(await writing, 'committed');
  assert(closed);
});

test('invalid project rig metadata is rejected before the model loader replaces existing work', async () => {
  const api = runtime({ Rh: 1, rigProfiles: { basic: {} }, poseJoints: Array(26), Uh: () => assert.fail('Malformed rig reached model loader') });
  const valid = { format: 'orbit-rig', version: 1, profile: 'basic', mesh: { signature: '50:ab~cd' },
    joints: [{ point: [1, 2, 3], angle: [0, 0, 0] }, ...Array(22).fill(null)] };
  assert.equal((await api.readOrbitProject(project(50, 50, { rig: valid }))).data.rig.mesh.signature, '50:ab~cd');
  for (const rig of [
    { ...valid, profile: 'invalid' }, { ...valid, joints: [{ point: [1, 2, 3] }] },
    { ...valid, mesh: {} }, { ...valid, mesh: { signature: 'bad' } },
  ]) await assert.rejects(api.restoreOrbitProject(project(50, 50, { rig })), /supported Orbit rig/);
  assert.throws(() => api.validateOrbitRigData(valid, { basic: {} }, 26, '50:ab~ef'), /different model/);
  assert.equal(api.validateOrbitRigData({ ...valid, mesh: { signature: '50:ab' } }, { basic: {} }, 26, '50:ab~cd').mesh.signature, '50:ab');
});
