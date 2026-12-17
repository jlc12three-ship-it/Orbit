'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {orbitAnimal,orbitAnimalWeights}=require('../scripts/rig-animal.cjs');
const {orbitAtlasPoint}=require('../scripts/rig-atlas.cjs');

// Analytic test surfaces do not depend on a downloaded specimen, catalogue,
// triangle order or the browser. Vary the support layout and neck direction.
function animal({feet=4,raised=true,tail=true}={}){
 const p=[];
 function ellipsoid(x,y,z,sx,sy,sz){
  for(let j=0;j<21;j++)for(let k=0;k<48;k++){
   const a=(j+.5)*Math.PI/21,b=k*Math.PI/24;
   p.push(x+sx*Math.sin(a)*Math.cos(b),y+sy*Math.sin(a)*Math.sin(b),z+sz*Math.cos(a));
  }
 }
 for(let i=0;i<feet;i++)ellipsoid(i%2?.22:-.22,i<2?-.38:.4,.25,.116,.133,.25);
 ellipsoid(0,0,.46,.255,.68,.245);
 if(raised){
  ellipsoid(0,.56,.73,.13,.19,.38);ellipsoid(0,.72,1.02,.175,.26,.16);
 }else{
  ellipsoid(0,.63,.49,.12,.24,.14);ellipsoid(0,.89,.53,.15,.25,.15);
 }
 if(tail){
  ellipsoid(0,-.79,.36,.11,.49,.115);ellipsoid(.02,-1.21,.34,.075,.34,.075);
 }
 return Float32Array.from(p);
}
test('paired footprints, raised and low heads, ordered branches',()=>{
 for(const raised of [false,true]){
  const fit=orbitAnimal(animal({raised}),[0,0,1]);
  assert.equal(fit?.key,'animal');
  assert.ok(fit.axes[1][1]>.98);
  assert.deepEqual(fit.nodes.map(n=>n.parent),[-1,0,1,2,0,4,5]);
  assert.ok(fit.nodes.every(n=>n.pivot.every(x=>x>=0&&x<=1)));
  assert.equal(fit.nodes[3].label,'Head');
  assert.deepEqual(fit.nodes[0].spin,[0,0,0]);
  assert.ok(fit.nodes[3].pivot[1]>fit.nodes[1].pivot[1]);
  assert.ok(fit.nodes[4].pivot[1]>fit.nodes[5].pivot[1]&&fit.nodes[5].pivot[1]>fit.nodes[6].pivot[1]);
 }
});
test('no guide on invalid inputs, missing support pairs or a missing tail',()=>{
 for(const p of [[],new Float32Array(3000),animal({feet:2}),animal({feet:3}),animal({tail:false})])assert.equal(orbitAnimal(p,[0,0,1]),null);
 assert.equal(orbitAnimal(animal(),[0,0,0]),null);
});
test('rotation, alternate up, translation and scale transfer the guide',()=>{
 const p=animal(),a=orbitAnimal(p,[0,0,1]),r=.573;
 const map=([x,y,z])=>[5*(Math.cos(r)*x-Math.sin(r)*y)-12,5*z+21,-5*(Math.sin(r)*x+Math.cos(r)*y)+4];
 const q=new Float32Array(p.length);
 for(let i=0;i<p.length;i+=3)q.set(map(p.subarray(i,i+3)),i);
 const b=orbitAnimal(q,[0,1,0]);
 assert.equal(b?.key,'animal');
 for(let i=0;i<a.nodes.length;i++){
  const target=map(orbitAtlasPoint(a,a.nodes[i].pivot));
  const actual=orbitAtlasPoint(b,b.nodes[i].pivot);
  assert.ok(Math.hypot(...target.map((q,j)=>q-actual[j]))<.035*b.size[1]);
 }
});
test('worker-safe bind, normalised sparse weights and fixed contact vertices',()=>{
 const rest=animal(),fit=Function('return ('+orbitAnimal.toString()+')')()(rest,[0,0,1]);
 const bind=Function('return ('+orbitAnimalWeights.toString()+')')();
 const rigidOwners=new Int16Array(rest.length/3).fill(-1);
 rigidOwners[0]=3;
 const {owners,weights}=bind({rest,atlas:JSON.parse(JSON.stringify(fit)),rigidOwners});
 assert.equal(owners[0],3);
 const seen=new Set();
 for(let i=0;i<owners.length;i+=4){
  seen.add(owners[i]);
  let sum=0;
  for(let j=i;j<i+4;j++){
   assert.ok(owners[j]<fit.nodes.length&&weights[j]>=0&&weights[j]<=weights[i]);sum+=weights[j];
  }
  assert.ok(Math.abs(sum-1)<1e-6);
  if((rest[3*i/4+2]-fit.origin[2])/fit.size[2]<.03){
   assert.equal(owners[i],0);assert.equal(weights[i],1);
  }
 }
 assert.equal(seen.size,fit.nodes.length);
});
