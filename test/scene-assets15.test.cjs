'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {createHash} = require('node:crypto');
const {plan15,groundTiles15,tileChoice15} = require('../scripts/elderwood/collection.cjs');
const {validTile15,installTiles15} = require('../scripts/elderwood/tiles.cjs');
const packs = require('../scripts/elderwood/tiles.json');

test('18 ground scenes and three sky environments have a detail pass', () => {
  assert.equal(Object.keys(groundTiles15).length,18);
  for(const [name,key] of Object.entries(groundTiles15)){
    assert.ok(plan15(name).length && packs[key], name);
    assert.equal(tileChoice15(name,0,'standard'),undefined);
    for(const level of [1,2]) assert.equal(tileChoice15(name,level,'standard'),'new_'+key);
  }
  for(const name of ['Sky','Sunset','Isles']){
    assert.deepEqual(plan15(name),['elements']);
    assert.equal(tileChoice15(name,2,'standard'),undefined);
  }
});
test('studio presets and unknown names have no extra meshes', () => {
  for(const name of ['Studio','StudioDark','StudioPrint','Unknown']) assert.deepEqual(plan15(name),[]);
});
test('36 distinct CC0 material maps have pinned HTTPS URLs and hashes', () => {
  const all = Object.values(packs).flatMap(pack=>{
    assert.equal(pack.license,'CC0-1.0');
    return ['Diffuse','nor_gl','arm'].map(key=>pack[key]);
  });
  assert.equal(all.length,36);
  for (const file of all){
    assert.match(file.url,/^https:\/\/dl\.polyhaven\.org\/file\/ph-assets\/Textures\/jpg\/1k\//);
    assert.match(file.sha256,/^[a-f0-9]{64}$/);
  }
  for(const key of ['url','sha256']) assert.equal(new Set(all.map(f=>f[key])).size,36);
});
test('texture cache checks bytes and packages verified maps offline', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),'orbit-tiles-'));
  t.after(()=>fs.rm(dir,{force:true,recursive:true}));
  const cache = path.join(dir,'cache');
  await fs.mkdir(cache);
  const bytes = Buffer.alloc(12000);
  bytes.set([255,216]);
  const file = {...packs.bark.Diffuse,sha256:createHash('sha256').update(bytes).digest('hex')};
  assert.ok(validTile15(file,bytes));
  const modified=Buffer.from(bytes);
  modified[56]=1;
  assert.ok(!validTile15(file,modified));
  assert.ok(!validTile15(file,bytes.subarray(0,50)));
  await fs.writeFile(path.join(cache,file.sha256+'.jpg'),bytes);
  const assets = new Set();
  const pack = {license:'CC0-1.0',Diffuse:file,nor_gl:file,arm:file};
  await installTiles15(dir,cache,{oak:pack},assets);
  assert.equal(assets.size,3);
  for(const name of assets)assert.equal(await fs.readFile(path.join(dir,name),'utf8'),bytes.toString('base64'));
  await assert.rejects(installTiles15(dir,cache,{oak:{...pack,license:'unknown'}},assets),/Invalid material/);
  await assert.rejects(installTiles15(dir,cache,{oak:{...pack,arm:{...file,url:'https:\/\/example.org/a.jpg'}}},assets),/Unrecognised tile/);
});

test('plain ground retains shared texture uniforms for cached terrain programs', () => {
  const {installTerrain13} = require('../scripts/scene-terrain13.cjs');
  const material = {};
  installTerrain13(material);
  const a = {uniforms:{}}, b = {uniforms:{}};
  material.onBeforeCompile(a);
  material.onBeforeCompile(b);
  for (const key of ['secondColour13','secondNormal13','secondArm13','groundStyle13','detailEnergy13']) {
    assert.ok(a.uniforms[key]);
    assert.equal(a.uniforms[key], b.uniforms[key]);
  }
});
