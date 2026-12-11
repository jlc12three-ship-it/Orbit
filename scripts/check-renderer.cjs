const { statSync } = require('node:fs');
const path = require('node:path');

const renderer = path.join(__dirname, '..', 'renderer', 'index.html');
if (!statSync(renderer, { throwIfNoEntry: false })?.size) {
  console.error('Copy the complete Orbit HTML build to renderer/index.html before packaging.');
  process.exitCode = 1;
}
