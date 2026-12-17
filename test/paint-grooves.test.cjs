const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { buildPaintTopology, growPaintRegion } = require('../scripts/paint-topology.cjs');

function positions(points) {
  return { count: points.length, version: 0,
    getX: i => points[i][0], getY: i => points[i][1], getZ: i => points[i][2] };
}
function ribbon(slopes) {
  const points = [];
  let z = 0;
  slopes.forEach((degrees, x) => {
    const end = z + Math.tan(degrees * Math.PI / 180);
    const a = [x, 0, z], b = [x + 1, 0, end], c = [x, 1, z], d = [x + 1, 1, end];
    points.push(a,b,c, b,d,c);
    z = end;
  });
  return positions(points);
}

test('an inset groove blocks a second panel and broad mode can still reach it', () => {
  const t = buildPaintTopology(ribbon([0,0,-20,0,20,0,0,0]), null, 1e-6);
  const protectedMask = growPaintRegion(t, 0, 45);
  assert.deepEqual([...protectedMask], [...Array(10).fill(1), ...Array(6).fill(0)]);
  assert.equal(growPaintRegion(t, 0, 45, false).indexOf(0), -1);
  assert.equal(growPaintRegion(t, 0, 65).indexOf(0), -1);
  assert.equal(protectedMask[15], 0, 'later hovers must not mutate earlier masks');
});

test('small tessellation turns preserve broad gradual curves', () => {
  const t = buildPaintTopology(ribbon([0,6,12,18,24,30,36,42,48,54,60,54,48,42,36,30,24,18,12,6,0]), null, 1e-6);
  assert.equal(growPaintRegion(t, 0, 45).indexOf(0), -1);
});

test('a cheaper approach can replace an earlier route to the same face', () => {
  // Path 0-1-3-4 turns 80 degrees. Path 0-2-3-4 only pays for 45.
  const normal = Float32Array.from([0,-20,25,20,0].flatMap(x =>
    [0, Math.sin(x * Math.PI / 180), Math.cos(x * Math.PI / 180)]));
  const neighbors = Int32Array.from([1,2,-1, 0,3,-1, 0,3,-1, 1,2,4, 3,-1,-1]);
  assert.equal(growPaintRegion({normal, neighbors}, 0, 45).indexOf(0), -1);
});

test('overlapping same-direction edges cannot spread paint between sheets', () => {
  const a = [0,0,0], b = [1,0,0];
  const t = buildPaintTopology(positions([a,b,[0,1,0], a,b,[0,1,.01]]), null, 1e-6);
  assert.deepEqual([...growPaintRegion(t, 0, 45)], [1,0]);
});

test('a sliver collapsed by welding cannot cut or bridge a valid shared seam', () => {
  const a = [0,0,0], b = [1,0,0];
  const t = buildPaintTopology(positions([a,b,[0,1,0], b,a,[0,-1,0], a,b,[0,1e-8,0]]), null, 1e-6);
  assert.deepEqual([...growPaintRegion(t, 0, 45)], [1,1,0]);
});

test('integer hash collisions still check the three coordinate values', () => {
  // A 2**32 cell shift has the same 32-bit hash.
  const shift = 2**32;
  const t = buildPaintTopology(positions([
    [0,0,0],[1,0,0],[0,1,0], [shift+1,0,0],[shift,0,0],[shift,-1,0]
  ]), null, 1);
  assert.deepEqual([...growPaintRegion(t, 0, 45)], [1,0]);
});

test('generated Smart Fill handlers distinguish hover, explicit selection and clear', () => {
  const html = fs.readFileSync(require.resolve('../renderer/viewer.html'), 'latin1');
  const runtime = fs.readFileSync(require.resolve('../renderer/viewer-runtime.js'), 'latin1');
  const prepared = require('../scripts/prepare-paint.cjs')(html + runtime);
  assert.match(prepared, /id="protectGrooves11" type="checkbox" checked/);
  const section = prepared.slice(prepared.indexOf('let regionMode105=false'), prepared.indexOf('function dab90('));
  const nodes = new Map();
  function Qt(id) {
    if (!nodes.has(id)) nodes.set(id, new EventTarget());
    return nodes.get(id);
  }
  Qt('fillTolerance100').value = '45';
  Qt('protectGrooves11').checked = true;
  const p = ribbon([0,0,-20,0,20,0,0,0]);
  const geometry = { getAttribute: () => p, boundingSphere: { radius: 6 }, index: null };
  const document = Object.assign(new EventTarget(), { body: { dataset: { workspace: 'paint' } } });
  let changes = 0;
  document.addEventListener('orbit-paint-selection', () => changes++);
  const context = {
    Qt, Event, document, window: new EventTarget(), Dn: { domElement: new EventTarget() },
    pi: { geometry, add() {}, remove() {} },
    Ce: class { setAttribute() {} dispose() {} }, le: class {}, Er: class { dispose() {} }, tn: 0,
    Qe: class { constructor(geometry,material) { Object.assign(this,{geometry,material}); } },
    clearTimeout, setTimeout, ready90: () => true, hit96: evt => evt,
    effectPending99: false, preview99: null, buildPaintTopology, growPaintRegion
  };
  vm.runInNewContext(section + '\nthis.read = () => ({fillSelection,region105,paintTopology});', context);
  context.previewFillAt({face:0});
  assert.equal(context.read().region105.count, 10);
  assert.equal(changes, 0);
  Qt('protectGrooves11').checked = false;
  context.previewFillAt({face:0});
  assert.equal(context.read().region105.count, 16);
  Qt('protectGrooves11').checked = true;
  context.addCtrlFillRegion({face:0});
  assert.equal(changes, 1);
  assert.equal(context.read().fillSelection.points.reduce((a,b) => a+b), 30);
  context.previewFillAt({face:15});
  assert.equal(context.read().region105.count, 16);
  assert.equal(context.read().fillSelection.points.reduce((a,b) => a+b), 30);
  context.clearFillHover();
  assert.equal(context.read().region105.count, 10);
  assert.equal(Qt('regionCancel105').disabled, false);
  Qt('regionCancel105').onclick();
  assert.equal(changes, 2);
  assert.equal(context.read().fillSelection, null);
  assert.equal(Qt('regionCancel105').disabled, true);
  context.addCtrlFillRegion({face:0});
  document.dispatchEvent(Object.assign(new Event('keydown'), { key: 'Escape' }));
  assert.equal(changes, 4);
  assert.equal(context.read().fillSelection, null);
  context.addCtrlFillRegion({face:0});
  const previous = context.read().paintTopology;
  p.version++;
  context.previewFillAt({face:0});
  assert.notEqual(context.read().paintTopology, previous);
  assert.equal(context.read().fillSelection, null);
  context.resetPaintRegions();
  assert.equal(context.read().paintTopology, null);
  assert.equal(context.read().region105, null);
});
