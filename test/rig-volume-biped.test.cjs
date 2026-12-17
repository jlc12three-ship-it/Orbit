const assert=require('node:assert/strict');
const {test}=require('node:test');
const {orbitVolumeBiped}=require('../scripts/rig-volume-biped.cjs');

// A block figure with staggered feet, a forward head and two arm paths
// joined at the shoulder band. The fixture is an interior field, not a mesh.
function upright({arms=2, feet=2, rotate=p=>p, scale=1}={}) {
  const n=56, depth=new Uint8Array(n**3);
  function solid(x,y,z,w,l,h) {
    for(let a=0;a<w;a++) for(let b=0;b<l;b++) for(let c=0;c<h;c++){
      const [i,j,k]=rotate([x+a,y+b,z+c]);
      const id=i+n*(j+n*k);
      depth[id]=Math.max(depth[id],Math.min(a+1,w-a,b+1,l-b,c+1,h-c));
    }
  }
  solid(19,21,21,18,12,13);
  solid(13,21,34,30,12,7);
  solid(23,14,41,10,13,7);
  if(arms>=1) solid(13,25,22,5,6,12);
  if(arms>=2) solid(38,23,22,5,6,12);
  if(feet>=1) solid(20,23,4,6,6,17);
  if(feet>=2) solid(30,26,4,6,6,17);
  if(feet>2) for(const x of [20,30]) solid(x,36,4,6,6,17);
  return {depth,nx:n,ny:n,nz:n,origin:[0,0,0],step:scale};
}

test('a medial biped proposal replaces collapsed prior pairs with distinct limbs in the solid',()=>{
  const v=upright();
  const prior=Array.from({length:23},()=>[0,0,0]);
  const before=structuredClone(prior);
  const {points,coverage}=orbitVolumeBiped(v,[0,0,1],prior);
  assert.equal(points.length,23);
  assert.deepEqual(prior,before);
  assert.ok(coverage>.9);
  for(const p of points) {
    const [x,y,z]=p.map(Math.round);
    assert.ok(v.depth[x+v.nx*(y+v.ny*z)]>0);
  }
  for(const [l,r] of [[3,6],[4,7],[5,8],[9,11],[10,12],[17,18],[19,20],[21,22]]) {
    assert.ok(points[l][0]<points[0][0] && points[0][0]<points[r][0]);
  }
  const descends=chain=>chain.slice(1).every((i,k)=>points[chain[k]][2]>points[i][2]);
  for(const chain of [[2,14,1,13,0],[3,4,5,19],[6,7,8,20],[17,9,10,21],[18,11,12,22]]) {
    assert.ok(descends(chain));
  }
});

test('serialised fitter preserves anatomical sides after yaw, scaling and changing up axes',()=>{
  const fit=Function('return ('+orbitVolumeBiped.toString()+')')();
  const {points}=fit(upright(),[0,0,1],[]);
  for(const [up,rotate] of [
    [[0,0,1],([x,y,z])=>[55-y,x,z]],
    [[0,0,-1],([x,y,z])=>[x,55-y,55-z]],
    [[1,0,0],([x,y,z])=>[z,x,y]]
  ]){
    const rotated=fit(upright({rotate,scale:2}),up,[]);
    assert.ok(rotated);
    for(let i=0;i<points.length;i++){
      const q=rotate(points[i]);
      rotated.points[i].forEach((v,k)=>assert.ok(Math.abs(v/2-q[k])<1.1));
    }
  }
});

test('ambiguous contacts, missing branches and unsuitable volumes do not produce proposals',()=>{
  for(const options of [{feet:1},{feet:4},{arms:1},{arms:0}]) {
    assert.equal(orbitVolumeBiped(upright(options),[0,0,1],[]),null);
  }
  assert.equal(orbitVolumeBiped(null,[0,0,1],[]),null);
  assert.equal(orbitVolumeBiped(upright(),[1,1,0],[]),null);
});
