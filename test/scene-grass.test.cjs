const assert = require('node:assert/strict');
const test = require('node:test');
const { buildSceneGrass } = require('../scripts/scene-grass.cjs');

test('grass meshes use exact-sized buffers and keep each patch within its own vertex range', () => {
  const part = {
    p: new Float32Array([0, 0, 0, 1, 1, 0, 0, 1, 1]),
    n: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]),
    u: new Float32Array([0, 0, 1, 0, 0, 1]),
    ix: new Uint16Array([0, 1, 2]),
  };
  const grass = buildSceneGrass([part], 'Meadow', () => 0, 2);
  assert.deepEqual(Array.from(grass.indices), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(grass.patches.map(({ start, end }) => [start, end]), [[0, 3], [3, 6]]);
  assert.equal(grass.positions.length, 18);
  assert.equal(grass.uvs.length, 12);
  assert.equal(grass.heights[2], Math.fround(0.165));
  assert(grass.indices instanceof Uint16Array);
  const large = buildSceneGrass([part], 'Meadow', () => 0, 22000);
  assert(large.indices instanceof Uint32Array);
  assert.equal(large.indices.at(-1), 65999);
});
