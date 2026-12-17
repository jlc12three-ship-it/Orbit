// This function is inserted verbatim into the viewer. Keep all helpers local.
// Input is an unindexed XYZ triangle stream. All coordinates and directions
// returned are in the same space as the input. No OBJ object names are needed.
function orbitPairedGuide(positions) {
  if (!positions || !positions.length || positions.length % 9 ||
      positions.length > 150000 * 9 || positions.length < 5 * 50 * 3) return null;
  const p = positions instanceof Float32Array ? positions : Float32Array.from(positions);
  const count = p.length / 3;
  const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const sub = (a,b) => [a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const mid = (a,b) => [(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2];
  const mul = (a,t) => [a[0]*t,a[1]*t,a[2]*t];
  const length = a => Math.hypot(...a);
  const norm = a => mul(a,1/length(a));
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const project = (i,v) => p[i*3]*v[0]+p[i*3+1]*v[1]+p[i*3+2]*v[2];

  // Weld only identical coordinates. A tolerance can accidentally join
  // opposing folds in a sleeve. Negative zero and positive zero are equal.
  const bits = new Uint32Array(p.buffer,p.byteOffset,p.length);
  const bucket = new Uint32Array(2 ** Math.ceil(Math.log2(count*2)));
  const mask = bucket.length-1;
  const welded = new Uint32Array(count);
  const parent = new Int32Array(count);
  function root(i) {
    while (parent[i]>=0) {
      const j = parent[i];
      if (parent[j]>=0) parent[i]=parent[j];
      i=j;
    }
    return i;
  }
  function link(a,b) {
    a=root(a);
    b=root(b);
    if (a===b) return;
    if (parent[a]>parent[b]) [a,b]=[b,a];
    parent[a]+=parent[b];
    parent[b]=a;
  }
  let probes=0;
  for (let i=0;i<count;i++) {
    const k=3*i, x=p[k], y=p[k+1], z=p[k+2];
    if (!Number.isFinite(x+y+z)) return null;
    let h=Math.imul(x===0?0:bits[k],73856093) ^ Math.imul(y===0?0:bits[k+1],19349663) ^ Math.imul(z===0?0:bits[k+2],83492791);
    h=Math.imul(h^(h>>>16),0x45d9f3b);
    h=(h^(h>>>16))&mask;
    while (bucket[h]) {
      const j=(bucket[h]-1)*3;
      if (x===p[j] && y===p[j+1] && z===p[j+2]) break;
      if (++probes>count*16) return null;
      h=(h+1)&mask;
    }
    if (!bucket[h]) {
      bucket[h]=i+1;
      parent[i]=-1;
    }
    welded[i]=bucket[h]-1;
    if (i%3===2) {
      link(welded[i-2],welded[i-1]);
      link(welded[i-2],welded[i]);
    }
  }

  // A specialised solver for detached, mirrored limbs. Reject a single
  // fused surface, many fragments or very expensive matching problems.
  const groups=new Map();
  for (let i=0;i<count;i++) if (parent[i]<=-50) {
    if (groups.size===64) return null;
    groups.set(i,{id:i,indices:[],center:[0,0,0]});
  }
  if (groups.size<5) return null;
  const low=[Infinity,Infinity,Infinity], high=[-Infinity,-Infinity,-Infinity];
  for (let i=0;i<count;i++) if (welded[i]===i) {
    const part=groups.get(root(i));
    if (part) part.indices.push(i);
    for (let c=0;c<3;c++) {
      const x=p[i*3+c];
      low[c]=Math.min(low[c],x);
      high[c]=Math.max(high[c],x);
      if (part) part.center[c]+=x;
    }
  }
  const span=length(sub(high,low));
  if (!(span>0)) return null;
  const parts=[...groups.values()];
  for (const g of parts) g.center=mul(g.center,1/g.indices.length);
  function range(part,axis) {
    let lo=Infinity,hi=-Infinity;
    for (const i of part.indices) {
      const d=project(i,axis);
      lo=Math.min(lo,d);
      hi=Math.max(hi,d);
    }
    return {lo,hi,size:hi-lo,center:(hi+lo)/2};
  }

  // Measure the actual reflected shape. Equal dimensions alone allow an
  // unrelated prop to stand in for a limb. Cap pair comparisons globally.
  let budget=12000000;
  function mismatch(a,b,center,axis) {
    let total=0;
    for (const i of a.indices) {
      const d=2*(project(i,axis)-dot(axis,center));
      const x=p[i*3]-d*axis[0],y=p[i*3+1]-d*axis[1],z=p[i*3+2]-d*axis[2];
      let best=Infinity;
      for (const j of b.indices) {
        const u=p[j*3]-x,v=p[j*3+1]-y,w=p[j*3+2]-z;
        best=Math.min(best,u*u+v*v+w*w);
      }
      total+=Math.sqrt(best);
      if (total>span*.01*a.indices.length) return Infinity;
    }
    return total/(span*a.indices.length);
  }
  const pairs=[];
  for (let i=0;i<parts.length;i++) for (let j=i+1;j<parts.length;j++) {
    const a=parts[i],b=parts[j],n=a.indices.length,m=b.indices.length;
    if (Math.min(n,m)<Math.max(n,m)*.95) continue;
    const across=sub(b.center,a.center);
    if (length(across)<.05*span) continue;
    const axis=norm(across),center=mid(a.center,b.center);
    if (range(a,axis).size<.035*span || range(b,axis).size<.035*span) continue;
    budget-=2*n*m;
    if (budget<0) return null;
    const error=Math.max(mismatch(a,b,center,axis),mismatch(b,a,center,axis));
    if (error<=.01) pairs.push({a,b,center,axis,error});
  }
  if (pairs.length<2 || pairs.length>24) return null;
  function quantile(sorted,t) {
    const u=(sorted.length-1)*t, i=Math.floor(u);
    return sorted[i]+(sorted[Math.ceil(u)]-sorted[i])*(u-i);
  }
  const projected=(part,axis)=>part.indices.map(i=>project(i,axis)).sort((a,b)=>a-b);
  function toeOffset(leg,up,front) {
    const depths=projected(leg,up);
    const lo=quantile(depths,.25),hi=quantile(depths,.75);
    let near=0,far=0,n=0,m=0;
    for (const i of leg.indices) {
      const z=project(i,up);
      if (z<=lo) { near+=project(i,front);n++; }
      if (z>=hi) { far+=project(i,front);m++; }
    }
    return near/n-far/m;
  }

  // Search both roles for each pair, without assuming a world up axis.
  const choices=[];
  for (const arms of pairs) for (const legs of pairs) {
    if (arms===legs || Math.abs(dot(arms.axis,legs.axis))<.985 ||
        [arms.a,arms.b].some(a=>a===legs.a || a===legs.b)) continue;
    let right=arms.axis;
    const delta=sub(arms.center,legs.center);
    if (length(delta)<.14*span || Math.abs(dot(norm(delta),right))>.12) continue;
    const up=norm(sub(delta,mul(right,dot(delta,right))));
    let front=norm(cross(up,right));
    const armWidth=range(arms.a,right).size,legHeight=range(legs.a,up).size;
    if (armWidth<.12*span || armWidth<1.6*Math.max(range(arms.a,up).size,range(arms.a,front).size) ||
        legHeight<1.35*range(legs.a,right).size) continue;
    const l=toeOffset(legs.a,up,front),r=toeOffset(legs.b,up,front);
    // Featureless symmetric pegs don't resolve which direction is forward.
    if (Math.min(Math.abs(l),Math.abs(r))<span*.003 || Math.sign(l)!==Math.sign(r)) continue;
    if (l<0) { right=mul(right,-1);front=mul(front,-1); }
    let floor=Infinity;
    for (let i=0;i<count;i++) if (welded[i]===i) floor=Math.min(floor,project(i,up));
    if (Math.max(range(legs.a,up).lo,range(legs.b,up).lo)>floor+.06*span) continue;
    choices.push({arms,legs,right,front,up,score:armWidth*legHeight});
  }
  choices.sort((a,b)=>b.score-a.score);
  // Prefer abstaining when several complete layouts are equally plausible.
  if (!choices.length || choices[1]?.score>choices[0].score*.95) return null;
  const {arms,legs,right,front,up}=choices[0];
  const arm=[arms.a,arms.b].sort((a,b)=>dot(sub(a.center,b.center),right));
  const leg=[legs.a,legs.b].sort((a,b)=>dot(sub(a.center,b.center),right));
  const pairQuantile=(pair,axis,t)=>pair.reduce((v,g)=>v+.5*quantile(projected(g,axis),t),0);
  const z=pairQuantile(arm,up,.5),y=pairQuantile(arm,front,.5),x=dot(arms.center,right);
  const pelvis=pairQuantile(leg,up,.95),trunk=z-pelvis;
  if (trunk<.06*span) return null;
  const other=parts.filter(g=>!arm.includes(g)&&!leg.includes(g)).map(g=>({
    g,across:range(g,right),depth:range(g,front),height:range(g,up)
  }));
  const central=other.filter(v=>v.across.lo<x && v.across.hi>x &&
    v.depth.lo<=y+.03*span && v.depth.hi>=y-.03*span);
  if (!central.some(v=>v.height.lo<pelvis+.25*trunk && v.height.hi>z-.25*trunk)) return null;

  const points={},evidence={};
  const world=(a,b,c)=>right.map((u,i)=>u*a+front[i]*b+up[i]*c);
  points.Hips=world(x,y,pelvis);
  points.Chest=world(x,y,z-.15*trunk);
  points.Spine=mid(points.Hips,points.Chest);
  points.Head=world(x,y,z+.28*trunk);
  points.Neck=world(x,y,z+.08*trunk);
  // Witness vertices are chosen by geometry, independently of binding.
  const sample=(part,weight)=>part.indices.slice().sort((a,b)=>weight(b)-weight(a))
    .slice(0,Math.min(64,Math.ceil(part.indices.length*.22)));
  for (let i=0;i<2;i++) {
    const name=i===0?'Left ':'Right ', sign=i===0?-1:1;
    const a=range(arm[i],right),b=range(leg[i],right),h=range(leg[i],up),d=range(leg[i],front);
    for (const [label,f] of [['Shoulder',.15],['Elbow',.5],['Wrist',.8],['Hand',.93]]) {
      points[name+label]=world(a.center+sign*(f-.5)*a.size,y,z);
    }
    points[name+'Collarbone']=mid(points[name+'Shoulder'],points.Chest);
    for (const [label,f] of [['Hip',.91],['Knee',.53],['Ankle',.2],['Toes',.08]]) {
      points[name+label]=world(b.center,label==='Toes'?d.hi-.1*d.size:y,h.lo+f*h.size);
    }
    evidence[name+'Hand']=sample(arm[i],j=>sign*project(j,right));
    evidence[name+'Toes']=sample(leg[i],j=>project(j,front)-project(j,up));
  }
  const head=central.filter(v=>v.height.lo>z-.30*trunk &&
    v.height.lo<z+.28*trunk && v.height.hi>z+.55*trunk)
    .sort((a,b)=>b.g.indices.length-a.g.indices.length)[0];
  if (!head) return null;
  evidence.Head=sample(head.g,i=>project(i,up));
  const shells=central.filter(v=>v.height.lo>z+.28*trunk && v.height.lo<head.height.hi &&
    v.height.hi>head.height.hi && v.across.size>head.across.size && v.depth.size>head.depth.size);
  // Bind the detached head itself. Face details may be disconnected islands.
  // Accept small pieces fully inside the head envelope and above the neck.
  const rigid=new Set([head.g.id]), rejected=new Set([arms.a.id,arms.b.id,legs.a.id,legs.b.id]);
  const outside=(v,r)=>v<r.lo-.1*r.size || v>r.hi+.1*r.size;
  for (let i=0;i<count;i++) if (welded[i]===i) {
    const id=root(i);
    if (id===head.g.id || rejected.has(id) || -parent[id]>head.g.indices.length*.5) continue;
    const h=project(i,up);
    if (h<z+.12*trunk || h>head.height.hi || outside(project(i,right),head.across) ||
        outside(project(i,front),head.depth)) {
      rejected.add(id);
      rigid.delete(id);
    } else rigid.add(id);
  }
  if (shells.length===1) {
    const cap=shells[0];
    rigid.add(cap.g.id);
    // A buckle or crest can float just above a hat as a separate piece.
    // Move it with the brim only if the entire piece fits the upper part
    // of the cap envelope and extends higher than the uncovered head.
    const trim=new Map();
    for (let i=0;i<count;i++) if (welded[i]===i) {
      const id=root(i), size=-parent[id];
      if (size<8 || size>cap.g.indices.length*.4) continue;
      const h=project(i,up), a=project(i,right), b=project(i,front);
      if (h<Math.max(head.height.center,cap.height.lo) || h>cap.height.hi+.01*span ||
          a<cap.across.lo || a>cap.across.hi || b<cap.depth.lo || b>cap.depth.hi) {
        trim.set(id,Infinity);
      } else {
        trim.set(id,Math.max(trim.get(id)??-Infinity,h));
      }
    }
    for (const [id,h] of trim) if (h!==Infinity && h>head.height.hi) rigid.add(id);
  }
  // Include duplicate face corners so rigid weighting cannot split a seam.
  const shell=[];
  for (let i=0;i<count;i++) if (rigid.has(root(welded[i]))) shell.push(i);
  return {points,up,front,right,evidence,rigidHead:Uint32Array.from(shell),mirrorError:Math.max(arms.error,legs.error)};
}

module.exports={orbitPairedGuide};
