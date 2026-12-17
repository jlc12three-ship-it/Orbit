'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {orbitBiped6,orbitBipedSkin6}=require('../scripts/rig-biped6.cjs');
const {orbitRegionNodes,orbitRegionWeights}=require('../scripts/rig-region.cjs');

// The worker and standalone viewer receive source strings, without a closure.
const fitLegs=Function('return ('+orbitBiped6.toString()+')')();
const bindLegs=Function('return ('+orbitBipedSkin6.toString()+')')();
function fixture(key='reach',rotate=false){
 const axes=rotate?[[0,0,1],[1,0,0],[0,1,0]]:[[1,0,0],[0,1,0],[0,0,1]];
 const origin=rotate?[13,17,-42]:[0,0,0],scale=rotate?35:1;
 const size=[.81*scale,.64*scale,scale],stance=key==='stance',shelf=stance?.064:0;
 const nodes=orbitRegionNodes(stance?'reach':key);
 if(stance){
  nodes.length=6;
  for(const side of [' A',' B'])for(const part of ['Hip','Knee','Ankle']){
   const pivot=[.5,.4,.2];
   nodes.push({label:part+side,parent:0,pivot,centre:pivot});
  }
 }
 if(stance)nodes[0].pivot[2]=.454;
 const atlas={key,nodes,origin,size,axes,shelf};
 const world=p=>origin.map((q,i)=>q+axes.reduce((s,a,j)=>s+a[i]*p[j]*size[j],0));
 const points=[];
 for(const sign of [-1,1]){
  for(let k=0;k<60;k++){
   const angle=k*.1+.012,x=.5+sign*.188,y=.42;
   points.push([x+.057*Math.cos(angle),y+.087+.15*Math.sin(angle),shelf+.028]);
   for(const z of [shelf+.071,stance?.344:(nodes[0].pivot[2]+shelf+.061)*.5,stance?.50:nodes[0].pivot[2]-.029])points.push([x+.055*Math.cos(angle),y+.066*Math.sin(angle),z]);
  }
 }
 const rest=new Float32Array(points.flatMap(world));
 return {rest,atlas,world};
}
function sumFor(skin,i,id){
 let q=0;
 for(let k=i*4;k<i*4+4;k++)if(skin.owners[k]===id)q+=skin.weights[k];
 return q;
}
test('A6 feet follow occupied sections and preserve existing stance slots',()=>{
 for(const key of ['reach','stance','thorn','double']){
  const {atlas,rest}=fixture(key),original=structuredClone(atlas);
  fitLegs(atlas,rest);
  const {nodes,lower:{legs,ground,start,floor}}=atlas;
  assert.equal(legs.length,2);
  assert.equal(nodes[ground].pivot[2],floor);
  assert.equal(start,original.nodes.length);
  assert.equal(nodes.length,start+(key==='stance'?7:13));
  assert.deepEqual(nodes.slice(0,key==='stance'?6:start),original.nodes.slice(0,key==='stance'?6:start));
  if(key==='stance')assert.deepEqual(legs.map(l=>l.hip),[6,9]);
  assert.equal(new Set(nodes.map(n=>n.label)).size,nodes.length);
  for(const l of legs){
   for(const [child,parent] of [['knee','hip'],['ankle','knee'],['foot','ankle'],['toe','foot'],['heel','foot']]){
    assert.equal(nodes[l[child]].parent,l[parent]);
   }
   assert.equal(nodes[l.hip].parent,0);
   assert.ok(nodes[l.toe].pivot[1]>nodes[l.heel].pivot[1]+.15);
   assert.ok(l.pole[1]>.9);
  }
  const once=structuredClone(atlas);fitLegs(atlas,rest);assert.deepEqual(atlas,once);
 }
});
test('Fit is unchanged by atlas orientation, scale and translation',()=>{
 const a=fixture(),b=fixture('reach',true);
 fitLegs(a.atlas,a.rest);fitLegs(b.atlas,b.rest);
 for(const [i,node] of a.atlas.nodes.entries()){
  const other=b.atlas.nodes[i];
  for(let j=0;j<3;j++)assert.ok(Math.abs(node.pivot[j]-other.pivot[j])<1e-5);
 }
});
test('Pedestal, heel, ball, toe and rigid parts stay planted, with four normalized weights',()=>{
 const {atlas,rest,world}=fixture('stance',true);
 fitLegs(atlas,rest);
 const {nodes,lower:{floor,ground,legs:[l]}}=atlas;
 const points=[[.1,.9,floor],[.5,.5,floor+.004],...['heel','toe','foot'].map(k=>nodes[l[k]].pivot),
  [.3,.44,.32],[.31,.45,.75],[.45,.41,.432]];
 for(let i=0;i<5000;i++)points.push([(i*31%233)/233,(i*53%277)/277,(i*173%331)/331]);
 const input={atlas,rest:new Float32Array(points.flatMap(world)),rigidOwners:new Int16Array(points.length).fill(-1)};
 input.rigidOwners[1]=0;input.rigidOwners[5]=3;
 const before=orbitRegionWeights(input),after=bindLegs(input,structuredClone(before));
 for(const [v,id] of [ground,ground,l.heel,l.toe,l.foot,3].entries())assert.ok(sumFor(after,v,id)>.95);
 for(let i=0;i<points.length;i++){
  const k=i*4;
  let s=0;
  for(let j=k;j<k+4;j++){
   s+=after.weights[j];
   assert.ok(after.weights[j]>=0&&after.weights[j]<=after.weights[k]);
   assert.ok(after.owners[j]<nodes.length);
  }
  assert.ok(Math.abs(s-1)<2e-7);
  for(let id=1;id<6;id++)assert.equal(sumFor(after,i,id),sumFor(before,i,id));
 }
});
test('Unrelated, incomplete or ambiguous scans leave the original controls intact',()=>{
 for(const key of ['reach','feline','stance']){
  const {atlas,rest}=fixture(key),before=structuredClone(atlas);
  fitLegs(atlas,key==='feline'?rest:rest.slice(0,rest.length/2));
  assert.deepEqual(atlas,before);
  const old={};assert.equal(bindLegs({atlas,rest},old),old);
 }
});
