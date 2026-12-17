const test = require('node:test');
const assert = require('node:assert/strict');
const { orbitMotionScore } = require('../scripts/rig-motion-score.cjs');

// Every driven endpoint occupies one triangle. Sites are independently labelled,
// so a self-consistent swap of the inferred joints and owners is detectable.
function fixture() {
  const joints = [
    [0,0,1], [0,0,1.6], [0,0,1.9], [-.5,0,1.6], [-1.5,0,1.6],
    [.5,0,1.6], [1.5,0,1.6], [-.4,0,1], [-.4,0,0], [.4,0,1], [.4,0,0]
  ];
  const parents = [-1,0,1,1,3,1,5,0,7,0,9];
  const names = ['Hips','Chest','Head','Left Shoulder','Left Hand','Right Shoulder',
    'Right Hand','Left Hip','Left Toes','Right Hip','Right Toes'];
  const rest = [], owners = [], weights = [], evidence = {};
  for (const id of [4,6,8,10,2,1]) {
    const [x,y,z] = joints[id];
    const start = rest.length/3;
    evidence[names[id]] = Uint32Array.of(start,start+1,start+2);
    rest.push(x,y,z, x+.04,y,z, x,y+.05,z);
    for (let k=0; k<3; k++) {
      owners.push(id,0,0,0);
      weights.push(1,0,0,0);
    }
  }
  return {profile:'humanoid', joints, parents, names, evidence,
    rest: Float32Array.from(rest), owners: Uint8Array.from(owners), weights: Float32Array.from(weights)};
}
const probe = (result, name) => result.probes.find(row => row.name === name);

test('independent surface regions follow isolated joint rotations and leave other limbs still', () => {
  const input = fixture();
  const result = orbitMotionScore(input);
  assert.equal(result.score,100);
  assert.equal(result.independent,5);
  assert.deepEqual(result.weak,[]);
  assert.deepEqual(result.issues,[]);
  assert.equal(probe(result,'Left Shoulder').signal,1);
  assert.ok(probe(result,'Left Shoulder').motion > 0);
  assert.equal(probe(result,'Right Hip').leakage,0);
  assert.equal(probe(result,'Left Hip').ground,0);
  // Exactly the same function can be injected into the renderer and workers.
  const worker = Function('return (' + orbitMotionScore.toString() + ')')();
  assert.deepEqual(worker(input), result);
});

test('a plausible guide binding hands to hips fails even if both feet still respond', () => {
  const input = fixture();
  for (const i of input.evidence['Left Hand']) input.owners[4*i] = 8;
  for (const i of input.evidence['Right Hand']) input.owners[4*i] = 10;
  const result = orbitMotionScore(input);
  assert.ok(result.score < 60);
  assert.ok(probe(result,'Left Shoulder').frozen);
  assert.equal(probe(result,'Right Hip').leakRegion,'Right Hand');
  assert.deepEqual(result.weak.sort((a,b)=>a-b), [3,5,7,9]);
});

test('a mirrored skeleton cannot certify itself with independently labelled endpoints', () => {
  const input = fixture();
  [input.joints[4], input.joints[6]] = [input.joints[6], input.joints[4]];
  for (const i of input.evidence['Left Hand']) input.owners[4*i] = 6;
  for (const i of input.evidence['Right Hand']) input.owners[4*i] = 4;
  const swapped = orbitMotionScore(input);
  const self = orbitMotionScore({...input,evidence:null});
  assert.equal(self.independent,0);
  assert.ok(swapped.score < self.score-40);
  assert.equal(probe(swapped,'Left Shoulder').leakRegion,'Right Hand');
});

test('all-frozen and whole-body movement controls cannot pass', () => {
  const input = fixture();
  for (const owner of [0,3]) {
    input.owners.fill(owner);
    const result = orbitMotionScore(input);
    assert.ok(result.score < 35);
    assert.equal(result.weak.length,5);
    if (owner===3) assert.ok(probe(result,'Left Shoulder').ground > 0);
  }
});

