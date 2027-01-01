// Run only on a disposable Windows CI runner.
const assert = require('node:assert/strict');
const { spawn, spawnSync, execFileSync } = require('node:child_process');
const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { setTimeout: sleep } = require('node:timers/promises');
const { once } = require('node:events');
const { chromium, _electron: electron } = require('playwright-core');
const { verifyRuntime } = require('./verify-runtime.cjs');
const { installedVersion } = require('./installed-version.cjs');

async function waitForRelaunch(executable, previousPid, targetVersion) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const processes = execFileSync('tasklist.exe', ['/FI', 'IMAGENAME eq Orbit.exe', '/FO', 'CSV'], {
      encoding: 'utf8',
    });
    const relaunch = processes.split(/\r?\n/).some(line => {
      const pid = /^"Orbit\.exe","(\d+)"/i.exec(line)?.[1];
      return pid !== undefined && Number(pid) !== previousPid;
    });
    if (relaunch) {
      try {
        if (installedVersion(executable) === targetVersion) return;
      } catch {
        // The installer can still be replacing the archive.
      }
    }
    await sleep(1000);
  }
  let installed;
  try { installed = installedVersion(executable); }
  catch (error) { console.error('Installed version could not be read:', error.message); }
  console.error('Installer processes:', execFileSync('tasklist.exe', ['/FI', 'IMAGENAME eq Orbit-Setup*', '/FO', 'CSV'], {
    encoding: 'utf8',
  }).trim());
  throw new Error(`Orbit ${targetVersion} did not relaunch after the update. On disk: ${installed ?? 'unavailable'}.`);
}

async function exerciseUpdateScreen(options, process, executable, targetVersion, beforeRestart) {
  try {
    await options.getByText(`Orbit ${targetVersion} is available.`, { exact: true }).waitFor();
  } catch (error) {
    console.error('Update panel:', await options.getByRole('status').allTextContents().catch(() => ['unavailable']));
    throw error;
  }
  console.log(`Orbit found version ${targetVersion} in the update feed.`);
  await options.getByRole('button', { name: 'Download update' }).click();
  await options.getByText(`Orbit ${targetVersion} is ready.`, { exact: false }).waitFor({ timeout: 120000 });
  await beforeRestart?.();
  console.log('The installer downloaded. Restarting Orbit to install it.');
  const exited = once(process, 'exit', { signal: AbortSignal.timeout(60000) });
  await options.getByRole('button', { name: 'Restart and install' }).click();
  await exited;
  await waitForRelaunch(executable, process.pid, targetVersion);
  console.log(`Installed Orbit downloaded the update, installed it and relaunched as ${targetVersion}.`);
}

function install(installDir, installer) {
  console.log('Installing the older Orbit version.');
  const result = spawnSync(installer, ['/S', `/D=${installDir}`], { stdio: 'inherit', timeout: 120000 });
  assert.equal(result.status, 0, result.error?.message);
  return path.join(installDir, 'Orbit.exe');
}

async function exerciseUpgrade(installDir, firstInstaller, targetVersion, viewerTitle) {
  const executable = install(installDir, firstInstaller);
  const app = await electron.launch({ executablePath: executable, timeout: 60000 });
  try {
    app.process().stdout?.on('data', data => process.stdout.write(data));
    app.process().stderr?.on('data', data => process.stderr.write(data));
    const viewer = await app.firstWindow();
    await viewer.waitForURL('**/renderer/index.html');
    assert((await viewer.title()).includes(viewerTitle));
    await viewer.locator('#settings9').click();
    const options = viewer.locator('dialog[open]');
    await options.getByText(`Orbit ${targetVersion} is available.`, { exact: true }).waitFor();
    await options.getByRole('button', { name: 'Download update' }).click();
    await options.getByText(`Orbit ${targetVersion} is ready.`, { exact: false }).waitFor({ timeout: 120000 });
    const config = await fs.readFile(path.join(installDir, 'resources', 'app-update.yml'), 'utf8');
    const cacheName = /^updaterCacheDirName:\s*([\w-]+)\s*$/m.exec(config)?.[1];
    assert(cacheName, 'Updater cache name unavailable.');
    const cachedInstaller = path.join(process.env.LOCALAPPDATA, cacheName, 'pending', `Orbit-Setup-${targetVersion}.exe`);
    const handle = await fs.open(cachedInstaller, 'r+');
    try {
      const byte = Buffer.alloc(1);
      assert.equal((await handle.read(byte, 0, 1, 0)).bytesRead, 1);
      byte[0] ^= 0xff;
      await handle.write(byte, 0, 1, 0);
      await handle.sync();
    } finally { await handle.close(); }
    await options.getByRole('button', { name: 'Restart and install' }).click();
    await options.getByText('Installer verification failed. Download the update again.', { exact: true }).waitFor({ timeout: 60000 });
    assert.equal(app.process().exitCode, null, 'The tampered updater launched.');
    await assert.rejects(fs.stat(cachedInstaller), { code: 'ENOENT' });
    console.log('Verified modified cached installer was rejected without exiting Orbit.');
    await options.getByRole('button', { name: 'Check for updates' }).click();
    await exerciseUpdateScreen(options, app.process(), executable, targetVersion);
  } finally {
    await app.close().catch(() => {});
  }
}

