'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const prepareEffects15 = require('../scripts/prepare-effects15.cjs');
const viewer = fs.readFileSync(require.resolve('../renderer/viewer-runtime.js'), 'latin1');
const result = prepareEffects15(viewer);
const factory = result.slice(result.indexOf('function paintSprite15('), result.indexOf('const weatherSpec16'));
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
  const api = vm.runInNewContext(factory + ';effects15', state);
  const fixed = new state.Be({});
  for (const key of weather) state.weatherTypes172[key] = { mat: { uniforms: { sprite16: { value: api.texture(key) }, strength16: { value: .42 } } } };
  for (const key of [...extra, 'leaves197']) {
    const map = extra.includes(key) ? api.texture(key) : fixed;
    const items = Array.from({ length: 4 }, () => ({ m: { material: { map, opacity: .37 } } }));
    state.fxGroups197[key] = { items };
  }
  return { api, assigned };
}

test('Weather batches preserve the original sliders, preset strengths and mute controls', () => {
  new vm.Script(result);
  const block = (src, start, end) => src.slice(src.indexOf(start), src.indexOf(end, src.indexOf(start)));
  for (const [start, end] of [["for(let k of ['particles','rain','storm'",'const fog174='], ['const defaults198=', 'function tickExtra197(']]) {
    assert.ok(viewer.includes(start));
    assert.equal(block(result, start, end), block(viewer, start, end));
  }
  assert.doesNotMatch(result, /assetTexture24\('caustic'|caustics197:16|fxGroups197\.caustics197|weatherGeo172,mat\);/);
  assert.doesNotMatch(result, /effectsDetail15/);
  assert.throws(() => prepareEffects15(viewer + 'function texture172(kind){'), /Effects marker changed/);
  assert.throws(() => prepareEffects15(viewer.replace('function tex197(kind){', '')), /Effects marker changed/);
});

test('Weather textures ignore old settings and use repeatable full resolution maps', () => {
  for (const saved of ['1', false]) {
    const { api, assigned } = exercise(saved);
    for (const key of [...weather, ...extra]) {
      const map = api.texture(key);
      assert.equal(map.image.width, 512);
      assert.equal(map.image.height, 512);
    }
    assigned.length = 0;
    api.texture('smoke197');
    const trace = assigned.splice(0);
    assert.ok(trace.length > 100);
    api.texture('smoke197');
    assert.deepEqual(assigned, trace);
  }
});
