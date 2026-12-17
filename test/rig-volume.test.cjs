const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');
const {
  buildRigVolume, getRigVolume, rigVolumeDepth, rigMedialPoint, buildRigGeodesics
} = require('../scripts/rig-volume.cjs');
const { computeRigWeights } = require('../scripts/rig-weight-kernel.cjs');

function box(lo, hi) {
  const [x,y,z]=lo, [u,v,w]=hi;
  const vertices=Float32Array.of(x,y,z, u,y,z, u,v,z, x,v,z, x,y,w, u,y,w, u,v,w, x,v,w);
  const index=Uint16Array.of(0,1,2, 0,2,3, 4,5,6, 4,6,7, 0,1,5, 0,5,4,
    1,2,6, 1,6,5, 2,3,7, 2,7,6, 3,0,4, 3,4,7);
  return {vertices,index,soup:Array.from(index).flatMap(i=>Array.from(vertices.slice(i*3,i*3+3)))};
}

function bentMesh() {
  // Two nearby limbs share a bridge only at the top.
  return Float32Array.from([
    ...box([-1,0,-.45],[-.1,3,.45]).soup,
    ...box([.1,0,-.45],[1,3,.45]).soup,
    ...box([-1,3,-.45],[1,3.7,.45]).soup
  ]);
}

function proxy(volume) {
  const rest=Float32Array.of(-.1,.5,0, .1,.5,0, -.1,.5,0, -.1,.5,0);
  const segments=[-.75,.28].map((x,i)=>({
    i, start:{x,y:.1,z:0}, delta:{x:0,y:2.8,z:0}, len:2.8**2
  }));
  return {
    useVolume:true,rigVolume:volume,segments,rest,vertexCount:4,span:4.3,
    jointCount:2,joints:[{i:0},{i:1}],parents:[-1,0],activeRig:'humanoid',
    rigidOwners:Int8Array.of(-1,-1,1,-1),availableLegSegments:[],tailJoints:[],
    thighGate:-Infinity,shinGate:-Infinity
  };
}

const weight=(out,vertex,joint)=>Array.from(out.owners.slice(vertex*4,vertex*4+4))
  .reduce((sum,id,k)=>sum+(id===joint?out.weights[vertex*4+k]:0),0);

test('indexed and soup surfaces produce the same solid despite winding and shared diagonals', () => {
  const {vertices,index,soup}=box([-1,-1,-1],[1,1,1]);
  const grid=buildRigVolume(vertices,index,{resolution:30});
  assert.equal(grid.count,30**3);
  assert.deepEqual(grid,buildRigVolume(Float32Array.from(soup),null,{resolution:30}));
  assert.equal(rigVolumeDepth(grid,[0,0,0]),1);
  assert.ok(rigVolumeDepth(grid,{x:.9,y:0,z:0})<.2);
  assert.equal(rigVolumeDepth(grid,[1.4,0,0]),0);
  const ridge=rigMedialPoint(structuredClone(grid),[0,.5,0],.58);
  assert.ok(Math.hypot(...ridge)<grid.step);
  assert.equal(rigMedialPoint(grid,[2,0,0],.1),null);
});

test('volume queries preserve a true cavity and do not jump across a gap', () => {
  const shell=buildRigVolume(Float32Array.from([
    ...box([-1,-1,-1],[1,1,1]).soup, ...box([-.5,-.5,-.5],[.5,.5,.5]).soup
  ]));
  assert.equal(rigVolumeDepth(shell,[0,0,0]),0);
  assert.ok(rigVolumeDepth(shell,[.75,0,0])>0);
  const grid=buildRigVolume(bentMesh());
  assert.equal(rigVolumeDepth(grid,[0,.5,0]),0);
  assert.ok(rigMedialPoint(grid,[-.15,.5,0],.8)[0]<-.15);
});

test('empty, unbounded, flat, damaged and unsupported scans fall back cleanly', () => {
  assert.equal(buildRigVolume([]),null);
  const {vertices,index}=box([0,0,0],[1,1,1]);
  assert.equal(buildRigVolume(vertices,[...index,0,1,88]),null);
  assert.equal(buildRigVolume(vertices,index.slice(0,12)),null);
  assert.equal(buildRigVolume(box([-1,0,-1],[1,0,1]).soup),null);
  vertices[3]=NaN;
  assert.equal(buildRigVolume(vertices,index),null);
  assert.equal(rigVolumeDepth(null,[0,0,0]),0);
  const grid=buildRigVolume(bentMesh());
  const inputs=proxy(grid);
  inputs.segments[0].start.x=-80;
  assert.equal(buildRigGeodesics(grid,inputs.segments,inputs.jointCount),null);
});

