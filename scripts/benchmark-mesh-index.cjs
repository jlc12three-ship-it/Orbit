'use strict';
// Compare an untouched release checkout to the current checkout.
const path=require('node:path'),assert=require('node:assert/strict');
const {performance}=require('node:perf_hooks');
const base=path.resolve(process.argv[2]||'../baseline');
const old=require(path.join(base,'scripts/mesh-picking.cjs')).buildMeshPickingIndex;
const next=require('./mesh-picking.cjs').buildMeshPickingIndex;
const w=400,h=400,p=new Float32Array((w+1)*(h+1)*3),idx=new Uint32Array(w*h*6);
let at=0;
for(let y=0;y<=h;y++)for(let x=0;x<=w;x++){
  const i=(y*(w+1)+x)*3;p[i]=x;p[i+1]=y;p[i+2]=Math.sin(x*.1)*Math.cos(y*.1);
}
for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*(w+1)+x;idx.set([i,i+1,i+w+1,i+1,i+w+2,i+w+1],at);at+=6;}
const pos={array:p,count:p.length/3,getX:i=>p[i*3],getY:i=>p[i*3+1],getZ:i=>p[i*3+2]};
const index={count:idx.length,getX:i=>idx[i]};
assert.deepEqual(old(pos,index),next(pos,index));
const samples={before:[],after:[]};
for(let i=0;i<7;i++)for(const [fn,items] of i%2?[[next,samples.after],[old,samples.before]]:[[old,samples.before],[next,samples.after]]){
  const start=performance.now();fn(pos,index);items.push(performance.now()-start);
}
const median=x=>[...x].sort((a,b)=>a-b)[3];
const before=median(samples.before),after=median(samples.after);
console.log(JSON.stringify({node:process.version,platform:process.platform,triangles:idx.length/3,identicalTree:true,beforeMs:before,afterMs:after,speedup:before/after,samples},null,2));
