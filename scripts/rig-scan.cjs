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
  const quadrants = row => new Set(row.map(part => Number(part.x >= 0) + 2 * Number(part.z >= 0))).size;
  return {
    one: fraction(row => row.length === 1),
    two: fraction(row => row.length === 2),
    three: fraction(row => row.length === 3 && quadrants(row) === 3),
    four: fraction(row => row.length === 4 && quadrants(row) === 4),
    many: fraction(row => row.length >= 6 &&
      row.filter(part => part.x < 0).length >= 3 &&
      row.filter(part => part.x > 0).length >= 3)
  };
}

function traceLegContours(sections,height){
 const tracks=[];
 for(const [row,contours] of sections.entries()){
  const links=[],used=new Set(),advanced=new Set();
  for(const track of tracks){
   const tail=track.path.at(-1),gap=row-tail.row;
   if(gap>3)continue;
   const prev=track.path.at(-2)??tail;
   const predictedX=tail.x+(tail.x-prev.x)*.65;
   const predictedZ=tail.z+(tail.z-prev.z)*.65;
   for(const next of contours){
    const distance=Math.hypot(predictedX-next.x,predictedZ-next.z);
    // A merged torso contour must not pull two neighboring legs into the same joint.
    const change=next.area/tail.area;
    if(next.w>height*.33||next.l>height*.48||change>3.1||distance>height*(.055+gap*.027))continue;
    links.push({track,next,cost:distance/height+.023*Math.abs(Math.log(change))});
   }
  }
  links.sort((a,b)=>a.cost-b.cost);
  for(const {track,next} of links){
   if(used.has(next)||advanced.has(track))continue;
   used.add(next);advanced.add(track);track.path.push(next);
  }
  // Allow raised paws to start above the ground, but never start tracking a torso slice.
  if(row<10)for(const next of contours){
   if(!used.has(next)&&next.w<height*.26&&next.l<height*.41)tracks.push({path:[next]});
  }
 }
 return tracks.filter(track=>track.path.length>=6&&track.path.at(-1).row>=12);
}

function traceCreatureLegs(sections,height){
 const regions=Array.from({length:4},()=>[]);
 const eligible=traceLegContours(sections,height);
 for(const track of eligible){
  const path=track.path,base=path[2],last=path.at(-1);
  // Classify the leg by its attachment near the body. Paw and knee positions can cross the centreline.
  const attachment = path.slice(-3);
  const distal=path.slice(0,3);
  const distalZ=distal.reduce((sum,point)=>sum+point.z,0)/distal.length;
  const front=Math.abs(distalZ)>height*.14?distalZ>=0:attachment.filter(point=>point.z>=0).length>=2;
  const distalX=distal.reduce((sum,point)=>sum+point.x,0)/distal.length;
  const left=Math.abs(distalX)>height*.16?distalX<0:attachment.filter(point=>point.x<0).length>=2;
  const key=(front?0:2)+(left?0:1);
  const bottom=path[0].row;
  const pawArea=distal.reduce((sum,point)=>sum+point.area,0)/distal.length;
  const span=Math.min(last.row-base.row,19);
  // Long fur or torso contours can survive for many slices. At similar
  // heights prefer a substantial, persistent distal section.
  const score=span*.65-bottom*2.7+Math.min(10,Math.sqrt(pawArea)/height*62)+Math.min(5,Math.abs(distalX)/height*19);
  const root=attachment.at(-1);
  regions[key].push({path,score,paw:[distalX,distalZ],root:[root.x,root.z]});
 }
 return assignCreatureLegs(regions,height);
}

// Choose the four tracks together so fragmented contours from a single
// limb cannot supply several feet. Bound the search on noisy meshes.
function assignCreatureLegs(regions,height){
 const options=regions.map(region=>region.slice().sort((a,b)=>b.score-a.score).slice(0,6));
 const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])/height;
 let best=new Map(),bestScore=-Infinity;
 const selected=new Map();
 function search(region,sum){
  if(region===options.length){
   if(selected.size>best.size||(selected.size===best.size&&sum>bestScore)){
    best=new Map(selected);bestScore=sum;
   }
   return;
  }
  for(const candidate of options[region]){
   let penalty=0,duplicate=false;
   for(const prior of selected.values()){
    const paws=distance(candidate.paw,prior.paw),roots=distance(candidate.root,prior.root);
    if(paws<.075&&roots<.19){duplicate=true;break;}
    penalty+=Math.max(0,.17-paws)*35+Math.max(0,.12-roots)*12;
   }
   if(duplicate)continue;
   selected.set(region,candidate);
   search(region+1,sum+candidate.score-penalty);
   selected.delete(region);
  }
  if(selected.size+options.length-region-1>=best.size)search(region+1,sum);
 }
 if(height>0)search(0,0);
 return best;
}

