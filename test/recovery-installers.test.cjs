const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { EventEmitter } = require('node:events');
const { test } = require('node:test');
const { createRecoveryInstallers, previousRelease, readRepairRelease, downloadVerifiedInstaller, startRecoveryInstaller } = require('../recovery-installers.cjs');

const version = '0.36.81';
const bytes = Buffer.from('verified installer fixture for release testing');
const digest = crypto.createHash('sha256').update(bytes).digest('hex');
const descriptor = { version: '0.36.80', size: bytes.length, algorithm: 'sha256', digest };
const urlFor = v => 'https://github.com/jlc12three-ship-it/Orbit/releases/download/v' + v + '/Orbit-Setup-' + v + '.exe';
const release = v => ({ tag_name: 'v' + v, draft: false, prerelease: false, assets: [{
  name: 'Orbit-Setup-' + v + '.exe', state: 'uploaded', browser_download_url: urlFor(v),
  digest: 'sha256:' + digest, size: bytes.length,
}] });
const response = (data = bytes) => new Response(data, { status: 200, headers: { 'Content-Length': String(data.length) } });

async function setup(t, options = {}) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-rollback-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const calls = [], states = [];
  const recovery = createRecoveryInstallers({
    supported: true, directory, version, previous: descriptor,
    fetcher: async (url, init) => { calls.push(url); assert.equal(init.redirect, 'manual'); return response(); },
    launch: async file => { calls.push('launch:' + path.basename(file)); assert.deepEqual(await fs.readFile(file), bytes); },
    confirm: async (mode, target) => { calls.push('confirm:' + mode + ':' + target); return true; },
    onChange: state => states.push(state),
    ...options,
  });
  return { recovery, directory, calls, states, file: path.join(directory, 'Orbit-Setup-' + descriptor.version + '.exe') };
}

test('production rollback is pinned to the independently verified previous release', () => {
  assert.equal(previousRelease.version, '0.36.80');
  assert.equal(previousRelease.size, 397456699);
  assert.equal(previousRelease.digest, '5a7bd6a360feb1c4df93af0c2e50930d0fc71e37d8a0b59e59d641d8ca23372c');
});

test('rollback downloads only the pinned installer and requires confirmation before launch', async t => {
  const { recovery, calls, states, file } = await setup(t);
  assert(recovery.getState().canRollback);
  assert(!recovery.active());
  await recovery.install();
  assert.equal((await recovery.prepare('rollback')).status, 'ready');
  assert(recovery.active());
  assert.deepEqual(await fs.readFile(file), bytes);
  assert(states.some(s => /100%/.test(s.message)));
  await recovery.install();
  assert.equal(recovery.getState().status, 'installing');
  assert.deepEqual(calls, [urlFor(descriptor.version), 'confirm:rollback:' + descriptor.version, 'launch:' + path.basename(file)]);
});

test('cached prior installer supports offline rollback without requesting network access', async t => {
  const { recovery, file, calls } = await setup(t, { fetcher: async () => { assert.fail('network called'); } });
  await fs.writeFile(file, bytes);
  assert.equal((await recovery.prepare('rollback')).status, 'ready');
  await recovery.install();
  assert.equal(calls.length, 2);
  assert.match(calls[1], /^launch:/);
});

test('modified ready recovery file is rejected before launch', async t => {
  const { recovery, file, calls } = await setup(t);
  await recovery.prepare('rollback');
  await fs.writeFile(file, Buffer.alloc(bytes.length, 0));
  assert.equal((await recovery.install()).status, 'failed');
  assert(!calls.some(call => call.startsWith('launch:')));
  await recovery.prepare('rollback');
  assert.deepEqual(await fs.readFile(file), bytes);
  assert.equal((await recovery.install()).status, 'installing');
});

test('cancelled confirmation leaves verified cache ready without installing', async t => {
  const { recovery, calls, file } = await setup(t, { confirm: async () => false });
  await recovery.prepare('rollback');
  assert.equal((await recovery.install()).status, 'ready');
  assert(!calls.some(call => call.startsWith('launch:')));
  assert.equal(recovery.cancel().status, 'idle');
  assert.deepEqual(await fs.readFile(file), bytes);
});

test('repair requires the exact running released tag and asset checksum from GitHub', async t => {
  const requests = [];
  const { recovery, calls } = await setup(t, {
    fetcher: async (url, init) => {
      requests.push(url);
      if (url.startsWith('https://api.github.com/')) {
        assert.equal(init.redirect, 'error');
        return Response.json(release(version));
      }
      return response();
    }
  });
  await recovery.prepare('repair');
  assert.equal(recovery.getState().status, 'ready');
  await recovery.install();
  assert.deepEqual(requests, ['https://api.github.com/repos/jlc12three-ship-it/Orbit/releases/tags/v' + version, urlFor(version)]);
  assert.deepEqual(calls, ['confirm:repair:' + version, 'launch:Orbit-Setup-' + version + '.exe']);
});

