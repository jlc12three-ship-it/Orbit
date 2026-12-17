'use strict';
const {orbitFilter7}=require('./rig-natural7.cjs');
const {orbitDetailGroup,orbitResponseTable}=require('./rig-secondary.cjs');

// Estimate local sensitivity to a joint angle from changes in total branch
// influence along sampled triangle edges. A steep skin transition far from
// the pivot needs a smaller excursion than the same transition at a hinge.
function orbitLimits8(fit,binding,points){
 const {nodes,size}=fit,n=nodes.length;
 const empty=()=>nodes.map(()=>({gain:1,risk:0}));
 if(!binding?.rest||!binding?.weights||!points)return empty();
 const {rest,owners,weights}=binding;
 const step=Math.max(1,Math.ceil(rest.length/9/10000)),row=new Float64Array(n);
 const bins=nodes.map(()=>new Uint32Array(144)),tally=new Uint32Array(n);
 const active=nodes.map((nd,i)=>nd.parent>=0&&points[i]&&nd.spin?.some(Boolean));
 const trail=nodes.map((_,i)=>{
  const branch=[];
  for(let j=i;j>0&&branch.length<n;j=nodes[j].parent){
   if(!active[j]&&nodes[j].parent<0)break;
   if(active[j])branch.push(j);
   if(nodes[j].parent>=j)break;
  }
  return branch;
 });
 const high=size[2]||1;
 for(let k=0;k<Math.floor(rest.length/9);k+=step){
  for(let edge=0;edge<3;edge++){
   const a=k*3+edge,b=k*3+(edge+1)%3,i=a*3,j=b*3;
   const x=rest[i]-rest[j],y=rest[i+1]-rest[j+1],z=rest[i+2]-rest[j+2];
   const len=Math.sqrt(x*x+y*y+z*z);
   if(len<high*.00008)continue;
   row.fill(0);
   for(let c=0;c<4;c++){
    const ca=a*4+c,cb=b*4+c;
    if(weights[ca])for(const h of trail[owners[ca]])row[h]+=weights[ca];
    if(weights[cb])for(const h of trail[owners[cb]])row[h]-=weights[cb];
   }
   for(let h=1;h<n;h++){
    const delta=Math.abs(row[h]);if(delta<.00001)continue;
    const p=points[h],u=rest[i]-p[0],v=rest[i+1]-p[1],w=rest[i+2]-p[2];
    const risk=delta*Math.sqrt(u*u+v*v+w*w)/len;
    bins[h][Math.min(143,Math.floor(risk*12))]++;
    tally[h]++;
   }
  }
 }
 return nodes.map((node,i)=>{
  if(tally[i]<10)return {gain:1,risk:0};
  let b=143,left=Math.max(1,Math.ceil(.015*tally[i]));
  while(b>0&&(left-=bins[i][b])>0)b--;
  const risk=(b+.5)/12;
  const factor=/head|ear/i.test(node.label)?1.7:3.2;
  const gain=1-.32*Math.tanh(Math.max(0,risk-factor)*.21);
  return {gain,risk};
 });
}
function orbitCues8(value){
 let data;
 try{data=typeof value==='string'&&value.length<4096?JSON.parse(value):value;}catch{return [];}
 if(!Array.isArray(data))return [];
 return data.filter(item=>Array.isArray(item)&&item.length===2&&Number.isFinite(item[0])&&item[0]>=0&&item[0]<24&&['left','right','settle'].includes(item[1]))
  .slice(-6).map(([time,key])=>[time>20.65?0:Math.round(time*100)/100,key]);
}
// Reproducible schedule derived from anatomy, performance and an editable seed.
// No random values are generated while playing, scrubbing or exporting.
function orbitSchedule8(plan,seed=1,clip='life',mode='auto',custom=[]){
 const {kind,traits}=plan;
 seed=Math.max(1,Math.min(9999,Math.floor(Number(seed)||1)));
 let state=seed+Math.round(11*traits.length+23*traits.stature+traits.feet*7);
 for(const ch of kind)state=Math.imul(state^ch.charCodeAt(0),16777619)>>>0;
 const rnd=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
 const hand=rnd()<.5?-1:1,calm=clip==='calm',look=clip==='look',alert=clip==='alert';
 const extra={
  cat:'Ear flick',wing:'Wing fold',pair:'Feather ripple',coil:'Coil wave',pack:'Ear turn',
  scorpion:'Tail arch',radial:'Arm ripple',crawler:'Tail sweep',dual:'Second glance',
  reach:'Elbows relax',biped:'Shoulder ease',low:'Tail sweep',quad:'Tail sweep',high:'Neck dip',
  cloth:'Cloth settles',hair:'Hair settles',upright:'Shoulder ease'
 }[kind]||'Small stretch';
 const labels={notice:kind==='scorpion'?'Claw check':kind==='radial'?'Arms gather':kind==='cat'||kind==='pack'?'Listen':'First glance',
  track:kind==='radial'?'Arms turn':kind==='scorpion'?'Pincers turn':'Follow movement',shift:plan.feet?'Weight shift':'Slow inhale',
  signature:extra,settle:'Settle',alert:'Quick response',stretch:'Stretch',left:'Look left',right:'Look right'};
 const two=rnd()>.5;
 let keys=[alert?'alert':'notice',two?'shift':'signature',look?'track':clip==='stretch'?'stretch':'track',two?'signature':'shift',mode==='poised'||alert?'alert':'notice','settle'];
 if(mode==='curious')keys[4]='track';
 if(calm||mode==='rest')keys[4]='settle';
 if(clip==='stretch'&&mode!=='rest')keys[4]='track';
 const base=[1.94,5.54,9.70,13.45,17.45,21.37];
 const events=base.map((v,i)=>{
  const kind0=keys[i],lookDir=[hand,hand,-hand,-hand,hand,-hand][i];
  const time=v+(rnd()-.5)*(i===0?.85:i===5?.64:1.23)+(i===0?.34*(plan.time-1.8):0);
  const intensity=(i===4?.83:1)*(.85+.24*rnd());
  const tempo=(.88+.23*rnd())*(mode==='rest'?1.23:mode==='curious'?.91:1);
  return {kind:kind0,label:i===4&&kind0==='notice'?'Check again':labels[kind0],time:+time.toFixed(2),side:lookDir,intensity:+intensity.toFixed(3),tempo:+tempo.toFixed(3),manual:false};
 });
 for(const [t,k] of orbitCues8(custom)){
  events.push({kind:k,label:labels[k],time:+((t+1.22)%24).toFixed(2),side:k==='left'?1:k==='right'?-1:0,intensity:1,tempo:1,manual:true,start:t});
 }
 events.sort((a,b)=>a.time-b.time);
 const cycles=calm||mode==='rest'?5:kind==='cat'||kind==='radial'||kind==='crawler'?8:kind==='low'||kind==='coil'||kind==='wing'?5:6+Math.floor(rnd()*2);
 return {duration:24,seed,clip,mode,events,cycles,offset:rnd()*Math.PI*2};
}
function orbitEase8(time,centre,rise,fall,hold=0){
 const d=((time-centre+36)%24+24)%24-12;
 const x=(Math.abs(d)-hold)/(d<0?rise:fall);
 return x<=0?1:x>=1?0:1-x*x*x*(10+x*(-15+6*x));
}
function orbitSignals8(plan,score,t){
 const {events,clip,mode,cycles,offset}=score,phi=t*Math.PI/12;
 const g=orbitEase8,calm=clip==='calm',rest=mode==='rest',watch=mode==='poised',curious=mode==='curious';
 const power=(rest?.54:watch?.88:1)*(calm?.32:1);
 const breathe=cycles*phi+.23*(Math.sin(2*phi+offset)-Math.sin(offset))+.15*Math.sin(3*phi);
 const breath=(Math.sin(breathe)+.125*Math.sin(breathe*2))*(.87+.13*Math.sin(3*phi+offset))*(watch?.79:1);
 let gaze=0,incline=0,roll=0,shift=0,down=0,flair=0,check=0,ease=0,expand=0,wake=0;
 let override=0,user=0,quiet=0;
 for(const e of events){
  const {time:c,side:s,kind:k,tempo}=e;
  if(e.manual){
   const v=g(t,c,1.22,1.84,.0);
   if(k==='settle')quiet=Math.max(quiet,v);
   else {override=Math.max(override,v);user+=s*v;}
   continue;
  }
  const size=e.intensity*power;
  const slow=tempo*(.85+.22*plan.span);
  const quick=k==='alert',long=k==='track',signature=k==='signature';
  const h=g(t,c,slow*(quick?.57:long?1.62:1.03),slow*(quick?1.29:long?1.92:1.52),watch?.38:long?.26:.15);
  const wind=g(t,c-.76*slow,.67*slow,.61*slow);
  const release=g(t,c+1.12*slow,.91*slow,1.14*slow);
  const lean=g(t,c+.35,1.35*slow,1.74*slow,.18);
  const act=quick||long||k==='notice';
  if(act){
   gaze+=s*size*(h-.088*wind-.108*release)*(clip==='look'?1.13:1);
   incline+=size*(.50*release+(long?.50:-.32)*h+.19*wind);
   roll+=s*size*(curious?.92:.63)*g(t,c+.38,.84*slow,1.25*slow);
   check+=size*(g(t,c-.46,.44*slow,.64*slow)-.16*g(t,c+.15,.53,.78));
   shift+=s*size*lean*(quick?.46:.72);down+=size*lean*.56;
   if(quick)wake+=size*(h-.24*release);
  }else if(signature||k==='stretch'){
   const ex=k==='stretch'?1.14:.96;
   flair+=size*ex*(h-.16*wind-.16*release);
   roll-=s*size*.34*h;
   gaze-=s*size*.28*release;
   expand+=ex*size*.83*lean;
   down+=size*.62*lean;
   shift-=s*size*.31*lean;
  }else if(k==='shift'){
   shift+=s*size*lean;down+=size*.89*lean;
   gaze-=s*size*.29*h;
   expand+=.64*size*h;
  }else{
   ease+=g(t,c,1.29*slow,1.55*slow,.19)*e.intensity;
   down+=.52*size*lean;
   incline+=.50*size*h;
  }
 }
 const allow=1-.94*quiet,active=allow*(1-override),focus=Math.tanh(user*1.15)*1.24*allow;
 const calmDown=quiet+.57*ease;
 return {breath:breath*(1-.27*quiet),gaze:active*gaze+focus,incline:active*incline+.35*calmDown,
  roll:active*roll+.36*focus,shift:active*shift+.55*focus,down:active*down+.46*override+.47*quiet,
  flair:active*flair,check:active*check+.73*Math.abs(focus),ease:calmDown,expand:active*expand,wake:wake*active,
  flow:power*allow,point:focus};
}

