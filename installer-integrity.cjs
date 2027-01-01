const { createHash, timingSafeEqual } = require('node:crypto');
const { lstat, open } = require('node:fs/promises');
const { modelRevision } = require('./file-read.cjs');

const maxInstallerBytes = 2 * 1024 * 1024 * 1024;

function validDigest(algorithm, digest) {
  if (typeof digest !== 'string') return false;
  if (algorithm === 'sha256') return /^[0-9a-f]{64}$/.test(digest);
  if (algorithm !== 'sha512' || !/^[A-Za-z0-9+/]{86}==$/.test(digest)) return false;
  return Buffer.from(digest, 'base64').toString('base64') === digest;
}

function validateInstallerInfo({ size, algorithm, digest }) {
  if (!Number.isSafeInteger(size) || size < 1 || size > maxInstallerBytes || !validDigest(algorithm, digest))
    throw Error('Invalid installer integrity information.');
}

// Hash a stable, regular file in fixed-size blocks. Do not allocate an entire
// 400 MB installer or follow an untrusted symbolic-link cache entry.
async function verifyInstaller(file, expected) {
  validateInstallerInfo(expected);
  const before = await lstat(file, { bigint: true });
  if (!before.isFile() || before.size !== BigInt(expected.size)) throw Error('Installer size or file type does not match.');
  const handle = await open(file, 'r');
  try {
    const info = await handle.stat({ bigint: true });
    if (modelRevision(info) !== modelRevision(before)) throw Error('Installer changed while opening.');
    const hash = createHash(expected.algorithm);
    const block = Buffer.allocUnsafe(Math.min(1024 * 1024, expected.size));
    let offset = 0;
    while (offset < expected.size) {
      const { bytesRead } = await handle.read(block, 0, Math.min(block.length, expected.size - offset), offset);
      if (!bytesRead) throw Error('Installer ended before verification completed.');
      hash.update(block.subarray(0, bytesRead));
      offset += bytesRead;
    }
    if (modelRevision(await handle.stat({ bigint: true })) !== modelRevision(info) ||
        modelRevision(await lstat(file, { bigint: true })) !== modelRevision(info)) throw Error('Installer changed during verification.');
    const digest = Buffer.from(expected.digest, expected.algorithm === 'sha256' ? 'hex' : 'base64');
    if (!timingSafeEqual(hash.digest(), digest)) throw Error('Installer checksum does not match.');
  } finally { await handle.close(); }
}

module.exports = { verifyInstaller, validateInstallerInfo, maxInstallerBytes };
