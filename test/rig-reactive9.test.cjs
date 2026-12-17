'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {orbitTape9,orbitDemo9,orbitSample9,orbitBasis9,orbitProject9,orbitReactAngles9}=require('../scripts/rig-reactive9.cjs');
const {orbitRegionNodes}=require('../scripts/rig-region.cjs');
const {orbitAtlasNodes}=require('../scripts/rig-atlas-motion.cjs');
const {orbitMeasure7}=require('../scripts/rig-natural7.cjs');
const base={x:0,y:0,look:0,shock:0,release:0};
const xyz=[[1,0,0],[0,1,0],[0,0,1]];
const dot=(a,b)=>a.reduce((t,x,i)=>t+x*b[i],0);
const cross=(a,b)=>a.map((v,i)=>a[(i+1)%3]*b[(i+2)%3]-b[(i+1)%3]*a[(i+2)%3]);
const make=(key,axes=xyz)=>({key,axes,size:[1.2,1.1,1],nodes:orbitRegionNodes(key)||orbitAtlasNodes(key)});
test('event stream round trip is finite, sorted, bounded and limited to the selected take',()=>{
 for(const row of ['{}','[broken',null,[[1,'x',0,0],[Infinity,0,0,0],[3,NaN,0,1],[24,1,1,1],[-.02,1,2,0],[1,0,1,2]]])assert.deepEqual(orbitTape9(row),[]);
 assert.deepEqual(orbitTape9('[[2,1.8,-3,0],[0,0,0,1]]'),[{time:0,x:0,y:0,shock:1},{time:2,x:1,y:-1,shock:0}]);
 assert.equal(orbitTape9(Array(920).fill([10,0,1,1])).length,900);
 const d=orbitDemo9();
 assert.deepEqual(orbitTape9(JSON.stringify(d.map(v=>[v.time,v.x,v.y,v.shock]))),d);
});
test('target interpolation is causal, dense input stays bounded and a stationary pointer can settle',()=>{
 const a=orbitTape9(Array.from({length:850},(_,i)=>[.2+i/60,1,-1,0]));
 assert.deepEqual(orbitSample9(a,0),base);
 for(let i=0;i<2400;i++){
  let q=orbitSample9(a,i/100);
  assert.ok(q.look>=0&&q.look<=1&&Math.abs(q.x)<=1.000001&&q.y===-q.x);
 }
 assert.equal(orbitSample9(a,6).look,1);
 assert.deepEqual(orbitSample9(a,17),base);
 assert.ok(orbitSample9(a,.5,.2).look<orbitSample9(a,.5).look);
});
test('taps peak once per impulse and never displace the pointer',()=>{
 const e=orbitTape9([[5,0,0,1],[5.1,0,0,1]]);
 assert.deepEqual(orbitSample9(e,4.99),base);
 const q=orbitSample9(e,5.475);
 assert.ok(q.shock>.99&&q.shock<=1);assert.equal(q.look,0);
 assert.ok(orbitSample9(e,6.41).release>.9);
 assert.deepEqual(orbitSample9(e,8),base);
});
test('a recorded take closes across the seam while live tracking survives a seed change',()=>{
 const a=orbitTape9([[0,0,1,1],[23.4,.7,.4,0],[23.5,0,0,1]]);
 assert.deepEqual(orbitSample9(a,0),orbitSample9(a,24));
 assert.ok(orbitSample9(a,23.9999).shock<1e-8);
 assert.ok(orbitSample9(a,24,0,false).shock>.9);
 assert.deepEqual(orbitSample9(a,24.25),orbitSample9(a,.25));
 assert.deepEqual(orbitSample9(a,NaN),base);
});
test('demo commands have the specified signs and responses are independent of seek order',()=>{
 const a=orbitDemo9();
 for(const [t,k] of [[11.5,-1],[5.125,1],[15,1],[2.25,-1],[5.125,1]]){
  const r=orbitSample9(a,t);
  assert.equal(Math.sign(r.x),k);assert.ok(r.look>.99);
  assert.deepEqual(orbitSample9(a,t+24),r);
 }
 for(const t of [7.4,16.9])assert.ok(orbitSample9(a,t+.475).shock>.9999);
});
test('gaze uses camera axes, reversing correctly when viewed from behind',()=>{
 const front=orbitProject9(120,-100,[90,0],[0,-100],200);
 const back=orbitProject9(120,-100,[-90,0],[0,-100],200);
 assert.ok(front[0]>.8&&front[1]>.8);
 assert.equal(front[0],-back[0]);assert.equal(front[1],back[1]);
 assert.equal(orbitProject9(100,20,[0,0],[0,50],150)[0],0);
});
test('the designated head turns in the fitted plane for rotated and mirrored rigs',()=>{
 for(const key of ['feline','double','folded','mantle','curl','companions','saddle','twins']){
  for(const axes of [xyz,[[0,0,-1],[1,0,0],[0,1,0]],[[0,1,0],[0,0,1],[1,0,0]]]){
   const f=make(key,axes),p=orbitMeasure7(f),b=orbitBasis9(f,p);
   assert.ok(Math.abs(dot(b.forward,b.side))<1e-8&&Math.abs(dot(b.up,b.side))<1e-8);
   for(const sign of [-1,1]){
    const q={...base,x:sign,y:.48,look:1};
    const v=orbitReactAngles9(f,p,b,[],p.head,[0,0,0],q,.32);
    const tangent=cross(v,b.forward);
    assert.ok(dot(tangent,b.side)*sign>0,key);
    assert.ok(dot(tangent,b.up)>0,key);
   }
  }
 }
});
test('clear inputs, inactive slots, rest and an amount of zero preserve the original channels',()=>{
 const f=make('folded'),p=orbitMeasure7(f),b=orbitBasis9(f,p),raw=[1,2,3],q=orbitSample9(orbitDemo9(),2.25);
 for(const i of [0,49])assert.deepEqual(orbitReactAngles9(f,p,b,[],i,raw,q,.32),raw);
 assert.deepEqual(orbitReactAngles9(f,p,b,[],2,raw,q,0),raw);
 assert.deepEqual(orbitReactAngles9(f,p,b,[],2,raw,base,.32),raw);
});