async function exercisePublishedUpgrade(installDir, firstInstaller, targetVersion, feed, terrainValue) {
  const executable = install(installDir, firstInstaller);
  const tempDir = path.join(process.env.LOCALAPPDATA, 'Temp');
  await fs.mkdir(tempDir, { recursive: true });
  if (feed) {
    await fs.writeFile(path.join(installDir, 'resources', 'app-update.yml'),
      `provider: generic\nurl: ${feed.url}\nuseMultipleRangeRequest: false\nupdaterCacheDirName: ${feed.cacheName}\n`);
    console.log(`Install volume ${path.parse(installDir).root}, temp volume ${path.parse(tempDir).root}`);
  }
  const args = ['--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1'];
  if (!feed) args.push('--inspect=0');
  const child = spawn(executable, args, {
    env: { ...process.env, ELECTRON_ENABLE_LOGGING: '1', ...(feed && { TEMP: tempDir, TMP: tempDir }) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.pipe(process.stdout);
  child.stderr.pipe(process.stderr);
  let browser;
  try {
    const endpoints = await new Promise((resolve, reject) => {
      let output = '';
      const timer = setTimeout(() => reject(new Error('Orbit did not expose test connections.')), 60000);
      child.once('error', error => { clearTimeout(timer); reject(error); });
      child.stderr.on('data', data => {
        output += data;
        const inspector = /Debugger listening on (ws:\/\/[^\s]+)/.exec(output)?.[1];
        const chromium = /DevTools listening on (ws:\/\/[^\s]+)/.exec(output)?.[1];
        if ((inspector || feed) && chromium) {
          clearTimeout(timer);
          resolve({ inspector, chromium });
        }
      });
    });
    browser = await chromium.connectOverCDP(endpoints.chromium);
    const context = browser.contexts()[0];
    const viewer = context.pages()[0] ?? await context.waitForEvent('page');
    await viewer.waitForURL('**/renderer/index.html');
    assert((await viewer.title()).includes('Orbit'));
    if (feed) {
      await viewer.locator('#input').setInputFiles({
        name: 'Recover across update.obj',
        mimeType: 'text/plain',
        buffer: Buffer.from('v 0 0 0\nv 10 0 0\nv 0 10 0\nf 1 2 3\n'),
      });
      await viewer.getByText('Recover across update.obj', { exact: true }).waitFor();
      await viewer.locator('#settings9').click();
      await exerciseUpdateScreen(viewer.locator('dialog[open]'), child, executable, targetVersion, () =>
        viewer.evaluate(value => {
          // Write a value without a change event so the restart hook has to capture it.
          document.getElementById('terrain122').value = value;
        }, terrainValue));

      return;
    }
    const inspector = new WebSocket(endpoints.inspector);
    await once(inspector, 'open', { signal: AbortSignal.timeout(10000) });
    const optionsPromise = context.waitForEvent('page');
    const resultPromise = once(inspector, 'message', { signal: AbortSignal.timeout(10000) });
    inspector.send(JSON.stringify({
      id: 1,
      method: 'Runtime.evaluate',
      params: {
        expression: "require('electron').Menu.getApplicationMenu().items[0].submenu.items[0].click(); void 0",
        includeCommandLineAPI: true,
      },
    }));
    const [result] = await resultPromise;
    const message = JSON.parse(result.data);
    assert(!message.error && !message.result?.exceptionDetails, JSON.stringify(message));
    const disconnected = once(inspector, 'close', { signal: AbortSignal.timeout(10000) });
    inspector.close();
    await disconnected;
    const options = await optionsPromise;
    await options.waitForURL('**/launcher.html');
    await exerciseUpdateScreen(options, child, executable, targetVersion);
  } finally {
    child.kill();
    await browser?.close().catch(() => {});
  }
}

async function runPublishedUpgrade(root) {
  const targetVersion = require('../package.json').version;
  assert.equal(targetVersion, '0.36.2');
  const releases = 'https://github.com/jlc12three-ship-it/Orbit/releases';
  let liveMetadata;
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const feed = await fetch(`${releases}/latest/download/latest.yml`, { signal: AbortSignal.timeout(15000) });
    if (feed.ok && (await feed.text()).includes(`version: ${targetVersion}\n`)) {
      liveMetadata = true;
      break;
    }
    await sleep(2000);
  }
  assert(liveMetadata, `Orbit ${targetVersion} is missing from the public update feed.`);
  const name = 'Orbit-Setup-0.36.1.exe';
  console.log(`Found published Orbit ${targetVersion}. Downloading the older installer.`);
  const response = await fetch(`${releases}/download/v0.36.1/${name}`, { signal: AbortSignal.timeout(120000) });
  assert(response.ok, `Could not download Orbit 0.36.1 (HTTP ${response.status}).`);
  const installer = Buffer.from(await response.arrayBuffer());
  assert.equal(createHash('sha256').update(installer).digest('hex'),
    'd38571fb29c82f01b712eba226b8c8e6326647aad8d6e3536c3798fdf25372c8');
  const firstInstaller = path.join(root, name);
  await fs.writeFile(firstInstaller, installer);
  await exercisePublishedUpgrade(path.join(root, 'installed'), firstInstaller, targetVersion);
}

function creatureFixture() {
  const lines = [];
  const faces = [[1, 4, 3, 2], [5, 6, 7, 8], [1, 2, 6, 5],
    [2, 3, 7, 6], [3, 4, 8, 7], [4, 1, 5, 8]];
  let offset = 0;
  function box(x, y, z, width, depth, height) {
    const corners = [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (const level of [0, 1]) {
      for (const [dx, dy] of corners) lines.push(`v ${x + dx * width} ${y + dy * depth} ${z + level * height}`);
    }
    for (const face of faces) lines.push('f ' + face.map(index => offset + index).join(' '));
    offset += 8;
  }
  box(-2, -4, 4, 4, 8, 2);
  for (const x of [-1.9, 0.9]) {
    for (const y of [-3.5, 2.5]) box(x, y, 0, 1, 1, 4.3);
  }
  return Buffer.from(lines.join('\n') + '\n');
}

async function selectStudio(viewer) {
  await viewer.locator('#env122').evaluate(select => {
    select.value = 'Studio';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

async function exerciseEditing(viewer, app) {
  await selectStudio(viewer);
  await viewer.locator('#input').setInputFiles({
    name: 'Creature test fixture.obj',
    mimeType: 'text/plain',
    buffer: creatureFixture(),
  });
  await viewer.getByText('Creature test fixture.obj', { exact: true }).waitFor();
  await viewer.getByRole('tab', { name: 'Pose & Animate' }).click();
  const advancedFit = viewer.locator('[data-rig-advanced="fit"]');
  assert.equal(await advancedFit.count(), 1);
  assert.equal(await advancedFit.getAttribute('open'), null, 'Advanced fitting should start closed.');
  assert.equal(await viewer.getByRole('button', { name: 'Auto Rig', exact: true }).isVisible(), true);
  assert.equal(await viewer.locator('select[data-pose="engineMode"]').isVisible(), false);
  assert.equal(await viewer.locator('[data-rig-advanced="motion"]').getAttribute('open'), null);
  assert.equal(await viewer.locator('[data-rig-advanced="motion"] [data-action="motionSwap7"]').count(), 1);
  assert.equal(await viewer.locator('[data-pose="clipDeck"] > [data-action="clipGLB"]').count(), 1);
  await advancedFit.locator('summary').first().click();
  assert.equal(await advancedFit.getAttribute('open'), '');
  const engine = viewer.locator('select[data-pose="engineMode"]');
  assert.equal(await engine.inputValue(), 'adaptive');
  assert.equal(await engine.locator('option:checked').textContent(), 'Adaptive 10');
  assert.equal(await engine.locator('option[value="adaptive9"]').textContent(), 'Adaptive 9');
  assert.equal(await viewer.locator('select[data-pose="breath10"]').count(), 1);
  assert.equal(await viewer.locator('select[data-pose="react9"]').count(), 1);
  console.log('Installed Orbit opened with Adaptive 10, breathing and reaction controls, and the previous engine available.');
  await viewer.getByRole('button', { name: 'Scan Snapshots', exact: true }).click();
  const snapshots = viewer.getByRole('dialog', { name: 'Scan Snapshots' });
  await snapshots.waitFor();
  await snapshots.locator('img').evaluateAll(async images => {
    if (images.length !== 10) throw Error('Expected ten model snapshots.');
    await Promise.all(images.map(image => image.decode()));
    if (images.some(image => image.naturalWidth !== 640 || image.naturalHeight !== 640)) {
      throw Error('A captured snapshot has invalid dimensions.');
    }
  });
  await snapshots.getByRole('button', { name: 'Depth / normals', exact: true }).first().click();
  await snapshots.locator('img').first().evaluate(async image => {
    await image.decode();
    if (image.naturalWidth !== 48) throw Error('Snapshot depth preview did not load.');
  });
  await snapshots.getByRole('button', { name: 'Close', exact: true }).click();
  await advancedFit.locator('summary').first().click();
  assert.equal(await advancedFit.getAttribute('open'), null);
  assert.equal(await viewer.locator('[data-action="snapshots"]').isVisible(), false);
  await viewer.getByRole('combobox', { name: 'Rig type' }).selectOption('creature');
  await viewer.getByRole('button', { name: 'Auto Idle', exact: true }).click();
  await viewer.getByRole('button', { name: 'Stop Idle', exact: true }).waitFor();
  await viewer.getByRole('button', { name: 'Stop Idle', exact: true }).click();
  await viewer.getByRole('button', { name: 'Auto Rig', exact: true }).click();
  await viewer.locator('.poseStatus').filter({ hasText: /then select Bind Mesh/ }).waitFor({ timeout: 30000 });
  const markerIndex = await viewer.waitForFunction(() => {
    const elements = [...document.querySelectorAll('.poseSkeleton circle')];
    const index = elements.findIndex(element => {
      const bounds = element.getBoundingClientRect();
      return bounds.width > 0 &&
        document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2) === element;
    });
    return index < 0 ? false : { index };
  }, undefined, { timeout: 10000 });
  const { index } = await markerIndex.jsonValue();
  const joint = viewer.locator('.poseSkeleton circle').nth(index);
  const before = await joint.getAttribute('cx');
  const bounds = await joint.boundingBox();
  await viewer.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await viewer.mouse.down();
  await viewer.mouse.move(bounds.x + bounds.width / 2 + 12, bounds.y + bounds.height / 2, { steps: 3 });
  await viewer.mouse.up();
  assert.notEqual(await joint.getAttribute('cx'), before);
  await viewer.getByRole('button', { name: 'Bind Mesh', exact: true }).click();
  await viewer.getByRole('button', { name: 'Preview Walk', exact: true }).click();
  await viewer.getByRole('button', { name: 'Stop Walk', exact: true }).waitFor();
  await viewer.getByRole('button', { name: 'Stop Walk', exact: true }).click();
  await viewer.getByRole('button', { name: 'Preview Idle', exact: true }).click();
  await viewer.getByRole('button', { name: 'Stop Idle', exact: true }).waitFor();
  await viewer.getByRole('button', { name: 'Freeze Frame', exact: true }).click();
  await viewer.getByText('Idle frame held as a static pose.', { exact: true }).waitFor();
  const rigDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-rig-export-'));
  try {
    const file = path.join(rigDirectory, 'creature.orbit-rig.json');
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath });
    }, file);
    await viewer.getByRole('button', { name: 'Save Rig', exact: true }).click();
    await viewer.getByText('Rig saved. Keep it with the original model.', { exact: true }).waitFor();
    const rig = JSON.parse(await fs.readFile(file, 'utf8'));
    assert.equal(rig.format, 'orbit-rig');
    assert.equal(rig.mesh.name, 'Creature test fixture.obj');
    assert(rig.joints.some(Boolean));
    assert.deepEqual(await fs.readdir(rigDirectory), ['creature.orbit-rig.json']);
    console.log('Verified native Rig JSON contains the original model reference and saved joints.');
  } finally { await fs.rm(rigDirectory, { recursive: true, force: true }); }

  await viewer.getByRole('tab', { name: 'Paint', exact: true }).click();
  const effects = viewer.locator('#effectPreset97').locator('..');
  if (await effects.getAttribute('open') === null) await effects.locator('summary').click();
  const presets = viewer.getByRole('combobox', { name: 'Effect preset' });
  const status = viewer.locator('#previewNote99');
  await presets.selectOption({ label: 'Diagnostic red gradient' });
  await viewer.locator('#cancel99').click();
  await status.filter({ hasText: 'Preview cancelled' }).waitFor();
  await presets.selectOption({ label: 'Warm gradient' });
  await status.filter({ hasText: 'Effect preview' }).waitFor();
  await viewer.locator('#apply93').click();
  await status.filter({ hasText: 'Applied to Gradient' }).waitFor();
  console.log('Verified creature rig binding, idle freeze and paint effect cancellation and application.');
}

async function exerciseCollection(app, viewer, root) {
  const folder = path.join(root, 'Collection fixtures');
  const child = path.join(folder, 'Nested');
  await fs.mkdir(child, { recursive: true });
  await fs.writeFile(path.join(folder, 'Collection creature.obj'), creatureFixture());
  await fs.writeFile(path.join(child, 'Nested creature.obj'), creatureFixture());
  await viewer.getByRole('tab', { name: 'Collection', exact: true }).click();
  await app.evaluate(({ dialog }, selectedFolder) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [selectedFolder] });
  }, folder);
  await viewer.getByRole('button', { name: 'Choose folder', exact: true }).click();
  const layout = viewer.getByRole('combobox', { name: 'Collection view' });
  const card = viewer.getByRole('button', { name: /Collection creature.obj/ });
  await card.locator('img:not([hidden])').waitFor();
  await viewer.getByRole('heading', { name: 'Collection fixtures' }).waitFor();
  await viewer.getByRole('navigation', { name: 'Subfolders' }).getByRole('button', { name: 'Nested' }).waitFor();
  await card.hover();
  await card.locator('canvas').waitFor();
  await layout.hover();
  await card.locator('canvas').waitFor({ state: 'detached' });
  await card.click();
  for (const mode of ['small', 'list', 'details']) {
    await layout.selectOption(mode);
    assert.equal(await card.getAttribute('aria-pressed'), 'true');
  }
  await viewer.getByRole('combobox', { name: 'Format', exact: true }).selectOption('STL');
  await card.waitFor({ state: 'detached' });
  await viewer.getByRole('combobox', { name: 'Format', exact: true }).selectOption('OBJ');
  await viewer.getByRole('button', { name: 'Nested', exact: true }).click();
  const currentFolder = viewer.locator('#collectionPath [aria-current]').filter({ hasText: 'Nested' });
  await currentFolder.waitFor();
  await viewer.getByRole('button', { name: 'Pin folder', exact: true }).click();
  await viewer.getByRole('button', { name: 'Unpin folder', exact: true }).waitFor();
  await viewer.reload({ waitUntil: 'domcontentloaded' });
  await viewer.getByRole('tab', { name: 'Collection', exact: true }).click();
  await currentFolder.waitFor();
  const pins = viewer.getByRole('combobox', { name: 'Pinned folders', exact: true });
  assert.equal(await pins.locator('option').count(), 2);
  await viewer.getByRole('button', { name: 'Up', exact: true }).click();
  await card.waitFor();
  await pins.selectOption({ label: child });
  await currentFolder.waitFor();
  await viewer.getByRole('button', { name: 'Unpin folder', exact: true }).click();
  await viewer.getByRole('button', { name: 'Pin folder', exact: true }).waitFor();
  await viewer.getByRole('button', { name: 'Choose folder', exact: true }).click();
  await card.waitFor();
  await viewer.getByRole('button', { name: 'Pin folder', exact: true }).click();
  await viewer.getByRole('button', { name: 'Unpin folder', exact: true }).waitFor();
  const search = viewer.getByRole('searchbox', { name: 'Search models' });
  const recursive = viewer.getByRole('checkbox', { name: 'Include subfolders' });
  await search.fill('Nested creature');
  const match = viewer.getByRole('button', { name: /Nested creature.obj/ });
  await match.waitFor({ state: 'detached' });
  await recursive.check();
  await match.locator('.collection-result-folder').filter({ hasText: 'Nested' }).waitFor();
  await recursive.uncheck();
  await match.waitFor({ state: 'detached' });
  await recursive.check();
  await match.dblclick();
  await viewer.locator('#fileName').filter({ hasText: 'Nested creature.obj' }).waitFor();
  console.log('Verified Collection folders, layouts, filtering, hover, pins, last location and recursive search with model opening.');
}

