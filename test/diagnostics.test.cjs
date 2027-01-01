'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createDiagnostics } = require('../diagnostics.cjs');

const metadata = { version: '0.36.79', electron: '45.8.3', chrome: '156.0.0.0', node: '24.24.0', platform: 'win32', arch: 'x64', installed: true };
function setup(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-diagnostics-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
}
const entries = diagnostics => diagnostics.report().trimEnd().split('\n').slice(1).map(JSON.parse);
test('logs app and runtime versions, update status and lifecycle events locally', t => {
  const directory = setup(t);
  const log = createDiagnostics(directory, metadata);
  assert.equal(log.previousUnclean, false);
  assert(log.record('renderer-gone', { window: 'viewer', reason: 'crashed', exitCode: 9 }));
  assert(log.record('child-process-gone', { type: 'GPU', reason: 'oom', exitCode: 1 }));
  assert(log.record('update-state', { status: 'checking' }));
  log.end(); log.end();
  assert.equal(log.record('update-state', { status: 'ready' }), false);
  const output = entries(log);
  assert.equal(output[0].electron, '45.8.3');
  assert.equal(output[0].installed, true);
  assert.equal(output[1].window, 'viewer');
  assert.equal(output[2].type, 'GPU');
  assert.equal(output[3].status, 'checking');
  assert.equal(output.filter(x => x.event === 'session-end').length, 1);
  assert.equal(createDiagnostics(directory, metadata).previousUnclean, false);
});
test('detects an interrupted session without modifying any project data', t => {
  const directory = setup(t);
  let log = createDiagnostics(directory, metadata);
  log.record('window-ready', { window: 'viewer' });
  log = createDiagnostics(directory, metadata);
  assert.equal(log.previousUnclean, true);
  assert.equal(entries(log).at(-1).previousUnclean, true);
});
test('rotates bounded log files and keeps recent events', t => {
  const directory = setup(t);
  const log = createDiagnostics(directory, metadata, { maxBytes: 512, backups: 2 });
  for (let i = 0; i < 50; i++) assert(log.record('renderer-gone', { window: 'viewer', reason: 'crashed', exitCode: i }));
  const names = fs.readdirSync(directory);
  assert.equal(names.length, 3);
  for (const name of names) assert(fs.statSync(path.join(directory, name)).size <= 512);
  const output = entries(log);
  assert(output.length > 3 && output.length < 50);
  assert.equal(output.at(-1).exitCode, 49);
});
test('rejects unknown events, avoids personal data, and sanitizes exported old log entries', t => {
  const directory = setup(t);
  const log = createDiagnostics(directory, { ...metadata, email: 'test@example.com' });
  assert.equal(log.record('arbitrary', { path: 'secret' }), false);
  log.record('model-read-failed', { code: 'ENOENT', kind: 'project', path: 'C:/private/secret.orbit', message: 'token=secret' });
  log.record('renderer-gone', { reason: 'C:/private', exitCode: 2, window: 'viewer' });
  const first = entries(log)[0];
  fs.appendFileSync(path.join(directory, 'orbit.jsonl'), JSON.stringify({ ...first, email: 'test@example.com', arbitrary: 'secret' }) + '\n' + 'not json\n');
  const report = log.report();
  assert(!/private|secret|example\.com|not json/.test(report));
  assert.equal(entries(log)[1].code, 'ENOENT');
});
test('storage failure never prevents startup, update, or shutdown', t => {
  const directory = setup(t);
  const blocked = path.join(directory, 'blocked');
  fs.writeFileSync(blocked, 'not a directory');
  const log = createDiagnostics(blocked, metadata);
  assert.equal(log.record('update-state', { status: 'checking' }), false);
  assert.doesNotThrow(() => log.end());
  assert.throws(() => log.ensureDirectory());
});
test('bounded report tolerates an oversized or torn pre-existing record', t => {
  const directory = setup(t);
  const log = createDiagnostics(directory, metadata, { maxBytes: 512, backups: 1 });
  fs.appendFileSync(path.join(directory, 'orbit.jsonl'), 'sensitive junk'.repeat(3000) + '\n');
  log.record('window-ready', { window: 'viewer' });
  assert(!log.report().includes('sensitive junk'));
  assert.equal(entries(log).at(-1).event, 'window-ready');
});
