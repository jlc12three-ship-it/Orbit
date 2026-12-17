'use strict';
const {orbitDetailGroup,orbitResponseTable}=require('./rig-secondary.cjs');

// Measurements use the fitted axes in physical units, divided by height.
// They do not depend on the source name, world orientation or file scale.
// Surface shares are triangle-area estimates, not a physical mass model.
function orbitMeasure7(fit,binding,points){
 const {nodes,size,axes,origin,lower}=fit,H=size[2];
 const local=nodes.map((n,i)=>points?.[i]&&origin?
  axes.map(axis=>axis.reduce((s,v,j)=>s+v*(points[i][j]-origin[j]),0)/H):
  n.pivot.map((v,j)=>v*size[j]/H));
 const dist=(i,j)=>i<0||j<0?0:Math.hypot(...local[i].map((x,k)=>x-local[j][k]));
 const find=re=>nodes.findIndex(n=>re.test(n.label));
 const nOf=re=>nodes.filter(n=>re.test(n.label)).length;
 const {rest,owners,weights}=binding||{};
 const areas=nodes.map(()=>0),moments=areas.slice(),radii=areas.slice();
 let total=0,mid=0;
 if(rest&&weights&&owners&&origin){
  const stride=Math.max(1,Math.ceil(rest.length/9/15000));
  for(let f=0;f<rest.length/9;f+=stride){
   const i=f*9,x=rest[i+3]-rest[i],y=rest[i+4]-rest[i+1],z=rest[i+5]-rest[i+2];
   const a=rest[i+6]-rest[i],b=rest[i+7]-rest[i+1],c=rest[i+8]-rest[i+2];
   const area=Math.hypot(y*c-z*b,z*a-x*c,x*b-y*a);
   if(!(area>0))continue;
   const dx=rest[i]+(x+a)/3-origin[0],dy=rest[i+1]+(y+b)/3-origin[1],dz=rest[i+2]+(z+c)/3-origin[2];
   const q=axes.map(u=>(dx*u[0]+dy*u[1]+dz*u[2])/H);
   total+=area;mid+=q[2]*area;
   for(let j=f*12;j<f*12+12;j++){
    if(!weights[j])continue;
    const id=owners[j],p=local[id],w=area*weights[j]/3;
    if(!p)continue;
    areas[id]+=w;moments[id]+=w*q[2];
    radii[id]+=w*((q[0]-p[0])**2+(q[1]-p[1])**2+(q[2]-p[2])**2);
   }
  }
 }
 const radius=areas.map((v,i)=>v>0?Math.sqrt(radii[i]/v):0);
 const legs=lower?.legs||[],feet=legs.length;
 const width=legs.length?Math.max(...legs.flatMap(l=>legs.map(r=>Math.abs(local[l.ankle][fit.key==='saddle'?1:0]-local[r.ankle][fit.key==='saddle'?1:0])))):0;
 const slack=legs.length?Math.min(...legs.map(l=>1-dist(l.hip,l.ankle)/(dist(l.hip,l.knee)+dist(l.knee,l.ankle)||1))):0;
 const head=find(/^Head( A)?$/),neck=find(/^Neck$/),torso=find(/^(Chest|Spine|Rib cage|Barrel|Torso|Carapace|Mantle)$/);
 const earCount=nOf(/^Ear /),wings=nOf(/^Wing /),arms=nOf(/^Arm [0-9]/),tail=nOf(/^(Tail|Tip|Stinger)/),heads=nOf(/^Head/);
 const reach=dist(head,neck),lever=radius[head]||.14;
 const length=Math.max(size[0],size[1])/H;
 const neckRise=neck>=0&&head>=0?Math.max(0,local[head][2]-local[neck][2]):0;
 const elevated=nodes.some((n,i)=>/^Hand /.test(n.label)&&local[i][2]>.72);
 const contact=!!(fit.animal?.grounded);
 const dual=heads>1,coil=find(/^Coil anchor/)>=0,pack=find(/^Pack$/)>=0;
 const horns=find(/^Stinger$/)>=0,companion=find(/^Wolf head$/)>=0;
 const kind=arms>=4?'radial':coil?'coil':horns?'scorpion':wings?(companion?'pair':'wing'):
  dual?'dual':feet===8?'crawler':feet===4?(pack?'pack':length>3?'low':neckRise>.22&&neckRise>reach*.69?'high':'quad'):
  earCount?'cat':feet===2?(elevated?'reach':'biped'):find(/^Hair /)>=0?'hair':find(/Cloak|Pack/)>=0?'cloth':'upright';
 // Event centres are staggered by anatomy. Physical proportions fine-tune
 // the turn time and span even within the same fitted family.
 const spec={
  radial:['Mantle pulse','A slow mantle breath sends a wave around the arms in their fitted radial order.',2.60,5.48,'Mantle expands','Arm wave'],
  coil:['Coiled watch','The head searches first. A delayed curve runs down the anchored coils to the tip.',1.84,5.33,'Head tracks','Tail follows'],
  scorpion:['Arched tail','The pincers check in sequence. The arched tail bends and settles from base to tip.',1.30,4.67,'Pincers check','Tail settles'],
  pair:['Paired attention','The companion looks up a beat later. The feather tips trail their wing hinges.',1.45,4.34,'First glance','Feathers settle'],
  wing:['Folded wings','Breathing lifts the chest. One folded wing eases open, then the other settles.',2.15,4.84,'Neck turns','Wings fold'],
  dual:['Two independent gazes','The heads scan in different directions, then settle over one shared torso.',1.23,5.09,'First head turns','Second head checks'],
  crawler:['Eight-point stance','A low weight transfer travels forward under a scanning head and a quiet tail.',2.45,5.43,'Forward shift','Head returns'],
  pack:['Loaded stance','A small ear turn leads the gaze. The load follows a restrained forward lean.',1.71,5.60,'Ear and gaze','Weight settles'],
  low:['Low-slung watch','The broad trunk stays low as a shallow head turn leads a restrained tail response.',2.58,5.75,'Low turn','Settle'],
  high:['High reach','The long neck carries a broad, slow look. A small head tilt finishes the turn.',2.32,5.55,'Neck reaches','Head tilts'],
  quad:['Four-point balance','The head tracks to one side. Weight follows through the shoulders and the tail counters.',1.58,4.74,'Look across','Tail counters'],
  cat:['Seated listening','One ear turns before the head. The opposite ear answers and the tail releases.',1.11,5.22,'Listening turn','Second ear'],
  reach:['Raised-arm balance','A glance leads the ribs. Raised elbows settle at different times over planted feet.',1.91,5.24,'Gaze leads','Elbows settle'],
  biped:['Standing balance','A brief glance leads a lateral shift. The shoulders counterbalance over fixed feet.',1.65,4.97,'First glance','Weight returns'],
  hair:['Head and strands','The head turns, holds, then turns back as the separate strands catch up.',1.88,5.53,'Head turns','Strands catch up'],
  cloth:['Draped figure','Breath and a measured glance drive the upper body. Loose cloth follows its support.',2.28,5.13,'Glance','Cloth settles'],
  upright:['Upright guard','Small chest and shoulder motions support a careful glance and an unhurried return.',1.72,5.22,'Glance','Shoulders settle']
 }[kind];
 const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
 const stature=total?mid/total:.5;
 const bias=clamp(.95*(stature-.46)+.39*(width-.36)+.64*(lever-.14),-.29,.29);
 const time=spec[2]+bias,returnTime=spec[3]-.65*bias;
 // Time for the torso to open depends on how much anatomy it carries.
 const centre=clamp(.76*time+.42*returnTime+(stature-.4)*1.9+.20*(length-1.7),2.82,4.76);
 const span=clamp(.85+.82*reach+.75*(lever-.13)+.23*(length-1.3)+(kind==='cat'?-.22:0),.66,1.42);
 const features=[];
 if(feet)features.push(feet+' planted feet');
 if(wings)features.push(wings+' wing hinges');
 if(companion)features.push('Separate companion');
 if(heads>1)features.push(heads+' head pivots');
 if(arms)features.push(arms+' radial arms');
 if(earCount)features.push(earCount+' ears');
 if(horns)features.push('Articulated tail');
 if(coil)features.push('Anchored coil');
 if(neck>=0&&head>=0)features.push('Neck span '+Math.round(100*reach)+'% of height');
 if(tail&&!horns)features.push(contact?'Grounded tail':tail+(tail===1?' tail pivot':' tail pivots'));
 if(elevated)features.push('Raised hands');
 if(find(/^Hair /)>=0)features.push('Hair controls');
 if(find(/^Cloak|Pack flap/)>=0)features.push('Loose cloth');
 if(!feet&&!wings&&!arms)features.push('Fixed support');
 if(features.length<2)features.push(nodes.length+' controls');
 const roles=nodes.map((n,i)=>{
  let order=0,distance=0;
  for(let j=i;j>0&&order<nodes.length;j=nodes[j].parent){
   if(!/^(Tail|Loop|Fore |Rear |Tip|Last |Stinger)/.test(nodes[j].label))break;
   distance+=dist(j,nodes[j].parent);order++;
  }
  const a=n.centre||n.pivot;
  const azimuth=Math.atan2((a[1]-.44)*size[1],(a[0]-.5)*size[0]);
  return {order,distance,azimuth,radius:radius[i],share:total?areas[i]/total:0,level:areas[i]?moments[i]/areas[i]:local[i][2]};
 });
 const traits={feet,width,reach,neckRise,slack,lever,length,stature,headShare:roles[head]?.share||0,tailGrounded:contact?1:0};
 const info={name:spec[0],description:spec[1],features,mode:'auto',family:kind,
  beats:[{time:+time.toFixed(3),label:spec[4]},{time:+returnTime.toFixed(3),label:spec[5]}],
  traits:Object.fromEntries(Object.entries(traits).map(([k,v])=>[k,+v.toFixed(5)]))};
 return {info,kind,time,centre,returnTime,roles,traits,span,torso,head,neck,companion,dual,contact,feet};
}

