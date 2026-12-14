const assert = require('node:assert/strict');
const { test } = require('node:test');
const { computeRigWeights } = require('../scripts/rig-weight-kernel.cjs');

const point = (x, y, z = 0) => ({ x, y, z });
const hips = [
  { i: 0, start: point(0, 1), delta: point(0, 1), len: 1 },
  { i: 9, start: point(-1, .4), delta: point(0, .6), len: .36 },
  { i: 11, start: point(1, .4), delta: point(0, .6), len: .36 },
];
const footwear = [
  { i: 10, j: 9, point: point(-1, 0) },
  { i: 12, j: 11, point: point(1, 0) },
];
const defaults = {
  vertexCount: 4, rest: Float32Array.of(-1, 0, 0, 1, .03, 0, 0, 1.7, 0, .5, 2, 0),
  joints: [0, 5, 9, 10, 11, 12].map(i => ({ i })), jointCount: 26,
  rigidOwners: Int8Array.of(-1, -1, -1, 5), parents: new Int8Array(26).fill(-1),
  activeRig: 'humanoid', span: 3, segments: hips, up: point(0, 1), headForward: null,
  tailJoints: [], torsoJoints: [0, 9, 11], planted: .15, legIsolation: true,
  thighGate: .8, shinGate: .25, footwear, availableLegSegments: hips.slice(1),
};

test('planted biped feet stay on their own leg and a raised accessory follows its assigned hand', () => {
  const { owners, weights } = computeRigWeights(defaults);
  assert.equal(owners[0], 10);
  assert.equal(weights[0], 1);
  assert.deepEqual(Array.from(owners.slice(4, 6)), [12, 11]);
  assert.equal(owners[8], 0);
  assert.equal(owners[12], 5);
  assert.deepEqual(Array.from(weights.slice(12)), [1, 0, 0, 0]);
  for (let i = 0; i < weights.length; i += 4) {
    assert(Math.abs(weights.slice(i, i + 4).reduce((sum, weight) => sum + weight, 0) - 1) < 1e-6);
  }
});

test('a quadruped accessory keeps a rigid joint assignment through weight calculation', () => {
  const { owners, weights } = computeRigWeights({ ...defaults, activeRig: 'creature', legIsolation: false, planted: -Infinity });
  assert.equal(owners[12], 5);
  assert.equal(weights[12], 1);
});
