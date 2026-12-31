function buildMeshPickingIndex(position, index) {
  const count = Math.floor((index?.count ?? position.count) / 3);
  const faces = new Uint32Array(count);
  const BoundsArray = position.array instanceof Float32Array ? Float32Array : Float64Array;
  const bounds = new BoundsArray(count * 6);
  // Explicit coordinate access keeps hot getter call sites monomorphic and
  // works with normalized, interleaved and custom BufferAttribute adapters.
  for (let face = 0; face < count; face++) {
    faces[face] = face;
    const corner = face * 3, offset = face * 6;
    const a = index ? index.getX(corner) : corner;
    const b = index ? index.getX(corner + 1) : corner + 1;
    const c = index ? index.getX(corner + 2) : corner + 2;
    const ax = position.getX(a), bx = position.getX(b), cx = position.getX(c);
    const ay = position.getY(a), by = position.getY(b), cy = position.getY(c);
    const az = position.getZ(a), bz = position.getZ(b), cz = position.getZ(c);
    bounds[offset] = Math.min(ax, bx, cx);
    bounds[offset + 1] = Math.min(ay, by, cy);
    bounds[offset + 2] = Math.min(az, bz, cz);
    bounds[offset + 3] = Math.max(ax, bx, cx);
    bounds[offset + 4] = Math.max(ay, by, cy);
    bounds[offset + 5] = Math.max(az, bz, cz);
  }

  function build(start, end) {
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = start; i < end; i++) {
      const offset = faces[i] * 6;
      box[0] = Math.min(box[0], bounds[offset]);
      box[1] = Math.min(box[1], bounds[offset + 1]);
      box[2] = Math.min(box[2], bounds[offset + 2]);
      box[3] = Math.max(box[3], bounds[offset + 3]);
      box[4] = Math.max(box[4], bounds[offset + 4]);
      box[5] = Math.max(box[5], bounds[offset + 5]);
    }
    if (end - start <= 24) return { box, start, end };
    let axis = 0;
    for (let i = 1; i < 3; i++) {
      if (box[i + 3] - box[i] > box[axis + 3] - box[axis]) axis = i;
    }
    const plane = box[axis] + box[axis + 3];
    let split = start;
    for (let i = start; i < end; i++) {
      const offset = faces[i] * 6 + axis;
      if (bounds[offset] + bounds[offset + 3] < plane) {
        const face = faces[i];
        faces[i] = faces[split];
        faces[split++] = face;
      }
    }
    // A balanced split bounds the recursion even on badly clustered meshes.
    const minimum = (end - start) / 8;
    if (split - start < minimum || end - split < minimum) split = (start + end) >>> 1;
    return { box, left: build(start, split), right: build(split, end) };
  }

  return { faces, root: count ? build(0, count) : null };
}

function visitMeshPickingIndex(tree, ray, visitFace) {
  if (!tree.root) return;
  const { origin, direction } = ray;
  const starts = [origin.x, origin.y, origin.z];
  const steps = [direction.x, direction.y, direction.z];
  let best = Infinity;
  function entry(box) {
    let near = 0, far = Infinity;
    for (let axis = 0; axis < 3; axis++) {
      const start = starts[axis], step = steps[axis];
      if (step === 0) {
        if (start < box[axis] || start > box[axis + 3]) return Infinity;
        continue;
      }
      const a = (box[axis] - start) / step;
      const b = (box[axis + 3] - start) / step;
      near = Math.max(near, Math.min(a, b));
      far = Math.min(far, Math.max(a, b));
      if (near > far) return Infinity;
    }
    return near;
  }
  function walk(node, distance) {
    if (!Number.isFinite(distance) || distance * distance > best * (1 + 1e-12) + 1e-12) return;
    if (!node.left) {
      for (let i = node.start; i < node.end; i++) best = visitFace(tree.faces[i]);
      return;
    }
    const left = entry(node.left.box), right = entry(node.right.box);
    if (left <= right) {
      walk(node.left, left);
      walk(node.right, right);
    } else {
      walk(node.right, right);
      walk(node.left, left);
    }
  }
  walk(tree.root, entry(tree.root.box));
}

function visitNearestMeshFaces(tree, point, visitFace) {
  if (!tree.root) return Infinity;
  const coordinates = [point.x, point.y, point.z];
  let best = Infinity;
  function distanceToBox(box) {
    let squared = 0;
    for (let axis = 0; axis < 3; axis++) {
      const gap = Math.max(box[axis] - coordinates[axis], coordinates[axis] - box[axis + 3], 0);
      squared += gap * gap;
    }
    return squared;
  }
  function walk(node, distance) {
    if (distance > best) return;
    if (!node.left) {
      for (let i = node.start; i < node.end; i++) best = Math.min(best, visitFace(tree.faces[i]));
      return;
    }
    const left = distanceToBox(node.left.box), right = distanceToBox(node.right.box);
    if (left <= right) {
      walk(node.left, left);
      walk(node.right, right);
    } else {
      walk(node.right, right);
      walk(node.left, left);
    }
  }
  walk(tree.root, distanceToBox(tree.root.box));
  return best;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { buildMeshPickingIndex, visitMeshPickingIndex, visitNearestMeshFaces };
}
