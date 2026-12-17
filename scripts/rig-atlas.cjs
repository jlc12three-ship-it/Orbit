// Rotation-searchable descriptor for local, labelled rig examples.
// Sample a support function at 32 azimuths and eight softly overlapping heights.
// Resolve the sign of the two horizontal axes by matching the entire contour.
function orbitPrintSignature(p,up) {
 if(!p||p.length<27||p.length%9||!up||!Number.isFinite(Math.hypot(...up))||Math.hypot(...up)<1e-6)return null;
 const unit=v=>{const n=Math.hypot(...v);return v.map(q=>q/n);};
 const z=unit(up), x=unit(Math.abs(z[0])<.85?[1-z[0]**2,-z[0]*z[1],-z[0]*z[2]]:[-z[1]*z[0],1-z[1]**2,-z[1]*z[2]]);
 const y=[z[1]*x[2]-z[2]*x[1],z[2]*x[0]-z[0]*x[2],z[0]*x[1]-z[1]*x[0]];
 const dot=(i,u)=>p[i]*u[0]+p[i+1]*u[1]+p[i+2]*u[2];
 let floor=Infinity,top=-Infinity;
 for(let i=0;i<p.length;i+=3){const h=dot(i,z);floor=Math.min(floor,h);top=Math.max(top,h);}
 const H=top-floor;if(!Number.isFinite(H)||H<=1e-9)return null;
 const raw=new Float64Array(256).fill(-Infinity);
 const cos=Array.from({length:16},(_,k)=>Math.cos(k*Math.PI/16));
 const sin=Array.from({length:16},(_,k)=>Math.sin(k*Math.PI/16));
 const cost=.24*H;
 for(let i=0;i<p.length;i+=3){
  const a=dot(i,x),b=dot(i,y),v=(dot(i,z)-floor)/H*7;
  const m=Math.min(6,Math.floor(v)),r=m*32,d=(v-m)*cost,e=cost-d;
  for(let k=0;k<16;k++){
   const t=cos[k]*a+sin[k]*b,j=r+k;
   if(t-d>raw[j])raw[j]=t-d;
   if(t-e>raw[j+32])raw[j+32]=t-e;
   if(-t-d>raw[j+16])raw[j+16]=-t-d;
   if(-t-e>raw[j+48])raw[j+48]=-t-e;
  }
 }
 for(let i=32;i<256;i++)raw[i]=Math.max(raw[i],raw[i-32]-cost);
 for(let i=223;i>=0;i--)raw[i]=Math.max(raw[i],raw[i+32]-cost);
 const far=Array.from({length:32},(_,k)=>Math.max(...Array.from({length:8},(_,i)=>raw[i*32+k])));
 const scale=Math.max(H,...far.map((a,k)=>a+far[(k+16)%32]));
 if(!Number.isFinite(scale))return null;
 const vec=Array.from(raw,(q,i)=>(q-(far[i%32]-far[(i+16)%32])*.5)/scale);
 vec.push(H/scale);
 return {x,y,z,floor,H,far,scale,vec};
}
function orbitPrintDistance(a,b){
 if(!a||!b||a.length!==257||b.length!==257)return null;
 let best=Infinity,turn=0;
 for(let k=0;k<32;k++){
  let sum=0;
  for(let i=0;i<256;i++){
   const d=a[(i&~31)+((i+k)&31)]-b[i];
   sum+=d*d;
  }
  const d=Math.sqrt(sum/256)+.32*Math.abs(a[256]-b[256]);
  if(d<best){best=d;turn=k;}
 }
 return {d:best,turn};
}
function orbitFindPrint(sig,catalogue){
 if(!sig)return null;
 let nearest=null,second=Infinity;
 for(const entry of catalogue){
  const result=orbitPrintDistance(sig.vec,entry.vector);
  if(!result)continue;
  if(!nearest||result.d<nearest.d){second=nearest?.d??Infinity;nearest={...result,entry};}
  else second=Math.min(second,result.d);
 }
 if(!nearest||nearest.d>nearest.entry.radius||nearest.d>=.82*second)return null;
 const {entry,turn,d}=nearest;
 const c=Math.cos(Math.PI*turn/16),s=Math.sin(Math.PI*turn/16);
 const x=sig.x.map((v,i)=>v*c+sig.y[i]*s),y=sig.y.map((v,i)=>v*c-sig.x[i]*s),z=sig.z;
 const a=-sig.far[(turn+16)%32],b=-sig.far[(turn+24)%32];
 const size=[sig.far[turn]-a,sig.far[(turn+8)%32]-b,sig.H];
 if(Math.min(...size)<sig.scale*.04)return null;
 const origin=x.map((v,i)=>v*a+y[i]*b+z[i]*sig.floor);
 return {key:entry.key,d,axes:[x,y,z],size,origin};
}
function orbitAtlasPoint(fit,p){
 return fit.origin.map((v,k)=>v+fit.axes.reduce((s,axis,i)=>s+p[i]*axis[k]*fit.size[i],0));
}
module.exports={orbitPrintSignature,orbitPrintDistance,orbitFindPrint,orbitAtlasPoint};

