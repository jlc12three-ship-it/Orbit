// A pedestal can dominate a silhouette. Locate the supports above the rim,
// then compute the torso and head in a coordinate system parallel to the hips.
// There are no catalogue entries for this branch.
function orbitStance(rest,sig){
 if(!sig||!rest||rest.length<900)return null;
 const {x,y,z,H,floor,far}=sig;
 const centre=[(far[0]-far[16])*.5,(far[8]-far[24])*.5];
 const span=far.map((q,i)=>(q+far[(i+16)%32])/H);
 const diameter=Math.max(...span);
 if(diameter<.48||diameter>1.08||Math.min(...span)<.94*diameter)return null;
 if(far.some((f,i)=>Math.abs(f-(centre[0]*Math.cos(i*Math.PI/16)+centre[1]*Math.sin(i*Math.PI/16))-diameter*H*.5)>.038*H))return null;
 const proj=(i,n)=>(rest[i]*n[0]+rest[i+1]*n[1]+rest[i+2]*n[2]);
 // Sparse triangles in a modelled rim can be outnumbered by hundreds of
 // thousands of triangles in the body. Inspect all low corners for the rim.
 const feet=[],shins=[],hips=[],waist=[],neck=[],head=[],arms=[],rim=new Array(16).fill(-1);
 let rimTop=0;
 const stride=Math.max(1,Math.ceil(rest.length/300000));
 for(let i=0;i<rest.length;i+=3){
  const h=(proj(i,z)-floor)/H;
  if(h>.109&&i/3%stride!==0)continue;
  const a=(proj(i,x)-centre[0])/H,b=(proj(i,y)-centre[1])/H;
  if(h<=.109){
   if(a*a+b*b>.197*diameter*diameter){
    const k=Math.round(Math.atan2(b,a)*8/Math.PI)&15;rim[k]=Math.max(rim[k],h);rimTop=Math.max(rimTop,h);
   }
   continue;
  }
  const band=h<.19?feet:h>.23&&h<.32?shins:h>.355&&h<.399?hips:h>.50&&h<.555?waist:h>.63&&h<.748?arms:h>.765&&h<.824?neck:h>.854&&h<.951?head:null;
  if(band)band.push([a,b,h]);
 }
 if(rim.filter(v=>v>.035).length<14||rimTop>.10||[feet,shins,hips,waist,neck,head,arms].some(v=>v.length<20))return null;
 function mean(arr){
  let a=0,b=0,c=0;
  for(const p of arr){a+=p[0];b+=p[1];c+=p[2];}
  return [a/arr.length,b/arr.length,c/arr.length];
 }
 function pair(arr,guess){
  const mid=mean(arr);
  let aa=0,bb=0,ab=0;
  for(const p of arr){
   const i=p[0]-mid[0],j=p[1]-mid[1];aa+=i*i;bb+=j*j;ab+=i*j;
  }
  const theta=.5*Math.atan2(2*ab,aa-bb);
  let u=guess||[Math.cos(theta),Math.sin(theta)],o=mid,split;
  for(let k=0;k<5;k++){
   const buckets=[[],[]];for(const p of arr)buckets[+(u[0]*(p[0]-o[0])+u[1]*(p[1]-o[1])>0)].push(p);
   if(buckets.some(v=>v.length<.14*arr.length))return null;
   const [l,r]=buckets.map(mean),v=r[0]-l[0],w=r[1]-l[1],gap=Math.hypot(v,w);
   if(gap<.063||gap>.50)return null;
   const axis=[v/gap,w/gap];
   if(guess&&guess[0]*axis[0]+guess[1]*axis[1]<.67)return null;
   const rmse=buckets.map((bin,i)=>Math.sqrt(bin.reduce((s,p)=>s+(p[0]-(i?r:l)[0])**2+(p[1]-(i?r:l)[1])**2,0)/bin.length));
   o=mean([l,r]);u=axis;split={l,r,u,gap,rmse};
  }
  return split;
 }
 const low=pair(shins);if(!low||Math.max(...low.rmse)>.54*low.gap||Math.max(...low.rmse)>.095)return null;
 const ankles=pair(feet,low.u),legs=pair(hips,low.u);
 if(!ankles||!legs||legs.gap>.36)return null;
 const axis=low.u;
 const local=p=>[.5+p[0]*axis[0]+p[1]*axis[1],.5-p[0]*axis[1]+p[1]*axis[0],p[2]];
 const pelvis=local(mean([legs.l,legs.r]));
 const core=arr=>arr.map(local).filter(p=>Math.abs(p[0]-pelvis[0])<.105&&Math.abs(p[1]-pelvis[1])<.21);
 const band=core(waist),cap=core(neck);
 if(!band.length||!cap.length)return null;
 const top=local(mean(head)),body=mean(band),base=mean(cap);
 if(Math.hypot(top[0]-body[0],top[1]-body[1])>.245)return null;
 const s=head.reduce((s,p)=>s+(local(p)[0]-top[0])**2+(local(p)[1]-top[1])**2,0);
 if(Math.sqrt(s/head.length)>.131)return null;
 // Shoulder level sections can include the raised hand. Use only samples
 // within a shoulder-width of the torso, and retain a compact idle guide.
 const region=arms.map(local);
 const side=[-1,1].map(sign=>{
  const group=region.filter(p=>(p[0]-body[0])*sign>.071&&(p[0]-body[0])*sign<.159&&Math.abs(p[1]-body[1])<.15);
  return group.length?mean(group):[body[0]+sign*.098,body[1],.732];
 });
 const origin=x.map((v,i)=>v*centre[0]+y[i]*centre[1]+z[i]*floor);
 const u=x.map((v,i)=>v*axis[0]+y[i]*axis[1]),v=x.map((q,i)=>y[i]*axis[0]-q*axis[1]);
 const node=(label,parent,pivot,spin=[0,0,0],phase=0)=>({label,parent,pivot,centre:pivot,spin,phase});
 const nodes=[node('Pelvis',-1,[pelvis[0],pelvis[1],.454]),
  node('Rib cage',0,[body[0],body[1],.53],[-1.11,.18,.14]),
  node('Neck',1,[base[0],base[1],.794],[.51,.23,.66],.31),
  node('Head',2,[top[0],top[1],.863],[.63,-.27,1.06],.74),
  ...side.map((p,i)=>node(i?'Shoulder B':'Shoulder A',1,[p[0],p[1],.742],[.105,i?.225:-.225,.09],i?.53:.21))];
 for(const [j,k] of ['l','r'].entries()){
  const n=nodes.length,t=j?' B':' A';
  nodes.push(node('Hip'+t,0,local(legs[k])),node('Knee'+t,n,local(low[k])),node('Ankle'+t,n+1,local(ankles[k])));
 }
 return {key:'stance',procedural:true,v3:true,nodes,size:[H,H,H],axes:[u,v,z],origin:origin.map((q,i)=>q-.5*H*(u[i]+v[i])),shelf:rimTop};
}
// Candidate up direction from the largest facet on a substantial planar shelf.
// The farthest side of the plane contains the body. A second, independent
// anatomical or catalogue test decides whether to use this candidate.
function orbitShelfNormal(p){
 let best=0,u=0,v=0,w=0,h=0,area=0;
 for(let i=0;i<p.length;i+=9){
  const a=p[i+3]-p[i],b=p[i+4]-p[i+1],c=p[i+5]-p[i+2],d=p[i+6]-p[i],e=p[i+7]-p[i+1],f=p[i+8]-p[i+2];
  const x=b*f-c*e,y=c*d-a*f,z=a*e-b*d,q=x*x+y*y+z*z;
  area+=Math.sqrt(q);
  if(q>best){best=q;u=x;v=y;w=z;h=u*p[i]+v*p[i+1]+w*p[i+2];}
 }
 if(!(best>0)||Math.sqrt(best)<.00042*area)return null;
 let lo=0,hi=0;
 for(let i=0;i<p.length;i+=3){
  const t=p[i]*u+p[i+1]*v+p[i+2]*w-h;
  if(t<lo)lo=t;if(t>hi)hi=t;
 }
 if(hi-lo<=0||Math.min(-lo,hi)>.485*(hi-lo))return null;
 const s=(hi>=-lo?1:-1)/Math.sqrt(best);
 return [u*s,v*s,w*s];
}
module.exports={orbitStance,orbitShelfNormal};
