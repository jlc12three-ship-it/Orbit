'use strict';

// Both atlas families use height as Z. Internally measure in lateral / forward
// coordinates so the section search, paw roll and elbow direction agree.
function orbitQuad6(fit,rest){
 if(!fit||fit.lower||!rest||rest.length<900||rest.length%3)return fit;
 const {key,axes,size,origin,nodes,animal}=fit,saddle=key==='saddle';
 if(!saddle&&(key!=='animal'||!animal))return fit;
 if(!nodes?.[0]?.pivot||nodes.length+25>48||!axes||!origin||!size?.every(x=>Number.isFinite(x)&&x>0))return fit;
 if(saddle&&(!nodes[2]?.pivot||!nodes[4]?.pivot))return fit;
 const [u,v,w]=axes.map((a,i)=>a.map(x=>x/size[i]));
 const W=size[saddle?1:0],L=size[saddle?0:1],H=size[2];
 // The animal scanner's shelf is a contact tolerance, not a platform.
 const floor=saddle?Math.max(0,fit.shelf||0):0;
 const level=saddle?nodes[0].pivot[2]:animal.level,h=level-floor;
 const hind=saddle?1-nodes[4].pivot[0]:animal.hind,fore=saddle?1-nodes[2].pivot[0]:animal.fore;
 const gap=fore-hind,mid=(hind+fore)*.5;
 if(!(gap>.14&&h>.105&&level<.9))return fit;
 const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
 const point=(x,y,t)=>[saddle?1-y:x,saddle?x:y,floor+h*t].map(q=>clamp(q,0,1));
 // Deduplicate occupied plan cells within each section. Dense claws should
 // not pull the ankle off centre. Ignore the platform, belly and medial tail.
 const bins=Array.from({length:4},()=>Array.from({length:4},()=>new Set()));
 const resolution=256;
 for(let i=0;i<rest.length;i+=3){
  const a=rest[i]-origin[0],b=rest[i+1]-origin[1],c=rest[i+2]-origin[2];
  const t=(a*w[0]+b*w[1]+c*w[2]-floor)/h;
  if(t< (floor>0?.007:-.00001)||t>.91)continue;
  const first=a*u[0]+b*u[1]+c*u[2],second=a*v[0]+b*v[1]+c*v[2];
  const x=saddle?second:first,y=saddle?1-first:second;
  if(!Number.isFinite(x+y+t))return fit;
  if(Math.abs(x-.5)<(saddle?.055:t<.32?.085:.145))continue;
  const front=y>mid;
  if(Math.abs(y-(front?fore:hind))>gap*(saddle?.31:.385))continue;
  const k=(front?2:0)+(x>.5?1:0);
  const layer=t<.125?0:t<.31?1:t<.61?2:3;
  bins[k][layer].add(Math.floor(x*resolution)*512+Math.floor(y*resolution));
 }
 function centre(cells){
  if(cells.size<6)return null;
  const range=fn=>{
   const arr=Array.from(cells,fn).sort((a,b)=>a-b),trim=Math.floor(.045*arr.length);
   return [(arr[trim]+.5)/resolution,(arr[arr.length-1-trim]+.5)/resolution];
  };
  const [x1,x2]=range(k=>Math.floor(k/512)),[y1,y2]=range(k=>k%512);
  return {x:(x1+x2)*.5,y:(y1+y2)*.5,width:x2-x1,length:y2-y1};
 }
 const extra=[],legs=[],start=nodes.length;
 function add(label,parent,pivot){
  extra.push({label,parent,pivot,centre:pivot,spin:[0,0,0],phase:0});
  return start+extra.length-1;
 }
 const ground=add('Ground',0,point(.5,mid,0));
 for(let n=0;n<4;n++){
  const [pad,low,joint,high]=bins[n].map(centre);
  if(!pad||!low||!joint||!high||pad.length<.012||pad.width<.018)return fit;
  const front=n>=2,side=n%2?1:-1,dir=front?-1:1;
  const tag=(front?'Fore ':'Hind ')+(side>0?'R ':'L ');
  // Set the hip toward the barrel. Keep an explicit bend even on straight
  // cylindrical feet so the two-bone solution has room on both sides of rest.
  const ax=low.x,ay=low.y;
  const hx=.5+.79*(high.x-.5),hy=.68*high.y+.32*(front?fore:hind);
  const kx=.78*joint.x+.22*(ax+hx)*.5;
  const cy=(ay+hy)*.5,offset=clamp(dir*(joint.y-cy),.122*h*H/L,Math.min(.22*h*H/L,.20*gap));
  const ky=cy+dir*offset;
  const hip=add(tag+(front?'shoulder':'hip'),0,point(hx,hy,1));
  const knee=add(tag+(front?'elbow':'knee'),hip,point(kx,ky,.60));
  const ankle=add(tag+'ankle',knee,point(ax,ay,.20));
  const foot=add(tag+'foot',ankle,point(pad.x,pad.y,.078));
  const toe=add(tag+'toe',foot,point(pad.x,pad.y+.235*pad.length,.035));
  const heel=add(tag+'heel',foot,point(pad.x,pad.y-.29*pad.length,.035));
  const pole=saddle?[-dir,.15*side,0]:[.15*side,dir,0];
  legs.push({hip,knee,ankle,foot,toe,heel,pole,pad,ax,ay,kx,ky,hx,hy});
 }
 // Unsupported or merged contact patches are left with the original rig.
 for(let i=0;i<4;i+=2){
  const left=legs[i].pad,right=legs[i+1].pad;
  if((right.x-left.x)*W<.095*h*H||Math.abs(left.y-right.y)>.32*gap)return fit;
 }
 nodes.push(...extra);
 // Broad, fused feet leave less room for flexion at the hock.
 const spread=legs.reduce((s,l)=>s+l.pad.length,0)/(4*gap);
 const scale=clamp(.60-.42*spread,.38,.51);
 fit.lower={kind:'Quadruped',start,ground,legs,floor,scale,h,mid,gap};
 return fit;
}

