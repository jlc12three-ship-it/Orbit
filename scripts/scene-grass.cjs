function buildSceneGrass(parts, name, random, count) {
  const plan = [];
  let vertexCount = 0;
  let indexCount = 0;
  for (let i = 0; i < count; i++) {
    const angle = random() * Math.PI * 2;
    const distance = 1.25 + random() * (name === 'Forest' ? 7 : 12);
    const x = Math.sin(angle) * distance;
    const z = Math.cos(angle) * distance;
    if (name === 'Road' && Math.abs(x) < 1.55 + 0.23 * Math.sin(z)) continue;
    if (name === 'Swamp' && Math.sin(x * 2) + Math.sin(z * 3) < 0.32) continue;

    const part = parts[Math.floor(random() * parts.length)];
    const spin = random() * 6.283;
    const size = (name === 'Swamp' ? 0.65 : name === 'Forest' ? 0.23 : 0.33) * (0.5 + random());
    plan.push({ part, x, z, spin, size });
    vertexCount += part.p.length / 3;
    indexCount += part.ix.length;
  }

  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const heights = new Float32Array(vertexCount);
  const indices = vertexCount <= 65535 ? new Uint16Array(indexCount) : new Uint32Array(indexCount);
  const patches = [];
  let vertex = 0;
  let index = 0;
  for (const { part, x, z, spin, size } of plan) {
    const start = vertex;
    const sin = Math.sin(spin);
    const cos = Math.cos(spin);
    for (let j = 0; j < part.p.length; j += 3, vertex++) {
      const out = vertex * 3;
      const u = part.p[j], y = part.p[j + 1], v = part.p[j + 2];
      const nx = part.n[j], ny = part.n[j + 1], nz = part.n[j + 2];
      positions[out] = x + (u * cos - v * sin) * size;
      positions[out + 1] = y * size;
      positions[out + 2] = z + (u * sin + v * cos) * size;
      normals[out] = nx * cos - nz * sin;
      normals[out + 1] = ny;
      normals[out + 2] = nx * sin + nz * cos;
      heights[vertex] = y * size;
    }
    uvs.set(part.u, start * 2);
    for (const sourceIndex of part.ix) indices[index++] = start + sourceIndex;
    patches.push({ x, z, start, end: vertex });
  }
  return { positions, normals, uvs, heights, indices, patches };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { buildSceneGrass };
}
