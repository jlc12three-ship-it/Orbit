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
