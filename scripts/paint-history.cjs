// A stroke keeps one before-image per touched vertex. Start small, then use
// a bitset for large selections instead of a Map with an object per vertex.
function createPaintPatch() {
  return { seen: new Set(), bits: null, vertices: null, previous: null, count: 0, full: null };
}

function recordPaintVertex(patch, layer, vertex) {
  if (patch.full) return;
  const total = layer.a.length / 4;
  const index = vertex >>> 3, bit = 1 << (vertex & 7);
  if (patch.bits ? patch.bits[index] & bit : patch.seen.has(vertex)) return;

  // Limit peak memory while converting dense edits to a single checkpoint.
  // Sparse edits on large meshes used to copy the entire layer at vertex 8193.
  const limit = Math.max(1, Math.floor(total / 2));
  if (patch.count >= limit) {
    patch.full = copyPaintLayer(layer);
    swapPaintPatch({ vertices: patch.vertices.subarray(0, patch.count), previous: patch.previous }, patch.full);
    patch.vertices = patch.previous = patch.bits = patch.seen = null;
    return;
  }
  if (!patch.vertices || patch.vertices.length === patch.count) {
    const capacity = Math.min(limit, Math.max(64, patch.count * 2));
    const vertices = new Uint32Array(capacity), previous = new Float32Array(capacity * 7);
    if (patch.count) {
      vertices.set(patch.vertices);
      previous.set(patch.previous);
    }
    patch.vertices = vertices;
    patch.previous = previous;
  }
  if (patch.count === 1024) {
    patch.bits = new Uint8Array(Math.ceil(total / 8));
    for (const v of patch.seen) patch.bits[v >>> 3] |= 1 << (v & 7);
    patch.seen = null;
  }
  if (patch.bits) patch.bits[index] |= bit;
  else patch.seen.add(vertex);

  const offset = patch.count * 7;
  patch.vertices[patch.count++] = vertex;
  for (let channel = 0; channel < 4; channel++) patch.previous[offset + channel] = layer.a[vertex * 4 + channel];
  for (let channel = 0; channel < 3; channel++) patch.previous[offset + 4 + channel] = layer.finish[vertex * 3 + channel];
}

function copyPaintLayer(layer) {
  return { a: layer.a.slice(), finish: layer.finish.slice() };
}

function finishPaintPatch(patch) {
  if (patch.full) return patch.full;
  if (!patch.count) return null;
  if (patch.count === patch.vertices.length) return { vertices: patch.vertices, previous: patch.previous };
  return { vertices: patch.vertices.slice(0, patch.count), previous: patch.previous.slice(0, patch.count * 7) };
}

function swapPaintPatch(patch, layer) {
  if (!patch.vertices) {
    [layer.a, patch.a] = [patch.a, layer.a];
    [layer.finish, patch.finish] = [patch.finish, layer.finish];
    return;
  }
  for (let i = 0; i < patch.vertices.length; i++) {
    const vertex = patch.vertices[i], offset = i * 7;
    for (let channel = 0; channel < 7; channel++) {
      const array = channel < 4 ? layer.a : layer.finish;
      const index = channel < 4 ? vertex * 4 + channel : vertex * 3 + channel - 4;
      const value = array[index];
      array[index] = patch.previous[offset + channel];
      patch.previous[offset + channel] = value;
    }
  }
}

// Layout history must refer to the layer, not its current arrays. A later
// paint undo can swap those arrays. The same layer object then follows the
// restored order and metadata without any pixel copies or stale buffers.
function snapshotPaintLayout(layers, active) {
  return { active, layout: layers.map(layer => ({
    layer, name: layer.name, opacity: layer.opacity, visible: layer.visible, locked: layer.locked,
  })) };
}

function restorePaintLayout(entry) {
  return { active: entry.active, layers: entry.layout.map(({ layer, ...meta }) => Object.assign(layer, meta)) };
}

function paintHistoryBytes(live, ...stacks) {
  // A deleted layer may be referenced by many layout records. Charge it once.
  const counted = new Set(live);
  let bytes = 0;
  for (const stack of stacks) for (const entry of stack) {
    const patch = entry.patch;
    if (patch) {
      bytes += patch.vertices ? patch.vertices.byteLength + patch.previous.byteLength : patch.a.byteLength + patch.finish.byteLength;
    } else for (const { layer } of entry.layout) {
      if (counted.has(layer)) continue;
      counted.add(layer);
      bytes += layer.a.byteLength + layer.finish.byteLength;
    }
  }
  return bytes;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { createPaintPatch, recordPaintVertex, copyPaintLayer, finishPaintPatch, swapPaintPatch,
    snapshotPaintLayout, restorePaintLayout, paintHistoryBytes };
}
