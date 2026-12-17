const test = require('node:test');
const assert = require('node:assert/strict');
const { orbitPairedGuide } = require('../scripts/rig-pairs.cjs');

// Anonymous strips of triangles. Caps are intentionally open and each
// triangle has independent corners, as in a nonindexed STL mesh.
function figure({hat=true,foot=1,asym=false,torso=true,missing=false}={}) {
  const xyz=[], parts=[];
  function strip(label,point) {
    const ring=(u,v)=>point(u/8,Math.cos(v*Math.PI/4),Math.sin(v*Math.PI/4));
    for (let i=0;i<8;i++) for (let j=0;j<8;j++) {
      const k=(j+1)%8;
      const a=ring(i,j),b=ring(i,k),c=ring(i+1,j),d=ring(i+1,k);
      xyz.push(...a,...b,...c,...b,...c,...d);
      for (let i=0;i<6;i++) parts.push(label);
    }
  }
  for (const s of [-1,1]) {
    const side=s===-1?'Left ':'Right ';
    if (!(s===1 && missing)) {
      const depth=(asym && s===1) ? .23 : .09;
      strip(side+'Hand',(t,c,v)=>[s*(.1+.8*t),depth*c,1.2+.08*v]);
    }
    strip(side+'Toes',(t,c,v)=>[s*.18+.095*c,.1*v+foot*.11*Math.max(0,1-4*t),.55*t]);
  }
  if (torso) strip('Body',(t,c,v)=>[.34*c,.23*v,.4+.88*t]);
  strip('Head',(t,c,v)=>[.4*c,.35*v,1.17+.76*t]);
  if (hat) {
    strip('Hat',(t,c,v)=>[.82*c*(1-.8*t),.72*v*(1-.8*t),1.61+1.04*t]);
    for (const [z,label] of [[2.1,'Hat'],[1.25,'Other'],[1.5,'Face']]) {
      // Cap trim, a collar detail and a detached face component.
      const point=i=>[.1*Math.cos(i),.28+.1*Math.sin(i),z];
      for(let i=0;i<8;i++) {
        xyz.push(...point(i),...point((i+1)%8),0,.28,z+.05);
        parts.push(label,label,label);
      }
    }
  }
  return {p:Float32Array.from(xyz),parts};
}

test('paired fitting produces a complete named guide and independent movement witnesses',()=>{
  const {p,parts}=figure();
  const original=p.slice();
  // Mirror the production injection path and catch accidental module captures.
  const solve=Function('"use strict";return ('+orbitPairedGuide.toString()+')')();
  const fit=solve(p);
  assert.ok(fit);
  assert.deepEqual(p,original);
  assert.equal(Object.keys(fit.points).length,23);
  assert.ok(fit.mirrorError<1e-6);
  assert.ok(fit.up[2]>.99 && fit.front[1]>.99 && fit.right[0]>.99);
  assert.ok(fit.points.Head[2]>1.25 && fit.points.Head[2]<1.8);
  assert.ok(fit.points['Left Elbow'][0]<fit.points['Left Shoulder'][0]);
  assert.ok(fit.points['Right Elbow'][0]>fit.points['Right Shoulder'][0]);
  for (const label of ['Head','Left Hand','Right Hand','Left Toes','Right Toes']) {
    const ids=fit.evidence[label];
    assert.ok(ids.length>0 && ids.length<=64);
    assert.ok(ids.every(i=>parts[i]===label));
  }
  assert.deepEqual([...fit.rigidHead],parts.flatMap((part,i)=>['Head','Hat','Face'].includes(part)?[i]:[]));
  const plain=figure({hat:false});
  assert.deepEqual([...orbitPairedGuide(plain.p).rigidHead],plain.parts.flatMap((part,i)=>part==='Head'?[i]:[]));
});

test('joint labels, coordinates and shell remain stable after arbitrary rotation, scaling and reordering',()=>{
  const {p}=figure();
  const reference=orbitPairedGuide(p);
  const turn=([x,y,z])=>[.8*x-.6*y,.48*x+.64*y-.6*z,.36*x+.48*y+.8*z];
  for (const scale of [.0003,7,12000]) {
    const pose=v=>turn(v).map((x,i)=>scale*(x+i-1));
    const next=new Float32Array(p.length);
    for (let j=0;j<p.length;j+=3) next.set(pose(p.subarray(j,j+3)),p.length-3-j);
    const rotated=orbitPairedGuide(next);
    assert.ok(rotated);
    for (const [joint,point] of Object.entries(reference.points)) {
      const distance=Math.hypot(...pose(point).map((x,i)=>x-rotated.points[joint][i]));
      assert.ok(distance<scale*.0001,joint+' drift '+distance/scale);
    }
    assert.equal(rotated.rigidHead.length,reference.rigidHead.length);
  }
});

test('ambiguous forward, mismatched arms and disconnected props defer to the other solvers',()=>{
  for (const input of [{foot:0},{asym:true},{missing:true},{torso:false}]) {
    assert.equal(orbitPairedGuide(figure(input).p),null);
  }
  const reversed=orbitPairedGuide(figure({foot:-1}).p);
  assert.ok(reversed.front[1]<-.99 && reversed.right[0]<-.99);
  assert.ok(reversed.points['Left Hand'][0]>0);
});

test('paired fitting returns null for incomplete, nonfinite, collapsed and oversize inputs',()=>{
  const {p}=figure();
  p[0]=NaN;
  for (const value of [null,p,p.slice(1),new Float32Array(9000),new Float32Array(150001*9)]) {
    assert.equal(orbitPairedGuide(value),null);
  }
});
