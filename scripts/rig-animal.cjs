// Infer a supported quadruped from paired contact patches, then follow the
// lifted end and the trailing end in separate frames. All coordinates are
// derived from this mesh. A failed anatomical test leaves the next fitter free.
function orbitAnimal(rest,up=[0,0,1]){
 if(!rest||rest.length<900||rest.length%3||!up||up.length!==3)return null;
 const norm=Math.hypot(...up);
 if(!Number.isFinite(norm)||norm<1e-8)return null;
 const z=Array.from(up,q=>q/norm),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const tmp=cross(Math.abs(z[0])<.8?[1,0,0]:[0,1,0],z),A=tmp.map(a=>a/Math.hypot(...tmp)),B=cross(z,A);
 const proj=(i,u)=>rest[i]*u[0]+rest[i+1]*u[1]+rest[i+2]*u[2];
 const stride=3*Math.max(1,Math.ceil(rest.length/90000));
 const cloud=[];
 let lo=Infinity,hi=-Infinity;
 for(let i=0;i<rest.length;i+=3){
  const h=proj(i,z);
  lo=Math.min(lo,h);hi=Math.max(hi,h);
  if(i%stride===0)cloud.push([proj(i,A),proj(i,B),h]);
 }
 const H=hi-lo;
 if(!Number.isFinite(H)||H<1e-9)return null;
 // The narrowest strip is less sensitive to a dense, off-axis tail than
 // a covariance fit. Refine the angle before testing the contacts.
 let width=Infinity,angle=0;
 function search(start,step,count){
  for(let j=0;j<count;j++){
   const t=start+step*j,a=Math.cos(t),b=Math.sin(t);
   let l=Infinity,r=-Infinity;
   for(const p of cloud){
    const q=p[0]*a+p[1]*b;
    if(q<l)l=q;if(q>r)r=q;
    if(r-l>width)break;
   }
   if(r-l<width){width=r-l;angle=t;}
  }
 }
 search(0,Math.PI/36,36);search(angle-Math.PI/36,Math.PI/360,21);
 let u=A.map((q,k)=>q*Math.cos(angle)+B[k]*Math.sin(angle)),v=cross(z,u);
 let left=Infinity,right=-Infinity,back=Infinity,front=-Infinity;
 for(let i=0;i<rest.length;i+=3){
  const a=proj(i,u),b=proj(i,v);
  left=Math.min(left,a);right=Math.max(right,a);back=Math.min(back,b);front=Math.max(front,b);
 }
 const W=right-left,L=front-back;
 if(!(W>.12*H&&L>1.8*W&&L>.78*H&&L<7*H))return null;
 // A footprint is a bilateral patch, not merely an isolated low point.
 // Rasterise in plan so tessellation density doesn't determine its score.
 const rows=48,cols=24,grid=new Uint8Array(rows*cols);
 for(let i=0;i<rest.length;i+=3){
  if(proj(i,z)>lo+.056*H)continue;
  const x=Math.min(cols-1,Math.floor((proj(i,u)-left)/W*cols));
  const y=Math.min(rows-1,Math.floor((proj(i,v)-back)/L*rows));
  grid[y*cols+x]=1;
 }
 const pairs=[];
 for(let j=0;j<rows;j++){
  let a=0,b=0;
  for(let k=0;k<9;k++){a+=grid[j*cols+k];b+=grid[j*cols+cols-1-k];}
  const score=Math.min(a,b);
  if(score<3)continue;
  let p=pairs[pairs.length-1];
  if(!p||p.last+1<j){p={first:j,last:j,total:0,pos:0};pairs.push(p);}
  p.last=j;p.total+=score;p.pos+=score*(j+.5);
 }
 const feet=pairs.filter(p=>p.total>=10);
 if(feet.length!==2)return null;
 const [a,b]=feet.map(p=>p.pos/(p.total*rows));
 const span=b-a;
 if(span<.145||span>.56||a<.10||b>.9||feet[1].first-feet[0].last<3)return null;
 for(const p of cloud){
  const x=p[0]*Math.cos(angle)+p[1]*Math.sin(angle),y=p[1]*Math.cos(angle)-p[0]*Math.sin(angle);
  p[0]=(x-left)/W;p[1]=(y-back)/L;p[2]=(p[2]-lo)/H;
 }
 const clamp=x=>Math.min(1,Math.max(0,x));
 // Quantile envelopes resist isolated horn tips, ridges and spikes.
 function section(test){
  const X=[],Y=[],Z=[];
  for(const p of cloud)if(test(p)){X.push(p[0]);Y.push(p[1]);Z.push(p[2]);}
  if(X.length<8)return null;
  const bounds=q=>{q.sort((a,b)=>a-b);const i=Math.floor(q.length*.055);return [q[i],q[q.length-1-i]];};
  const box=[X,Y,Z].map(bounds);
  return {mid:box.map(v=>(v[0]+v[1])/2),range:box.map(v=>v[1]-v[0]),box};
 }
 const rear=section(p=>p[1]<a*.57),nose=section(p=>p[1]>1-(1-b)*.57);
 if(!rear||!nose)return null;
 const score=q=>q.mid[2]+.25*q.range[0];
 if(Math.abs(score(rear)-score(nose))<.165)return null;
 const reverse=score(rear)>score(nose);
 if(reverse){
  u=u.map(q=>-q);v=v.map(q=>-q);left=-right;back=-front;
  for(const q of [rear,nose]){q.mid[0]=1-q.mid[0];q.mid[1]=1-q.mid[1];}
  for(const p of cloud){p[0]=1-p[0];p[1]=1-p[1];}
 }
 const f=reverse?1-a:b,h=reverse?1-b:a,head=reverse?rear:nose,tail=reverse?nose:rear;
 if(head.mid[2]<.43||head.range[0]<.12||tail.range[0]>.85||h<.23||Math.abs(head.mid[0]-.5)>.21)return null;
 const core=section(p=>Math.abs(p[1]-(h+f)*.5)<span*.26&&Math.abs(p[0]-.5)<.18);
 const barrel=section(p=>Math.abs(p[1]-(h+f)*.5)<span*.20);
 if(!core||!barrel||barrel.range[0]<.23||core.range[2]<.095)return null;
 const level=core.mid[2];
 const spine=y=>section(p=>Math.abs(p[1]-y)<.1*span&&Math.abs(p[0]-.5)<.23&&p[2]>level*.33);
 const rump=spine(h),shoulder=spine(f);
 if(!rump||!shoulder)return null;
 const root=[core.mid[0],h,rump.mid[2]],chest=[core.mid[0],(f+h)*.5,level];
 const withers=[core.mid[0],f,Math.min(shoulder.mid[2],level*1.22)];
 // A steep neck needs inclined sections. Follow the path to the leading
 // mass, and put the skull hinge at the narrowest plausible upper section.
 if(head.range[2]>.45){
  const cap=section(p=>p[1]>f&&p[2]>head.mid[2]);if(cap)head.mid=cap.mid;
 }
 const dy=(head.mid[1]-f)*L,dz=(head.mid[2]-withers[2])*H,d2=dy*dy+dz*dz;
 if(d2<.025*H*H)return null;
 const along=p=>((p[1]-f)*L*dy+(p[2]-withers[2])*H*dz)/d2;
 let best=Infinity,hinge=null;
 for(let k=5;k<=10;k++){
  const t=k/12,q=section(p=>Math.abs(along(p)-t)<.052&&p[1]>f-.22*span);
  if(!q)continue;
  const cost=q.range[0]+1.4*(t-.69)**2;
  if(cost<best){best=cost;hinge=q.mid;}
 }
 if(!hinge)return null;
 const neck=section(p=>Math.abs(along(p)-.20)<.115&&p[1]>f-.18*span&&p[2]>level*.50&&Math.abs(p[0]-.5)<.30);
 if(!neck)return null;
 const nodes=[];
 function add(label,parent,p,spin=[0,0,0],phase=0){
  const pivot=p.map(clamp);
  nodes.push({label,parent,pivot,centre:pivot,spin,phase});
 }
 add('Core',-1,root);
 add('Chest',0,chest,[.94,.1,.23]);
 add('Neck',1,neck.mid,[1.6,.52,2.45],.48);
 add('Head',2,hinge,[-2.86,-.85,4.36],1.07);
 const contactEnd=reverse?1-(feet[1].last+1)/rows:feet[0].first/rows;
 const tailStart=Math.min(contactEnd,h-.10*span);
 const tailParts=[1,.65,.30].map(t=>section(p=>Math.abs(p[1]-tailStart*t)<tailStart*.065));
 if(tailParts.some(q=>!q))return null;
 let clearance=1;
 for(const p of cloud)if(p[1]<tailStart*.9)clearance=Math.min(clearance,p[2]);
 const grounded=clearance<.055;
 for(let i=0;i<3;i++){
  const m=grounded?[.15,.23,.52][i]:1;
  add(['Tail root','Tail bend','Tail tip'][i],i===0?0:i+3,tailParts[i].mid,[m*(.46+.23*i),.15*m,m*(2.05+1.46*i)],.63+.84*i);
 }
 const origin=u.map((q,i)=>q*left+v[i]*back+z[i]*lo);
 return {key:'animal',procedural:true,v3:true,nodes,axes:[u,v,z],size:[W,L,H],origin,shelf:.032,
  animal:{hind:h,fore:f,level,grounded,clearance,head:head.mid,withers}};
}

