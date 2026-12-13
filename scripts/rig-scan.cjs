function rigPartTier(part, body, accessory) {
  if (part === body) return 1;
  const length = body.size.length();
  if (accessory || !length) return 3;

  const gap = Math.hypot(...['x', 'y', 'z'].map(axis => Math.max(
    0,
    body.bounds.min[axis] - part.bounds.max[axis],
    part.bounds.min[axis] - body.bounds.max[axis]
  )));
  const relativeArea = part.area / body.area;
  const relativeLength = part.size.length() / length;
  if (gap <= length * 0.08 && relativeArea >= 0.025 && relativeLength >= 0.15) return 2;
  return 3;
}

function rigSamplePlan(parts, budget = 6000) {
  const visible = parts.filter(part => part.visible);
  let included = visible.filter(part => part.fit);
  if (!included.length) {
    const bestTier = visible.reduce((best, part) => Math.min(best, part.tier), Infinity);
    included = visible.filter(part => part.tier === bestTier);
  }

  // Parts arrive in surface-area order. Cap the worst case for fragmented meshes.
  included = included.slice(0, Math.floor(budget / 4));
  const weight = part => Math.sqrt(part.area);
  const totalWeight = included.reduce((sum, part) => sum + weight(part), 0);
  const remaining = budget - included.length * 4;
  return included.map(part => ({
    part,
    count: Math.min(part.count, 4 + Math.floor(remaining * (
      totalWeight ? weight(part) / totalWeight : 1 / included.length
    )))
  }));
}

function provisionalRig(candidates, { feet2, feet4, upright }) {
  const [[first, score] = [], [second, alternate] = []] = candidates;
  if (score < 48 || score - alternate >= 8 ||
      !['humanoid', 'creature'].includes(first) ||
      !['humanoid', 'creature'].includes(second)) return null;
  return upright >= 0.45 && feet2 >= 0.25 && feet4 < 0.45
    ? 'humanoid'
    : first;
}

function scanBipedTail(samples, pelvis, coreDepth, scale) {
  const [mid, hip] = pelvis;
  const [width, height, depth] = scale;
  if (depth < height * 0.22 || width <= 0) return [];
  const found = [];
  for (const side of [-1, 1]) {
    const bands = Array.from({ length: 8 }, () => []);
    for (const point of samples) {
      const [x, y, z] = point;
      const offset = (z - coreDepth) * side * depth / height;
      const band = Math.floor(offset / 0.045);
      if (band >= 0 && band < bands.length && y > hip - 0.17 && y < hip + 0.19) {
        bands[band].push(point);
      }
    }
    const trace = [];
    for (let i = 2; i < bands.length; i++) {
      const band = bands[i];
      if (band.length < 4) break;
      const xs = band.map(point => point[0]);
      const ys = band.map(point => point[1]);
      const span = (Math.max(...xs) - Math.min(...xs)) * width / height;
      const x = (Math.max(...xs) + Math.min(...xs)) / 2;
      const y = (Math.max(...ys) + Math.min(...ys)) / 2;
      if (span > 0.19 || Math.abs(x - mid) * width / height > 0.19 ||
          Math.max(...ys) - Math.min(...ys) > 0.24 ||
          (trace.length && Math.abs(y - trace.at(-1)[1]) > 0.10)) break;
      trace.push([x, y, band.reduce((sum, point) => sum + point[2], 0) / band.length]);
    }
    if (trace.length >= 4) found.push([trace[0], trace[Math.floor(trace.length / 2)], trace.at(-1)]);
  }
  return found.length === 1 ? found[0] : [];
}

// Count supports that survive into neighboring slices. A raised prop or a
// split contour can create an extra island for a single slice.
function rigGroundEvidence(sections, height) {
  const rows = sections.slice(1, 10);
  const reach = height * 0.06;
  const compact = rows.map(row => row.filter(part =>
    part.w < height * 0.26 && part.l < height * 0.31
  ));
  function matchRows(row, neighbor) {
    const limit = reach ** 2;
    const pairs = row.flatMap((part, index) => neighbor.flatMap((other, otherIndex) => {
      const distance = (part.x - other.x) ** 2 + (part.z - other.z) ** 2;
      return distance <= limit ? [{ index, otherIndex, distance }] : [];
    })).sort((a, b) => a.distance - b.distance);
    const matched = new Set();
    const used = new Set();
    for (const { index, otherIndex } of pairs) {
      if (matched.has(index) || used.has(otherIndex)) continue;
      matched.add(index);
      used.add(otherIndex);
    }
    return matched;
  }
  const supports = compact.slice(1, -1).map((row, index) => {
    const before = matchRows(row, compact[index]);
    const after = matchRows(row, compact[index + 2]);
    return row.filter((_, i) => before.has(i) && after.has(i));
  });
  const fraction = predicate => supports.filter(predicate).length / Math.max(1, supports.length);
  return {
    two: fraction(row => row.length === 2),
    four: fraction(row => row.length === 4 &&
      new Set(row.map(part => Number(part.x >= 0) + 2 * Number(part.z >= 0))).size === 4),
    many: fraction(row => row.length >= 6 &&
      row.filter(part => part.x < 0).length >= 3 &&
      row.filter(part => part.x > 0).length >= 3)
  };
}

function rigAnatomyChoice(candidates, ground, heightToLength) {
  const arachnid = ground.many >= 0.57 && heightToLength <= 0.85;
  const ranked = candidates.filter(([kind]) => kind !== 'arachnid' || arachnid);
  const quadruped = ground.four >= 0.42 && ground.four > ground.two;
  return {
    ranked,
    preferred: quadruped && ranked[0][0] !== 'arachnid' ? 'creature' : null
  };
}

function quadrupedFitHeight(sections, height) {
  const torsoRows = sections.slice(10).flat().filter(part =>
    part.l >= height * 0.34 && part.w >= height * 0.16 && part.area >= height * height * 0.085
  );
  if (!torsoRows.length) return height;
  const deck = Math.max(...torsoRows.map(part => part.row)) / 36;
  return height * Math.min(1, Math.max(0.65, deck + 0.13));
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { rigPartTier, rigSamplePlan, provisionalRig, scanBipedTail, rigGroundEvidence, rigAnatomyChoice, quadrupedFitHeight };
}
