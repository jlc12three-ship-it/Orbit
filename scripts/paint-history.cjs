const paintPatchLimit = 8192;

function createPaintPatch() {
  return { previous: new Map(), full: null };
}

function recordPaintVertex(patch, layer, vertex) {
  if (patch.full || patch.previous.has(vertex)) return;
  if (patch.previous.size === paintPatchLimit) {
    patch.full = copyPaintLayer(layer);
    for (const [index, values] of patch.previous) {
      patch.full.a.set(values.subarray(0, 4), index * 4);
      patch.full.finish.set(values.subarray(4), index * 3);
    }
    patch.previous.clear();
    return;
  }
  const values = new Float32Array(7);
  for (let channel = 0; channel < 4; channel++) values[channel] = layer.a[vertex * 4 + channel];
  for (let channel = 0; channel < 3; channel++) values[4 + channel] = layer.finish[vertex * 3 + channel];
  patch.previous.set(vertex, values);
}

function copyPaintLayer(layer) {
  return { a: layer.a.slice(), finish: layer.finish.slice() };
}

function finishPaintPatch(patch) {
  if (patch.full) return patch.full;
  if (!patch.previous.size) return null;
  const vertices = Uint32Array.from(patch.previous.keys());
  const previous = new Float32Array(vertices.length * 7);
  let offset = 0;
  for (const values of patch.previous.values()) {
    previous.set(values, offset);
    offset += 7;
  }
  return { vertices, previous };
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

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { createPaintPatch, recordPaintVertex, copyPaintLayer, finishPaintPatch, swapPaintPatch };
}
