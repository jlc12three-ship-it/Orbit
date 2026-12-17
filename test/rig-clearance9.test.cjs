'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {orbitClearance9,orbitAvoid9}=require('../scripts/rig-clearance9.cjs');
function scene(opts={}){
 const {gap=.012,scale=1,shared=false,ground=false,reverse=false,rotate=false}=opts;
 const nodes=[
  {label:'Torso',parent:-1,spin:[0,0,0]},
  {label:'Tail root',parent:0,spin:[0,0,1]},
  {label:'Tail tip',parent:1,spin:[0,0,0]},
  {label:'Head',parent:0,spin:[0,0,1]}];
 const rot=([x,y,z])=>rotate?[z,x,y]:[x,y,z];
 const point=v=>rot(v).map((x,i)=>scale*(x+[4,-2,1][i]));
 const fit={nodes,axes:[[1,0,0],[0,1,0],[0,0,1]].map(rot),size:[scale,scale,scale]};
 const rest=[],owners=[],weights=[];
 const add=(id,pts)=>{
  for(const p of pts){
   rest.push(...point(p));owners.push(id,0,0,0);weights.push(1,0,0,0);
  }
 };
 add(0,[[-.1,0,0],[0,0,0],[0,.1,0]]);
 if(ground)add(2,[[.5,0,gap],[.53,0,.25],[.5,.01,.4]]);
 else{
  const a=[[.49,0,.48],[.5,0,.54],[.51,0,.48]];
  if(reverse)a.reverse();
  add(2,a);
  add(shared?1:0,a.map(([x,y,z])=>[x,gap,z]).reverse());
 }
 const points=[[0,0,.5],[0,0,.5],[.2,0,.5],[0,0,.8]].map(point);
 const binding={rest,owners,weights};
 const guard=orbitClearance9(fit,binding,points);
 return {guard,fit,points,binding,rot};
}
test('a bent tail preserves clearance into an opposing face while opening and tangent angles stay free',()=>{
 const {guard,fit}=scene();
 assert.equal(guard.info.protected,1);
 assert.equal(guard.info.pairs,1);
 const move=angle=>orbitAvoid9(guard,1,angle,fit);
 const close=move([0,0,5]);
 assert.ok(close[2]>0&&.51*Math.sin(close[2]*Math.PI/180)<.012);
 assert.deepEqual(move([0,0,-5]),[0,0,-5]);
 assert.deepEqual(move([0,0,0]),[0,0,0]);
 assert.deepEqual(move([0,3,0]),[0,3,0]);
 assert.deepEqual(orbitAvoid9(guard,3,[0,0,5],fit),[0,0,5]);
 assert.deepEqual(close,move([0,0,5]));
});
test('a shared branch and a thin closed surface do not push against themselves',()=>{
 for(const opts of [{shared:true},{reverse:true},{gap:.3}]){
  assert.equal(scene(opts).guard.info.protected,0);
 }
});
test('coincident rest faces acquire no artificial gap and remain free to separate',()=>{
 const {guard,fit}=scene({gap:0});
 assert.equal(guard.info.pairs,1);
 assert.deepEqual(orbitAvoid9(guard,1,[0,0,0],fit),[0,0,0]);
 assert.deepEqual(orbitAvoid9(guard,1,[0,0,-5],fit),[0,0,-5]);
 const value=orbitAvoid9(guard,1,[0,0,5],fit);
 assert.ok(value[2]>=0&&value[2]<.003);
});
test('ground probes see the low corner of a tall triangle and preserve the imported axes',()=>{
 for(const scale of [.0125,1,70])for(const rotate of [false,true]){
  const {guard,fit,rot}=scene({scale,rotate,ground:true,gap:.008});
  assert.equal(guard.info.floor,1);
  assert.deepEqual(orbitAvoid9(guard,1,rot([0,-4,0]),fit),rot([0,-4,0]));
  const value=orbitAvoid9(guard,1,rot([0,4,0]),fit);
  const angle=Math.hypot(...value);
  assert.ok(angle>.5&&angle<.87);
  assert.ok(.5*Math.sin(angle*Math.PI/180)<.008);
 }
});
test('portable functions reproduce the guard without outside state and abstain on missing skin data',()=>{
 const {guard,fit,binding,points}=scene();
 const build=Function('return ('+orbitClearance9.toString()+')')();
 const avoid=Function('return ('+orbitAvoid9.toString()+')')();
 const next=build(fit,binding,points);
 assert.deepEqual(next,guard);
 const v=[1,2,3];
 assert.deepEqual(avoid(next,1,v,fit),orbitAvoid9(guard,1,v,fit));
 assert.deepEqual(avoid(build(fit,{},points),1,v,fit),v);
 assert.deepEqual(avoid(build(null,null,null),1,v,fit),v);
});
test('the response is monotone, bounded, continuous at zero and never amplifies an angle',()=>{
 const {guard,fit}=scene();
 let previous=0;
 for(let i=0;i<=5000;i++){
  const z=i*.004,c=orbitAvoid9(guard,1,[0,0,z],fit)[2];
  assert.ok(c>=previous-1e-10&&c-previous<=.004001&&c<=z&&c<.771);
  previous=c;
 }
});
