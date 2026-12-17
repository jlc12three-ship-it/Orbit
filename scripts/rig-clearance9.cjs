'use strict';

// Rest-space contact model for tail and wing rotations. Coordinates, skin
// weights and pivots are in import space. Keep the same axes as the XYZ
// angles used by the pose evaluator, even when the model has been reoriented.
function orbitClearance9(fit,binding,points){
 const nodes=fit?.nodes||[],h=fit?.size?.[2];
 const info={sampled:0,protected:0,pairs:0,floor:0,joints:[]};
 const guard={info,rows:nodes.map(()=>[])};
 const {rest,weights,owners}=binding||{};
 const F=Math.floor((rest?.length||0)/9);
 const up=fit?.axes?.[2];
 if(!F||!Number.isFinite(h)||h<=0||!up?.every(Number.isFinite)||up.length!==3||
    !(weights?.length>=12*F&&owners?.length>=12*F)||!points)return guard;
 const candidates=[];
 for(let i=1;i<nodes.length;i++){
  const n=nodes[i],p=points[i];
  if(n.parent<0||!p||p.length!==3||!p.every(Number.isFinite)||n.trim||!n.spin?.some(Boolean))continue;
  if(!/tail|wing|feather|coil|turn|loop|^tip$|stinger/i.test(n.label))continue;
  candidates.push({index:i,p,kept:new Map()});
 }
 if(!candidates.length)return guard;
 // Total contribution from each subtree, including children whose own
 // rotation is zero. A pair moving rigidly together cannot close its gap.
 const paths=nodes.map((_,index)=>{
  const result=[];
  for(let j=index;j>0&&j<nodes.length;j=nodes[j].parent){
   const c=candidates.findIndex(a=>a.index===j);
   if(c>=0)result.push(c);
   if(nodes[j].parent>=j)break;
  }
  return result;
 });
 const K=candidates.length,max=Math.min(12000,F),skin=new Float32Array(max*K);
 const project=(x,y,z)=>x*up[0]+y*up[1]+z*up[2];
 let floor=Infinity;
 for(let i=0;i<9*F;i+=3)floor=Math.min(floor,project(rest[i],rest[i+1],rest[i+2]));
 floor+=Math.max(0,Math.min(.32,fit.lower?.floor||0))*h;
 // For rotation w, signed closing motion along n is
 // w dot ((p-pivot) cross n) * (branch weight at p - weight at q).
 // The term for q-p cancels because it lies along the contact direction.
 // Preserve the strongest plane per orientation bin to bound per-frame work.
 function add(k,weight,p,nx,ny,nz,d,other){
  if(Math.abs(weight)<.075)return;
  const c=candidates[k],v=c.p,x=p.x-v[0],y=p.y-v[1],z=p.z-v[2];
  const scale=weight*Math.PI/180/Math.max(d*(other<0?.72:.56),.00002*h);
  const a=(y*nz-z*ny)*scale,b=(z*nx-x*nz)*scale,e=(x*ny-y*nx)*scale;
  const m2=a*a+b*b+e*e;
  if(m2<.0004)return;
  const s=3/Math.sqrt(m2);
  const id=(other<0?1000:0)+Math.round(a*s)*81+Math.round(b*s)*9+Math.round(e*s);
  const prior=c.kept.get(id);
  if(!prior||m2>prior.m2)c.kept.set(id,{a,b,c:e,m2,face:p.face,other,gap:d/h});
 }
 const grid=new Map(),span=.053*h,cornerSkin=new Float64Array(K);
 const slot=(x,y,z)=>x+8192*y+67108864*z;
 const origin=points[0]||[0,0,0];
 for(let f=0;f<max;f++){
  const face=Math.floor((f+.5)*F/max),v=face*9;
  const x=rest[v],y=rest[v+1],z=rest[v+2];
  const ax=rest[v+3]-x,ay=rest[v+4]-y,az=rest[v+5]-z;
  const bx=rest[v+6]-x,by=rest[v+7]-y,bz=rest[v+8]-z;
  const l=ay*bz-az*by,m=az*bx-ax*bz,n=ax*by-ay*bx;
  const length=Math.sqrt(l*l+m*m+n*n);
  if(!(length>1e-13*h*h))continue;
  const p={x:x+(ax+bx)/3,y:y+(ay+by)/3,z:z+(az+bz)/3,
    u:l/length,v:m/length,w:n/length,face,pos:f*K,moving:false};
  info.sampled++;
  for(let i=face*12;i<face*12+12;i++)if(weights[i]>0){
   const path=paths[owners[i]];
   if(path?.length){
    p.moving=true;
    for(const k of path)skin[p.pos+k]+=weights[i]/3;
   }
  }
  // A low triangle corner can reach the floor even if its centre is
  // well above it. Preserve the exact mixed skin weights of that corner.
  if(p.moving)for(let j=0;j<3;j++){
   const a=v+3*j,b=face*12+4*j;
   const g=project(rest[a],rest[a+1],rest[a+2])-floor;
   if(g<-h*.0001||g>=span)continue;
   cornerSkin.fill(0);
   for(let c=b;c<b+4;c++)if(weights[c]>0&&paths[owners[c]]){
    for(const k of paths[owners[c]])cornerSkin[k]+=weights[c];
   }
   const corner={x:rest[a],y:rest[a+1],z:rest[a+2],face};
   for(let k=0;k<K;k++)add(k,cornerSkin[k],corner,-up[0],-up[1],-up[2],Math.max(0,g),-1);
  }
  const ix=Math.floor((p.x-origin[0])/span),iy=Math.floor((p.y-origin[1])/span),iz=Math.floor((p.z-origin[2])/span);
  for(let u=ix-1;u<=ix+1;u++)for(let v=iy-1;v<=iy+1;v++)for(let w=iz-1;w<=iz+1;w++){
   const cell=grid.get(slot(u,v,w));
   if(!cell)continue;
   for(const q of cell){
    if(!(p.moving||q.moving)||p.u*q.u+p.v*q.v+p.w*q.w>-.30)continue;
    const dx=q.x-p.x,dy=q.y-p.y,dz=q.z-p.z;
    const d2=dx*dx+dy*dy+dz*dz;
    if(d2>span*span)continue;
    // At coincident samples there is no separation vector. Use the
    // opposed surface normal, leaving a neutral resting contact unchanged.
    if(d2<=h*h*1e-16){
     if(p.u*q.u+p.v*q.v+p.w*q.w<-.90){
      for(let k=0;k<K;k++)add(k,skin[p.pos+k]-skin[q.pos+k],p,p.u,p.v,p.w,0,q.face);
     }
     continue;
    }
    // Outward normals must face into the gap. Opposite sides of a solid
    // thin wing point out of the material and fail this test.
    const d=Math.sqrt(d2);
    if(dx*p.u+dy*p.v+dz*p.w<.52*d||dx*q.u+dy*q.v+dz*q.w>-.52*d)continue;
    for(let k=0;k<K;k++){
     const gapWeight=skin[p.pos+k]-skin[q.pos+k];
     if(Math.abs(gapWeight)>=.075)add(k,gapWeight,p,dx/d,dy/d,dz/d,d,q.face);
    }
   }
  }
  const id=slot(ix,iy,iz);
  let cell=grid.get(id);
  if(!cell){cell=[];grid.set(id,cell);}
  if(cell.length<36)cell.push(p);
  else cell[f%36]=p;
 }
 for(const {index,kept} of candidates){
  if(!kept.size)continue;
  const rows=guard.rows[index]=Array.from(kept.values());
  const ground=rows.filter(row=>row.other<0).length;
  info.joints.push({index,label:nodes[index].label,pairs:rows.length-ground,floor:ground,
   gapPct:+(100*Math.min(...rows.map(row=>row.gap))).toFixed(5)});
  info.floor+=ground;info.pairs+=rows.length-ground;
 }
 info.protected=info.joints.length;
 return guard;
}

// Restrict gestures only as they consume clearance. A positive
// projection of one means the joint would consume the full allowed motion.
// A high-order norm keeps crossings between dominant planes continuous
// and preserves the direction of the original gesture. No temporal state.
function orbitAvoid9(guard,i,angles,fit){
 const planes=guard?.rows?.[i];
 if(!planes?.length||!angles?.every(Number.isFinite))return angles;
 const x=angles[0],y=angles[1],z=angles[2];
 let pressure=0;
 for(const plane of planes){
  const d=x*plane.a+y*plane.b+z*plane.c;
  if(d>0){
   const r=d*d;pressure+=r*r*r;
  }
 }
 if(pressure<1e-10)return angles;
 const gain=1/Math.pow(1+pressure,1/6);
 return [x*gain,y*gain,z*gain];
}
module.exports={orbitClearance9,orbitAvoid9};