// Primary gestures are authored in the fitted axes, in degrees. Look ahead
// on ears and lag flexion on the trunk, then pass motion down longer chains.
function orbitRole8(fit,plan,i,f,signals,hz){
 const n=fit.nodes[i],s=n.spin,label=n.label.toLowerCase();
 if(n.parent<0||n.trim||!s.some(Boolean))return [0,0,0];
 const {kind,traits,roles}=plan,r=roles[i],side=label.endsWith(' b')?-1:1;
 const other=side<0,companion=label.startsWith('wolf'),radial=kind==='radial',cat=kind==='cat';
 const neck=label==='neck',head=label.includes('head');
 const chest=/chest|rib cage|spine|torso|mantle|barrel|carapace/.test(label);
 const tail=/tail|coil|turn|loop|tip|stinger/.test(label);
 const ear=label.startsWith('ear'),wing=/wing|feather/.test(label);
 const pair=plan.dual&&other,tip=label.startsWith('feather');
 const delay=(companion?.78:pair?.61:0)+(neck?.11+.33*traits.reach:chest?.25:
  tail?.12+.35*r.distance+.121*r.order:ear?(other?.26:0):wing?(other?.17:0)+(tip?.29:0)+.15*r.radius:
  head?0:(other?.39:0)+(label.includes('elbow')?.28:0));
 const j=(f-Math.round(delay*hz)+signals.length)%signals.length;
 const {gaze,incline,roll,shift,down,flair,check,ease,expand,wake,flow,breath}=signals[j];
 const phi=j/hz*Math.PI/12;
 const scale=v=>s.map(a=>a*v);
 if(ear)return scale(.11*breath+(cat?1.94:1.45)*((.78+.22*side)*check+(.84-.24*side)*flair-.23*ease+.14*side*gaze));
 if(head||neck){
  const long=kind==='high',low=kind==='low',pack=kind==='pack',fold=kind==='wing';
  const limit=cat?4.55:long?3.12:fold?2.12:low?2.28:radial?1.5:kind==='reach'?2.24:kind==='cloth'?2.62:
   kind==='quad'?3.34:pack?3.12:kind==='coil'?2.86:fit.key==='stance'?3.37:4.49;
  const arc=neck?Math.max(.64,Math.min(1.72,1.88-2.28*traits.reach))*(fold?.64:1):limit;
  const lever=Math.min(1.04,Math.max(.64,1.17-.95*r.radius));
  // Two nearby skulls can share the same skin. Keep part of the turn
  // synchronous while allowing the second head to react independently.
  const turn=pair?.72*gaze+.28*signals[f].gaze:gaze;
  let aim=(turn-.15*shift+(pair?.48*flair:-.11*flair))*Math.sign(s[2]||1);
  if(head&&pair&&plan.head>=0){
   const peer=fit.nodes[plan.head],near=Math.abs(peer.pivot[0]-n.pivot[0])<.21;
   const alpha=near?.26:0;
   const focused=Math.abs(signals[f].point);
   const mix=alpha+(1-alpha)*Math.min(1,focused);
   const common=(signals[f].gaze-.15*signals[f].shift)*Math.sign(peer.spin[2]||1);
   aim+=(common-aim)*mix;
  }
  const flex=(.19*breath+.99*incline+.16*gaze-.44*wake+(long?.76:-.24)*flair+.17*check)
   *(neck?.87:1)*(low?.6:fold?.67:kind==='quad'?.75:1);
  const tilt=roll*(neck?.24:radial?.28:cat?1.45:long?.82:.78);
  return [s[0]*flex+(pack?tilt:0),s[1]*flex+(pack?0:tilt*side),arc*aim*lever+.105*s[2]*breath];
 }
 if(chest){
  const lift=.65*breath+.64*expand+.20*gaze-.24*ease+.32*wake+.11*shift;
  const v=scale(radial?.83*breath+.53*expand+.35*check:lift*(kind==='low'?.52:kind==='scorpion'?.62:
   kind==='reach'?.82:kind==='quad'?.78:1));
  if(plan.feet===2){v[1]-=.56*shift;v[2]+=.49*gaze;}
  else if(!radial)v[2]+=(plan.feet===4?.22:.32)*gaze;
  return v;
 }
 if(wing)return scale((kind==='wing'?1.53:tip?-2.15:-2.63)*flair+.26*breath+.35*wake+.12*side*gaze-.13*ease);
 if(tail){
  const wave=Math.sin(5*phi+.31*Math.sin(2*phi))+.26*Math.sin(3*phi);
  if(kind==='coil'){
   // Turn back toward the anchor instead of accumulating the same
   // rotation over every loop. An alternating phase also avoids a
   // long, delayed sine starting at a common nonzero displacement.
   const u=f/hz*Math.PI/12,phase=.78*r.order;
   const ripple=.78*Math.sin(3*u-phase)+.22*Math.sin(5*u-phase);
   const tip=label==='tip';
   return scale((tip?1.07:.57)*(flow*ripple+(.80*flair-.39*gaze)*Math.cos(.46*r.order)+.15*breath));
  }
  if(kind==='scorpion')return scale(.35*wave+1.54*flair-.43*gaze+.27*check+.2*wake-.28*ease);
  const strength=kind==='low'?.36:kind==='quad'?.363:kind==='high'?.46:kind==='pack'?.56:
   kind==='crawler'?.62:cat?.73:kind==='wing'?.67:.85;
  return scale((.43*wave*(.43+.57*flow)+1.16*flair-.58*gaze-.29*shift+.14*breath)*strength);
 }
 if(radial){
  // The wave travels in the order the arms occupy in space.
  const p=f/hz*Math.PI/12,a=r.azimuth;
  const wave=.91*Math.sin(3*p-a)+.38*Math.sin(5*p-a+.61);
  return scale(.33*breath+.82*flow*wave+.76*flair*Math.cos(a-4*p)+.48*gaze*Math.sin(a));
 }
 if(label.includes('claw'))return scale(.2*breath+(other?.81:1.2)*check+.67*side*gaze+.42*expand-.35*ease);
 return scale(.39*breath+side*(.54*shift+.33*gaze)+1.13*flair+.32*expand-.39*ease+.24*wake);
}
function orbitTrack8(fit,plan,score,feel='natural',limits=[]){
 const hz=96,count=score.duration*hz;
 const signals=Array.from({length:count},(_,i)=>orbitSignals8(plan,score,i/hz));
 const base=fit.nodes.map(()=>new Float32Array(3*count)),posture=new Float32Array(count*3);
 const groups=fit.nodes.map(orbitDetailGroup);
 for(let i=0;i<fit.nodes.length;i++){
  const n=fit.nodes[i],a=base[i],region=groups[i];
  if(n.parent<0||n.trim||!n.spin?.some(Boolean))continue;
  // Restrain coincident hinges. Let longer levers carry the visible
  // movement of the head and tail with less angulation at the base.
  const k=plan.kind;
  const restraint=k==='dual'&&/^head/i.test(n.label)?.86:
   k==='radial'?.909:k==='cloth'?.918:k==='quad'&&region==='Head'?.94:
   k==='wing'&&region==='Tail'?.90:1;
  const gain=(limits[i]?.gain??1)*restraint;
  for(let f=0;f<count;f++){
   const v=orbitRole8(fit,plan,i,f,signals,hz);
   for(let k=0;k<3;k++)a[3*f+k]=v[k]*gain;
  }
  const response=region==='Ears'?.054:region==='Head'?.106:region==='Arms'?.123:region==='Tail'?.145:.167;
  const inertia=(score.clip==='alert'?.85:1)*(score.mode==='rest'?1.22:1)*(.93+.76*plan.roles[i].radius)*(plan.kind==='quad'||plan.kind==='crawler'?1.14:1);
  orbitFilter7(a,Math.max(2,Math.round(hz*response*inertia)));
 }
 const {table:echo}=orbitResponseTable(fit,score.clip,feel,base,plan);
 for(let i=0;i<echo.length;i++)if(limits[i]?.gain<1){
  for(let f=0;f<echo[i].length;f++)echo[i][f]*=limits[i].gain;
 }
 for(let f=0;f<count;f++){
  const c=signals[f];
  posture[3*f]=c.shift;
  posture[3*f+1]=.73*c.shift+.52*c.expand+.21*c.wake-.18*c.ease;
  posture[3*f+2]=c.down+.34*Math.abs(c.wake)+.14*c.ease;
 }
 orbitFilter7(posture,Math.round(hz*.15));
 return {base,echo,posture,groups,count,hz,plan,score,feel,duration:score.duration};
}
function orbitTransfer8(track,seconds,style,amount){
 if(!track?.plan.feet||!(amount>0)||!Number.isFinite(seconds)||style==='off')return null;
 const {posture:a,duration,hz,count,plan}=track;
 const t=(seconds%duration+duration)%duration;
 if(!t)return null;
 const f=t*hz,k=Math.floor(f),d=f-k;
 const read=j=>{
  const at=h=>a[((h+count)%count)*3+j];
  const x=at(k-1),y=at(k),z=at(k+1),w=at(k+2);
  return y+.5*d*(z-x+d*(2*x-5*y+4*z-w+d*(3*(y-z)+w-x)));
 };
 const {traits,kind,feet}=plan,brace=style==='brace',soft=style==='soft',two=feet===2;
 const amplitude=amount<=1?amount:1+.26*Math.tanh(1.75*(amount-1));
 const support=Math.min(1.03,.72+.69*traits.width)*(soft?1.18:brace?.62:1);
 const slack=Math.min(1,.52+8*traits.slack);
 const scale=amplitude*(kind==='low'?.63:plan.dual?.51:kind==='quad'?.93:1);
 const x=(two?.032:feet===8?.020:.017)*support*read(0);
 const y=(two?.007:.019)*read(1);
 const z=-(two?.0074:.0084)*slack*Math.max(0,read(2))*(brace?2.18:soft?1.38:1);
 return [x*scale,y*scale,z*scale];
}
module.exports={orbitLimits8,orbitCues8,orbitSchedule8,orbitEase8,orbitSignals8,orbitRole8,orbitTrack8,orbitTransfer8};