async function exerciseFailedImports(viewer) {
  for (const [name, data] of [
    ['Damaged model.obj', 'v 0 0 0\nv 0 1 0\nf 1 2 90\n'],
    ['Damaged model.stl', 'solid damaged\nfacet normal 0 0 1\nendsolid damaged'],
  ]) {
    await viewer.locator('#input').setInputFiles({ name, mimeType: 'text/plain', buffer: Buffer.from(data) });
    await viewer.locator('#error').filter({ hasText: 'Could not open this file' }).waitFor();
    await viewer.locator('#fileName').filter({ hasText: 'Creature test fixture.obj' }).waitFor();
    await viewer.locator('#previewNote99').filter({ hasText: 'Applied to Gradient' }).waitFor();
  }
  await viewer.locator('#input').setInputFiles({
    name: 'Valid after damage.obj', mimeType: 'text/plain', buffer: creatureFixture(),
  });
  await viewer.locator('#fileName').filter({ hasText: 'Valid after damage.obj' }).waitFor();
  console.log('Failed STL and OBJ imports preserved the painted model. The next valid import succeeded.');
}

// Use the installed app's actual serializer. Intercept only the detached
// download link so the disposable runner never needs a native Save As prompt.
async function readSavedProject(viewer, app) {
  let buffer;
  if (await viewer.evaluate(() => Boolean(window.orbitNativeSave))) {
    assert(app, 'Native save test requires the Electron main process.');
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-native-test-'));
    const destination = path.join(directory, 'roundtrip.orbit');
    try {
      await app.evaluate(({ dialog }, filePath) => {
        dialog.showSaveDialog = async () => ({ canceled: false, filePath });
      }, destination);
      await viewer.evaluate(() => document.getElementById('orbitSaveProject').click());
      await viewer.getByText('Project saved.', { exact: true }).waitFor({ timeout: 60000, state: 'attached' });
      buffer = await fs.readFile(destination);
      assert.deepEqual(await fs.readdir(directory), ['roundtrip.orbit']);
    } finally { await fs.rm(directory, { recursive: true, force: true }); }
  } else buffer = Buffer.from(await viewer.evaluate(async () => {
    let url;
    const click = HTMLAnchorElement.prototype.click;
    try {
      HTMLAnchorElement.prototype.click = function () {
        if (this.download.endsWith('.orbit')) url = this.href;
        else click.call(this);
      };
      document.getElementById('orbitSaveProject').click();
    } finally {
      HTMLAnchorElement.prototype.click = click;
    }
    if (!url) throw Error(document.getElementById('orbitProjectStatus').textContent);
    return Array.from(new Uint8Array(await (await fetch(url)).arrayBuffer()));
  }));
  assert.equal(buffer.toString('ascii', 0, 8), 'ORBITP1\n');
  const headerEnd = 12 + buffer.readUInt32LE(8);
  const manifest = JSON.parse(buffer.toString('utf8', 12, headerEnd));
  return { buffer, headerEnd, manifest };
}

async function exerciseNativeSave(app, viewer) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-native-cancel-'));
  const destination = path.join(directory, 'existing.orbit');
  const original = Buffer.from('preserved previous user file');
  try {
    await fs.writeFile(destination, original);
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ canceled: true, filePath });
    }, destination);
    await viewer.evaluate(() => document.getElementById('orbitSaveProject').click());
    await viewer.getByText('Project save cancelled.', { exact: true }).waitFor({ timeout: 60000, state: 'attached' });
    assert.deepEqual(await fs.readFile(destination), original);
    assert.deepEqual(await fs.readdir(directory), ['existing.orbit']);
    const saved = await readSavedProject(viewer, app);
    assert(saved.buffer.length > 12);
    console.log('Verified native Orbit project save commits real bytes; chooser cancellation preserves existing data.');
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
}

async function exerciseCinemaExport(app, viewer) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-video-export-'));
  try {
    await viewer.locator('#cinemaTab').click();
    await viewer.locator('#anim60').selectOption('Hero reveal');
    await viewer.locator('#video85size').selectOption('1080');
    await viewer.locator('#speed60').evaluate(input => { input.value = '3.38'; input.dispatchEvent(new Event('input', { bubbles: true })); });
    await viewer.locator('#video85').click();
    await viewer.locator('#video85').filter({ hasText: 'Cancel export' }).click();
    await viewer.locator('#video85status').filter({ hasText: 'Export cancelled' }).waitFor({ timeout: 60000 });
    await viewer.waitForFunction(() => !document.getElementById('anim60').disabled);
    await app.evaluate(({ dialog }, folder) => {
      dialog.showSaveDialog = async (_window, options) => ({
        canceled: false, filePath: folder + '/cinema.' + options.filters[0].extensions[0],
      });
    }, directory);
    await viewer.locator('#video85').click();
    await viewer.locator('#video85status').filter({ hasText: 'Video exported' }).waitFor({ timeout: 240000 });
    const files = await fs.readdir(directory);
    assert.equal(files.length, 1);
    const output = await fs.readFile(path.join(directory, files[0]));
    assert(output.length > 1024, 'Cinema produced an empty or incomplete file.');
    if (files[0].endsWith('.webm')) assert.equal(output.subarray(0, 4).toString('hex'), '1a45dfa3');
    else assert.equal(output.toString('ascii', 4, 8), 'ftyp');
    await viewer.waitForFunction(() => !document.getElementById('anim60').disabled);
    assert.match(await viewer.locator('#video85status').textContent(), /^Video exported(?: \(60 FPS\))?\.$/);
    const media = await viewer.evaluate(async url => {
      const video = document.createElement('video');
      try {
        await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(Error('Exported video metadata timed out.')), 20000);
          video.onloadedmetadata = () => { clearTimeout(timer); resolve(); };
          video.onerror = () => { clearTimeout(timer); reject(Error('Orbit could not play its exported video.')); };
          video.preload = 'metadata';
          video.src = url;
        });
        return { width: video.videoWidth, height: video.videoHeight };
      } finally { video.removeAttribute('src'); video.load(); }
    }, require('node:url').pathToFileURL(path.join(directory, files[0])).href);
    assert.deepEqual(media, { width: 1920, height: 1080 });
    console.log('Verified Cinema cancellation and real committed 1080p video output:', files[0], output.length, 'bytes.');
    await viewer.locator('#viewerTab').click();
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
}

async function exerciseInvalidRigProject(viewer, app) {
  const saved = await readSavedProject(viewer, app);
  const manifest = { ...saved.manifest, name: 'Wrong rig.obj',
    rig: { format: 'orbit-rig', version: 1, profile: 'basic', mesh: { signature: '1:0~0' },
      joints: [{ point: [1, 2, 3], angle: [0, 0, 0] }, ...Array(22).fill(null)] } };
  const bytes = Buffer.from(JSON.stringify(manifest));
  const length = Buffer.alloc(4);
  length.writeUInt32LE(bytes.length);
  const invalid = Buffer.concat([Buffer.from('ORBITP1\n'), length, bytes, saved.buffer.subarray(saved.headerEnd)]);
  await viewer.locator('#orbitProjectInput').setInputFiles({ name: 'mismatched-rig.orbit', mimeType: 'application/octet-stream', buffer: invalid });
  await viewer.getByText('The saved model could not open.', { exact: false }).waitFor({ state: 'attached' });
  const after = await readSavedProject(viewer, app);
  assert.equal(after.manifest.name, saved.manifest.name);
  assert.deepEqual(after.buffer.subarray(after.headerEnd), saved.buffer.subarray(saved.headerEnd));
  console.log('Verified mismatched project rig is rejected before replacing the current model and paint bytes.');
}

