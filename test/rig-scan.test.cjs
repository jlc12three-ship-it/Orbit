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

const { rigGroundEvidence, rigAnatomyChoice, quadrupedFitHeight, traceCreatureLegs } = require('../scripts/rig-scan.cjs');

test('the bat screenshot scores resolve to humanoid when extra islands are transient', () => {
  const scores = [['arachnid', 68], ['humanoid', 66], ['creature', 38], ['chain', 20], ['ooze', 14]];
  const feet = [-0.18, 0.18].map(x => ({ x, z: 0, w: 0.09, l: 0.12 }));
  const clutter = [0.19, 0.35, 0.51, 0.67, 0.83, 0.99].map(x => ({ x, z: 0.2, w: 0.02, l: 0.02 }));
  const rows = Array.from({ length: 11 }, (_, row) => row === 4 ? [...feet, ...clutter] : feet);
  const ground = rigGroundEvidence(rows, 1);
  assert.equal(ground.two, 1);
  assert.equal(rigAnatomyChoice(scores, ground, 1.2).ranked[0][0], 'humanoid');

  const legs = [-0.3, 0.3].flatMap(sign => [-0.3, 0, 0.3].map(z =>
    ({ x: sign, z, w: 0.04, l: 0.04 })));
  const many = rigGroundEvidence(rows.map(() => legs), 1);
  assert.equal(rigAnatomyChoice(scores, many, 0.7).ranked[0][0], 'arachnid');
});

test('four sustained hoof tracks favor Creature and antlers do not raise the torso fit', () => {
  const feet = [-0.2, 0.2].flatMap(x => [-0.3, 0.3].map(z => ({ x, z, w: 0.08, l: 0.10 })));
  const rows = Array.from({ length: 31 }, (_, row) => {
    if (row < 14) return feet;
    if (row <= 20) return [{ row, w: 0.22, l: 0.65, area: 0.143 }];
    return [{ row, w: 0.02, l: 0.54, area: 0.0108 }];
  });
  const ground = rigGroundEvidence(rows, 1);
  assert.equal(ground.four, 1);
  assert.equal(rigAnatomyChoice([['chain', 68], ['creature', 64]], ground, 1.2).preferred, 'creature');
  assert(quadrupedFitHeight(rows, 1) < 0.7);
});

test('a broad raised end breaks a facing tie only with persistent, one-sided evidence', () => {
  const { quadrupedHeadEnd } = require('../scripts/rig-scan.cjs');
  const head = { z: .66, w: .22, l: .36 };
  const tail = { z: -.78, w: .07, l: .3 };
  const rows = Array.from({ length: 31 }, () => []);
  const facing = () => quadrupedHeadEnd(rows, 1, 2);
  rows[29] = [head, tail];
  assert.equal(facing(), 0);
  rows[30] = [head, tail];
  assert.equal(facing(), 1);
  head.z *= -1;
  tail.z *= -1;
  assert.equal(facing(), -1);
  tail.w = .2;
  assert.equal(facing(), 0);
});

test('several contours cannot borrow persistence from the same neighboring leg', () => {
  const feet = [-0.22, 0.22].map(x => ({ x, z: 0, w: 0.04, l: 0.04 }));
  const split = feet.flatMap(foot => [-0.025, 0, 0.025].map(z => ({ ...foot, z })));
  const rows = Array.from({ length: 11 }, (_, row) => row % 2 === 0 ? split : feet);
  assert.deepEqual(rigGroundEvidence(rows, 1), { one: 0, two: 1, three: 0, four: 0, many: 0 });
});

test('a raised paw counts when its leg reaches the body and transient geometry does not', () => {
  const locations = [[-0.2, -0.3], [0.2, -0.3], [-0.2, 0.3], [0.2, 0.3]];
  const sections = Array.from({ length: 18 }, (_, row) => locations.flatMap(([x, z], i) =>
    i === 3 && row < 7 ? [] : [{ row, x, z, w: 0.08, l: 0.1, area: 0.008 }]));
  const candidates = [['chain', 65], ['creature', 60], ['humanoid', 54]];
  const ground = rigGroundEvidence(sections, 1);
  assert(ground.three >= 0.42);
  assert(ground.four < 0.42);

  const classify = rows => rigAnatomyChoice(candidates, ground, 1, traceCreatureLegs(rows, 1).size);
  assert.equal(classify(sections).preferred, 'creature');
  assert.equal(classify(sections).raised, true);
  const shortProp = sections.map((row, index) => index >= 11 ? row.slice(0, 3) : row);
  assert.equal(classify(shortProp).preferred, null);
});

