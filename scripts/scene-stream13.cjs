// Packed mesh data on disk is base64. Avoid expanding bytes, indices and
// quantised coordinates into JS number arrays before making GPU attributes.
function sceneBytes13(src) {
  if (typeof Uint8Array.fromBase64 === 'function') return Uint8Array.fromBase64(src);
  const text = atob(src);
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; ++i) bytes[i] = text.charCodeAt(i);
  return bytes;
}

function sceneFloats13(values, divisor) {
  const out = new Float32Array(values.length);
  for (let i = 0; i < out.length; ++i) out[i] = values[i] / divisor;
  return out;
}

function unpackSceneMesh13([p, n, uv, index]) {
  const positions = sceneFloats13(new Int16Array(sceneBytes13(p).buffer), 30000);
  const normals = sceneFloats13(new Int8Array(sceneBytes13(n).buffer), 127);
  const uvs = new Float32Array(sceneBytes13(uv).buffer);
  let indices = new Uint32Array(sceneBytes13(index).buffer);
  // Match BufferGeometry.setIndex(Array). 65535 is the primitive restart index.
  let i = indices.length;
  while (i && indices[i - 1] < 65535) --i;
  if (i === 0) indices = new Uint16Array(indices);
  return {positions, normals, uvs, indices};
}

// Props with identical payloads can share both the Image and its GPU upload.
// Only deduplicate within one build. Terrain has its own mutable UV transform.
function scenePropTextures13(make) {
  const colour = new Map(), data = new Map();
  return (src, srgb) => {
    const cache = srgb ? colour : data;
    if (!cache.has(src)) cache.set(src, make(src, srgb));
    return cache.get(src);
  };
}

// Keep at most the optional maps for the selected scene (three ground maps
// and one sky). The same key can remain active as the scene or seed changes.
// A stale read must not decode an image. A stale decode must not allocate a
// GPU texture or remove a newer request for the same asset.
function scenePhotoStream13(read, decode, create) {
  // Keep at most two full-size photo decodes in flight, including those from
  // superseded sets. Re-check scene ownership before allocating a bitmap.
  let active = 0;
  const pending = [];
  // Reserve the slot before the file read as well as the decode, so a
  // superseded set never leaves large unconsumed strings in the queue.
  const acquire = () => active < 2 ? (++active, null) :
    new Promise(resolve => pending.push(resolve));
  function release(){
    if (pending.length) pending.shift()();
    else --active;
  }
  function releaseCanvas(image) {
    // The small shared snow tiles are HTML images, never owned canvases.
    if (image?.getContext) image.width = image.height = 1;
  }
  const entries = new Map();
  function keep(keys) {
    for (const [key, entry] of entries) {
      if (keys.includes(key)) continue;
      entries.delete(key);
      entry.texture?.dispose();
      releaseCanvas(entry.texture?.image);
    }
  }
  function get(key) {
    const prior = entries.get(key);
    if (prior) return prior.request;
    const entry = {};
    entries.set(key, entry);
    const current = () => entries.get(key) === entry;
    entry.request = Promise.resolve().then(async () => {
      if (!current()) return null;
      const wait = acquire();
      if (wait) await wait;
      let image;
      try {
        if (!current()) return null;
        const payload = await read(key);
        if (!current()) return null;
        image = await decode(payload);
      } finally { release(); }
      if (!current()) { releaseCanvas(image); return null; }
      try {
        entry.texture = create(image);
        return entry.texture;
      } catch (error) {
        // A failed GPU upload must not retain the decoded canvas.
        releaseCanvas(image);
        throw error;
      }
    }).catch(error => {
      if (!current()) return null;
      entries.delete(key);
      throw error;
    });
    return entry.request;
  }
  return {keep, load(keys) {keep(keys); return Promise.all(keys.map(get));}};
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {sceneBytes13, unpackSceneMesh13, scenePropTextures13, scenePhotoStream13};
}