async function readPaintProject(viewer, app) {
  const { buffer, headerEnd, manifest } = await readSavedProject(viewer, app);
  const { paint, vertices, modelBytes } = manifest;
  const bytes = buffer.subarray(headerEnd + modelBytes);
  assert.equal(bytes.length, vertices * (12 + paint.layers.length * 28));
  // Ignore the live camera and scene in comparisons. Include all paint
  // metadata, base RGB, layer colours, alpha and material finish values.
  const hash = createHash('sha256').update(JSON.stringify(paint)).update(bytes).digest('hex');
  return { buffer, bytes, hash, paint, vertices };
}

async function openPaintControl(viewer, selector) {
  const control = viewer.locator(selector);
  const panel = control.locator('xpath=ancestor::details[1]');
  if (await panel.count() && await panel.getAttribute('open') === null) {
    await panel.locator('summary').first().click();
  }
  await control.waitFor({ state: 'visible' });
  await control.scrollIntoViewIfNeeded();
}

async function exercisePaintStudio(viewer, app) {
  await viewer.getByRole('tab', { name: 'Paint', exact: true }).click();
  await openPaintControl(viewer, '#fill90');
  await viewer.locator('#fill90').click();
  await viewer.locator('#layers93 button[aria-label^="Lock "]').click();
  const original = await readPaintProject(viewer, app);
  assert.equal(original.paint.layers.length, 1);
  assert.equal(original.paint.layers[0].locked, true);

  await openPaintControl(viewer, '#studioLook11');
  const look = viewer.locator('#studioLook11');
  const preview = async () => {
    await viewer.locator('#studioPreview11').click();
    await viewer.locator('#studioCompare11:enabled').waitFor();
    await viewer.locator('#studioStatus11').filter({ hasText: 'Preview' }).waitFor();
  };
  assert.equal(await look.inputValue(), 'bronze');
  await look.selectOption('glacier');
  await preview();
  assert.equal((await readPaintProject(viewer, app)).hash, original.hash, 'Preview leaked into saved paint.');
  const compare = viewer.locator('#studioCompare11');
  await compare.click();
  assert.equal(await compare.getAttribute('aria-pressed'), 'true');
  await compare.click();
  assert.equal(await compare.getAttribute('aria-pressed'), 'false');
  await viewer.locator('#studioCancel11').click();
  assert.equal((await readPaintProject(viewer, app)).hash, original.hash, 'Cancel changed saved paint.');
  await look.selectOption('bronze');
  await preview();
  await viewer.locator('#studioApply11').click();
  await viewer.locator('#studioStatus11').filter({ hasText: /Applied.*Verdigris bronze/i }).waitFor();
  const applied = await readPaintProject(viewer, app);
  const meshDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-painted-glb-'));
  try {
    const file = path.join(meshDirectory, 'painted.glb');
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath });
    }, file);
    await openPaintControl(viewer, '#export90');
    await viewer.locator('#export90').click();
    await viewer.getByText('GLB exported.', { exact: true }).waitFor();
    const glb = await fs.readFile(file);
    assert.equal(glb.toString('ascii', 0, 4), 'glTF');
    assert.equal(glb.readUInt32LE(4), 2);
    assert.equal(glb.readUInt32LE(8), glb.length);
    const manifest = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
    assert(Object.hasOwn(manifest.meshes[0].primitives[0].attributes, 'COLOR_0'));
    assert.deepEqual(await fs.readdir(meshDirectory), ['painted.glb']);
    console.log('Verified native painted GLB commits a valid file with vertex colours.');
  } finally { await fs.rm(meshDirectory, { recursive: true, force: true }); }

  assert.equal(applied.paint.layers.length, 2);
  assert.equal(applied.paint.active, 1);
  assert.equal(applied.paint.layers[1].name, 'Verdigris bronze');
  assert.deepEqual(applied.paint.layers[0], original.paint.layers[0]);
  assert(applied.bytes.subarray(0, original.bytes.length).equals(original.bytes), 'Locked paint changed.');
  const layer = applied.bytes.subarray(original.bytes.length);
  const colours = new Set(), finishes = new Set();
  let painted = 0;
  for (let offset = 0; offset < layer.length; offset += 4) {
    const value = layer.readFloatLE(offset);
    assert(value >= 0 && value <= 1, 'Invalid colour, alpha or finish.');
  }
  for (let i = 0; i < applied.vertices; i++) {
    if (!layer.readFloatLE(i * 16 + 12)) continue;
    painted++;
    colours.add(layer.toString('hex', i * 16, i * 16 + 12));
    const finish = applied.vertices * 16 + i * 12;
    finishes.add(layer.toString('hex', finish, finish + 12));
  }
  assert.equal(painted, applied.vertices, 'The full-model coat left unpainted points.');
  assert(colours.size > 1 && finishes.size > 1, 'A flat coat replaced the surface shading.');

  await openPaintControl(viewer, '#undo90');
  await viewer.locator('#undo90').click();
  assert.equal((await readPaintProject(viewer, app)).hash, original.hash, 'Undo did not restore the original paint.');
  await viewer.locator('#redo90').click();
  assert.equal((await readPaintProject(viewer, app)).hash, applied.hash, 'Redo did not restore the applied paint.');
  await viewer.locator('#undo90').click();
  await viewer.locator('#orbitProjectInput').setInputFiles({
    name: 'Paint Studio.orbit', mimeType: 'application/octet-stream', buffer: applied.buffer,
  });
  await viewer.locator('#orbitProjectStatus').filter({ hasText: 'Project opened.' }).waitFor({ state: 'attached' });
  assert.equal((await readPaintProject(viewer, app)).hash, applied.hash, 'Project reopened with different paint.');
  console.log(`Paint Studio coloured ${painted}/${applied.vertices} vertices with ${colours.size} colours and ${finishes.size} finishes. Verified preview, cancel, locked base, undo, redo and .orbit round trip by hash.`);
}

// Two identically shaped quads with different OBJ labels. The six triangle
// corners in each group let us verify both identity and selection isolation.
async function exercisePartPaint(viewer, app) {
  const tagged = Buffer.from([
    'v -3 -1 0', 'v -1 -1 0', 'v -1 1 0', 'v -3 1 0',
    'v 1 -1 0', 'v 3 -1 0', 'v 3 1 0', 'v 1 1 0',
    'g Sword', 'f 1 2 3 4', 'g Cloak', 'f 5 6 7 8', '',
  ].join('\n'));
  await viewer.locator('#input').setInputFiles({
    name: 'Tagged parts.obj', mimeType: 'text/plain', buffer: tagged,
  });
  await viewer.locator('#fileName').filter({ hasText: 'Tagged parts.obj' }).waitFor();
  await viewer.getByRole('tab', { name: 'Paint', exact: true }).click();
  await openPaintControl(viewer, '#partScan12');
  const original = await readPaintProject(viewer, app);
  assert.equal(original.vertices, 12);
  const list = viewer.locator('#partList12');
  const status = viewer.locator('#partStatus12');
  const preview = async () => {
    await viewer.locator('#partCompare12:enabled').waitFor();
    await status.filter({ hasText: 'Preview' }).waitFor();
  };
  const scan = async () => {
    await viewer.locator('#partScan12').click();
    await preview();
    const keys = await list.locator('option[data-source="obj"]').evaluateAll(options =>
      options.map(option => [option.dataset.key, Number(option.dataset.count)]).sort());
    assert.deepEqual(keys, [['cloth', 6], ['weapon', 6]], 'Named OBJ groups were lost or misclassified.');
  };
  await scan();
  assert.equal((await readPaintProject(viewer, app)).hash, original.hash, 'Part preview modified saved paint.');
  await viewer.locator('#partCancel12').click();
  assert.equal((await readPaintProject(viewer, app)).hash, original.hash, 'Part cancellation modified paint.');
  await scan();
  const sword = await list.locator('option[data-key="weapon"]').getAttribute('value');
  await list.selectOption(sword);
  await preview();
  assert(await viewer.locator('#partOnly12').isChecked(), 'Picking one part should limit the new layer.');
  await viewer.locator('#partMaterial12').selectOption('gold');
  await preview();
  await viewer.locator('#partApply12').click();
  await status.filter({ hasText: 'Applied' }).waitFor();
  const painted = await readPaintProject(viewer, app);
  assert.equal(painted.paint.layers.length, original.paint.layers.length + 1);
  assert(painted.bytes.subarray(0, original.bytes.length).equals(original.bytes), 'Part edit altered underlying paint.');
  const layer = painted.bytes.subarray(original.bytes.length);
  for (let i = 0; i < painted.vertices; i++) {
    const colour = i * 16;
    assert.equal(layer.readFloatLE(colour + 12), i < 6 ? 1 : 0, 'Wrong part coverage at corner ' + i);
    if (i >= 6) continue;
    const finish = painted.vertices * 16 + i * 12;
    const metal = layer.readFloatLE(finish), rough = layer.readFloatLE(finish + 4);
    assert(metal >= 0.75 && metal <= 1 && rough >= 0.19 && rough <= 0.46, 'Gold finish missing.');
    assert(layer.readFloatLE(colour) > layer.readFloatLE(colour + 8), 'Expected warm gold RGB.');
  }
  await openPaintControl(viewer, '#undo90');
  await viewer.locator('#undo90').click();
  assert.equal((await readPaintProject(viewer, app)).hash, original.hash, 'Part undo changed paint.');
  await openPaintControl(viewer, '#partScan12');
  await scan();
  await list.selectOption(sword);
  await preview();
  assert.equal(await viewer.locator('#partMaterial12').inputValue(), 'auto', 'Undone recipe leaked into a new preview.');
  await viewer.locator('#partCancel12').click();
  await openPaintControl(viewer, '#redo90');
  await viewer.locator('#redo90').click();
  assert.equal((await readPaintProject(viewer, app)).hash, painted.hash, 'Part redo changed paint.');
  await viewer.locator('#undo90').click();
  await viewer.locator('#orbitProjectInput').setInputFiles({
    name: 'Tagged parts.orbit', mimeType: 'application/octet-stream', buffer: painted.buffer,
  });
  await viewer.locator('#orbitProjectStatus').filter({ hasText: 'Project opened.' }).waitFor({ state: 'attached' });
  assert.equal((await readPaintProject(viewer, app)).hash, painted.hash, 'Reopened part paint differed.');
  await viewer.getByRole('tab', { name: 'Paint', exact: true }).click();
  await openPaintControl(viewer, '#partScan12');
  await scan();
  await list.selectOption(sword);
  await preview();
  assert.equal(await viewer.locator('#partMaterial12').inputValue(), 'gold', 'Reopened recipe was lost.');
  await viewer.locator('#partCancel12').click();
  console.log('Verified two OBJ labels, 6/6 sword corners in gold, 0/6 cloak corners painted and exact project hashes after cancel, undo, redo and reopening.');
}

