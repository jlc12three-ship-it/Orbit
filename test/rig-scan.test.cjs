const assert = require('node:assert/strict');
const test = require('node:test');
const { rigPartTier, rigSamplePlan, provisionalRig, scanBipedTail } = require('../scripts/rig-scan.cjs');

function part(min, max, area, count) {
  return {
    bounds: { min: { x: min, y: 0, z: 0 }, max: { x: max, y: 4, z: 2 } },
    area,
    count,
    visible: true,
    size: { length: () => Math.hypot(max - min, 4, 2) }
  };
}

test('a lightly tessellated nearby limb outranks a dense, distant detail', () => {
  const body = part(0, 10, 100, 40000);
  const limb = part(10.2, 13, 8, 12);
  const detail = part(30, 33, 8, 100000);
  assert.equal(rigPartTier(body, body, false), 1);
  assert.equal(rigPartTier(limb, body, false), 2);
  assert.equal(rigPartTier(detail, body, false), 3);
  assert.equal(rigPartTier(limb, body, true), 3);

  body.fit = limb.fit = true;
  const plan = rigSamplePlan([body, limb, detail], 100);
  assert.deepEqual(plan.map(entry => entry.part), [body, limb]);
  assert.equal(plan[1].count, limb.count);
  assert(plan.reduce((sum, entry) => sum + entry.count, 0) <= 100);
});

test('hidden parts stay out of the scan and visible tiers can be overridden', () => {
  const body = { tier: 1, visible: false, fit: true, area: 100, count: 100 };
  const limb = { tier: 2, visible: true, fit: false, area: 10, count: 10 };
  const detail = { tier: 3, visible: true, fit: false, area: 5, count: 6 };
  const parts = [body, limb, detail];
  assert.deepEqual(rigSamplePlan(parts).map(entry => entry.part), [limb]);
  detail.fit = true;
  assert.deepEqual(rigSamplePlan(parts).map(entry => entry.part), [detail]);
});

test('close biped and creature scores yield a provisional guide when supported', () => {
  const close = [['creature', 57], ['humanoid', 55], ['ooze', 32]];
  assert.equal(provisionalRig(close, { upright: 0.8, feet2: 0.5, feet4: 0.1 }), 'humanoid');
  assert.equal(provisionalRig(close, { upright: 0.3, feet2: 0.1, feet4: 0.6 }), 'creature');
  assert.equal(provisionalRig([['arachnid', 58], ...close], { upright: 0.8, feet2: 0.9, feet4: 0 }), null);
  assert.equal(provisionalRig([['creature', 43], ['humanoid', 42]], { upright: 0.8, feet2: 0.8, feet4: 0 }), null);
});

test('a continuous narrow extension adds three tail joints while broad or broken extensions do not', () => {
  const samples = Array.from({ length: 24 }, (_, i) => [
    0.47 + i % 4 * 0.02, 0.42, 0.5 + (Math.floor(i / 4) + 2.5) * 0.045 / 0.7
  ]);
  const scan = points => scanBipedTail(points, [0.5, 0.42], 0.5, [0.7, 1, 0.7]);
  const tail = scan(samples);
  assert.equal(tail.length, 3);
  assert(tail[0][2] < tail[1][2] && tail[1][2] < tail[2][2]);
  assert.deepEqual(scan(samples.filter((_, i) => i < 8 || i >= 12)), []);
  assert.deepEqual(scan(samples.map(([x, y, z]) => [(x - 0.5) * 5 + 0.5, y, z])), []);
});
