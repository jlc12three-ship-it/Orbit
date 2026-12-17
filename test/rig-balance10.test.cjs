'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const plant=require('../scripts/rig-plant.cjs');
const {orbitBalance10,orbitArc10,orbitSupportMap10}=plant;
const {orbitSampleStep9}=require('../scripts/rig-step9.cjs');
const {orbitSample9}=require('../scripts/rig-reactive9.cjs');
const {orbitSample10}=require('../scripts/rig-ease10.cjs');

// Geometry-only fixture for the same support solver used by the renderer.
// No external models or browser state enter this test.
class V{
 constructor(x=0,y=0,z=0){this.set(x,y,z);}
 set(x,y,z){Object.assign(this,{x,y,z});return this;}
 toArray(){return [this.x,this.y,this.z];}
 clone(){return new V(this.x,this.y,this.z);}
 copy(v){return this.set(v.x,v.y,v.z);}
 addScaledVector(v,k){return this.set(this.x+k*v.x,this.y+k*v.y,this.z+k*v.z);}
 add(v){return this.addScaledVector(v,1);}
 sub(v){return this.addScaledVector(v,-1);}
 multiplyScalar(k){return this.set(this.x*k,this.y*k,this.z*k);}
 dot(v){return this.x*v.x+this.y*v.y+this.z*v.z;}
 lengthSq(){return this.dot(this);}
 length(){return Math.sqrt(this.lengthSq());}
 normalize(){return this.multiplyScalar(1/(this.length()||1));}
 cross(v){return this.set(this.y*v.z-this.z*v.y,this.z*v.x-this.x*v.z,this.x*v.y-this.y*v.x);}
 applyQuaternion({axis,angle}){
  const p=this.clone(),c=Math.cos(angle);
  return this.multiplyScalar(c).addScaledVector(axis.clone().cross(p),Math.sin(angle)).addScaledVector(axis,(1-c)*axis.dot(p));
 }
}
const near=(v,w,tol=1e-10)=>assert.ok(v.clone().sub(w).length()<tol,JSON.stringify([v,w]));
const right=new V(1,0,0),up=new V(0,0,1);
const plantOnly={mode:'plant',enabled:false,events:[]};
function eventPlan(mode){
 const events=[5.5,15.5].map((peak,i)=>({
  start:peak-.75,end:peak+.75,peak,mode,leg:mode==='toe'?i:0,
  side:i&&mode==='toe'?1:-1,front:1,lift:.008,angle:.1,
  advance:mode==='step'?(i?-.005:.005):0
 }));
 return {mode,enabled:true,events};
}
function fixture(bend=.09){
 const legs=[[-.2,.3],[.2,.3],[-.2,-.3],[.2,-.3]].map(([x,y])=>({
   c:new V(x,y,0),h:new V(x,y,1),a:Math.hypot(.5,bend),b:Math.hypot(.5,bend)
 }));
 return {legs,span:1,lateral:right,up};
}

test('almost-straight supports resist compression without damping transverse motion',()=>{
 const input=new V(.02,.03,-.03);
 const apply=bend=>orbitBalance10(fixture(bend),input.clone(),10,plantOnly,1);
 const loose=apply(.2),straight=apply(.001);
 assert.equal(straight.x,input.x);
 assert.equal(straight.y,input.y);
 assert.ok(Math.abs(straight.z)<Math.abs(loose.z)*.25&&straight.z<0);
 const pose=fixture();
 const {m}=orbitSupportMap10(pose);
 m.forEach((r,i)=>r.forEach((v,j)=>assert.ok(Math.abs(v-m[j][i])<1e-14)));
});

test('load transfer follows the supports across a rotation, translation and unit change',()=>{
 const rig=fixture();
 rig.legs[0].h.x+=.05;
 const rot=v=>new V(v.z,v.x,v.y),scale=113.2;
 const transform=v=>rot(v).multiplyScalar(scale).add(new V(30,-50,10));
 const moved={legs:rig.legs.map(l=>({h:transform(l.h),c:transform(l.c),a:l.a*scale,b:l.b*scale})),
  span:scale*rig.span,lateral:rot(right),up:rot(up)};
 const plan=eventPlan('step');
 for(const t of [4.5,5.5,6.5,10,15.2,24]){
  const v=new V(.02,-.005,.001);
  const result=orbitBalance10(rig,v.clone(),t,plan,.8);
  const other=orbitBalance10(moved,rot(v).multiplyScalar(scale),t,plan,.8);
  near(other,rot(result).multiplyScalar(scale));
 }
 const pre=orbitBalance10(rig,new V(),4.5,plan,1);
 assert.ok(pre.x>0&&pre.y<0&&pre.z<0);
 assert.equal(orbitArc10(plan,4.5,1),0);
 near(orbitBalance10(rig,new V(),12,plan,1),new V());
 near(orbitBalance10(rig,new V(),5.5,plan,0),new V());
});

test('toe and paw arcs retain lift, stop smoothly and repeat exactly',()=>{
 for(const mode of ['toe','step']){
  const plan=eventPlan(mode),g=.78;
  for(const e of plan.events){
   const f=t=>orbitArc10(plan,t,g);
   const high=f(e.peak);
   assert.equal(high,g*(mode==='toe'?e.angle:e.lift));
   for(const t of [e.start,e.end]){
    assert.equal(f(t),0);
    assert.ok(f(t-1e-5)+f(t+1e-5)<1e-12);
   }
   for(let k=1;k<=72;k++){
    const t=e.peak-k/96;
    assert.ok(f(t)<f(t+1/96));
    assert.ok(Math.abs(f(t)-f(e.peak+k/96))<1e-13);
    assert.ok(Math.abs(f(t+24)-f(t))<1e-13);
   }
  }
 }
});

