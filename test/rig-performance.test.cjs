'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {orbitMotionAngles:sample}=require('../scripts/rig-performance.cjs');
const {orbitAtlasNodes:oldNodes,orbitAtlasWeights}=require('../scripts/rig-atlas-motion.cjs');
const {orbitRegionNodes:newNodes}=require('../scripts/rig-region.cjs');
const axes=[[1,0,0],[0,1,0],[0,0,1]];
const fit=key=>({key,axes,nodes:oldNodes(key)||newNodes(key)});
const clips=['life','stretch','look','calm'];
const length=r=>Math.hypot(...r);
const all=['companions','feline','double','saddle','curl','reach','thorn','young','folded','twins','pincers','cloak','mantle','shield','staff','hair'];
test('All four clips are periodic and continuous across the 8 s cut. Supports and rigid handles have no independent motion.',()=>{
 for(const key of all){
  const f=fit(key);
  for(const clip of clips)f.nodes.forEach((node,i)=>{
   const at=t=>sample(i,t,.32,f,clip);
   assert.deepEqual(at(0),[0,0,0]);assert.deepEqual(at(8),at(0));
   assert.ok(length(at(.001))<1e-5&&length(at(7.999))<1e-5);
   assert.deepEqual(sample(i,3.55,0,f,clip),[0,0,0]);
   for(let j=0;j<193;j++){
    const t=j/24,a=at(t),b=at(t+8);
    assert.ok(a.every((v,k)=>Number.isFinite(v)&&Math.abs(v-b[k])<1e-9));
    if(node.parent<0||!node.spin.some(Boolean))assert.equal(length(a),0);
   }
  });
 }
});
test('Independent motion for paired heads, ears, wings and companion',()=>{
 const local=(f,label,t,clip)=>length(sample(f.nodes.findIndex(n=>n.label===label),t,.32,f,clip));
 const pair=fit('double'),cat=fit('feline'),w=fit('companions');
 assert.ok(local(pair,'Head A',1.55)>local(pair,'Head B',1.55)*3);
 assert.ok(local(pair,'Head B',3.15)>local(pair,'Head A',3.15)*3);
 assert.ok(local(cat,'Ear A',.82)>local(cat,'Ear B',.82)*3);
 assert.ok(local(w,'Wolf head',1.5)<local(w,'Head',1.5)*.4);
 assert.ok(local(w,'Wing B',3.8,'stretch')>local(w,'Wing B',3.8,'look')*2);
 assert.ok(local(cat,'Head',1.55,'look')>local(cat,'Head',1.55,'life'));
 assert.ok(local(cat,'Head',1.55,'calm')<local(cat,'Head',1.55,'life')*.5);
});
test('Pose deltas follow the rotated import frame',()=>{
 const f=fit('feline'),p=sample(3,2,.32,f);
 f.axes=[[0,0,1],[1,0,0],[0,1,0]];
 assert.deepEqual(sample(3,2,.32,f),[p[1],p[2],p[0]]);
});
test('Slender wing triangles use continuous influence at welded copies. Old mode is unchanged.',()=>{
 const f={...fit('folded'),size:[1,1,1],origin:[0,0,0]};
 const v=[.55,.48,.62,.68,.48001,.62,.81,.48,.62,.68,.48001,.62,.45,.56,.55,.56,.39,.68];
 const input={rest:new Float32Array(v),atlas:f,rigidOwners:new Int32Array(6).fill(-1)};
 const before=orbitAtlasWeights(input);
 f.refineThin=true;
 const after=orbitAtlasWeights(input);
 const row=(result,i)=>Array.from({length:f.nodes.length},(_,k)=>[0,1,2,3].reduce((a,j)=>a+(result.owners[i*4+j]===k?result.weights[i*4+j]:0),0));
 assert.deepEqual(row(after,1),row(after,3));
 assert.notDeepEqual(row(after,1),row(before,1));
 assert.ok(row(after,1).every((v,k)=>Math.abs(v-(row(after,0)[k]+row(after,2)[k])*.5)<1e-5));
 f.refineThin=false;assert.deepEqual(before,orbitAtlasWeights(input));
});
