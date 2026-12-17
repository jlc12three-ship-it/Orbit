'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {orbitSolveSupport6,orbitTransfer6,orbitLowerFit}=require('../scripts/rig-plant.cjs');
// A minimal geometric reference independent of the renderer and WebGL.
class V{
 constructor(x,y,z){Object.assign(this,{x,y,z});}
 clone(){return new V(this.x,this.y,this.z);}
 addScaledVector(v,s){this.x+=v.x*s;this.y+=v.y*s;this.z+=v.z*s;return this;}
 add(v){return this.addScaledVector(v,1);}
 sub(v){return this.addScaledVector(v,-1);}
 multiplyScalar(s){this.x*=s;this.y*=s;this.z*=s;return this;}
 dot(v){return this.x*v.x+this.y*v.y+this.z*v.z;}
 lengthSq(){return this.dot(this);}
 length(){return Math.sqrt(this.lengthSq());}
 normalize(){return this.multiplyScalar(1/(this.length()||1));}
}
function support(x,y,bend=0){
 const h=new V(x,y,1),c=new V(x,y,0),k=new V(x,y+bend,.53),pole=new V(0,1,0);
 const thigh=k.clone().sub(h),shin=c.clone().sub(k);
 return {h,k,c,pole,a:thigh.length(),b:shin.length(),thigh:thigh.normalize(),shin:shin.normalize()};
}
const up=new V(0,0,1);
test('all stance profiles return to rest and repeat at eight seconds',()=>{
 for(const style of ['brace','balance','soft'])for(const clip of ['life','alert','calm','stretch','look']){
  for(const t of [-8,0,8,16])assert.equal(orbitTransfer6(t,style,clip,1),null);
  assert.deepEqual(orbitTransfer6(2.25,style,clip,1),orbitTransfer6(10.25,style,clip,1));
  assert.equal(orbitTransfer6(1,style,clip,0),null);
 }
 assert.equal(orbitTransfer6(2,'off','life',1),null);
});
test('eight unilateral chains keep both segment lengths without a pole flip',()=>{
 const legs=Array.from({length:8},(_,i)=>support(i%2?1:-1,Math.floor(i/2),i*.023));
 for(let frame=1;frame<192;frame++){
  const d=new V(...orbitTransfer6(frame/24,'soft','look',1));
  const out=orbitSolveSupport6(legs,up,d);
  assert.ok(out?.solved.length===8);
  out.solved.forEach(({hip,knee},i)=>{
   const {h,c,a,b}=legs[i];
   assert.ok(Math.abs(hip.clone().sub(knee).length()-a)<1e-9);
   assert.ok(Math.abs(c.clone().sub(knee).length()-b)<1e-9);
   assert.ok(hip.clone().sub(h).sub(out.offset).length()<1e-10);
   assert.ok(knee.y>=Math.min(hip.y,c.y)-1e-9);
  });
 }
});
test('unreachable offsets are reduced and zero-length chains are refused',()=>{
 const l=support(1,2);
 const out=orbitSolveSupport6([l],up,new V(10,1,-.5));
 assert.ok(out&&out.offset.length()<1);
 assert.equal(orbitSolveSupport6([{...l,b:0}],up,new V(1,0,0)),null);
});
test('no contact evidence preserves the input rig',()=>{
 const fit={key:'mantle',nodes:[{label:'Body',parent:-1,pivot:[.5,.5,.5]}]};
 const before=JSON.stringify(fit);
 orbitLowerFit(fit,new Float32Array(900));
 assert.equal(JSON.stringify(fit),before);
});
test('balance sway eases into full reach while leaving rest and ordinary motion intact',()=>{
 const legs=[support(1,0,.025),support(-1,0,.03)];
 const limit=legs[0].a+legs[0].b-1,band=.0005;
 const base=v=>orbitSolveSupport6(legs,up,new V(0,0,v));
 const eased=v=>orbitSolveSupport6(legs,up,new V(0,0,v),band);
 for(const y of [0,-.04,limit-band*1.001])assert.deepEqual(eased(y),base(y));
 assert.ok(Math.abs(base(.01).offset.z-limit)<1e-10);
 const poses=[];
 for(let i=0;i<=400;i++){
  const y=limit+band*(i-200)/100;
  const q=eased(y);poses.push(q.offset.z);
  assert.ok(limit-q.offset.z>=.4999*band&&q.offset.z<=y+1e-12);
  for(const [j,l] of legs.entries()){
   const {hip,knee}=q.solved[j];
   assert.ok(Math.abs(hip.clone().sub(knee).length()-l.a)<1e-10);
   assert.ok(Math.abs(knee.clone().sub(l.c).length()-l.b)<1e-10);
   assert.ok(knee.y>0);
  }
 }
 for(let i=1;i<poses.length;i++){
  const d=poses[i]-poses[i-1];
  assert.ok(d>=-1e-12&&d<=band*.010001);
  if(i>=2)assert.ok(Math.abs(poses[i]-2*poses[i-1]+poses[i-2])<.0002*band);
 }
});
test('balance reserve respects the resting bend on nearly straight supports',()=>{
 for(const bend of [0,.0005,.001,.008]){
  const legs=[support(0,0,bend)];
  const rest=orbitSolveSupport6(legs,up,new V(0,0,0),.01);
  assert.deepEqual(rest,orbitSolveSupport6(legs,up,new V(0,0,0)));
 }
});
