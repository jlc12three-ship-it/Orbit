'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {orbitSample9,orbitDemo9,orbitTape9}=require('../scripts/rig-reactive9.cjs');
const {orbitSample10,orbitTempo10}=require('../scripts/rig-ease10.cjs');
const zero={x:0,y:0,look:0,shock:0,release:0};
const tape=orbitDemo9();
const rms=a=>Math.sqrt(a.reduce((t,x)=>t+x*x,0)/a.length);
const derivative=a=>a.slice(1).map((x,i)=>(x-a[i])*24);

test('larger fitted levers extend response time within safe limits',()=>{
 const tempo=(lever,reach,headShare,kind)=>orbitTempo10({traits:{lever,reach,headShare},kind});
 assert.equal(orbitTempo10(),1);
 assert.equal(tempo(.14,.1,.065),1);
 assert.ok(tempo(.14,.1,.065,'cat')<1);
 assert.ok(tempo(.21,.25,.12)>tempo(.14,.12,.07));
 assert.equal(tempo(1,1,1),1.12);
 assert.equal(tempo(0,0,0),.94);
 assert.equal(tempo(NaN,Infinity,undefined),1);
});

test('live timing is causal and repeatable on seek, including overlapping clicks',()=>{
 const events=orbitTape9([[0,-.5,1,0],[.9,1,1,0],[1,.4,0,1],[1.5,0,0,1],[2,1,-.2,0]]);
 const raw=JSON.stringify(events);
 for(const t of [1.72,0,.25,1.01,2,1.5,.89,1.72]){
  const prefix=events.filter(e=>e.time<=t);
  assert.deepEqual(orbitSample10(events,t),orbitSample10(prefix,t));
 }
 assert.equal(JSON.stringify(events),raw);
 assert.deepEqual(orbitSample10(events,0),zero);
 assert.deepEqual(orbitSample10(events,NaN),zero);
 assert.deepEqual(orbitSample10(events,1,Infinity),zero);
 assert.deepEqual(orbitSample10(events,6),zero);
});

test('stationary pointer and rapid reversals stay inside the fitted plane',()=>{
 const stream=orbitTape9(Array.from({length:900},(_,i)=>[i/50,i%4?1:-1,1,+(i%6===0)]));
 for(let i=0;i<=24*120;i++){
  const {x,y,look,shock,release}=orbitSample10(stream,i/120,.31,true,1.12);
  assert.ok(Math.abs(x)<=look&&Math.abs(y)<=look&&look<=1);
  assert.ok(shock>=0&&shock<=1&&release>=0&&release<=1);
 }
 const hold=orbitTape9([[1,-1,1,0],[1,1,-1,0],[2,1,-1,0]]);
 assert.deepEqual(orbitSample10(hold,2.25),{...zero,x:1,y:-1,look:1});
 const one=orbitTape9([[1,1,-1,0]]);
 assert.deepEqual(orbitSample10(one,2.1),{...zero,x:1,y:-1,look:1});
 assert.deepEqual(orbitSample10(one,3.2),zero);
});

test('tap front, recoil and recovery are distinct even at the slowest fitted tempo',()=>{
 const tap=orbitTape9([[4,0,0,1]]);
 for(const scale of [.94,1,1.12]){
  const at=a=>orbitSample10(tap,4+a*scale,0,false,scale);
  assert.ok(at(.20).shock>.1&&at(.20).release===0);
  assert.ok(at(.69).shock>.99999&&at(.69).look===0);
  assert.ok(at(1.6).release>.99999&&at(1.6).shock<.06);
  assert.deepEqual(at(2.65),zero);
  assert.deepEqual(orbitSample10(tap,8,.71,false,scale),zero);
 }
});

test('recorded late inputs rest at the seam while live interactions follow through',()=>{
 const a=orbitTape9([[0,-1,1,0],[23.31,.8,-.7,0],[23.31,0,0,1]]);
 const loop=t=>orbitSample10(a,t,0,true);
 assert.deepEqual(loop(0),loop(24));
 assert.deepEqual(loop(24.5),loop(.5));
 assert.deepEqual(loop(-.5),loop(23.5));
 for(const t of [.00001,23.99999]){
  for(const v of Object.values(loop(t)))assert.ok(Math.abs(v)<1e-12);
 }
 assert.ok(orbitSample10(a,24).shock>.99999);
 assert.ok(orbitSample10(a,24.1).look>.7);
});

test('all settled target cues retain their direction on lead and secondary heads',()=>{
 for(const scale of [.94,1,1.12])for(const delay of [.016,.043,.145,.31]){
  for(const [t,sign] of [[2.25,-1],[5.125,1],[11.5,-1],[15,1]]){
   const q=orbitSample10(tape,t,delay,true,scale);
   assert.ok(q.x*sign>.54&&q.look>.9);
  }
 }
});

test('the same demo reduces target and impulse acceleration with comparable output energy',()=>{
 const measure=(fn,scale)=>Array.from({length:577},(_,i)=>fn(tape,i/24,0,true,scale));
 const reference=measure(orbitSample9,1);
 for(const scale of [.94,1,1.12]){
  const take=measure(orbitSample10,scale);
  for(const key of ['x','y','look','shock','release']){
   const a=reference.map(v=>v[key]),b=take.map(v=>v[key]);
   assert.ok(rms(b)>=.93*rms(a)&&rms(b)<1.13*rms(a),key+' RMS');
   const oldAccel=derivative(derivative(a)),newAccel=derivative(derivative(b));
   assert.ok(rms(newAccel)<.70*rms(oldAccel),key+' acceleration');
   assert.ok(rms(derivative(newAccel))<.76*rms(derivative(oldAccel)),key+' jerk');
  }
 }
});
