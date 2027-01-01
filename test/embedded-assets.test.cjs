const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const { setImmediate: waitImmediate } = require('node:timers/promises');

test('the scene asset IPC sends the complete file as its first and only reply', async () => {
  const handlers = new Map();
  const contents = '{"diff":"data:image/webp;base64,example"}';
  let startup;
  let viewer;
  const windows = [], notes = [], order = [];
  class Window {
    constructor() {
      viewer = this;
      windows.push(this);
      order.push('create');
      this.events = new Map();
      this.webContents = { setWindowOpenHandler() {}, on: (name, fn) => this.events.set(name, fn), isDestroyed: () => this.destroyed, isCrashed: () => Boolean(this.crashed), send() {} };
    }
    async loadFile(file) { this.file = file; }
    isDestroyed() { return Boolean(this.destroyed); }
    focus() {}
    destroy() { this.destroyed = true; order.push('destroy'); this.closed?.(); }
    close() { this.destroy(); }
    on() {}
    once(name, callback) { if (name === 'closed') this.closed = callback; }
  }

  const electron = {
    app: {
      getVersion: () => '0.36.5',
      getPath: () => 'fake',
      requestSingleInstanceLock: () => true,
      whenReady: () => ({ then: callback => { startup = callback; return { catch() {} }; } }),
      on() {},
    },
    BrowserWindow: Window,
    Menu: { setApplicationMenu() {} },
    screen: {
      getCursorScreenPoint() {},
      getDisplayNearestPoint: () => ({ workAreaSize: { width: 1920, height: 1080 } }),
    },
    ipcMain: { on: (channel, handler) => handlers.set(channel, handler), handle: (channel, handler) => handlers.set(channel, handler) },
  };

  const main = path.join(__dirname, '..', 'main.cjs');
  vm.runInNewContext('(function () {\n' + fs.readFileSync(main, 'utf8') + '\n})()', {
    __dirname: path.dirname(main),
    process: { ...process, on() {}, cwd: process.cwd }, console, setImmediate,
    require(id) {
      switch (id) {
        case 'electron': return electron;
        case 'electron-updater': return { autoUpdater: {} };
        case './diagnostics.cjs': return { createDiagnostics: () => ({ record: (event, details) => notes.push({ event, details }), end() {} }) };
        case './updates.cjs': return { createUpdates: () => ({ check() {}, getState: () => ({ status: 'current' }) }) };
        case './file-read.cjs': return require('../file-read.cjs');
        case './desktop-save.cjs': return require('../desktop-save.cjs');
        case './recovery-installers.cjs': return require('../recovery-installers.cjs');
        case 'node:fs/promises': return { async readFile(file, encoding) {
          assert.equal(file, path.join(path.dirname(main), 'renderer', 'assets', 'envAsset-Forest.txt'));
          assert.equal(encoding, 'utf8');
          return contents;
        } };
        case 'node:fs': return { existsSync: () => true, readFileSync(file) {
          assert.equal(file, path.join(path.dirname(main), 'renderer', 'assets', 'envAsset-Forest.txt'));
          return contents;
        } };
        default: return require(id);
      }
    },
  });

  await startup();
  const load = handlers.get('orbit-embedded-asset');
  const replies = [];
  const event = {
    sender: viewer.webContents, senderFrame: { parent: null },
    set returnValue(value) { replies.push(value); },
  };
  load(event, 'envAsset-Forest');
  assert.deepEqual(replies, [contents]);
  replies.length = 0;
  load(event, '../invalid');
  assert.deepEqual(replies, ['']);
  const loadTexture = handlers.get('orbit-scene-texture');
  assert.equal(await loadTexture(event, 'envAsset-Forest'), contents);
  await assert.rejects(loadTexture(event, 'ph-../../file'), /Invalid Orbit scene texture/);
  await assert.rejects(loadTexture({ sender: {}, senderFrame: { parent: null } }, 'envAsset-Forest'), /Invalid Orbit scene texture/);

  const graphics = handlers.get('orbit-report-graphics');
  await assert.rejects(async () => graphics({ sender: {}, senderFrame: { parent: null } }, 'context-lost'), /Invalid graphics/);
  await assert.rejects(async () => graphics(event, 'private graphics data'), /Invalid graphics/);
  graphics(event, 'context-lost');
  assert(notes.some(note => note.event === 'graphics-state' && note.details.status === 'context-lost'));
  graphics(event, 'context-restored');
  assert(notes.some(note => note.event === 'graphics-state' && note.details.status === 'context-restored'));

  const beginCinema = handlers.get('orbit-cinema-begin'), endCinema = handlers.get('orbit-cinema-end');
  await assert.rejects(async () => beginCinema({ sender: {}, senderFrame: { parent: null } }), /unavailable/);
  assert.equal(beginCinema(event), true);
  await assert.rejects(async () => beginCinema(event), /Finish the current/);
  await assert.rejects(async () => handlers.get('install-update')(event), /current save or export/);
  assert.equal(endCinema(event), true);
  assert.equal(beginCinema(event), true); // crash below must release it
  // A renderer exit must open the fallback before the dead window is destroyed.
  const dead = viewer;
  dead.crashed = true;
  dead.events.get('render-process-gone')({}, { reason: 'crashed', exitCode: 2 });
  await waitImmediate();
  assert.equal(windows.length, 2);
  const launcher = windows[1];
  assert(launcher.file.endsWith('launcher.html'));
  assert(dead.destroyed);
  assert.deepEqual(order, ['create', 'create', 'destroy']);
  assert(notes.some(note => note.event === 'renderer-gone'));
  const reopen = handlers.get('orbit-reopen-viewer');
  await assert.rejects(async () => reopen({ sender: {}, senderFrame: { parent: null } }), /unavailable/);
  await reopen({ sender: launcher.webContents, senderFrame: { parent: null } });
  assert.equal(windows.length, 3);
  assert(launcher.destroyed);
  assert(viewer.file.endsWith('generated/index.html'));
  const newEvent = { sender: viewer.webContents, senderFrame: { parent: null } };
  assert.equal(beginCinema(newEvent), true, 'A crashed viewer left a Cinema lock behind.');
  assert.equal(endCinema(newEvent), true);
});
