// Five deformation controls. The two outer pivots drive a small expansion
// without requiring a classified head, shoulders, or a complete skeleton.
// Keep each of these functions self contained for the renderer/worker builds.
function orbitBasicRig(positions, up = [0, 0, 1]) {
  if (!positions || positions.length < 9 || positions.length % 3 || !up) return null;
  const axis = [up[0] ?? up.x, up[1] ?? up.y, up[2] ?? up.z];
  const length = Math.hypot(...axis);
  if (!(length > 0 && Number.isFinite(length))) return null;
  const u = axis.map(v => v / length);
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const x = cross(u, Math.abs(u[0]) < .8 ? [1,0,0] : [0,1,0]);
  const xl = Math.hypot(...x);
  const a = x.map(t => t / xl), b = cross(u, a);
  const p = positions;
  const origin = [p[0],p[1],p[2]];
  // Centroid and covariance of the surface. Weight by area, so densely
  // tessellated details or a different triangle ordering do not own the fit.
  let lo = Infinity, hi = -Infinity, area = 0;
  let sx=0,sy=0,sz=0,sxx=0,sxy=0,syy=0,sxz=0,syz=0;
  const triangles = p.length % 9 === 0;
  const step = triangles ? 9 : 3;
  for (let k=0;k<p.length;k+=step) {
    let weight = 1;
    if (triangles) {
      const ax=p[k+3]-p[k], ay=p[k+4]-p[k+1], az=p[k+5]-p[k+2];
      const bx=p[k+6]-p[k], by=p[k+7]-p[k+1], bz=p[k+8]-p[k+2];
      const cx=ay*bz-az*by, cy=az*bx-ax*bz, cz=ax*by-ay*bx;
      weight = Math.sqrt(cx*cx+cy*cy+cz*cz);
      if (!Number.isFinite(weight)) return null;
      if (weight===0) continue;
    }
    let tx=0,ty=0,tz=0,xx=0,xy=0,yy=0,xz=0,yz=0;
    for (let j=k;j<k+step;j+=3) {
      const dx=p[j]-origin[0],dy=p[j+1]-origin[1],dz=p[j+2]-origin[2];
      const h=dx*u[0]+dy*u[1]+dz*u[2];
      const i=dx*a[0]+dy*a[1]+dz*a[2],l=dx*b[0]+dy*b[1]+dz*b[2];
      lo=Math.min(lo,h);hi=Math.max(hi,h);
      tx+=i;ty+=l;tz+=h;xx+=i*i;xy+=i*l;yy+=l*l;xz+=i*h;yz+=l*h;
    }
    const w = triangles ? weight/3 : weight;
    const v = triangles ? weight/12 : weight/2;
    area+=weight;sx+=w*tx;sy+=w*ty;sz+=w*tz;
    sxx+=v*(tx*tx+xx);sxy+=v*(tx*ty+xy);syy+=v*(ty*ty+yy);
    sxz+=v*(tx*tz+xz);syz+=v*(ty*tz+yz);
  }
  const height = hi-lo;
  if (!(area>0 && height>0 && Number.isFinite(area+height))) return null;
  const mx=sx/area,my=sy/area,mz=sz/area;
  const xx=sxx/area-mx*mx, xy=sxy/area-mx*my, yy=syy/area-my*my;
  // A round footprint has no unique horizontal principal axis. Prefer a
  // deterministic frame over amplifying rounding differences in face order.
  const theta = Math.hypot(2*xy,xx-yy) < 1e-7*(xx+yy) ? 0 : Math.atan2(2*xy,xx-yy)/2;
  const c=Math.cos(theta),s=Math.sin(theta);
  const width = Math.sqrt(Math.max(0, c*c*xx+2*c*s*xy+s*s*yy));
  if (!(width > 1e-6*height && height > 1e-4*width)) return null;
  const tilt = c*(sxz/area-mx*mz)+s*(syz/area-my*mz);
  const sign = Math.abs(tilt)>1e-7*height*width ? Math.sign(tilt) : Math.abs(c)<.5 && s<0 ? -1 : 1;
  const side = a.map((v,i)=>sign*(c*v+s*b[i]));
  const offset = Math.max(height*.045, width);
  const point = (t,r=0)=>origin.map((v,i)=>v+a[i]*mx+b[i]*my+u[i]*(lo+height*t)+r*side[i]);
  const points=Array(17).fill(null), names=Array(17).fill(null), parents=Array(17).fill(-1);
  for (const [id,label,t,r,parent] of [[0,'Anchor',.055,0,-1],[1,'Core',.32,0,0],
    [2,'Crown',.72,0,1],[15,'Left side',.34,-offset,1],[16,'Right side',.34,offset,1]]) {
    points[id]=point(t,r);
    names[id]=label;
    parents[id]=parent;
  }
  return {points, names, parents, up:u, side, height, offset};
}