// A compactly supported C2 gesture with different anticipation and recovery
// times. The circular clock also permits an event to straddle the edit.
function orbitGesture7(t,centre,rise,fall,hold=0){
 const q=((t-centre+4)%8+8)%8-4;
 const u=(Math.abs(q)-hold)/(q<0?rise:fall);
 return u<=0?1:u>=1?0:1-u*u*u*(10+u*(-15+u*6));
}
function orbitCues7(plan,t,clip,mode){
 const {kind,span,traits}=plan,g=orbitGesture7;
 const calm=clip==='calm',alert=clip==='alert',stretch=clip==='stretch',look=clip==='look';
 const rest=mode==='rest',curious=mode==='curious',poised=mode==='poised';
 const a=alert?.84+plan.time*.31:plan.time+(rest?.36:curious?-.16:poised?.22:0);
 const b=plan.returnTime+(poised?.22:curious?-.33:0);
 const pace=span*(rest?1.25:curious?.89:poised?.96:1);
 const drive=(rest?.42:curious?1.10:poised?.96:1)*(calm?.14:stretch?.64:look?1.16:1);
 const q=Math.PI*t/4;
 const cycle=rest||calm?1:kind==='cat'||kind==='radial'||kind==='crawler'?3:2;
 // Uneven inhale/exhale lengths, with a much smaller end-inspiration shoulder.
 const f=cycle*q-.19*Math.sin(q)+.13*Math.sin(2*q)+.7*traits.stature;
 const breathe=(Math.sin(f)+.12*Math.sin(2*f-.68)+.13*Math.sin(q-.35))*(poised?.72:rest?.94:1);
 const lead=g(t,a,alert?.60:.99*pace,(poised?1.72:1.34)*pace,poised?.37:.16);
 const reverse=g(t,b,1.22*pace,1.48*pace,curious?.24:.11);
 const settle=g(t,a+.8*pace,.75*pace,1.29*pace,.13);
 const recoil=g(t,a-.57*pace,.58*pace,.57*pace);
 const tilt=g(t,b+.21,.88*pace,1.15*pace)-.44*settle;
 const orient=lead-(curious?.91:poised?.46:.73)*reverse-.083*recoil;
 const gaze=drive*(orient+(curious?.31*g(t,3.41,.66,.82):0));
 const dip=drive*(.77*settle-.56*reverse+.12*recoil)+(stretch?-.82*g(t,3.38,1.47,2.19):0);
 const hold=g(t,plan.centre,1.84,1.94,.21);
 const release=g(t,b+.68,1.32,1.63);
 const weight=(.89*settle-.70*release+.17*Math.sin(q-.58))*(rest?.53:poised?.76:1)*(calm?.47:1);
 const startle=alert?g(t,a-.23,.52,1.31,.04)-.14*g(t,a+.9,.69,1.04):0;
 return {a,b,pace,drive,breathe,lead,reverse,settle,recoil,tilt,gaze,dip,hold,release,weight,startle};
}
// Primary tracks are authored in the fitted coordinate frame. Only channels
// with anatomy and skin support move. Secondary tracks are integrated later.
function orbitRole7(fit,plan,i,t,clip,mode,shared){
 const n=fit.nodes[i],s=n.spin,label=n.label.toLowerCase();
 const {kind,traits,roles,span}=plan,role=roles[i],g=orbitGesture7;
 if(n.parent<0||n.trim||!s.some(Boolean))return [0,0,0];
 const isB=label.endsWith(' b'),side=isB?-1:1,partner=label.startsWith('wolf');
 const pair=plan.dual&&isB,neck=label==='neck',head=label.includes('head');
 const chest=/chest|rib cage|spine|torso|mantle|barrel|carapace/.test(label);
 const tail=/tail|coil|turn|loop|tip|stinger/.test(label);
 const ear=/^ear/.test(label),wing=/wing|feather/.test(label),tip=label.startsWith('feather');
 const radial=kind==='radial',coil=kind==='coil',cat=kind==='cat';
 const lag=(pair?.81:partner?.68:0)+(neck?.10+.31*traits.reach:chest?.28:0);
 const u=t-lag;
 const c=lag?orbitCues7(plan,u,clip,mode):shared;
 const {a,b,pace,drive,breathe,gaze,dip,tilt,hold,weight,startle}=c;
 const stretch=clip==='stretch',calm=clip==='calm';
 const scale=(k)=>s.map(v=>k*v);
 if(ear){
  const shift=isB?.41:0,reflex=g(t,a-.47+shift,.43,.64,.04)-.23*g(t,a+.07+shift,.35,.57);
  const listen=g(t,b-.30+shift,.55,.84,.09);
  return scale(.092*breathe+drive*((isB?.51:1)*reflex+(isB?1:.33)*listen)*(cat?1.76:1.34));
 }
 if(head||neck){
  // The neck carries the look. The skull turns first, then compensates for
  // part of the arriving chest yaw. Opposing heads keep separate fixations.
  const long=kind==='high',loaded=kind==='pack',broad=kind==='low';
  let yaw=gaze;
  if(pair)yaw=drive*(.83*c.lead-.97*c.reverse+.28*g(u,3.28,.7,.94));
  const balance=weight*(neck?.12:.18);
  const aim=(yaw-balance)*Math.sign(s[2]||1);
  const skull=kind==='wing'?2.14:radial?1.45:kind==='cloth'?2.71:kind==='reach'?2.27:
   broad?2.35:loaded?3.0:coil?2.94:kind==='biped'?(fit.key==='stance'?3.48:4.61):
   kind==='quad'?3.45:long?3.05:partner?3.18:cat?4.31:plan.dual?4.39:4.56;
  const arc=neck?Math.max(.62,Math.min(1.74,1.88-2.24*traits.reach))*(kind==='wing'?.66:1):skull;
  const lever=Math.min(1.04,Math.max(.65,1.16-.92*role.radius));
  const yawDeg=arc*aim*lever;
  const inspect=g(u,a+.59,.54,.86)-.48*g(u,b-.11,.7,.93);
  const flex=(.18*breathe+.88*dip+.19*gaze-.45*startle+drive*(cat?.29:.12)*inspect)*(neck?.84:1);
  const roll=drive*tilt*(mode==='curious'?1.23:.84)*(neck?.23:radial?.22:cat?1.5:long?.86:.68);
  const pitchLimit=(broad?.64:kind==='wing'?.68:kind==='quad'?.74:1);
  const pitch=flex*pitchLimit;
  return [s[0]*pitch+(loaded?roll:0),s[1]*pitch+(loaded?0:roll*side),yawDeg+.105*s[2]*breathe];
 }
 if(chest){
  const expand=stretch?1.3:calm?.18:.54;
  let power=.66*breathe+expand*hold+.24*gaze+.11*weight+.34*startle;
  if(radial)power=.86*breathe+.55*drive*g(t,a,.9,1.49);
  const scaleBody=kind==='low'?.51:kind==='scorpion'?.63:kind==='reach'?.79:kind==='quad'?.76:1;
  const v=scale(power*scaleBody);
  // Allow the upper body to counterbalance a lateral shift.
  if(plan.feet===2){v[1]-=.58*weight;v[2]+=.52*gaze;}
  else if(!radial){v[2]+=(plan.feet===4?.22:.33)*gaze;}
  return v;
 }
 if(wing){
  const delay=(isB?.18:0)+(tip?.27:0)+.14*role.radius;
  const open=g(t,plan.centre+delay,1.41,1.39,.19)-.21*g(t,plan.centre-1.14+delay,.72,.76)-.16*g(t,plan.centre+1.46+delay,.65,.86);
  const fold=kind==='wing';
  const wingLift=(fold?1.49:tip?-2.15:-2.66)*(stretch?1.33:calm?.21:mode==='rest'?.38:1);
  return scale(.27*breathe+open*wingLift+.35*startle+side*.095*gaze);
 }
 if(tail){
  const delay=.16+.39*role.distance+.115*role.order+(partner?.66:0);
  const p=(t-delay)*Math.PI/4;
  const sweep=g(t,b-.58+delay,1.29,1.41,.19)-.64*g(t,b+.92+delay,.94,1.23);
  const wave=Math.sin(2*p-.21)+.21*Math.sin(p+.53);
  if(coil){
   const ripple=.68*Math.sin(p-.45*role.order)+.24*Math.sin(2*p-.39*role.order);
   return scale((.37*wave+drive*(1.02*ripple+.78*sweep))*(stretch?1.17:.91));
  }
  if(kind==='scorpion'){
   const arch=g(t,b-.81+delay,1.41,1.73,.29)-.21*g(t,b+.81+delay,.98,1.18);
   return scale(.36*wave+drive*(1.48*arch-.51*c.lead+.19*startle));
  }
  const multiplier=kind==='low'?.37:kind==='quad'?.417:kind==='high'?.45:kind==='pack'?.58:
   kind==='crawler'?.63:cat?.69:kind==='wing'?.79:.91;
  return scale((.48*wave+drive*(1.07*sweep-.43*gaze-.21*weight)+.12*breathe)*multiplier*(stretch?1.31:1));
 }
 if(radial){
  const p=t*Math.PI/4,az=role.azimuth;
  // Spatial phase is the polar angle of the fitted arm, not its label.
  const ripple=.93*Math.sin(p-az)+.42*Math.sin(2*p-az+.62);
  const curl=g(t,b+az*.32,1.19,1.36,.10);
  return scale(.34*breathe+(calm?.29:mode==='rest'?.52:.85)*(ripple+.66*curl)*(stretch?1.29:1));
 }
 if(label.includes('claw')){
  return scale(.19*breathe+drive*((isB?.63:1.28)*g(t,a+(isB?.36:0),.78,1.24,.19)-.61*tilt));
 }
 const elbow=label.includes('elbow');
 const relax=g(t,plan.centre-.24+(isB?.42:0)+(elbow?.27:0),1.52,1.79,.15);
 const counter=side*(.51*weight+.36*gaze);
 return scale(.40*breathe+counter+relax*(stretch?2.08:calm?.16:1.22)+.24*startle);
}

