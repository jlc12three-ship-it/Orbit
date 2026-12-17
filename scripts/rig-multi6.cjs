'use strict';

// The crawler's original leg markers described broad regions of the trunk.
// Replace them with four pairs of independent chains. The scorpion has a
// raised plinth and a different pose on each side. Keep its two claws free.
function orbitMulti6(fit,rest){
 const crawler=fit?.key==='crawler';
 if((!crawler&&fit?.key!=='pincers')||fit.lower||fit.nodes?.length!==(crawler?12:7)||
    !rest?.length||rest.length%3||!fit.axes||!fit.origin||!fit.size?.every(v=>v>0&&Number.isFinite(v)))return fit;
 const {origin,axes,size}=fit;
 const floor=crawler?0:(fit.shelf||.05984);
 if(crawler?fit.shelf>.004:Math.abs(floor-.05984)>.004)return fit;
 // Hip, knee, ankle search centre and contact search centre, in atlas space.
 const rows=crawler?[
  [.36,.267,.343, .213,.263,.287, .214,.241, .224,.201],
  [.36,.370,.355, .211,.368,.303, .216,.375, .138,.346],
  [.36,.465,.355, .213,.471,.305, .213,.500, .148,.469],
  [.36,.557,.341, .212,.588,.292, .214,.625, .151,.612]
 ]:[
  [.403,.400,.107, .240,.322,.141, .179,.301, .152,.292],
  [.406,.454,.104, .244,.470,.172, .173,.523, .149,.534],
  [.408,.506,.103, .241,.616,.204, .178,.663, .161,.676],
  [.403,.561,.101, .274,.772,.221, .236,.855, .226,.875],
  [.586,.398,.109, .751,.299,.143, .787,.279, .815,.262],
  [.585,.452,.106, .735,.508,.164, .804,.558, .826,.570],
  [.585,.507,.102, .753,.616,.178, .817,.669, .838,.691],
  [.595,.573,.102, .711,.786,.212, .752,.866, .764,.891]
 ];
 // A plate alone must never supply the evidence for a foot. Measure the
 // tip above the plate and a separate band around the rising shank.
 const bounds=()=>[Infinity,Infinity,-Infinity,-Infinity];
 const guides=[];
 for(let i=0;i<8;i++){
  const r=(crawler?rows[i%4]:rows[i]).slice();
  if(crawler&&i>=4)for(const j of [0,3,6,8])r[j]=.997-r[j];
  guides.push({r,tip:bounds(),shaft:bounds()});
 }
 for(let k=0;k<rest.length;k+=3){
  const a=rest[k]-origin[0],b=rest[k+1]-origin[1],c=rest[k+2]-origin[2];
  const z=(a*axes[2][0]+b*axes[2][1]+c*axes[2][2])/size[2];
  if(z>(crawler?.165:.108)||z<floor+(crawler?-.0001:.002))continue;
  const x=(a*axes[0][0]+b*axes[0][1]+c*axes[0][2])/size[0];
  const y=(a*axes[1][0]+b*axes[1][1]+c*axes[1][2])/size[1];
  const low=z<=(crawler?.023:.077);
  if(!low&&z<(crawler?.083:.080))continue;
  const end=x<.5?4:8;
  for(let i=end-4;i<end;i++){
   const {r,tip,shaft}=guides[i],j=low?8:6;
   if(Math.abs(x-r[j])>(crawler?(low?.14:.09):(low?.069:.047))||
      Math.abs(y-r[j+1])>(crawler?.055:.054))continue;
   const m=low?tip:shaft;
   m[0]=Math.min(m[0],x);m[1]=Math.min(m[1],y);
   m[2]=Math.max(m[2],x);m[3]=Math.max(m[3],y);
  }
 }
 const start=crawler?4:7,nodes=fit.nodes.slice(0,start),legs=[];
 const add=(label,parent,pivot)=>nodes.push({label,parent,pivot,centre:pivot.slice(),spin:[0,0,0],phase:0})-1;
 const ground=add('Ground',0,[.5,.5,floor]);
 for(let i=0;i<8;i++){
  const {r,tip,shaft}=guides[i],side=i<4?-1:1;
  for(const m of [tip,shaft]){
   if(!(m[2]-m[0]>(crawler?.051:.011)&&m[3]-m[1]>(crawler?.024:.009)))return fit;
  }
  // Reject a continuous sheet filling the search window instead of a
  // discrete shaft. Follow the measured offset at the knee and partway
  // at the hip to compensate for residual azimuth error in the atlas.
  if(shaft[2]-shaft[0]>(crawler?.16:.092)||shaft[3]-shaft[1]>(crawler?.09:.091))return fit;
  const x=(shaft[0]+shaft[2])/2,y=(shaft[1]+shaft[3])/2;
  const joint=(j,w)=>[r[j]+w*(x-r[6]),r[j+1]+w*(y-r[7]),r[j+2]];
  const p=(i<4?'A':'B')+(1+i%4)+' ';
  const hip=add(p+'hip',0,joint(0,.35)),knee=add(p+'knee',hip,joint(3,.86));
  const ankle=add(p+'ankle',knee,[x,y,crawler?.109:.092]);
  const foot=add(p+'foot',ankle,[(tip[0]+tip[2])/2,(tip[1]+tip[3])/2,floor]);
  legs.push({hip,knee,ankle,foot,toe:-1,heel:-1,pole:crawler?[side,0,.3]:[0,0,1]});
 }
 fit.lower={start,ground,legs,kind:'Multi-leg',floor,scale:crawler?.78:.5};
 if(crawler)fit.lower.originalNodes=fit.nodes;
 fit.nodes=nodes;
 return fit;
}


