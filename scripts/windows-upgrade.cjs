// Run only on a disposable Windows CI runner.
const assert = require('node:assert/strict');
const { spawnSync, execFileSync } = require('node:child_process');
const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: sleep } = require('node:timers/promises');
const { _electron: electron } = require('playwright-core');

async function waitForRelaunch(executable, previousPid) {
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
        if (JSON.parse(manifest).version === '0.0.2') return;
      } catch {
        // The installer can still be replacing the archive.
      }
    }
    await sleep(1000);
  }
  throw new Error('Orbit 0.0.2 did not relaunch after the update.');
}

async function run() {
  assert.equal(process.platform, 'win32');
  assert.equal(process.env.GITHUB_ACTIONS, 'true', 'Run the install test on a disposable GitHub Actions runner.');
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-upgrade-'));
  const installDir = path.join(root, 'installed');
  const executable = path.join(installDir, 'Orbit.exe');
  const manifestPath = path.resolve('package.json');
  const originalManifest = await fs.readFile(manifestPath);
  const newBuild = path.join(root, '0.0.2');
  let app;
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
    const installation = spawnSync(firstInstaller, ['/S', `/D=${installDir}`], { stdio: 'inherit', timeout: 120000 });
    assert.equal(installation.status, 0, installation.error?.message);
    await fs.access(executable);
    app = await electron.launch({ executablePath: executable });
    const viewer = await app.firstWindow();
    await viewer.waitForURL('**/renderer/index.html');
    assert.match(await viewer.title(), /Orbit update test/);
    const [options] = await Promise.all([
      app.waitForEvent('window'),
      app.evaluate(({ Menu }) => Menu.getApplicationMenu().items[0].submenu.items[0].click()),
    ]);
    await options.waitForURL('**/launcher.html');
    await options.getByText('Orbit 0.0.2 is available.').waitFor();
    await options.getByRole('button', { name: 'Download update' }).click();
    await options.getByText(/Orbit 0.0.2 is ready/).waitFor({ timeout: 120000 });
    const previousPid = app.process().pid;
    const exited = new Promise(resolve => app.process().once('exit', resolve));
    await options.getByRole('button', { name: 'Restart and install' }).click();
    await exited;
    await waitForRelaunch(executable, previousPid);
    console.log('Verified installed Orbit 0.0.1 downloaded, installed and relaunched as 0.0.2.');
  } finally {
    server.close();
    await fs.writeFile(manifestPath, originalManifest);
    if (app) await app.close().catch(() => {});
    spawnSync('taskkill.exe', ['/IM', 'Orbit.exe', '/T', '/F'], { stdio: 'ignore' });
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
