'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {orbitBreathWave10,orbitBreathPlan10,orbitFrozen10}=require('../scripts/rig-breath10.cjs');
test('The breath starts at rest, has a flat seam and matches the fitted count',()=>{
 for(let n=4;n<=7;n++)for(const seed of [1,14,563,9999]){
  const sample=t=>orbitBreathWave10(t,n,seed);
  assert.equal(sample(0),0);
  assert.equal(sample(24),0);
  assert.ok(Math.abs(sample(1e-5)-sample(-1e-5))<1e-12);
  const x=Array.from({length:577},(_,i)=>sample(i/24));
  assert.equal(x.filter((v,i)=>v>x[i-1]&&v>x[i+1]).length,n);
  assert.ok(x.every(v=>v>=0&&v<=1));
  assert.ok(Math.abs(sample(43.1)-sample(19.1))<1e-11);
 }
});
function plan(axis,scale,contact){
 const p=[0,0,0],q=[0,0,0],r=[0,0,0];
 q[axis]=scale*.6;r[axis]=scale;
 const up=[0,0,0];up[axis]=1;
 const fit={nodes:['Support','Chest','Head','Plinth'].map(label=>({label})),axes:[null,null,up],size:[scale,scale,scale],lower:{start:3}};
 const measure={kind:'cat',roles:fit.nodes.map(()=>({share:.33,radius:.2}))};
 const weights=[1,0,0,0,1,0,0,0,1,0,0,0],owners=[contact?1:0,0,0,0,1,0,0,0,2,0,0,0];
 return orbitBreathPlan10(fit,measure,{rest:[...p,...q,...r],weights,owners});
}
test('Expansion avoids grounded skin and is independent of orientation and units',()=>{
 const free=plan(2,20,false);
 assert.equal(free.count,7);
 assert.equal(free.slots[0].i,1);
 assert.ok(free.slots[0].gain>0);
 assert.deepEqual(free.slots,plan(1,.1,false).slots);
 assert.deepEqual(plan(0,1,true).slots.map(s=>s.i),[2]);
});
test('Frozen tissue offsets validate scale, slot, lift, finiteness and uniqueness',()=>{
 const fit=plan(2,1,false);
 const row=[1,1.004,.0005];
 assert.deepEqual(orbitFrozen10([row],fit),[row]);
 for(const bad of [[row,row],[[0,1,0]],[[3,1,0]],[[1,1.1,0]],[[1,1,.1]],[[1,NaN,0]],[[1,1]],{}])assert.equal(orbitFrozen10(bad,fit),null);
});