// The chest, neck and head increase their share along the line of the
// lifted branch. The tail has an independent falloff so the hind legs and
// ground can stay planted. Adjacent partition differences sum to one and
// the fore and aft bands never overlap. No per-triangle ownership seams.
function orbitAnimalWeights({rest,rigidOwners,atlas}){
 const {size,origin,axes,nodes,animal}=atlas;
 const [u,v,w]=axes.map((a,i)=>a.map(t=>t/size[i]));
 const count=rest.length/3,owners=new Uint8Array(count*4),weights=new Float32Array(count*4);
 const smooth=(a,b,x)=>{
  if(Math.abs(b-a)<1e-9)return x<a?0:1;
  const t=(x-a)/(b-a);
  return t<=0?0:t>=1?1:t*t*(3-2*t);
 };
 const {level,head,withers,hind,fore,grounded}=animal;
 const f=nodes.map(n=>n.centre),gap=fore-hind;
 const dy=(head[1]-withers[1])*size[1],dz=(head[2]-withers[2])*size[2];
 const den=Math.max(1e-18,dy*dy+dz*dz),ay=dy*size[1]/den,az=dz*size[2]/den;
 const project=p=>(p[1]-fore)*ay+(p[2]-withers[2])*az;
 const neck=project(f[2]),skull=project(f[3]);
 const first=f[4][1],second=f[5][1],last=f[6][1];
 const shoulder=Math.max(.10,Math.min(.94*level,.54)),low=Math.max(.032,atlas.shelf);
 // A floating tail is free above its measured clearance. The grounded
 // variant fades out only the portion high enough to clear the floor.
 const free=grounded?Math.min(.24,Math.max(.087,1.83*f[6][2])):Math.max(.052,Math.min(.105,animal.clearance-.005));
 const steep=smooth(.77,.94,dz/Math.sqrt(den));
 for(let i=0,k=0;i<count;i++,k+=4){
  const a=rest[3*i]-origin[0],b=rest[3*i+1]-origin[1],c=rest[3*i+2]-origin[2];
  const z=a*w[0]+b*w[1]+c*w[2];
  if(z<=low){weights[k]=1;continue;}
  if(rigidOwners&&rigidOwners[i]>=0){owners[k]=rigidOwners[i];weights[k]=1;continue;}
  const y=a*v[0]+b*v[1]+c*v[2];
  if(y<hind){
   const reach=smooth(low,free,z)*smooth(hind,first-.34*(first-second),y);
   const bend=smooth(second+.5*(first-second),second-.56*(second-last),y);
   const tip=smooth(last+.5*(second-last),last*.55,y);
   owners[k+1]=4;owners[k+2]=5;owners[k+3]=6;
   weights[k]=1-reach;weights[k+1]=reach*(1-bend);weights[k+2]=reach*bend*(1-tip);weights[k+3]=reach*bend*tip;
  }else{
   const t=(y-fore)*ay+(z-withers[2])*az;
   const lift=smooth(Math.max(low,.24*shoulder),shoulder,z);
   // Keep lateral forelimbs out of neck motion. On steep necks a raised
   // back detail behind the shoulders can otherwise follow the skull.
   const side=Math.abs(a*u[0]+b*u[1]+c*u[2]-f[2][0]);
   const outer=(1-smooth(.95*level,1.55*level,z))*smooth(.12,.31,side)*(1-smooth(fore,fore+.46*gap,y));
   const spine=steep*smooth(level,level*1.38,z);
   const chest=lift*smooth(hind+gap*.74*spine,Math.max(hind+.84*gap,f[1][1]+gap*(.33+spine*.15)),y);
   const raise=smooth(neck-.31,neck+.32,t)*smooth(fore-.31*gap,fore+.10*gap,y)*(1-outer);
   const look=smooth(skull-.36,skull+.32,t);
   owners[k+1]=1;owners[k+2]=2;owners[k+3]=3;
   weights[k]=1-chest;weights[k+1]=chest*(1-raise);weights[k+2]=chest*raise*(1-look);weights[k+3]=chest*raise*look;
  }
  for(let j=k+1;j<k+4;j++)if(weights[j]>weights[k]){
   const q=weights[k],id=owners[k];weights[k]=weights[j];weights[j]=q;owners[k]=owners[j];owners[j]=id;
  }
 }
 return {owners,weights};
}
module.exports={orbitAnimal,orbitAnimalWeights};
