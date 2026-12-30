const { open } = require('node:fs/promises');

function modelRevision(info) {
  return [info.dev, info.ino, info.size, info.mtimeNs, info.ctimeNs].join(':');
}

// Read only the validated size, accepting legitimate short reads while rejecting
// a truncated or modified open file before it reaches the renderer.
async function readStableHandle(handle, {
  minimum, maximum, invalidMessage, changedMessage, notFileMessage = invalidMessage,
}) {
  const info = await handle.stat({ bigint: true });
  if (!info.isFile()) throw Error(notFileMessage);
  if (info.size < minimum || info.size > maximum) throw Error(invalidMessage);
  const data = Buffer.allocUnsafe(Number(info.size));
  const revision = modelRevision(info);
  let offset = 0;
  while (offset < data.length) {
    const { bytesRead } = await handle.read(data, offset, data.length - offset, offset);
    if (!bytesRead) throw Error(changedMessage);
    offset += bytesRead;
  }
  if (revision !== modelRevision(await handle.stat({ bigint: true }))) throw Error(changedMessage);
  return { data, revision };
}

async function readStableFile(file, options) {
  const handle = await open(file, 'r');
  try {
    return await readStableHandle(handle, options);
  } finally {
    await handle.close();
  }
}

module.exports = { modelRevision, readStableHandle, readStableFile };
