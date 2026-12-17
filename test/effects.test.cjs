'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const prepareEffects15 = require('../scripts/prepare-effects15.cjs');
const viewer = fs.readFileSync(require.resolve('../renderer/viewer-runtime.js'), 'latin1');
const result = prepareEffects15(viewer);
const factory = result.slice(result.indexOf('function paintSprite15('), result.indexOf('const effects15 ='));
const weather = ['particles', 'rain', 'snow', 'bubbles'];
const extra = ['embers197', 'shafts197', 'smoke197'];

function exercise(saved) {
  const frames = [];
  const storage = new Map([['orbit.effects.detail15', saved]]);
  const assigned = [];
  const ctx = new Proxy({}, {
    get: (_, key) => (...args) => {
      assigned.push([key, ...args]);
      return { addColorStop() {} };
    }
  });
  const state = {
    Be: class {
      constructor(image) { this.image = image; this.disposals = 0; }
      dispose() { this.disposals++; }
    },
    document: {
      createElement() {
        return {
          style: { setProperty() {} },
          getContext: () => ctx,
          append(...children) { this.children = children; },
          setAttribute(k, v) { this[k] = v; },
          addEventListener(k, action) { this[k] = action; }
        };
      }
    },
    requestAnimationFrame: cb => frames.push(cb),
    gi: false,
    weatherTypes172: {},
    fxGroups197: {},
    localStorage: {
      getItem(k) { if (saved === false) throw Error('Denied'); return storage.get(k); },
      setItem(k, v) { if (saved === false) throw Error('Denied'); storage.set(k, v); }
    }
  };
  const api = vm.runInNewContext(factory + ';createEffects15()', state);
  const fixed = new state.Be({});
  for (const key of weather) state.weatherTypes172[key] = { mat: { map: api.texture(key), opacity: .42 } };
  state.weatherTypes172.mist = { mat: { map: fixed } };
  for (const key of [...extra, 'leaves197', 'caustics197']) {
    const map = extra.includes(key) ? api.texture(key) : fixed;
    const items = Array.from({ length: 4 }, () => ({ m: { material: { map, opacity: .37 } } }));
    state.fxGroups197[key] = { items };
  }
  let row;
  api.mount({ querySelector: () => ({ after: el => { row = el; } }) });
  const [, slider, output] = row.children;
  const input = v => { slider.value = String(v); slider.input(); };
  return { api, frames, state, fixed, storage, slider, output, input, assigned };
}

test('The seven effect maps change without touching weather, strength or motion code', () => {
  new vm.Script(result);
  const block = (src, start, end) => src.slice(src.indexOf(start), src.indexOf(end, src.indexOf(start)));
  for (const [start, end] of [['function tick172(', 'const presets173='], ['function tickExtra197(', 'extraReady197=true;']]) {
    assert.ok(viewer.includes(start));
    assert.equal(block(result, start, end), block(viewer, start, end));
  }
  assert.match(result, /effects15\.mount\(effectsSection\)/);
  assert.throws(() => prepareEffects15(viewer + 'function texture172(kind){'), /Effects marker changed/);
  assert.throws(() => prepareEffects15(viewer.replace('function tex197(kind){', '')), /Effects marker changed/);
});

test('Detail restores safely, updates once per frame and releases shared maps once', () => {
  const { frames, state, fixed, storage, slider, output, input } = exercise('1');
  assert.equal(slider.value, '1');
  assert.equal(output.textContent, '128 px');
  const old = [...weather.map(key => state.weatherTypes172[key].mat.map),
    ...extra.map(key => state.fxGroups197[key].items[0].m.material.map)];
  input(2);
  input(3);
  assert.equal(output.textContent, '512 px');
  assert.equal(storage.get('orbit.effects.detail15'), '3');
  assert.equal(frames.length, 1);
  frames.shift()();
  assert.equal(state.gi, true);
  for (const map of old) {
    assert.equal(map.image.width, 128);
    assert.equal(map.disposals, 1);
  }
  for (const key of weather) {
    const { mat } = state.weatherTypes172[key];
    assert.equal(mat.map.image.width, 512);
    assert.equal(mat.opacity, .42);
  }
  for (const key of extra) {
    const { items } = state.fxGroups197[key];
    for (const { m } of items) {
      assert.equal(m.material.map, items[0].m.material.map);
      assert.equal(m.material.map.image.height, 512);
      assert.equal(m.material.opacity, .37);
    }
  }
  assert.equal(state.weatherTypes172.mist.mat.map, fixed);
  assert.equal(state.fxGroups197.caustics197.items[0].m.material.map, fixed);
  assert.equal(state.fxGroups197.leaves197.items[0].m.material.map, fixed);
  assert.equal(fixed.disposals, 0);
});

test('Invalid or inaccessible settings fall back to 256 px and drawing is repeatable', () => {
  for (const saved of ['0', '4', '1.5', 'garbage', false]) {
    const { api, slider, output, frames, assigned, input } = exercise(saved);
    assert.equal(slider.value, '2');
    assert.equal(output.textContent, '256 px');
    assigned.length = 0;
    api.texture('smoke197');
    const trace = assigned.splice(0);
    assert.ok(trace.length > 100);
    api.texture('smoke197');
    assert.deepEqual(assigned, trace);
    input(1);
    frames.shift()();
    assert.equal(output.textContent, '128 px');
  }
});
