// Integer hash buckets avoid constructing three-coordinate strings for every
// STL corner. A collision still requires equality on all three quantised axes.
function weldPaintVertices(position, tolerance) {
  const count = position.count;
  const welded = new Uint32Array(count);
  const mask = (1 << Math.min(26, Math.ceil(Math.log2(count)))) - 1;
  const heads = new Uint32Array(mask + 1);
  const links = new Uint32Array(count);
  let uniqueCount = 0;
  for (let i = 0; i < count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    const a = Math.round(x / tolerance), b = Math.round(y / tolerance), c = Math.round(z / tolerance);
    const hash = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791));
    const bucket = (hash ^ (hash >>> 16)) & mask;
    let cursor = heads[bucket];
    while (cursor) {
      const j = cursor - 1;
      const px = position.getX(j), py = position.getY(j), pz = position.getZ(j);
      if ((x === px || a === Math.round(px / tolerance)) &&
          (y === py || b === Math.round(py / tolerance)) &&
          (z === pz || c === Math.round(pz / tolerance))) break;
      cursor = links[j];
    }
    if (cursor) {
      welded[i] = welded[cursor - 1];
    } else {
      welded[i] = uniqueCount++;
      links[i] = heads[bucket];
      heads[bucket] = i + 1;
    }
  }
  return { welded, uniqueCount };
}

function buildPaintTopology(position, index, tolerance) {
  const count = Math.floor((index?.count ?? position.count) / 3);
  if (!count) return null;

  const { welded, uniqueCount } = weldPaintVertices(position, tolerance);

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
    // An edge collapsed by welding must never bridge unrelated faces or
    // turn the two remaining edges into a false non-manifold boundary.
    if (welded[a] === welded[b] || welded[b] === welded[c] || welded[c] === welded[a]) continue;
    const ux = position.getX(b) - position.getX(a), uy = position.getY(b) - position.getY(a), uz = position.getZ(b) - position.getZ(a);
    const vx = position.getX(c) - position.getX(a), vy = position.getY(c) - position.getY(a), vz = position.getZ(c) - position.getZ(a);
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    const length = Math.hypot(x, y, z);
    if (!Number.isFinite(length) || !length) continue;
    normal[start] = x / length;
    normal[start + 1] = y / length;
    normal[start + 2] = z / length;
    for (let corner = 0; corner < 3; corner++) {
      const u = welded[vertices[start + corner]];
      const v = welded[vertices[start + (corner + 1) % 3]];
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
        // Opposing winding is required on a shared edge. Same-direction
        // edges with similar normals belong to overlapping surfaces.
        if (welded[vertices[first]] === welded[vertices[slot]]) {
          matching[other] = -1;
          continue;
        }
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

// Reuse work buffers for successive hover queries. The returned mask belongs
// to the caller. No distance array clearing is required for a small region.
const paintRegionQueues = new WeakMap();

function growPaintRegion(topology, seed, tolerance, protectGrooves = true) {
  const { normal, neighbors } = topology;
  const count = normal.length / 3;
  const selected = new Uint8Array(count);
  if (!Number.isInteger(seed) || seed < 0 || seed >= count) return selected;
  const openness = Math.max(0, Math.min(100, tolerance));
  const edgeLimit = Math.cos((8 + openness * .76) * Math.PI / 180);
  const span = 17 + openness * 1.24;
  const seedLimit = Math.cos(span * Math.PI / 180);
  const budget = protectGrooves ? Math.round(span) : 0;
  const smoothLimit = Math.cos(7 * Math.PI / 180);
  const dot = (a, b) => normal[a] * normal[b] +
    normal[a + 1] * normal[b + 1] + normal[a + 2] * normal[b + 2];

  // The local and seed angle tests alone can walk straight across a groove
  // onto another parallel panel. Bound cumulative turns along the least-bent
  // route, discounting sub-7 degree tessellation noise. Integer cost buckets
  // avoid sorting and permit an easier route to replace an expensive one.
  let work = paintRegionQueues.get(topology);
  if (!work || work.next.length !== count) {
    work = { next: new Int32Array(count), prev: new Int32Array(count),
      costs: new Uint8Array(count), heads: new Int32Array(142) };
    paintRegionQueues.set(topology, work);
  }
  const { next, prev, costs, heads } = work;
  heads.fill(-1);
  heads[0] = seed;
  next[seed] = prev[seed] = -1;
  costs[seed] = 0;
  selected[seed] = 1;
  for (let cost = 0; cost <= budget; cost++) {
    while (heads[cost] !== -1) {
      const current = heads[cost];
      heads[cost] = next[current];
      if (next[current] >= 0) prev[next[current]] = -1;
      const from = current * 3;
      for (let corner = 0; corner < 3; corner++) {
        const face = neighbors[from + corner];
        if (face < 0 || (selected[face] && costs[face] <= cost)) continue;
        const to = face * 3, turn = dot(from, to);
        if (!(turn >= edgeLimit && dot(seed * 3, to) >= seedLimit)) continue;
        // Fade the penalty in from 7 degrees up to full cost at 20 degrees.
        const angle = !protectGrooves || turn >= smoothLimit ? 0 : Math.acos(turn) * 180 / Math.PI;
        const penalty = angle > 7 ? Math.round(Math.min(angle, (angle - 7) * 20 / 13)) : 0;
        const candidate = cost + penalty;
        if (candidate > budget || (selected[face] && costs[face] <= candidate)) continue;
        if (selected[face]) {
          if (prev[face] < 0) heads[costs[face]] = next[face];
          else next[prev[face]] = next[face];
          if (next[face] >= 0) prev[next[face]] = prev[face];
        }
        selected[face] = 1;
        costs[face] = candidate;
        prev[face] = -1;
        next[face] = heads[candidate];
        if (next[face] >= 0) prev[next[face]] = face;
        heads[candidate] = face;
      }
    }
  }
  return selected;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { buildPaintTopology, growPaintRegion };
}
