function overlapWorldPositions(mesh) {
  const { positions, matrix } = mesh;
  const world = new Float64Array(positions.length);
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i], y = positions[i + 1], z = positions[i + 2];
    world[i] = matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12];
    world[i + 1] = matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13];
    world[i + 2] = matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14];
  }
  return world;
}

function overlapAttribute(array, stride = 3) {
  return {
    array, count: array.length / stride,
    getX: index => array[index * stride],
    getY: index => array[index * stride + 1],
    getZ: index => array[index * stride + 2],
  };
}

function overlapSegmentDistance(px, py, pz, x, y, z, dx, dy, dz) {
  const length = dx * dx + dy * dy + dz * dz;
  const t = length ? Math.max(0, Math.min(1, ((px - x) * dx + (py - y) * dy + (pz - z) * dz) / length)) : 0;
  return (px - x - dx * t) ** 2 + (py - y - dy * t) ** 2 + (pz - z - dz * t) ** 2;
}

function overlapTriangleDistance(px, py, pz, data, a, b, c) {
  const ax = data[a], ay = data[a + 1], az = data[a + 2];
  const bx = data[b], by = data[b + 1], bz = data[b + 2];
  const cx = data[c], cy = data[c + 1], cz = data[c + 2];
  const ux = bx - ax, uy = by - ay, uz = bz - az;
  const vx = cx - ax, vy = cy - ay, vz = cz - az;
  const wx = px - ax, wy = py - ay, wz = pz - az;
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const area = nx * nx + ny * ny + nz * nz;
  if (area > 0) {
    const u = ((wy * vz - wz * vy) * nx + (wz * vx - wx * vz) * ny + (wx * vy - wy * vx) * nz) / area;
    const v = ((uy * wz - uz * wy) * nx + (uz * wx - ux * wz) * ny + (ux * wy - uy * wx) * nz) / area;
    if (u >= 0 && v >= 0 && u + v <= 1) return (wx * nx + wy * ny + wz * nz) ** 2 / area;
  }
  return Math.min(
    overlapSegmentDistance(px, py, pz, ax, ay, az, ux, uy, uz),
    overlapSegmentDistance(px, py, pz, ax, ay, az, vx, vy, vz),
    overlapSegmentDistance(px, py, pz, bx, by, bz, cx - bx, cy - by, cz - bz),
  );
}

function measureOverlapSurfaces(primary, reference) {
  const source = overlapWorldPositions(primary);
  const target = overlapWorldPositions(reference);
  const targetIndices = reference.indices;
  const tree = buildMeshPickingIndex(overlapAttribute(target), targetIndices && overlapAttribute(targetIndices, 1));
  if (!tree.root) throw Error('The comparison model has no faces.');
  const sourceIndices = primary.indices;
  const count = Math.floor((sourceIndices?.length ?? source.length / 3) / 3);
  const distances = new Float32Array(count);

  for (let face = 0; face < count; face++) {
    const corner = face * 3;
    const a = 3 * (sourceIndices ? sourceIndices[corner] : corner);
    const b = 3 * (sourceIndices ? sourceIndices[corner + 1] : corner + 1);
    const c = 3 * (sourceIndices ? sourceIndices[corner + 2] : corner + 2);
    const x = (source[a] + source[b] + source[c]) / 3;
    const y = (source[a + 1] + source[b + 1] + source[c + 1]) / 3;
    const z = (source[a + 2] + source[b + 2] + source[c + 2]) / 3;
    let best = Infinity;
    function visit(node) {
      const box = node.box;
      const lower = Math.max(box[0] - x, x - box[3], 0) ** 2 +
        Math.max(box[1] - y, y - box[4], 0) ** 2 + Math.max(box[2] - z, z - box[5], 0) ** 2;
      if (lower >= best) return;
      if (node.left) {
        visit(node.left);
        visit(node.right);
        return;
      }
      for (let i = node.start; i < node.end; i++) {
        const j = tree.faces[i] * 3;
        const da = 3 * (targetIndices ? targetIndices[j] : j);
        const db = 3 * (targetIndices ? targetIndices[j + 1] : j + 1);
        const dc = 3 * (targetIndices ? targetIndices[j + 2] : j + 2);
        best = Math.min(best, overlapTriangleDistance(x, y, z, target, da, db, dc));
      }
    }
    visit(tree.root);
    distances[face] = Math.sqrt(best);
  }
  return distances;
}
