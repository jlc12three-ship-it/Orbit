const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createPaintPatch, recordPaintVertex, finishPaintPatch, swapPaintPatch } = require('../scripts/paint-history.cjs');

function layer(vertices) {
  return { a: new Float32Array(vertices * 4), finish: new Float32Array(vertices * 3) };
}

test('a repeated stroke records the first values and can be undone and redone', () => {
  const target = layer(100000);
  target.a[43] = .25;
  target.finish[30] = .5;
  const pending = createPaintPatch();
  recordPaintVertex(pending, target, 10);
  target.a[43] = .5;
  recordPaintVertex(pending, target, 10);
  target.a[43] = 1;
  target.finish[30] = .75;
  const patch = finishPaintPatch(pending);
  assert.equal(patch.vertices.length, 1);
  assert.equal(patch.vertices.byteLength + patch.previous.byteLength, 32);
  swapPaintPatch(patch, target);
  assert.equal(target.a[43], .25);
  assert.equal(target.finish[30], .5);
  swapPaintPatch(patch, target);
  assert.equal(target.a[43], 1);
  assert.equal(target.finish[30], .75);
});

test('large edits switch to a full active-layer checkpoint without losing early changes', () => {
  const target = layer(10000);
  const pending = createPaintPatch();
  for (let v = 0; v < 9000; v++) {
    recordPaintVertex(pending, target, v);
    target.a[v * 4 + 3] = 1;
    target.finish[v * 3] = .25;
  }
  const patch = finishPaintPatch(pending);
  assert.equal(patch.vertices, undefined);
  swapPaintPatch(patch, target);
  assert(target.a.every(value => value === 0));
  assert(target.finish.every(value => value === 0));
  swapPaintPatch(patch, target);
  assert.equal(target.a[8999 * 4 + 3], 1);
  assert.equal(target.a[9000 * 4 + 3], 0);
});
