'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {orbitTrimNodes,orbitTrimWeights}=require('../scripts/rig-trim.cjs');
const {orbitAtlasNodes,orbitAtlasWeights}=require('../scripts/rig-atlas-motion.cjs');
const cases={
 hair:{parent:2,driver:2,centres:[[.311,.47,.908],[.735,.49,.9],[.53,.491,.99]],fixed:[[.505,.35,.864],[.50,.49,.82],[.5,.53,.76]]},
 cloak:{parent:0,driver:1,centres:[[.363,.576,.245],[.66,.57,.245]],fixed:[[.5,.78,.073],[.25,.16,.24],[.25,.16,.61],[.4,.49,.59]]},
 staff:{parent:4,driver:1,centres:[[.65,.86,.618]],fixed:[[.84,.28,.655],[.54,.5,.611],[.64,.85,.81]]}
};
function fitFixture(key,points,turn=false,lock=-1){
 const axes=turn?[[0,1,0],[0,0,1],[1,0,0]]:[[1,0,0],[0,1,0],[0,0,1]];
 const origin=turn?[15,-6,4]:[0,0,0],size=turn?[23,19,40]:[1,1,1];
 const atlas={key,nodes:orbitAtlasNodes(key),origin,size,axes};
 const toWorld=p=>origin.map((t,k)=>axes.reduce((r,a,j)=>r+a[k]*p[j]*size[j],t));
 const rest=new Float32Array(points.flatMap(toWorld));
 const rigidOwners=new Int16Array(points.length).fill(-1);if(lock>=0)rigidOwners[lock]=1;
 const input={rest,atlas,rigidOwners};
 const before=orbitAtlasWeights(input),base=atlas.nodes.length;
 const append=Function('return ('+orbitTrimNodes.toString()+')')();
 const split=Function('return ('+orbitTrimWeights.toString()+')')();
 append(atlas);
 const first=structuredClone(atlas);append(atlas);
 assert.deepEqual(atlas,first);
 const after=split(structuredClone(input),structuredClone(before));
 return {before,after,base,atlas};
}
function sumFor({weights,owners},v,joint){
 let s=0;
 for(let k=4*v;k<4*v+4;k++)if(owners[k]===joint)s+=weights[k];
 return s;
}
test('Auxiliary joints are isolated to the strand tips, middle robe and outer pocket',()=>{
 for(const [key,{centres,fixed,parent,driver}] of Object.entries(cases)){
  const points=[...centres,...fixed,centres[0]];
  const {after,base,atlas}=fitFixture(key,points,false,points.length-1);
  assert.equal(atlas.trim.start,base);
  assert.equal(atlas.nodes.length,base+centres.length);
  for(const [j,node] of atlas.nodes.slice(base).entries()){
   assert.equal(node.parent,parent);
   assert.equal(node.trim.driver,driver);
   assert.ok(sumFor(after,j,j+base)>.1,key+' inactive child '+j);
   for(let v=centres.length;v<points.length;v++)assert.equal(sumFor(after,v,j+base),0,key+' spilled into fixed region');
  }
  assert.equal(sumFor(after,points.length-1,1),1);
 }
});
test('Parent shares, rigid owners and the four-influence budget survive the split',()=>{
 for(const [key,{centres,fixed,parent}] of Object.entries(cases)){
  const points=[...centres,...fixed];
  for(let i=0;i<4096;i++)points.push([(i*59%251)/251,(i*193%257)/257,(i*173%263)/263]);
  const {before,after,base,atlas}=fitFixture(key,points);
  for(let v=0;v<points.length;v++){
   const j=4*v;
   let total=0;
   for(let k=j;k<j+4;k++){
    assert.ok(after.weights[k]>=0&&after.weights[k]<=after.weights[j]);
    assert.ok(after.owners[k]<atlas.nodes.length);
    total+=after.weights[k];
   }
   assert.ok(Math.abs(total-1)<2e-7);
   for(let joint=0;joint<base;joint++){
    let restored=sumFor(after,v,joint);
    if(joint===parent)for(let k=base;k<atlas.nodes.length;k++)restored+=sumFor(after,v,k);
    assert.ok(Math.abs(restored-sumFor(before,v,joint))<1e-7);
   }
  }
 }
});
test('A local change of basis, translation and scale preserve the trim falloffs',()=>{
 for(const [key,{centres,fixed}] of Object.entries(cases)){
  const p=[...centres,...fixed];
  const orig=fitFixture(key,p),alt=fitFixture(key,p,true);
  for(let v=0;v<p.length;v++)for(let j=0;j<orig.atlas.nodes.length;j++)
   assert.ok(Math.abs(sumFor(orig.after,v,j)-sumFor(alt.after,v,j))<2e-5);
 }
});
test('Unrelated profiles and saturated four-slot vertices keep their original skin',()=>{
 const {before,after,atlas}=fitFixture('shield',[[.5,.49,.92],[.33,.52,.268]]);
 assert.equal(atlas.trim,undefined);
 assert.deepEqual(before,after);
 const hair={...atlas,key:'hair',nodes:orbitAtlasNodes('hair')};
 orbitTrimNodes(hair);
 const skin={owners:new Uint8Array([2,1,0,3]),weights:new Float32Array([.5,.25,.20,.05])};
 const old=structuredClone(skin);
 orbitTrimWeights({rest:new Float32Array([.45,.5,.992]),atlas:hair},skin);
 assert.deepEqual(skin,old);
});
