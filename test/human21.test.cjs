'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const prepareHuman21 = require('../scripts/prepare-human21.cjs');
const read = file => fs.readFileSync(require.resolve(file), 'latin1');
const source = require('../scripts/prepare-inspect-cache.cjs')(read('../renderer/viewer-runtime.js'));
const upgraded = prepareHuman21(source);

// Exercise the actual embedded mesh and the viewer's own Three.js classes.
function guide(runtime) {
  const three = runtime.slice(0, runtime.indexOf('var Qt=i=>document.getElementById(i)'));
  const block = runtime.slice(runtime.indexOf('const human74='), runtime.indexOf('const labels73='));
  const helpers = read('../scripts/scene-stream13.cjs').split('if (typeof module')[0];
  const controls = {checked:false};
  const code = three + helpers + '\nconst Ga=new ri(),q72=()=>controls;\n' + block +
    '\nreturn {model:human74, set(visible){controls.checked=visible;syncHuman21();}};})()';
  return vm.runInNewContext(code, { TextDecoder, TextEncoder, controls, atob }, { displayErrors:false });
}

test('scale guide stays packed when hidden and reuses the original geometry on every toggle', () => {
  const next = guide(upgraded);
  next.set(false);
  assert.equal(next.model.visible, false);
  assert.equal(next.model.children.length, 0);
  next.set(true);
  assert.equal(next.model.visible, true);
  const mesh = next.model.children[0];
  const original = guide(source).model.children[0];
  for (const key of ['position','normal','index']) {
    const attr = m => key === 'index' ? m.geometry.index : m.geometry.getAttribute(key);
    const a = attr(mesh), b = attr(original);
    assert.equal(a.itemSize, b.itemSize);
    assert.equal(a.count, b.count);
    assert.equal(a.array.constructor.name, b.array.constructor.name);
    assert.ok(Buffer.from(a.array.buffer).equals(Buffer.from(b.array.buffer)), key);
  }
  next.set(false);
  assert.equal(next.model.visible, false);
  next.set(true);
  assert.equal(next.model.children.length, 1);
  assert.equal(next.model.children[0], mesh);
});

test('all three inspector paths use the lazy guide and a changed source fails the build', () => {
  assert.equal(upgraded.split('syncHuman21();').length - 1, 3);
  assert.ok(source.length - upgraded.length > 1_000_000);
  assert.throws(() => prepareHuman21(upgraded), /guide anchors/);
  assert.throws(() => prepareHuman21(source.replace("human74.visible=q72('human76').checked;",'')),
    /guide anchors/);
});
