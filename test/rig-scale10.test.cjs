'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {orbitWriteAnimationGLB}=require('../scripts/rig-clip-export.cjs');

// The input matrices map rest-space vertices directly into the posed mesh.
// Include pivots off the origin and a parent stored after its children.
function fixture(breathe=true){
 const joints=[
  {label:'Ankle',parent:1,point:[30,3,0]},
  {label:'Flank',parent:2,point:[4,5,12]},
  {label:'Chest',parent:-1,point:[2,-6,30]},
  {label:'Neck',parent:2,point:[-21,2,55]}
 ];
 const frames=[0,0,1,.38,0].map(t=>joints.map(({point:[x,y,z]},i)=>{
  const s=1+(breathe?[0,.003,.008,0][i]*t:0);
  const angle=[0,.21,-.09,.32][i]*t,c=Math.cos(angle)*s,r=Math.sin(angle)*s;
  // Rotate about the supplied pivot and move the torso in model space.
  return [c,r,0,0,-r,c,0,0,0,0,s,0,x-c*x+r*y,y-r*x-c*y,z-s*z+(i?t:0),1];
 }));
 return {joints,frames,rate:24,scale:.001,up:[0,0,1],
  rest:new Float32Array([30,3,0,8,20,4,5,0,39]),
  owners:new Uint8Array([0,0,0,0,1,2,0,0,2,3,0,0]),
  weights:new Float32Array([1,0,0,0,.5,.5,0,0,.35,.65,0,0])};
}
function decode(data){
 const b=Buffer.from(orbitWriteAnimationGLB(data)),end=20+b.readUInt32LE(12);
 const doc=JSON.parse(b.subarray(20,end));
 const {channels,samplers}=doc.animations[0];
 const values=id=>{
  const a=doc.accessors[id],v=doc.bufferViews[a.bufferView];
  return [...new Float32Array(b.buffer,b.byteOffset+end+8+v.byteOffset,v.byteLength/4)];
 };
 const tracks=doc.nodes.map(()=>({}));
 for(const {target,sampler} of channels){
  const {output}=samplers[sampler];
  assert.equal(doc.accessors[output].count,data.frames.length);
  if(target.path==='scale')assert.equal(doc.accessors[output].type,'VEC3');
  tracks[target.node][target.path]=values(output);
 }
 return {doc,tracks,bind:values(doc.skins[0].inverseBindMatrices)};
}
function close(v,w){
 assert.equal(v.length,w.length);
 v.forEach((x,k)=>assert.ok(Math.abs(x-w[k])<2e-7,JSON.stringify({v,w})));
}
function cross([x,y,z],[a,b,c]){return [y*c-z*b,z*a-x*c,x*b-y*a];}
function apply(m,[x,y,z]){
 return [0,1,2].map(i=>m[i]*x+m[4+i]*y+m[8+i]*z+m[12+i]);
}
test('scaled joints reproduce posed points across a rotated hierarchy in glTF coordinates',()=>{
 const input=fixture(),copy=structuredClone(input),{doc,tracks,bind}=decode(input);
 assert.equal(doc.asset.generator,'Orbit Adaptive 10');
 assert.equal(doc.animations[0].channels.length,12);
 const up=([x,y,z])=>[x*.001,z*.001,-y*.001];
 for(const [f,frame] of input.frames.entries()){
  const at=(a,n=3)=>a.slice(n*f,n*f+n);
  function world(i,p){
   if(i<0)return p;
   const t=tracks[i],q=at(t.rotation,4),v=at(t.scale).map((s,k)=>s*p[k]);
   const uv=cross(q,v),uuv=cross(q,uv);
   const r=at(t.translation).map((x,k)=>x+v[k]+2*(q[3]*uv[k]+uuv[k]));
   return world(input.joints[i].parent,r);
  }
  for(const [i,m] of frame.entries()){
   const inv=bind.slice(i*16,i*16+16);
   for(const p of [input.joints[i].point,[15,-6,42],[-12,40,0]]){
    close(world(i,apply(inv,up(p))),up(apply(m,p)));
   }
  }
 }
 close(tracks[1].scale.slice(6,9),Array(3).fill(1.003/1.008));
 close(tracks[3].scale.slice(6,9),Array(3).fill(1/1.008));
 for(const t of tracks.slice(0,4)){
  close(t.scale.slice(0,6),Array(6).fill(1));
  close(t.scale.slice(-3),[1,1,1]);
 }
 assert.deepEqual(input,copy);
 const portable=Function('return '+orbitWriteAnimationGLB.toString())();
 assert.deepEqual(portable(input),orbitWriteAnimationGLB(input));
});
test('rigid animation does not allocate scale channels, including Float32 rotations',()=>{
 const input=fixture(false);
 for(const f of input.frames)for(const m of f)for(let i=0;i<m.length;i++)m[i]=Math.fround(m[i]);
 const {doc,tracks}=decode(input);
 assert.equal(doc.animations[0].channels.length,8);
 assert.ok(tracks.every(t=>!t.scale));
});
test('skew, axis scaling, reflections, singular joints and extreme uniform scales fail closed',()=>{
 for(const edit of [
   m=>m[0]=1.002,m=>m[4]=.003,m=>m[10]=-1,m=>m[10]=0,
   ...[.1,1.4,-1,1e90,NaN].map(s=>m=>m[0]=m[5]=m[10]=s)
 ]){
  const input=fixture();edit(input.frames[0][2]);
  assert.throws(()=>orbitWriteAnimationGLB(input),/GLB export/);
 }
});
