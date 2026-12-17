'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const lib=require('../scripts/rig-secondary.cjs');
const {orbitDetailAngles:sample,orbitDetailGroup:group,orbitBaseAngles:base}=lib;
const {orbitAtlasNodes}=require('../scripts/rig-atlas-motion.cjs');const {orbitMotionAngles}=require('../scripts/rig-performance.cjs');
const {orbitRegionNodes}=require('../scripts/rig-region.cjs');
const {orbitTrimNodes}=require('../scripts/rig-trim.cjs');
const make=(key,axes=[[1,0,0],[0,1,0],[0,0,1]])=>orbitTrimNodes({key,axes,nodes:orbitAtlasNodes(key)||orbitRegionNodes(key)});
const dist=(x,y)=>Math.hypot(...x.map((v,i)=>v-y[i]));
const keys=['folded','young','hair','cloak','staff','shield','twins','mantle','pincers','crawler','reach','thorn','double','feline','saddle','companions','curl'];
test('A5 bypass preserves every A4 target, adds no independent trim rotation and does not displace supports',()=>{
 for(const key of keys){
  const f=make(key);
  for(const clip of ['life','look','stretch','calm'])for(const t of [0,.82,1.5,3.9,5.3,7.1,8])f.nodes.forEach((n,i)=>{
   const a=sample(i,t,.32,f,clip,0);
   assert.deepEqual(a,n.trim?[0,0,0]:orbitMotionAngles(i,t,.32,f,clip));
   assert.deepEqual(sample(i,t,0,f,clip),[0,0,0]);
  });
  assert.deepEqual(sample(0,1.2,.32,f,'alert'),[0,0,0]);
 }
});
test('Clock-independent periodic playback, including deterministic backward scrubs and smooth endpoint velocity',()=>{
 for(const key of ['saddle','folded','hair','cloak','curl','companions']){
  const f=make(key);
  for(const clip of ['life','look','alert','stretch','calm']){
   const at=t=>f.nodes.map((_,i)=>sample(i,t,.32,f,clip));
   const ref=at(2.149);
   for(const t of [7.91,.72,6.8,.01,-.3])assert.ok(at(t).flat().every(Number.isFinite));
   assert.deepEqual(at(2.149),ref);
   assert.ok(at(10.149).every((p,i)=>dist(p,ref[i])<1e-8));
   assert.deepEqual(at(8),at(0));
   assert.ok(Math.max(...at(7.999).flat().map(Math.abs),...at(.001).flat().map(Math.abs))<.0003);
  }
 }
});
test('Masking one region restores its authored target and leaves every other local channel intact',()=>{
 const f=make('companions');
 const delta=[];
 f.nodes.forEach((n,i)=>{
  const a=sample(i,3.35,.32,f),b=sample(i,3.35,.32,f,'life',.8,'natural','Wings');
  if(group(n)==='Wings'){
   assert.deepEqual(b,base(i,3.35,.32,f,'life'));
   delta.push(dist(a,b));
  }else assert.deepEqual(a,b);
 });
 assert.ok(Math.max(...delta)>.1);
 assert.equal(group({label:'Rear turn',parent:0,spin:[1,0,0]}),'Tail');
});
test('Hair follows a moving skull. No skull rotation leaves the trim stationary even when the driver clock advances',()=>{
 const f=make('hair'),j=f.trim.start;
 assert.ok(Math.max(...[.62,.94,1.3,2.1].map(t=>Math.hypot(...sample(j,t,.32,f))))>1);
 const still=make('hair');
 still.nodes[2].spin=[0,0,0];
 for(let i=0;i<193;i++)assert.deepEqual(sample(j,i/24,.32,still),[0,0,0]);
});
test('Baked dynamics follow import axes and response time, while changing the slider never rebuilds the whole table',()=>{
 const f=make('companions'),alt=make('companions',[[0,1,0],[0,0,1],[1,0,0]]);
 const a=sample(4,3.1,.32,f),c=sample.cache.get(f);
 const b=sample(4,3.1,.32,alt);
 assert.ok(dist(b,[a[2],a[0],a[1]])<1e-6);
 sample(4,3.1,.32,f,'life',1.2);
 assert.equal(sample.cache.get(f),c);
 const soft=sample(4,3.1,.32,f,'life',.8,'soft'),quick=sample(4,3.1,.32,f,'life',.8,'quick');
 assert.ok(dist(soft,quick)>.01);
});
test('Standalone renderer has no dependency on module scope',()=>{
 const f=make('feline'),source=[orbitMotionAngles,...Object.values(lib)].map(fn=>fn.toString()).join('\n');
 const step=vm.runInNewContext(source+'\norbitDetailAngles');
 assert.ok(dist(step(4,.95,.32,f,'alert'),sample(4,.95,.32,f,'alert'))<1e-9);
});
