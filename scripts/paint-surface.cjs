// Self-contained for both a worker and the renderer fallback. Input is either
// triangle soup (STL) or a position buffer and a flat triangle index buffer.
// Results align with the original position buffer, including split vertices.
function analyseSurface11(positions, index = null) {
  if (!positions || positions.length % 3 || (index ? index.length : positions.length / 3) % 3) {
    throw new RangeError('Surface analysis needs complete triangles.');
  }
  const n = positions.length / 3, corners = index ? index.length : n;
  const output = {
    ridge: new Float32Array(n), cavity: new Float32Array(n), exposure: new Float32Array(n).fill(1)
  };
  if (!corners) return output;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i], y = positions[i + 1], z = positions[i + 2];
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); z0 = Math.min(z0, z);
    x1 = Math.max(x1, x); y1 = Math.max(y1, y); z1 = Math.max(z1, z);
  }
  const span = Math.max(x1 - x0, y1 - y0, z1 - z0);
  if (!Number.isFinite(span)) throw new RangeError('Invalid model coordinates.');
  if (index) {
    for (let i = 0; i < corners; i++) {
      if (!Number.isInteger(index[i]) || index[i] < 0 || index[i] >= n) throw new RangeError('Invalid triangle index.');
    }
  }
  if (!span) return output;
  const clamp = x => Math.min(1, Math.max(0, x));
  const smooth = x => x * x * (3 - 2 * x);

  // Weld exact duplicates. Keep the hash separate from equality so thin walls
  // and overlapping parts never get joined merely for being in the same cell.
  const welded = new Uint32Array(n);
  let unique = 0;
  function weld() {
    const capacity = 2 ** Math.ceil(Math.log2(Math.max(8, n * 1.25)));
    const buckets = new Uint32Array(capacity);
    const words = positions instanceof Float32Array ?
      new Uint32Array(positions.buffer, positions.byteOffset, positions.length) : null;
    // Mix the high bits as well. On a regular sculpt grid the low bits of
    // nearly every coordinate may be identical. Canonicalise negative zero.
    const bits = (i, v, origin) => words ? (v === 0 ? 0 : words[i]) : (v-origin)/span*2147483647;
    for (let i = 0; i < n; i++) {
      const x = positions[3*i], y = positions[3*i+1], z = positions[3*i+2];
      let h = Math.imul(bits(3*i,x,x0), 73856093) ^ Math.imul(bits(3*i+1,y,y0), 19349663) ^
        Math.imul(bits(3*i+2,z,z0), 83492791);
      h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
      h = (h ^ (h >>> 15)) & (capacity-1);
      while (buckets[h]) {
        const j = buckets[h]-1;
        if (positions[3*j] === x && positions[3*j+1] === y && positions[3*j+2] === z) break;
        h = (h+1) & (capacity-1);
      }
      if (buckets[h]) welded[i] = welded[buckets[h]-1];
      else { buckets[h] = i+1; welded[i] = unique++; }
    }
  }
  weld();
  const p = new Float64Array(3*unique);
  for (let i = 0; i < n; i++) {
    const j = 3*welded[i];
    p[j] = (positions[3*i]-x0)/span-.5;
    p[j+1] = (positions[3*i+1]-y0)/span-.5;
    p[j+2] = (positions[3*i+2]-z0)/span-.5;
  }
  const ids = index ? Uint32Array.from(index, i => welded[i]) : welded;
  const normal = new Float32Array(3*unique);
  const high = new Float32Array(unique), low = new Float32Array(unique);
  const next = i => i % 3 === 2 ? i-2 : i+1;
  const prev = i => i % 3 === 0 ? i+2 : i-1;

  function creases() {
    const fn = new Float32Array(corners);
    const head = new Int32Array(unique).fill(-1), link = new Int32Array(corners);
    const root = new Uint32Array(unique);
    for (let i = 0; i < unique; i++) root[i] = i;
    function find(a) {
      while (root[a] !== a) { root[a] = root[root[a]]; a = root[a]; }
      return a;
    }
    // Pair triangle half-edges at each smaller endpoint. Invalid faces and
    // ambiguous non-manifold hinges have no reliable signed angle.
    for (let i = 0; i < corners; i += 3) {
      const a = 3*ids[i], b = 3*ids[i+1], c = 3*ids[i+2];
      const ux = p[b]-p[a], uy = p[b+1]-p[a+1], uz = p[b+2]-p[a+2];
      const vx = p[c]-p[a], vy = p[c+1]-p[a+1], vz = p[c+2]-p[a+2];
      const x = uy*vz-uz*vy, y = uz*vx-ux*vz, z = ux*vy-uy*vx;
      const length = Math.sqrt(x*x+y*y+z*z);
      if (!(length > 1e-16)) continue;
      fn[i] = x/length; fn[i+1] = y/length; fn[i+2] = z/length;
      const group = find(ids[i]);
      root[find(ids[i+1])] = root[find(ids[i+2])] = group;
      for (let e = i; e < i+3; e++) {
        const u = ids[e], v = ids[next(e)];
        const first = Math.min(u,v);
        link[e] = head[first]; head[first] = e;
        // Angle weighting makes normals insensitive to a fan of thin facets.
        const j = 3*u, k = 3*v, l = 3*ids[prev(e)];
        const dot = (p[k]-p[j])*(p[l]-p[j]) + (p[k+1]-p[j+1])*(p[l+1]-p[j+1]) +
          (p[k+2]-p[j+2])*(p[l+2]-p[j+2]);
        const w = Math.atan2(length,dot);
        normal[j] += fn[i]*w; normal[j+1] += fn[i+1]*w; normal[j+2] += fn[i+2]*w;
      }
    }
    const starts = new Int32Array(unique).fill(-1), slot = new Int32Array(unique);
    const volume = new Float64Array(unique), edges = new Uint32Array(unique), open = new Uint32Array(unique);
    for (let u = 0; u < unique; u++) {
      const g = find(u);
      for (let e = head[u]; e >= 0; e = link[e]) {
        const v = Math.max(ids[e],ids[next(e)]);
        if (starts[v] !== u) { starts[v] = u; slot[v] = e; }
        else if (slot[v] < 0 || ids[e] === ids[slot[v]]) slot[v] = -1;
        else slot[v] = -e-2; // -1 is ambiguous. Values <= -2 encode a valid partner.
        edges[g]++;
        if (e % 3) continue;
        const a = 3*ids[e], b = 3*ids[e+1], c = 3*ids[e+2], d = 3*g;
        const x = p[a]-p[d], y = p[a+1]-p[d+1], z = p[a+2]-p[d+2];
        const ux = p[b]-p[d], uy = p[b+1]-p[d+1], uz = p[b+2]-p[d+2];
        const vx = p[c]-p[d], vy = p[c+1]-p[d+1], vz = p[c+2]-p[d+2];
        volume[g] += x*(uy*vz-uz*vy)+y*(uz*vx-ux*vz)+z*(ux*vy-uy*vx);
      }
      for (let e = head[u]; e >= 0; e = link[e]) {
        const v = Math.max(ids[e],ids[next(e)]);
        const f = -slot[v]-2;
        if (f < 0) { open[g]++; continue; }
        if (e === f) continue;
        const i = e-e%3, j = f-f%3;
        const dot = fn[i]*fn[j]+fn[i+1]*fn[j+1]+fn[i+2]*fn[j+2];
        const bend = Math.sqrt(Math.max(0, (1-dot)*.5));
        if (bend < .008) continue;
        const a = 3*u, b = 3*ids[prev(f)];
        const inward = fn[i]*(p[b]-p[a])+fn[i+1]*(p[b+1]-p[a+1])+fn[i+2]*(p[b+2]-p[a+2]);
        const channel = inward > 0 ? low : high;
        channel[u] = Math.max(channel[u], bend);
        channel[v] = Math.max(channel[v], bend);
      }
    }
    // Closed or nearly closed components can be inside-out in real STLs.
    // Sheets keep their supplied orientation rather than guessing an outside.
    for (let u = 0; u < unique; u++) {
      const g = root[u], j = 3*u;
      const reversed = volume[g] < 0 && open[g] <= edges[g]*.02;
      if (reversed) { const t = high[u]; high[u] = low[u]; low[u] = t; }
      const x = normal[j], y = normal[j+1], z = normal[j+2];
      const factor = (reversed ? -1 : 1) / (Math.sqrt(x*x+y*y+z*z) || 1);
      normal[j] *= factor; normal[j+1] *= factor; normal[j+2] *= factor;
    }
  }
  creases();

  // Hemispherical accessibility from 13 pairs of opposite orthographic views.
  // A min/max depth buffer serves both views. The cosine weight suppresses
  // grazing rays, where the finite sample spacing could cause self-shadow.
  function accessibility() {
    const size = 256;
    const front = new Float32Array(size*size), back = new Float32Array(size*size);
    const projected = new Float32Array(3*unique);
    const weight = new Float32Array(unique), shade = new Float32Array(unique);
    function sample(x,y,z) {
      const length = Math.sqrt(x*x+y*y+z*z);
      x /= length; y /= length; z /= length;
      const t = Math.sqrt(x*x+y*y);
      const ux = t ? -y/t : 1, uy = t ? x/t : 0;
      const vx = -z*uy, vy = z*ux, vz = x*uy-y*ux;
      const scale = (size-2)/Math.sqrt(3);
      front.fill(-Infinity); back.fill(Infinity);
      for (let i = 0; i < p.length; i += 3) {
        const a = p[i], b = p[i+1], c = p[i+2];
        projected[i] = (a*ux+b*uy)*scale+size*.5;
        projected[i+1] = (a*vx+b*vy+c*vz)*scale+size*.5;
        projected[i+2] = a*x+b*y+c*z;
      }
      // Rasterise coverage at pixel centres, including broad low-poly faces.
      // Limit pathological overdraw on damaged meshes.
      let budget = size*size*128 + corners*3;
      for (let i = 0; i < corners && budget > 0; i += 3) {
        const a = 3*ids[i], b = 3*ids[i+1], c = 3*ids[i+2];
        const ax = projected[a], ay = projected[a+1], az = projected[a+2];
        const bx = projected[b], by = projected[b+1], bz = projected[b+2];
        const cx = projected[c], cy = projected[c+1], cz = projected[c+2];
        const xMin = Math.ceil(Math.min(ax,bx,cx)-.5), xMax = Math.floor(Math.max(ax,bx,cx)-.5);
        const yMin = Math.ceil(Math.min(ay,by,cy)-.5), yMax = Math.floor(Math.max(ay,by,cy)-.5);
        if (xMin > xMax || yMin > yMax) continue;
        const dx = bx-ax, dy = by-ay, ex = cx-ax, ey = cy-ay;
        const det = dx*ey-dy*ex;
        if (Math.abs(det) < 1e-9) continue;
        budget -= (xMax-xMin+1)*(yMax-yMin+1);
        for (let row = yMin; row <= yMax; row++) {
          const q = row+.5-ay;
          let w1 = ((xMin+.5-ax)*ey-q*ex)/det, w2 = (dx*q-dy*(xMin+.5-ax))/det;
          for (let col = xMin; col <= xMax; col++, w1 += ey/det, w2 -= dy/det) {
            if (w1 < -1e-6 || w2 < -1e-6 || w1+w2 > 1.000001) continue;
            const pixel = row*size+col, d = az+w1*(bz-az)+w2*(cz-az);
            front[pixel] = Math.max(front[pixel],d);
            back[pixel] = Math.min(back[pixel],d);
          }
        }
      }
      for (let u = 0; u < unique; u++) {
        const i = 3*u, cos = normal[i]*x+normal[i+1]*y+normal[i+2]*z;
        const w = Math.abs(cos);
        if (!w) continue;
        const pixel = Math.floor(projected[i+1])*size+Math.floor(projected[i]);
        const gap = cos > 0 ? front[pixel]-projected[i+2] : projected[i+2]-back[pixel];
        shade[u] += w*clamp((gap*w-.005)*100);
        weight[u] += w;
      }
    }
    for (let z = 0; z <= 1; z++) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
      if (z > 0 || y > 0 || (y === 0 && x > 0)) sample(x,y,z);
    }
    for (let i = 0; i < unique; i++) shade[i] /= weight[i] || 1;
    return shade;
  }
  const shade = accessibility();

  // Short-range diffusion only along the mesh. Avoid carrying a crease
  // across a large flat triangle to the other side of a base or blade.
  const w = new Float32Array(unique), rh = new Float32Array(unique);
  const rl = new Float32Array(unique), rs = new Float32Array(unique);
  for (let i = 0; i < corners; i++) {
    const u = ids[i], v = ids[next(i)], a = 3*u, b = 3*v;
    if (u === v) continue;
    const dx = p[b]-p[a], dy = p[b+1]-p[a+1], dz = p[b+2]-p[a+2];
    const k = 1/(1+12500*(dx*dx+dy*dy+dz*dz));
    w[u] += k; w[v] += k;
    rh[u] += k*high[v]; rh[v] += k*high[u];
    rl[u] += k*low[v]; rl[v] += k*low[u];
    rs[u] += k*shade[v]; rs[v] += k*shade[u];
  }
  for (let u = 0; u < unique; u++) {
    const h = (high[u]*4+rh[u])/(4+w[u]);
    const l = (low[u]*4+rl[u])/(4+w[u]);
    const occlusion = clamp((shade[u]*6+rs[u])/(6+w[u]));
    const peak = high[u]*.5 + h*.5, valley = low[u]*.5 + l*.5;
    high[u] = smooth(clamp((peak-valley*.36-.015)*3.7))*(1-.6*occlusion);
    low[u] = smooth(clamp((valley-peak*.36-.012)*3.7));
    shade[u] = occlusion;
  }
  for (let i = 0; i < n; i++) {
    const u = welded[i];
    output.ridge[i] = high[u];
    output.cavity[i] = low[u];
    output.exposure[i] = 1-shade[u];
  }
  return output;
}

if (typeof module !== 'undefined' && module.exports) module.exports = { analyseSurface11 };