test('a creature leg that crosses the centreline keeps its body attachment side', () => {
  const sections = Array.from({ length: 18 }, (_, row) => {
    const leftFront = row < 12 ? 0.06 : 0.06 - (row - 11) * 0.038;
    return [[leftFront, 0.22], [0.23, 0.25], [-0.21, -0.24], [0.21, -0.24]]
      .map(([x, z]) => ({ row, x, z, w: 0.06, l: 0.08, area: 0.0048 }));
  });
  const legs = traceCreatureLegs(sections, 1);
  assert.equal(legs.size, 4);
  assert(legs.get(0).path[0].x > 0);
  assert(legs.get(0).path.at(-1).x < 0);
  assert(legs.get(1).path.every(point => point.x > 0.2));
});

test('a broad, low mesh with recurring raised leg pairs needs an eight-leg rig', () => {
  const candidates = [['creature', 89], ['arachnid', 61], ['humanoid', 25]];
  const ground = { two: 0, three: 0, four: .86, many: .14 };
  const sections = Array.from({ length: 31 }, (_, row) =>
    row >= 8 && row < 21 ? Array.from({ length: 8 }, (_, i) => ({ x: i < 4 ? -1 : 1 })) : []);
  const evidence = rigAnatomyChoice(candidates, ground, .31, 0, .69, sections);
  assert.equal(evidence.raisedArachnid, true);
});

test('fragmented sections on a narrow animal do not trigger an eight-leg rig', () => {
  const candidates = [['arachnid', 79], ['creature', 77], ['humanoid', 38]];
  const ground = { two: 0, three: 0, four: 0, many: 1 };
  const evidence = rigAnatomyChoice(candidates, ground, .43, 0, .48);
  assert.equal(evidence.ranked[0][0], 'creature');
});

test('biped ankle fitting uses distinct tracks that reach the knee', () => {
  const { matchBipedLegs } = require('../scripts/rig-scan.cjs');
  const track = (x, count) => ({ path: Array.from({ length: count }, (_, row) => ({ row, point: { x, z: 0 } })) });
  const left = track(-1, 14), right = track(1, 15), short = track(1.1, 8);
  const ankles = [{ x: -1, z: 0 }, { x: 1.1, z: 0 }];
  assert.deepEqual(matchBipedLegs([short, right, left], ankles, 10), [left.path, right.path]);
  assert.equal(matchBipedLegs([short, left], ankles, 10), null);
});

test('persistent floor supports settle a fit only when body proportions agree', () => {
  const candidates = [['creature', 72], ['humanoid', 69], ['ooze', 63], ['chain', 61]];
  const two = { one: 0, two: .72, three: 0, four: .14, many: 0 };
  const single = { one: .86, two: 0, three: 0, four: 0, many: 0 };
  assert.equal(rigAnatomyChoice(candidates, two, 1.1).preferred, 'humanoid');
  assert.equal(rigAnatomyChoice(candidates, two, .65).preferred, null);
  assert.equal(rigAnatomyChoice(candidates, single, 3).preferred, 'chain');
  assert.equal(rigAnatomyChoice(candidates, single, .55, 0, .82).preferred, 'ooze');
  assert.equal(rigAnatomyChoice(candidates, single, 1.2).preferred, null);
});

test('radial fitting preserves eight independent limb directions', () => {
  const { radialLimbGuides } = require('../scripts/rig-scan.cjs');
  const points = [];
  for (let limb = 0; limb < 8; limb++) {
    const angle = (limb + .25) * Math.PI / 4;
    for (const radius of [.34, .42, .61, .72, .90, 1]) {
      points.push([Math.cos(angle) * radius, .5 - radius * .3, Math.sin(angle) * radius]);
    }
  }
  const guides = radialLimbGuides(points, [0, .5, 0], 1);
  assert.equal(guides.length, 8);
  for (const [index, guide] of guides.entries()) {
    const [root, knee, tip] = guide;
    const radius = ([x, , z]) => Math.hypot(x, z);
    assert.ok(radius(root) < radius(knee) && radius(knee) < radius(tip));
    const angle = (Math.atan2(tip[2], tip[0]) + 2 * Math.PI) % (2 * Math.PI);
    assert.ok(Math.abs(angle / (Math.PI / 4) - index - .25) < .01);
  }
});

test('limb refits taper by distance and keep the unselected endpoints pinned', () => {
  const { limbRefitWeights } = require('../scripts/rig-scan.cjs');
  const points = [0, 1, 4, 5, 8].map(x => [x, 0, 0]);
  assert.deepEqual(limbRefitWeights(points, 2), [0, .25, 1, .75, 0]);
  assert.deepEqual(limbRefitWeights(points, 4), [0, .125, .5, .625, 1]);
  assert.deepEqual(limbRefitWeights(Array(3).fill([0, 0, 0]), 2), [0, .5, 1]);
});

