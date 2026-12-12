const test = require('node:test');
const assert = require('node:assert/strict');
const { buildPaintTopology, growPaintRegion } = require('../scripts/paint-topology.cjs');

const positions = values => ({
  count: values.length,
  getX: i => values[i][0], getY: i => values[i][1], getZ: i => values[i][2]
});

test('fill crosses a welded seam, stops at the hard crease and ignores a corner contact', () => {
  const a = [0,0,0], b = [1,0,0], c = [0,1,0], d = [1,1,0], e = [0,0,1];
  const topology = buildPaintTopology(positions([
    a,b,c, b,d,c, b,a,e, d,[2,1,0],[1,2,0]
  ]), null, 1e-6);
  assert.deepEqual([...growPaintRegion(topology, 0, 100)], [1,1,0,0]);
});

test('an edge shared by three surfaces is treated as a boundary', () => {
  const a = [0,0,0], b = [1,0,0], c = [0,1,0];
  const topology = buildPaintTopology(positions([
    a,b,c, b,a,[0,-1,0], b,a,[0,-1,0.02]
  ]), null, 1e-6);
  assert.deepEqual([...growPaintRegion(topology, 0, 100)], [1,0,0]);
});

test('small neighboring turns cannot accumulate indefinitely around a curved model', () => {
  const angles = [0, 15, 30, 45, 60, 75, 90].map(x => x * Math.PI / 180);
  const normal = Float32Array.from(angles.flatMap(a => [Math.cos(a), Math.sin(a), 0]));
  const neighbors = Int32Array.from(angles.flatMap((_, i) => [
    i - 1, i + 1 < angles.length ? i + 1 : -1, -1
  ]));
  assert.deepEqual([...growPaintRegion({normal, neighbors}, 0, 20)], [1,1,1,0,0,0,0]);
});

test('indexed meshes retain original vertex references for paint application', () => {
  const points = positions([[0,0,0],[1,0,0],[0,1,0],[1,1,0]]);
  const indices = [0,1,2,1,3,2];
  const topology = buildPaintTopology(points,{count:indices.length,getX:i=>indices[i]},1e-6);
  assert.deepEqual([...topology.vertices], indices);
  assert.deepEqual([...growPaintRegion(topology,0,15)], [1,1]);
});

test('Smart Fill handles a connected surface above the old triangle limit', () => {
  const width = 800, height = 400, stride = width + 1;
  const position = {
    count: stride * (height + 1),
    getX: vertex => vertex % stride,
    getY: vertex => Math.floor(vertex / stride),
    getZ: () => 0
  };
  const corners = [0, 1, stride, 1, stride + 1, stride];
  const index = {
    count: width * height * 6,
    getX(i) {
      const cell = Math.floor(i / 6);
      return Math.floor(cell / width) * stride + cell % width + corners[i % 6];
    }
  };
  const topology = buildPaintTopology(position, index, 1e-6);
  const mask = growPaintRegion(topology, 0, 45);
  assert.equal(mask.length, 640000);
  assert.equal(mask.indexOf(0), -1);
});
