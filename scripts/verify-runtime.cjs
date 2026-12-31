'use strict';
const assert = require('node:assert/strict');
const { devDependencies } = require('../package.json');

// Verify what launches rather than relying on npm metadata or a successful build.
async function verifyRuntime(application) {
  const actual = await application.evaluate(() => ({
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
  }));
  assert.equal(actual.electron, devDependencies.electron, 'Running Electron does not match the pinned runtime');
  assert.match(actual.chrome, /^\d+\.\d+\.\d+\.\d+$/);
  assert.match(actual.node, /^\d+\.\d+\.\d+$/);
  console.log('Verified running Electron %s / Chromium %s / Node %s', actual.electron, actual.chrome, actual.node);
  return actual;
}
module.exports = { verifyRuntime };
