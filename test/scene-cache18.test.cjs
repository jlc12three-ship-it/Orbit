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
