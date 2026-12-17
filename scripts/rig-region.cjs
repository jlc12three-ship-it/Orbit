// High-detail idle controls. Pivot positions are fractions along the matched
// X/Y/Z axes. Region ownership is continuous in rest space (rig-region-skin).
function orbitRegionNodes(key){
 const nodes=[];
 function add(label,parent,p,spin=[0,0,0],phase=0){
  nodes.push({label,parent,pivot:p,centre:p,spin,phase});return nodes.length-1;
 }
 if(key==='companions'){
  add('Anchor',-1,[.48,.48,.34]);
  add('Chest',0,[.49,.47,.54],[0,-.76,.23]);
  add('Head',1,[.444,.47,.746],[0,.85,1.25],.66);
  for(const s of [-1,1]){
   const id=add(s<0?'Wing A':'Wing B',1,[.566,.47+s*.055,.676],[s*.92,0,s*.4],.48);
   add(s<0?'Feathers A':'Feathers B',id,[.682,.47+s*.257,.826],[s*.85,0,s*.56],1.25);
  }
  add('Wolf chest',0,[.398,.556,.233],[0,-1.32,0],1.14);
  add('Wolf head',7,[.286,.555,.347],[0,1.14,-1.92],1.86);
  add('Wolf tail',0,[.631,.627,.274],[.2,0,3.05],1.62);
  add('Arm',1,[.442,.384,.644],[.24,.22,0],.42);
 }else if(key==='double'){
  add('Pelvis',-1,[.5,.72,.49]); add('Chest',0,[.5,.71,.636],[-1.1,.1,.23]);
  add('Head A',1,[.454,.681,.844],[1.10,-.27,2.23],.37);
  add('Head B',1,[.584,.67,.84],[.76,.32,-1.98],1.92);
  for(const side of [-1,1]){
   const label=side===1?' B':' A';
   const a=add('Arm'+label,1,[.51+.202*side,.775,.761],[.06,side*.32,.08],side>0?.33:.92);
   add('Elbow'+label,a,[.51+.322*side,.802,.642],[.09,.06*side,0],side>0?.67:1.4);
   add('Grip'+label,a+1,[.506+.428*side,.788,.50]);
  }
 }else if(key==='feline'){
  add('Haunches',-1,[.53,.61,.271]);add('Chest',0,[.49,.521,.412],[-1.2,.19,.09]);
  add('Neck',1,[.508,.50,.686],[.64,.33,.94],.44);
  add('Head',2,[.501,.463,.809],[.45,-.12,2.31],.83);
  add('Ear A',3,[.396,.456,.914],[2.21,1.5,.19],.88);
  add('Ear B',3,[.59,.459,.92],[2.38,-1.68,.24],1.68);
  add('Tail',0,[.655,.658,.232],[0,.21,2.24],1.46);
 }else if(key==='saddle'){
  add('Spine',-1,[.607,.506,.53]);add('Barrel',0,[.493,.50,.514],[0,-.43,.11]);
  add('Neck',1,[.336,.503,.62],[0,.91,.25],.57);
  add('Head',2,[.219,.511,.806],[0,-1.73,.73],1.04);
  add('Tail root',0,[.855,.50,.607],[1.12,.24,.28],.87);
  add('Tail tip',4,[.95,.49,.454],[3.12,-.33,.15],1.74);
  add('Pack',1,[.617,.50,.71]);
  add('Ear A',3,[.193,.418,.879],[-1.74,.6,.17],.34);
  add('Ear B',3,[.186,.586,.882],[1.67,.6,-.23],1.22);
 }else if(key==='curl'){
  // Each branch follows the centre of the coil from a common fixed anchor.
  add('Coil anchor',-1,[.389,.474,.573]);
  add('Fore coil',0,[.29,.43,.573],[.04,0,-.07],.18);
  add('Fore turn',1,[.287,.31,.58],[.06,0,.18],.67);
  add('Neck',2,[.452,.246,.63],[-.52,.12,.61],.99);
  add('Head',3,[.507,.117,.741],[.78,.3,1.64],1.29);
  add('Rear coil',0,[.558,.39,.58],[0,0,-.12],.49);
  add('Loop A',5,[.638,.477,.578],[.07,0,.24],1.02);
  add('Loop B',6,[.402,.57,.575],[.05,.09,-.14],1.27);
  add('Rear turn',7,[.296,.682,.58],[0,0,-.11],1.52);
  add('Tail base',8,[.467,.697,.592],[-.42,0,.39],1.83);
  add('Tail curl',9,[.690,.702,.643],[.62,.27,.71],2.14);
  add('Tail rise',10,[.642,.844,.573],[.12,.06,.47],2.44);
  add('Last turn',11,[.436,.934,.594],[.17,.15,.50],2.67);
  add('Tip',12,[.554,.988,.899],[.9,.4,1.42],2.97);
  for(let j=1;j<11;j++)nodes[j].spin=nodes[j].spin.map(q=>q*(j<5?.79:.49));
 }else if(key==='thorn'||key==='reach'){
  const reach=key==='reach';
  add('Pelvis',-1,reach?[.51,.418,.423]:[.50,.576,.493]);
  add('Spine',0,reach?[.49,.41,.527]:[.501,.602,.574],[reach?.76:-1.25,.15,.08]);
  add('Neck',1,reach?[.502,.614,.79]:[.498,.594,.787],[.58,.22,.43],.46);
  add('Head',2,reach?[.513,.729,.864]:[.504,.554,.855],[reach?.72:1.33,.22,reach?1.63:2.35],.96);
  for(const s of [-1,1]){
   const label=s===1?' B':' A';
   const j=add('Shoulder'+label,1,reach?[.50+s*.203,.54,.724]:[.5+s*.223,.586,.763],[.12,s*.64,s*.21],s>0?.54:.97);
   add('Elbow'+label,j,reach?[.498+s*.326,.65,.736]:[.501+s*.316,.526,.648],[.32,s*.38,.12],s>0?.97:1.44);
   add('Hand'+label,j+1,reach?[.495+s*.397,.799,.815]:[.50+s*.418,.439,.56]);
  }
  if(reach)add('Tail',0,[.504,.276,.402],[.2,.07,1.23],.86);
 }else return null;
 return nodes;
}

