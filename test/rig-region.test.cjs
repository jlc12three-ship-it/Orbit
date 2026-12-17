'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {orbitRegionNodes:nodes,orbitRegionWeights:skin}=require('../scripts/rig-region.cjs');
const {orbitPrintSignature:signature,orbitFindPrint:fit}=require('../scripts/rig-atlas.cjs');
const {orbitStance:stance,orbitShelfNormal:normal}=require('../scripts/rig-stance.cjs');
const entries=require('../scripts/rig-regions.json');
const previous=require('../scripts/rig-atlas-data.json');
const coords={origin:[0,0,0],axes:[[1,0,0],[0,1,0],[0,0,1]],size:[1,1,1],shelf:.05};
function fixture(){
 const pts=[];
 for(let i=0;i<141;i++){
  const a=i*Math.PI*2/141;
  const ring=(x,y,z,r)=>pts.push(x+r*Math.cos(a),y+r*Math.sin(a),z);
  for(const h of [0,.06])ring(0,0,h,.36);
  for(const h of [.15,.27,.38])for(const side of [-1,1])ring(side*.09,0,h,.042);
  for(const h of [.533,.695,.79,.90,1])ring(0,0,h,h===1?.025:.073);
 }
 return Float32Array.from(pts);
}
function check(data,N){
 const {owners,weights}=data;
 for(let i=0;i<weights.length;i+=4){
  let sum=0;
  for(let k=i;k<i+4;k++){
   assert.ok(Number.isFinite(weights[k])&&weights[k]>=-1e-7&&weights[k]<=1.0000001);
   assert.ok(owners[k]<N);sum+=weights[k];
  }
  assert.ok(Math.abs(sum-1)<1e-6);
 }
}
function run(atlas,rest){
 const rigidOwners=new Int8Array(rest.length/3).fill(-1);
 rigidOwners[0]=1;
 return skin({rest,rigidOwners,atlas});
}
test('separate seven-entry library never replaces any previous catalogue match',()=>{
 const all=previous.concat(entries);
 assert.equal(entries.length,7);
 for(const row of all){
  const desc={...signature(fixture(),[0,0,1]),vec:row.vector};
  assert.equal(fit(desc,all).key,row.key);
 }
 assert.equal(nodes('unknown'),null);
});
test('regional guides are directed trees and weights form a partition',()=>{
 for(const {key} of entries){
  const atlas={...coords,key,nodes:nodes(key)};
  assert.ok(atlas.nodes.length<=26);
  assert.equal(new Set(atlas.nodes.map(n=>n.label)).size,atlas.nodes.length);
  for(const [i,b] of atlas.nodes.entries()){
   assert.ok(!i?b.parent===-1:b.parent>=0&&b.parent<i);
   assert.ok(b.pivot.every(x=>Number.isFinite(x)));
  }
  const data=run(atlas,Float32Array.from([0,0,0, .7,.55,.03,...Array.from({length:12000},(_,i)=>(i*439%12007)/12007)]));
  check(data,atlas.nodes.length);
  assert.equal(data.weights[0],1);assert.equal(data.owners[0],1);
  assert.equal(data.weights[4],1);assert.equal(data.owners[4],0);
 }
});
test('stance fitting detects paired legs on a disc without examples and survives a change of up axis',()=>{
 const source=fixture();
 for(const up of [[0,0,1],[1,0,0]]){
  const p=source.slice();
  if(up[0])for(let i=0;i<p.length;i+=3)[p[i],p[i+2]]=[p[i+2],-p[i]];
  const a=stance(p,signature(p,up));
  assert.ok(a?.procedural);
  assert.equal(a.nodes.length,12);check(run(a,p),12);
  assert.equal(a.nodes[6].parent,0);assert.equal(a.nodes[11].parent,10);
 }
});
test('a thin, featureless plate cannot acquire a biped skeleton',()=>{
 const p=fixture().map((v,i)=>i%3===2?Math.min(v,.06):v);
 assert.equal(stance(p,signature(p,[0,0,1])),null);
 assert.equal(normal(new Float32Array(54)),null);
});
test('both wings fade into the trunk at the midline and their influence remains continuous',()=>{
 const key='companions',atlas={...coords,key,nodes:nodes(key)};
 const m=run(atlas,[0,0,0, .605,.46799,.581, .605,.46801,.581]);
 function vector(i){
  const weights=new Float64Array(11);
  for(let j=i*4;j<i*4+4;j++)weights[m.owners[j]]+=m.weights[j];
  return weights;
 }
 const a=vector(1),b=vector(2);
 assert.ok(a.every((v,i)=>Math.abs(v-b[i])<.0001));
});
test('coils share a continuous centreline and the plinth stays still',()=>{
 const key='curl',atlas={...coords,key,nodes:nodes(key)};
 const m=run(atlas,[0,0,0,.5,.45,.467,.63,.60,.70,.55,.99,.89]);
 assert.equal(m.owners[4],0);assert.equal(m.weights[4],1);
 assert.ok(m.owners[12]>=12);
 check(m,14);
});