test('RMS displacement matches six explicit 5 degree rotations with blended descendant weights', () => {
  const input = fixture();
  const sites = input.evidence['Left Hand'];
  for (const i of sites) {
    input.weights.set([.5,.125,.375,0], i*4);
    input.owners.set([4,3,0,0], i*4);
  }
  const p = probe(orbitMotionScore(input),'Left Shoulder');
  assert.equal(p.signal,.625);
  const [x,y,z] = [0,1,2].map(k => Array.from(input.rest).filter((_,i) => i%3===k));
  const span = Math.hypot(...[x,y,z].map(a=>Math.max(...a)-Math.min(...a)));
  const calc = Array.from(sites, i => {
    const delta = [x[i]+.5, y[i], z[i]-1.6];
    let total = 0;
    for (let k=0; k<3; k++) for (const angle of [Math.PI/36,-Math.PI/36]) {
      const a=delta[k], b=delta[(k+1)%3];
      const dx=a*Math.cos(angle)-b*Math.sin(angle)-a;
      const dy=a*Math.sin(angle)+b*Math.cos(angle)-b;
      total += .625**2 * (dx*dx+dy*dy);
    }
    return Math.sqrt(total/6)/span;
  }).sort((a,b)=>a-b);
  assert.ok(Math.abs(p.motion-calc[1]) < 1e-10);
});

test('one torn triangle has measurable strain at a discontinuity in the skin', () => {
  const a = fixture();
  a.owners[4]=0;
  assert.ok(probe(orbitMotionScore(a),'Left Shoulder').stretch > 1);
});

test('samples retain original indices on indexed geometry and remain bounded', () => {
  const a=fixture();
  const first = orbitMotionScore(a);
  const index = Uint32Array.from({length:a.rest.length/3},(_,i)=>i).reverse();
  const other = orbitMotionScore({...a, index});
  assert.equal(other.score,first.score);
  const subset = orbitMotionScore({...a,index,maxFaces:1});
  assert.ok(subset.sampleCount <= 21);
  assert.equal(subset.independent,5);
  assert.equal(subset.score,first.score);
  const mapped = fixture();
  const rotate = ([x,y,z]) => [z*10+1,x*10-2,y*10+7];
  mapped.joints=mapped.joints.map(rotate);
  for (let i=0; i<mapped.rest.length; i+=3) mapped.rest.set(rotate(mapped.rest.subarray(i,i+3)),i);
  mapped.up=[1,0,0];
  assert.equal(orbitMotionScore(mapped).score, first.score);
});

test('invalid weights, cyclic ancestors, stale sites and nonfinite geometry fail closed', () => {
  for (const breakIt of [
    a=>a.weights[0]=NaN, a=>a.owners[0]=99, a=>a.parents[0]=2, a=>a.rest[0]=Infinity,
    a=>a.evidence['Left Toes'][0]=999, a=>a.rest.fill(0), a=>a.weights.fill(0)
  ]) {
    const a = fixture(); breakIt(a);
    const result = orbitMotionScore(a);
    assert.equal(result.valid,false);
    assert.equal(result.score,0);
    assert.ok(result.issues.length>0);
  }
});

test('partial quadrupeds, radial profiles and flexible chains use their own driven endpoints', () => {
  for (const [profile,root,end] of [['creature','Left Foreleg','Left Front Paw'],
    ['crab','Left Claw Base','Left Claw Tip'],['spider','Leg 1 Base','Leg 1 Tip'],
    ['chain','Chain 1','Chain 2'],['ooze','Core','Crown']]) {
    const a=fixture();
    a.profile=profile;
    a.names=a.names.map((n,i)=>i===3?root:i===4?end:'');
    a.evidence = { [end]:a.evidence['Left Hand'] };
    const result=orbitMotionScore(a);
    assert.ok(result.valid,profile);
    assert.ok(probe(result,root).motion > 0,profile);
    assert.equal(result.score,100);
  }
});

test('missing optional hand uses the wrist, but dropping a required driver cannot raise the score', () => {
  const a = fixture();
  a.names[4] = 'Left Wrist';
  const abbreviated = orbitMotionScore(a);
  assert.equal(abbreviated.independent,5);
  assert.equal(probe(abbreviated,'Left Shoulder').target,'Left Hand');
  assert.equal(abbreviated.score,100);
  a.names[3] = 'Other';
  const missing = orbitMotionScore(a);
  assert.ok(missing.score < 65);
  assert.ok(missing.issues.includes('No available driver for Left Hand'));
});

test('half-step samples are invariant to a reversal of the triangle list', () => {
  const a=fixture();
  a.maxFaces=3;
  a.owners[4*4]=0;
  const original=orbitMotionScore(a);
  const index=[];
  for (let i=5; i>=0; i--) index.push(i*3,i*3+1,i*3+2);
  assert.deepEqual(orbitMotionScore({...a,index}),original);
});
