const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { omittedScenePhotos13, removeOmittedMarkers13, scenePayloads13 } = require('../scripts/scene-package13.cjs');
const { prepareViewerSource } = require('../scripts/prepare-renderer.cjs');
const { files } = require('../renderer/scene-assets.json');
const renderer = name => fs.readFileSync(path.join(__dirname, '..', 'renderer', name), 'latin1');
const baseline = renderer('viewer-runtime.js');
const photos = Object.keys(files).filter(id => id.startsWith('ph-'));

test('the previous viewer uses 32 photo maps and has 42 unused archive entries', () => {
  const skipped = omittedScenePhotos13(baseline, files);
  assert.equal(skipped.size, 42);
  assert.equal(photos.length - skipped.size, 32);
  assert.equal([...skipped].reduce((sum, id) => sum + files[id], 0), 111711292);
  assert.ok([...skipped].every(id => id.startsWith('ph-')));
  const html = removeOmittedMarkers13(renderer('viewer.html'), skipped);
  for (const id of Object.keys(files)) {
    assert.equal(html.includes('id="' + id + '"'), !skipped.has(id), id);
  }
  assert.throws(() => removeOmittedMarkers13(html, skipped), /Missing scene photo marker/);
});

test('terrain detail retains diffuse, normal and packed channels while sharing existing sets', () => {
  const detail = `const terrainDetailMaps13 = Object.freeze({
    Forest:'forest_leaves_04', Road:'grass_ground', Swamp:'brown_mud_leaves_01',
    Dead:'forest_leaves_04', Reef:'coast_sand_rocks_02',
  });
  for (const field of ['Diffuse', 'nor_gl', 'arm']) readTexture('ph-'+key+'_'+field)`;
  const skipped = omittedScenePhotos13(baseline + detail, files);
  assert.equal(skipped.size, 33);
  for (const key of ['forest_leaves_04', 'grass_ground', 'brown_mud_leaves_01', 'forest_floor', 'coast_sand_rocks_02']) {
    for (const field of ['Diffuse', 'nor_gl', 'arm']) assert.ok(!skipped.has('ph-' + key + '_' + field));
  }
  assert.ok(!skipped.has('ph-spruit_sunrise'));
  assert.ok(skipped.has('ph-sandstone_blocks_05_arm'));
});

test('packaging stops on unavailable materials or a changed lookup scheme', () => {
  for (const id of ['ph-forest_floor_arm', 'ph-spruit_sunrise', 'ph-gravel_floor_nor_gl']) {
    assert.throws(() => omittedScenePhotos13(baseline, { ...files, [id]: undefined }), /Missing scene photo/);
  }
  assert.throws(() => omittedScenePhotos13(baseline.replace("Meadow:'forest_ground_04'", 'Meadow:custom()'), files), /Expected named/);
  assert.throws(() => omittedScenePhotos13(baseline.replace('const sky={', 'const skies={'), files), /Expected one/);
  assert.throws(() => omittedScenePhotos13(baseline + "readTexture('ph-'+other)", files), /Unrecognised/);
  assert.throws(() => omittedScenePhotos13(baseline.replace("'nor_gl','arm'", "'nor_gl','arm','height'"), files), /Unrecognised/);
  assert.throws(() => omittedScenePhotos13(baseline + "const terrainDetailMaps13={Cave:'rock_wall_05'};", files), /Unrecognised/);
});

test('omitting an interior photo leaves the following HDR and prop payloads intact', () => {
  const entries = [['first', 1], ['ph-unused', 7], ['envAsset-Forest', 3], ['wood13', 5]];
  const raw = Buffer.from('1ignoredHDRprops');
  const kept = [...scenePayloads13(raw, entries, new Set(['ph-unused']))];
  assert.deepEqual(kept.map(([k, data]) => [k, data.toString()]), [
    ['first', '1'], ['envAsset-Forest', 'HDR'], ['wood13', 'props'],
  ]);
  assert.equal(Buffer.compare(raw, Buffer.concat([...scenePayloads13(raw, entries, new Set())].map(([, value]) => value))), 0);
});

test('the desktop build skips only obsolete photos, leaf data and matching markers', () => {
  // Exercise the actual transformed viewer without downloading or writing assets.
  const { html, runtime, manifest, tiles } = prepareViewerSource();
  const skipped = manifest.omittedPhotos13;
  const previous = omittedScenePhotos13(runtime, files);
  previous.add('asset24-caustic');
  const extra = [...skipped].filter(id => !previous.has(id));
  assert.equal(extra.length, 13);
  assert.equal(extra.reduce((sum, id) => sum + files[id], 0), 49426887);
  for (const id of Object.keys(files)) assert.equal(html.includes('id="' + id + '"'), !skipped.has(id), id);
  assert.ok(skipped.has('asset24-dry_quiver_leaf'));
  assert.ok(!html.includes('geom24-dry_quiver_leaf'));
  assert.ok(html.includes('geom24-grass_medium_01'));
  const check = (group, key, omitted) => {
    for (const field of ['Diffuse', 'nor_gl', 'arm']) {
      const id = 'ph-' + key + '_' + field;
      assert.equal(group.has(id), omitted, id);
    }
  };
  for (const key of ['forest_leaves_04', 'grass_ground', 'brown_mud_leaves_01', 'snow_04']) check(skipped, key, true);
  for (const key of ['forest_floor', 'sand_01', 'rock_wall_05']) check(skipped, key, false);
  // One missing replacement in a shared set still needs all three original maps.
  const { path: unusedPath, snow: unusedSnow, ...partial } = tiles;
  const missing = omittedScenePhotos13(runtime, files, partial);
  check(missing, 'grass_ground', false);
  check(missing, 'snow_04', false);
  check(missing, 'forest_leaves_04', true);
  const fallback = runtime.replace('tileChoice15(name,detail15(),tier)', 'tileChoice15(name,0,tier)')
    .replace("k.startsWith('snow_04_')", "false");
  assert.deepEqual(omittedScenePhotos13(fallback, files, tiles), omittedScenePhotos13(runtime, files));
  const shared = runtime.replace("Road:'gravel_floor'", "Road:'grass_ground'");
  check(omittedScenePhotos13(shared, files, tiles), 'grass_ground', false);
});
