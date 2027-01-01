const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { verifyInstaller, validateInstallerInfo, maxInstallerBytes } = require('../installer-integrity.cjs');

test('installer verifier streams multi-block SHA-256 and SHA-512 files and rejects corruption', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'orbit-installer-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'installer.exe');
  const bytes = Buffer.alloc(2 * 1024 * 1024 + 17, 27);
  await fs.writeFile(file, bytes);
  const expected = algorithm => ({
    size: bytes.length, algorithm, digest: crypto.createHash(algorithm).update(bytes).digest(algorithm === 'sha256' ? 'hex' : 'base64'),
  });
  await verifyInstaller(file, expected('sha256'));
  await verifyInstaller(file, expected('sha512'));
  const corrupt = Buffer.from(bytes);
  corrupt[corrupt.length - 1] ^= 1;
  await fs.writeFile(file, corrupt);
  await assert.rejects(verifyInstaller(file, expected('sha256')), /checksum/);
  await fs.truncate(file, bytes.length - 1);
  await assert.rejects(verifyInstaller(file, expected('sha512')), /size/);
});
test('integrity limits reject unknown algorithms, noncanonical digests, missing and excessive sizes', () => {
  const valid = { size: 1, algorithm: 'sha256', digest: '0'.repeat(64) };
  assert.doesNotThrow(() => validateInstallerInfo(valid));
  for (const invalid of [
    { ...valid, size: 0 }, { ...valid, size: maxInstallerBytes + 1 }, { ...valid, size: 1.5 },
    { ...valid, algorithm: 'md5' }, { ...valid, digest: 'a'.repeat(63) },
    { ...valid, algorithm: 'sha512', digest: 'A'.repeat(85) + 'B==' },
  ]) assert.throws(() => validateInstallerInfo(invalid), /Invalid installer/);
});
