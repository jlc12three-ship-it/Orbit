'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {orbitQuad6,orbitQuadSkin6}=require('../scripts/rig-quad6.cjs');
const {orbitAnimal,orbitAnimalWeights}=require('../scripts/rig-animal.cjs');
const {orbitRegionNodes,orbitRegionWeights}=require('../scripts/rig-region.cjs');
const {orbitAtlasPoint}=require('../scripts/rig-atlas.cjs');

function creature(){
 const p=[];
 function oval(x,y,z,a,b,c){
  for(let j=0;j<=20;j++)for(let i=0;i<40;i++){
   const t=j*Math.PI/20,r=i*Math.PI/20;
   p.push(x+a*Math.sin(t)*Math.cos(r),y+b*Math.sin(t)*Math.sin(r),z+c*Math.cos(t));
  }
 }
 for(const sign of [-1,1])for(const y of [-.38,.40])oval(sign*.22,y,.25,.116,.133,.25);
 oval(0,0,.46,.255,.68,.245);oval(0,.56,.73,.13,.19,.38);oval(0,.72,1.02,.175,.26,.16);
 oval(0,-.79,.36,.11,.49,.115);oval(.02,-1.21,.34,.075,.34,.075);
 return Float32Array.from(p);
}
const worker=fn=>Function('return ('+fn.toString()+')')();

test('four measured chains survive worker serialization, all planted vertices have fixed influences',()=>{
 const rest=creature(),atlas=orbitAnimal(rest),start=atlas.nodes.length;
 const original=JSON.stringify(atlas.nodes);
 worker(orbitQuad6)(atlas,rest);
 assert.equal(atlas.lower.legs.length,4);
 assert.equal(JSON.stringify(atlas.nodes.slice(0,start)),original);
 assert.equal(atlas.nodes.length,start+25);
 assert.equal(new Set(atlas.nodes.map(n=>n.label)).size,atlas.nodes.length);
 const fixed=new Set([atlas.lower.ground]);
 for(const leg of atlas.lower.legs){
  const {hip,knee,ankle,foot,toe,heel}=leg;
  assert.deepEqual([hip,knee,ankle,foot,toe,heel].map(i=>atlas.nodes[i].parent),[0,hip,knee,ankle,foot,foot]);
  assert.ok(atlas.nodes[toe].pivot[1]>atlas.nodes[heel].pivot[1]);
  for(const i of [ankle,foot,toe,heel])fixed.add(i);
 }
 const input={atlas:JSON.parse(JSON.stringify(atlas)),rest};
 const {weights,owners}=worker(orbitQuadSkin6)(input,orbitAnimalWeights(input));
 const seen=new Set();
 for(let i=0;i<rest.length/3;i++){
  const j=i*4;
  seen.add(owners[j]);
  let sum=0;
  for(let k=j;k<j+4;k++){
   assert.ok(owners[k]<atlas.nodes.length&&weights[k]>=0&&weights[k]<=weights[j]);
   if(weights[k]>0&&rest[i*3+2]<.03)assert.ok(fixed.has(owners[k]));
   sum+=weights[k];
  }
  assert.ok(Math.abs(sum-1)<1e-6);
 }
 for(const leg of atlas.lower.legs)for(const key of ['hip','knee','ankle','foot','toe','heel'])assert.ok(seen.has(leg[key]),key);
 const snap=JSON.stringify(atlas);
 orbitQuad6(atlas,rest);
 assert.equal(JSON.stringify(atlas),snap);
});

test('missing supports and node overflow leave the original fit intact',()=>{
 const rest=creature(),atlas=orbitAnimal(rest);
 const missing=rest.slice(840*3);
 for(const [fit,cloud] of [[atlas,missing],[{...atlas,nodes:Array(24).fill(atlas.nodes[0])},rest]]){
  const snap=JSON.stringify(fit);
  orbitQuad6(fit,cloud);
  assert.equal(JSON.stringify(fit),snap);
 }
});

test('standing tail tip remains on ground and rebind retains rigid assignments',()=>{
 const atlas=orbitAnimal(creature());
 orbitQuad6(atlas,creature());
 const ps=[[.5,.08,0],[.5,.11,.021],[.5,.14,.065],[.5,.2,.25],[.5,.8,.91]];
 const rest=Float32Array.from(ps.flatMap(p=>orbitAtlasPoint(atlas,p)));
 const input={atlas,rest,rigidOwners:Int16Array.from([-1,0,-1,5,-1])};
 const before=orbitAnimalWeights(input);
 const skin=orbitQuadSkin6(input,orbitAnimalWeights(input));
 for(const i of [0,4]){
  assert.equal(skin.owners[i],atlas.lower.ground);
  assert.equal(skin.weights[i],1);
 }
 assert.deepEqual(skin.owners.slice(12),before.owners.slice(12));
 assert.deepEqual(skin.weights.slice(12),before.weights.slice(12));
});

test('crosswise pack animal frame on a pedestal keeps the deck fixed and toes forward',()=>{
 const atlas={key:'saddle',nodes:orbitRegionNodes('saddle'),origin:[8,-3,5],size:[35,25,37],
  axes:[[1,0,0],[0,0,-1],[0,1,0]],shelf:.07};
 const p=[...orbitAtlasPoint(atlas,[.5,.5,.07])];
 for(const x of [.39,.90])for(const y of [.37,.63])for(let k=0;k<40;k++)for(let j=0;j<32;j++){
  const a=j*Math.PI/16;
  p.push(...orbitAtlasPoint(atlas,[x+.052*Math.cos(a),y+.063*Math.sin(a),.075+.012*k]));
 }
 const rest=Float32Array.from(p);
 orbitQuad6(atlas,rest);
 assert.equal(atlas.lower.floor,.07);
 for(const {toe,heel} of atlas.lower.legs)assert.ok(atlas.nodes[toe].pivot[0]<atlas.nodes[heel].pivot[0]);
 const input={atlas,rest,rigidOwners:new Int16Array(rest.length/3).fill(-1)};
 input.rigidOwners[0]=0;
 const skin=orbitQuadSkin6(input,orbitRegionWeights(input));
 assert.equal(skin.owners[0],atlas.lower.ground);
 assert.equal(skin.weights[0],1);
});
