const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

test('inspection bounds are reused until geometry or the model transform changes', () => {
  const source = readFileSync(path.join(__dirname, '../scripts/inspect-cache.cjs'), 'utf8');
  const bounds = vm.runInNewContext(source + '\ninspectionBounds;');
  const position = { version: 0 };
  const index = { version: 0 };
  let localBuilds = 0;
  let projections = 0;

  class Box {
    clone() { return new Box(); }
    applyMatrix4() { projections++; return this; }
  }

  const geometry = {
    index,
    getAttribute: () => position,
    computeBoundingBox() { localBuilds++; this.boundingBox = new Box(); },
  };
  const mesh = { geometry, matrixWorld: { elements: [1, 0, 0, 1] }, updateWorldMatrix() {} };
  const first = bounds(mesh);
  assert.equal(bounds(mesh), first);
  mesh.matrixWorld.elements[1] = 2;
  const moved = bounds(mesh);
  assert.notEqual(moved, first);
  assert.equal(bounds(mesh), moved);
  assert.equal(localBuilds, 1);
  position.version++;
  assert.notEqual(bounds(mesh), moved);
  index.version++;
  bounds(mesh);
  assert.equal(localBuilds, 3);
  assert.equal(projections, 4);
});
