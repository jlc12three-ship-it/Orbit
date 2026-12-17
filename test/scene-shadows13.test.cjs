const test = require('node:test');
const assert = require('node:assert/strict');
const { createSceneShadowRenderer13, setSceneShadowSize13 } = require('../scripts/scene-shadows13.cjs');

function fixture() {
  const matrix = () => ({ elements: [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1] });
  const caster = () => ({
    castShadow: true, isMesh: true, layers: { mask: 1 }, matrixWorld: matrix(),
    material: { version: 0, visible: true, side: 2 },
    geometry: {
      attributes: { position: { version: 0 } }, index: { version: 0 },
      drawRange: { start: 0, count: Infinity },
    },
  });
  const mesh = caster(), tree = caster();
  const camera = { layers: { mask: 1 }, matrixWorld: matrix() };
  const shadow = {
    autoUpdate: true, map: null,
    camera: { isOrthographicCamera: true, layers: { mask: 1 }, up: { x:0,y:1,z:0 }, projectionMatrix: matrix() },
    mapSize: { x: 4096, y: 4096, set(x,y){this.x=x;this.y=y;} },
  };
  const sun = {
    isLight: true, isDirectionalLight: true, castShadow: true, shadow, layers: { mask: 1 },
    matrixWorld: matrix(), target: { matrixWorld: matrix() },
  };
  const scene = {
    items: [mesh, tree, sun], hooks: 0,
    onBeforeRender() { this.hooks++; },
    traverseVisible(fn) { for (const item of this.items) if (item.visible !== false) fn(item); },
  };
  const maps = { autoUpdate: true, enabled: true, type: 1 };
  const renderer = {
    shadowMap: maps, capabilities: {maxTextureSize: 8192}, passes: 0,
    render(scene, camera) {
      scene.onBeforeRender(this, scene, camera);
      if (maps.enabled && (maps.autoUpdate || maps.needsUpdate)) {
        shadow.map ??= {};
        shadow.needsUpdate = maps.needsUpdate = false;
        this.passes++;
      }
      if (this.fail) throw Error('Interrupted draw');
    },
  };
  const draw = createSceneShadowRenderer13();
  function render() {
    const n = renderer.passes;
    draw(renderer, scene, camera);
    return renderer.passes - n;
  }
  return { maps, renderer, shadow, sun, camera, scene, mesh, tree, render };
}

test('a camera orbit, changing receiver or altering a light colour reuses the directional map', () => {
  const {render, scene, sun, camera, maps} = fixture();
  const hook = scene.onBeforeRender;
  assert.equal(render(), 1);
  camera.matrixWorld.elements[12] = 2;
  scene.items.push({castShadow: false});
  sun.intensity = 2;
  assert.equal(render(), 0);
  assert.equal(scene.hooks, 2);
  assert.equal(scene.onBeforeRender, hook);
  assert.equal(maps.autoUpdate, true);
});

test('camera blockers, new caster transforms, layer masks and moving the sun invalidate once', () => {
  const {render, tree, sun, camera, shadow} = fixture();
  render();
  for (const change of [
    () => {tree.visible = false;},
    () => {tree.visible = true;},
    () => {tree.matrixWorld.elements[13] = 3;},
    () => {tree.layers.mask = 3;},
    () => {camera.layers.mask = 4;},
    () => {sun.matrixWorld.elements[13] = -2;},
    () => {sun.target.matrixWorld.elements[14] = 1;},
    () => {shadow.camera.projectionMatrix.elements[0] *= 2;},
    () => {shadow.map = null;},
    () => {shadow.needsUpdate = true;},
  ]) {
    change();
    assert.equal(render(), 1);
    assert.equal(render(), 0);
  }
});

test('geometry, skinning uploads, packed draws and indexed instances cannot leave stale shadows', () => {
  const {render, mesh} = fixture();
  render();
  for (const change of [
    () => {mesh.geometry.attributes.position.version++;},
    () => {mesh.geometry.index.version++;},
    () => {mesh.geometry.drawRange.count = 30;},
    () => {mesh.instanceMatrix = {version:0};},
    () => {mesh.instanceMatrix.version++;},
    () => {mesh.count = 12;},
    () => {mesh.material.version++;},
    () => {mesh.material.side = 0;},
    () => {mesh.material.visible = false;},
    () => {mesh.geometry = {...mesh.geometry};},
  ]) {
    change();
    assert.equal(render(), 1);
    assert.equal(render(), 0);
  }
});

test('GPU idle, preview and custom shaders retain ownership of their depth pass', () => {
  const {render, maps, mesh} = fixture();
  render();
  maps.autoUpdate = false;
  assert.equal(render(), 0);
  maps.needsUpdate = true;
  assert.equal(render(), 1);
  assert.equal(maps.autoUpdate, false);
  maps.autoUpdate = true;
  assert.equal(render(), 1);
  assert.equal(render(), 0);
  maps.enabled = false;
  assert.equal(render(), 0);
  maps.enabled = true;
  assert.equal(render(), 1);
  mesh.customDepthMaterial = {};
  assert.equal(render(), 1);
  assert.equal(render(), 1);
  delete mesh.customDepthMaterial;
  mesh.material.alphaTest = .45;
  assert.equal(render(), 1);
  assert.equal(render(), 1);
});

test('an interrupted cache hit restores the renderer and the next draw refreshes', () => {
  const {render, renderer, scene, maps} = fixture();
  const original = scene.onBeforeRender;
  render();
  renderer.fail = true;
  assert.throws(render, /Interrupted draw/);
  assert.equal(scene.onBeforeRender, original);
  assert.equal(maps.autoUpdate, true);
  renderer.fail = false;
  assert.equal(render(), 1);
});

test('quality limits persist across lighting changes and retired maps are released', () => {
  const {renderer, sun, shadow} = fixture();
  let disposals = 0;
  const resource = () => ({dispose() { disposals++; }});
  shadow.map = resource();
  shadow.mapPass = resource();
  setSceneShadowSize13(renderer, sun, true);
  assert.equal(shadow.mapSize.x, 2048);
  assert.equal(disposals, 2);
  shadow.map = resource();
  setSceneShadowSize13(renderer, sun, true);
  assert.equal(disposals, 2);
  sun.castShadow = false;
  setSceneShadowSize13(renderer, sun, true);
  assert.equal(disposals, 3);
  assert.equal(shadow.map, null);
  sun.castShadow = true;
  setSceneShadowSize13(renderer, sun, false);
  assert.equal(shadow.mapSize.y, 4096);
  renderer.capabilities.maxTextureSize = 1024;
  setSceneShadowSize13(renderer, sun, false);
  assert.equal(shadow.mapSize.x, 1024);
});
