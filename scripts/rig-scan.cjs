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

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { rigPartTier, rigSamplePlan };
}
