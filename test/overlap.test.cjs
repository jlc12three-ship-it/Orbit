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

test('overlap finds the closest translated face across many spatial partitions', () => {
  const points = [];
  for (let x = 0; x < 100; x++) points.push(x*3,0,.25,x*3+3,0,.25,x*3,3,.25);
  const ref = { ...mesh(), positions: Float32Array.from(points) };
  const primary = { ...ref, positions: Float32Array.from(points, (value, i) => i%3===2 ? 0 : value) };
  assert.equal(measure(primary, ref).length, 100);
  assert([...measure(primary, ref)].every(distance => distance === .25));
});
