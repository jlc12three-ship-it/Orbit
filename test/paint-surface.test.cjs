const assert = require('node:assert/strict');
const test = require('node:test');
const { analyseSurface11 } = require('../scripts/paint-surface.cjs');

const channelNames = ['ridge', 'cavity', 'exposure'];
const flat = vertices => Float32Array.from(vertices.flat());
const fold = height => [[0,-1,0],[0,1,0],[-1,0,height],[-0,1,0],[0,-1,0],[1,0,height]];
function valid(maps, length) {
  for (const name of channelNames) {
    assert.ok(maps[name] instanceof Float32Array);
    assert.equal(maps[name].length, length);
    assert.ok(maps[name].every(x => x >= 0 && x <= 1), 'masks are finite and bounded');
  }
}

test('a planar upward surface has no artificial drybrush or wash, even on its diagonal', () => {
  const m = analyseSurface11(flat(fold(0)));
  valid(m, 6);
  assert.ok(m.ridge.every(x => x === 0));
  assert.ok(m.cavity.every(x => x === 0));
  assert.ok(m.exposure.every(x => x === 1));
});

test('raised and recessed folds separate by signed angle, independent of their height in the scene', () => {
  const ridge = analyseSurface11(flat(fold(-1)));
  const cavity = analyseSurface11(flat(fold(1)));
  const slight = analyseSurface11(flat(fold(-.1)));
  for (const i of [0,1,3,4]) {
    assert.equal(ridge.ridge[i], 1);
    assert.equal(ridge.cavity[i], 0);
    assert.equal(cavity.ridge[i], 0);
    assert.equal(cavity.cavity[i], 1);
    assert.ok(slight.ridge[i] > 0 && slight.ridge[i] < 1);
  }
  for (const i of [2,5]) {
    assert.equal(ridge.ridge[i], 0, 'a long triangle must not spread a highlight to its far end');
    assert.equal(cavity.cavity[i], 0);
  }
});

test('split STL corners agree exactly with indexed geometry, including signed zeros', () => {
  const vertices = fold(-.13);
  const p = flat([vertices[0],vertices[1],vertices[2],vertices[5]]);
  const idx = Uint16Array.of(0,1,2,1,0,3);
  const soup = analyseSurface11(flat(vertices));
  const indexed = analyseSurface11(p,idx);
  for (const key of channelNames) {
    assert.deepEqual(soup[key],Float32Array.from(idx,i => indexed[key][i]));
  }
});

test('each closed shell gets its own orientation, even with opposite triangle winding', () => {
  const octahedron = [[1,0,0],[0,1,0],[-1,0,0],[0,-1,0],[0,0,1],[0,0,-1]];
  const faces = [0,1,4,1,2,4,2,3,4,3,0,4,1,0,5,2,1,5,3,2,5,0,3,5];
  const opposite = octahedron.map(([x,y,z]) => [x+6,y,z]);
  const idx = Uint32Array.from([...faces,...faces.map(i => i+6).reverse()]);
  const m = analyseSurface11(flat([...octahedron,...opposite]),idx);
  valid(m,12);
  assert.ok(m.ridge.every(x => x > .8));
  assert.ok(m.cavity.every(x => x === 0));
  assert.deepEqual(analyseSurface11(flat(octahedron),faces),
                   analyseSurface11(flat(octahedron),faces.slice().reverse()));
});

test('a disconnected overhang casts an accessibility shadow without creating a false crease', () => {
  const tile = z => [[0,0,z],[-1,-1,z],[1,-1,z],[1,1,z],[-1,1,z]];
  const indices = [0,1,2,0,2,3,0,3,4,0,4,1];
  const vertices = flat([...tile(0),...tile(.25)]);
  const idx = Uint16Array.from([...indices,...indices.map(i => i+5)]);
  const m = analyseSurface11(vertices,idx);
  valid(m,10);
  assert.ok(m.exposure[0] < .1, 'under a roof');
  assert.ok(m.exposure[5] > .95, 'on top of the roof');
  assert.ok(m.exposure[1] > .5, 'partly sheltered edge');
  assert.ok(m.ridge.every(x => x === 0));
  assert.ok(m.cavity.every(x => x === 0));
  assert.deepEqual(m,analyseSurface11(vertices.map(x => 32*x+200),idx));
  assert.deepEqual(m,analyseSurface11(vertices.map(x => x/65536),idx));
});

test('boundary edges, non-manifold hinges and seams separated by a thin gap stay unpainted', () => {
  const split = fold(-1);
  split[3][0] = 1e-8; split[4][0] = 1e-8;
  const triple = [...fold(-1),[0,1,0],[0,-1,0],[1,0,1]];
  for (const mesh of [triple,split]) {
    const m = analyseSurface11(flat(mesh));
    valid(m,mesh.length);
    assert.ok(m.ridge.every(x => x === 0));
    assert.ok(m.cavity.every(x => x === 0));
  }
});

test('the serialised worker entry is deterministic and does not touch source buffers', () => {
  const worker = new Function('return (' + analyseSurface11.toString() + ');')();
  const vertices = flat(fold(.18)), before = vertices.slice();
  const idx = Uint32Array.of(0,1,2,3,4,5), originals = idx.slice();
  assert.deepEqual(worker(vertices,idx),analyseSurface11(vertices,idx));
  assert.deepEqual(vertices,before);
  assert.deepEqual(idx,originals);
});

test('empty and degenerate geometry remains neutral. Corrupt coordinates and indices are rejected', () => {
  for (const p of [new Float32Array(), new Float32Array(9), Float32Array.of(1,0,0,2,0,0,3,0,0)]) {
    const m = analyseSurface11(p);
    valid(m,p.length/3);
    assert.ok(m.ridge.every(x => x === 0));
    assert.ok(m.cavity.every(x => x === 0));
    assert.ok(m.exposure.every(x => x === 1));
  }
  assert.throws(() => analyseSurface11(new Float32Array(7)), RangeError);
  assert.throws(() => analyseSurface11(new Float32Array(9).fill(NaN)), RangeError);
  assert.throws(() => analyseSurface11(new Float32Array(9),[1,2,3]), RangeError);
  assert.throws(() => analyseSurface11(new Float32Array(9),[0,.2,2]), RangeError);
  assert.throws(() => analyseSurface11(new Float32Array(9),[-1,1,2]), RangeError);
});
