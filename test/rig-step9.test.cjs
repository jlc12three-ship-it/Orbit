'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {orbitPlanStep9,orbitSampleStep9}=require('../scripts/rig-step9.cjs');
// Four independent soles with a small weight-painted toe patch. All
// geometry is synthetic. No benchmark files are needed for these checks.
function fixture({base=0,count=4,seam=false,merged=false,scale=1,rotate=false,bad=false}={}){
 const map=([x,y,z])=>rotate?[-y,x,z]:[x,y,z];
 const world=v=>map(v).map((a,i)=>a*scale+[.1,-.1,.2][i]);
 const axes=[[1,0,0],[0,1,0],[0,0,1]].map(map),origin=world([0,0,0]);
 const points=[world([.5,.5,.5]),world([.5,.5,0])],legs=[],rest=[],owners=[],weights=[];
 function corner(p,bone){
  rest.push(...world(p));owners.push(bone,0,0,0);weights.push(1,0,0,0);
 }
 for(let i=0;i<count;i++){
  const x=i%2?.72:.28,y=i>=2?.74:.26;
  const k=points.length;
  points.push(...[[x,y,.53],[x,y+.095,.29],[x,y,.08],[x,y,.033],[x,y+.05,.019],[x,y-.045,.014]].map(world));
  const leg={hip:k,knee:k+1,ankle:k+2,foot:k+3,toe:k+4,heel:k+5,pole:[0,1,0]};
  legs.push(leg);
  if(bad&&i===0)continue;
  for(let v=0;v<5;v++){
   for(const [dx,dy] of [[-.012,.029],[.014,.030],[.012,.071]])corner([x+dx,y+dy,0],leg.toe);
   for(const [dx,dy] of [[-.012,-.04],[.014,-.01],[.012,-.05]])corner([x+dx,y+dy,0],leg.foot);
  }
  if(seam){
   corner([x,y,.10],leg.ankle);corner([x+.0004,y,.10],1);corner([x,y+.001,.10],leg.ankle);
  }
  if(merged){
   corner([x,y+.05,.014],leg.toe);corner([x+.0005,y+.05,.014],1);corner([x,y+.051,.014],leg.toe);
  }
 }
 const fit={origin,axes,size:[scale,scale,scale],lower:{floor:base,legs,start:1,ground:1,scale:.5},key:'animal'};
 return {fit,binding:{rest,weights,owners},points};
}
function plan(options){
 const {fit,binding,points}=fixture(options);
 return orbitPlanStep9(fit,binding,points);
}
test('soled quadruped moves one leg while anchored plates, two-foot stances and ambiguous patches stay down',()=>{
 const p=plan({});
 assert.equal(p.enabled,true);assert.equal(p.mode,'step');
 assert.equal(p.events.length,2);assert.equal(p.events[0].leg,2);
 for(const o of [{count:2},{bad:true},{base:.05},{merged:true}]){
  const q=plan(o);assert.equal(q.mode,'balance');assert.equal(q.events.length,0);
  assert.equal(orbitSampleStep9(q,5.5,1),null);
 }
 assert.equal(orbitPlanStep9(null).enabled,false);
});
test('an ankle weight discontinuity keeps the heel down and alternates isolated toe arcs',()=>{
 const p=plan({seam:true});assert.equal(p.mode,'toe');
 const first=orbitSampleStep9(p,5.5,1),last=orbitSampleStep9(p,15.5,1);
 assert.equal(first.leg,2);assert.equal(last.leg,3);
 assert.equal(first.travel,0);assert.ok(first.angle>0&&first.angle<.14);
 assert.equal(orbitSampleStep9(p,9,1),null);
});
test('rotation, translation and units preserve support selection and arc scale',()=>{
 for(const seam of [false,true]){
  const a=plan({seam}),b=plan({seam,rotate:true,scale:43});
  assert.equal(a.mode,b.mode);
  a.events.forEach((e,i)=>{
   assert.equal(e.leg,b.events[i].leg);
   for(const prop of ['lift','angle','advance'])assert.ok(Math.abs(e[prop]-b.events[i][prop])<1e-10);
  });
 }
});
test('unload before lift, delay travel, hold the full landing and reset before the seam',()=>{
 const p=plan({}),at=t=>orbitSampleStep9(p,t,1);
 assert.equal(at(0),null);assert.equal(at(24),null);
 assert.ok(at(4.5).side>0);assert.equal(at(4.5).rise,0);assert.equal(at(4.5).travel,0);
 assert.ok(at(4.85).rise>0);assert.equal(at(4.85).travel,0);
 assert.ok(at(5.5).travel>0&&at(5.5).rise>0);
 const landed=at(6.25);assert.ok(landed.travel>0);assert.equal(landed.rise,0);
 for(let i=150;i<=354;i++){
  assert.equal(at(i/24).travel,landed.travel);assert.equal(at(i/24).rise,0);
 }
 assert.equal(at(16.25).travel,0);assert.equal(at(16.25).rise,0);
 assert.deepEqual(at(-8.5),at(15.5));assert.deepEqual(at(5.5),at(29.5));
 assert.equal(orbitSampleStep9(p,5.5,0),null);assert.equal(orbitSampleStep9(p,NaN,1),null);
 assert.equal(orbitSampleStep9(p,5.5,10).rise,at(5.5).rise);
 assert.equal(orbitSampleStep9(p,5.5,.5).rise,at(5.5).rise*.5);
});
test('contact and lift phases meet with continuous velocity',()=>{
 for(const p of [plan({}),plan({seam:true})]){
  for(const e of p.events)for(const t of [e.start,e.peak,e.end]){
   const sample=x=>orbitSampleStep9(p,x,1);
   for(const key of ['rise','angle','travel','side','brace']){
    const left=sample(t-.00001)[key],right=sample(t+.00001)[key];
    assert.ok(Math.abs(left+right-2*sample(t)[key])<1e-8,key);
   }
  }
 }
});
