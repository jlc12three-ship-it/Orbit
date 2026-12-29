'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const {scenePhotoStream13}=require('../scripts/scene-stream13.cjs');
const {plan15,layerMask21}=require('../scripts/elderwood/collection.cjs');
const code=readFileSync(require.resolve('../scripts/scene-cache18.cjs'),'utf8');
const root='file:///Orbit%20Viewer/resources/app/renderer/';
function photos(path,sceneImage){
  const location=new URL(root+path);
  const document={createElement:()=>({getContext:()=>({drawImage(){}})})};
  return vm.runInNewContext(code+'\nlocalPhoto21',{URL,location,sceneImage,document});
}
test('native photos resolve in both layouts, keep sky resolution and reject paths',async()=>{
  for(const path of ['index.html','generated/index.html']){
    const log=[];
    const read=photos(path,async url=>{
      log.push(url);
      const size=Number(url.match(/-(1024|2048)\.webp$/)?.[1]||4096);
      return {naturalWidth:size,naturalHeight:size};
    });
    for(const size of [1024,2048,Infinity])await read('ph-sand_01_nor_gl',size);
    await read('ph-sky',1024);
    assert.deepEqual(log,['ph-sand_01_nor_gl-1024','ph-sand_01_nor_gl-2048','ph-sand_01_nor_gl','ph-sky'].map(n=>root+'assets/'+n+'.webp'));
    await assert.rejects(read('ph-../missing',1024),/Unexpected/);
  }
});
test('a missing or wrong-size tier falls back to the original at the requested size',async()=>{
  for(const missing of [true,false]){
    let calls=0;
    const result=await photos('index.html',async url=>{
      calls++;
      if(url.endsWith('-2048.webp')&&missing)throw Error('Missing');
      return {naturalWidth:4096,naturalHeight:4096};
    })('ph-sand_01_Diffuse',2048);
    assert.deepEqual([result.width,result.height,calls],[2048,2048,2]);
  }
});
test('queued reads expire before allocating a payload and stale failures free the slot',async()=>{
  const log=[],created=[];
  const unblock=Promise.withResolvers();
  const stream=scenePhotoStream13(async id=>{
    log.push(id);
    if(id==='a'||id==='b')await unblock.promise;
    if(id==='b')throw Error('obsolete');
    return id;
  },x=>x,id=>{created.push(id);return {id,dispose(){}};});
  const obsolete=stream.load(['a','b','c','d']);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(log,['a','b']);
  const fresh=stream.load(['e','f']);
  unblock.resolve();
  assert.deepEqual(await obsolete,[null,null,null,null]);
  assert.deepEqual((await fresh).map(x=>x.id),['e','f']);
  assert.deepEqual(log,['a','b','e','f']);
  assert.deepEqual(created,['e','f']);
});
test('low-density layers keep their original thresholds and seeds',()=>{
  const layers=plan15('Forest');
  assert.deepEqual([0,1,18,19,36,37,54,55,100].map(d=>layerMask21(layers,d,{})),[0,1,1,3,3,7,7,15,15]);
  assert.equal(layerMask21(layers,100,{ruin15On:false,plants15On:false}),5);
  assert.equal(layerMask21(plan15('Studio'),100,{}),0);
});