async function exerciseSceneSwitch(viewer) {
  await viewer.evaluate(() => {
    const scene = document.getElementById('env122');
    for (const name of ['Forest', 'Studio', 'Forest', 'Studio']) {
      scene.value = name;
      scene.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
  await viewer.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.equal(await viewer.locator('#env122').inputValue(), 'Studio');
  assert.equal(await viewer.locator('#envStatus122').textContent(), '');
  assert.equal(await viewer.locator('#envStatus122').getAttribute('data-scene-assets'), '0');
  console.log('Rapid scene switches left Studio active and cleared the previous scenery.');
}

async function abortRecoveryWrite(viewer) {
  await viewer.evaluate(() => new Promise((resolve, reject) => {
    const open = indexedDB.open('orbit-projects', 1);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const database = open.result;
      const transaction = database.transaction('recovery', 'readwrite');
      transaction.onabort = () => { database.close(); resolve(); };
      transaction.oncomplete = () => { database.close(); reject(Error('Expected the recovery write to abort.')); };
      const write = transaction.objectStore('recovery').put(new Blob(['partial file']), 'latest');
      write.onsuccess = () => transaction.abort();
    };
  }));
}

async function exerciseOverlap(viewer) {
  await selectStudio(viewer);
  const fixture = {name:'Overlap primary.obj', mimeType:'text/plain', buffer:creatureFixture()};
  await viewer.locator('#input').setInputFiles(fixture);
  await viewer.locator('#fileName').filter({hasText:'Overlap primary.obj'}).waitFor();
  await viewer.locator('#compareFile72').setInputFiles({...fixture,name:'Overlap reference.obj'});
  const panel = viewer.locator('#overlapPanel');
  await panel.getByRole('checkbox', {name:'Show heatmap'}).check();
  const status = panel.getByRole('status');
  await status.filter({hasText:'100.0% of face samples'}).waitFor({timeout:12000});
  await panel.locator('#overlapX').fill('50');
  await status.filter({hasText:/^0.0% of face samples/}).waitFor({timeout:12000});
  await panel.getByRole('button', {name:'Reset offsets'}).click();
  await status.filter({hasText:'100.0% of face samples'}).waitFor({timeout:12000});
  await panel.getByRole('checkbox', {name:'Show heatmap'}).uncheck();
  console.log('Verified overlap worker, matching surfaces, offset and reset.');
}

async function runCandidateUpgrade(root) {
  const targetVersion = require('../package.json').version;
  const baselineVersion = '0.36.79';
  const baseline = path.resolve('release-baseline');
  const dist = path.resolve('dist');
  const firstInstaller = path.join(baseline, `Orbit-Setup-${baselineVersion}.exe`);
  const candidateName = `Orbit-Setup-${targetVersion}.exe`;
  const installDir = path.join(root, 'installed');
  const requests = [];
  const server = http.createServer(async (request, response) => {
    const [, scenario, filename] = new URL(request.url, 'http://localhost').pathname.split('/');
    const entry = { scenario, filename, status: 404, bytes: 0 };
    requests.push(entry);
    try {
      const oldBlockmap = filename === path.basename(firstInstaller) + '.blockmap';
      if (!oldBlockmap && !['latest.yml', candidateName, candidateName + '.blockmap'].includes(filename)) {
        response.writeHead(entry.status).end();
        return;
      }
      const file = path.join(oldBlockmap ? baseline : dist, filename);
      const { size } = await fs.stat(file);
      const range = request.headers.range;
      const match = /^bytes=(\d+)-(\d+)$/.exec(range ?? '');
      const start = match ? Number(match[1]) : 0;
      const end = match ? Number(match[2]) : size - 1;
      if (range && (!match || start > end || end >= size || scenario === 'fallback')) {
        entry.status = 416;
        response.writeHead(entry.status, { 'Content-Range': `bytes */${size}` }).end();
        return;
      }

      entry.status = range ? 206 : 200;
      const headers = { 'Content-Length': end - start + 1, 'Accept-Ranges': 'bytes' };
      if (range) headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
      response.writeHead(entry.status, headers);
      if (request.method === 'HEAD') {
        response.end();
        return;
      }
      const stream = require('node:fs').createReadStream(file, { start, end });
      stream.on('data', chunk => { entry.bytes += chunk.length; });
      stream.on('error', error => response.destroy(error));
      response.on('close', () => stream.destroy());
      stream.pipe(response);
    } catch {
      response.writeHead(entry.status).end();
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  async function verifyDownload(scenario, terrainValue) {
    const cacheName = `orbit-ci-updater-${scenario}`;
    const cache = path.join(process.env.LOCALAPPDATA, cacheName);
    await fs.mkdir(cache, { recursive: true });
    // A prior successful updater install leaves this installer in the cache.
    await fs.copyFile(firstInstaller, path.join(cache, 'installer.exe'));
    await exercisePublishedUpgrade(installDir, firstInstaller, targetVersion, {
      url: `http://127.0.0.1:${server.address().port}/${scenario}/`, cacheName,
    }, terrainValue);
    spawnSync('taskkill.exe', ['/IM', 'Orbit.exe', '/T', '/F'], { stdio: 'ignore' });

    const downloads = requests.filter(entry => entry.scenario === scenario);
    for (const blockmap of [path.basename(firstInstaller), candidateName]) {
      assert(downloads.some(entry => entry.filename === blockmap + '.blockmap' && entry.bytes > 0),
        `${scenario}: missing ${blockmap}.blockmap download`);
    }
    const installer = downloads.filter(entry => entry.filename === candidateName);
    const size = (await fs.stat(path.join(dist, candidateName))).size;
    if (scenario === 'differential') {
      const bytes = installer.reduce((sum, entry) => sum + entry.bytes, 0);
      assert(installer.length && installer.every(entry => entry.status === 206));
      assert(bytes > 0 && bytes < size, `Differential download transferred ${bytes} of ${size} bytes`);
      console.log(`Differential installer downloaded ${bytes} of ${size} bytes.`);
    } else {
      assert(installer.some(entry => entry.status === 416), 'The range request was not exercised.');
      assert(installer.some(entry => entry.status === 200 && entry.bytes === size), 'The full installer was not downloaded.');
      console.log(`Range failure fell back to the full ${size}-byte installer.`);
    }
  }

  async function verifyRecovery(viewer, terrainValue) {
    await viewer.locator('#settings9').click();
    await viewer.getByRole('button', { name: 'Restore last session', exact: true }).click();
    await viewer.getByText('Recover across update.obj', { exact: true }).waitFor();
    await viewer.getByText('Project opened.', { exact: true }).waitFor();
    assert.equal(await viewer.locator('#terrain122').inputValue(), terrainValue);
    await viewer.locator('dialog[open]').getByRole('button', { name: 'Close', exact: true }).click();
    console.log('Verified that the pre-restart recovery copy survives the Windows update.');
  }

  try {
    await verifyDownload('differential', '3.6');
    const differentialApp = await electron.launch({
      executablePath: path.join(installDir, 'Orbit.exe'),
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    });
    try {
      await verifyRuntime(differentialApp);
      const viewer = await differentialApp.firstWindow();
      await viewer.waitForURL('**/renderer/index.html');
      await viewer.getByText('No model loaded', { exact: true }).waitFor();
      assert.deepEqual(await viewer.evaluate(() => ({
        recovery: typeof globalThis.orbitRecoveryBridge?.register,
        collection: typeof globalThis.orbitCollection?.state,
        textures: typeof globalThis.orbitEmbeddedAssets?.readTexture,
        require: typeof globalThis.require,
      })), { recovery: 'function', collection: 'function', textures: 'function', require: 'undefined' });
      console.log('Verified sandboxed packaged preload bridges after the runtime upgrade.');
      const { x, y } = await viewer.evaluate(() => {
        const canvas = document.querySelector('#stage canvas[data-engine]');
        if (!canvas) throw Error('Forest viewport is unavailable.');
        const rect = canvas.getBoundingClientRect();
        const ground = document.getElementById('ground');
        ground.checked = false;
        ground.dispatchEvent(new Event('change', { bubbles: true }));
        const scene = document.getElementById('env122');
        scene.value = 'Forest';
        scene.dispatchEvent(new Event('change', { bubbles: true }));
        return { x: rect.x + rect.width * .72, y: rect.y + rect.height * .48 };
      });
      const scenery = viewer.locator('#envStatus122');
      try {
        await viewer.locator('#envStatus122[data-first-frame-ms]').waitFor({ state: 'attached', timeout: 90000 });
        const firstFrameMs = Number(await scenery.getAttribute('data-first-frame-ms'));
        const previewMeshes = Number(await scenery.getAttribute('data-preview-meshes'));
        const deferred=Number(await scenery.getAttribute('data-pending-forest-props'));
        console.log('Forest props remaining at the first camera check:',deferred);
        assert(previewMeshes > 0 && previewMeshes <= 72, 'Forest preview exceeded its mesh budget.');
        await viewer.mouse.move(x, y);
        const distance = Number(await scenery.getAttribute('data-camera-distance'));
        const zoomStarted = Date.now();
        await viewer.mouse.wheel(0, -180);
        await viewer.waitForFunction(previous => {
          const current = Number(document.getElementById('envStatus122').dataset.cameraDistance);
          return Number.isFinite(current) && Math.abs(current - previous) > .02;
        }, distance, { timeout: 30000 });
        const zoomMs = Date.now() - zoomStarted;
        const azimuth = Number(await scenery.getAttribute('data-camera-azimuth'));
        const orbitStarted = Date.now();
        await viewer.mouse.down({ button: 'middle' });
        try { await viewer.mouse.move(x + 55, y, { steps: 4 }); }
        finally { await viewer.mouse.up({ button: 'middle' }); }
        await viewer.waitForFunction(previous => {
          const current = Number(document.getElementById('envStatus122').dataset.cameraAzimuth);
          return Number.isFinite(current) && Math.abs(current - previous) > .02;
        }, azimuth, { timeout: 30000 });
        const orbitMs = Date.now() - orbitStarted;
        const cameraTiming = await scenery.evaluate(status => ({
          zoom: status.dataset.zoomFrameMs,
          orbit: status.dataset.orbitFrameMs,
        }));
        assert(cameraTiming.zoom !== undefined && cameraTiming.orbit !== undefined, 'Missing rendered camera timings.');
        console.log('Forest first frame %s ms with %s preview meshes. Input-to-frame zoom %s ms, orbit %s ms. Driver round trips %s/%s ms.',
          firstFrameMs, previewMeshes, cameraTiming.zoom, cameraTiming.orbit, zoomMs, orbitMs);
        await scenery.filter({ hasText: 'Forest · Ready' }).waitFor({ state: 'attached', timeout: 90000 });
        await viewer.locator('#envStatus122[data-preview-quality="full"]').waitFor({ state: 'attached', timeout: 30000 });
      } catch (error) {
        console.error('Forest cold-load diagnostics:', await scenery.evaluate(status => ({
          text: status.textContent, title: status.title, ...status.dataset,
        })));
        throw error;
      }
      assert.equal(await scenery.getAttribute('data-load-phase'), 'ready');
      assert.equal(await scenery.getAttribute('data-pending-forest-props'), '0');
      assert(Number(await scenery.getAttribute('data-scene-assets')) > 0);
      console.log('Verified cold Forest load with ground disabled, texture stage took %s ms.', await scenery.getAttribute('data-texture-ms'));
      await selectStudio(viewer);
      await verifyRecovery(viewer, '3.6');
    } finally {
      await differentialApp.close();
    }
    await verifyDownload('fallback', '3.4');
    const executable = path.join(installDir, 'Orbit.exe');
    const stl = path.join(root, 'Orbit model.stl');
    const obj = path.join(root, 'Orbit second.obj');
    await fs.writeFile(stl, 'solid triangle\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 10 0 0\nvertex 0 10 0\nendloop\nendfacet\nendsolid triangle\n');
    await fs.writeFile(obj, 'v 0 0 0\nv 10 0 0\nv 0 10 0\nf 1 2 3\n');
    const project = path.join(root, 'Orbit saved scene.orbit');
    const projectModel = await fs.readFile(obj);
    const projectHeader = Buffer.from(JSON.stringify({
      version: 1, name: 'Project scene model.obj', modelBytes: projectModel.length, vertices: 3,
      scene: { fields: { env122: 'Studio', terrain122: '3.6' } }, rig: null, paint: null,
    }));
    const headerSize = Buffer.alloc(4);
    headerSize.writeUInt32LE(projectHeader.length);
    await fs.writeFile(project, Buffer.concat([Buffer.from('ORBITP1\n'), headerSize, projectHeader, projectModel]));
    const projectAssociation = execFileSync('reg.exe', ['query',
      'HKCU\\Software\\Classes\\Orbit.Desktop.Project\\shell\\open\\command', '/ve'], { encoding: 'utf8' });
    assert(projectAssociation.includes(`"${executable}" "%1"`));
    const projectCapability = execFileSync('reg.exe', ['query',
      'HKCU\\Software\\Orbit Desktop\\Capabilities\\FileAssociations', '/v', '.orbit'], { encoding: 'utf8' });
    assert(projectCapability.includes('Orbit.Desktop.Project'));
    async function verifyProject(viewer) {
      await viewer.getByText('Project scene model.obj', { exact: true }).waitFor();
      await viewer.waitForFunction(() => document.getElementById('terrain122').value === '3.6');
    }
    const association = execFileSync('reg.exe', ['query',
      'HKCU\\Software\\Classes\\Orbit.Desktop.Model\\shell\\open\\command', '/ve'], { encoding: 'utf8' });
    assert(association.includes(`"${executable}" "%1"`));
    const app = await electron.launch({
      executablePath: executable,
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', stl],
    });
    try {
      const viewer = await app.firstWindow();
      await viewer.waitForURL('**/renderer/index.html');
      await viewer.getByText('Orbit model.stl', { exact: true }).waitFor();
      await verifyRecovery(viewer, '3.4');
      const parsing = viewer.waitForEvent('worker', { timeout: 30000 });
      const subsequent = spawn(executable, [obj], { stdio: 'ignore' });
      const exited = once(subsequent, 'exit', { signal: AbortSignal.timeout(10000) });
      assert.match((await parsing).url(), /^blob:/);
      await viewer.getByText('Orbit second.obj', { exact: true }).waitFor();
      assert.equal((await exited)[0], 0);
      console.log('Verified the Windows open command and file activation on cold and warm launches.');
      const warmProject = spawn(executable, [project], { stdio: 'ignore' });
      const warmExit = once(warmProject, 'exit', { signal: AbortSignal.timeout(10000) });
      await verifyProject(viewer);
      assert.equal((await warmExit)[0], 0);
      await viewer.locator('#input').setInputFiles(obj);
      await viewer.getByText('Orbit second.obj', { exact: true }).waitFor();

      await viewer.getByRole('button', { name: 'Close Orbit', exact: true }).waitFor();
      assert.equal(await viewer.getByRole('button', { name: 'Exit', exact: true }).count(), 0);
      await viewer.getByRole('button', { name: 'Maximise window' }).click();
      await viewer.getByRole('button', { name: 'Restore window' }).click();
      await viewer.locator('#settings9').click();
      await viewer.getByRole('button', { name: 'Check for updates' }).waitFor();
      await viewer.locator('header small').filter({ hasText: targetVersion }).waitFor();
      const themes = viewer.getByRole('combobox', { name: /Theme/ });
      assert.equal(await themes.locator('option').count(), 6);
      await themes.selectOption('forest');
      const quality = viewer.getByRole('combobox', { name: 'Scene quality', exact: true });
      assert.equal(await quality.inputValue(), 'standard');
      await quality.selectOption('performance');
      assert.equal(await viewer.evaluate(() => localStorage.getItem('orbit-scene-quality')), 'performance');
      await quality.selectOption('cinematic');
      assert.equal(await viewer.evaluate(() => localStorage.getItem('orbit-scene-quality')), 'cinematic');
      assert.equal(await viewer.locator('#volume13,#contact13,#assetDetail15,#effectsDetail15').count(), 0);
      assert.equal(await viewer.locator('#review17').count(), 1);
      await quality.selectOption('standard');
      assert.equal(await viewer.locator('html').getAttribute('data-orbit-theme'), 'forest');
      await viewer.getByRole('button', { name: 'Choose Windows file defaults' }).waitFor();
      console.log('Verified integrated window controls and theme and update settings.');
      await quality.selectOption('performance');
      await viewer.locator('dialog[open]').getByRole('button', { name: 'Close', exact: true }).click();
      viewer.on('pageerror', error => console.error('Orbit renderer:', error.message));
      await viewer.locator('#env122').evaluate(select => {
        select.value = 'Forest';
        select.dispatchEvent(new Event('change', { bubbles: true }));
      });
      const sceneStatus = viewer.locator('#envStatus122');
      try {
        await sceneStatus.filter({ hasText: 'Forest · Ready' }).waitFor({ state: 'attached', timeout: 90000 });
      } catch (error) {
        console.error('Forest scene status:', await sceneStatus.textContent());
        throw error;
      }
      const assetSizes = await viewer.evaluate(async () => {
        const forest = JSON.parse(await window.orbitEmbeddedAssets.readTexture('envAsset-Forest'));
        const index = JSON.parse(document.getElementById('wood13').textContent);
        const fire = JSON.parse(await window.orbitEmbeddedAssets.readTexture('scenery-fire'));
        const wood = JSON.parse(window.orbitEmbeddedAssets.read('scenery-brown_planks_04'));
        if (!index.includes('brown_planks_04') || !wood.diff || !fire.diff) {
          throw Error('The scene asset index or individual textures are missing.');
        }
        const caustic = document.getElementById('caustics197');
        if (document.getElementById('asset24-caustic')) throw Error('Obsolete caustic atlas still mounted');
        const photo = document.querySelector('script[data-native21][id$="_Diffuse"]').id;
        const texture = new Image();
        texture.src = forest.diff;
        await texture.decode();
        const widths = [];
        for (const [suffix,size] of [['-1024',1024],['-2048',2048],['',4096]]) {
          const photoTexture = new Image();
          photoTexture.src = new URL('assets/'+photo+suffix+'.webp',location.href).href;
          await photoTexture.decode();
          if (photoTexture.naturalHeight !== size) throw Error('Incorrect scene photo height');
          widths.push(photoTexture.naturalWidth);
        }
        return {
          forest: texture.naturalWidth, wood: index.length,
          caustic: caustic.type, widths,
        };
      });
      assert(assetSizes.forest > 0 && assetSizes.wood > 0 && assetSizes.caustic === 'range');
      assert.deepEqual(assetSizes.widths,[1024,2048,4096]);
      console.log('Verified lazy asset delivery, decoded scene textures and loaded the Forest environment.');
      const sceneryErrors = [];
      viewer.on('pageerror', error => sceneryErrors.push(error.message));
      for (const scene of ['Reef', 'Abyss', 'Kelp', 'Lava', 'Ice', 'Tavern', 'Town', 'Road', 'Ruins', 'Sahara', 'Wastes']) {
        console.log('Checking scene ' + scene);
        const sceneryStats = await viewer.evaluate(name => {
          const select = document.getElementById('env122');
          if (![...select.options].some(option => option.value === name)) throw Error('Missing scene ' + name);
          select.value = name;
          select.dispatchEvent(new Event('change', { bubbles: true }));
          const status = document.getElementById('envStatus122');
          return { assets: Number(status.dataset.sceneAssets), grass: Number(status.dataset.grassTriangles) };
        }, scene);
        assert(sceneryStats.assets > 0, `No visible scenery meshes for ${scene}`);
        if (scene === 'Road') {
          assert(sceneryStats.grass > 0 && sceneryStats.grass < 50000,
            `Unexpected Road grass budget: ${sceneryStats.grass} triangles`);
          console.log(`Verified Road grass in Performance mode: ${sceneryStats.grass} triangles.`);
        }
        assert.deepEqual(sceneryErrors, [], 'Renderer error while loading ' + scene);
      }
      const packagedScenery = await viewer.evaluate(() => [
        'orbit-basalt', 'orbit-brain', 'orbit-crate', 'orbit-desert', 'orbit-kelp',
        'orbit-moss', 'orbit-seagrass', 'orbit-staghorn', 'orbit-stool', 'orbit-table',
      ].every(id => {
        const asset = JSON.parse(window.orbitEmbeddedAssets.read(id));
        return asset.models.length && asset.diff.startsWith('data:image/webp;base64,');
      }));
      assert(packagedScenery, 'Scene model package was incomplete.');
      console.log('Switched through the refreshed scenes and verified their packaged geometry.');
      // Exercise the actual installed renderer on a lightweight scene. Some
      // Windows runners expose 8-bit output only, so validate both paths.
      await viewer.evaluate(() => {
        const change = (id, value) => {
          const el = document.getElementById(id);
          el.value = value;
          el.dispatchEvent(new Event('change', { bubbles: true }));
        };
        change('env122', 'Sky');
        change('orbitSceneQuality', 'cinematic');
      });
      await viewer.waitForFunction(() =>
        /^cinematic-(hdr|sdr)$/.test(document.getElementById('envStatus122').dataset.renderProfile),
        null, { timeout: 60000 });
      assert.deepEqual(sceneryErrors, [], 'Renderer error when enabling Cinematic.');
      console.log('Verified installed Cinematic scene profile:', await sceneStatus.getAttribute('data-render-profile'));
      const detailCheck = await viewer.evaluate(async () => {
        const maps = ['bark','forest','stone','wood','grass','snow','coast','red','basalt','mud','path','sand'];
        for (const name of maps) {
          const image = new Image();
          image.src = new URL('assets/tile15_'+name+'_Diffuse.jpg',location.href).href;
          await image.decode();
          if (image.naturalWidth !== 1024 || image.naturalHeight !== 1024)
            throw Error('Unexpected packaged map resolution for ' + name);
        }
        return [document.getElementById('rain172').max,document.getElementById('heat172').max];
      });
      assert.deepEqual(detailCheck, ['1.4','0.7']);
      console.log('Verified installed textures for 12 materials and reduced rain and heat limits.');
      await viewer.locator('#orbitSceneQuality').evaluate(el => {
        el.value = 'performance';
        el.dispatchEvent(new Event('change', { bubbles: true }));
      });
      await selectStudio(viewer);
      await viewer.evaluate(() => {
        const terrain = document.getElementById('terrain122');
        terrain.value = '3.2';
        terrain.dispatchEvent(new Event('input', { bubbles: true }));
      });
      const hasRecovery = () => viewer.evaluate(() => new Promise(resolve => {
        const request = indexedDB.open('orbit-projects', 1);
        request.onerror = () => resolve(false);
        request.onsuccess = () => {
          const database = request.result;
          const transaction = database.transaction('recovery', 'readonly');
          const item = transaction.objectStore('recovery').get('latest');
          transaction.oncomplete = async () => {
            database.close();
            const project = item.result;
            if (!project) return resolve(false);
            try {
              const header = new DataView(await project.slice(8, 12).arrayBuffer());
              const manifest = JSON.parse(await project.slice(12, 12 + header.getUint32(0, true)).text());
              resolve(manifest.name === 'Orbit second.obj' && manifest.scene.fields.terrain122 === '3.2');
            } catch {
              resolve(false);
            }
          };
        };
      }));
      let recovered = false;
      for (let attempt = 0; attempt < 65 && !recovered; attempt++) {
        recovered = await hasRecovery();
        if (!recovered) await sleep(400);
      }
      assert(recovered, 'The project recovery copy did not finish saving.');
      await abortRecoveryWrite(viewer);
      assert(await hasRecovery(), 'An interrupted write replaced the last good recovery copy.');
      await viewer.reload({ waitUntil: 'domcontentloaded' });
      await viewer.locator('#settings9').click();
      await viewer.getByRole('button', { name: 'Restore last session', exact: true }).click();
      await viewer.getByText('Project opened.', { exact: true }).waitFor({ timeout: 90000 });
      await viewer.getByText('Orbit second.obj', { exact: true }).waitFor();
      assert.equal(await viewer.locator('#terrain122').inputValue(), '3.2');
      console.log('Verified local project recovery restores the model and scene after reopening the viewer.');
      await viewer.locator('dialog[open]').getByRole('button', { name: 'Close', exact: true }).click();
      await exerciseCollection(app, viewer, root);
      await exerciseEditing(viewer, app);
      await exerciseFailedImports(viewer);
      await exerciseNativeSave(app, viewer);
      await exerciseInvalidRigProject(viewer, app);
      await exercisePaintStudio(viewer, app);
      await exercisePartPaint(viewer, app);
      await exerciseSceneSwitch(viewer);
      await exerciseOverlap(viewer);
      await exerciseCinemaExport(app, viewer);

    } finally {
      await app.close().catch(() => {});
    }
    const safeApp = await electron.launch({ executablePath: executable, args: ['--orbit-safe-graphics'] });
    try {
      const safeViewer = await safeApp.firstWindow();
      await safeViewer.waitForURL('**/renderer/index.html');
      await safeViewer.locator('#settings9').click();
      await safeViewer.getByRole('button', { name: 'Restart with normal graphics', exact: true }).waitFor();
      assert.equal(await safeViewer.locator('#orbitSceneQuality').inputValue(), 'performance');
      assert(await safeViewer.locator('#orbitSceneQuality').isDisabled());
      assert(await safeViewer.evaluate(() => window.orbitGraphics.safe === true));
      await safeViewer.evaluate(() => {
        const gl = document.querySelector('#stage canvas')?.getContext('webgl2');
        if (!gl || gl.isContextLost()) throw Error('Safe graphics context is unavailable.');
        const extension = gl.getExtension('WEBGL_lose_context');
        if (!extension) throw Error('Context loss simulation is unavailable.');
        window.__orbitTestContextLoss = extension;
        extension.loseContext();
      });
      await safeViewer.getByText('Graphics were interrupted. Wait for recovery or restart in safe mode.', { exact: true }).last().waitFor({ state: 'attached', timeout: 30000 });
      await safeViewer.evaluate(() => window.__orbitTestContextLoss.restoreContext());
      await safeViewer.getByText('Graphics restored. Check your work before continuing.', { exact: true }).waitFor({ timeout: 30000 });
      await safeViewer.locator('dialog[open]').getByRole('button', { name: 'Close', exact: true }).click();
      await safeViewer.locator('#input').setInputFiles({ name: 'Safe mode.obj', mimeType: 'text/plain', buffer: creatureFixture() });
      await safeViewer.locator('#fileName').filter({ hasText: 'Safe mode.obj' }).waitFor();
      console.log('Verified packaged software graphics mode, forced context loss and restoration, and a subsequent model import.');
    } finally { await safeApp.close().catch(() => {}); }
    const projectApp = await electron.launch({
      executablePath: executable,
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', project],
      env: { ...process.env, TEMP: path.join(process.env.LOCALAPPDATA, 'Temp'), TMP: path.join(process.env.LOCALAPPDATA, 'Temp') },
    });
    try {
      const viewer = await projectApp.firstWindow();
      await viewer.waitForURL('**/renderer/index.html');
      await verifyProject(viewer);
      console.log('Verified Windows project association and cold and warm .orbit opening.');
      const profile = await projectApp.evaluate(({ app }) => app.getPath('userData'));
      const collectionFile = path.join(profile, 'collection-folders.json');
      const validCollection = JSON.parse(await fs.readFile(collectionFile + '.bak', 'utf8'));
      assert.equal(validCollection.pins.length, 1);
      const damaged = Buffer.from('{"last":');
      await fs.writeFile(collectionFile, damaged);
      await viewer.getByRole('tab', { name: 'Collection', exact: true }).click();
      await viewer.locator('#collectionStatus').filter({ hasText: 'Collection settings recovered from a backup.' }).waitFor();
      assert.equal(await viewer.getByRole('combobox', { name: 'Pinned folders' }).locator('option').count(), 2);
      assert.deepEqual(JSON.parse(await fs.readFile(collectionFile, 'utf8')), validCollection);
      const archived = (await fs.readdir(profile)).find(name => name.startsWith('collection-folders.json.damaged-'));
      assert(archived);
      assert.deepEqual(await fs.readFile(path.join(profile, archived)), damaged);
      await viewer.locator('#viewerTab').click();
      await viewer.locator('#collectionView').waitFor({ state: 'hidden' });
      assert.equal(await viewer.locator('#viewerTab').getAttribute('aria-selected'), 'true');
      console.log('Verified installed Collection recovered the latest pins and preserved the damaged file.');
      // Deliberately terminate the installed viewer renderer on the disposable
      // runner after committing a fresh recovery project to IndexedDB.
      await viewer.evaluate(() => {
        const terrain = document.getElementById('terrain122');
        terrain.value = '3.7';
        terrain.dispatchEvent(new Event('input', { bubbles: true }));
      });
      const readCheckpoint = page => page.evaluate(() => new Promise(resolve => {
        const request = indexedDB.open('orbit-projects', 1);
        request.onerror = () => resolve(null);
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction('recovery', 'readonly');
          const item = tx.objectStore('recovery').get('latest');
          tx.oncomplete = async () => {
            db.close();
            try {
              const blob = item.result;
              const view = new DataView(await blob.slice(8, 12).arrayBuffer());
              const manifest = JSON.parse(await blob.slice(12, 12 + view.getUint32(0, true)).text());
              resolve({ name: manifest.name, terrain: manifest.scene.fields.terrain122, size: blob.size });
            } catch { resolve(null); }
          };
          tx.onabort = () => { db.close(); resolve(null); };
        };
      }));
      let checkpoint;
      for (let attempt = 0; attempt < 90; attempt++) {
        checkpoint = await readCheckpoint(viewer);
        if (checkpoint?.name === 'Project scene model.obj' && checkpoint?.terrain === '3.7') break;
        await sleep(500);
      }
      assert(checkpoint?.name === 'Project scene model.obj' && checkpoint?.terrain === '3.7', 'Fresh checkpoint did not commit.');
      console.log('Committed pre-crash checkpoint:', checkpoint);
      const fallbackWindow = projectApp.waitForEvent('window', { timeout: 30000 });
      await projectApp.evaluate(({ BrowserWindow }) => {
        const main = BrowserWindow.getAllWindows().find(window => window.webContents.getURL().endsWith('/renderer/index.html'));
        if (!main) throw Error('Viewer was not found for the crash test.');
        main.webContents.forcefullyCrashRenderer();
      });
      const fallback = await fallbackWindow;
      await fallback.waitForURL('**/launcher.html');
      await fallback.getByText('The Orbit viewer stopped unexpectedly.', { exact: false }).waitFor();
      await fallback.getByRole('button', { name: 'Copy diagnostics', exact: true }).click();
      await fallback.getByText('Diagnostics copied.', { exact: true }).waitFor();
      const report = await projectApp.evaluate(({ clipboard }) => clipboard.readText());
      const logs = report.trimEnd().split('\n').slice(1).map(JSON.parse);
      assert(logs.some(entry => entry.event === 'renderer-gone' && entry.window === 'viewer' && ['killed', 'crashed'].includes(entry.reason)));
      assert(!report.includes('Project scene model.obj') && !report.includes(project), 'Project data leaked into copied diagnostics.');
      const reopenedWindow = projectApp.waitForEvent('window', { timeout: 30000 });
      await fallback.getByRole('button', { name: 'Reopen Orbit', exact: true }).click();
      const reopened = await reopenedWindow;
      await reopened.waitForURL('**/renderer/index.html');
      await reopened.locator('#settings9').click();
      const preserved = await readCheckpoint(reopened);
      console.log('Stored checkpoint after crash:', preserved);
      assert.deepEqual(preserved, checkpoint, 'The committed checkpoint changed after the crash.');
      await reopened.getByRole('button', { name: 'Restore last session', exact: true }).click();
      await reopened.getByText('Project opened.', { exact: true }).waitFor({ timeout: 60000 });
      // Verify the actual restored project via its normal serializer, not
      // a possibly hidden or responsive model-name label under Settings.
      const restored = await readSavedProject(reopened, projectApp);
      console.log('Restored checkpoint manifest:', { name: restored.manifest.name, terrain: restored.manifest.scene.fields.terrain122 });
      assert.equal(restored.manifest.name, 'Project scene model.obj');
      assert.equal(restored.manifest.scene.fields.terrain122, '3.7');
      assert.deepEqual(restored.buffer.subarray(restored.headerEnd, restored.headerEnd + restored.manifest.modelBytes), projectModel);
      assert.equal(await reopened.locator('#terrain122').inputValue(), '3.7');
      await reopened.getByRole('button', { name: 'Copy diagnostics', exact: true }).click();
      await reopened.getByText('Diagnostics copied.', { exact: true }).waitFor();
      console.log('Verified injected renderer crash, fallback diagnostics, explicit reopen and preserved recovery project.');
      const recoveryDir = path.join(profile, 'recovery-installers');
      await fs.mkdir(recoveryDir, { recursive: true });
      await fs.copyFile(firstInstaller, path.join(recoveryDir, path.basename(firstInstaller)));
      await reopened.getByRole('button', { name: 'Prepare Orbit ' + baselineVersion, exact: true }).click();
      await reopened.getByText('Orbit ' + baselineVersion + ' recovery installer is verified and ready.', { exact: true }).waitFor({ timeout: 60000 });
      // Native confirmation is accepted only by this disposable runner. The
      // installer itself is the unmodified, independently verified release.
      await projectApp.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 1 }); });
      const previousPid = projectApp.process().pid;
      const exited = once(projectApp.process(), 'exit', { signal: AbortSignal.timeout(60000) });
      await reopened.getByRole('button', { name: 'Install verified recovery', exact: true }).click();
      await exited;
      try {
        await waitForRelaunch(executable, previousPid, baselineVersion);
      } catch (error) {
        console.error('Recovery target directory:', await fs.readdir(installDir).catch(() => ['missing']));
        console.error('Recovery target resources:', await fs.readdir(path.join(installDir, 'resources')).catch(() => ['missing']));
        console.error('Recovery registry:', spawnSync('reg.exe', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall', '/s', '/f', 'Orbit', '/d'], { encoding: 'utf8' }).stdout);
        throw error;
      }
      console.log('Verified actual cached rollback to Orbit ' + baselineVersion + ' in the registered custom path.');
      spawnSync('taskkill.exe', ['/IM', 'Orbit.exe', '/T', '/F'], { stdio: 'ignore' });
      const restoredApp = await electron.launch({
        executablePath: executable, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
      });
      try {
        const oldViewer = await restoredApp.firstWindow();
        await oldViewer.waitForURL('**/renderer/index.html');
        await oldViewer.locator('#settings9').click();
        await oldViewer.getByRole('button', { name: 'Restore last session', exact: true }).click();
        await oldViewer.getByText('Project opened.', { exact: true }).waitFor({ timeout: 60000 });
        const oldProject = await readSavedProject(oldViewer, restoredApp);
        assert.equal(oldProject.manifest.name, 'Project scene model.obj');
        assert.equal(oldProject.manifest.scene.fields.terrain122, '3.7');
        assert.deepEqual(oldProject.buffer.subarray(oldProject.headerEnd, oldProject.headerEnd + oldProject.manifest.modelBytes), projectModel);
        assert.deepEqual(JSON.parse(await fs.readFile(collectionFile, 'utf8')), validCollection);
        console.log('Verified project bytes, scene settings and collection pins survive actual rollback.');
      } finally { await restoredApp.close().catch(() => {}); }

    } finally {
      await projectApp.close().catch(() => {});
    }
  } finally {
    server.closeAllConnections();
    server.close();
    spawnSync('taskkill.exe', ['/IM', 'Orbit.exe', '/T', '/F'], { stdio: 'ignore' });
  }
}

async function run() {
  assert.equal(process.platform, 'win32');
  assert.equal(process.env.GITHUB_ACTIONS, 'true', 'Run the install test on a disposable GitHub Actions runner.');
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-upgrade-'));
  if (process.argv.includes('--candidate')) {
    const candidateRoot = await fs.mkdtemp(path.join(process.env.RUNNER_TEMP, 'orbit-candidate-'));
    await runCandidateUpgrade(candidateRoot);
    return;
  }
  if (process.argv.includes('--published')) {
    try {
      await runPublishedUpgrade(root);
    } finally {
      spawnSync('taskkill.exe', ['/IM', 'Orbit.exe', '/T', '/F'], { stdio: 'ignore' });
    }
    return;
  }
  const installDir = path.join(root, 'installed');
  const manifestPath = path.resolve('package.json');
  const originalManifest = await fs.readFile(manifestPath);
  const newBuild = path.join(root, '0.0.2');
  const server = http.createServer(async (request, response) => {
    const filename = path.basename(new URL(request.url, 'http://localhost').pathname);
    try {
      const content = await fs.readFile(path.join(newBuild, filename));
      response.writeHead(200, { 'Content-Length': content.length });
      response.end(request.method === 'HEAD' ? undefined : content);
    } catch {
      response.writeHead(404).end();
    }
  });

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    execFileSync(process.execPath, ['scripts/prepare-renderer.cjs', '--smoke-test'], { stdio: 'inherit' });
    // Exercise the actual installer and updater without needing release assets or credentials.
    // The local feed serves the full installer when differential downloads are unavailable.
    const manifest = JSON.parse(originalManifest);
    manifest.build.publish = { provider: 'generic', url: `http://127.0.0.1:${server.address().port}/` };
    for (const version of ['0.0.1', '0.0.2']) {
      manifest.version = version;
      manifest.build.directories = { ...manifest.build.directories, output: path.join(root, version) };
      await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2));
      execFileSync(process.execPath, [require.resolve('electron-builder/out/cli/cli.js'), '--win', 'nsis', '--publish', 'never'], {
        stdio: 'inherit',
        env: { ...process.env, CSC_IDENTITY_AUTO_DISCOVERY: 'false' },
      });
    }

    const firstInstaller = path.join(root, '0.0.1', 'Orbit-Setup-0.0.1.exe');
    await exerciseUpgrade(installDir, firstInstaller, '0.0.2', 'Orbit update test');
  } finally {
    server.close();
    await fs.writeFile(manifestPath, originalManifest);
    spawnSync('taskkill.exe', ['/IM', 'Orbit.exe', '/T', '/F'], { stdio: 'ignore' });
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
