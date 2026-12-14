const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');

const scripts = ['mesh-picking.cjs', 'overlap-kernel.cjs'];
const measure = vm.runInNewContext(scripts.map(file => readFileSync(path.join(__dirname, '../scripts', file), 'utf8')).join('\n') + '\nmeasureOverlapSurfaces;');

function mesh(z = 0, x = 0, indexed = false) {
  return {
    positions: new Float32Array([0, 0, 0, 3, 0, 0, 0, 3, 0]),
    matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, z, 1],
    indices: indexed ? new Uint32Array([0, 1, 2]) : undefined,
  };
}

test('overlap measures a matching surface and a translated reference in world space', () => {
  assert.deepEqual([...measure(mesh(0, 0, true), mesh())], [0]);
  assert.deepEqual([...measure(mesh(0, 0, true), mesh(.25, 0, true))], [.25]);
  assert.deepEqual([...measure(mesh(), mesh(0, 2))], [1]);
});

test('overlap still measures degenerate reference edges', () => {
  const edge = mesh();
  edge.positions.set([0, 0, 0, 3, 0, 0, 3, 0, 0]);
  assert.deepEqual([...measure(mesh(), edge)], [1]);
});
