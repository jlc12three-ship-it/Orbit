function buildPaintTopology(position, index, tolerance) {
  const count = Math.floor((index?.count ?? position.count) / 3);
  if (!count || count > 600000 || position.count > 3000000) return null;

  const welded = new Uint32Array(position.count);
  const cells = new Map();
  for (let i = 0; i < welded.length; i++) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)]
      .map(value => Math.round(value / tolerance)).join(',');
    if (!cells.has(key)) cells.set(key, cells.size);
    welded[i] = cells.get(key);
  }
  const uniqueCount = cells.size;
  cells.clear();

  const normal = new Float32Array(count * 3);
  const neighbors = new Int32Array(count * 3).fill(-1);
  const vertices = new Uint32Array(count * 3);
  const edges = new Map();
  for (let face = 0; face < count; face++) {
    const start = face * 3;
    for (let corner = 0; corner < 3; corner++) {
      vertices[start + corner] = index ? index.getX(start + corner) : start + corner;
    }
    const a = vertices[start], b = vertices[start + 1], c = vertices[start + 2];
    const ux = position.getX(b) - position.getX(a), uy = position.getY(b) - position.getY(a), uz = position.getZ(b) - position.getZ(a);
    const vx = position.getX(c) - position.getX(a), vy = position.getY(c) - position.getY(a), vz = position.getZ(c) - position.getZ(a);
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    const length = Math.hypot(x, y, z);
    if (!length) continue;
    normal[start] = x / length;
    normal[start + 1] = y / length;
    normal[start + 2] = z / length;
    for (let corner = 0; corner < 3; corner++) {
      const u = welded[vertices[start + corner]];
      const v = welded[vertices[start + (corner + 1) % 3]];
      if (u === v) continue;
      const key = Math.min(u, v) * uniqueCount + Math.max(u, v);
      const slot = start + corner;
      const previous = edges.get(key);
      if (previous === undefined) {
        edges.set(key, slot);
      } else if (previous >= 0 && neighbors[previous] < 0) {
        neighbors[previous] = face;
        neighbors[slot] = Math.floor(previous / 3);
      } else if (previous >= 0) {
        const other = neighbors[previous] * 3;
        const originalFace = Math.floor(previous / 3);
        for (let i = other; i < other + 3; i++) {
          if (neighbors[i] === originalFace) neighbors[i] = -1;
        }
        neighbors[previous] = -1;
        edges.set(key, -1);
      }
    }
  }
  return { normal, neighbors, vertices };
}

function growPaintRegion(topology, seed, tolerance) {
  const { normal, neighbors } = topology;
  const count = normal.length / 3;
  const selected = new Uint8Array(count);
  if (!Number.isInteger(seed) || seed < 0 || seed >= count) return selected;

  const openness = Math.max(0, Math.min(100, tolerance));
  const edgeLimit = Math.cos((8 + openness * .76) * Math.PI / 180);
  const seedLimit = Math.cos((17 + openness * 1.24) * Math.PI / 180);
  const dot = (a, b) => normal[a] * normal[b] +
    normal[a + 1] * normal[b + 1] + normal[a + 2] * normal[b + 2];
  const queue = new Uint32Array(count);
  queue[0] = seed;
  selected[seed] = 1;
  let tail = 1;
  for (let head = 0; head < tail; head++) {
    const from = queue[head] * 3;
    for (let corner = 0; corner < 3; corner++) {
      const face = neighbors[from + corner];
      if (face < 0 || selected[face]) continue;
      const to = face * 3;
      if (dot(from, to) >= edgeLimit && dot(seed * 3, to) >= seedLimit) {
        queue[tail++] = face;
        selected[face] = 1;
      }
    }
  }
  return selected;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { buildPaintTopology, growPaintRegion };
}
