// Run only on a disposable Windows CI runner.
const assert = require('node:assert/strict');
const { spawnSync, execFileSync } = require('node:child_process');
const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { setTimeout: sleep } = require('node:timers/promises');
const { once } = require('node:events');
const { _electron: electron } = require('playwright-core');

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
        const { extractFile } = require('@electron/asar');
        const manifest = extractFile(path.join(path.dirname(executable), 'resources', 'app.asar'), 'package.json');
        if (JSON.parse(manifest).version === targetVersion) return;
      } catch {
        // The installer can still be replacing the archive.
      }
    }
    await sleep(1000);
  }
  throw new Error(`Orbit ${targetVersion} did not relaunch after the update.`);
}

async function exerciseUpgrade(installDir, firstInstaller, targetVersion, viewerTitle) {
  const executable = path.join(installDir, 'Orbit.exe');
  let app;
  try {
    console.log('Installing the older Orbit version.');
    const installation = spawnSync(firstInstaller, ['/S', `/D=${installDir}`], { stdio: 'inherit', timeout: 120000 });
    assert.equal(installation.status, 0, installation.error?.message);
    await fs.access(executable);
    console.log('Starting the installed Orbit app.');
    app = await electron.launch({ executablePath: executable, timeout: 60000 });
    app.process().stdout?.on('data', data => process.stdout.write(data));
    app.process().stderr?.on('data', data => process.stderr.write(data));
    const viewer = await app.firstWindow();
    await viewer.waitForURL('**/renderer/index.html');
    assert((await viewer.title()).includes(viewerTitle));
    const [options] = await Promise.all([
      app.waitForEvent('window'),
      app.evaluate(({ Menu }) => Menu.getApplicationMenu().items[0].submenu.items[0].click()),
    ]);
    await options.waitForURL('**/launcher.html');
    await options.getByText(`Orbit ${targetVersion} is available.`, { exact: true }).waitFor();
    console.log(`Orbit found version ${targetVersion} in the update feed.`);
    await options.getByRole('button', { name: 'Download update' }).click();
    await options.getByText(`Orbit ${targetVersion} is ready.`, { exact: false }).waitFor({ timeout: 120000 });
    const previousPid = app.process().pid;
    console.log('The installer downloaded. Restarting Orbit to install it.');
    const exitTimeout = AbortSignal.timeout(60000);
    const exited = once(app.process(), 'exit', { signal: exitTimeout });
    await options.getByRole('button', { name: 'Restart and install' }).click();
    await exited.catch(async error => {
      const status = await options.locator('#update-status').textContent({ timeout: 2000 }).catch(() => 'Unavailable');
      throw new Error(`Orbit did not exit for the update. Desktop options reported: ${status}`, { cause: error });
    });
    await waitForRelaunch(executable, previousPid, targetVersion);
    console.log(`Installed Orbit downloaded the update, installed it and relaunched as ${targetVersion}.`);
  } finally {
    if (app) await app.close().catch(() => {});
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
  await exerciseUpgrade(path.join(root, 'installed'), firstInstaller, targetVersion, 'Orbit');
}

async function run() {
  assert.equal(process.platform, 'win32');
  assert.equal(process.env.GITHUB_ACTIONS, 'true', 'Run the install test on a disposable GitHub Actions runner.');
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-upgrade-'));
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
