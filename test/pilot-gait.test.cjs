const assert = require('node:assert/strict');
const test = require('node:test');
const { advancePilotStride, pilotLegPhase, pilotLateralLanding, settlePilotPawHeight } = require('../scripts/pilot-gait.cjs');

const creatureOffsets = [0, 0.5, 0.75, 0.25];

test('the hind legs keep advancing through creature walk and sprint transitions', () => {
  const gait = { creature: true, phase: 0, sprint: 0 };
  let phases = creatureOffsets.slice();
  for (const sprinting of [true, false]) {
    for (let frame = 0; frame < 80; frame++) {
      advancePilotStride(gait, 0.01, 1, sprinting);
      const next = creatureOffsets.map((offset, index) => pilotLegPhase(gait, offset, index));
      for (const [index, phase] of next.entries()) {
        const advance = (phase - phases[index] + 1) % 1;
        assert(advance > 0 && advance < 0.02, `Leg ${index}: ${advance}`);
      }
      phases = next;
    }
    assert.equal(gait.sprint, Number(sprinting));
  }
});

test('sprint input at rest cannot move feet and humanoid legs stay in opposite phase', () => {
  const gait = { creature: false, phase: 0.83, sprint: 0 };
  advancePilotStride(gait, 0, 1, true);
  assert.deepEqual(gait, { creature: false, phase: 0.83, sprint: 0 });
  for (let i = 0; i < 15; i++) {
    advancePilotStride(gait, 0.1, 1, true);
    const first = pilotLegPhase(gait, 0, 0);
    const second = pilotLegPhase(gait, 0.5, 1);
    assert(Math.abs(Math.abs(first - second) - 0.5) < 1e-10);
  }
});

test('sideways landings allow a wider outward step while keeping paired feet apart', () => {
  assert.equal(pilotLateralLanding(2, 1), 0.9);
  assert.equal(pilotLateralLanding(-2, 1), -0.32);
  assert.equal(pilotLateralLanding(-2, -1), -0.9);
  assert.equal(pilotLateralLanding(2, -1), 0.32);
  assert.equal(pilotLateralLanding(0.2, 1), 0.2);
});

test('an airborne paw settles to the floor without overshooting or depending on frame rate', () => {
  const start = 0.24;
  const ground = 0.05;
  let settled = start;
  for (let frame = 0; frame < 30; frame++) {
    const next = settlePilotPawHeight(settled, ground, 1 / 60);
    assert(next < settled && next > ground);
    settled = next;
  }
  assert(Math.abs(settled - settlePilotPawHeight(start, ground, 0.5)) < 1e-12);
  assert.equal(settlePilotPawHeight(ground, ground, 0.5), ground);
});
