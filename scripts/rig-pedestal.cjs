'use strict';

// The input is a triangle soup in model space. A pedestal needs a flat,
// circular underside, a parallel shelf, a rim and a body seated on the shelf.
// Returned floor and top are signed distances along up. Center is on the floor.
function orbitPedestal(rest,up=[0,0,1]){
 const p=rest;
 if(!p||p.length<9*30||p.length%9)return null;
 const dim=65,bins=3*dim*dim;
 const mass=new Float64Array(bins),peak=new Float64Array(bins),normal=new Float64Array(bins*3);
 let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
 // Vote with triangle area. Large coplanar surfaces establish candidate
 // orientations even if the file arrived on its side or upside down.
 for(let i=0;i<p.length;i+=9){
  const x=p[i],y=p[i+1],z=p[i+2];
  x0=Math.min(x0,x,p[i+3],p[i+6]);x1=Math.max(x1,x,p[i+3],p[i+6]);
  y0=Math.min(y0,y,p[i+4],p[i+7]);y1=Math.max(y1,y,p[i+4],p[i+7]);
  z0=Math.min(z0,z,p[i+5],p[i+8]);z1=Math.max(z1,z,p[i+5],p[i+8]);
  const a=p[i+3]-x,b=p[i+4]-y,c=p[i+5]-z,d=p[i+6]-x,e=p[i+7]-y,f=p[i+8]-z;
  const u=b*f-c*e,v=c*d-a*f,w=a*e-b*d,L=Math.sqrt(u*u+v*v+w*w);
  if(!(L>0))continue;
  const A=Math.abs(u),B=Math.abs(v),C=Math.abs(w);
  const k=A>=B&&A>=C?0:B>=C?1:2,t=k===0?u:k===1?v:w;
  const ix=Math.round(32*(1+(k===0?v:u)/t)),iy=Math.round(32*(1+(k===2?v:w)/t));
  const j=dim*(k*dim+ix)+iy;
  mass[j]+=L;
  if(L>peak[j]){peak[j]=L;normal[3*j]=u/L;normal[3*j+1]=v/L;normal[3*j+2]=w/L;}
 }
 const D=Math.hypot(x1-x0,y1-y0,z1-z0);
 if(!Number.isFinite(D)||D<=0)return null;
 const picks=[];
 for(let i=0;i<bins;i++)if(mass[i]>.045*D*D)picks.push(i);
 if(!picks.length)return null;
 picks.sort((i,j)=>mass[j]-mass[i]);
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
 const tiny=D*0.000045;
 function measure(n){
  const nx=n[0],ny=n[1],nz=n[2];
  const height=i=>p[i]*nx+p[i+1]*ny+p[i+2]*nz;
  let lo=Infinity,hi=-Infinity;
  for(let i=0;i<p.length;i+=3){
   const z=height(i);
   if(z<lo)lo=z;if(z>hi)hi=z;
  }
  if(hi-lo<D*.075)return null;
  // Areas projected onto the proposed disk plane, twice their physical area.
  let area=0,sx=0,sy=0,sz=0;
  const deck=new Map(),bottom=[];
  for(let i=0;i<p.length;i+=9){
   const z=height(i);
   if(z>lo+(hi-lo)*.28)continue;
   const b=height(i+3),c=height(i+6);
   if(Math.max(z,b,c)-Math.min(z,b,c)>tiny)continue;
   const x=p[i],y=p[i+1],w=p[i+2];
   const a1=p[i+3]-x,a2=p[i+4]-y,a3=p[i+5]-w,b1=p[i+6]-x,b2=p[i+7]-y,b3=p[i+8]-w;
   const size=Math.abs((a2*b3-a3*b2)*nx+(a3*b1-a1*b3)*ny+(a1*b2-a2*b1)*nz);
   if(!size)continue;
   if(z<=lo+tiny){
    area+=size;
    sx+=(x+(a1+b1)/3)*size;sy+=(y+(a2+b2)/3)*size;sz+=(w+(a3+b3)/3)*size;
    bottom.push(i);
   }else{
    const d=(z+b+c)/3,key=Math.round((d-lo)/(4*tiny));
    let rec=deck.get(key);
    if(!rec){rec={w:0,z:0};deck.set(key,rec);}
    rec.w+=size;rec.z+=d*size;
   }
  }
  if(area<D*D*.035||bottom.length<6||!deck.size)return null;
  const r=Math.sqrt(area/(2*Math.PI)),center=[sx/area,sy/area,sz/area];
  const floor=dot(center,n),heightAbove=hi-floor;
  if(heightAbove<r*.29)return null;
  let best=0,top=0;
  for(const [key,a] of deck){
   // The same plane may straddle a quantisation boundary.
   const b=deck.get(key+1);
   const w=a.w+(b?.w||0),z=(a.z+(b?.z||0))/w;
   const h=z-floor;
   if(h>r*.012&&h<r*.48&&w>best){best=w;top=z;}
  }
  if(best<area*.18||best>area*1.17||top-floor>heightAbove*.27)return null;
  const u=cross(n,Math.abs(nx)<.75?[1,0,0]:[0,1,0]),len=Math.hypot(...u);
  for(let i=0;i<3;i++)u[i]/=len;
  const v=cross(n,u),support=new Float64Array(24),rim=new Float64Array(24);
  const cx=center[0],cy=center[1],cz=center[2];
  const dirs=Array.from({length:24},(_,i)=>[Math.cos(i*Math.PI/12),Math.sin(i*Math.PI/12)]);
  function witness(i,arr){
   const x=p[i]-cx,y=p[i+1]-cy,z=p[i+2]-cz;
   const a=x*u[0]+y*u[1]+z*u[2],b=x*v[0]+y*v[1]+z*v[2];
   for(let j=0;j<24;j++)arr[j]=Math.max(arr[j],a*dirs[j][0]+b*dirs[j][1]);
  }
  for(const i of bottom){witness(i,support);witness(i+3,support);witness(i+6,support);}
  if(!support.every(val=>val>r*.944&&val<r*1.045))return null;
  let sides=0,contact=false;
  for(let i=0;i<p.length;i+=9){
   const za=height(i),zb=height(i+3),zc=height(i+6);
   const low=Math.min(za,zb,zc),high=Math.max(za,zb,zc);
   if(low>top+tiny*2)continue;
   for(let k=0;k<3;k++){
    const j=i+k*3,h=k===0?za:k===1?zb:zc;
    const a=p[j]-cx,b=p[j+1]-cy,c=p[j+2]-cz;
    const d2=a*a+b*b+c*c-(h-floor)*(h-floor);
    // Discard print layouts with separate low-lying components.
    if(h<=top+tiny&&d2>1.45*1.45*r*r)return null;
    if(Math.abs(h-top)<=tiny*2&&d2>.67*r*r&&d2<1.2*r*r)witness(j,rim);
    if(high>top+tiny*2&&h<=top+tiny*2&&d2<.99*r*r)contact=true;
    if(low>=floor-tiny&&high<=top+tiny*2&&high-low>tiny&&d2>.7*r*r)sides++;
   }
  }
  if(!contact||sides<8||!rim.every(d=>d>.82*r))return null;
  return {up:n,floor,top,radius:r,center,confidence:Math.min(.99,.87+.12*best/area)};
 }
 for(const k of picks.slice(0,5)){
  const n=[normal[k*3],normal[k*3+1],normal[k*3+2]];
  if(up&&dot(n,up)<0)for(let i=0;i<3;i++)n[i]=-n[i];
  const found=measure(n)||measure(n.map(x=>-x));
  if(found)return found;
 }
 return null;
}

module.exports={orbitPedestal};
