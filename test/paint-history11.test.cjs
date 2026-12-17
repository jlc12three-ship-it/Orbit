const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const history = require('../scripts/paint-history.cjs');

function layer(name, size = 10) {
  return { name, visible: true, opacity: 1, locked: false, a: new Float32Array(size * 4), finish: new Float32Array(size * 3) };
}

// Exercise the actual renderer history handlers with the DOM and GPU stubbed.
function fixture() {
  const nodes = {};
  const c = {
    ...history, layers93: [layer('base')], active93: 0, stroke90: null, dirty96: null, undo90: [], redo90: [],
    preview99: null, effectPending99: false, pi: { geometry: {} }, editHistory92: [], undoing92: false,
    Qt: id => nodes[id] ??= { click() { this.onclick(); }, replaceChildren() {} },
    remember92: restore => c.editHistory92.push({ geometry: c.pi.geometry, restore }),
    restore90: value => { c.layers93 = value.layers; c.active93 = value.active; },
    ready90: () => true, cancelPreview99() { c.preview99 = null; }, paintNote90() {},
    clearRegion105() {}, drawLayers93() {}, composite93() {}, releaseSurface11() { c.released = true; },
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('../scripts/paint-history-runtime.cjs'), 'utf8'), c);
  return c;
}

test('a 12k stroke on a million-vertex mesh saves only 384000 bytes and preserves all seven channels', () => {
  const target = layer('coat', 1037832);
  const edit = history.createPaintPatch();
  for (let pass = 0; pass < 2; ++pass) for (let i = 0; i < 12000; i++) {
    const v = i * 37;
    history.recordPaintVertex(edit, target, v);
    target.a.fill(pass + 1, v * 4, v * 4 + 4);
    target.finish.fill(pass + .25, v * 3, v * 3 + 3);
  }
  const patch = history.finishPaintPatch(edit);
  assert.equal(history.paintHistoryBytes([target], [{ patch }]), 384000);
  const beforeUndo = structuredClone(target);
  history.swapPaintPatch(patch, target);
  assert(target.a.every(v => v === 0) && target.finish.every(v => v === 0));
  history.swapPaintPatch(patch, target);
  assert.deepEqual(target, beforeUndo);
});

test('layout undo shares buffers and counts a detached layer once across both stacks', () => {
  const base = layer('base'), top = layer('coat');
  const snapshots = Array.from({ length: 50 }, () => history.snapshotPaintLayout([base, top], 1));
  assert.equal(history.paintHistoryBytes([base, top], snapshots), 0);
  assert.equal(history.paintHistoryBytes([base], snapshots.slice(0, 30), snapshots.slice(30)), 280);
});

test('mixed layout and pixel edits restore exact layers and active index across every undo and redo', () => {
  const c = fixture();
  const states = [];
  const state = () => structuredClone({ layers: c.layers93, active: c.active93 });
  const save = () => states.push(state());
  save();
  c.push90(); c.layers93[0].opacity = .4; save();
  c.push90(true); c.layers93[0].a.fill(.75); save();
  c.commitPaintPreview(layer('glaze'), true); save();
  c.push90(); c.layers93.reverse(); c.active93 = 0; save();
  const coat = layer('glaze');
  coat.finish.fill(.25);
  c.commitPaintPreview(coat, false); save();
  c.startPaintEdit(); c.stroke90 = 5;
  const target = c.layers93[0];
  vm.runInNewContext('recordPaintVertex(ongoingPaintPatch.data, layers93[0], 4)', c);
  target.a[19] = .5;
  c.finishPaintEdit(); save();
  assert.equal(c.stroke90, null);
  c.push90(); target.locked = true; target.visible = false; target.name = 'ink'; save();
  c.push90(); c.layers93.pop(); save();
  for (let i = states.length - 2; i >= 0; i--) {
    c.Qt('undo90').click();
    assert.deepEqual(state(), states[i]);
  }
  assert.equal(c.editHistory92.length, 0);
  for (let i = 1; i < states.length; i++) {
    c.Qt('redo90').click();
    assert.deepEqual(state(), states[i]);
  }
  assert.equal(c.editHistory92.length, states.length - 1);
});

test('new paint while redo is pending drops the old branch and model reset clears all live history', () => {
  const c = fixture();
  for (let i = 0; i < 60; i++) { c.push90(); c.layers93[0].opacity = i / 60; }
  assert.equal(c.undo90.length, 50);
  assert.equal(c.editHistory92.length, 50);
  c.Qt('undo90').click();
  c.startPaintEdit();
  vm.runInNewContext('recordPaintVertex(ongoingPaintPatch.data, layers93[0], 0)', c);
  c.layers93[0].a[0] = .5;
  c.Qt('redo90').click();
  assert.equal(c.redo90.length, 0);
  assert.equal(c.layers93[0].a[0], .5);
  c.preview99 = {};
  c.resetPaintForModel();
  assert.equal(c.preview99, null);
  assert.equal(c.released, true);
  assert.equal(c.undo90.length + c.redo90.length + c.layers93.length + c.editHistory92.length, 0);
});

test('undo restores untouched material attributes only when the initial state is still reachable', () => {
  const c = fixture();
  const colour = {};
  c.pi.geometry = { userData: {}, getAttribute: key => key === 'color' ? colour : undefined };
  c.rememberPaintSurface11(c.pi.geometry);
  let restored = 0;
  c.restoreStudioBase11 = surface => {
    assert.equal(surface.geometry, c.pi.geometry);
    assert.equal(surface.colour, colour);
    assert.equal(surface.finish, undefined);
    assert.equal(surface.fresh, true);
    restored++;
  };
  c.push90(true);
  c.layers93[0].a.fill(1);
  c.Qt('undo90').click();
  c.Qt('redo90').click();
  c.Qt('undo90').click();
  assert.equal(restored, 2);
  for (let i = 0; i < 51; i++) c.push90();
  while (c.undo90.length) c.Qt('undo90').click();
  assert.equal(restored, 2);
});
