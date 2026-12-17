const test = require('node:test');
const assert = require('node:assert/strict');
const { qualityName13, sceneBudget13, makeCanopy13, mood13 } = require('../scripts/scene-light13.cjs');
const { scatterGlints13 } = require('../scripts/scene-glints13.cjs');

test('unknown or missing quality preferences use Standard', () => {
  for (const name of ['cinematic','performance','standard']) assert.equal(qualityName13(name), name);
  for (const value of [undefined, null, '', 'high', true]) assert.equal(qualityName13(value), 'standard');
});

test('only Cinematic scenes use the half float buffer within the pixel budget', () => {
  const budget = (preset, w=4096, allowed=true) => sceneBudget13(preset,false,false,w,4096,allowed);
  assert.deepEqual(budget('performance'),{hdr:false,level:0,mist:4});
  assert.deepEqual(budget('standard'),{hdr:false,level:1,mist:8});
  assert.deepEqual(budget('cinematic'),{hdr:true,level:2,mist:16});
  for (const b of [budget('cinematic',4097),budget('cinematic',1200,false)])
    assert.deepEqual(b,{hdr:false,level:2,mist:16});
});

test('studio and fast paths stay out of scene post-processing', () => {
  for (const preset of ['performance','standard','cinematic']) {
    assert.deepEqual(sceneBudget13(preset,true,false,640,480,true),{hdr:false,level:0,mist:16});
    const fast=sceneBudget13(preset,false,true,640,480,true);
    assert.equal(fast.level,0);
    assert.equal(fast.hdr,false);
  }
});

test('canopy noise is stable across sessions and opaque', () => {
  const a=makeCanopy13();
  assert.equal(a.length,256*256*4);
  assert.deepEqual(a,makeCanopy13());
  assert.ok(a.every((v,i)=>i%4!==3||v===255));
  assert.ok(new Set(a.filter((v,i)=>i%4===0)).size>210);
});

test('water, forest, warm sky, night interiors and lava have separate lighting', () => {
  for (const [id,scenes] of [['Studio','Sky'],['Forest','Fairy'],['Reef','Abyss','Kelp'],
      ['Burnt','Lava'],['Road','Sunset'],['Tavern','Cave']].entries())
    for (const scene of scenes) assert.equal(mood13(scene),id);
});

test('glint batching preserves the seeded placement sequence and valid quad indices', () => {
  let calls=0;
  const count=21, n=Math.ceil(count*1.3);
  const g=scatterGlints13(count,-2,3,()=>{calls++;return .5;});
  assert.equal(calls,n*5);
  assert.equal(g.p.length,n*12);
  assert.equal(g.ids.length,n*6);
  assert.equal(g.corners.length,n*8);
  assert.equal(g.detail.length,n*12);
  for(let i=0;i<n;i++){
    const k=i*4;
    assert.deepEqual(Array.from(g.ids.slice(i*6,i*6+6)),[k,k+1,k+2,k,k+2,k+3]);
    for(let j=0;j<4;j++)assert.equal(g.p[(k+j)*3+1],.5);
  }
});
