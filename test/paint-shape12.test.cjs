const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {classifyShape12}=require('../scripts/paint-shape12.cjs');

// Revolve a radius profile to obtain a regular triangulated test sculpt.
function spindle(radius,{steps=81,sides=36}={}){
  const points=[],faces=[];
  for(let i=0;i<steps;i++){
    const u=i/(steps-1)*2-1;
    for(let j=0;j<sides;j++){
      const theta=2*Math.PI*j/sides,r=radius(Math.abs(u));
      points.push(u*.5,r*Math.sin(theta),r*Math.cos(theta));
      if(i>0){
        const a=i*sides+j,b=i*sides+(j+1)%sides;
        faces.push(a-sides,a,b,b,b-sides,a-sides);
      }
    }
  }
  return {positions:Float32Array.from(points),index:Uint32Array.from(faces)};
}
const paired=()=>spindle(x=>.04+.17*Math.exp(-((x/.225)**2))+.049*Math.exp(-(((x-.80)/.135)**2)));
function split({positions,index}){
  const out=new Float32Array(index.length*3);
  for(let i=0;i<index.length;i++)for(let k=0;k<3;k++)out[3*i+k]=positions[3*index[i]+k];
  return out;
}
function assertBranches(input,result,axis=0){
  assert.equal(result.parts.length,3);
  assert.deepEqual(Array.from(result.parts,p=>p.key),['body','branch','branch']);
  assert.equal(result.parts[1].tone,result.parts[2].tone);
  const n=input.positions.length/3;
  assert.equal(n,result.ids.length);
  assert.equal(n,result.parts.reduce((a,p)=>a+p.count,0));
  assert.equal(result.mix.length,n);assert.equal(result.alternate.length,n);
  const first=result.ids[0],last=result.ids[n-1];
  assert.ok(first&&last&&first!==last);
  assert.ok(result.mix.some(w=>w>0));
  for(let i=0;i<n;i++){
    const x=input.positions[3*i+axis]*Math.sign(-input.positions[axis]),id=result.ids[i];
    if(x<-.35)assert.equal(id,first);
    if(x>.35)assert.equal(id,last);
    if(Math.abs(x)<.14)assert.equal(id,0);
    assert.ok(result.mix[i]<=127);
    assert.ok(result.alternate[i]<result.parts.length);
    if(result.mix[i])assert.notEqual(result.alternate[i],id);
  }
}
test('unrigged sculpt isolates two pinched ends with separate IDs and a shared suggested paint',()=>{
  const input=paired();
  const result=classifyShape12(input);
  assertBranches(input,result);
  assert.deepEqual(result,classifyShape12(input));
});
test('STL seams are consistent and the worker needs no renderer globals',()=>{
  const indexed=paired(),input={positions:split(indexed)};
  const result=vm.runInNewContext('('+classifyShape12+')(input)',{input});
  assertBranches(input,result);
  const first=new Map();
  for(let i=0;i<indexed.index.length;i++){
    const v=indexed.index[i];
    if(!first.has(v))first.set(v,i);
    const q=first.get(v);
    assert.equal(result.ids[q],result.ids[i]);
    assert.equal(result.mix[q],result.mix[i]);
    assert.equal(result.alternate[q],result.alternate[i]);
  }
});
test('an unlabelled branch follows a rotated mesh and changing print units',()=>{
  const input=paired();
  for(let i=0;i<input.positions.length;i+=3){
    const a=input.positions[i];
    input.positions[i]=input.positions[i+2];input.positions[i+2]=-a;
  }
  assertBranches(input,classifyShape12(input),2);
  input.positions=input.positions.map(v=>v*2048+50);
  const output=classifyShape12(input);
  assert.equal(output.parts.length,3);
  assert.equal(output.ids[40*36],0);
  assert.ok(output.ids[0]&&output.ids.at(-1)&&output.ids[0]!==output.ids.at(-1));
});
test('a separate named part cannot form branches or contribute to local blending',()=>{
  const first=split(paired()),n=first.length/3;
  const positions=new Float32Array(first.length*2),shellIds=new Uint16Array(2*n);
  positions.set(first);positions.set(first.map(v=>v+100),first.length);
  shellIds.fill(9,0,n);shellIds.fill(4,n);
  const result=classifyShape12({positions,shellIds,bodyId:9});
  assert.equal(result.parts.length,3);
  assert.ok(result.ids.slice(n).every(x=>!x));
  assert.ok(result.mix.slice(n).every(x=>!x));
  assert.ok(result.ids.slice(0,n).some(Boolean));
});
test('ambiguous sphere, slender ellipsoid, uniform tube, capsule, cone and flat mesh remain untouched',()=>{
  for(const radius of [
    x=>.5*Math.sqrt(1-x*x),
    x=>.15*Math.sqrt(1-x*x),
    ()=>.07,
    x=>x<.9?.065:.065*Math.sqrt(Math.max(0,1-((x-.9)/.1)**2)),
    x=>.15*(1-x)
  ])assert.equal(classifyShape12(spindle(radius)),null);
  const flat=paired();
  for(let i=2;i<flat.positions.length;i+=3)flat.positions[i]=0;
  assert.equal(classifyShape12(flat),null);
});
test('empty, damaged and degenerate paint inputs decline shape suggestions safely',()=>{
  assert.equal(classifyShape12({positions:new Float32Array(0)}),null);
  assert.equal(classifyShape12({positions:new Float32Array(1800)}),null);
  const shape=paired();
  assert.equal(classifyShape12({...shape,shellIds:new Uint8Array(1)}),null);
  shape.index[2]=shape.positions.length;
  assert.equal(classifyShape12(shape),null);
  shape.index[2]=0;shape.positions[3]=NaN;
  assert.equal(classifyShape12(shape),null);
});
test('curved appendages can approach each other without merging their paint zones',()=>{
  const input=paired(),p=input.positions;
  // Bend the sculpt into a nearly closed horseshoe. Its tips are close in
  // space but lie far apart along the surface. Neither touches the other.
  for(let k=0;k<p.length;k+=3){
    const radius=.245+p[k+1],theta=6*p[k];
    p[k]=radius*Math.sin(theta);p[k+1]=radius*Math.cos(theta);
  }
  const out=classifyShape12(input);
  assert.equal(out.parts.length,3);
  const left=out.ids[0],right=out.ids[80*36];
  assert.ok(left&&right&&left!==right);
  for(let j=0;j<36;j++){
    assert.equal(out.ids[j],left);
    assert.equal(out.ids[80*36+j],right);
    assert.equal(out.ids[40*36+j],0);
  }
});
