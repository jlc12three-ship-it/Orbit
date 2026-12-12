const assert = require('node:assert/strict');
const { test } = require('node:test');
const { buildMeshPickingIndex, visitMeshPickingIndex } = require('../scripts/mesh-picking.cjs');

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