test('leg tracking prefers a persistent low paw over a longer contour that starts higher', () => {
  const sections = Array.from({ length: 31 }, (_, row) => {
    const contours = [];
    if (row < 17) contours.push({ row, x: -.24, z: .35, w: .09, l: .12, area: .0108 });
    if (row >= 6) contours.push({ row, x: -.08, z: .19, w: .035, l: .08, area: .0028 });
    return contours;
  });
  const leg = traceCreatureLegs(sections, 1).get(0);
  assert.equal(leg.path[0].row, 0);
  assert.equal(leg.path[0].z, .35);
});

test('bend recovery compares both bone segments and leaves a supported fit alone', () => {
  const { chooseLimbBend } = require('../scripts/rig-scan.cjs');
  const root = [0, 0, 0], tip = [2, 0, 0];
  const current = [1, 0, 0], supported = [1, 1, 0], wrongLimb = [1, -1, 0];
  const inside = ([x, y]) => Math.abs(y - Math.min(x, 2 - x)) < .13 || (x === 1 && y === -1);
  assert.equal(chooseLimbBend(root, current, tip, [wrongLimb, supported], inside, 1.1).point, supported);
  assert.equal(chooseLimbBend(root, supported, tip, [wrongLimb], inside, 2).changed, false);
  assert.equal(chooseLimbBend(root, current, tip, [supported], inside, .6).changed, false);
});

test('global leg fitting chooses distinct tracks over a duplicate high-scoring fragment', () => {
  const { assignCreatureLegs } = require('../scripts/rig-scan.cjs');
  const frontLeft = { paw: [-.12,.5], root: [-.12,.42], score: 10 };
  const duplicateRight = { paw: [-.08,.5], root: [-.09,.43], score: 15 };
  const actualRight = { paw: [.27,.5], root: [.20,.42], score: 6 };
  const rearLeft = { paw: [-.2,-.5], root: [-.2,-.4], score: 8 };
  const rearRight = { paw: [.2,-.5], root: [.2,-.4], score: 8 };
  const fit = assignCreatureLegs([[frontLeft],[duplicateRight,actualRight],[rearLeft],[rearRight]],1);
  assert.equal(fit.size,4);
  assert.equal(fit.get(1),actualRight);
  assert.equal(assignCreatureLegs([[frontLeft],[duplicateRight],[],[]],1).size,1);
});

test('depth scans center a joint between local surfaces and reject gaps', () => {
  const { rigDepthInterval } = require('../scripts/rig-scan.cjs');
  assert.deepEqual(rigDepthInterval([4, 4.00001], [2], 0.001, 6), { offset: 1 });
  assert.equal(rigDepthInterval([4, 5], [2], 0.001, 6), null);
  assert.equal(rigDepthInterval([9], [2], 0.001, 6), null);
});

test('trial bends need a gain without losing adjacent bone or projection support', () => {
  const { improvesTrialBend } = require('../scripts/rig-scan.cjs');
  assert.equal(improvesTrialBend([2, 4], [3, 4], [5, 5, 5], [5, 5, 5]), true);
  assert.equal(improvesTrialBend([2, 4], [3, 3], [5, 5, 5], [5, 5, 5]), false);
  assert.equal(improvesTrialBend([2, 4], [3, 4], [4, 5, 5], [5, 4, 5]), false);
  assert.equal(improvesTrialBend([2, 4], [2, 4], [4, 5, 5], [5, 5, 5]), false);
});

test('idle reduces uncertain limbs without weakening unrelated core motion', () => {
  const { idleJointGain } = require('../scripts/rig-scan.cjs');
  const flagged = new Set([4, 21]);
  assert.equal(idleJointGain('creature', 20, flagged), .2);
  assert.equal(idleJointGain('creature', 1, flagged), 1);
  assert.equal(idleJointGain('humanoid', 3, flagged), .2);
  assert.equal(idleJointGain('humanoid', 6, flagged), 1);
});

test('dense scans require four separate tracks from ground to body', () => {
  const { fourGroundedTracks } = require('../scripts/rig-scan.cjs');
  const tracks = new Map([0,1,2,3].map(i => [i, { path: [1,3,5,7,9,13].map(row => ({row})) }]));
  assert.ok(fourGroundedTracks(tracks));
  tracks.get(0).path[0].row = 3;
  assert.ok(!fourGroundedTracks(tracks));
  tracks.get(0).path[0].row = 1;
  tracks.get(0).path.at(-1).row = 10;
  assert.ok(!fourGroundedTracks(tracks));
  tracks.delete(0);
  assert.ok(!fourGroundedTracks(tracks));
});
