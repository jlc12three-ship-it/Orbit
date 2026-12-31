'use strict';
// Verify the version actually shipped, not just the developer node_modules.
// Electron Builder can move dependencies while constructing the ASAR.
const assert=require('node:assert/strict');
const path=require('node:path');
const asar=require('@electron/asar');
const manifest=require('../package.json');
const archive=process.argv[2]||path.join('dist','win-unpacked','resources','app.asar');
const updaterPath=path.join('node_modules','electron-updater','package.json');
const readPackage=file=>JSON.parse(asar.extractFile(archive,file).toString('utf8'));
const updater=readPackage(updaterPath);
assert.equal(updater.version,require('../package-lock.json').packages['node_modules/electron-updater'].version);
let semver;
for(const file of [path.join('node_modules','electron-updater','node_modules','semver','package.json'),path.join('node_modules','semver','package.json')]){
  try{asar.statFile(archive,file)}catch{continue}
  semver=readPackage(file);break;
}
assert.equal(semver?.version,manifest.overrides['electron-updater'].semver,'Packaged updater dependency is missing or not patched');
console.log('Verified packaged electron-updater '+updater.version+' / semver '+semver.version);