// Exercise the actual integration with an isolated synthetic rig and the
// two real timing functions. Rotation only matters here for toe roll.
function runtime(revision,plan=plantOnly){
 const fields={stanceAmount:100,stanceStyle:'balance',foot9:plan===plantOnly?'plant':'step'};
 const poseJoints=[];
 const joint=(x,y,z)=>{
  const point=new V(x,y,z),rotation={identity(){},setFromUnitVectors(){},setFromAxisAngle(axis,angle){
   this.axis=axis;this.angle=angle;
  }};
  poseJoints.push({point,target:point.clone(),rotation,angle:[0,0,0]});return poseJoints.length-1;
 };
 joint(0,0,.5);
 const ground=joint(0,0,0);
 const feet=plan.enabled?[[-.2,.3],[.2,.3],[-.2,-.3],[.2,-.3]]:[[-.2,0],[.2,0]];
 const legs=feet.map(([x,y])=>({
  hip:joint(x,y,.55),knee:joint(x,y+(plan.enabled?.09:.019),.3),ankle:joint(x,y,.05),
  foot:joint(x,y,0),toe:joint(x,y+.08,0),heel:joint(x,y-.02,0),pole:[0,1,0]
 }));
 const atlas={lower:{legs,ground,start:1,scale:1},axes:[[1,0,0],[0,1,0],[0,0,1]],size:[1,1,1]};
 const binding={engine:{revision},footPlan9:plan};
 const input=[{time:7.4,x:0,y:0,shock:1}];
 const globals={...plant,N:V,poseJoints,poseBinding:binding,orbitFrame:{atlas},pilot:false,
  activeRig:'anatomy',poseIdle:{mode:'idle'},gaitRotations:new Map(),motionGuardScales:[1],
  poseField:k=>({value:fields[k]}),orbitPlan7:()=>({}),orbitCurrent8:()=>({}),orbitLiving8:()=>true,
  orbitActive10:()=>revision===10,orbitReactive9:()=>true,orbitSampleStep9,
  orbitTransfer8:()=>null,
  orbitInteraction9:(t,d)=>(revision===10?orbitSample10:orbitSample9)(input,t,d,true)
 };
 const source=fs.readFileSync(require.resolve('../scripts/rig-plant-runtime.cjs'),'utf8');
 const drive=Function(...Object.keys(globals),source+'\nreturn orbitPlant6;')(...Object.values(globals));
 const at=t=>{
  for(const j of poseJoints)j.target.copy(j.point);
  drive(t,.32);
  return poseJoints.map(j=>j.target.clone());
 };
 return {at,binding,legs,fields};
}
test('startle lowers the body without anticipatory motion before the live input',()=>{
 function peak(revision){
  const {at,legs}=runtime(revision);
  const rest=at(0);
  const path=Array.from({length:577},(_,i)=>at(i/24));
  assert.deepEqual(path[0],path[576]);
  assert.deepEqual(at(7.4),rest);
  assert.ok(at(8.3)[0].z<rest[0].z);
  let peak=0;
  for(const l of legs)for(let f=1;f<576;f++){
   const q=path[f];
   for(const j of [l.foot,l.toe,l.heel,l.ankle])near(q[j],rest[j]);
   const d=path[f-1][l.knee].clone().add(path[f+1][l.knee]).addScaledVector(q[l.knee],-2);
   peak=Math.max(peak,d.length());
  }
  return peak;
 }
 const old=peak(9),next=peak(10);
 assert.ok(next>0&&next<old*.5);
});

test('support, limb lengths, hold and frozen poses survive toe and step playback',()=>{
 for(const mode of ['step','toe']){
  const {at,binding,legs,fields}=runtime(10,eventPlan(mode));
  const rest=at(0),peak=at(5.5);
  const l=legs[0];
  if(mode==='toe'){
   near(peak[l.ankle],rest[l.ankle]);
   near(peak[l.heel],rest[l.heel]);
   assert.ok(peak[l.toe].z>0);
  }else assert.ok(peak[l.ankle].z>rest[l.ankle].z);
  binding.frozen6=binding.plantOffset;binding.frozen9=binding.stepOffset9;
  at(13.67);
  at(null).forEach((v,i)=>near(v,peak[i]));
  for(let f=0;f<=576;f++){
   const q=at(f/24);
   for(const leg of legs){
    for(const [i,j] of [[leg.hip,leg.knee],[leg.knee,leg.ankle]]){
     const d=q[i].clone().sub(q[j]).length()-rest[i].clone().sub(rest[j]).length();
     assert.ok(Math.abs(d)<1e-10);
    }
    if(leg!==l||mode==='toe')near(q[leg.foot],rest[leg.foot]);
   }
  }
  if(mode==='step'){
   const hold=at(6.25)[l.foot];
   assert.ok(hold.y>rest[l.foot].y);
   for(const t of [7.4,8,9,12,14.75])near(at(t)[l.foot],hold);
  }
  assert.deepEqual(at(24),rest);
  fields.stanceStyle='off';
  assert.deepEqual(at(5.5),rest);
 }
});
