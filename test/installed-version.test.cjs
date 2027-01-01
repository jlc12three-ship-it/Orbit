const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const asar = require('@electron/asar');
const { test } = require('node:test');
const { installedVersion } = require('../scripts/installed-version.cjs');

test('in-place installed archive changes are checked with a fresh index', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-version-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const resources = path.join(directory, 'resources'), source = path.join(directory, 'source');
  await fs.mkdir(resources); await fs.mkdir(source);
  const archive = path.join(resources, 'app.asar'), executable = path.join(directory, 'Orbit.exe');
  async function packageVersion(version, filler) {
    await fs.writeFile(path.join(source, 'aaa.txt'), 'x'.repeat(filler));
    await fs.writeFile(path.join(source, 'package.json'), JSON.stringify({ version }));
    const next = archive + '.next';
    await asar.createPackage(source, next);
    await fs.rename(next, archive);
  }
  await packageVersion('0.36.79', 10);
  assert.equal(installedVersion(executable), '0.36.79');
  await packageVersion('0.36.80', 2000);
  assert.throws(() => JSON.parse(asar.extractFile(archive, 'package.json')));
  assert.equal(installedVersion(executable), '0.36.80');
  await packageVersion('0.36.79', 10);
  assert.equal(installedVersion(executable), '0.36.79');
});
