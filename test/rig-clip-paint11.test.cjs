'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {inflateSync}=require('node:zlib');
const {orbitWriteAnimationGLB}=require('../scripts/rig-clip-export.cjs');

function sample(){
 const I=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],move=I.slice();
 move[0]=move[5]=move[10]=1.005;move[12]=1;
 return {rest:new Float32Array([0,0,0,1,0,0,0,1,0]),owners:new Uint8Array(12),
  weights:new Float32Array([1,0,0,0,1,0,0,0,1,0,0,0]),
  joints:[{label:'Torso',point:[0,0,0],parent:-1}],frames:[[I],[move],[I]],
  paint:{colors:new Float32Array([.016,.714,1,0,1,.1,.88,.333,.222]),finish:new Float32Array([.8,.4,0,.8,.4,0,.8,.4,0])}};
}
function read(input){
 const file=Buffer.from(orbitWriteAnimationGLB(input)),end=20+file.readUInt32LE(12);
 const doc=JSON.parse(file.subarray(20,end)),bin=file.subarray(end+8);
 assert.equal(file.readUInt32LE(8),file.length);
 assert.equal(file.readUInt32LE(end),bin.length);
 assert.equal(doc.buffers[0].byteLength,bin.length);
 assert.ok(doc.bufferViews.every(v=>v.byteOffset%4===0&&v.byteOffset+v.byteLength<=bin.length));
 function view(i){
  const v=doc.bufferViews[i];
  return bin.subarray(v.byteOffset,v.byteOffset+v.byteLength);
 }
 const attrs=doc.meshes[0].primitives[0].attributes;
 function floats(key){
  const a=doc.accessors[attrs[key]],buf=view(a.bufferView);
  assert.equal(a.componentType,5126);
  assert.equal(a.count,input.rest.length/3);
  return new Float32Array(buf.buffer,buf.byteOffset,buf.byteLength/4);
 }
 return {file,doc,bin,view,attrs,floats,pbr:doc.materials[0].pbrMetallicRoughness};
}
test('painted clips carry linear float RGB with a neutral tint and leave all skeleton data byte-identical',()=>{
 const s=sample(),copy=structuredClone(s);
 const raw=read({...s,paint:undefined}),saved=read(s);
 assert.equal(raw.doc.materials[0].name,'Stone');
 assert.equal(raw.attrs.COLOR_0,undefined);
 assert.deepEqual(saved.floats('COLOR_0'),s.paint.colors);
 assert.deepEqual(saved.pbr.baseColorFactor,[1,1,1,1]);
 assert.equal(saved.pbr.metallicFactor,s.paint.finish[0]);
 assert.equal(saved.pbr.roughnessFactor,s.paint.finish[1]);
 assert.equal(saved.doc.materials[0].alphaMode,undefined);
 assert.equal(saved.attrs.TEXCOORD_0,undefined);
 assert.equal(saved.doc.images,undefined);
 assert.deepEqual(saved.doc.animations,raw.doc.animations);
 assert.deepEqual(saved.doc.skins,raw.doc.skins);
 assert.deepEqual(saved.bin.subarray(0,raw.bin.length),raw.bin);
 assert.deepEqual(s,copy);
});
test('uniform and local transparency are independent of precomposited brush coverage',()=>{
 const s=sample();
 s.paint.opacity=.66;
 let saved=read(s);
 assert.deepEqual(saved.pbr.baseColorFactor,[1,1,1,.66]);
 assert.equal(saved.doc.materials[0].alphaMode,'BLEND');
 assert.deepEqual(saved.floats('COLOR_0'),s.paint.colors);
 s.paint.finish[5]=.625;s.paint.finish[8]=1;
 saved=read(s);
 assert.equal(saved.doc.accessors[saved.attrs.COLOR_0].type,'VEC4');
 assert.deepEqual(saved.floats('COLOR_0'),new Float32Array([.016,.714,1,1,0,1,.1,.375,.88,.333,.222,0]));
 assert.equal(saved.attrs.TEXCOORD_0,undefined);
});
test('varying finishes use a portable, linearly filtered metallic-roughness ramp with no primitive split',()=>{
 const s=sample();
 s.paint.finish.set([0,1,0,1,0,0,.281,.63,.29]);
 const {doc,file,pbr,floats,view}=read(s);
 assert.equal(doc.meshes[0].primitives.length,1);
 assert.equal(pbr.metallicFactor,1);assert.equal(pbr.roughnessFactor,1);
 const tex=doc.textures[pbr.metallicRoughnessTexture.index],img=doc.images[tex.source];
 assert.deepEqual(doc.samplers[tex.sampler],{magFilter:9729,minFilter:9729,wrapS:33071,wrapT:33071});
 assert.equal(img.mimeType,'image/png');
 const png=view(img.bufferView);
 assert.equal(png.readUInt32BE(16),2);assert.equal(png.readUInt32BE(20),2);
 assert.equal(png.readUInt16BE(24),0x0802); // RGB8
 const pixels=inflateSync(png.subarray(41,41+png.readUInt32BE(33)));
 assert.equal(pixels[0],0);assert.equal(pixels[7],0); // No row filters
 const uv=floats('TEXCOORD_0');
 for(let i=0;i<3;i++){
  const x=uv[2*i]*2-.5,y=uv[2*i+1]*2-.5;
  const sample=k=>((1-y)*((1-x)*pixels[1+k]+x*pixels[4+k])+y*((1-x)*pixels[8+k]+x*pixels[11+k]))/255;
  assert.ok(Math.abs(sample(2)-s.paint.finish[3*i])<1e-7);
  assert.ok(Math.abs(sample(1)-Math.max(.05,s.paint.finish[3*i+1]))<1e-7);
 }
 const portable=Function('return '+orbitWriteAnimationGLB.toString())();
 assert.deepEqual(Buffer.from(portable(s)),file);
});
test('paint from another mesh and invalid channels are rejected before a malformed file is returned',()=>{
 for(const change of [p=>p.colors=p.colors.slice(1),p=>p.finish=p.colors.buffer,p=>p.colors[6]=Infinity,
   p=>p.colors[0]=-1,p=>p.finish[2]=NaN,p=>p.finish[5]=1.2,p=>p.opacity=2,p=>p.opacity=NaN]){
  const s=sample();change(s.paint);
  assert.throws(()=>orbitWriteAnimationGLB(s),/paint/);
 }
});
test('clip capture excludes previews, stale geometry, blank, hidden and zero-opacity layers',()=>{
 const code=fs.readFileSync(require.resolve('../scripts/rig-clip-runtime.cjs'),'utf8');
 const {colors,finish}=sample().paint;
 const g={getAttribute:name=>({array:name==='color'?colors:finish,itemSize:3})};
 const pi={geometry:g},layer={visible:true,opacity:1,a:new Float32Array(12)};
 let cancels=0;
 const capture=Function('pi','paintGeo90','layers93','Qt','cancelPreview99','preview99','effectPending99','stroke90',
  code+'\nreturn orbitClipPaint11();');
 const run=(preview=false,stroke=null)=>capture(pi,g,[layer],()=>({value:'.6'}),()=>cancels++,preview,false,stroke);
 assert.equal(run(),undefined);
 layer.a[7]=.2;layer.visible=false;assert.equal(run(),undefined);
 layer.visible=true;layer.opacity=0;assert.equal(run(),undefined);
 layer.opacity=.5;
 assert.deepEqual(run(true),{colors,finish,opacity:.6});
 assert.equal(cancels,1);
 assert.throws(()=>run(false,1),/stroke/);
 pi.geometry={};assert.equal(run(),undefined);
});
