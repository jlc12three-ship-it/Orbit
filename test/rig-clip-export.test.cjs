'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {orbitWriteAnimationGLB}=require('../scripts/rig-clip-export.cjs');
const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
function sample(){
 // Z-up source. At the middle pose the parent turns 90 degrees around Z
 // and the child turns another 90 degrees in its parent's frame.
 const root=[0,1,0,0,-1,0,0,0,0,0,1,0,1,0,0,1];
 const child=[-1,0,0,0,0,-1,0,0,0,0,1,0,2,1,0,1];
 return {rest:new Float32Array([0,0,0,1,0,0,0,1,0]),
  owners:new Uint8Array([0,1,1,0,1,0,0,0,0,1,0,0]),
  weights:new Float32Array([.2,.5,.3,0,1,0,0,0,.5,.5,0,0]),
  joints:[{label:'Root',point:[0,0,0],parent:-1},{label:'Neck',point:[1,0,0],parent:0}],
  frames:[[identity,identity],[root,child],[identity,identity]],rate:2,up:[0,0,1],
  name:'A calm turn',credit:'© Test'};
}
function decode(input){
 const bytes=Buffer.from(orbitWriteAnimationGLB(input));
 assert.equal(bytes.subarray(0,4).toString(),'glTF');
 assert.equal(bytes.readUInt32LE(8),bytes.length);
 const end=20+bytes.readUInt32LE(12),doc=JSON.parse(bytes.subarray(20,end));
 assert.equal(bytes.readUInt32LE(end+4),0x004e4942);
 assert.equal(bytes.length,end+8+doc.buffers[0].byteLength);
 function attr(id){
  const a=doc.accessors[id],view=doc.bufferViews[a.bufferView];
  const T=a.componentType===5126?Float32Array:Uint8Array;
  return [...new T(bytes.buffer,bytes.byteOffset+end+8+view.byteOffset,view.byteLength/T.BYTES_PER_ELEMENT)];
 }
 const {samplers,channels}=doc.animations[0];
 function track(node,path){
  const c=channels.find(c=>c.target.node===node&&c.target.path===path);
  return attr(samplers[c.sampler].output);
 }
 return {doc,attr,track};
}
const close=(a,b)=>{assert.equal(a.length,b.length);for(let i=0;i<a.length;i++)assert.ok(Math.abs(a[i]-b[i])<1e-6,a+' vs '+b);};
test('portable writer embeds bind pose, named rig and local TRS in a Y-up GLB',()=>{
 const input=sample(),{doc,attr,track}=decode(input),attrs=doc.meshes[0].primitives[0].attributes;
 assert.equal(doc.asset.copyright,input.credit);
 assert.equal(doc.animations[0].name,input.name);
 assert.equal(doc.nodes[1].name,'Neck');
 assert.deepEqual(doc.nodes[0].children,[1]);
 close(attr(attrs.POSITION),[0,0,0,1,0,0,0,0,-1]);
 close(attr(attrs.NORMAL),[0,1,0,0,1,0,0,1,0]);
 close(attr(attrs.JOINTS_0).slice(0,4),[0,1,0,0]);
 close(attr(attrs.WEIGHTS_0).slice(0,4),[.2,.8,0,0]);
 close(attr(doc.skins[0].inverseBindMatrices).slice(28,32),[-1,0,0,1]);
 close(attr(doc.animations[0].samplers[0].input),[0,.5,1]);
 close(track(0,'translation').slice(3,6),[1,0,0]);
 close(track(1,'translation').slice(3,6),[1,0,0]);
 for(let i=0;i<2;i++)close(track(i,'rotation').slice(4,8),[0,Math.SQRT1_2,0,Math.SQRT1_2]);
 assert.deepEqual(Function('return '+orbitWriteAnimationGLB.toString())()(input),orbitWriteAnimationGLB(input));
});
test('mesh up direction, scale and zero normals are handled without mutating source buffers',()=>{
 for(const up of [[0,-1,0],[0,1,0],[.6,0,.8]]){
  const s=sample();s.up=up;s.scale=.01;
  s.rest.set(up,3);s.normals=new Float32Array(9);
  const copy=structuredClone(s),{doc,attr}=decode(s),attrs=doc.meshes[0].primitives[0].attributes;
  close(attr(attrs.POSITION).slice(3,6),[0,.01,0]);
  close([Math.hypot(...attr(attrs.NORMAL).slice(0,3))],[1]);
  assert.deepEqual(s,copy);
 }
});
test('clip export rejects invalid bind and geometry inputs before writing a file',()=>{
 for(const mutate of [s=>s.joints[0].parent=1,s=>s.joints[1].parent=1,s=>s.owners[0]=8,
  s=>s.rest[1]=Infinity,s=>s.weights[3]=.1,s=>s.frames[1][0][1]=2,s=>s.frames[1].pop(),
  s=>s.rate=0,s=>s.up=[0,0,0],s=>s.scale=-1]){
  const s=sample();mutate(s);assert.throws(()=>orbitWriteAnimationGLB(s),/GLB export/);
 }
});