// Continuous falloffs blend from the trunk to articulated regions. Limit the
// number of overlapping branches by construction, keeping four shader weights.
// All inputs are structured-clone safe, and the function also runs in a worker.
function orbitRegionWeights({rest,rigidOwners,atlas}){
 const {nodes,size,axes,origin,key}=atlas;
 const n=rest.length/3,owners=new Uint8Array(4*n),weights=new Float32Array(4*n);
 const f=nodes.map(b=>b.centre),smooth=(a,b,x)=>{
  const v=(x-a)/(b-a);return v<=0?0:v>=1?1:v*v*(3-2*v);
 };
 let offset=0;
 function write(i,a,j=0,b=0,k=0,c=0,l=0,d=0){
  owners[offset]=i;owners[offset+1]=j;owners[offset+2]=k;owners[offset+3]=l;
  weights[offset]=a;weights[offset+1]=b;weights[offset+2]=c;weights[offset+3]=d;
  for(let h=1;h<4;h++)if(weights[offset+h]>weights[offset]){
   const id=owners[offset],w=weights[offset];
   owners[offset]=owners[offset+h];weights[offset]=weights[offset+h];
   owners[offset+h]=id;weights[offset+h]=w;
  }
 }
 const [u,v,w]=axes.map((axis,i)=>axis.map(a=>a/size[i]));
 const edges=[];
 if(key==='curl'){
  for(let j=1;j<nodes.length;j++){
   const parent=nodes[j].parent,[a,b]=f[parent],dx=f[j][0]-a,dy=f[j][1]-b;
   edges.push({parent,j,a,b,dx,dy,ll:Math.max(dx*dx+dy*dy,.000001)});
  }

 }
 for(let id=0;id<n;id++){
  offset=id*4;
  if(rigidOwners[id]>=0){write(rigidOwners[id],1);continue;}
  const a=rest[id*3]-origin[0],b=rest[id*3+1]-origin[1],c=rest[id*3+2]-origin[2];
  const x=a*u[0]+b*u[1]+c*u[2],y=a*v[0]+b*v[1]+c*v[2],z=a*w[0]+b*w[1]+c*w[2];
  const lock=smooth(atlas.shelf+.001,atlas.shelf+.087,z);
  if(!lock){write(0,1);continue;}
  if(key==='curl'){
   // Project onto a continuous signed distance along the spine. Blending
   // neighbouring projections avoids hard owner changes between adjacent bends.
   let arc=0,sum=0;
   for(let h=0;h<edges.length;h++){
    const e=edges[h],dx=x-e.a,dy=y-e.b,t=Math.min(1,Math.max(0,(dx*e.dx+dy*e.dy)/e.ll));
    const dist=(dx-t*e.dx)**2+(dy-t*e.dy)**2;
    const w=1/((dist+.0015)**3);
    const value=e.j<5?1-e.j-t:e.j-5+t;
    arc+=w*value;sum+=w;
   }
   arc/=sum;
   const span=Math.abs(arc),lo=Math.floor(span);
   const from=lo===0?0:arc<0?lo:lo+4,to=arc<0?Math.min(4,lo+1):Math.min(13,lo+5),s=span-lo;
   const q=lock*smooth(.476,.674,z);
   const t=s;
   write(0,1-q,from,q*(1-t),to,q*t);continue;
  }
  if(key==='stance'){
   const hip=f[0],body=f[1],head=f[3],side=x>=body[0]?1:0;
   const arm=smooth(.061,.142,Math.abs(x-body[0]))*smooth(.37,.54,z)*smooth(.95,.812,z);
   const outer=smooth(.09,.199,Math.abs(x-body[0]))*smooth(.38,.615,z);
   const neck=smooth(f[2][2]-.089,head[2]+.025,z)*(1-arm)*(1-outer);
   const face=smooth(head[2]-.074,head[2]+.019,z);
   const q=lock*(1-(1-smooth(.36,.668,z))*(1-arm));
   if(z<.36){
    const foot=x<hip[0]?6:9,leg=lock*smooth(.36,.317,z),knee=smooth(.333,.235,z),ankle=smooth(.234,.105,z);
    write(0,1-leg,foot,leg*(1-knee),foot+1,leg*knee*(1-ankle),foot+2,leg*knee*ankle);
   }else if(z<.704)write(0,1-q,1,q*(1-arm),4+side,q*arm);
   else write(1,1-arm-neck,2,neck*(1-face),3,neck*face,4+side,arm);
   continue;
  }
  if(key==='double'){
   const dx=x-(f[2][0]+f[3][0])*.5,arm=dx>0?7:4,reach=Math.abs(dx);
   const l=smooth(.116,.309,reach),el=smooth(.24,.40,reach),hand=smooth(.335,.432,reach);
   const q=lock*(1-(1-smooth(.368,.664,z))*(1-l*smooth(.312,.475,z)));
   if(z>.723&&reach<.211){
    const h=smooth(.757,.895,z)*smooth(.188,.116,reach);
    const t=smooth(-.045,.045,dx);write(1,(1-h)*(1-l),2,h*(1-t),3,h*t,arm,l*(1-h));
   }else{
    const t=q*l;
    if(hand>0&&q>=1)write(1,1-t,arm,t*(1-el),arm+1,t*el*(1-hand),arm+2,t*el*hand);
    else write(0,1-q,1,q-t,arm,t*(1-el),arm+1,t*el);
   }
   continue;
  }
  if(key==='feline'){
   const q=lock*smooth(.16,.484,z);
   if(z<.562){
    const tail=smooth(.589,.749,x)*smooth(.428,.267,z)*smooth(.153,.242,z)*lock;
    write(0,(1-q)*(1-tail),1,q*(1-tail),6,tail);
   }else{
    const neck=smooth(.601,.807,z),head=smooth(.687,.865,z);
    const ear=smooth(.885,.994,z)*smooth(.018,.094,Math.abs(x-.5));
    if(ear>0)write(3,1-ear,x<.5?4:5,ear);
    else write(0,1-q,1,q*(1-neck),2,q*neck*(1-head),3,q*neck*head);
   }
   continue;
  }
  if(key==='saddle'){
   const q=lock*smooth(.255,.594,z);
   if(x<.516){
    const neck=smooth(.462,.249,x),head=smooth(.347,.167,x)*smooth(.552,.812,z);
    const ear=smooth(.864,.982,z)*smooth(.014,.069,Math.abs(y-.50));
    if(ear>0)write(1,1-neck,2,neck*(1-head),3,neck*head*(1-ear),y<.5?7:8,neck*head*ear);
    else write(0,1-q,1,q*(1-neck),2,q*neck*(1-head),3,q*neck*head);
   }else{
    const tail=lock*smooth(.83,.944,x)*smooth(.218,.4,z),tip=smooth(.599,.393,z);
    const pack=smooth(.556,.778,z)*smooth(.516,.606,x)*smooth(.82,.717,x);
    if(tail>0)write(0,(1-q)*(1-tail),1,q*(1-tail),4,tail*(1-tip),5,tail*tip);
    else write(0,1-q,1,q*(1-pack),6,q*pack);
   }
   continue;
  }
  if(key==='companions'){
   if(z<=.449){
    const dog=lock*smooth(.089,.253,z)*smooth(.449,.301,z)*smooth(.482,.544,y);
    const head=smooth(.405,.279,x),tail=smooth(.531,.694,x);
    write(0,1-dog,7,dog*(1-head-tail),8,dog*head,9,dog*tail);
   }else{
    const d=Math.abs(y-.468),wing=y<.468?3:5;
    const q=smooth(.449,.688,z);
    const sweep=smooth(0,.082,d)*(1-(1-smooth(.095,.218,d))*(1-smooth(.541,.697,x)))*smooth(.445,.646,z);
    const tip=smooth(.212,.474,d);
    const head=smooth(.658,.833,z)*smooth(.577,.468,x);
    const arm=smooth(.456,.395,y)*smooth(.655,.554,z)*smooth(.348,.414,x)*smooth(.567,.486,x);
    const t=smooth(.168,.395,x);
    if(tip>0)write(0,1-q,1,q*(1-sweep),wing,q*sweep*(1-tip),wing+1,q*sweep*tip);
    else {
     const active=q*t;
     if(head>0)write(0,1-active,1,active*(1-sweep)*(1-head),2,active*(1-sweep)*head,wing,active*sweep);
     else write(0,1-active,1,active*(1-sweep)*(1-arm),10,active*(1-sweep)*arm,wing,active*sweep);
    }
   }
   continue;
  }
  const raised=key==='reach',dx=x-.5,reach=Math.abs(dx),j=dx<0?4:7;
  const q=lock*(1-(1-smooth(.324,.689,z))*(1-smooth(.236,.391,reach)*smooth(.36,.49,z)));
  const arm=smooth(.133,.284,reach),elbow=smooth(.284,.404,reach),palm=smooth(.35,.465,reach);
  const h=smooth(.694,.881,z)*(1-arm),t=smooth(.769,.914,z);
  if(raised&&y<.324&&z<.58&&reach<.133){
   const tail=smooth(.133,.071,reach)*smooth(.324,.169,y)*smooth(.58,.436,z)*smooth(.186,.302,z);
   write(0,(1-q)*(1-tail),1,q*(1-tail),10,tail);
  }else if(z>.694&&reach<=.284)write(1,1-arm-h,2,h*(1-t),3,h*t,j,arm);
  else if(palm>0&&q===1)write(1,1-arm,j,arm*(1-elbow),j+1,arm*elbow*(1-palm),j+2,arm*elbow*palm);
  else write(0,1-q,1,q*(1-arm),j,q*arm*(1-elbow),j+1,q*arm*elbow);
 }
 return {owners,weights};
}
module.exports={orbitRegionNodes,orbitRegionWeights};
