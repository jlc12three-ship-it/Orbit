const { test } = require('node:test');
const assert = require('node:assert/strict');
const { propReader18, tileReader18, photoLimit18 } = require('../scripts/scene-cache18.cjs');

test('returning to a prop reuses the source but never a disposed geometry or material', () => {
  let reads = 0;
  const load = propReader18(() => {
    reads++;
    return JSON.stringify({diff:'colour', models:[['p','n','uv','i']]});
  });
  const first = load('oak');
  first.models[0].geo = {disposed:true};
  first.mat = {disposed:true};
  const next = load('oak');
  assert.equal(reads, 1);
  assert.equal(next.diff, 'colour');
  assert.deepEqual(next.models, [['p','n','uv','i']]);
  assert.equal(next.mat, undefined);
});

test('packed prop eviction is byte bounded and recently used data survives', () => {
  const reads = [];
  const load = propReader18(id => {reads.push(id);return id==='big'?'{"diff":"larger"}':'{}';}, 4);
  for (const id of ['a','b','a','c','big','big','a','b']) load(id);
  assert.deepEqual(reads, ['a','b','c','big','big','b']);
});

test('a malformed prop never poisons a second attempt', () => {
  const attempts = ['', '{broken', '{"diff":"ok"}'];
  const load = propReader18(() => attempts.shift());
  assert.throws(() => load('a'), /Missing scene/);
  assert.throws(() => load('a'), SyntaxError);
  assert.equal(load('a').diff,'ok');
});

test('terrain and props coalesce identical decodes across builds and retry failures', async () => {
  const reads = [];
  const load = tileReader18(id => {
    reads.push(id);
    if (reads.length===1) throw Error('bad data');
    return {id};
  }, 2);
  const request = load('snow','Diffuse');
  assert.equal(request,load('snow','Diffuse'));
  await assert.rejects(request,/bad data/);
  const snow = await load('snow','Diffuse');
  assert.equal(await load('snow','Diffuse'), snow);
  await load('snow','arm');
  await load('bark','arm');
  assert.notEqual(await load('snow','Diffuse'), snow);
  assert.deepEqual(reads, ['tile15_snow_Diffuse','tile15_snow_Diffuse','tile15_snow_arm','tile15_bark_arm','tile15_snow_Diffuse']);
});

test('an evicted tile failing late cannot remove its newer replacement', async () => {
  let reject, first=true;
  const load = tileReader18(id => {
    if (!first) return {id};
    first=false;
    return new Promise((_, no) => {reject=no;});
  }, 1);
  const old = load('sand','arm');
  await load('bark','arm');
  const fresh = load('sand','arm');
  reject(Error('old error'));
  await assert.rejects(old, /old error/);
  assert.equal(load('sand','arm'), fresh);
});

test('the ground upload size is tiered with no resampling in Cinematic', () => {
  assert.deepEqual(['performance','standard','cinematic'].map(photoLimit18), [1024,2048,Infinity]);
});

const vm = require('node:vm');
const fs = require('node:fs');
const { sceneBytes13, scenePhotoStream13 } = require('../scripts/scene-stream13.cjs');
const { sceneDeadline } = require('../scripts/scene-loading.cjs');
const cacheCode = fs.readFileSync(require.resolve('../scripts/scene-cache18.cjs'), 'ascii').split('if (typeof module')[0];

function webpHeader(height = 4096) {
  const bytes = Buffer.alloc(30);
  bytes.write('RIFF');
  bytes.write('WEBPVP8 ', 8);
  bytes.set([0x9d, 1, 0x2a], 23);
  bytes.writeUInt16LE(4096, 26);
  bytes.writeUInt16LE(height, 28);
  return bytes.toString('base64');
}

function photoHarness(tier, overrides = {}) {
  const calls = [];
  const decode = vm.runInNewContext(cacheCode + '\nphotoImage18', {
    sceneBytes13, sceneDeadline, Blob, sceneTier13: () => tier,
    URL: {
      createObjectURL(blob) { calls.push(['create', blob.type]); return 'blob:scene'; },
      revokeObjectURL(url) { calls.push(['release', url]); },
    },
    async sceneImage(url) {
      calls.push(['image', url]);
      return {naturalWidth:4096, naturalHeight:2048};
    },
    async createImageBitmap(blob, options) {
      calls.push(['bitmap', blob.type, {...options}]);
      return {close() { calls.push(['close']); }};
    },
    document: {createElement: () => ({
      getContext(type, options) {
        calls.push([type, options.colorSpace]);
        return {drawImage(_, ...args) { calls.push(['draw', ...args]); }};
      },
    })},
    ...overrides,
  });
  return {decode, calls};
}

test('the photo stream resizes 4k ground during decode and closes every bitmap', async () => {
  for (const [tier, size] of [['performance',1024],['standard',2048],['cinematic',4096]]) {
    const {decode, calls} = photoHarness(tier);
    const stream = scenePhotoStream13(() => webpHeader(), decode, image => ({image}));
    const [texture] = await stream.load(['ground']);
    assert.equal(texture.image.width, size);
    assert.equal(texture.image.height, size);
    const options = {colorSpaceConversion:'none', premultiplyAlpha:'none'};
    if (size < 4096) Object.assign(options, {resizeWidth:size, resizeHeight:size, resizeQuality:'high'});
    assert.deepEqual(calls, [
      ['bitmap','image/webp',options], ['2d','srgb'], ['draw',0,0,size,size], ['close'],
    ]);
  }
});

test('panoramas stay full resolution and shared snow is never redecoded', async () => {
  const {decode, calls} = photoHarness('performance');
  const snow = {};
  assert.equal(await decode(snow), snow);
  const sky = await decode(webpHeader(2048));
  assert.deepEqual([sky.naturalWidth, sky.naturalHeight], [4096,2048]);
  assert.deepEqual(calls, [['create','image/webp'], ['image','blob:scene'], ['release','blob:scene']]);
});

test('unsupported bitmap decoders use a temporary blob URL and respect the tier', async () => {
  for (const createImageBitmap of [undefined, async () => { throw Error('unsupported'); }]) {
    const {decode, calls} = photoHarness('standard', {
      createImageBitmap, sceneImage: async () => ({naturalWidth:4096, naturalHeight:4096}),
    });
    assert.equal((await decode(webpHeader())).width, 2048);
    assert.deepEqual(calls.at(-1), ['release','blob:scene']);
  }
});

test('bitmap and URL cleanup survive canvas and image decode failures', async () => {
  const {decode, calls} = photoHarness('performance', {
    document: {createElement() { throw Error('canvas unavailable'); }},
    sceneImage: async () => { throw Error('bad image'); },
  });
  await assert.rejects(decode(webpHeader()), /bad image/);
  assert.deepEqual(calls.slice(1), [['close'], ['create','image/webp'], ['release','blob:scene']]);
});
