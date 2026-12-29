'use strict';

// The released archive is immutable. Only the desktop output is trimmed.
// Read the same literal lookup tables the transformed viewer uses. Reject
// computed values or new reader patterns rather than ship a broken scene.
function scenePhotoTable13(source, name, indexed) {
  const start = new RegExp('\\bconst\\s+' + name + '\\s*=\\s*(?:Object\\.freeze\\(\\s*)?\\{', 'g');
  const declarations = [...source.matchAll(start)];
  if (declarations.length !== 1) throw Error('Expected one scene photo table: ' + name);
  const declaration = declarations[0];
  const offset = declaration.index + declaration[0].length;
  const end = source.indexOf('}', offset);
  if (end < 0 || (indexed && !/^\s*\[name\]\s*;/.test(source.slice(end + 1)))) {
    throw Error('Unsupported scene photo lookup: ' + name);
  }
  const fields = source.slice(offset, end).trim().replace(/,$/, '').split(',');
  return fields.map(field => {
    const pair = /^\s*(['"]?)(\w+)\1\s*:\s*(['"])([\w-]+)\3\s*$/.exec(field);
    if (!pair) throw Error('Expected named scene material in ' + name + ': ' + field);
    return [pair[2], pair[4]];
  });
}

// The desktop viewer can replace an archive photo with a verified tile.
// Retain the old maps for older renderers, unknown routing, or a scene that
// falls back to the original table. Shared photos still have other readers.
function tiledGroundScenes(source, tiles) {
  const covered = new Set();
  const route = `function tileChoice15(name,detail,level){
  if(detail>0&&groundTiles15[name])return 'new_'+groundTiles15[name];
  return level==='cinematic'?terrainDetailMaps13[name]:undefined;
}`;
  if (!source.includes("function detail15(){return sceneTier13()==='performance'?0:2;}") ||
      !source.includes('const tier=sceneTier13();') || !source.includes('tileChoice15(name,detail15(),tier)') ||
      !source.includes("key.startsWith('new_') ? await tileRead15(key.slice(4),field)") ||
      !source.includes(route) || (source.match(/\bgroundTiles15\b/g) || []).length !== 3 ||
      (source.match(/\bterrainDetailMaps13\b/g) || []).length !== 2 ||
      (source.match(/\btileChoice15\b/g) || []).length !== 2) return covered;
  let choices;
  try { choices = scenePhotoTable13(source, 'groundTiles15', false); }
  catch { return covered; }
  for (const [scene, tile] of choices) if (Object.hasOwn(tiles, tile)) covered.add(scene);
  return covered;
}

function omittedScenePhotos13(source, files, tiles = {}) {
  const used = new Set();
  function material(key) {
    for (const field of ['Diffuse', 'nor_gl', 'arm']) used.add('ph-' + key + '_' + field);
  }
  const tiledSnow = Object.hasOwn(tiles, 'snow') &&
    source.includes("k.startsWith('snow_04_')?tileRead15('snow',k.slice(8)):readSceneTextureAsset('ph-'+k)");
  for (const [, key] of scenePhotoTable13(source, 'ground', true)) {
    if (key !== 'snow_04' || !tiledSnow) material(key);
  }
  for (const [, key] of scenePhotoTable13(source, 'sky', true)) used.add('ph-' + key);
  const hasDetail = /\bconst\s+terrainDetailMaps13\s*=/.test(source);
  if (hasDetail) {
    const covered = tiledGroundScenes(source, tiles);
    for (const [scene, key] of scenePhotoTable13(source, 'terrainDetailMaps13', false)) {
      if (!covered.has(scene)) material(key);
    }
  }

  const primary = /\b(?:Qt|readSceneTextureAsset)\(\s*['"]ph-['"]\s*\+\s*k\s*\)/g;
  const detail = /\breadTexture\(\s*['"]ph-['"]\s*\+\s*key\s*\+\s*['"]_['"]\s*\+\s*field\s*\)/g;
  const channels = /\[\s*['"]Diffuse['"]\s*,\s*['"]nor_gl['"]\s*,\s*['"]arm['"]\s*\]/g;
  const references = source.replace(String.raw`/^ph-[\w-]+$/`, "").match(/ph-/g) || [];
  if ((source.match(primary) || []).length !== 1 ||
      (source.match(detail) || []).length !== Number(hasDetail) ||
      (source.match(channels) || []).length !== 1 + Number(hasDetail) ||
      references.length !== 1 + Number(hasDetail)) {
    throw Error('Unrecognised scene photo reference. Update scene-package13.cjs to account for all runtime reads.');
  }
  for (const id of used) {
    if (!Number.isSafeInteger(files[id]) || files[id] <= 0) throw Error('Missing scene photo: ' + id);
  }
  return new Set(Object.keys(files).filter(id => id.startsWith('ph-') && !used.has(id)));
}

function removeOmittedMarkers13(html, omitted) {
  const unseen = new Set(omitted);
  const output = html.replace(/<script\b[^>]*\bid="(ph-[\w-]+|asset24-caustic|asset24-dry_quiver_leaf)"[^>]* data-orbit-asset><\/script>/g, (tag, id) => {
    if (!omitted.has(id)) return tag;
    unseen.delete(id);
    return '';
  });
  if (unseen.size) throw Error('Missing scene photo marker: ' + [...unseen].join(', '));
  return output;
}

// Offsets are always calculated against the original archive. Skipping an
// image must not move later entries such as the HDR sky or the prop pack.
function* scenePayloads13(contents, entries, omitted) {
  let offset = 0;
  for (const [id, length] of entries) {
    if (!omitted.has(id)) yield [id, contents.subarray(offset, offset + length)];
    offset += length;
  }
}

module.exports = { omittedScenePhotos13, removeOmittedMarkers13, scenePayloads13 };
