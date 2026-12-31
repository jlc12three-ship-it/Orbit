'use strict';

const { createReadStream } = require('node:fs');
const { createGunzip } = require('node:zlib');
const { pipeline } = require('node:stream/promises');

// The manifest is an ordered table of uncompressed asset lengths. Walk the
// stream exactly once, allocate only selected entries, and never hold a
// second copy of the full archive. The caller receives each complete asset.
async function* scenePayloadStream(readable, entries, omitted = new Set()) {
  let total = 0;
  const ids = new Set();
  for (const [id, length] of entries) {
    if (!/^[\w-]+$/.test(id) || ids.has(id) || !Number.isSafeInteger(length) ||
        length <= 0 || !Number.isSafeInteger(total + length)) {
      throw Error('Invalid or duplicate scene asset: ' + id);
    }
    ids.add(id);
    total += length;
  }
  for (const id of omitted) {
    if (!ids.has(id)) throw Error('Unknown omitted scene asset: ' + id);
  }

  let index = 0, written = 0, payload = null, consumed = 0;
  for await (const chunk of readable) {
    if (!Buffer.isBuffer(chunk)) throw Error('Scene archive must contain binary data');
    if (chunk.length > total - consumed) throw Error('Scene asset archive size mismatch');
    consumed += chunk.length;
    let offset = 0;
    while (offset < chunk.length) {
      const [id, length] = entries[index];
      const take = Math.min(length - written, chunk.length - offset);
      if (!omitted.has(id)) {
        if (!payload) payload = Buffer.allocUnsafe(length);
        chunk.copy(payload, written, offset, offset + take);
      }
      written += take;
      offset += take;
      if (written === length) {
        if (payload) yield [id, payload];
        payload = null;
        index++;
        written = 0;
      }
    }
  }
  if (index !== entries.length || written !== 0 || consumed !== total) {
    throw Error('Scene asset archive size mismatch');
  }
}

// pipeline propagates both read and gzip errors (including bad CRCs) and
// destroys both streams when the destination fails.
async function extractSceneArchive(archive, entries, omitted, writeAsset) {
  let destinationError;
  try {
    await pipeline(createReadStream(archive, {highWaterMark: 256 * 1024}),
      createGunzip({chunkSize: 256 * 1024}), async chunks => {
        try {
          for await (const [id, payload] of scenePayloadStream(chunks, entries, omitted)) {
            // Capture a write error before iterator cleanup can abort the
            // gunzip stream. Node 22 may otherwise return only AbortError.
            try { await writeAsset(id, payload); }
            catch (error) { destinationError = error; throw error; }
          }
        } catch (error) {
          if (!destinationError && error.name !== 'AbortError') destinationError = error;
          throw error;
        }
      });
  } catch (error) {
    throw destinationError || error;
  }
}

module.exports = { scenePayloadStream, extractSceneArchive };
