const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {captureRig12,classifyRig12}=require('../scripts/paint-rig12.cjs');

function fixture(names,rows,extra={}){
  const positions=new Float32Array(rows.length*3);
  const owners=new Uint8Array(rows.length*4),weights=new Float32Array(rows.length*4);
  for(let i=0;i<rows.length;i++){
    positions.set([Math.floor(i/3)*2+(i%3===1),i%3===2?1:0,0],i*3);
    const influences=typeof rows[i]==='number'?[[rows[i],1]]:rows[i];
    influences.forEach(([bone,w],j)=>{owners[4*i+j]=bone;weights[4*i+j]=w;});
  }
  return {positions,owners,weights,names,profile:'anatomy',...extra};
}
const keys=out=>Array.from(out.ids,i=>out.parts[i].key);

test('anatomical masks sum chain influences before choosing a winner',()=>{
  const input=fixture(['Body','Shoulder A','Elbow A','Head'],[0,1,[[0,.42],[1,.3],[2,.28]],3,3,0]);
  const saved=structuredClone(input);
  const out=classifyRig12(input);
  assert.deepEqual(keys(out),['body','arms','arms','head','head','body']);
  assert.equal(out.confidence[2],Math.round(.58*255));
  assert(out.mix[2]>0 && out.mix[2]<=127);
  assert.equal(out.alternate[2],out.ids[0]);
  assert.deepEqual(input,saved);
});

test('uncertain labels follow the local surface without crossing confident boundaries',()=>{
  const input=fixture(['Chest','Head'],[0,0,[[1,.53],[0,.47]],1,0,0]);
  const out=classifyRig12(input);
  assert.deepEqual(keys(out),['body','body','body','head','body','body']);
  assert(out.confidence[2]<128);
  assert.equal(out.mix[2],127);
  assert.equal(out.mix[3],0);
});

test('exactly coincident corners share influence, confidence and blend, including negative zero',()=>{
  const x=fixture(['Pelvis','Neck','Head'],[0,0,1,2,2,2]);
  x.positions.set([-0,0,0],9);
  x.positions.set([0,1,0],12);
  x.positions.set([1,0,1e-8],15);
  const out=classifyRig12(x);
  for(const values of [out.ids,out.confidence,out.alternate,out.mix]){
    assert.equal(values[0],values[3]);assert.equal(values[2],values[4]);
  }
  assert.notEqual(out.ids[1],out.ids[5]);
  assert.equal(out.parts.reduce((v,p)=>v+p.count,0),6);
});

test('indexed paint masks align with position indices and do not weld nearby walls',()=>{
  const input=fixture(['Wing A','Wing B','Body'],[0,1,2,2],{index:Uint16Array.of(0,1,2,2,1,3)});
  const out=classifyRig12(input);
  assert.deepEqual(keys(out),['wings','wings','body','body']);
  assert.deepEqual(out.parts.map(p=>p.count),[2,2]);
  input.index[2]=4;
  assert.equal(classifyRig12(input),null);
});

test('gear has hard colour boundaries and arm controls retain qualified names',()=>{
  const input=fixture(['Chest','Shield arm','Pack flap','Staff grip','Cloak B','Hair crest'],
    [0,1,[[0,.5],[1,.5]],2,3,4,5,[[4,.5],[3,.5]],1]);
  const out=classifyRig12(input);
  assert(out.mix.every(v=>v===0));
  assert.deepEqual(out.parts.map(p=>p.label),['Body','Hair','Cloth','Accessory','Staff grip','Shield arm']);
});

test('front animal legs and fore coils are distinct, terminal labels inherit their parent',()=>{
  const names=['Core','Fore R shoulder','Hind L knee','Fore L toe','Tail root','Tip'];
  let out=classifyRig12(fixture(names,[0,1,2,3,4,5],{parents:[-1,0,0,1,0,4]}));
  assert.deepEqual(keys(out),['body','legs','legs','feet','tail','tail']);
  out=classifyRig12(fixture(['Fore coil','Fore turn','Head'],[0,1,2]));
  assert.deepEqual(keys(out),['body','body','head']);
  out=classifyRig12(fixture(['Mantle','Arm 1','Arm 2'],[0,1,2],{key:'mantle'}));
  assert.deepEqual(keys(out),['body','tentacles','tentacles']);
});

test('a fixed motion anchor is weak evidence and does not establish a pedestal',()=>{
  const out=classifyRig12(fixture(['Support','Ground','Wing A'],[0,1,2]));
  assert(out.confidence[0]<128 && out.confidence[1]<128);
  assert.deepEqual(keys(out),['body','body','wings']);
});

test('declines empty, generic, corrupt, or non-informative skin assignments',()=>{
  for(const profile of ['chain','basic','ooze']){
    assert.equal(classifyRig12(fixture(['Body','Head'],[0,0,1],{profile})),null);
  }
  assert.equal(classifyRig12(null),null);
  for(const names of [['Support','Shield'],['Ground','Root']]){
    assert.equal(classifyRig12(fixture(names,[0,0,0])),null);
  }
  const x=fixture(['Body','Wing'],[0,1,1]);
  x.weights[0]=NaN;
  assert.equal(classifyRig12(x),null);
  x.weights[0]=1;x.owners[0]=34;
  assert.equal(classifyRig12(x),null);
});

test('renderer capture copies skin arrays and declines stale bindings or skeleton edits',()=>{
  assert.equal(captureRig12(),null);
  const x=fixture(['Body','Neck','Head'],[0,1,2]);
  const geometry={getAttribute:()=>({count:3})};
  const binding={geometry,owners:x.owners,weights:x.weights,rest:x.positions};
  const ctx={pi:{geometry},poseBinding:binding,poseJoints:x.names.map(()=>({point:{}})),
    orbitFrame:{atlas:{key:'animal',nodes:x.names.map((label,i)=>({label,parent:i-1}))}},
    activeRig:'anatomy',Uint8Array,Float32Array};
  const run=()=>vm.runInNewContext('('+captureRig12.toString()+')()',ctx);
  const copy=run();
  assert.equal(copy.key,'animal');
  assert.notEqual(copy.owners.buffer,x.owners.buffer);assert.notEqual(copy.weights.buffer,x.weights.buffer);
  const out=vm.runInNewContext('('+classifyRig12.toString()+')(input)',{input:{...copy,positions:x.positions}});
  assert.deepEqual(keys(out),['body','neck','head']);
  ctx.editingSkeleton=true;assert.equal(run(),null);
  ctx.editingSkeleton=false;ctx.skeletonDirty=true;assert.equal(run(),null);
  ctx.skeletonDirty=false;binding.geometry={};assert.equal(run(),null);
});