function orbitTransfer7(plan,t,style,clip,mode,amount){
 if(!plan||!plan.feet||!(amount>0)||!Number.isFinite(t)||style==='off')return null;
 const u=(t%8+8)%8;
 if(!u)return null;
 const {kind,traits,feet}=plan,biped=feet===2,many=feet===8,brace=style==='brace',soft=style==='soft';
 const c=orbitCues7(plan,u,clip,mode);
 const g=orbitGesture7;
 // The centre of the load follows the look after a preparation phase.
 const first=g(u,c.a+.36,Math.min(1.78,c.a+.155),1.73,.19);
 const back=g(u,Math.min(6.18,c.b+.32),1.59,Math.min(1.55,7.46-c.b),.12);
 const shift=first-(mode==='poised'?.50:.84)*back;
 const broad=g(u,4,2.60,2.58,1.38);
 const relax=mode==='rest'?.55:mode==='poised'?.83:1;
 const limit=amount<=1?amount:1+.26*Math.tanh(1.75*(amount-1));
 const amplitude=limit*(clip==='calm'?.46:1)*relax;
 const ease=Math.sin(Math.PI*u/8)**4;
 const sway=Math.min(1.03,.72+.69*traits.width);
 const stride=(soft?1.19:brace?.61:1)*sway;
 const effort=(first+.77*back+.12*ease);
 let x=(biped?.032:many?.021:.017)*stride*shift;
 let y=(biped?.007:many?.018:.020)*(first-.43*back)+(brace?.009:0)*broad;
 const deep=kind==='low'?.63:plan.dual?.50:1;
 const slack=Math.min(1,.52+8*traits.slack);
 let z=-(biped?.0074:.0084)*slack*(effort+(brace?1.27:soft?.42:.0)*broad);
 if(clip==='alert'){
  const prepare=g(u,c.a+.14,.86,1.23,.09);
  z-=.0038*slack*prepare;
  y+=.004*prepare;
 }
 const scale=amplitude*deep;
 return [x*scale,y*scale,z*scale];
}
function orbitFilter7(values,radius){
 const count=values.length/3,n=2*radius+1,tmp=new Float64Array(values.length);
 for(let pass=0;pass<3;pass++){
  for(let j=0;j<3;j++){
   let sum=0;
   for(let k=-radius;k<=radius;k++)sum+=values[((count+k)%count)*3+j];
   for(let i=0;i<count;i++){
    tmp[3*i+j]=sum/n;
    sum+=values[3*((i+radius+1)%count)+j]-values[3*((count+i-radius)%count)+j];
   }
  }
  values.set(tmp);
 }
 for(let i=values.length-1;i>=0;i--)values[i]-=values[i%3];
}
function orbitTrack7(fit,plan,clip='life',mode='auto',feel='natural'){
 const hz=96,count=8*hz;
 // There is no global pause at the seam. Subtract the original value
 // channel by channel so playback, authored rest and loop endpoints agree.
 const base=fit.nodes.map(()=>new Float32Array(3*count));
 const active=fit.nodes.flatMap((n,i)=>n.parent>=0&&!n.trim&&n.spin.some(Boolean)?[i]:[]);
 
 for(let f=0;f<count;f++){
  const t=f/hz,shared=orbitCues7(plan,t,clip,mode);
  for(const i of active){
   const xyz=orbitRole7(fit,plan,i,t,clip,mode,shared);

   for(let k=0;k<3;k++)base[i][3*f+k]=xyz[k];
  }
 }
 // A short cyclic low-pass smooths muscle response before the
 // secondary-motion pass. Carry samples across the seam in both directions.
 // Faster ears retain their flick. Heavier distal regions take longer.
 for(const i of active){
  const region=orbitDetailGroup(fit.nodes[i]);
  const inertia=region==='Ears'?.050:region==='Head'?.105:region==='Arms'?.126:region==='Tail'?.121:.16;
  const damping=(clip==='alert'?.79:1)*(mode==='rest'?1.23:mode==='poised'?.93:1);
  const radius=Math.max(2,Math.round(hz*inertia*damping*(.89+plan.roles[i].radius*.75)));
  orbitFilter7(base[i],radius);
 }
 const secondary=orbitResponseTable(fit,clip,feel,base,plan);
 return {base,echo:secondary.table,count,hz,groups:fit.nodes.map(orbitDetailGroup),plan,clip,mode,feel};
}
function orbitRead7(track,fit,i,t,amount,follow=.8,mute=''){
 const {base,echo,count,hz,groups,plan,duration=8}=track;
 if(!base[i]||!i||!Number.isFinite(t)||!Number.isFinite(amount)||!(amount>0)||t%duration===0)return [0,0,0];
 const f=((t%duration+duration)%duration)*hz,k=Math.floor(f),d=f-k;
 const strength=groups[i]&&Number.isFinite(follow)&&(!mute||!mute.split(',').includes(groups[i]))?Math.max(0,Math.min(1.25,follow)):0;
 const gain=amount<=.32?amount/.32:1+.40*Math.tanh((amount-.32)*2.55);
 const v=[0,0,0],n=fit.nodes[i],head=/^head$/i.test(n.label);
 const safety=head&&plan.kind==='radial'?.61:head&&fit.key==='staff'?.66:1;
 const a=base[i],b=echo[i];
 for(let j=0;j<3;j++){
  const sample=m=>a[3*((m+count)%count)+j]+strength*b[3*((m+count)%count)+j];
  const y0=sample(k-1),y1=sample(k),y2=sample(k+1),y3=sample(k+2);
  const q=safety*gain*(y1+.5*d*((y2-y0)+d*((2*y0-5*y1+4*y2-y3)+d*(3*(y1-y2)+y3-y0))));
  for(let u=0;u<3;u++)v[u]+=fit.axes[j][u]*q;
 }
 return v;
}
module.exports={orbitMeasure7,orbitGesture7,orbitCues7,orbitRole7,orbitTransfer7,orbitFilter7,orbitTrack7,orbitRead7};
