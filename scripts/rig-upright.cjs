'use strict';

// Kept self-contained so the exact same solver can run in the renderer or a worker.
// Input is unindexed triangle soup in the source coordinate system. No mesh mutations.
function orbitUprightCandidates(positions) {
 const p=positions;
 if(!p||p.length<18||p.length%9)return [];
 const clamp=t=>Math.max(0,Math.min(1,t));
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const unit=a=>{const n=Math.hypot(...a);return n?a.map(x=>x/n):null;};
 const plane=up=>{
  const x=unit(cross(up,Math.abs(up[0])<.8?[1,0,0]:[0,1,0]));
  return [x,cross(up,x)];
 };
 // Surface area weighting avoids putting the estimated centre in a densely tessellated patch.
 let area=0,mx=0,my=0,mz=0;
 for(let i=0;i<p.length;i+=9){
  const x=p[i],y=p[i+1],z=p[i+2],a=p[i+3]-x,b=p[i+4]-y,c=p[i+5]-z,d=p[i+6]-x,e=p[i+7]-y,f=p[i+8]-z;
  const nx=b*f-c*e,ny=c*d-a*f,nz=a*e-b*d;
  const w=Math.sqrt(nx*nx+ny*ny+nz*nz);
  area+=w;mx+=w*(x+(a+d)/3);my+=w*(y+(b+e)/3);mz+=w*(z+(c+f)/3);
 }
 if(!Number.isFinite(area+mx+my+mz)||area<=0)return [];
 mx/=area;my/=area;mz/=area;
 let rr=0;
 for(let i=0;i<p.length;i+=3){
  const x=p[i]-mx,y=p[i+1]-my,z=p[i+2]-mz;
  rr=Math.max(rr,x*x+y*y+z*z);
 }
 if(!(rr>0))return [];
 const inv=1/(2*Math.sqrt(rr));
 // Retain a real extremal vertex per spatial cell. This bounds the angular search cost,
 // preserving small contacts without sampling by the ordering of the triangles.
 const n=42,size=n*n*n;
 const cells=new Int32Array(size),maxR=new Float64Array(size);
 for(let i=0;i<p.length;i+=3){
  const x=(p[i]-mx)*inv,y=(p[i+1]-my)*inv,z=(p[i+2]-mz)*inv;
  const k=Math.floor((x+.5)*(n-1e-7))+n*(Math.floor((y+.5)*(n-1e-7))+n*Math.floor((z+.5)*(n-1e-7)));
  const r=x*x+y*y+z*z;
  if(r>maxR[k]||!cells[k]){cells[k]=i+1;maxR[k]=r;}
 }
 const cloud=[];
 for(const v of cells)if(v)cloud.push((p[v-1]-mx)*inv,(p[v]-my)*inv,(p[v+1]-mz)*inv);
 const count=cloud.length;
 if(count<12)return [];
 // A sheet or a line has no reliable volumetric support. Reject it even when
 // its normal is not axis-aligned.
 const fromFirst=i=>[cloud[i]-cloud[0],cloud[i+1]-cloud[1],cloud[i+2]-cloud[2]];
 let longest=0,edgeIndex=0,bestArea=0,normal;
 for(let i=3;i<count;i+=3){
  const delta=fromFirst(i),r=dot(delta,delta);
  if(r>longest){longest=r;edgeIndex=i;}
 }
 const longEdge=fromFirst(edgeIndex);
 for(let i=3;i<count;i+=3){
  const n=cross(longEdge,fromFirst(i)),a=dot(n,n);
  if(a>bestArea){bestArea=a;normal=n;}
 }
 if(!normal)return [];
 const axis=unit(normal);
 let thickness=0;
 for(let i=3;i<count;i+=3)thickness=Math.max(thickness,Math.abs(dot(axis,fromFirst(i))));
 if(thickness<1e-5)return [];
 const depth=new Float64Array(count/3),lo=new Float64Array(16),hi=new Float64Array(16);
 function assess(up,source){
  const [u,v]=plane(up);
  let bottom=Infinity,top=-Infinity,idx=-1;
  for(let i=0,j=0;i<count;i+=3,j++){
   const z=cloud[i]*up[0]+cloud[i+1]*up[1]+cloud[i+2]*up[2];
   if(z<bottom){bottom=z;idx=i;}top=Math.max(top,z);depth[j]=z;
  }
  lo.fill(Infinity);hi.fill(-Infinity);
  const h=top-bottom;
  let base=0,flat=0,low=0,pit=1;
  for(let i=0,j=0;i<count;i+=3,j++){
   const dz=depth[j]-bottom;
   if(dz>.095)continue;
   const x=cloud[i]*u[0]+cloud[i+1]*u[1]+cloud[i+2]*u[2];
   const y=cloud[i]*v[0]+cloud[i+1]*v[1]+cloud[i+2]*v[2];
   const a=(x+y)*Math.SQRT1_2,b=(x-y)*Math.SQRT1_2;
   const band=dz<.003?0:dz<.014?4:dz<.047?8:12;
   if(!band)flat++;
   if(band<=4)base++;
   if(band<=8){low++;pit=Math.min(pit,Math.sqrt(x*x+y*y));}
   lo[band]=Math.min(lo[band],x);lo[band+1]=Math.min(lo[band+1],y);
   lo[band+2]=Math.min(lo[band+2],a);lo[band+3]=Math.min(lo[band+3],b);
   hi[band]=Math.max(hi[band],x);hi[band+1]=Math.max(hi[band+1],y);
   hi[band+2]=Math.max(hi[band+2],a);hi[band+3]=Math.max(hi[band+3],b);
  }
  // Cumulative near-floor cross-sections at 0.3%, 1.4%, 4.7% and 9.5%
  // of the bounding diameter. Compare both square and diagonal projections.
  const widths=[],balance=[],gaps=[];
  for(let k=0;k<16;k+=4){
   let rad=1,sum=0,w=0;
   for(let j=k;j<k+4;j++){
    if(k){lo[j]=Math.min(lo[j],lo[j-4]);hi[j]=Math.max(hi[j],hi[j-4]);}
    const margin=Math.min(-lo[j],hi[j]);
    rad=Math.min(rad,margin);sum+=margin;w+=hi[j]-lo[j];
   }
   const foot=Math.sqrt(Math.min((hi[k]-lo[k])*(hi[k+1]-lo[k+1]),(hi[k+2]-lo[k+2])*(hi[k+3]-lo[k+3])));
   widths.push(foot);balance.push(clamp(.5+rad/(.05+foot)*2.5));gaps.push(clamp(sum/(.001+w)*2));
  }
  const [edge,contact,sole,band]=widths;
  // Prefer centred footprints sustained over several layers. The open space
  // under an arch helps distinguish splayed legs from a round, rigid shell.
  const alignment=.34*balance[1]+.38*balance[2]+.28*gaps[2];
  const span=clamp(sole/.34);
  const broad=.25*clamp(contact/.23)+.42*span+.33*clamp(edge/.19);
  const parallel=clamp((sole+.001)/(band+.005));
  const level=.55*clamp((contact+.002)/(sole+.004))+.45*clamp((edge+.001)/(sole+.008));
  const gap=clamp(pit/.11)*alignment*clamp(sole/.2);
  const height=clamp((h-.11)/.39);
  const above=clamp((-bottom-.065)/.21);
  const overall=(.2*broad+.23*alignment+.12*parallel+.13*level+.10*gap+.11*above+.11*height)*
              (.42+.58*clamp(h/.27))*(.67+.33*clamp(sole/.1));
  const density=clamp(base/Math.max(8,low*.34))*clamp(flat/Math.max(4,low*.07));
  const arch=clamp((sole-.42)/.24)*clamp((parallel-.88)/.09)*balance[2]*clamp(pit/.11);
  const patch=.34*clamp(flat/18)+.27*clamp(base/48)+.39*clamp(flat/Math.max(6,low*.19));
  const footprint=.56*overall+.14*density+.22*patch+.03*parallel+.05*clamp(flat/Math.max(8,low*.31));
  const score=footprint+.29*arch*clamp((low-50)/180);

  return {up,source,score,idx,height:h,contact,sole};
 }
 const cardinal=[[0,0,1],[0,0,-1],[0,1,0],[0,-1,0],[1,0,0],[-1,0,0]].map(up=>assess(up,'axis'));
 const order=(a,b)=>b.score-a.score;
 cardinal.sort(order);
 // The directions of extremal vertices form a coarse support map. Normals
 // through adjacent support triplets recover narrow floor planes even when the
 // floor is well outside the angular range of any single coordinate axis.
 const grid=[];
 const emitted=new Set();
 function tangent(a,b,c){
  if(!a||!b||!c)return;
  const i=a.idx,j=b.idx,k=c.idx;
  if(i===j||j===k||k===i)return;
  const d=[0,1,2].map(t=>cloud[j+t]-cloud[i+t]),e=[0,1,2].map(t=>cloud[k+t]-cloud[i+t]);
  const n=cross(d,e);if(dot(n,n)<1e-6)return;
  let up=unit(n);
  if(dot(up,a.up)<0)up=up.map(t=>-t);
  if(dot(up,a.up)<.68)return;
  const key=up.map(t=>Math.round(t*160)).join(',');
  if(emitted.has(key))return;
  emitted.add(key);grid.push(assess(up,'plane'));
 }
 for(let face=0;face<3;face++)for(const sign of [-1,1]){
  const nearby=[];
  for(let x=-3;x<=3;x++)for(let y=-3;y<=3;y++){
   const q=[x,y];q.splice(face,0,3*sign);
   const v=assess(unit(q),'plane'),i=nearby.length;
   nearby.push(v);grid.push(v);
   if(x>-3&&y>-3){
    tangent(v,nearby[i-1],nearby[i-7]);tangent(nearby[i-8],nearby[i-1],nearby[i-7]);
    tangent(v,nearby[i-8],nearby[i-7]);tangent(v,nearby[i-8],nearby[i-1]);
   }
  }
 }
 grid.sort(order);
 const normals=[];
 for(const s of grid){
  if(normals.some(v=>dot(v.up,s.up)>.914))continue;
  let best=s;
  for(const step of [.125,.0625,.03125,.015625,.0078125]){
   const [x,y]=plane(best.up),start=best.up;
   for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)if(i||j){
    const c=assess(unit(start.map((t,k)=>t+step*(x[k]*i+y[k]*j))),'plane');
    if(c.score>best.score)best=c;
   }
  }
  normals.push(best);
  if(normals.length>=7)break;
 }
 // An axis-aligned file is common. Retain that exact frame if a nearby
 // inferred support plane agrees rather than accumulating tiny rotations.
 const guesses=cardinal.slice();
 for(const candidate of normals){
  const axis=cardinal.find(v=>dot(v.up,candidate.up)>.996);
  if(axis&&axis.score>.56)axis.score=Math.max(axis.score,candidate.score);
  else guesses.push(candidate);
 }
 guesses.sort(order);
 const distinct=[];
 for(const guess of guesses){
  if(distinct.some(v=>dot(v.up,guess.up)>.94))continue;
  distinct.push(guess);
 }
 // Relative evidence matters. Perfectly symmetric objects and shallow surfaces
 // should present alternatives instead of silently overturning the user's model.
 return distinct.slice(0,6).map(({up,source,score,height,contact,sole},i)=>{
  const margin=score-(distinct[i?0:1]?.score??0);
  const confidence=clamp((score-.54)/.26)*clamp(.34+margin*6+(source==='axis' ? .17 : 0))*clamp(height/.16);
  return {up,source,score:clamp(score),confidence,contact,sole};
 });
}
module.exports={orbitUprightCandidates};
