// This module also runs verbatim in the binding worker. All coordinates are
// model-local. Integer lattice coordinates refer to cell centres, with two
// empty cells of padding so the neighbour walks can use constant strides.
function buildRigVolume(rest, index = null, options = {}) {
  const corners = index ? index.length : rest?.length / 3;
  if (!(corners >= 12) || corners % 3 || corners > 3600000 ||
      !rest?.length || rest.length % 3 || rest.length > 10800000) return null;
  const resolution = Math.max(20, Math.min(76, Math.floor(options?.resolution ?? 60)));
  if (!Number.isFinite(resolution)) return null;
  const lo = [Infinity,Infinity,Infinity], hi = [-Infinity,-Infinity,-Infinity];
  for (let i=0; i<rest.length; i+=3) {
    for (let a=0; a<3; a++) {
      const v = rest[i+a];
      if (!Number.isFinite(v)) return null;
      if (v < lo[a]) lo[a] = v;
      if (v > hi[a]) hi[a] = v;
    }
  }
  const extent = hi.map((v,a) => v-lo[a]);
  const step = Math.max(...extent) / resolution;
  if (!(step > 0) || !Number.isFinite(step) || Math.min(...extent) < 2*step) return null;
  const dims = extent.map(v => Math.ceil(v/step)+4);
  // Share the residual fraction of a cell across both ends. The same
  // interior is sampled after swapping or reversing coordinate axes.
  const origin = lo.map((v,a) => v + (extent[a]-(dims[a]-1)*step)*.5);
  const [nx,ny,nz] = dims, strides = [1,nx,nx*ny], size = nx*ny*nz;
  const votes = new Uint8Array(size), crossing = new Uint8Array(size);

  // Rasterise the three orthogonal families of parallel rays. The half-open
  // edge convention counts a shared diagonal once, regardless of winding.
  // Reject odd (open) columns and require at least two axes to agree.
  let budget = 18000000;
  for (let w=0; w<3; w++) {
    const u = (w+1)%3, v = (w+2)%3;
    const du = strides[u], dv = strides[v], dw = strides[w];
    const ox = origin[u], oy = origin[v], oz = origin[w];
    crossing.fill(0);
    for (let i=0; i<corners; i+=3) {
      const a = index ? index[i]*3 : i*3;
      let b = index ? index[i+1]*3 : a+3, c = index ? index[i+2]*3 : a+6;
      if (index && (a%3 || b%3 || c%3 || !Number.isInteger(a+b+c) ||
          Math.min(a,b,c)<0 || Math.max(a,b,c)+2>=rest.length)) return null;
      const ax = (rest[a+u]-ox)/step, ay = (rest[a+v]-oy)/step;
      let bx = (rest[b+u]-ox)/step, by = (rest[b+v]-oy)/step;
      let cx = (rest[c+u]-ox)/step, cy = (rest[c+v]-oy)/step;
      const x0 = Math.ceil(Math.min(ax,bx,cx)), x1 = Math.floor(Math.max(ax,bx,cx));
      if (x0>x1) continue;
      const y0 = Math.ceil(Math.min(ay,by,cy)), y1 = Math.floor(Math.max(ay,by,cy));
      if (y0>y1) continue;
      let area = (bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
      if (Math.abs(area)<1e-12) continue;
      if (area<0) {
        let t=bx; bx=cx; cx=t;
        t=by; by=cy; cy=t;
        t=b; b=c; c=t;
        area=-area;
      }
      budget -= (x1-x0+1)*(y1-y0+1);
      if (budget<0) return null;
      const az = (rest[a+w]-oz)/step;
      const bz = (rest[b+w]-rest[a+w])/(step*area), cz = (rest[c+w]-rest[a+w])/(step*area);
      const ab = (ay<by || (ay===by && ax>bx)) ? -1e-12 : 1e-12;
      const bc = (by<cy || (by===cy && bx>cx)) ? -1e-12 : 1e-12;
      const ca = (cy<ay || (cy===ay && cx>ax)) ? -1e-12 : 1e-12;
      for (let y=y0; y<=y1; y++) for (let x=x0; x<=x1; x++) {
        const pc = (bx-ax)*(y-ay)-(by-ay)*(x-ax);
        if (pc<ab || (cx-bx)*(y-by)-(cy-by)*(x-bx)<bc) continue;
        const pb = (ax-cx)*(y-cy)-(ay-cy)*(x-cx);
        if (pb<ca) continue;
        const z = Math.ceil(az+bz*pb+cz*pc);
        if (z>0 && z<dims[w]) crossing[x*du+y*dv+z*dw] ^= 1;
      }
    }
    for (let y=0; y<dims[v]; y++) for (let x=0; x<dims[u]; x++) {
      const first=x*du+y*dv, end=first+dw*dims[w];
      let parity=0;
      for (let i=first; i<end; i+=dw) parity ^= crossing[i];
      if (parity) continue;
      for (let i=first; i<end; i+=dw) {
        parity ^= crossing[i];
        votes[i] += parity;
      }
    }
  }
  const depth = crossing;
  let count=0, consensus=0;
  for (let i=0; i<size; i++) {
    depth[i]=votes[i]>=2 ? 255 : 0;
    if (depth[i]) count++;
    if (votes[i]===3) consensus++;
  }
  if (count<48 || consensus<count*.45) return null;
  // Chamfer distance to the exterior. A value of one denotes the inside
  // boundary. The second sweep picks up the opposite half of the stencil.
  const offsets=[], costs=[];
  for (let z=-1; z<=0; z++) for (let y=-1; y<=1; y++) for (let x=-1; x<=1; x++) {
    const offset=x+y*nx+z*nx*ny;
    if (offset>=0) continue;
    offsets.push(offset);
    costs.push(2+Math.abs(x)+Math.abs(y)+Math.abs(z));
  }
  for (const sign of [1,-1]) {
    for (let i=sign===1 ? 0 : size-1; i>=0 && i<size; i+=sign) {
      if (!depth[i]) continue;
      let d=depth[i];
      for (let k=0; k<offsets.length; k++) d=Math.min(d,depth[i+sign*offsets[k]]+costs[k]);
      depth[i]=d;
    }
  }
  for (let i=0; i<size; i++) depth[i]=Math.round(depth[i]/3);
  return {nx,ny,nz,origin,step,depth,count};
}

function rigVolumeDepth(volume, point) {
  if (!volume || !point) return 0;
  const {nx,ny,nz,origin,step,depth}=volume;
  const x=Math.round(((point.x??point[0])-origin[0])/step);
  const y=Math.round(((point.y??point[1])-origin[1])/step);
  const z=Math.round(((point.z??point[2])-origin[2])/step);
  if (!(x>=0 && x<nx && y>=0 && y<ny && z>=0 && z<nz)) return 0;
  return depth[x+nx*(y+ny*z)]*step;
}

// Local ridge proposal only. The caller must still validate each joint
// against the triangles and the two incident bone segments.
function rigMedialPoint(volume, point, radius) {
  if (!volume || !point || !(radius>0) || !Number.isFinite(radius)) return null;
  const {nx,ny,nz,origin,step,depth}=volume;
  const px=((point.x??point[0])-origin[0])/step, py=((point.y??point[1])-origin[1])/step;
  const pz=((point.z??point[2])-origin[2])/step, reach=radius/step;
  const inside=rigVolumeDepth(volume,point)>0;
  let winner=null, score=-Infinity;
  for (let z=Math.max(1,Math.ceil(pz-reach)); z<=Math.min(nz-2,pz+reach); z++)
  for (let y=Math.max(1,Math.ceil(py-reach)); y<=Math.min(ny-2,py+reach); y++)
  for (let x=Math.max(1,Math.ceil(px-reach)); x<=Math.min(nx-2,px+reach); x++) {
    const d=depth[x+nx*(y+ny*z)];
    if (!d) continue;
    const dx=x-px, dy=y-py, dz=z-pz, r=Math.sqrt(dx*dx+dy*dy+dz*dz);
    const candidate=d-r*(inside?.55:1.1);
    if (r>reach || candidate<=score) continue;
    let connected=true;
    if (inside) for (let t=.5; t<r; t+=.5) {
      const i=Math.round(px+dx*t/r)+nx*(Math.round(py+dy*t/r)+ny*Math.round(pz+dz*t/r));
      if (!depth[i]) { connected=false; break; }
    }
    if (!connected) continue;
    winner=[origin[0]+x*step,origin[1]+y*step,origin[2]+z*step];
    score=candidate;
  }
  return winner;
}

// Per bone, compare through-solid travel to the same Euclidean segment used
// by the original binder. Keep that continuous fit on unobstructed paths.
// Only penalise excess travel around a gap or through an extended thin link.
function buildRigGeodesics(volume, segments, jointCount) {
  if (!volume || !segments?.length || segments.length>64 ||
      !Number.isInteger(jointCount) || jointCount<2 || jointCount>32) return null;
  const {nx,ny,nz,depth,origin,step,count}=volume;
  const size=nx*ny*nz;
  if (!depth || depth.length!==size || size>540000 || !(step>0) || !(count>0)) return null;
  const grouped = new Map();
  for (const {i,start,delta} of segments) {
    if (!Number.isInteger(i) || i<0 || i>=jointCount) return null;
    const x=(start.x-origin[0])/step, y=(start.y-origin[1])/step, z=(start.z-origin[2])/step;
    const dx=delta.x/step, dy=delta.y/step, dz=delta.z/step;
    const len=dx*dx+dy*dy+dz*dz;
    if (!Number.isFinite(x+y+z+len) || len>size) return null;
    if (!grouped.has(i)) grouped.set(i,[]);
    grouped.get(i).push({x,y,z,dx,dy,dz,len});
  }
  if (grouped.size<2 || count*grouped.size>5000000) return null;
  const capacity=jointCount*size;
  const penalties=new Uint8Array(capacity);
  const occupied=new Int32Array(count), reachable=new Uint8Array(size);
  for (let i=0,k=0; i<size; i++) if (depth[i]) occupied[k++]=i;
  const offsets=[], sideA=[], sideB=[], base=[];
  const axes=[1,nx,nx*ny];
  for (let a=0; a<3; a++) for (const sign of [-1,1]) {
    const du=axes[a]*sign;
    offsets.push(du); sideA.push(0); sideB.push(0); base.push(10);
    for (let b=a+1; b<3; b++) for (const s of [-1,1]) {
      const dv=axes[b]*s;
      offsets.push(du+dv); sideA.push(du); sideB.push(dv); base.push(14);
    }
  }
  // Integer edge costs permit a bounded bucket queue. A missing path
  // means either a disconnected piece or a detour beyond the grid diameter.
  const limit=16*Math.ceil(Math.hypot(nx,ny,nz));
  const queue=Array.from({length:limit},()=>[]);
  const dist=new Uint16Array(size);
  let seeded=0;
  for (const [joint,bones] of grouped) {
    dist.fill(65535);
    for (const bone of bones) {
      const {x,y,z,dx,dy,dz,len}=bone;
      const steps=Math.max(1,Math.ceil(Math.sqrt(len)*2));
      for (let sample=0; sample<=steps; sample++) {
        const t=.12+.76*sample/steps;
        const u=Math.round(x+t*dx), v=Math.round(y+t*dy), w=Math.round(z+t*dz);
        if (u<1 || u>=nx-1 || v<1 || v>=ny-1 || w<1 || w>=nz-1) continue;
        const i=u+nx*(v+ny*w);
        if (!depth[i] || !dist[i]) continue;
        queue[0].push(i);
        dist[i]=0;
      }
    }
    if (!queue[0].length) continue;
    seeded++;
    for (let cost=0; cost<limit; cost++) {
      const bucket=queue[cost];
      for (let j=0; j<bucket.length; j++) {
        const i=bucket[j];
        if (dist[i]!==cost) continue;
        for (let k=0; k<offsets.length; k++) {
          const next=i+offsets[k];
          if (!depth[next] || dist[next]<=cost+base[k]) continue;
          if (sideA[k] && !depth[i+sideA[k]] && !depth[i+sideB[k]]) continue;
          const price=cost+base[k]+(depth[i]===1 && depth[next]===1 ? 2 : 0);
          if (price>=limit || price>=dist[next]) continue;
          dist[next]=price;
          queue[price].push(next);
        }
      }
      bucket.length=0;
    }
    for (let k=0; k<occupied.length; k++) {
      const i=occupied[k];
      if (dist[i]===65535) { penalties[i*jointCount+joint]=255; continue; }
      reachable[i]=1;
      const x=i%nx, y=Math.floor(i/nx)%ny, z=Math.floor(i/(nx*ny));
      let squared=Infinity;
      for (const bone of bones) {
        const rx=x-bone.x, ry=y-bone.y, rz=z-bone.z;
        const t=bone.len?Math.max(.12,Math.min(.88,(rx*bone.dx+ry*bone.dy+rz*bone.dz)/bone.len)):0;
        squared=Math.min(squared,(rx-t*bone.dx)**2+(ry-t*bone.dy)**2+(rz-t*bone.dz)**2);
      }
      // Tolerate voxel rounding and lattice anisotropy. A real detour
      // becomes a gradual attenuation, not a hard component assignment.
      const excess=dist[i]*.1-1.15*Math.sqrt(squared)-1.3;
      if (excess>0) penalties[i*jointCount+joint]=Math.min(255,Math.round(64*excess));
    }
  }
  if (seeded<2 || seeded<grouped.size*.7) return null;
  return {volume,penalties,reachable,seeded,jointCount,
    neighbours:[0,1,nx,nx+1,nx*ny,nx*ny+1,nx*ny+nx,nx*ny+nx+1],
    cell:new Int32Array(8), blend:new Float64Array(8), scratch:new Float64Array(jointCount)};
}

// Interpolate only over interior samples. Exact surface positions can be
// outside the last inside voxel, especially at the fingertips. Disconnected
// pieces without a bone and sub-voxel features retain the previous weights.
function applyRigGeodesics(field, rest, offset, distances) {
  const {volume,penalties,reachable,neighbours,jointCount,cell,blend,scratch}=field;
  const {origin,step,nx,ny,nz}=volume;
  const x=(rest[offset]-origin[0])/step, y=(rest[offset+1]-origin[1])/step, z=(rest[offset+2]-origin[2])/step;
  if (x<0 || x>=nx-1 || y<0 || y>=ny-1 || z<0 || z>=nz-1) return false;
  const u=Math.floor(x), v=Math.floor(y), w=Math.floor(z);
  const i=u+nx*(v+ny*w), dx=x-u, dy=y-v, dz=z-w;
  let total=0, n=0;
  for (let k=0; k<8; k++) {
    const j=i+neighbours[k];
    if (!reachable[j]) continue;
    const f=(k&1?dx:1-dx)*(k&2?dy:1-dy)*(k&4?dz:1-dz);
    if (f<=0) continue;
    total+=f;
    blend[n]=f;
    cell[n++]=j*jointCount;
  }
  if (total<.0001) return false;
  const scale=1/(255*total);
  let low=Infinity, high=0;
  for (let j=0; j<jointCount; j++) {
    if (!Number.isFinite(distances[j])) continue;
    let penalty=0;
    for (let k=0; k<n; k++) penalty+=blend[k]*penalties[cell[k]+j];
    scratch[j]=penalty*scale;
    low=Math.min(low,scratch[j]);
    high=Math.max(high,scratch[j]);
  }
  if (low>.25 || high<=0) return false;
  const confidence=Math.min(1,total*5)*(1-low*4);
  for (let j=0; j<jointCount; j++) {
    if (!Number.isFinite(distances[j])) continue;
    const p=scratch[j]*confidence;
    if (p>0) distances[j]=(distances[j]+step*step*p)*(1+11*p*p);
  }
  return true;
}

// The viewer's retained visibility index only masks triangle soup for
// drawing. It must not replace the original connectivity used for binding.
const rigVolumeCache = new WeakMap();
function getRigVolume(geometry) {
  const position=geometry?.attributes?.position;
  if (!position?.array || position.itemSize!==3) return null;
  const index=typeof poseLayers!=='undefined' && poseLayers?.source===geometry
    ? poseLayers.originalIndex : geometry.index;
  const cached=rigVolumeCache.get(position.array);
  if (cached && cached.version===position.version && cached.index===index?.array &&
      cached.indexVersion===index?.version) return cached.volume;
  const volume=buildRigVolume(position.array,index?.array);
  rigVolumeCache.set(position.array,{version:position.version,index:index?.array,indexVersion:index?.version,volume});
  return volume;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports={getRigVolume,buildRigVolume,rigVolumeDepth,rigMedialPoint,buildRigGeodesics,applyRigGeodesics};
}