test('reusing the same geometry invalidates the cache on array or position version change', () => {
  const {vertices,index}=box([0,0,0],[1,1,1]);
  const position={array:vertices,version:0,itemSize:3};
  const geometry={attributes:{position},index:{array:index,version:0}};
  const first=getRigVolume(geometry);
  assert.ok(first);
  assert.equal(getRigVolume(geometry),first);
  position.version++;
  const second=getRigVolume(geometry);
  assert.notEqual(second,first);
  position.array=position.array.slice();
  assert.notEqual(getRigVolume(geometry),second);
});

test('through-solid skin attenuates leakage across a gap and preserves duplicate and rigid vertices', () => {
  const input=proxy(buildRigVolume(bentMesh()));
  const old=computeRigWeights({...input,useVolume:false});
  assert.ok(weight(old,0,1)>.6);
  const result=computeRigWeights(input);
  assert.ok(weight(result,0,0)>.9);
  assert.ok(weight(result,1,1)>.9);
  assert.equal(weight(result,2,1),1);
  assert.equal(weight(result,3,0),weight(result,0,0));
  assert.equal(result.volumeStats.seeded,2);
  assert.equal(result.volumeStats.influenced,3);
  for(let i=0;i<4;i++) assert.ok(Math.abs(weight(result,i,0)+weight(result,i,1)-1)<1e-6);
});

test('disabled volume and unavailable interior preserve legacy owner and weight bytes', () => {
  const input=proxy(null);
  const legacy=computeRigWeights({...input,useVolume:false});
  for (const result of [computeRigWeights(input),computeRigWeights({...input,rigVolume:undefined})]) {
    assert.deepEqual(result.owners,legacy.owners);
    assert.deepEqual(result.weights,legacy.weights);
    assert.equal(result.volumeStats.influenced,0);
  }
});

test('the generated binding worker and synchronous kernel agree on structured-clone input', () => {
  const runtime=fs.readFileSync(require.resolve('../renderer/viewer-runtime.js'),'latin1');
  const prepared=require('../scripts/prepare-rig-worker.cjs')(runtime);
  const start=prepared.indexOf('const url=URL.createObjectURL(new Blob([',prepared.indexOf('function bindPoseMesh('));
  const script=prepared.slice(start).split('new Blob([')[1].split("],{type:'text/javascript'}")[0];
  const replies=[];
  const self={postMessage:r=>replies.push(r)};
  vm.runInNewContext(JSON.parse(script),{self});
  const input=proxy(buildRigVolume(bentMesh()));
  const expected=computeRigWeights(input);
  self.onmessage({data:structuredClone(input)});
  const actual=replies.at(-1);
  assert.equal(actual.error,undefined);
  assert.deepEqual(Array.from(actual.owners),Array.from(expected.owners));
  assert.deepEqual(Array.from(actual.weights),Array.from(expected.weights));
});

test('a quarter turn preserves the sampled interior on unequal short axes', () => {
  const rest=bentMesh(), rotated=rest.slice();
  for (let i=0; i<rest.length; i+=3) {
    rotated[i]=rest[i+2];
    rotated[i+2]=-rest[i];
  }
  const a=buildRigVolume(rest), b=buildRigVolume(rotated);
  assert.equal(a.count,b.count);
  assert.equal(a.nx,b.nz);
  assert.equal(a.nz,b.nx);
  for (let z=0; z<a.nz; z++) for (let y=0; y<a.ny; y++) for (let x=0; x<a.nx; x++) {
    assert.equal(a.depth[x+a.nx*(y+a.ny*z)],b.depth[z+b.nx*(y+b.ny*(a.nx-1-x))]);
  }
});

test('an unseeded detached component keeps its original binding', () => {
  const volume=buildRigVolume(Float32Array.from([
    ...bentMesh(), ...box([1.4,0,-.3],[1.9,1,.3]).soup
  ]));
  const input=proxy(volume);
  input.rest.set([1.6,.5,0],0);
  const old=computeRigWeights({...input,useVolume:false});
  const result=computeRigWeights(input);
  assert.equal(result.volumeStats.seeded,2);
  assert.equal(weight(old,0,1),weight(result,0,1));
});
