const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { EventEmitter } = require('node:events');
const { mkdtempSync, writeFileSync, existsSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { createUpdates, candidateFrom } = require('../updates.cjs');

const payload = Buffer.from('fake Orbit installer fixture');
const hash = createHash('sha512').update(payload).digest('base64');
const name = 'Orbit-Setup-0.36.2.exe';
const manifest = { version: '0.36.2', path: name, sha512: hash, files: [{ url: name, sha512: hash, size: payload.length }] };
function setup(t, supported = true) {
  const directory = mkdtempSync(path.join(tmpdir(), 'orbit-updater-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const file = path.join(directory, name);
  const updater = new EventEmitter();
  const calls = [];
  const states = [];
  const token = { cancel() { this.cancelled = true; } };
  updater.checkForUpdates = async () => {
    calls.push('check');
    return { isUpdateAvailable: true, updateInfo: manifest, cancellationToken: token };
  };
  updater.downloadUpdate = async givenToken => {
    assert.equal(givenToken, token);
    calls.push('download');
    updater.emit('download-progress', { percent: 53.2 });
    updater.emit('download-progress', { percent: 53.8 });
    updater.emit('download-progress', { percent: NaN });
    writeFileSync(file, payload);
    updater.installerPath = file;
    return [file];
  };
  updater.quitAndInstall = () => calls.push('install');
  const updates = createUpdates(updater, { supported, version: '0.36.1', onChange: state => states.push(state) });
  return { updater, updates, calls, states, file, token };
}

test('checks, downloads, verifies and installs only at the appropriate stages', async t => {
  const { updater, updates, calls, states } = setup(t);
  assert.equal(updater.autoInstallOnAppQuit, false);
  assert.equal(updater.disableWebInstaller, true);
  await updates.download();
  await updates.install();
  await Promise.all([updates.check(), updates.check()]);
  assert.equal(updates.getState().status, 'available');
  await Promise.all([updates.download(), updates.download()]);
  assert.equal(states.filter(state => state.message.includes('53%')).length, 1);
  assert(states.every(state => !state.message.includes('NaN')));
  assert.equal(updates.getState().status, 'ready');
  await Promise.all([updates.install(), updates.install()]);
  assert(states.some(state => state.status === 'verifying'));
  assert.deepEqual(calls, ['check', 'download', 'install']);
});

test('handles current releases and allows failed downloads or installers to be retried', async t => {
  const { updater, updates } = setup(t);
  const check = updater.checkForUpdates;
  updater.checkForUpdates = async () => ({ isUpdateAvailable: false, updateInfo: { version: '0.36.1' } });
  assert.equal((await updates.check()).status, 'current');
  updater.checkForUpdates = check;
  await updates.check();
  const download = updater.downloadUpdate;
  updater.downloadUpdate = async () => { throw new Error('Offline'); };
  assert.equal((await updates.download()).status, 'available');
  assert.match(updates.getState().message, /Download failed/);
  updater.downloadUpdate = download;
  await updates.download();
  updater.quitAndInstall = () => updater.emit('error', new Error('Installer blocked'));
  assert.equal((await updates.install()).status, 'ready');
  assert.match(updates.getState().message, /Could not start the installer/);
});

test('portable and development copies do not contact the update feed', async t => {
  const { updates, calls } = setup(t, false);
  assert.equal((await updates.check()).status, 'unsupported');
  await updates.download();
  await updates.install();
  assert.deepEqual(calls, []);
});

test('modified cached installer is rejected before launch and can be downloaded again', async t => {
  const { updates, calls, file } = setup(t);
  await updates.check();
  await updates.download();
  writeFileSync(file, Buffer.alloc(payload.length, 1));
  assert.equal((await updates.install()).status, 'available');
  assert.match(updates.getState().message, /verification failed/);
  assert.equal(existsSync(file), false);
  assert(!calls.includes('install'));
  await updates.download();
  assert.equal((await updates.install()).status, 'installing');
  assert.deepEqual(calls, ['check','download','download','install']);
});

test('missing installer and changed updater path never launch', async t => {
  const { updater, updates, file, calls } = setup(t);
  await updates.check();
  await updates.download();
  rmSync(file);
  assert.equal((await updates.install()).status, 'available');
  await updates.download();
  updater.installerPath = file + '.different';
  assert.equal((await updates.install()).status, 'available');
  assert(!calls.includes('install'));
});

test('cancel settles the download before allowing a fresh check', async t => {
  const { updater, updates, token, calls } = setup(t);
  await updates.check();
  let finish;
  updater.downloadUpdate = () => new Promise(resolve => { finish = resolve; });
  const task = updates.download();
  assert.equal(updates.cancel().status, 'cancelling');
  assert(token.cancelled);
  assert.equal((await updates.check()).status, 'cancelling');
  finish([]);
  assert.equal((await task).status, 'check-failed');
  await updates.check();
  assert.deepEqual(calls, ['check','check']);
});

test('unexpected feed metadata cannot be accepted as an update', async t => {
  const { updater, updates } = setup(t);
  for (const invalid of [
    { ...manifest, version: '0.36.2-beta' },
    { ...manifest, files: [] },
    { ...manifest, path: '../malware.exe' },
    { ...manifest, sha512: 'bad' },
    { ...manifest, files: [{ ...manifest.files[0], size: -1 }] },
    { ...manifest, files: [{ ...manifest.files[0], url: 'http://example.invalid/install.exe' }] },
  ]) {
    assert.throws(() => candidateFrom(invalid), /Invalid|manifest/);
    updater.checkForUpdates = async () => ({ isUpdateAvailable: true, updateInfo: invalid });
    assert.equal((await updates.check()).status, 'check-failed');
  }
});
