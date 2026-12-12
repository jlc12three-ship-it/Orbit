const assert = require('node:assert/strict');
const test = require('node:test');
const { rigPartTier, rigSamplePlan } = require('../scripts/rig-scan.cjs');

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
