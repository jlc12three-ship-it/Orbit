'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {orbitRegionNodes}=require('../scripts/rig-region.cjs');
const {orbitAtlasNodes}=require('../scripts/rig-atlas-motion.cjs');
const {orbitMeasure7,orbitTransfer7,orbitGesture7,orbitFilter7,orbitTrack7,orbitRead7}=require('../scripts/rig-natural7.cjs');
const xyz=[[1,0,0],[0,1,0],[0,0,1]];
const make=(key,scale=1)=>({key,axes:xyz,origin:[0,0,0],size:[scale,scale,scale],nodes:orbitRegionNodes(key)||orbitAtlasNodes(key)});
const len=a=>Math.hypot(...a), diff=(a,b)=>len(a.map((v,i)=>v-b[i]));
test('pose roles select distinct anatomy families without model identifiers',()=>{
 for(const [key,kind] of Object.entries({curl:'coil',folded:'wing',companions:'pair',twins:'dual',mantle:'radial',feline:'cat',pincers:'scorpion',crawler:'upright'})){
  const f=make(key);
  assert.equal(orbitMeasure7(f).kind,kind,key);
  assert.deepEqual(orbitMeasure7(f).info,orbitMeasure7(make(key,83)).info,key);
 }
});
test('neck motion uses physical rise, not just segment length or model names',()=>{
 const f=make('feline');
 const node=f.nodes.find(n=>n.label==='Neck'),head=f.nodes.find(n=>n.label==='Head');
 node.pivot=[.5,.5,.5];head.pivot=[.5,.5,.8];
 const foot=f.nodes.push({label:'Pad',parent:0,pivot:[.2,.2,.01],spin:[0,0,0]})-1;
 f.lower={legs:Array.from({length:4},()=>({hip:0,knee:1,ankle:foot}))};
 const p=orbitMeasure7(f);assert.equal(p.kind,'high');
 head.pivot=[.5,.8,.5];const q=orbitMeasure7(f);
 assert.equal(q.kind,'quad');assert.equal(p.info.traits.reach,q.info.traits.reach);
 assert.ok(p.traits.neckRise>q.traits.neckRise);
 f.size[1]=3.7;assert.equal(orbitMeasure7(f).kind,'low');
});
test('timing responds to area distribution and vertex units without relying on density',()=>{
 const f=make('feline');
 function triangle(z,scale=1){
  f.size=[scale,scale,scale];
  return orbitMeasure7(f,{rest:[0,0,z,.8,0,z,0,.5,z].map(q=>q*scale),owners:new Uint8Array(12).fill(3),weights:Array.from({length:12},(_,i)=>i%4===0?1:0)});
 }
 const top=triangle(.8),base=triangle(.27),same=triangle(.8,45);
 assert.equal(top.info.traits.stature,.8);assert.deepEqual(top.info,same.info);
 assert.notEqual(top.time,base.time);
});
test('filter smooths a wrapped motion, preserves absolute rest and never mixes axes',()=>{
 const x=new Float32Array(96*3);x[3*95]=100;orbitFilter7(x,6);
 assert.equal(x[0],0);assert.ok(x[3]!==0);
 for(let j=0;j<x.length;j++)if(j%3!==0)assert.equal(x[j],0);
 assert.equal(orbitGesture7(-.1,.2,1,1),orbitGesture7(7.9,.2,1,1));
});
test('every temperament loops, is seekable, retains follow controls and gives a distinct gesture',()=>{
 for(const key of ['folded','mantle','feline','double','curl']){
  const fit=make(key),plan=orbitMeasure7(fit);
  const record=new Set();
  for(const mode of ['auto','rest','curious','poised']){
   const track=orbitTrack7(fit,plan,'life',mode,'natural');
   const seq=[];
   for(let i=0;i<fit.nodes.length;i++){
    const at=t=>orbitRead7(track,fit,i,t,.32);
    assert.deepEqual(at(0),[0,0,0]);assert.deepEqual(at(8),[0,0,0]);
    assert.deepEqual(at(-2.5),at(5.5));
    const t=2.61,sample=at(t);at(5.12);assert.deepEqual(sample,at(t));
    assert.ok(sample.every(Number.isFinite));
    assert.deepEqual(orbitRead7(track,fit,i,t,0),[0,0,0]);
    if(track.groups[i])assert.deepEqual(orbitRead7(track,fit,i,t,.32,0),orbitRead7(track,fit,i,t,.32,.8,track.groups[i]));
    const v=at(.0001).map((x,j)=>x+at(7.9999)[j]);
    assert.ok(len(v)<.00001);
    seq.push(sample);
   }
   record.add(JSON.stringify(seq));
  }
  assert.equal(record.size,4,key);
 }
});
test('transfer matches at both sides of the seam for every supported performance and stance',()=>{
 const p=orbitMeasure7(make('double'));p.feet=2;
 for(const style of ['off','balance','soft','brace'])
 for(const clip of ['life','alert','look','calm','stretch'])
 for(const mode of ['auto','rest','poised','curious']){
  const sample=t=>orbitTransfer7(p,t,style,clip,mode,1);
  assert.equal(sample(8),null);
  if(style==='off'){assert.equal(sample(2.4),null);continue;}
  assert.ok(len(sample(.0001))<1e-9&&len(sample(7.9999))<1e-9);
  assert.ok(diff(sample(2.8),sample(10.8))<1e-9);
 }
});
test('local motion is covariant under a rotated coordinate frame',()=>{
 const x=make('curl'),y=make('curl');y.axes=[[0,1,0],[-1,0,0],[0,0,1]];
 const a=orbitTrack7(x,orbitMeasure7(x),'look'),b=orbitTrack7(y,orbitMeasure7(y),'look');
 for(let i=0;i<x.nodes.length;i++){
  const p=orbitRead7(a,x,i,2.38,.32),q=orbitRead7(b,y,i,2.38,.32);
  assert.ok(diff(q,[-p[1],p[0],p[2]])<1e-7);
 }
});
