const test = require('node:test');
const assert = require('node:assert/strict');
const {sceneBytes13, unpackSceneMesh13, scenePropTextures13, scenePhotoStream13} = require('../scripts/scene-stream13.cjs');

const pack = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
const pass = x => x;

test('scene bytes survive base64 padding, empty payloads and all 256 byte values', () => {
  for (const length of [0, 1, 2, 3, 256, 14001]) {
    const a = Uint8Array.from({length}, (_, i) => i);
    assert.deepEqual(sceneBytes13(pack(a)), a);
  }
  assert.throws(() => sceneBytes13('!!!'));
});

test('packed model attributes match the original quantised decoding and index width', () => {
  const positions = Int16Array.of(-30000, 15, 30000, 0, -17, 1524);
  const normals = Int8Array.of(-127, 0, 127, 21, 70, 120);
  const uvs = Float32Array.of(0, 1, 0.375, -0.025);
  for (const high of [1, 65534, 65535, 65536, 92028]) {
    const indices = Uint32Array.of(1, high, 0);
    const mesh = unpackSceneMesh13([positions, normals, uvs, indices].map(pack));
    assert.deepEqual(mesh.positions, Float32Array.from(positions, i => i / 30000));
    assert.deepEqual(mesh.normals, Float32Array.from(normals, i => i / 127));
    assert.deepEqual(mesh.uvs, uvs);
    assert.deepEqual(mesh.indices, high < 65535 ? new Uint16Array(indices) : indices);
  }
});

test('static prop textures can be shared inside one build without conflating colour and data maps', () => {
  const make = (src, srgb) => ({src, srgb});
  const a = scenePropTextures13(make), b = scenePropTextures13(make);
  assert.equal(a('fir', true), a('fir', true));
  assert.notEqual(a('fir', true), a('fir', false));
  assert.notEqual(a('fir', true), b('fir', true));
  assert.notEqual(a('fir', true), a('bark', true));
});

test('shared maps survive queued and completed scene changes, then release exactly once', async () => {
  const reads = [], releases = [];
  const pool = scenePhotoStream13(key => { reads.push(key); return key; }, pass,
    key => ({key, dispose: () => releases.push(key)}));
  const [first, second] = await Promise.all([pool.load(['stone', 'sky']), pool.load(['stone', 'sky'])]);
  const third = await pool.load(['sky', 'sand']);
  assert.equal(first[0], second[0]);
  assert.equal(first[1], third[0]);
  assert.deepEqual(reads, ['stone', 'sky', 'sand']);
  assert.deepEqual(releases, ['stone']);
  pool.keep([]);
  pool.keep([]);
  assert.deepEqual(releases, ['stone', 'sky', 'sand']);
});

test('a cancelled photo read cannot start a decode or evict a newer request for the same key', async () => {
  const decoded = [];
  let resolve;
  const blocked = new Promise(r => {resolve = r;});
  let reads = 0;
  const pool = scenePhotoStream13(() => ++reads === 1 ? blocked : 'new',
    value => {decoded.push(value); return value;}, pass);
  const first = pool.load(['a']);
  await Promise.resolve();
  pool.keep([]);
  const next = pool.load(['a']);
  resolve('old');
  assert.deepEqual(await first, [null]);
  assert.deepEqual(await next, ['new']);
  assert.deepEqual(decoded, ['new']);
});

test('leaving during image decode avoids allocating a stale GPU texture', async () => {
  let finish, started;
  const decoding = new Promise(r => { started = r; });
  const pool = scenePhotoStream13(pass,
    () => new Promise(r => {finish = r; started();}),
    () => assert.fail('Stale image reached GPU'));
  const first = pool.load(['a']);
  await decoding;
  pool.keep([]);
  finish({});
  assert.deepEqual(await first, [null]);
});

test('a failed image can be retried without reloading its successful sibling', async () => {
  const reads = [];
  let fail = true;
  const pool = scenePhotoStream13(key => {reads.push(key); return key;},
    key => {if (key === 'normal' && fail) throw Error('Missing normal'); return key;}, pass);
  await assert.rejects(pool.load(['colour', 'normal']), /Missing normal/);
  fail = false;
  assert.deepEqual(await pool.load(['colour', 'normal']), ['colour', 'normal']);
  assert.deepEqual(reads, ['colour', 'normal', 'normal']);
});

test('a failed GPU texture allocation releases its decoded canvas and permits retry', async () => {
  const images = [];
  let fail = true;
  const pool = scenePhotoStream13(pass, () => {
    const image = { width: 4096, height: 4096, getContext() {} };
    images.push(image);
    return image;
  }, image => {
    if (fail) throw Error('GPU allocation failed');
    return { image, dispose() {} };
  });
  await assert.rejects(pool.load(['sky']), /GPU allocation failed/);
  assert.deepEqual([images[0].width, images[0].height], [1, 1]);
  fail = false;
  const [texture] = await pool.load(['sky']);
  assert.equal(texture.image.width, 4096);
  pool.keep([]);
  assert.deepEqual([images[1].width, images[1].height], [1, 1]);
});
