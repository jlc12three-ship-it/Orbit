'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {orbitAtlasPoint}=require('../scripts/rig-atlas.cjs');
const {orbitAtlasNodes,orbitAtlasWeights}=require('../scripts/rig-atlas-motion.cjs');
const {orbitMulti6,orbitMultiSkin6}=require('../scripts/rig-multi6.cjs');

// Use a tilted, translated frame. Include a grounded tail between the hind
// feet. It must remain still without becoming a ninth leg.
function model(key='crawler'){
 const crawler=key==='crawler';
 const atlas={key,nodes:orbitAtlasNodes(key),axes:[[0,0,1],[1,0,0],[0,1,0]],origin:[3,-5,10],
  size:crawler?[19,36,14]:[50,57,37],shelf:crawler?0:.05984};
 const tips=crawler?
  [[.224,.20],[.14,.345],[.148,.47],[.15,.612],[.773,.20],[.857,.345],[.85,.47],[.847,.612]]:
  [[.15,.292],[.149,.534],[.161,.676],[.226,.875],[.815,.262],[.826,.57],[.838,.691],[.764,.891]];
 const shafts=crawler?Array.from({length:8},(_,i)=>[i<4?.213:.784,.245+i%4*.127]):
  [[.179,.30],[.173,.523],[.178,.663],[.236,.855],[.787,.279],[.804,.558],[.817,.669],[.752,.866]];
 const points=[[.5,.8,atlas.shelf],[.5,.4,.57]];
 for(let j=0;j<8;j++)for(const sign of [-1,1])for(const side of [-1,1]){
  points.push([tips[j][0]+sign*(crawler?.040:.025),tips[j][1]+side*.017,atlas.shelf+(crawler?0:.008)]);
  points.push([shafts[j][0]+sign*(crawler?.046:.014),shafts[j][1]+side*.021,crawler?.112:.095]);
 }
 const rest=Float32Array.from(points.flatMap(p=>orbitAtlasPoint(atlas,p)));
 return {atlas,rest,rigidOwners:new Int8Array(points.length).fill(-1)};
}

for(const key of ['crawler','pincers']){
 test(key+' chains are serializable, independent and ordered parent first',()=>{
  const {atlas,rest}=model(key),old=atlas.nodes;
  const fit=Function('return ('+orbitMulti6.toString()+')')();
  assert.equal(fit(atlas,rest),atlas);
  assert.equal(atlas.lower.legs.length,8);
  assert.equal(atlas.nodes.length,key==='crawler'?37:40);
  if(key==='crawler')assert.deepEqual(atlas.lower.originalNodes,old);
  const labels=new Set(atlas.nodes.map(n=>n.label));
  assert.equal(labels.size,atlas.nodes.length);
  for(const {hip,knee,ankle,foot} of atlas.lower.legs){
   const chain=[hip,knee,ankle,foot];
   assert.deepEqual(chain.map(i=>atlas.nodes[i].parent),[0,hip,knee,ankle]);
   assert.equal(atlas.nodes[foot].pivot[2],atlas.shelf);
  }
  const before=JSON.stringify(atlas);
  fit(atlas,rest);
  assert.equal(JSON.stringify(atlas),before);
 });
 test(key+' uses normalized weights and protects every contact',()=>{
  const input=model(key),{atlas,rest,rigidOwners}=input,skin=orbitAtlasWeights(input);
  orbitMulti6(atlas,rest);
  const {ground,legs}=atlas.lower;
  rigidOwners[0]=0;
  const fn=Function('return ('+orbitMultiSkin6.toString()+')')();
  const {owners,weights}=fn(input,skin);
  assert.equal(owners[0],ground);
  for(let i=0;i<weights.length;i+=4){
   assert.ok(Math.abs(weights.slice(i,i+4).reduce((a,b)=>a+b)-1)<1e-6);
   assert.ok(owners.slice(i,i+4).every(k=>k<atlas.nodes.length));
  }
  for(let j=0;j<8;j++){
   const start=4*(2+8*j);
   assert.equal(owners[start],legs[j].foot);
   assert.ok(weights[start]>.6);
   for(let k=start;k<start+4;k++)if(weights[k]>0)
    assert.ok([ground,legs[j].foot,legs[j].ankle].includes(owners[k]));
  }
 });
 test(key+' abstains without all eight rising shanks and feet',()=>{
  const {atlas,rest}=model(key),before=structuredClone(atlas);
  orbitMulti6(atlas,rest.slice(0,-24));
  assert.deepEqual(atlas,before);
  orbitMulti6(atlas,new Float32Array(900));
  assert.deepEqual(atlas,before);
 });
}