// Local envelopes vanish at the centre planes of the four quadrants. At any
// one point only one leg can contribute, including on touching or fused legs.
function orbitQuadSkin6(input,skin){
 const {atlas,rest,rigidOwners}=input;
 if(atlas?.lower?.kind!=='Quadruped'||!skin)return skin;
 const {size,axes,origin,lower}=atlas;
 const {ground,legs,floor,h,mid,gap}=lower,saddle=atlas.key==='saddle';
 const hind=mid-gap*.5,contact=Math.max(.052,((atlas.shelf||0)-floor)/h);
 const [u,v,w]=axes.map((a,i)=>a.map(x=>x/size[i]));
 const {owners,weights}=skin;
 const smooth=(a,b,q)=>{
  const t=(q-a)/(b-a);
  return t<=0?0:t>=1?1:t*t*(3-2*t);
 };
 const ids=new Uint8Array(9),values=new Float64Array(9);
 let count;
 function add(id,value){
  if(value<=0)return;
  let i=count++;
  while(i>0&&values[i-1]<value){
   ids[i]=ids[i-1];values[i]=values[i-1];i--;
  }
  ids[i]=id;values[i]=value;
 }
 for(let i=0,j=0;i<rest.length;i+=3,j+=4){
  const a=rest[i]-origin[0],b=rest[i+1]-origin[1],c=rest[i+2]-origin[2];
  const z=a*w[0]+b*w[1]+c*w[2],t=(z-floor)/h;
  if(t>=1.12)continue;
  const rigid=rigidOwners?.[i/3]??-1;
  if(rigid>=0||(floor>0&&z<=floor+.0005)){
   if(rigid<=0&&t<.14){
    owners[j]=ground;weights[j]=1;
    for(let k=1;k<4;k++){owners[j+k]=0;weights[j+k]=0;}
   }
   continue;
  }
  const p=a*u[0]+b*u[1]+c*u[2],q=a*v[0]+b*v[1]+c*v[2];
  const x=saddle?q:p,y=saddle?1-p:q;
  const leg=legs[(x>.5?1:0)+(y>mid?2:0)],pad=leg.pad;
  const a1=smooth(.05,.23,t),a2=smooth(.21,.60,t),a3=smooth(.60,1,t);
  const cx=pad.x+(leg.ax-pad.x)*a1+(leg.kx-leg.ax)*a2+(leg.hx-leg.kx)*a3;
  const cy=pad.y+(leg.ay-pad.y)*a1+(leg.ky-leg.ay)*a2+(leg.hy-leg.ky)*a3;
  // Widen the central exclusion as the leg reaches the underside of
  // the barrel. Stay clear of the narrow seam across the sternum.
  const raised=smooth(.18,.53,t),inset=saddle?0:.10*raised;
  const side=smooth(.018+inset,Math.max(.075+inset,.82*Math.abs(cx-.5)+.40*inset),Math.abs(x-.5));
  const span=Math.min(.56*gap,Math.abs(cy-mid));
  const reach=smooth(span,.52*span,Math.abs(y-cy));
  // A low, sweeping tail may run beside a hind leg. End its influence
  // before the paw, even if the tail extends well away from the midline.
  const rear=saddle?0:smooth(hind-(.235-.18*raised)*gap,hind-(.42-.23*raised)*gap,y);
  const limb=side*reach*smooth(1.11,.43,t)*(1-rear);
  // The root is moving now. Fade any residual rest-space contribution at
  // ground level, including the tip of a resting tail and a low belly.
  const lift=Math.max(smooth(contact,.48,t),atlas.animal?.grounded?0:rear*smooth(contact,contact+.09,t));
  if(limb<=0&&lift===1)continue;
  count=0;
  add(ground,(1-limb)*(1-lift));
  for(let k=0;k<4;k++)add(owners[j+k],(1-limb)*lift*weights[j+k]);
  if(limb>0){
   const upper=smooth(.41,.78,t),shin=smooth(Math.max(.19,contact),.445,t),ankle=smooth(.055,.225,t);
   const along=(y-pad.y)/pad.length;
   const toe=smooth(.058,.36,along),heel=smooth(-.07,-.39,along);
   const paw=limb*(1-ankle);
   add(leg.hip,limb*upper);
   add(leg.knee,limb*shin*(1-upper));
   add(leg.ankle,limb*ankle*(1-shin));
   add(leg.foot,paw*(1-toe-heel));add(leg.toe,paw*toe);add(leg.heel,paw*heel);
  }
  // The ankle and ground have identical transforms during support. When
  // the two overlap on a fused limb, retain their exact total before the
  // four-slot reduction so a tail blend cannot displace the foot.
  if(count>4&&lift<1){
   let first=-1;
   for(let k=0;k<count;k++)if(ids[k]===leg.ankle||ids[k]===ground){
    if(first<0){first=k;continue;}
    const id=ids[first],sum=values[first]+values[k];
    for(let l=k;l<count-1;l++){ids[l]=ids[l+1];values[l]=values[l+1];}
    for(let l=first;l<count-2;l++){ids[l]=ids[l+1];values[l]=values[l+1];}
    count-=2;add(id,sum);break;
   }
  }
  // Taper towards zero at the fifth-ranked influence. A hard top-four
  // cut would switch nonzero owners abruptly along the shoulder.
  const cut=count>4?values[4]:0;
  let sum=0;
  for(let k=0;k<Math.min(count,4);k++)sum+=values[k]-cut;
  for(let k=0;k<4;k++){
   owners[j+k]=k<count?ids[k]:0;
   weights[j+k]=sum>1e-10?(k<count?(values[k]-cut)/sum:0):(k===0?1:0);
  }
 }
 return skin;
}

module.exports={orbitQuad6,orbitQuadSkin6};