// Work in physical coordinates scaled by height so long or broad sculpts
// do not pull one leg's weights through the gap to its neighbour.
function orbitMultiSkin6(input,skin){
 const {atlas,rest,rigidOwners}=input;
 if(!atlas?.lower||!skin||!['crawler','pincers'].includes(atlas.key))return skin;
 const {nodes,lower,origin,axes,size}=atlas,{ground,floor,start}=lower;
 const {weights,owners}=skin,crawler=atlas.key==='crawler';
 const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
 const H=size[2],X=size[0]/H,Y=size[1]/H;
 const point=i=>nodes[i].centre.map((q,j)=>q*size[j]/H);
 const segment=(p,q)=>{
  const dx=q[0]-p[0],dy=q[1]-p[1],dz=q[2]-p[2];
  const inv=1/Math.max(dx*dx+dy*dy+dz*dz,1e-12);
  return (x,y,z)=>{
   x-=p[0];y-=p[1];z-=p[2];
   const t=Math.max(0,Math.min(1,(x*dx+y*dy+z*dz)*inv));
   return (x-t*dx)**2+(y-t*dy)**2+(z-t*dz)**2;
  };
 };
 const chains=lower.legs.map(leg=>{
  const [h,k,a,f]=[leg.hip,leg.knee,leg.ankle,leg.foot].map(point);
  // The bisector gives a continuous hip-to-shin blend at the knee.
  const unit=(p,q)=>{const v=q.map((n,j)=>n-p[j]),l=Math.max(Math.hypot(...v),1e-8);return v.map(n=>n/l);};
  const u=unit(h,k),v=unit(k,a),dir=u.map((n,j)=>n+v[j]);
  const axis=dir.map(n=>n/Math.max(Math.hypot(...dir),1e-8));
  return {...leg,h,k,a,f,axis,upper:segment(h,k),lower:segment(k,a),sole:segment(a,f)};
 });
 const width=crawler?.155:.076,core=crawler?.083:.032;
 const row=new Float64Array(nodes.length);
 const best=new Int32Array(4);
 for(let v=0;v<rest.length/3;v++){
  const i=v*3,j=v*4,rigid=rigidOwners?.[v]??-1;
  if(rigid>0)continue;
  const a=rest[i]-origin[0],b=rest[i+1]-origin[1],c=rest[i+2]-origin[2];
  const z=(a*axes[2][0]+b*axes[2][1]+c*axes[2][2])/H;
  // Keep the entire plinth fixed, including rigid labels from the print scan.
  if(rigid===0||(!crawler&&z<=floor+.0008)){
   owners[j]=ground;weights[j]=1;weights.fill(0,j+1,j+4);owners.fill(0,j+1,j+4);continue;
  }
  if(z>(crawler?.52:.31)){
   if(crawler)for(let k=j;k<j+4;k++)if(owners[k]>=start)owners[k]=0;
   continue;
  }
  const x=(a*axes[0][0]+b*axes[0][1]+c*axes[0][2])/H;
  const y=(a*axes[1][0]+b*axes[1][1]+c*axes[1][2])/H;
  const end=x<.5*X?4:8;
  let limb=null,d2=width*width;
  for(let n=end-4;n<end;n++){
   const L=chains[n],d=Math.min(L.upper(x,y,z),L.lower(x,y,z),L.sole(x,y,z));
   if(d<d2){limb=L;d2=d;}
  }
  // The broad tail print and the underside of the carapace also rest
  // on the floor. Fade their attachment to the moving body over height.
  const free=smooth((z-floor-(crawler?.052:.012))/(crawler?.15:.086));
  let mix=0,shin=0,lock=0,sole=0;
  if(limb){
   const {h,k,a,axis}=limb;
   const across=(x-k[0])*axis[0]+(y-k[1])*axis[1]+(z-k[2])*axis[2];
   mix=smooth((width-Math.sqrt(d2))/(width-core))*smooth((Math.hypot(x-h[0],y-h[1],z-h[2]))/(crawler?.14:.085));
   shin=smooth(.5+across/(crawler?.159:.085));
   lock=1-smooth((z-a[2]+(crawler?.04:.013))/(crawler?.099:.046));
   sole=1-smooth((z-floor)/(Math.max(.001,a[2]-floor)));
  }
  row.fill(0);
  row[ground]=(1-mix)*(1-free);
  for(let t=j;t<j+4;t++){
   const idx=owners[t]>=start?0:owners[t];
   row[idx]+=weights[t]*(1-mix)*free;
  }
  if(limb){
   row[limb.hip]=mix*(1-lock)*(1-shin);
   row[limb.knee]=mix*(1-lock)*shin;
   row[limb.ankle]=mix*lock*(1-sole);
   row[limb.foot]=mix*lock*sole;
  }
  // Keep the four strongest controls in the renderer's packed format.
  best.fill(-1);
  for(let n=0;n<row.length;n++)if(row[n]>0){
   let t=3;
   while(t>=0&&(best[t]<0||row[n]>row[best[t]]))t--;
   if(t===3)continue;
   for(let p=3;p>t+1;p--)best[p]=best[p-1];
   best[t+1]=n;
  }
  let total=0;
  for(const n of best)if(n>=0)total+=row[n];
  for(let t=0;t<4;t++){
   owners[j+t]=Math.max(best[t],0);
   weights[j+t]=best[t]<0?0:row[best[t]]/total;
  }
 }
 return skin;
}

module.exports={orbitMulti6,orbitMultiSkin6};