// Assign distinct contour tracks to the two estimated ankles. A contour
// must reach the knee region before it can replace the existing fit.
function matchBipedLegs(paths, ankles, height) {
 const candidates=paths.filter(({path})=>path[0].row<=6&&path.at(-1).row>=12);
 const limit=height*.19;
 const distance=(track,ankle)=>{
  const low=track.path[Math.min(2,track.path.length-1)].point;
  return Math.hypot(low.x-ankle.x,low.z-ankle.z);
 };
 let match=null,best=Infinity;
 for(const first of candidates){
  const left=distance(first,ankles[0]);
  if(left>limit)continue;
  for(const second of candidates){
   if(first===second)continue;
   const right=distance(second,ankles[1]);
   if(right>limit||left+right>=best)continue;
   const a=first.path[0].point,b=second.path[0].point;
   if(Math.hypot(a.x-b.x,a.z-b.z)<height*.05)continue;
   best=left+right;
   match=[first.path,second.path];
  }
 }
 return match;
}

function rigAnatomyChoice(candidates, ground, heightToLength, tracedLegs = 0, breadthToLength = 1, sections = []) {
  // A low spider may rest on four feet while its other legs are held above them.
  const middle = sections.slice(8, 21);
  const raisedPairs = middle.filter(row => row.length >= 8 && row.length <= 16 &&
    row.filter(part => part.x < 0).length >= 3 && row.filter(part => part.x >= 0).length >= 3);
  const broadLowBody = breadthToLength >= 0.62 && heightToLength <= 0.47;
  const raisedArachnid = broadLowBody && raisedPairs.length >= 6;
  const arachnid = raisedArachnid || (ground.many >= 0.57 && breadthToLength >= 0.62 && heightToLength <= 0.85);
  const ranked = candidates.filter(([kind]) => kind !== 'arachnid' || arachnid);
  const planted = ground.four >= 0.42 && ground.four > ground.two;
  const raised = ground.three >= 0.42 && ground.three > ground.two && tracedLegs === 4;
  const quadruped = planted || raised;
  const biped = ground.two >= 0.57 && ground.two > ground.four && heightToLength >= 0.88;
  const single = ground.one >= 0.57 && ground.one > ground.two && ground.one > ground.four;
  let preferred = null;
  if (ranked[0][0] !== 'arachnid') {
    if (quadruped) preferred = 'creature';
    else if (biped) preferred = 'humanoid';
    else if (single && heightToLength >= 2.6) preferred = 'chain';
    else if (single && breadthToLength >= .7 && heightToLength <= .7) preferred = 'ooze';
  }
  return {
    ranked,
    raisedArachnid,
    preferred,
    support: preferred==='creature' ? 4 : preferred==='humanoid' ? 2 : single ? 1 : null,
    raised: raised && !planted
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

function radialLimbGuides(points, center, height, count = 8) {
  const bins = 72;
  const step = 2 * Math.PI / bins;
  const samples = points.map(([x, y, z]) => {
    const dx = x - center[0], dz = z - center[2];
    return { point: [x, y, z], angle: (Math.atan2(dz, dx) + 2 * Math.PI) % (2 * Math.PI),
      radius: Math.hypot(dx, dz) };
  }).filter(sample => sample.point[1] <= center[1] + height * .33);
  const maximum = Math.max(...samples.map(point => point.radius));
  if (!(maximum > 0)) return [];
  const envelope = new Float64Array(bins);
  for (const sample of samples) {
    const bin = Math.floor(sample.angle / step);
    envelope[bin] = Math.max(envelope[bin], sample.radius);
  }
  const wrappedDistance = (a, b) => Math.min(Math.abs(a - b), bins - Math.abs(a - b));
  const peaks = [];
  for (const bin of Array.from(envelope.keys()).sort((a, b) => envelope[b] - envelope[a])) {
    if (envelope[bin] < maximum * .20 || peaks.some(other => wrappedDistance(other, bin) < 4)) continue;
    peaks.push(bin);
    if (peaks.length === count) break;
  }
  const middle = points => [0, 1, 2].map(axis =>
    points.reduce((sum, point) => sum + point[axis], 0) / points.length);
  return peaks.sort((a, b) => a - b).flatMap(bin => {
    const nearby = samples.filter(sample => wrappedDistance(sample.angle / step, bin + .5) <= 3);
    const length = envelope[bin];
    const guides = [.40, .68, .94].map(fraction => {
      const target = length * fraction;
      const band = nearby.filter(sample => Math.abs(sample.radius - target) <= length * .15);
      if (band.length) return middle(band.map(sample => sample.point));
      const closest = nearby.reduce((best, sample) =>
        Math.abs(best.radius - target) <= Math.abs(sample.radius - target) ? best : sample);
      return closest.point;
    });
    return [guides];
  });
}

// Measure along the original limb, so closely spaced joints are not pulled
// farther than a long bone. Keep the endpoints pinned unless explicitly moved.
function limbRefitWeights(points, anchor) {
  const distances = [0];
  for (let i = 1; i < points.length; i++) {
    const segment = Math.hypot(...points[i].map((value, axis) => value - points[i - 1][axis]));
    distances.push(distances[i - 1] + segment);
  }
  return distances.map((distance, index) => {
    if (index === anchor) return 1;
    const end = index < anchor ? distances[0] : distances.at(-1);
    const length = Math.abs(distances[anchor] - end);
    if (length === 0) {
      const endIndex = index < anchor ? 0 : points.length - 1;
      return Math.abs(index - endIndex) / Math.abs(anchor - endIndex);
    }
    return Math.abs(distance - end) / length;
  });
}

// Compare whole adjacent bone segments. A surface hit alone can still put
// an elbow on another limb or on the opposite wall of a concavity.
function limbBendCoverage(root, point, tip, isInside) {
  const span = (start, end) => [.2, .4, .6, .8].reduce((count, fraction) =>
    count + Number(isInside(start.map((value, axis) => value + (end[axis] - value) * fraction))), 0);
  return [span(root, point), span(point, tip)];
}

function chooseLimbBend(root, current, tip, alternatives, isInside, radius) {
  const evaluate = point => Math.min(...limbBendCoverage(root, point, tip, isInside));
  const initial = evaluate(current);
  if (initial === 4) return { point: current, confidence: initial, changed: false };
  let best = current, bestCoverage = initial, bestDistance = Infinity;
  for (const point of alternatives) {
    const distance = Math.hypot(...point.map((value, axis) => value - current[axis]));
    if (distance > radius || !isInside(point)) continue;
    const coverage = evaluate(point);
    if (coverage > bestCoverage || (coverage === bestCoverage && coverage > initial && distance < bestDistance)) {
      best = point;
      bestCoverage = coverage;
      bestDistance = distance;
    }
  }
  return { point: best, confidence: bestCoverage, changed: best !== current };
}

// A valid local section has an odd count in both directions. Merge near
// duplicates where a ray passes through the shared edge of two triangles.
function rigDepthInterval(front, back, epsilon, reach) {
  function nearestInside(hits) {
    const sorted = hits.filter(hit => hit > epsilon).sort((a, b) => a - b);
    const distinct = sorted.filter((hit, index) => index === 0 || hit - sorted[index - 1] > epsilon);
    return distinct.length % 2 === 1 ? distinct[0] : Infinity;
  }
  const forward = nearestInside(front);
  const backward = nearestInside(back);
  if (forward > reach || backward > reach) return null;
  return { offset: (forward - backward) / 2 };
}

// A trial must strengthen at least one bone without weakening its neighbor
// or losing supporting silhouettes at the joint or either bone midpoint.
function improvesTrialBend(current, candidate, currentViews, candidateViews) {
  return candidate.every((count, index) => count >= current[index])
    && candidate.some((count, index) => count > current[index])
    && candidateViews.every((count, index) => count >= currentViews[index]);
}

// Keep the core moving while limiting motion driven by questionable pivots.
const idleRigSupportChains = {
  humanoid: [[15, 3, 4, 5, 19], [16, 6, 7, 8, 20], [17, 9, 10, 21], [18, 11, 12, 22]],
  creature: [[3, 4, 5], [6, 7, 8], [17, 9, 10], [18, 11, 12], [21, 20, 22]]
};

function idleJointGain(rig, joint, review, radialChains, chainOrder) {
  const chains = radialChains || (rig === 'chain' ? [chainOrder] : idleRigSupportChains[rig]);
  const chain = chains?.find(indices => indices.includes(joint));
  if (chain?.some(index => review.has(index))) return .2;
  return review.has(joint) ? .5 : 1;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { rigPartTier, rigSamplePlan, provisionalRig, scanBipedTail, rigGroundEvidence, rigAnatomyChoice, quadrupedFitHeight, traceCreatureLegs, traceLegContours, matchBipedLegs, radialLimbGuides, limbRefitWeights, chooseLimbBend, assignCreatureLegs, rigDepthInterval, limbBendCoverage, improvesTrialBend, idleJointGain };
}
