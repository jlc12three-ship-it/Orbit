const assert = require('node:assert/strict');
const { test } = require('node:test');
const { buildMeshPickingIndex, visitMeshPickingIndex, visitNearestMeshFaces } = require('../scripts/mesh-picking.cjs');

function attribute(points) {
  return {
    count: points.length,
    getX: i => points[i][0],
    getY: i => points[i][1],
    getZ: i => points[i][2],
  };
}

test('a dense indexed grid can be picked without testing most faces', () => {
  const points = Array.from({ length: 301 * 201 }, (_, i) => [i % 301, Math.floor(i / 301), 0]);
  const indices = [];
  for (let y = 0; y < 200; y++) {
    for (let x = 0; x < 300; x++) {
      const a = y * 301 + x;
      indices.push(a, a + 1, a + 301, a + 1, a + 302, a + 301);
    }
  }
  const tree = buildMeshPickingIndex(attribute(points), { count: indices.length, getX: i => indices[i] });
  const faces = [];
  const expected = 2 * (120 * 300 + 75);
  visitMeshPickingIndex(tree, {
    origin: { x: 75.25, y: 120.25, z: 10 }, direction: { x: 0, y: 0, z: -1 },
  }, face => {
    faces.push(face);
    return face === expected ? 100 : Infinity;
  });
  assert(faces.includes(expected));
  assert(faces.length < 100);
});

test('a ray from inside the mesh bounds retains forward candidates', () => {
  const points = [[-2, -2, -1], [2, -2, -1], [0, 2, -1], [-2, -2, 1], [2, -2, 1], [0, 2, 1]];
  const tree = buildMeshPickingIndex(attribute(points), null);
  const faces = [];
  visitMeshPickingIndex(tree, {
    origin: { x: 0, y: 0, z: 0 }, direction: { x: 0, y: 0, z: 1 },
  }, face => {
    faces.push(face);
    return Infinity;
  });
  assert(faces.includes(1));
});

test('nearest-face picking prunes distant triangles without requiring a camera ray', () => {
  const points = Array.from({ length: 3000 }, (_, i) => [Math.floor(i / 3) * 10, i % 3, 0]);
  const tree = buildMeshPickingIndex(attribute(points), null);
  let nearest = -1, tested = 0, best = Infinity;
  const returned = visitNearestMeshFaces(tree, { x: 4011, y: 1, z: 3 }, face => {
    tested++;
    const distance = (face * 10 - 4011) ** 2 + 9;
    if (distance < best) {
      best = distance;
      nearest = face;
    }
    return best;
  });
  assert.equal(nearest, 401);
  assert.equal(returned, 10);
  assert.ok(tested < 100);
});

test('nearest mesh traversal returns Infinity for an empty mesh', () => {
  assert.equal(visitNearestMeshFaces(buildMeshPickingIndex(attribute([])), {x:0,y:0,z:0}, () => assert.fail()), Infinity);
});

test('picking index respects transformed and interleaved attribute getters', () => {
  const raw = new Float32Array([99,1,2,3, 99,4,5,6, 99,7,8,9]);
  const pos = {
    array: raw, count: 3,
    getX(i){return this.array[i*4+1]*2},
    getY(i){return -this.array[i*4+2]},
    getZ(i){return this.array[i*4+3]+.25},
  };
  const tree = buildMeshPickingIndex(pos, {count:3,getX:i=>2-i});
  assert.deepEqual([...tree.faces],[0]);
  assert.deepEqual(tree.root.box,[2,-8,3.25,14,-2,9.25]);
});
