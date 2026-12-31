'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const manifest=require('../package.json');
const lock=require('../package-lock.json');

test('the dependency lock follows the manifest and pins integrity-checked registry artifacts',()=>{
  assert.equal(lock.lockfileVersion,3);
  assert.equal(lock.name,manifest.name);
  assert.equal(lock.version,manifest.version);
  const root=lock.packages[''];
  for(const key of ['name','version','dependencies','devDependencies'])assert.deepEqual(root[key],manifest[key]);
  for(const [name,entry] of Object.entries(lock.packages)){
    if(!name)continue;
    assert.ok(entry.version,name);
    assert.match(entry.resolved,/^https:\/\/registry\.npmjs\.org\//,name);
    assert.match(entry.integrity,/^sha(?:1|256|384|512)-[A-Za-z0-9+/]+={0,2}$/,name);
  }
  for(const platform of ['win32-x64','win32-arm64'])assert.ok(lock.packages['node_modules/@img/sharp-'+platform],platform);
});

test('the updater uses the patched semver dependency, independent of tooling versions',()=>{
  const override=manifest.overrides['electron-updater'].semver;
  assert.equal(override,'7.8.6');
  const updaterSemver=lock.packages['node_modules/electron-updater/node_modules/semver']||lock.packages['node_modules/semver'];
  assert.equal(updaterSemver.version,override);
  assert.ok(lock.packages['node_modules/electron-updater']);
});
