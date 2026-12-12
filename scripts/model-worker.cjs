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

self.onmessage = ({ data: { buffer, isObj } }) => {
  try {
    const geometry = isObj ? parseOrbitOBJ(buffer) : new ka().parse(buffer);
    const positions = geometry.attributes.position?.array;
    if (!positions?.length || positions.length % 9 !== 0) {
      throw Error('Invalid mesh');
    }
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
    const transfer = Object.values(geometry.attributes).map(attribute => attribute.array.buffer);
    if (!isObj) transfer.push(buffer);
    self.postMessage({ geometry, min, max, buffer: isObj ? null : buffer }, transfer);
  } catch (error) {
    self.postMessage({ error: error.message || 'Invalid mesh' });
  }
};
