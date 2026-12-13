const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..', 'renderer');
const input = path.join(root, 'index.html');
const generated = path.join(root, 'generated');
const output = path.join(generated, 'index.html');
const dir = path.join(root, 'assets');

try {
  // Latin-1 round-trips every source byte, including UTF-8 markup.
  const source = fs.readFileSync(input).toString('latin1');
  fs.mkdirSync(dir, { recursive: true });
  fs.mkdirSync(generated, { recursive: true });
  fs.copyFileSync(path.join(root, 'theme.css'), path.join(generated, 'theme.css'));
  // Extract inert data first so renderer edits only scan the executable HTML.
  const assetFiles = new Set();
  let html = source.replace(/(<script\b[^>]*>)([\s\S]*?)(<\/script>)/gi, (tag, open, contents, close) => {
    const id = /\bid="([\w-]+)"/.exec(open)?.[1];
    if (!id || contents.length < 128 * 1024 || !/\btype="application\/(?:json|octet-stream)"/.test(open)) return tag;
    const filename = id + '.txt';
    if (assetFiles.has(filename)) throw new Error('Duplicate renderer asset: ' + id);
    assetFiles.add(filename);
    fs.writeFileSync(path.join(dir, filename), contents, 'latin1');
    return open.slice(0, -1) + ' data-orbit-asset>' + close;
  });
  if (html.includes('function sampledRigMesh(){')) {
    for (const prepare of [
      require('./prepare-rig-scan.cjs'),
      require('./prepare-scenery.cjs'),
      require('./prepare-paint.cjs'),
      require('./prepare-paint-history.cjs'),
      require('./prepare-performance.cjs'),
      require('./prepare-model-worker.cjs'),
      require('./prepare-project.cjs'),
      require('./prepare-inspect-cache.cjs'),
      require('./prepare-scene-performance.cjs'),
      require('./prepare-cinema-export.cjs'),
      require('./prepare-rig-worker.cjs'),
    ]) html = prepare(html);
  }
  const scenery = path.join(root, '..', 'scenery');
  for (const item of fs.readdirSync(scenery)) {
    if (!/^orbit-[a-z]+\.json$/.test(item)) continue;
    const filename = item.replace(/\.json$/, '.txt');
    if (assetFiles.has(filename)) throw new Error('Duplicate scene asset: ' + item);
    assetFiles.add(filename);
    fs.copyFileSync(path.join(scenery, item), path.join(dir, filename));
  }
  const hook = '<script>for(const asset of document.querySelectorAll("script[data-orbit-asset]")){Object.defineProperty(asset,"textContent",{get(){return window.orbitEmbeddedAssets.read(asset.id)}})}</script>';
  // All inert payloads precede the renderer bundle in the standalone HTML.
  const lastAsset = html.lastIndexOf('data-orbit-asset>');
  const end = lastAsset < 0 ? 0 : html.indexOf('</script>', lastAsset) + '</script>'.length;
  fs.writeFileSync(output, end ? html.slice(0, end) + hook + html.slice(end) : html, 'latin1');
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isFile() && /^[\w-]+\.txt$/.test(entry.name) && !assetFiles.has(entry.name)) {
      fs.unlinkSync(path.join(dir, entry.name));
    }
  }
  console.log(`Orbit renderer HTML: ${Buffer.byteLength(html, 'latin1')} bytes (source: ${source.length}).`);
} catch (error) {
  console.error(`Could not prepare the Orbit renderer: ${error.message}`);
  process.exitCode = 1;
}
