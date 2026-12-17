// Work in units of body height for all distances, including on rectangular
// atlas frames. Re-use the stance scan's slots so saved joint labels survive.
function orbitBiped6(fit,rest){
 if(!fit?.nodes||fit.lower||!rest||!['stance','double','thorn','reach'].includes(fit.key))return fit;
 const {nodes,origin,size,axes}=fit,stance=fit.key==='stance',start=nodes.length;
 if(start+(stance?7:13)>48||!nodes[0]?.pivot||!size||!axes||!origin||!(Math.min(...size)>0))return fit;
 if(stance&&['Hip A','Knee A','Ankle A','Hip B','Knee B','Ankle B'].some((label,i)=>nodes[6+i]?.label!==label))return fit;
 const H=size[2],sx=size[0]/H,sy=size[1]/H,floor=fit.shelf||0;
 const [u,v,w]=axes.map(a=>a.map(t=>t/H));
 const pelvis=nodes[0].pivot,hipZ=pelvis[2]+(stance?.046:-.029),ankleZ=floor+.07,kneeZ=(hipZ+ankleZ)*.5+(stance?.022:.01);
 if(!(hipZ>ankleZ+.18&&hipZ<.59&&floor>=0))return fit;
 // Sample occupied cells, not triangle incidence. A dense boot buckle or
 // duplicated STL corners must not have the mass of an entire lower leg.
 const bands=[[],[],[],[]],seen=new Set();
 for(let i=0;i<rest.length;i+=3){
  const a=rest[i]-origin[0],b=rest[i+1]-origin[1],c=rest[i+2]-origin[2];
  const z=a*w[0]+b*w[1]+c*w[2];
  const k=z>floor+.001&&z<floor+.047?0:
   Math.abs(z-ankleZ)<.021?1:Math.abs(z-kneeZ)<.026?2:Math.abs(z-hipZ)<.023?3:-1;
  if(k<0)continue;
  const x=a*u[0]+b*u[1]+c*u[2],y=a*v[0]+b*v[1]+c*v[2];
  if(!Number.isFinite(x+y)||Math.abs(x)>3||Math.abs(y)>3)continue;
  const cell=(Math.round(x*256)*2048+Math.round(y*256))*256+Math.round(z*256);
  if(!seen.has(cell)){seen.add(cell);bands[k].push([x,y]);}
 }
 const centre=(points,z)=>{
  const p=[0,0,z];
  for(let j=0;j<2;j++){
   const t=points.map(q=>q[j]).sort((a,b)=>a-b),k=Math.floor(.07*t.length);
   p[j]=(t[k]+t[t.length-1-k])*.5;
  }
  return p;
 };
 const dist=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
 const middle=(p,q)=>(p[0]+q[0])*.5;
 const findPair=(band,z,mid,prev,limit)=>{
  const pair=[[],[]];
  for(const p of band){
   const j=+(p[0]>mid);
   if(!prev||(dist(p,prev[j])<limit&&(z!==hipZ||(p[0]-prev[j][0])*(j?1:-1)<.059)))pair[j].push(p);
  }
  if(pair.some(ps=>ps.length<12))return null;
  const result=pair.map(ps=>centre(ps,z)),gap=result[1][0]-result[0][0];
  if(gap<.055||gap>.66)return null;
  for(let j=0;j<2;j++){
   const p=result[j],r=pair[j].map(q=>dist(q,p)).sort((a,b)=>a-b);
   // Reject grossly dispersed sections, such as a wide pedestal.
   if(r[Math.floor(.8*r.length)]>Math.min(.16,gap*.79))return null;
  }
  return result;
 };
 const ankles=findPair(bands[1],ankleZ,pelvis[0]*sx);
 if(!ankles)return fit;
 const knees=findPair(bands[2],kneeZ,middle(...ankles),ankles,.19);
 if(!knees)return fit;
 const hips=findPair(bands[3],hipZ,middle(...knees),knees,.173);
 if(!hips)return fit;
 const chains=[];
 for(let j=0;j<2;j++){
  const ankle=ankles[j],knee=knees[j],hip=hips[j];
  // Estimate the long axis of the footprint and resolve its sign using
  // the ankle. The toe is usually farther from the shin than the heel.
  const sole=bands[0].filter(p=>dist(p,ankle)<.28&&dist(p,ankle)<dist(p,ankles[1-j]));
  if(sole.length<18)return fit;
  const mid=centre(sole,0);
  let xx=0,xy=0,yy=0;
  for(const p of sole){
   const a=p[0]-mid[0],b=p[1]-mid[1];xx+=a*a;xy+=a*b;yy+=b*b;
  }
  const angle=.5*Math.atan2(2*xy,xx-yy);
  let dx=Math.cos(angle),dy=Math.sin(angle);
  if((mid[0]-ankle[0])*dx+(mid[1]-ankle[1])*dy<0){dx=-dx;dy=-dy;}
  const along=p=>(p[0]-ankle[0])*dx+(p[1]-ankle[1])*dy;
  sole.sort((a,b)=>along(a)-along(b));
  const n=Math.ceil(sole.length*.18),heel=centre(sole.slice(0,n),floor+.012),toe=centre(sole.slice(-n),floor+.012);
  const length=dist(heel,toe);
  if(!(length>.043&&length<.36&&along(toe)>.025&&along(heel)<.025))return fit;
  // On nearly straight legs the section often captures more calf than
  // kneecap. Bias the hinge toward the toe so a small dip bends forward.
  const t=(kneeZ-ankleZ)/(hipZ-ankleZ);
  const ox=ankle[0]+(hip[0]-ankle[0])*t,oy=ankle[1]+(hip[1]-ankle[1])*t;
  const bend=(knee[0]-ox)*dx+(knee[1]-oy)*dy;
  if(bend<.013&&bend>-.018){
   knee[0]=ox+.45*(knee[0]-ox)+dx*(.013-.45*bend);
   knee[1]=oy+.45*(knee[1]-oy)+dy*(.013-.45*bend);
  }
  const foot=[heel[0]+(toe[0]-heel[0])*.57,heel[1]+(toe[1]-heel[1])*.57,floor+.026];
  chains.push({hip,knee,ankle,foot,heel,toe,pole:[dx,dy,0]});
 }
 const make=(label,parent,p)=>{
  const pivot=[p[0]/sx,p[1]/sy,p[2]];
  return {label,parent,pivot,centre:pivot,spin:[0,0,0],phase:0};
 };
 const ground=nodes.push(make('Ground',0,[middle(...ankles),(ankles[0][1]+ankles[1][1])*.5,floor]))-1;
 const legs=chains.map((chain,j)=>{
  const suffix=j?' B':' A',leg={pole:chain.pole};
  let parent=0;
  for(const name of ['hip','knee','ankle','foot','toe','heel']){
   const label=name[0].toUpperCase()+name.slice(1)+suffix;
   const index=stance&&['hip','knee','ankle'].includes(name)?nodes.findIndex(n=>n.label===label):nodes.length;
   nodes[index]=make(label,name==='heel'?leg.foot:parent,chain[name]);
   leg[name]=parent=index;
  }
  return leg;
 });
 // Broad, flexed thighs need less travel to keep the crease at the knee stable.
 const scale=fit.key==='double'?.70:fit.key==='reach'?.80:1;
 fit.lower={start,ground,legs,kind:'Biped',floor,scale};
 return fit;
}

