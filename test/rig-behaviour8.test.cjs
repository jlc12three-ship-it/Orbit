'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {orbitRegionNodes}=require('../scripts/rig-region.cjs');
const {orbitAtlasNodes}=require('../scripts/rig-atlas-motion.cjs');
const {orbitMeasure7,orbitRead7,orbitTrack7}=require('../scripts/rig-natural7.cjs');
const {orbitCues8,orbitSchedule8,orbitSignals8,orbitTrack8,orbitTransfer8,orbitLimits8}=require('../scripts/rig-behaviour8.cjs');
function model(key){
 const fit={key,axes:[[1,0,0],[0,1,0],[0,0,1]],origin:[0,0,0],size:[1,1,1],
  nodes:orbitRegionNodes(key)||orbitAtlasNodes(key)};
 const plan=orbitMeasure7(fit);
 return {fit,plan};
}
const controls=[[3.2,'left'],[10.6,'right'],[17,'settle']];
test('a seed reproduces every event and real branch topologies choose different signatures',()=>{
 const labels=new Set();
 for(const key of ['feline','curl','pincers','mantle','twins','companions','folded']){
  const {plan}=model(key);
  const s=orbitSchedule8(plan,1);
  assert.equal(s.events.length,6);assert.equal(s.duration,24);
  assert.deepEqual(orbitSchedule8(structuredClone(plan),'1'),s);
  assert.notDeepEqual(orbitSchedule8(plan,14).events,s.events);
  const gesture=s.events.find(x=>x.kind==='signature');assert.ok(gesture);
  labels.add(gesture.label);
  assert.ok(s.events.every((v,i)=>v.time>0&&v.time<24&&(!i||v.time>s.events[i-1].time)));
 }
 assert.equal(labels.size,7);
});
test('manual direction overrides a procedural look, then releases the gaze',()=>{
 const {plan}=model('feline');
 const a=orbitSchedule8(plan,1,'life','auto',controls);
 const b=orbitSchedule8(plan,1);
 assert.equal(a.events.length,9);
 assert.equal(a.events.filter(e=>e.manual).length,3);
 assert.ok(orbitSignals8(plan,a,4.42).gaze>.98);
 assert.ok(orbitSignals8(plan,a,11.82).gaze<-.98);
 assert.ok(orbitSignals8(plan,a,18.22).ease>=1);
 assert.deepEqual(orbitSignals8(plan,a,15.5),orbitSignals8(plan,b,15.5));
});
test('paired heads share a manual direction even when their neutral spin axes differ',()=>{
 for(const key of ['twins','double']){
  const {fit,plan}=model(key);
  const tr=orbitTrack8(fit,plan,orbitSchedule8(plan,1,'life','auto',controls));
  const heads=fit.nodes.flatMap((n,i)=>/^Head /.test(n.label)?[i]:[]);
  assert.equal(heads.length,2);
  const z=t=>heads.map(i=>orbitRead7(tr,fit,i,t,.32)[2]);
  const a=z(4.42),b=z(11.82);
  assert.ok(a[0]*a[1]>0&&b[0]*b[1]>0&&a[0]*b[0]<0);
 }
});
test('a malformed saved timeline cannot introduce unsupported events, poison the phase or exceed six cues',()=>{
 for(const bad of ['[',null,'X'.repeat(8192), [[-1,'left'],[0,'fly'],[Infinity,'right'],[24,'left'],[NaN,'left']]])assert.deepEqual(orbitCues8(bad),[]);
 assert.deepEqual(orbitCues8('[[22.8,"left"],[3.344,"right"]]'),[[0,'left'],[3.34,'right']]);
 assert.equal(orbitCues8(Array(8).fill([1,'settle'])).length,6);
 for(const seed of [0,-1,Infinity,NaN,'nan','1e309']){
  const n=orbitSchedule8(model('curl').plan,seed).seed;
  assert.ok(Number.isInteger(n)&&n>=1&&n<=9999);
 }
});
test('adaptive 7 keeps its native loop and the new tracks carry motion through 8 s and 16 s',()=>{
 for(const key of ['curl','folded','feline','double','pincers','mantle','companions']){
  const {fit,plan}=model(key),old=orbitTrack7(fit,plan),tr=orbitTrack8(fit,plan,orbitSchedule8(plan));
  assert.equal(tr.count,2304);assert.equal(old.count,768);
  for(const array of [...tr.base,...tr.echo]){
   assert.equal(array.length,6912);assert.ok(array.every(Number.isFinite));
  }
  let moved8=0,moved16=0;
  for(let i=0;i<fit.nodes.length;i++){
   const sample=t=>orbitRead7(tr,fit,i,t,.32);
   assert.deepEqual(orbitRead7(old,fit,i,8,.32),[0,0,0]);
   assert.deepEqual(sample(24),[0,0,0]);assert.deepEqual(sample(0),sample(24));
   assert.deepEqual(sample(-1.5),sample(22.5));
   assert.deepEqual(sample(6.5),sample(30.5));
   assert.deepEqual(orbitRead7(tr,fit,i,7,0),[0,0,0]);
   assert.deepEqual(orbitRead7(tr,fit,i,9,.32,0),orbitRead7(tr,fit,i,9,.32,.8,tr.groups[i]));
   moved8+=Math.hypot(...sample(8));moved16+=Math.hypot(...sample(16));
   for(const t of [0,8,16,24]){
    const a=sample(t-.0001),b=sample(t),c=sample(t+.0001);
    assert.ok(Math.hypot(...a.map((v,j)=>v+c[j]-2*b[j]))<.00001);
   }
  }
  assert.ok(moved8>.01&&moved16>.01,key);
 }
});
test('leg transfer stays below neutral, closes at rest and honours disabled stance across clips and moods',()=>{
 const {fit,plan}=model('double');plan.feet=2;
 const combinations=[['life','auto'],['stretch','poised'],['calm','rest'],['alert','curious'],['look','auto']];
 for(const [clip,mood] of combinations){
  const s=orbitSchedule8(plan,32,clip,mood,[[22.8,'right'],[8,'left'],[20.6,'settle']]);
  const tr=orbitTrack8(fit,plan,s,'soft');
  const at=(time,style='balance')=>orbitTransfer8(tr,time,style,1.25);
  assert.equal(at(7,'off'),null);assert.equal(at(0),null);assert.equal(at(24),null);
  assert.equal(orbitTransfer8(tr,4,'brace',0),null);
  for(const style of ['brace','soft','balance']){
   for(let i=1;i<576;i++){
    const v=at(i/24,style);
    assert.ok(v.every(Number.isFinite)&&v[2]<=0&&Math.hypot(...v)<.09);
   }
   for(const t of [.0001,23.9999])assert.ok(Math.hypot(...at(t,style))<.00001);
  }
 }
});
test('skin protection follows branch weight gradients, remains invariant to scale and ignores rigid motion',()=>{
 const {fit}=model('feline');
 function sample(scale,rigid){
  const rest=[],weights=[],owners=[];
  for(let f=0;f<10;f++)for(let k=0;k<3;k++){
   rest.push(scale*(.8+k*.008),scale*(.8+(k===2?.001:0)),0);
   weights.push(1,0,0,0);owners.push(rigid||k===1?1:0,0,0,0);
  }
  return orbitLimits8({...fit,size:[scale,scale,scale]},{rest,weights,owners},fit.nodes.map(()=>[0,0,0]));
 }
 const limits=sample(1,false);
 assert.ok(limits[1].gain<.95&&limits[1].gain>=.68);
 assert.deepEqual(limits,sample(12,false));
 assert.ok(sample(1,true).every(q=>q.gain===1));
});
test('a retimed performance is deterministic for out-of-order seeks and independent of speed',()=>{
 const {fit,plan}=model('folded');
 const d=orbitSchedule8(plan,14,'alert','poised',JSON.stringify(controls));
 const a=orbitTrack8(fit,plan,d,'quick'),b=orbitTrack8(fit,plan,JSON.parse(JSON.stringify(d)),'quick');
 for(const t of [18.75,2,23,7,18.75,3,0,10,5])for(let i=1;i<fit.nodes.length;i++){
  assert.deepEqual(orbitRead7(a,fit,i,t,.4),orbitRead7(b,fit,i,t,.4));
 }
});
