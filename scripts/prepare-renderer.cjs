const fs = require('node:fs');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { gunzipSync } = require('node:zlib');
const { omittedScenePhotos13, removeOmittedMarkers13, scenePayloads13 } = require('./scene-package13.cjs');

const root = path.join(__dirname, '..', 'renderer');
const generated = path.join(root, 'generated');
const dir = path.join(root, 'assets');
const runtimeTag = '<script src="viewer-runtime.js"></script>';

async function checksum(file) {
  const hash = createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

async function loadSceneAssets(manifest) {
  const cache = path.join(root, '.cache');
  const archive = path.join(cache, manifest.sha256 + '.gz');
  if (!fs.existsSync(archive) || await checksum(archive) !== manifest.sha256) {
    fs.mkdirSync(cache, { recursive: true });
    const temporary = archive + '.' + randomUUID();
    try {
      const response = await fetch(manifest.url, { signal: AbortSignal.timeout(300000) });
      if (!response.ok) throw new Error(`Scene asset download failed (HTTP ${response.status})`);
      await pipeline(Readable.fromWeb(response.body), fs.createWriteStream(temporary));
      if (await checksum(temporary) !== manifest.sha256) throw new Error('Scene asset archive checksum mismatch');
      fs.renameSync(temporary, archive);
    } finally {
      fs.rmSync(temporary, { force: true });
    }
  }

  const entries = Object.entries(manifest.files);
  const total = entries.reduce((sum, [, length]) => sum + length, 0);
  const contents = gunzipSync(fs.readFileSync(archive), { maxOutputLength: total });
  if (contents.length !== total) throw new Error('Scene asset archive size mismatch');
  const written = new Set();
  function writeAsset(id, contents) {
    if (!/^[\w-]+$/.test(id) || written.has(id + '.txt')) throw Error('Invalid or duplicate scene asset: ' + id);
    const filename = id + '.txt';
    fs.writeFileSync(path.join(dir, filename), contents);
    written.add(filename);
  }
  for (const [id, payload] of scenePayloads13(contents, entries, manifest.omittedPhotos13)) {
    if (id === 'wood13') {
      const items = Object.entries(JSON.parse(payload.toString('utf8')));
      for (const [key, item] of items) writeAsset('scenery-' + key, JSON.stringify(item));
      writeAsset(id, JSON.stringify(items.map(([key]) => key)));
    } else {
      writeAsset(id, payload);
    }
  }
  return written;
}

function prepareViewerSource() {
  // Latin-1 preserves the original UTF-8 bytes through the existing source transforms.
  const markup = fs.readFileSync(path.join(root, 'viewer.html'), 'latin1');
  const collection = fs.readFileSync(require.resolve('./collection-runtime.cjs'), 'latin1');
  const baseline = fs.readFileSync(path.join(root, 'viewer-runtime.js'), 'latin1');
  const collectionStart = baseline.indexOf("const orbit55cv=document.createElement('section')");
  const collectionEnd = baseline.indexOf("Qt('photo').onclick=", collectionStart);
  if (collectionStart < 0 || collectionEnd < 0) throw new Error('Could not locate Collection runtime');
  const runtime = baseline.slice(0, collectionStart) + collection + baseline.slice(collectionEnd);
  if (!markup.includes(runtimeTag)) throw new Error('Viewer runtime script is missing from the markup');
  let html = markup.replace(runtimeTag, () => '<script>' + runtime + '</script>');
  for (const prepare of [
    require('./prepare-rig-scan.cjs'),
    require('./prepare-scenery.cjs'),
    require('./prepare-paint.cjs'),
    require('./prepare-paint-history.cjs'),
    require('./prepare-performance.cjs'),
    require('./prepare-paint-tags12.cjs'),
    require('./prepare-model-worker.cjs'),
    require('./prepare-project.cjs'),
    require('./prepare-inspect-cache.cjs'),
    require('./prepare-overlap.cjs'),
    require('./prepare-scene-performance.cjs'),
    require('./prepare-scene-reliability.cjs'),
    require('./prepare-forest-startup.cjs'),
    require('./prepare-cinema-export.cjs'),
    require('./prepare-rig-worker.cjs'),
    require('./prepare-pilot-gait.cjs'),
    require('./prepare-rig-engine.cjs'),
    require('./prepare-paint-studio.cjs'),
    require('./prepare-scene-batch13.cjs'),
    require('./prepare-scene-stream13.cjs'),
    require('./prepare-scene-terrain13.cjs'),
    require('./prepare-scene-shadows13.cjs'),
    require('./prepare-scene-light13.cjs'),
    require('./prepare-scene-assets15.cjs'),
    require('./prepare-effects15.cjs'),
    require('./prepare-scenes17.cjs'),
    require('./prepare-scenes18.cjs'),
    require('./prepare-forest19.cjs'),
    require('./prepare-reflection20.cjs'),
    require('./prepare-scenes21.cjs'),
    require('./prepare-human21.cjs'),
  ]) html = prepare(html);
  // The layout is the final renderer transform, after all rig engines add their controls.
  const rigLayoutAnchor = 'const poseJointSelection=document.createElement(\'select\');';
  if (html.split(rigLayoutAnchor).length !== 2) throw new Error('Rigging layout anchor changed');
  const rigLayout = require('./simplify-rig-panels.cjs').toString();
  html = html.replace(rigLayoutAnchor, () => '(' + rigLayout + ')(posePanel, meshPartsPanel);\n' + rigLayoutAnchor);
  const script = /<script>([\s\S]*?)<\/script>/.exec(html);
  if (!script || !script[1].startsWith('\n(()=>')) throw new Error('Could not find the prepared viewer runtime');
  html = html.replace(script[0], runtimeTag);

  const manifest = { ...require('../renderer/scene-assets.json') };
  const tiles = require('./elderwood/tiles.json');
  const markers = [...html.matchAll(/<script\b[^>]*\bid="([\w-]+)"[^>]* data-orbit-asset>/g)].map(match => match[1]);
  if (markers.join() !== Object.keys(manifest.files).join()) throw new Error('Viewer scene asset references do not match the manifest');
  manifest.omittedPhotos13 = omittedScenePhotos13(script[1], manifest.files, tiles);
  if (/assetTexture24\(['"]caustic['"]/.test(script[1])) throw Error('Unexpected legacy caustic reader');
  manifest.omittedPhotos13.add('asset24-caustic');
  if (!script[1].includes('dry_quiver_leaf')) {
    manifest.omittedPhotos13.add('asset24-dry_quiver_leaf');
    html = html.replace(/<script\b[^>]*\bid="geom24-dry_quiver_leaf"[^>]*>[^<]*<\/script>/g, '');
  }
  html = removeOmittedMarkers13(html, manifest.omittedPhotos13);
  return { html, runtime: script[1], manifest, tiles };
}

async function prepareRenderer() {
  fs.mkdirSync(dir, { recursive: true });
  fs.mkdirSync(generated, { recursive: true });
  fs.copyFileSync(path.join(root, 'theme.css'), path.join(generated, 'theme.css'));
  const smoke = process.argv.includes('--smoke-test');
  if (smoke) {
    fs.writeFileSync(path.join(generated, 'index.html'), '<!doctype html><title>Orbit update test</title><header><small></small></header><button id="settings9" onclick="document.querySelector(\'dialog\').showModal()">Settings</button><dialog class="dialog194"><h3>Settings</h3><form method="dialog"><button>Close</button></form></dialog>');
    fs.rmSync(path.join(generated, 'viewer-runtime.js'), { force: true });
    return;
  }

  let { html, runtime, manifest, tiles } = prepareViewerSource();
  const omittedBytes = [...manifest.omittedPhotos13].reduce((n, id) => n + manifest.files[id], 0);
  console.log(`Skipping ${manifest.omittedPhotos13.size} unused scene textures (${omittedBytes} bytes).`);
  const assetFiles = await loadSceneAssets(manifest);
  await require('./elderwood/tiles.cjs').installTiles15(
    dir,path.join(root,'.cache','tiles'),tiles,assetFiles,true);
  if(!html.includes('<html lang=en>'))throw Error('Missing tile marker anchor');
  html=html.replace('<html lang=en>','<html lang=en data-tiles21>');
  await require('./scene-photos21.cjs').buildPhotos21(dir,path.join(root,'.cache','photos21'),assetFiles);
  html=html.replace(/(<script\b[^>]*\bid="(ph-[\w-]+)"[^>]* data-orbit-asset)>/g,(tag,prefix,id)=>{
    if(!assetFiles.has(id+'.webp'))throw Error('Missing packaged photo: '+id);
    return prefix+' data-native21>';
  });
  const scenery = path.join(root, '..', 'scenery');
  for (const item of fs.readdirSync(scenery)) {
    if (!/^orbit-[a-z]+\.json$/.test(item)) continue;
    const filename = item.replace(/\.json$/, '.txt');
    if (assetFiles.has(filename)) throw new Error('Duplicate scene asset: ' + item);
    assetFiles.add(filename);
    fs.copyFileSync(path.join(scenery, item), path.join(dir, filename));
  }
  const hook = '<script>for(const asset of document.querySelectorAll("script[data-orbit-asset]")){Object.defineProperty(asset,"textContent",{get(){return window.orbitEmbeddedAssets.read(asset.id)}})}</script>';
  const lastAsset = html.lastIndexOf('data-orbit-asset>');
  const end = html.indexOf('</script>', lastAsset) + '</script>'.length;
  fs.writeFileSync(path.join(generated, 'index.html'), html.slice(0, end) + hook + html.slice(end), 'latin1');
  fs.writeFileSync(path.join(generated, 'viewer-runtime.js'), runtime, 'latin1');
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isFile() && /^[\w-]+\.(?:txt|webp|jpg)$/.test(entry.name) && !assetFiles.has(entry.name)) {
      fs.unlinkSync(path.join(dir, entry.name));
    }
  }
  console.log(`Orbit renderer built from versioned markup and JavaScript (${assetFiles.size} external assets).`);
}

module.exports = { prepareViewerSource };

if (require.main === module) prepareRenderer().catch(error => {
  console.error(`Could not prepare the Orbit renderer: ${error.message}`);
  process.exitCode = 1;
});
