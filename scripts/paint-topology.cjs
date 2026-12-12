function buildPaintTopology(position, index, tolerance) {
  const count = Math.floor((index?.count ?? position.count) / 3);
  if (!count) return null;

  const welded = new Uint32Array(position.count);
  const cells = new Map();
  for (let i = 0; i < welded.length; i++) {
    const key = Math.round(position.getX(i) / tolerance) + ',' +
      Math.round(position.getY(i) / tolerance) + ',' + Math.round(position.getZ(i) / tolerance);
    let vertex = cells.get(key);
    if (vertex === undefined) {
      vertex = cells.size;
      cells.set(key, vertex);
    }
    welded[i] = vertex;
  }
  const uniqueCount = cells.size;
  cells.clear();

  const normal = new Float32Array(count * 3);
  const neighbors = new Int32Array(count * 3).fill(-1);
  const vertices = new Uint32Array(count * 3);
  const head = new Int32Array(uniqueCount).fill(-1);
  const next = new Int32Array(count * 3);
  // Bucket each edge by its lower endpoint so memory does not depend on a map
  // entry for every edge in the mesh.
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
      const endpoint = Math.min(u, v);
      const slot = start + corner;
      next[slot] = head[endpoint];
      head[endpoint] = slot;
    }
  }

  const matching = new Int32Array(uniqueCount).fill(-1);
  const matchedInBucket = new Int32Array(uniqueCount).fill(-1);
  for (let endpoint = 0; endpoint < uniqueCount; endpoint++) {
    for (let slot = head[endpoint]; slot >= 0; slot = next[slot]) {
      const corner = slot % 3;
      const other = Math.max(welded[vertices[slot]], welded[vertices[slot - corner + (corner + 1) % 3]]);
      if (matchedInBucket[other] !== endpoint) {
        matchedInBucket[other] = endpoint;
        matching[other] = slot;
        continue;
      }
      const first = matching[other];
      if (first < 0) continue;
      const partner = neighbors[first];
      if (partner < 0) {
        neighbors[first] = slot;
        neighbors[slot] = first;
      } else {
        neighbors[first] = neighbors[partner] = -1;
        matching[other] = -1;
      }
    }
  }
  for (let slot = 0; slot < neighbors.length; slot++) {
    if (neighbors[slot] >= 0) neighbors[slot] = Math.floor(neighbors[slot] / 3);
  }
  return { normal, neighbors, vertices };
}

// A topology can be queried repeatedly while the cursor moves. Reuse traversal
// storage while letting each caller keep its own selection mask.
const paintRegionQueues = new WeakMap();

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
  let queue = paintRegionQueues.get(topology);
  if (!queue) {
    queue = new Uint32Array(count);
    paintRegionQueues.set(topology, queue);
  }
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
