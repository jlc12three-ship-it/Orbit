'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { groundTiles15 } = require('../scripts/elderwood/collection.cjs');

// Use the shipped geometry, camera and projection code without a GPU.
const read = file => fs.readFileSync(require.resolve(file),'utf8');
const runtime = read('../renderer/viewer-runtime.js');
const end = runtime.indexOf('var Qt=i=>document.getElementById(i)');
assert.ok(end > 0);
const { ri, De, N, built15, elements15 } = vm.runInNewContext(
  runtime.slice(0,end) + read('../scripts/elderwood/built.cjs') +
  read('../scripts/elderwood/elements.cjs') +
  ';return {ri, De, N, built15, elements15};})()', { TextDecoder, TextEncoder });

function build(name, builder, seed=4301) {
  const group = new ri(), stats = {}, requested = [];
  const maps = new Proxy({}, { get(_,id) { requested.push(id); return {map:{}}; } });
  const rand = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0) / 4294967296;
  builder({name, group, stats, maps, rand, ground:(x,z)=>.15*Math.sin(x*.44-z*.38)});
  let triangles = 0, bytes = 0;
  for (const mesh of group.children) {
    const { attributes, index } = mesh.geometry;
    assert.equal(Boolean(attributes.uv), Boolean(mesh.material.map));
    triangles += index.count / 3;
    bytes += index.array.byteLength;
    for (const attr of Object.values(attributes)) bytes += attr.array.byteLength;
  }
  assert.ok(triangles > 0);
  return {group, requested, stats, triangles, bytes};
}

test('market, tavern, road and cavern have smaller detail meshes', () => {
  for (const [name, limit] of [['Town',4500],['Tavern',3700],['Road',2050],['Cave',2200]]) {
    const { triangles } = build(name, built15);
    assert.ok(triangles <= limit, name + ' detail triangles ' + triangles);
  }
});

test('sea shelves share their ground images and keep one organic batch', () => {
  for (const [name, limit] of [['Reef',510000],['Kelp',360000],['Abyss',455000]]) {
    const { requested, stats, bytes, group } = build(name, elements15);
    assert.deepEqual(requested, [groundTiles15[name]]);
    assert.equal(group.children.length, 2);
    assert.ok(bytes < limit, name + ' detail bytes ' + bytes);
    if (name === 'Kelp') assert.equal(stats.kelpCrowns, 3);
  }
});

test('sky props have no texture reads and the forward balloons fit the review camera', () => {
  const camera = new De(36,970/610,.01,1000);
  camera.position.set(3.1,1.45,4.55);
  camera.lookAt(0,.85,0);
  camera.updateMatrixWorld();
  for (const [name, limit] of [['Sky',180000],['Sunset',140000],['Isles',600000]]) {
    const { requested, stats, bytes, group } = build(name, elements15);
    assert.deepEqual(requested, []);
    assert.ok(bytes < limit, name + ' detail bytes ' + bytes);
    if (name === 'Isles') {
      assert.equal(stats.mills, 1);
      assert.equal(stats.floatingGardens, 3);
      continue;
    }
    group.rotation.y = 17*Math.PI/180;
    group.position.y = -.5;
    group.updateMatrixWorld();
    const balloon = group.getObjectByName('Painted silk aerostats');
    const { position, colony15 } = balloon.geometry.attributes;
    let checked = 0;
    const point = new N();
    for (let i = 0; i < position.count; i++) {
      if (colony15.getZ(i)>0) continue;
      point.fromBufferAttribute(position,i).applyMatrix4(balloon.matrixWorld).project(camera);
      assert.ok(Math.abs(point.x) < .98 && Math.abs(point.y) < .98, name + ' cropped');
      assert.ok(Math.abs(point.x) > .26, name + ' blocks subject');
      checked++;
    }
    assert.ok(checked > 0);
  }
});
