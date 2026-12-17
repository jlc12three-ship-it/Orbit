'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {orbitPrintSignature:describe,orbitFindPrint:find,orbitAtlasPoint:point}=require('../scripts/rig-atlas.cjs');
const {orbitAtlasNodes:nodes,orbitAtlasWeights:skin,orbitAtlasAngles:angles}=require('../scripts/rig-atlas-motion.cjs');
const rows=require('../scripts/rig-atlas-data.json');
const up=[0,0,1];
const shape=[0,-1,0, 5,0,.2, 1.4,1,4, 0,-1,0, 1.4,1,4, -.5,3,.3, -.5,3,.3, 1.4,1,4, 5,0,.2];
const initial=describe(shape,up);
const ref={key:'asymmetric',vector:initial.vec,radius:.03};
test('transfer of a landmark under translation, scale, azimuth, and change in file-up axis',()=>{
 const original=point(find(initial,[ref]),[.1,.2,.3]);
 for(const [rotate,axis] of [[([x,y,z])=>[-y,x,z],up],[([x,y,z])=>[x,-z,y],[0,-1,0]]]){
  const transform=v=>rotate(v).map((q,i)=>8*q+i*14-6);
  const target=Array.from({length:shape.length/3},(_,i)=>transform(shape.slice(3*i,3*i+3))).flat();
  const fit=find(describe(target,axis),[ref]);
  const actual=point(fit,[.1,.2,.3]);
  assert.ok(Math.max(...transform(original).map((q,i)=>Math.abs(q-actual[i])))<1e-8);
 }
});
test('flat, malformed, distant and ambiguous shapes abstain',()=>{
 assert.equal(describe([],up),null);
 assert.equal(describe(shape,[0,0,0]),null);
 assert.equal(describe(shape.map(()=>1),up),null);
 assert.equal(find(initial,rows),null);
 const q=shape.slice();q[0]+=.08;
 const close=describe(q,up);
 assert.ok(find(close,[ref]));
 assert.equal(find(initial,[ref,{...ref,key:'identical'}]),null);
 assert.equal(find(close,[ref,{...ref,key:'rival'}]),null);
});
test('catalogue is geometry-only and every record is separable',()=>{
 assert.equal(rows.length,10);
 for(const row of rows){
  assert.deepEqual(Object.keys(row).sort(),['key','radius','vector']);
  assert.equal(row.vector.length,257);
  assert.ok(row.vector.every(Number.isFinite));
  assert.ok(row.radius>0&&row.radius<=.068);
  const sig={...initial,vec:row.vector};
  assert.equal(find(sig,rows)?.key,row.key);
  assert.equal(find(sig,rows.filter(r=>r!==row)),null);
 }
});
const identity={axes:[[1,0,0],[0,1,0],[0,0,1]],origin:[0,0,0],size:[1,1,1]};
const rigs=rows.map(r=>({...identity,key:r.key,nodes:nodes(r.key)})).filter(r=>r.nodes);
test('all ten specialised rigs have a single root, unique names and ordered parents',()=>{
 assert.equal(rigs.length,10);
 for(const fit of rigs){
  assert.equal(new Set(fit.nodes.map(n=>n.label)).size,fit.nodes.length);
  assert.equal(fit.nodes[0].parent,-1);
  assert.ok(fit.nodes.every((n,i)=>!i||n.parent>=0&&n.parent<i));
  assert.deepEqual(angles(0,3,1,fit).map(Math.abs),[0,0,0]);
  assert.ok(fit.nodes.some((_,i)=>angles(i,1,1,fit).some(a=>Math.abs(a)>.1)));
  for(const [i,n] of fit.nodes.entries()){
   assert.ok(n.pivot.every(x=>Number.isFinite(x)&&x>=0&&x<=1));
   assert.ok(n.radius.every(x=>x>0));
   assert.deepEqual(angles(i,0,1,fit),[0,0,0]);
   assert.deepEqual(angles(i,1,0,fit),[0,0,0]);
  }
 }
});
test('skinning sums to one, respects a rigid override and locks the floor',()=>{
 const vertices=[[.5,.5,.6],[.6,.5,0]];
 for(let i=0;i<420;i++)vertices.push([(i*53%433)/433,(i*91%419)/419,(i*32%401)/401]);
 const rest=Float32Array.from(vertices.flat()),rigidOwners=new Int8Array(vertices.length).fill(-1);
 rigidOwners[0]=2;
 for(const atlas of rigs){
  const {weights,owners}=skin({rest,atlas,rigidOwners});
  assert.equal(weights[0],1);assert.equal(owners[0],2);
  assert.equal(weights[4],1);assert.equal(owners[4],0);
  assert.ok(owners.every(i=>i<atlas.nodes.length));
  assert.ok(weights.every(w=>Number.isFinite(w)&&w>=0&&w<=1));
  for(let k=0;k<weights.length;k+=4)assert.ok(Math.abs(weights.slice(k,k+4).reduce((x,y)=>x+y)-1)<1e-6);
  assert.ok(owners.some((j,i)=>i>7&&j>0&&weights[i]>.3));
 }
});
test('twin heads and opposing wings have independent motion',()=>{
 const twins=rigs.find(f=>f.key==='twins'),d=rigs.find(f=>f.key==='young');
 assert.notDeepEqual(angles(2,2,.7,twins),angles(3,2,.7,twins));
 assert.ok(angles(4,2,.7,d)[1]*angles(5,2,.7,d)[1]<0);
});