// In addition to placement, the five pivots encode the axes and distances
// used by the skin. Reloading needs no hidden mesh or orientation metadata.
function orbitBasicFrame(points) {
  if (!points || ![0,1,2,15,16].every(i=>points[i]?.length===3 && points[i].every(Number.isFinite))) return null;
  const diff=(a,b)=>points[a].map((v,i)=>v-points[b][i]);
  const u=diff(1,0), side=diff(16,15);
  const h=Math.hypot(...u), w=Math.hypot(...side);
  if (!(h>0 && w>0)) return null;
  return {points, up:u.map(v=>v/h), side:side.map(v=>v/w),height:h/.265,offset:w/2};
}

function orbitBasicWeights(rest, rig, rigidOwners = null) {
  const points=rig?.points, anchor=points?.[0], core=points?.[1], left=points?.[15], right=points?.[16];
  if (!anchor || !core || !left || !right || !points[2] || !rest || rest.length%3)
    throw Error('Missing basic idle geometry or controls.');
  const delta=core.map((v,i)=>v-anchor[i]);
  const side=right.map((v,i)=>v-left[i]);
  const length=Math.hypot(...delta), width=Math.hypot(...side);
  if (!(length>0 && width>0 && Number.isFinite(length+width))) throw Error('Collapsed basic idle controls.');
  const [ux,uy,uz]=delta.map(v=>.265*v/(length*length));
  const [rx,ry,rz]=side.map(v=>2*v/(width*width));
  const n=rest.length/3, owners=new Uint8Array(4*n), weights=new Float32Array(4*n);
  const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
  const rank=(a,b)=>{
    if (weights[a]>=weights[b]) return;
    const index=owners[a], weight=weights[a];
    owners[a]=owners[b];weights[a]=weights[b];
    owners[b]=index;weights[b]=weight;
  };
  for (let i=0;i<n;i++) {
    const k=i*4, j=i*3, rigid=rigidOwners?.[i];
    if (rigid===0 || rigid===1 || rigid===2 || rigid===15 || rigid===16) {
      owners[k]=rigid;weights[k]=1;continue;
    }
    const x=rest[j]-anchor[0], y=rest[j+1]-anchor[1], z=rest[j+2]-anchor[2];
    const t=.055+x*ux+y*uy+z*uz;
    const moving=smooth((t-.10)/.39);
    if (!moving) {weights[k]=1;continue;}
    const upper=smooth((t-.56)/.31), lateral=x*rx+y*ry+z*rz;
    // Outboard surfaces follow the core. Limiting the difference in
    // opposing influences bounds motion even at the ends of long wings.
    const bias=.67*lateral/(1+lateral*lateral);
    const ribs=moving*(.84-.69*upper);
    const middle=moving-ribs;
    // The crown fades in above the point where the fixed anchor fades out.
    // This keeps a continuous field using only four influences per vertex.
    owners[k]=upper>0?2:0;
    weights[k]=upper>0?middle*upper:1-moving;
    owners[k+1]=1;weights[k+1]=middle*(1-upper);
    owners[k+2]=15;weights[k+2]=ribs*.5*(1-bias);
    owners[k+3]=16;weights[k+3]=ribs*.5*(1+bias);
    // The preview guard identifies changes by the strongest two owners.
    rank(k,k+1);rank(k+2,k+3);rank(k,k+2);rank(k+1,k+3);rank(k+1,k+2);
  }
  return {owners,weights};
}

function orbitBasicAngles(index, seconds, amount, rig) {
  if (!seconds || !amount || !Number.isFinite(seconds+amount) ||
      (index!==1 && index!==2 && index!==15 && index!==16)) return [0,0,0];
  const p=rig?.points;
  if (!p?.[16] || !p[15] || !p[1] || !p[0]) return [0,0,0];
  const v=p[16].map((x,i)=>x-p[15][i]), n=Math.hypot(...v);
  if (!(n>0)) return [0,0,0];
  const side=v.map(x=>x/n);
  const [x,y,z]=p[1].map((d,i)=>d-p[0][i]), h=Math.hypot(x,y,z);
  if (!(h>0)) return [0,0,0];
  // A wide pair of pivots has more leverage. Cap travel for long wings
  // without clipping the opposing rotations independently.
  const strength=Math.min(1,Math.max(0,amount))*Math.min(1, .64*h/(.265*n));
  const phase=seconds*Math.PI/2.4;
  const breath=(Math.sin(phase)+.125*Math.sin(2*phase))*strength;
  if (index===1) return side.map(x=>x*.98*breath);
  if (index===2) {
    const lag=.69*breath-.10*Math.sin(phase*2)*strength;
    return side.map(x=>-x*lag);
  }
  const [a,b,c]=side;
  const theta=(index===15?-1:1)*3.45*breath/h;
  return [(y*c-z*b)*theta,(z*a-x*c)*theta,(x*b-y*a)*theta];
}

if (typeof module !== 'undefined') module.exports = {orbitBasicRig,orbitBasicFrame,orbitBasicWeights,orbitBasicAngles};
