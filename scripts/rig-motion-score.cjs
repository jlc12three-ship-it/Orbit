// Standalone because the renderer serialises this function into a worker.
// All coordinates are in mesh space. Evidence names map to original vertex IDs,
// never to driver IDs. Reusing one set of regions across proposals lets a test
// spot a convincing guide attached to the wrong piece of geometry.
function orbitMotionScore(input) {
  const fail = reason => ({ valid: false, score: 0, issues: [reason], weak: [], probes: [], sampleCount: 0, independent: 0 });
  if (!input) return fail('Missing motion test input');
  const {rest, weights, owners, parents, joints, names, profile, evidence = {}} = input;
  const index = input.index?.array ?? input.index;
  const count = rest?.length / 3;
  const jointCount = joints?.length;
  if (!Number.isInteger(count) || count < 1 || !jointCount || jointCount > 256 ||
      weights?.length !== 4 * count || owners?.length !== weights.length ||
      !parents || !names || (index && index.length % 3)) return fail('Incomplete motion test inputs');
  const xyz = p => p && [p[0] ?? p.x, p[1] ?? p.y, p[2] ?? p.z];
  const points = Array.from(joints, p => xyz(p && Object.hasOwn(p, 'point') ? p.point : p));
  const active = i => i >= 0 && i < jointCount && !!points[i];
  const tag = new Map();
  for (let i = 0; i < jointCount; i++) if (active(i)) {
    if (!points[i].every(Number.isFinite)) return fail('Invalid joint position');
    if (names[i]) tag.set(names[i], i);
    let n = i;
    for (let depth = 0; n != null && n !== -1; depth++) {
      if (depth >= jointCount || !Number.isInteger(n) || !active(n)) return fail('Invalid joint hierarchy');
      n = parents[n];
    }
  }
  const up = xyz(input.up || [0, 0, 1]);
  const upLen = Math.hypot(...up);
  if (!upLen || !Number.isFinite(upLen)) return fail('Invalid up direction');
  const [ux, uy, uz] = up.map(x => x / upLen);
  const trials = [], missing = [];
  const add = (root, end, grounded = false, baseOnly = false, alternate = '') => {
    const driver = tag.get(root);
    const terminal = tag.has(end) ? end : alternate;
    if (driver !== undefined && tag.has(terminal)) {
      // When the outer digit is missing, still test the independently found
      // hand or foot against its proximal driver using the wrist/ankle guide.
      trials.push({root, end: evidence?.[end]?.length ? end : terminal, joint: driver, grounded, baseOnly});
    } else if (evidence?.[end]?.length) {
      missing.push({end, joint: driver ?? tag.get(terminal)});
    }
  };
  for (const side of ['Left ', 'Right ']) {
    add(side + 'Shoulder', side + 'Hand', false, false, side + 'Wrist');
    add(side + 'Hip', side + 'Toes', true, false, side + 'Ankle');
    add(side + 'Foreleg', side + 'Front Paw', true);
    add(side + 'Hind Hip', side + 'Rear Paw', true);
  }
  for (const name of tag.keys()) if (/ Base$/.test(name) && name !== 'Tail Base') {
    add(name, name.slice(0, -4) + 'Tip', name.startsWith('Leg '));
  }
  if (profile === 'chain') {
    const ordered = [...tag.keys()].filter(k => /^Chain \d+$/.test(k)).sort((a, b) => +a.slice(6) - +b.slice(6));
    if (ordered.length > 1) {
      const end = ordered[ordered.length - 1];
      for (const i of new Set([0, Math.floor(ordered.length * 0.5)])) add(ordered[i], end, true, true);
    }
  }
  if (profile === 'ooze') {
    add('Core', 'Crown', true, true);
    add('Left Edge', 'Left Edge', true);
    add('Right Edge', 'Right Edge', true);
  }
  if (tag.has('Head') && evidence?.Head?.length && profile === 'humanoid') add('Head', 'Head');
  if (!trials.length) return fail('No articulated regions to test');

  // Use whole triangles so an edge never crosses a skipped face. Explicit
  // witnesses are added separately and cannot create synthetic test edges.
  const faces = Math.floor((index ? index.length : count) / 3);
  const limit = Math.min(4096, Math.max(1, Math.floor(Number(input.maxFaces) || 1200)));
  let nFaces = Math.min(faces, limit);
  // Mirror sample positions about the middle of the face list, including
  // exact half-step ties, so reversing triangle order tests the same faces.
  if (nFaces > 1 && nFaces % 2 && !(faces % 2)) nFaces--;
  const ids = [];
  for (let i = 0; i < nFaces; i++) {
    const rank = Math.min(i, nFaces-1-i);
    const face = Math.floor((rank + 0.5) * faces / nFaces);
    const off = (rank===i ? face : faces-1-face) * 3;
    for (let k = off; k < off + 3; k++) ids.push(index ? index[k] : k);
  }
  if (!index && faces === 0) for (let i = 0; i < count; i++) ids.push(i);
  if (!ids.length) return fail('Empty motion sample');
  const sampled = ids.length;
  const regions = new Map();
  const targets = new Set([...trials.map(t => t.end), ...missing.map(t => t.end),
    'Head', 'Chest', 'Front Body', 'Body', 'Base', 'Root']);
  for (const name of targets) {
    const list = evidence?.[name];
    if (!list?.length) continue;
    const sites = [];
    const n = Math.min(list.length, 96);
    for (let i = 0; i < n; i++) {
      const id = list[Math.floor((i + .5) * list.length / n)];
      if (!Number.isInteger(id) || id < 0 || id >= count) return fail('Unmatched motion evidence');
      sites.push(ids.length);
      ids.push(id);
    }
    regions.set(name, { sites, independent: true });
  }
  const height = new Float64Array(ids.length);
  let lo = Infinity, hi = -Infinity;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let s = 0; s < ids.length; s++) {
    const id = ids[s];
    if (!Number.isInteger(id) || id < 0 || id >= count) return fail('Invalid mesh index');
    let sum = 0;
    for (let slot = 4 * id; slot < 4 * id + 4; slot++) {
      const w = weights[slot];
      if (!Number.isFinite(w) || w < 0 || (w > 0 && !active(owners[slot]))) return fail('Invalid skin influence');
      sum += w;
    }
    if (Math.abs(sum - 1) > 0.001) return fail('Unnormalised skin weights');
    const p = 3 * id;
    for (let k = 0; k < 3; k++) {
      const v = rest[p + k];
      if (!Number.isFinite(v)) return fail('Invalid vertex position');
      min[k] = Math.min(min[k], v);
      max[k] = Math.max(max[k], v);
    }
    height[s] = rest[p]*ux + rest[p+1]*uy + rest[p+2]*uz;
    lo = Math.min(lo, height[s]);
    hi = Math.max(hi, height[s]);
  }
  const span = Math.hypot(...max.map((v, i) => v - min[i]));
  if (!(span > 0) || !Number.isFinite(span)) return fail('No measurable mesh span');
  const hasGround = hi - lo > .08 * span;
  const floor = lo + .025 * (hi - lo);
  // A local surface neighbourhood is only a consistency check. A wrong
  // skeleton and its own weights can agree perfectly. Prefer independent sites.
  for (const name of targets) {
    if (!tag.has(name) || regions.has(name)) continue;
    // Torso pivots are buried between limbs. The nearest outer surface can
    // belong to an arm, a fur mantle or an overlapping front leg.
    if (name === 'Chest' || name === 'Front Body' || name === 'Body') continue;
    const [x, y, z] = points[tag.get(name)];
    const sites = [], dist = [];
    for (let s = 0; s < sampled; s++) {
      const p = ids[s] * 3;
      const d = (rest[p]-x)**2 + (rest[p+1]-y)**2 + (rest[p+2]-z)**2;
      if (sites.length === 12 && d >= dist[11]) continue;
      let k = sites.length;
      while (k && d < dist[k-1]) k--;
      sites.splice(k, 0, s);
      dist.splice(k, 0, d);
      if (sites.length > 12) { sites.pop(); dist.pop(); }
    }
    const nearest = sites.filter((_, k) => dist[k] <= dist[0] + (.025 * span)**2);
    regions.set(name, { sites: nearest, independent: false });
  }

  const clamp = v => Math.max(0, Math.min(1, v));
  const median = (values, sites) => {
    const a = sites.map(i => values[i]).sort((x,y) => x-y);
    return .5 * (a[Math.floor(a.length/2)] + a[(a.length-1) >> 1]);
  };
  const angle = Math.PI / 36;
  const sine = Math.sin(angle), oneMinusCos = 1 - Math.cos(angle);
  const rms = 2 * Math.sin(.5 * angle) * Math.sqrt(2/3);
  const influences = new Float64Array(ids.length);
  const displacement = new Float64Array(ids.length);
  const probes = [], weak = [], issues = [];
  let sum = 0, total = 0, worst = 0, independent = 0;
  for (const {end, joint} of missing) {
    if (joint !== undefined) weak.push(joint);
    issues.push('No available driver for ' + end);
    total += 3;
    sum += 3;
    worst = 1;
  }
  for (const {joint, root, end, grounded, baseOnly} of trials) {
    // Rotating one parent rotates its entire subtree about the same pivot.
    // With linear blend skinning, only the total subtree weight matters.
    const subtree = new Uint8Array(jointCount);
    for (let j = 0; j < jointCount; j++) if (active(j)) {
      for (let k = j; active(k); k = parents[k]) {
        if (k === joint) { subtree[j] = 1; break; }
      }
    }
    const [px,py,pz] = points[joint];
    let ground = 0, peak = 0;
    for (let s = 0; s < ids.length; s++) {
      const id = ids[s], p = 3*id;
      let mass = 0;
      for (let slot = 4*id; slot < 4*id+4; slot++) if (subtree[owners[slot]]) mass += weights[slot];
      influences[s] = mass;
      const radius = Math.sqrt((rest[p]-px)**2 + (rest[p+1]-py)**2 + (rest[p+2]-pz)**2);
      // Exact RMS over six +/-5 degree probes about the three coordinate axes.
      const motion = rms * radius * mass / span;
      displacement[s] = motion;
      peak = Math.max(peak, motion);
      if (!grounded && hasGround && height[s] <= floor) ground = Math.max(ground, motion);
    }
    const target = regions.get(end);
    const signal = median(influences, target.sites);
    const motion = median(displacement, target.sites);
    let leakage = 0, leakRegion = '', witnessLeak = false;
    for (const [key, region] of regions) {
      if (key === end || (baseOnly && key !== 'Root' && key !== 'Base')) continue;
      if (key === 'Head' && profile === 'crab') continue;
      const spilled = median(influences, region.sites);
      if (spilled > leakage) { leakage = spilled; leakRegion = key; witnessLeak = region.independent; }
    }
    // For edge e=b-a, its moved vector is e+(R-I)z, where
    // z=mass_b*(b-pivot)-mass_a*(a-pivot). Probe both signs about e cross z.
    // This axis maximises first-order stretch and is independent of mesh axes.
    let stretch = 0, strained = 0, measured = 0;
    for (let s = 0; s < 3*nFaces; s++) {
      const t = s % 3 === 2 ? s-2 : s+1;
      const ma = influences[s], mb = influences[t];
      if (Math.abs(ma - mb) < 1e-5) continue;
      const a = ids[s]*3, b = ids[t]*3;
      const x = rest[b] - rest[a], y = rest[b+1] - rest[a+1], z = rest[b+2] - rest[a+2];
      const len2 = x*x + y*y + z*z;
      if (len2 < 1e-10 * span*span) continue;
      const dx = x*mb + (mb-ma)*(rest[a]-px);
      const dy = y*mb + (mb-ma)*(rest[a+1]-py);
      const dz = z*mb + (mb-ma)*(rest[a+2]-pz);
      const base = len2 + 2*oneMinusCos * (dx*(dx-x) + dy*(dy-y) + dz*(dz-z));
      const wiggle = 2*sine*Math.sqrt((x*dy-y*dx)**2 + (y*dz-z*dy)**2 + (z*dx-x*dz)**2);
      const change = Math.max(Math.sqrt(Math.max(0, base+wiggle))-Math.sqrt(len2),
        Math.sqrt(len2)-Math.sqrt(Math.max(0, base-wiggle)));
      // Avoid magnifying sub-pixel changes on tiny facets of dense meshes.
      const strain = change / Math.max(.0025*span, Math.sqrt(len2));
      stretch = Math.max(stretch, strain);
      measured++;
      if (strain > .16) strained++;
    }
    const frozen = peak < .0001 || (root !== end && motion < .0001);
    const miss = frozen ? 1 : clamp((.87 - signal) / .85);
    const leak = clamp((leakage-.08)/.72);
    const drift = clamp((ground-.00035)/.004);
    // Keep an isolated spike in the diagnostics without treating a single
    // skinny facet as proof of a failed limb on heavily tessellated scans.
    const distortion = .2*clamp((stretch-.12)/1.5) + .8*clamp(6*strained/Math.max(measured,24));
    const penalty = clamp(.73*miss + .46*leak + .22*drift + .22*distortion);
    const weight = target.independent ? 3 : witnessLeak ? 2 : 1;
    if (target.independent) independent++;
    const reasons = [];
    if (frozen) reasons.push('no measurable movement');
    else if (signal < .45) reasons.push('weak response at ' + end);
    if (leakage > .45) reasons.push('also drives ' + leakRegion);
    if (ground > .002) reasons.push('moves ground contacts');
    if (stretch > 2.5 || strained > Math.max(4, .18*measured)) reasons.push('high edge strain');
    if (reasons.length) {
      weak.push(joint);
      issues.push(root + ' - ' + reasons.join(', '));
    }
    probes.push({ joint, name: root, target: end, independent: target.independent,
      signal, motion, leakage, leakRegion, stretch, strained, measured, ground, frozen, penalty });
    total += weight;
    sum += weight*penalty;
    worst = Math.max(worst, penalty);
  }
  const score = 100 * clamp(1 - .7 * sum / total - .3 * worst);
  return { valid: true, score, issues, weak, probes, sampleCount: ids.length, independent };
}

module.exports = { orbitMotionScore };
