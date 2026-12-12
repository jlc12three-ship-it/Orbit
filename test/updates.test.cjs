const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { test } = require('node:test');
const { createUpdates } = require('../updates.cjs');

function setup(supported = true) {
  const updater = new EventEmitter();
  const calls = [];
  const states = [];
  updater.checkForUpdates = async () => {
    calls.push('check');
    return { isUpdateAvailable: true, updateInfo: { version: '0.36.2' } };
  };
  updater.downloadUpdate = async () => {
    calls.push('download');
    updater.emit('download-progress', { percent: 53.2 });
    updater.emit('download-progress', { percent: 53.8 });
    updater.emit('download-progress', { percent: NaN });
  };
  updater.quitAndInstall = () => calls.push('install');
  const updates = createUpdates(updater, { supported, version: '0.36.1', onChange: state => states.push(state) });
  return { updater, updates, calls, states };
}

test('checks, downloads and installs only at the appropriate stages', async () => {
  const { updater, updates, calls, states } = setup();
  assert.equal(updater.autoInstallOnAppQuit, false);
  await updates.download();
  updates.install();
  await Promise.all([updates.check(), updates.check()]);
  assert.equal(updates.getState().status, 'available');
  await Promise.all([updates.download(), updates.download()]);
  assert.equal(states.filter(state => state.message.includes('53%')).length, 1);
  assert(states.every(state => !state.message.includes('NaN')));
  assert.equal(updates.getState().status, 'ready');
  updates.install();
  updates.install();
  assert.deepEqual(calls, ['check', 'download', 'install']);
});

test('handles current releases and allows a failed download to be retried', async () => {
  const { updater, updates } = setup();
  const check = updater.checkForUpdates;
  updater.checkForUpdates = async () => ({ isUpdateAvailable: false, updateInfo: { version: '0.36.1' } });
  assert.equal((await updates.check()).status, 'current');
  updater.checkForUpdates = check;
  await updates.check();
  const download = updater.downloadUpdate;
  updater.downloadUpdate = async () => { throw new Error('Offline'); };
  assert.equal((await updates.download()).status, 'available');
  assert.match(updates.getState().message, /Offline/);
  updater.downloadUpdate = download;
  await updates.download();
  updater.quitAndInstall = () => updater.emit('error', new Error('Installer blocked'));
  assert.equal(updates.install().status, 'ready');
  assert.match(updates.getState().message, /Installer blocked/);
});

test('portable and development copies do not contact the update feed', async () => {
  const { updates, calls } = setup(false);
  assert.equal((await updates.check()).status, 'unsupported');
  await updates.download();
  updates.install();
  assert.deepEqual(calls, []);
});
