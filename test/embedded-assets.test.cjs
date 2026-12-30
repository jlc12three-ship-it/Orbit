const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

test('the scene asset IPC sends the complete file as its first and only reply', async () => {
  const handlers = new Map();
  const contents = '{"diff":"data:image/webp;base64,example"}';
  let startup;
  let viewer;
  class Window {
    constructor() {
      viewer = this;
      this.webContents = { setWindowOpenHandler() {}, on() {} };
    }
    async loadFile() {}
    on() {}
    once() {}
  }

  const electron = {
    app: {
      getVersion: () => '0.36.5',
      requestSingleInstanceLock: () => true,
      whenReady: () => ({ then: callback => { startup = callback; } }),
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
    process, console,
    require(id) {
      switch (id) {
        case 'electron': return electron;
        case 'electron-updater': return { autoUpdater: {} };
        case './updates.cjs': return { createUpdates: () => ({ check() {} }) };
        case './file-read.cjs': return require('../file-read.cjs');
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
});