test('untrusted, malformed or draft repair metadata fails closed', async () => {
  const valid = release(version);
  for (const invalid of [
    { ...valid, tag_name: 'v0.36.88' }, { ...valid, draft: true }, { ...valid, prerelease: true },
    { ...valid, assets: [] },
    { ...valid, assets: [{ ...valid.assets[0], digest: 'sha256:' + 'x'.repeat(64) }] },
    { ...valid, assets: [{ ...valid.assets[0], browser_download_url: 'https://example.invalid/setup.exe' }] },
    { ...valid, assets: [valid.assets[0], valid.assets[0]] },
  ]) {
    await assert.rejects(readRepairRelease(version, async () => Response.json(invalid)), /verified|Invalid/);
  }
});

test('recovery downloader rejects unapproved redirect, truncated data and checksum failure without leaving temp files', async t => {
  const { file, directory } = await setup(t);
  for (const fetcher of [
    async () => new Response(null, { status: 302, headers: { Location: 'https://example.invalid/setup.exe' } }),
    async () => response(bytes.subarray(0, 5)),
    async () => new Response(Buffer.alloc(bytes.length)),
    async () => new Response(Buffer.alloc(bytes.length + 1)),
  ]) {
    await assert.rejects(downloadVerifiedInstaller(file, descriptor, { fetcher }), /location|size|checksum/);
    assert.deepEqual(await fs.readdir(directory), []);
  }
  let count = 0;
  await downloadVerifiedInstaller(file, descriptor, { fetcher: async () => {
    if (count++ === 0) return new Response(null, { status: 302, headers: { Location: 'https://release-assets.githubusercontent.com/fixture' } });
    return response();
  } });
  assert.equal(count, 2);
  assert.deepEqual(await fs.readFile(file), bytes);
});

test('download cancellation leaves no executable or partial file and allows retry', async t => {
  let requested;
  const { recovery, directory } = await setup(t, {
    fetcher: async (_url, { signal }) => {
      requested = true;
      return new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
    },
  });
  const task = recovery.prepare('rollback');
  while (!requested) await new Promise(resolve => setImmediate(resolve));
  assert.equal(recovery.cancel().status, 'cancelling');
  assert.equal((await task).status, 'idle');
  assert.deepEqual(await fs.readdir(directory), []);
});

test('development copies and an equal or newer previous version cannot roll back', async t => {
  const { recovery } = await setup(t, { supported: false });
  assert.equal((await recovery.prepare('rollback')).status, 'unsupported');
  assert(!recovery.active());
  const same = await setup(t, { version: descriptor.version });
  assert(!same.recovery.getState().canRollback);
  await assert.rejects(same.recovery.prepare('rollback'), /unavailable/);
});

test('installer launcher waits for spawn and uses only expected NSIS arguments', async () => {
  const calls = [];
  const spawnProcess = (file, args, options) => {
    calls.push({ file, args, options });
    const child = new EventEmitter();
    child.unref = () => calls.push('unref');
    queueMicrotask(() => child.emit('spawn'));
    return child;
  };
  await startRecoveryInstaller('installer.exe', { spawnProcess });
  assert.deepEqual(calls[0].args, ['--updated','/S','--force-run']);
  assert.equal(calls[0].options.shell, false);
  assert.equal(calls[1], 'unref');
});

test('installer launch errors are reported; elevation is only attempted for permissions errors', async () => {
  const calls = [];
  const spawnProcess = (file, args) => {
    const child = new EventEmitter();
    calls.push([file, args]);
    child.unref = () => {};
    queueMicrotask(() => file === 'installer.exe'
      ? child.emit('error', Object.assign(Error('denied'), { code: 'EACCES' }))
      : child.emit('spawn'));
    return child;
  };
  await assert.rejects(startRecoveryInstaller('installer.exe', { spawnProcess }), /denied/);
  calls.length = 0;
  await startRecoveryInstaller('installer.exe', { elevatePath: 'elevate.exe', spawnProcess });
  assert.equal(calls[1][0], 'elevate.exe');
  assert.deepEqual(calls[1][1], ['installer.exe','--updated','/S','--force-run']);
});

test('cross-volume recovery uses a temporary folder on the registered installation drive', async () => {
  const calls = [];
  const spawnProcess = (file, args, options) => {
    calls.push({ file, args, options });
    const child = new EventEmitter();
    child.unref = () => {};
    queueMicrotask(() => child.emit('spawn'));
    return child;
  };
  await startRecoveryInstaller('installer.exe', {
    spawnProcess, platform: 'win32', installDir: 'D:\\Apps\\Orbit',
    environment: { TEMP: 'C:\\Temp', TMP: 'C:\\Temp' },
    makeTemp: async prefix => {
      assert.equal(prefix, 'D:\\Apps\\.orbit-recovery-');
      return prefix + 'abcdef';
    }
  });
  assert.equal(calls[0].options.env.TEMP, 'D:\\Apps\\.orbit-recovery-abcdef');
  assert.equal(calls[0].options.env.TMP, calls[0].options.env.TEMP);
  assert.equal(calls[0].options.cwd, process.cwd());
  assert.deepEqual(calls[0].args, ['--updated', '/S', '--force-run']);
});
test('cross-volume recovery does not start an installer if safe staging is unavailable', async () => {
  await assert.rejects(startRecoveryInstaller('installer.exe', {
    platform: 'win32', installDir: 'D:\\Apps\\Orbit',
    environment: { TEMP: 'C:\\Temp' },
    makeTemp: async () => { throw Error('permission'); },
    spawnProcess: () => assert.fail('installer started'),
  }), /temporary folder/);
});
