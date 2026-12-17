const test = require('node:test');
const assert = require('node:assert/strict');
const {reduceProp13} = require('../scripts/scene-lod13.cjs');

function sheets(split=false) {
  const p=[], normals=[], uv=[], ids=[];
  // Two disconnected sheets with the same footprint. The split case
  // duplicates the central row in each sheet, with unrelated UVs on either side.
  for (const z of [0,.0001]) for(const [lo,hi] of (split?[[0,42],[42,84]]:[[0,84]])) {
    for(let y=lo;y<=hi;y++) for(let x=0;x<=84;x++) {
      const i=p.length/3;
      p.push(x/84,y/84,z);
      normals.push(0,0,1);
      uv.push(x/84,(y-lo)/(hi-lo));
      if(y>lo&&x>0)ids.push(i-86,i-85,i,i-86,i,i-1);
    }
  }
  return [new Float32Array(p),new Float32Array(normals),new Float32Array(uv),new Uint16Array(ids)];
}
test('distance reduces connected props without writing into the source',()=>{
  const input=sheets(),original=input.map(a=>a.slice());
  const near=reduceProp13(...input,'near'),far=reduceProp13(...input,'far');
  assert.ok(near.index.length<input[3].length);
  assert.ok(far.index.length<near.index.length);
  assert.deepEqual(input,original);
  for(const {position,normal,uv,index} of [near,far]) {
    assert.ok(index.every(i=>i*3<position.length));
    assert.equal(normal.length,position.length);
    assert.equal(uv.length*3,position.length*2);
    assert.ok(uv.every(v=>v>=0&&v<=1));
    assert.ok(normal.every((v,i)=>v===(i%3===2?1:0)));
    for(let i=0;i<index.length;i+=3) {
      const [a,b,c]=index.subarray(i,i+3);
      assert.ok(a!==b&&a!==c&&b!==c);
    }
  }
});
test('nearby disconnected islands sharing cells stay apart',()=>{
  const input=sheets();
  // Make one additional vertex define the bounding height, so both
  // disconnected sheets occupy the same layer of the clustering grid.
  input[0][2]=-.5;
  for(const kind of ['near','far']){
    const {position,index}=reduceProp13(...input,kind);
    let upper=0,lower=0;
    for(let i=0;i<index.length;i+=3){
      const zs=[0,1,2].map(k=>position[3*index[i+k]+2]);
      if(zs.every(z=>z>.00009)) upper++;
      else {assert.ok(zs.every(z=>z<=0));lower++;}
    }
    assert.ok(upper>0&&lower>0);
  }
});
test('coincident UV chart edges retain both sides at their exact positions',()=>{
  const input=sheets(true);
  for(const kind of ['near','far']){
    const {position,uv}=reduceProp13(...input,kind),rows=[[],[]];
    for(let i=0;i<position.length/3;i++) {
      if(position[i*3+1]===.5&&position[i*3+2]===0)rows[uv[i*2+1]].push(position[i*3]);
    }
    for(const row of rows)assert.deepEqual(row,Array.from({length:85},(_,i)=>Math.fround(i/84)));
  }
});
test('small, unnormalised, empty, degenerate or malformed inputs skip reduction',()=>{
  const [p,n,uv,ids]=sheets();
  for(const args of [[p,n,uv,ids.slice(0,27)],[p,n,uv,ids.slice(1)],[p,n,uv.slice(1),ids],
      [p,n.slice(1),uv,ids],[p.map(v=>v*4),n,uv,ids],[p.map(()=>0),n,uv,ids]])
    assert.equal(reduceProp13(...args,'far'),null);
  ids[0]=65535;
  assert.equal(reduceProp13(p,n,uv,ids,'near'),null);
});
