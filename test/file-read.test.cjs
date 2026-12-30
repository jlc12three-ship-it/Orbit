const assert = require('node:assert/strict');
const test = require('node:test');
const { readStableHandle } = require('../file-read.cjs');

const options = { minimum: 3, maximum: 10, invalidMessage: 'Invalid size', changedMessage: 'Changed' };
function handle(value, { chunk = 2, after, size = value.length, file = true } = {}) {
  const source = Buffer.from(value);
  let stats = 0;
  const reads = [];
  return {
    reads,
    async stat() {
      return { dev: 1n, ino: 2n, size: BigInt(size), mtimeNs: BigInt(stats++ && after ? 3 : 1),
        ctimeNs: 1n, isFile: () => file };
    },
    async read(buffer, offset, length, position) {
      reads.push([offset, length, position]);
      return { bytesRead: source.copy(buffer, offset, position, Math.min(position + chunk, position + length, source.length)) };
    },
  };
}

test('stable file reader handles partial reads and preserves every byte', async () => {
  const input = handle('abcdefg');
  const result = await readStableHandle(input, options);
  assert.equal(result.data.toString(), 'abcdefg');
  assert.equal(result.revision, '1:2:7:1:1');
  assert.deepEqual(input.reads, [[0,7,0],[2,5,2],[4,3,4],[6,1,6]]);
});
test('stable reader rejects large files before allocating or reading', async () => {
  const input = handle('abc', { size: 11 });
  await assert.rejects(readStableHandle(input, options), /Invalid size/);
  assert.equal(input.reads.length, 0);
});
test('stable reader rejects changed data and unexpected end of file', async () => {
  await assert.rejects(readStableHandle(handle('abcdef', { after: true }), options), /Changed/);
  await assert.rejects(readStableHandle(handle('abc', { size: 6 }), options), /Changed/);
});
test('stable reader rejects a directory before reading', async () => {
  const input = handle('abc', { file: false });
  await assert.rejects(readStableHandle(input, options), /Invalid size/);
  assert.equal(input.reads.length, 0);
});
