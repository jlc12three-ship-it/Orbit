'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const manifest = require('../package.json');
const lock = require('../package-lock.json');
const { verifyRuntime } = require('../scripts/verify-runtime.cjs');

test('Electron is pinned to the exact runtime in the dependency lock', () => {
  const expected = manifest.devDependencies.electron;
  assert.match(expected, /^\d+\.\d+\.\d+$/);
  assert.equal(lock.packages['node_modules/electron'].version, expected);
});

test('runtime probe rejects a mismatched launched binary', async () => {
  const fake = { evaluate: async () => ({ electron: '35.7.5', chrome: '134.0.0.0', node: '22.0.0' }) };
  await assert.rejects(verifyRuntime(fake), /Running Electron does not match/);
});

test('runtime probe accepts the pinned binary only with valid runtime versions', async () => {
  const expected = { electron: manifest.devDependencies.electron, chrome: '156.0.0.0', node: '24.22.0' };
  assert.deepEqual(await verifyRuntime({ evaluate: async () => expected }), expected);
  await assert.rejects(verifyRuntime({ evaluate: async () => ({ ...expected, chrome: 'unknown' }) }));
});
