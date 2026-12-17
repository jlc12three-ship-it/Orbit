const test = require('node:test');
const assert = require('node:assert/strict');
const {orbitBasicRig,orbitBasicWeights,orbitBasicFrame,orbitBasicAngles} = require('../scripts/rig-basic-idle.cjs');

function box(halfWidth=.4,lean=.13) {
  const corners=[];
  for (const z of [0,1]) for (const y of [-.17,.17]) for (const x of [-halfWidth,halfWidth])
    corners.push([x+lean*z,y,z]);
  const faces=[[0,2,3,1],[4,5,7,6],[0,1,5,4],[4,6,2,0],[1,3,7,5],[2,6,7,3]];
  return faces.flatMap(([a,b,c,d])=>[a,b,c,a,c,d].map(i=>corners[i]));
}
function near(actual,expected,tol=1e-6) {
  assert.equal(actual.length,expected.length);
  actual.forEach((x,i)=>assert.ok(Math.abs(x-expected[i])<tol,'expected '+expected[i]+', got '+x));
}

test('basic idle handles invalid or degenerate geometry conservatively',()=>{
  for (const surface of [[],[1,2,3,4,5,6,7,8],Array(18).fill(1),[0,0,0, 1,0,0, 1,1,0],
    [0,0,0, 1,2,3, 2,4,6],[...box().flat(),1,0,0,0,0,NaN,1,2,3]]) {
    assert.equal(orbitBasicRig(surface),null);
  }
  assert.equal(orbitBasicRig(box().flat(),[0,0,0]),null);
  assert.equal(orbitBasicFrame([]),null);
  assert.throws(()=>orbitBasicWeights([0,0,0],{}),/controls/);
  near(orbitBasicAngles(2,1,1,null),[0,0,0]);
});

test('five basic controls survive a tipped, rescaled and reordered mesh',()=>{
  const xyz=box();
  const rig=orbitBasicRig(xyz.flat());
  const transform=([x,y,z])=>[3*z+5,3*x-2,3*y+4];
  const variant=orbitBasicRig(xyz.slice().reverse().map(transform).flat(),[2,0,0]);
  assert.equal(variant.height,3);
  assert.equal(rig.points.filter(Boolean).length,5);
  assert.deepEqual([0,1,2,15,16].map(i=>rig.parents[i]),[-1,0,1,1,1]);
  for (const id of [0,1,2,15,16]) near(variant.points[id],transform(rig.points[id]));
  const controls=orbitBasicFrame(JSON.parse(JSON.stringify(variant.points)));
  near(controls.up,[1,0,0]);
  near(controls.side,variant.side);
});

test('subdividing just one triangle leaves the control frame unchanged',()=>{
  const [a,b,c,...rest]=box();
  const midpoint=a.map((v,i)=>(v+b[i]+c[i])/3);
  const rig=orbitBasicRig([a,b,c,...rest].flat());
  const dense=orbitBasicRig([a,b,midpoint,b,c,midpoint,c,a,midpoint,...rest].flat());
  for (const id of [0,1,2,15,16]) near(rig.points[id],dense.points[id]);
});

test('symmetric footprints keep the same side labels when faces reorder',()=>{
  for (const width of [.17,.4,60]) {
    const triangles=box(width,0);
    const rig=orbitBasicRig(triangles.flat());
    for (let n=3;n<triangles.length;n+=3) {
      const offset=triangles.slice(n).concat(triangles.slice(0,n));
      const reordered=orbitBasicRig(offset.flat());
      near(reordered.side,rig.side);
    }
  }
});

test('worker-safe weighting preserves contacts, explicit attachments and a continuous field on reload',()=>{
  const rig=orbitBasicRig(box().flat());
  const row=Float32Array.from(Array.from({length:101},(_,k)=>[.05,0,k/100]).flat());
  const rigid=new Int8Array(101).fill(-1);
  rigid[100]=15;
  const {owners,weights}=orbitBasicWeights(row,rig,rigid);
  const worker=Function('return '+orbitBasicWeights.toString())();
  const loaded=worker(row,{points:rig.points},rigid);
  assert.deepEqual(loaded,{owners,weights});
  let previous;
  for(let k=0;k<=100;k++) {
    const field=new Float64Array(17);
    for(let j=0;j<4;j++) {
      const pos=k*4+j;
      assert.ok([0,1,2,15,16].includes(owners[pos]));
      assert.ok(weights[pos]>=0);
      if (j) assert.ok(weights[pos-1]>=weights[pos]);
      field[owners[pos]]+=weights[pos];
    }
    near([field.reduce((a,b)=>a+b,0)],[1]);
    if (k<=10) near([field[0]],[1]);
    if (previous && k!==100) near(field,previous,.075);
    previous=field;
  }
  assert.equal(previous[15],1);
});

// CPU reference for Orbit's local XYZ Euler rotations and parent transforms.
function deform(p, rig, t, amount) {
  const {owners,weights}=orbitBasicWeights(p,rig);
  const out=[0,0,0];
  for (let slot=0;slot<4;slot++) {
    let q=p;
    for(let i=owners[slot];i>=0;i=rig.parents[i]) {
      const pivot=rig.points[i],angles=orbitBasicAngles(i,t,amount,rig);
      q=q.map((v,k)=>v-pivot[k]);
      for (let axis=2;axis>=0;axis--) {
        const a=(axis+1)%3,b=(axis+2)%3;
        const r=angles[axis]*Math.PI/180,c=Math.cos(r),s=Math.sin(r);
        [q[a],q[b]]=[q[a]*c-q[b]*s,q[a]*s+q[b]*c];
      }
      q=q.map((v,k)=>v+pivot[k]);
    }
    for (let k=0;k<3;k++) out[k]+=weights[slot]*q[k];
  }
  return out;
}

test('breathing widens and lifts the centre while the contact band stays fixed',()=>{
  const rig=orbitBasicRig(box(.4,0).flat());
  const left=[-.19,0,.55], right=[.19,0,.55], anchor=[.1,.05,.075];
  for(let f=0;f<=60;f++) near(deform(anchor,rig,f/12,1),anchor);
  near(deform(left,rig,0,.32),left);
  near(deform(left,rig,4.8,.32),left);
  near(deform(left,rig,1,0),left);
  const inhale=deform(right,rig,1.2,.32);
  const exhale=deform(right,rig,3.6,.32);
  assert.ok(inhale[2]>right[2] && exhale[2]<right[2]);
  assert.ok(inhale[0]>right[0] && exhale[0]<right[0]);
  assert.ok(deform(left,rig,1.2,.32)[0]<left[0]);
  const wide=orbitBasicRig(box(60,0).flat());
  assert.ok(Math.abs(deform([0,0,.55],wide,1.2,1)[2]-.55)<.02);
});
