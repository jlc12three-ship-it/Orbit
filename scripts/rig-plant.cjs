'use strict';
const {orbitBiped6}=require('./rig-biped6.cjs');
const {orbitQuad6}=require('./rig-quad6.cjs');
const {orbitMulti6}=require('./rig-multi6.cjs');
// Each fitter must supply a complete tree with at most one parent per joint.
// Keep the original upper rig intact when any stage of the fit fails.
function orbitLowerFit(fit,rest){
 if(!fit||fit.lower||!fit.nodes)return;
 const trial={...fit,nodes:fit.nodes.slice()};
 for(const scan of [orbitBiped6,orbitQuad6,orbitMulti6]){
  scan(trial,rest);
  if(trial.lower)break;
 }
 const {lower,nodes}=trial;
 if(!lower||!lower.legs?.length||nodes.length>48||!nodes[lower.ground])return;
 if(nodes.some((n,i)=>!n?.pivot?.every(Number.isFinite)||n.parent>=i||n.parent< -1))return;
 if(lower.legs.some(l=>[l.hip,l.knee,l.ankle,l.foot].some(i=>!nodes[i])))return;
 Object.assign(fit,trial);
}
// Absolute time keeps the 8 s loop, scrubbing and exports phase-locked.
// Motion is expressed in fractions of the shortest usable support span.
function orbitTransfer6(t,style,clip,amount){
 if(!Number.isFinite(t)||!(amount>0)||style==='off')return null;
 const q=((t%8)+8)%8;
 if(q===0)return null;
 const ramp=v=>v<=0?0:v>=1?1:v*v*v*(10+v*(-15+6*v));
 const beat=(a,b,c,d)=>ramp((q-a)/(b-a))*ramp((d-q)/(d-c));
 const gate=ramp(q/1.1)*ramp((8-q)/1.14),phase=q*Math.PI/4;
 const hold=beat(.32,1.78,2.48,4.08)-.86*beat(3.8,5.27,6.08,7.85);
 const alert=clip==='alert'?beat(.5,.95,1.3,2.25):0;
 const settle=.5-.5*Math.cos(2*phase);
 const weight=Math.min(1.55,amount)*(clip==='calm'?.56:1);
 const lean=style==='soft'?1.48:style==='brace'?.57:1;
 const downward=style==='brace'?.039:style==='soft'?.017:.010;
 const x=weight*lean*(.036*hold+.006*Math.sin(phase*2)*gate);
 const y=weight*(.009*Math.sin(phase*2-.42)*gate+.013*alert+(style==='brace'?.021*gate:0));
 const z=-weight*(downward*gate*(.45+.55*settle)+.011*alert);
 return [x,y,z];
}
// Find a common translation satisfying all annuli. For each segment pair,
// the requested pose is projected onto the nearest reachable vertical interval.
// Reduce lateral travel continuously when a limb approaches full extension.
function orbitSolveSupport6(legs,up,request,reserve=0){
 const eps=1e-10;
 if(!legs.length||legs.some(l=>!(l.a>eps&&l.b>eps)))return null;
 let best=null,lo=0,hi=1;
 for(let pass=0;pass<13;pass++){
  const fraction=pass?(lo+hi)*.5:1;
  const offset=request.clone().multiplyScalar(fraction);
  let correction=0,valid=true;
  for(const {h,c,a,b} of legs){
   const r=h.clone().add(offset).sub(c),height=r.dot(up);
   const sq=(a+b)**2-(r.lengthSq()-height*height);
   if(sq<0||height<=0){valid=false;break;}
   const over=height-Math.sqrt(sq);
   // At full extension the knee radius follows a square root. Ease into
   // the ceiling with two continuous derivatives and a small residual
   // bend. Limit the band by the resting slack so bind poses stay exact.
   if(reserve>0&&over>-reserve){
    const band=Math.min(reserve,.5*(a+b-h.clone().sub(c).length()));
    if(band>eps&&over>-band){
     const q=over+band;
     correction=Math.max(correction,q-.5*band*Math.tanh(2*q/band));
     continue;
    }
   }
   correction=Math.max(correction,over);
  }
  if(valid)offset.addScaledVector(up,-correction);
  const solved=[];
  if(valid)for(const l of legs){
   const {h,k,c,pole,a,b}=l;
   const hip=h.clone().add(offset),axis=c.clone().sub(hip),d=axis.length();
   if(!(d>Math.abs(a-b)+eps&&d<a+b+Math.max(eps,(a+b)*1e-8))){valid=false;break;}
   axis.multiplyScalar(1/d);
   const along=(a*a-b*b+d*d)/(2*d);
   const r=Math.sqrt(Math.max(0,a*a-along*along));
   const side=pole.clone().addScaledVector(axis,-pole.dot(axis));
   if(side.lengthSq()<eps){valid=false;break;}
   const knee=hip.clone().addScaledVector(axis,along).addScaledVector(side.normalize(),r);
   const thigh=knee.clone().sub(hip).normalize(),shin=c.clone().sub(knee).normalize();
   // Enforce per-joint angular limits and reject any fold through the pole.
   if(l.thigh.dot(thigh)<.987||l.shin.dot(shin)<.987){valid=false;break;}
   solved.push({hip,knee,thigh,shin});
  }
  if(valid){best={offset,solved};lo=fraction;if(pass===0)break;}
  else hi=fraction;
 }
 return best;
}
// Map a requested body shift to one that also minimises changes in
// hip-to-ankle reach. Each almost straight support resists length changes
// along its own axis. The inverse of I + sum(w * axis * axis^T) preserves
// motion perpendicular to the supports. Compute it once per binding.
function orbitSupportMap10(rig){
 const {legs,span,up}=rig,n=legs.length;
 const m=[[1,0,0],[0,1,0],[0,0,1]];
 const centre=legs[0].c.clone().multiplyScalar(0);
 for(const {h,c,a,b} of legs){
  centre.addScaledVector(c,1/n);
  const axis=h.clone().sub(c),slack=Math.max(0,1-axis.length()/(a+b));
  const u=axis.normalize().toArray();
  const v=m.map(row=>row[0]*u[0]+row[1]*u[1]+row[2]*u[2]);
  const w=.014/(n*(slack+.002));
  const k=w/(1+w*(u[0]*v[0]+u[1]*v[1]+u[2]*v[2]));
  for(let i=0;i<3;i++)for(let j=0;j<3;j++)m[i][j]-=k*v[i]*v[j];
 }
 // Direction to the centroid of the other planted ankles. A toe roll
 // will use only part of this shift because its heel stays on the floor.
 const load=legs.map(({c})=>{
  const v=centre.clone().sub(c);
  v.addScaledVector(up,-up.dot(v));
  return v.multiplyScalar(.014*span/Math.hypot(v.length(),span*.35));
 });
 return {m,load};
}
function orbitBalance10(rig,shift,seconds,info,gain,scale=1){
 const map=rig.map10??=orbitSupportMap10(rig);
 if(info.enabled){
  const t=(seconds%24+24)%24;
  const ease=q=>q<=0?0:q>=1?1:q*q*q*(10+q*(-15+6*q));
  for(const e of info.events){
   // Start accepting weight before the paw leaves. Keep it transferred
   // through touchdown and settle after the new contact has taken load.
   const u=ease((t-e.start+1.26)/1.20)*ease((e.end+1.36-t)/1.32);
   const weight=gain*u*(e.mode==='toe'?.58:1);
   shift.addScaledVector(map.load[e.leg],weight).addScaledVector(rig.up,-.0022*weight*rig.span);
  }
 }else if(info.mode==='balance'){
  const u=seconds*Math.PI/12;
  shift.addScaledVector(rig.lateral,(rig.legs.length===2?.006:.005)*gain*rig.span*scale*Math.sin(2*u)*(1-Math.cos(u))*.5);
 }
 const {x,y,z}=shift;
 const [a,b,c]=map.m.map(r=>r[0]*x+r[1]*y+r[2]*z);
 return shift.set(a,b,c);
}
// A single rounded arc has continuous acceleration through its apex.
// Both ends meet the support plane at zero speed and acceleration. Keep
// the existing fore-aft path so the touchdown hold cannot creep.
function orbitArc10(info,seconds,gain){
 const t=(seconds%24+24)%24;
 for(const e of info.events){
  if(t<=e.start||t>=e.end)continue;
  const z=(t-e.peak)/(t<e.peak?e.peak-e.start:e.end-e.peak),q=z*z;
  return (1-q)**3*(1+.38*q)*gain*(e.mode==='toe'?e.angle:e.lift);
 }
 return 0;
}
module.exports={orbitArc10,orbitSupportMap10,orbitBalance10,orbitLowerFit,orbitTransfer6,orbitSolveSupport6};
