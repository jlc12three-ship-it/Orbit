const assert = require('node:assert/strict');
const test = require('node:test');
const { sceneDeadline, sceneTextureRequest } = require('../scripts/scene-loading.cjs');

test('a stalled scene asset read times out and can recover on the shared retry', async () => {
  const cache = new Map();
  let calls = 0;
  const retries = [];
  const load = () => ++calls === 1
    ? sceneDeadline(() => new Promise(() => {}), 'Environment texture read', 10)
    : Promise.resolve('decoded');
  const first = sceneTextureRequest(cache, 'Forest', load, error => retries.push(error.message));
  const second = sceneTextureRequest(cache, 'Forest', load, () => assert.fail('Duplicate retry'));
  assert.equal(first, second);
  assert.equal(await second, 'decoded');
  assert.equal(calls, 2);
  assert.deepEqual(retries, ['Environment texture read timed out']);
});

test('a failed scene asset can be loaded again later', async () => {
  const cache = new Map();
  await assert.rejects(sceneTextureRequest(cache, 'Forest', async () => { throw Error('Invalid scene data'); }, () => {}));
  assert.equal(cache.has('Forest'), false);
  assert.equal(await sceneTextureRequest(cache, 'Forest', async () => 'decoded', () => {}), 'decoded');
});

test('a long render does not consume the entire texture deadline and a hard limit remains',()=>{
  const {sceneBudget20}=require('../scripts/scene-loading.cjs');
  assert.equal(sceneBudget20(12000,24000,24000,12000),11000);
  assert.equal(sceneBudget20(12000,200,200,12000),11800);
  assert.equal(sceneBudget20(11000,24000,48000,12000),10000);
  assert.equal(sceneBudget20(10000,11500,59500,12000),500);
  assert.equal(sceneBudget20(500,500,60000,12000),0);
  assert.equal(sceneBudget20(1000,1000,12000,12000),0);
});

test('a saturated decoder may finish late without extending the hard stop',()=>{
  const {sceneBudget20}=require('../scripts/scene-loading.cjs');
  assert.equal(sceneBudget20(33000,1000,13000,45000),32000);
  assert.equal(sceneBudget20(32000,12000,59000,45000),1000);
  assert.equal(sceneBudget20(25000,12000,60000,45000),0);
});
