// Test helper: an in-place upgrade replaces app.asar at the same file path.
// @electron/asar caches the old header and offsets by path.
const path = require('node:path');
const asar = require('@electron/asar');

function installedVersion(executable) {
  const archive = path.join(path.dirname(executable), 'resources', 'app.asar');
  asar.uncache(archive);
  return JSON.parse(asar.extractFile(archive, 'package.json')).version;
}

module.exports = { installedVersion };
