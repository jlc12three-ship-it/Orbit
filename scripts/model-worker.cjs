// Minimal types required by the embedded parsers. Transfer the resulting
// attributes back to the renderer without re-copying their typed arrays.
class li {}
class N {}
const Le = 'srgb';
class Ft {
  setRGB(r, g, b) {
    const linear = value => value < 0.04045 ? value * 0.0773993808 : (value * 0.9478672986 + 0.0521327014) ** 2.4;
    this.r = linear(r);
    this.g = linear(g);
    this.b = linear(b);
    return this;
  }
}
class le {
  constructor(array, itemSize) {
    this.array = array instanceof Float32Array ? array : Float32Array.from(array);
    this.itemSize = itemSize;
  }
}
const Oe = le;
class Ce {
  constructor() {
    this.attributes = {};
    this.groups = [];
    this.userData = {};
  }
  setAttribute(name, attribute) {
    this.attributes[name] = attribute;
    return this;
  }
  addGroup(start, count, materialIndex) {
    this.groups.push({ start, count, materialIndex });
  }
}

// Imported STL and OBJ geometry is non-indexed. Use flat normals when the
// source has none or contains a non-finite normal.
function prepareModelNormals(geometry, positions) {
  const existing = geometry.attributes.normal?.array;
  if (existing?.length === positions.length && existing.every(Number.isFinite)) return;
  const normals = new Float32Array(positions.length);
  for (let i = 0; i < positions.length; i += 9) {
    const abx = positions[i + 3] - positions[i];
    const aby = positions[i + 4] - positions[i + 1];
    const abz = positions[i + 5] - positions[i + 2];
    const acx = positions[i + 6] - positions[i];
    const acy = positions[i + 7] - positions[i + 1];
    const acz = positions[i + 8] - positions[i + 2];
    const x = aby * acz - abz * acy;
    const y = abz * acx - abx * acz;
    const z = abx * acy - aby * acx;
    const length = Math.hypot(x, y, z) || 1;
    for (let corner = i; corner < i + 9; corner += 3) {
      normals[corner] = x / length;
      normals[corner + 1] = y / length;
      normals[corner + 2] = z / length;
    }
  }
  geometry.setAttribute('normal', new le(normals, 3));
}

function centerModelPositions(positions, min, max) {
  const center = min.map((value, axis) => (value + max[axis]) / 2);
  let radiusSquared = 0;
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i] = positions[i] - center[0];
    const y = positions[i + 1] = positions[i + 1] - center[1];
    const z = positions[i + 2] = positions[i + 2] - center[2];
    radiusSquared = Math.max(radiusSquared, x*x + y*y + z*z);
  }
  for (let axis = 0; axis < 3; axis++) {
    min[axis] = Math.fround(min[axis] - center[axis]);
    max[axis] = Math.fround(max[axis] - center[axis]);
  }
  return Math.sqrt(radiusSquared);
}

self.onmessage = ({ data: { buffer, isObj, prepareForViewer } }) => {
  try {
    if (prepareForViewer) self.postMessage({ stage: 'Parsing mesh...' });
    const geometry = isObj ? parseOrbitOBJ(buffer) : new ka().parse(buffer);
    const positions = geometry.attributes.position?.array;
    if (!positions?.length || positions.length % 9 !== 0) {
      throw Error('Invalid mesh');
    }
    if (prepareForViewer) self.postMessage({ stage: 'Checking geometry...' });
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < positions.length; i += 3) {
      for (let axis = 0; axis < 3; axis++) {
        const value = positions[i + axis];
        if (!Number.isFinite(value)) throw Error('Invalid mesh');
        min[axis] = Math.min(min[axis], value);
        max[axis] = Math.max(max[axis], value);
      }
    }
    if (min.every((value, axis) => value === max[axis])) throw Error('Empty mesh');
    let radius;
    if (prepareForViewer) {
      self.postMessage({ stage: 'Preparing viewport geometry...' });
      radius = centerModelPositions(positions, min, max);
      prepareModelNormals(geometry, positions);
    }
    const source = !isObj || prepareForViewer ? buffer : null;
    const transfer = Object.values(geometry.attributes).map(attribute => attribute.array.buffer);
    if (source) transfer.push(source);
    self.postMessage({ geometry, min, max, radius, buffer: source }, transfer);
  } catch (error) {
    self.postMessage({ error: error.message || 'Invalid mesh' });
  }
};
