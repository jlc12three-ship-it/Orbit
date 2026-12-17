'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {orbitPedestal}=require('../scripts/rig-pedestal.cjs');

// Round foot of radius 5 on the plane z=-3. The vertical column stands
// on the upper shelf z=-2. An annular shelf gives a single closed shell.
function model({sides=32,gap=0,dx=0,stretch=1,closed=true,bare=false,cutSide=false}={}){
 const rest=[];
 const tri=(a,b,c)=>rest.push(...a,...b,...c);
 function ring(index,height,radius,delta=0){
  const t=index*2*Math.PI/sides;
  return [radius*stretch*Math.cos(t)+delta,radius*Math.sin(t),height];
 }
 for(let i=0;i<sides;i++){
  const a=ring(i,-3,5),b=ring(i+1,-3,5),c=ring(i,-2,5),d=ring(i+1,-2,5);
  const e=ring(i,-2+gap,.85,dx),f=ring(i+1,-2+gap,.85,dx);
  const g=ring(i,13,.4,dx),h=ring(i+1,13,.4,dx);
  tri([0,0,-3],b,a);
  if(!cutSide){tri(a,b,c);tri(c,b,d);}
  if(closed||bare){
   tri([0,0,-2],c,d);
   if(!bare)tri([dx,0,-2+gap],f,e);
  }else{
   tri(e,c,d);tri(f,e,d);
  }
  if(!bare){tri(e,f,g);tri(f,h,g);tri([dx,0,13],g,h);}
 }
 return new Float32Array(rest);
}

test('pedestal recognises a fused column and an overlapping print shell',()=>{
 for(const closed of [true,false]){
  const points=model({closed}),copy=points.slice();
  const result=orbitPedestal(points);
  assert.ok(result);
  assert.ok(Math.abs(result.floor+3)<1e-5);
  assert.ok(Math.abs(result.top+2)<1e-5);
  assert.ok(Math.abs(result.radius-5)<.03);
  assert.ok(result.up[2]>.99999);
  assert.ok(Math.hypot(result.center[0],result.center[1],result.center[2]+3)<1e-5);
  assert.ok(result.confidence>.9&&result.confidence<=1);
  assert.deepEqual(points,copy);
 }
});

test('tilt, translation, scale, reversed winding and a bad up hint preserve the physical shelf',()=>{
 const pts=model({closed:false});
 const n=[-.8,.36,-.48],a=[.6,.48,-.64],b=[0,-.8,-.6];
 for(const scale of [1e-3,2,178]){
  const shift=[32,-17,5].map(v=>v*scale);
  const moved=new Float32Array(pts.length);
  for(let i=0;i<pts.length;i+=3)for(let k=0;k<3;k++){
   moved[pts.length-i-3+k]=shift[k]+scale*(a[k]*pts[i]+b[k]*pts[i+1]+n[k]*pts[i+2]);
  }
  const found=orbitPedestal(moved,[0,0,1]);
  assert.ok(found);
  assert.ok(found.up.reduce((s,x,i)=>s+x*n[i],0)>.99999);
  const d=shift.reduce((s,x,i)=>s+x*n[i],0);
  assert.ok(Math.abs(found.floor-d+3*scale)<scale*.0001);
  assert.ok(Math.abs(found.top-found.floor-scale)<scale*.0001);
 }
});

test('a detached plate, unsupported shell, square or oval and isolated disk decline',()=>{
 for(const options of [{gap:.5},{dx:9},{cutSide:true},{sides:4},{stretch:1.4},{bare:true}]){
  assert.equal(orbitPedestal(model(options)),null,JSON.stringify(options));
 }
});

test('degenerate, malformed, empty and non-finite geometry decline safely',()=>{
 const broken=model();
 broken[98]=NaN;
 for(const p of [null,[],model().slice(1),new Float32Array(900),broken]){
  assert.equal(orbitPedestal(p),null);
 }
});

test('function remains self-contained when copied into the generated viewer',()=>{
 const injected=Function('return ('+orbitPedestal.toString()+')')();
 assert.deepEqual(injected(model()),orbitPedestal(model()));
});