// Replace just the root and legacy leg shares. Non-leg influences keep their
// original values, including on arms and tails hanging below the pelvis.
function orbitBipedSkin6(input,skin){
 const {atlas,rest,rigidOwners}=input;
 if(atlas?.lower?.kind!=='Biped'||!skin)return skin;
 const {nodes,size,origin,axes,lower:{legs,ground,floor}}=atlas;
 const {owners,weights}=skin,H=size[2];
 const [u,v,w]=axes.map(a=>a.map(t=>t/H));
 const free=new Uint8Array(nodes.length);free[0]=1;
 const point=id=>nodes[id].centre.map((t,j)=>t*(size[j]/H));
 const pair=legs.map(l=>{
  for(const id of [l.hip,l.knee,l.ankle])free[id]=1;
  const h=point(l.hip),k=point(l.knee),a=point(l.ankle),heel=point(l.heel),toe=point(l.toe);
  const x=toe[0]-heel[0],y=toe[1]-heel[1],d=Math.max(.0004,x*x+y*y);
  return {l,h,k,a,heel,x:x/d,y:y/d};
 });
 const clamp=t=>Math.max(0,Math.min(1,t));
 const smooth=(a,b,t)=>{const q=clamp((t-a)/(b-a));return q*q*(3-2*q);};
 const stop=Math.max(pair[0].h[2],pair[1].h[2])+.04;
 // Short fixed buffers keep allocation independent of mesh density.
 const ids=new Uint8Array(12),shares=new Float64Array(12);
 let count=0;
 function put(id,q){
  if(q>0){ids[count]=id;shares[count++]=q;}
 }
 function distance(leg,x,y,z){
  const lo=z<leg.k[2]?leg.a:leg.k,hi=z<leg.k[2]?leg.k:leg.h;
  const f=clamp((z-lo[2])/Math.max(.001,hi[2]-lo[2]));
  const dx=x-lo[0]-(hi[0]-lo[0])*f,dy=y-lo[1]-(hi[1]-lo[1])*f;
  return Math.sqrt(dx*dx+dy*dy);
 }
 function bind(leg,x,y,z,share){
  if(share<=0)return;
  const {l,k,a,heel}=leg;
  const thigh=smooth(k[2]-.068,k[2]+.068,z);
  const shank=smooth(a[2]-.022,a[2]+.069,z);
  put(l.hip,share*thigh);
  put(l.knee,share*(1-thigh)*shank);
  const low=share*(1-thigh)*(1-shank);
  if(low>0){
   const ankle=smooth(a[2]-.047,a[2]+.013,z);
   const t=(x-heel[0])*leg.x+(y-heel[1])*leg.y;
   const back=1-smooth(.02,.43,t),front=smooth(.62,.92,t);
   put(l.ankle,low*ankle);
   put(l.heel,low*(1-ankle)*back);
   put(l.toe,low*(1-ankle)*front);
   put(l.foot,low*(1-ankle)*(1-front-back));
  }
 }
 for(let i=0,j=0;i<rest.length;i+=3,j+=4){
  const a=rest[i]-origin[0],b=rest[i+1]-origin[1],c=rest[i+2]-origin[2];
  const z=a*w[0]+b*w[1]+c*w[2];
  if(z>stop)continue;
  const lock=rigidOwners?.[j>>2]??-1;
  if(lock>0)continue;
  if((floor>0&&z<=floor+.001)||(lock===0&&z<=floor+.01)){
   owners[j]=ground;weights[j]=1;
   for(let k=j+1;k<j+4;k++){owners[k]=0;weights[k]=0;}
   continue;
  }
  if(lock===0)continue;
  const x=a*u[0]+b*u[1]+c*u[2],y=a*v[0]+b*v[1]+c*v[2];
  const da=distance(pair[0],x,y,z),db=distance(pair[1],x,y,z);
  const active=(1-smooth(stop-.14,stop,z))*(1-smooth(.105,.168,Math.min(da,db))*smooth(floor+.096,floor+.153,z));
  count=0;
  let pool=0;
  for(let k=j;k<j+4;k++)if(free[owners[k]])pool+=weights[k];else put(owners[k],weights[k]);
  if(!pool)continue;
  const first=count;
  // Share a fused seam across both knees instead of cutting on a hard plane.
  const side=smooth(-.046,.046,da-db);
  put(0,1-active);
  bind(pair[0],x,y,z,active*(1-side));
  bind(pair[1],x,y,z,active*side);
  // Keep the largest lower-body shares that fit in the shader. Renormalize
  // only those shares, leaving other branches unmodified.
  while(count>4){
   let lo=first;
   for(let k=first+1;k<count;k++)if(shares[k]<shares[lo])lo=k;
   ids[lo]=ids[--count];shares[lo]=shares[count];
  }
  let sum=0;
  for(let k=first;k<count;k++)sum+=shares[k];
  if(!(sum>0))continue;
  let best=0;
  for(let k=0;k<4;k++){
   weights[j+k]=k<count?shares[k]*(k<first?1:pool/sum):0;
   owners[j+k]=k<count?ids[k]:0;
   if(weights[j+k]>weights[j+best])best=k;
  }
  if(best){
   const id=owners[j],weight=weights[j];
   owners[j]=owners[j+best];weights[j]=weights[j+best];owners[j+best]=id;weights[j+best]=weight;
  }
 }
 return skin;
}
module.exports={orbitBiped6,orbitBipedSkin6};
