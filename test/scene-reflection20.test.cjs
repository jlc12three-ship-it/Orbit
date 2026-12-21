const assert = require('node:assert/strict');
const {test} = require('node:test');
const {reflectionSource20}=require('../scripts/scene-reflection20.cjs');
const {scenePhotoStream13}=require('../scripts/scene-stream13.cjs');

test('lighting uses a smaller map, retains the visible sky and releases its canvas on disposal',()=>{
  for(const [tier,width] of [['performance',512],['standard',1024],['cinematic',2048]]){
    const src=Object.assign(new EventTarget(),{image:{width:4096,height:2048},mapping:303,colorSpace:'srgb'});
    let calls=0;
    const makeCanvas=()=>({getContext:()=>({drawImage(image,x,y,w,h){
      assert.equal(image,src.image);
      assert.deepEqual([x,y,w,h],[0,0,width,width/2]);
    }})});
    const out=reflectionSource20(src,tier,makeCanvas,image=>({image,dispose(){calls++}}));
    assert.equal(src.image.width,4096);
    assert.equal(out.image.width,width);
    assert.equal(out.colorSpace,'srgb');
    assert.equal(out.mapping,303);
    assert(out.needsUpdate);
    src.dispatchEvent(new Event('dispose'));
    src.dispatchEvent(new Event('dispose'));
    assert.equal(calls,1);
    assert.equal(out.image.width,1);
  }
});

test('queued decodes skip superseded grounds and release their owned canvases',async()=>{
  const gates=[],photos=[],used=[];
  const pool=scenePhotoStream13(k=>k,k=>new Promise(resolve=>{
    used.push(k);
    const image={width:2048,height:2048,getContext(){}};
    photos.push(image);
    gates.push(()=>resolve(image));
  }),image=>({image,dispose(){}}));
  const first=pool.load(['a','b','c','d']);
  await new Promise(setImmediate);
  assert.deepEqual(used,['a','b']);
  const second=pool.load(['e']);
  gates.splice(0).forEach(fn=>fn());
  await new Promise(setImmediate);
  assert.deepEqual(used,['a','b','e']);
  gates[0]();
  assert.deepEqual(await first,[null,null,null,null]);
  assert.equal((await second)[0].image.width,2048);
  assert.deepEqual(photos.map(p=>p.width),[1,1,2048]);
  pool.keep([]);
  assert.deepEqual(photos.map(p=>p.width),[1,1,1]);
});
