const assert=require('node:assert/strict');
const test=require('node:test');
const {orbitRigExample,orbitRecallGuide}=require('../scripts/rig-memory.cjs');

function box([x,y,z],[w,d,h]) {
  const points=[];
  for (const a of [-w,w]) for (const b of [-d,d]) for (const c of [-h,h]) {
    points.push([x+a,y+b,z+c]);
  }
  const triangles=[[0,1,2],[2,1,3],[4,6,5],[5,6,7],[2,3,6],[3,7,6],
    [0,4,1],[1,4,5],[0,2,4],[2,6,4],[1,5,3],[3,5,7]];
  return triangles.flatMap(t=>t.flatMap(i=>points[i]));
}
function fixture(depth=.52) {
  const rest=new Float32Array([
    ...box([0,0,1.3],[.37,.22,.55]),
    ...box([0,.16,2],[.32,depth,.3]),
    ...box([0,0,1.61],[1,.1,.1]),
    ...box([-.17,0,.45],[.1,.11,.45]),
    ...box([.17,0,.45],[.1,.11,.45])
  ]);
  const joints=[[0,0,.9],[0,0,1.47],[0,.1,2],[-.3,0,1.65],[.3,0,1.65],null];
  const names=['Hips','Chest','Head','Left Shoulder','Right Shoulder','Detail'];
  return {rest,names,joints,profile:'humanoid',up:[0,0,1]};
}
function assertJoints(actual,expected,precision=2e-5) {
  assert.equal(actual.length,expected.length);
  for(let i=0;i<expected.length;i++) {
    if (!expected[i]) {assert.equal(actual[i],null);continue;}
    assert.ok(Math.hypot(...actual[i].map((v,k)=>v-expected[i][k]))<precision,'joint '+i);
  }
}

test('an anonymous example survives JSON storage, rotation, translation, face repetition and rescaling',()=>{
  const src=fixture();
  const [remember,recall]=Function('"use strict";'+orbitRigExample.toString()+';'+
    orbitRecallGuide.toString()+';return [orbitRigExample,orbitRecallGuide];')();
  const json=JSON.stringify(remember({...src,fileName:'sensitive-name.obj'}));
  assert.ok(json.length<2048);
  assert.doesNotMatch(json,/sensitive|Shoulder|rest/);
  const r=JSON.parse(json);
  const rotate=([x,y,z])=>[.8*x-.6*y,.48*x+.64*y-.6*z,.36*x+.48*y+.8*z];
  const transform=p=>rotate(p).map((v,i)=>v*3.2-i+5);
  const tri=[];
  for(let j=src.rest.length-3;j>=0;j-=3) tri.push(...transform(src.rest.subarray(j,j+3)));
  const expected=src.joints.map(j=>j&&transform(j));
  const current=expected.slice();
  current[2]=transform([0,.2,2.14]);
  const result=recall({...src,rest:new Float32Array([...tri,...tri]),up:rotate(src.up),joints:current},[r]);
  assert.ok(result.similarity>.999);
  assertJoints(result.joints,expected,8e-5);
});

test('an incorrect quarter turn or reverse heading can be resolved by the shape',()=>{
  const src=fixture(), saved=orbitRigExample(src);
  for(const [a,b] of [[[.3,0,1.65],[-.3,0,1.65]],[[0,.3,1.65],[0,-.3,1.65]],
      [[0,-.3,1.65],[0,.3,1.65]]]) {
    const joints=src.joints.slice();
    joints[3]=a;joints[4]=b;
    assertJoints(orbitRecallGuide({...src,joints},[saved]).joints,src.joints);
  }
  const animal={...src,profile:'creature',names:['Rear Body','Front Body','Head','A','B','C'],
    joints:[[0,-.2,1],[0,.3,1],...src.joints.slice(2)]};
  const trial=orbitRecallGuide(animal,[orbitRigExample(animal)]);
  assertJoints(trial.joints,animal.joints);
  assert.equal(orbitRecallGuide(animal,[saved]),null);
});

test('small proportion changes are accepted, closest shape wins, newest example breaks ties',()=>{
  const src=fixture(), saved=orbitRigExample(src), changed=fixture(.49);
  const result=orbitRecallGuide(changed,[saved]);
  assert.ok(result.similarity>.8 && result.similarity<1);
  changed.joints[2]=[0,.1,2.1];
  assertJoints(orbitRecallGuide(src,[saved,orbitRigExample(changed)]).joints,src.joints);
  const updated=fixture();
  updated.joints[2]=[0,.1,2.11];
  const newer=orbitRigExample(updated);
  assertJoints(orbitRecallGuide(src,[saved,newer]).joints,updated.joints);
  assert.equal(orbitRecallGuide(src,[saved,...Array(20).fill(null)]),null);
});

test('reject radically different shapes, invalid data, ambiguous topology and stale schemas',()=>{
  const src=fixture(),saved=orbitRigExample(src);
  assert.equal(orbitRecallGuide(fixture(.13),[saved]),null);
  assert.equal(orbitRecallGuide({...src,rest:new Float32Array(box([0,.23,1.15],[1,.45,1.15]))},[saved]),null);
  for(const ex of [null,{},'x',{...saved,version:2},{...saved,schema:0},{...saved,shape:[1,2,3]},
      {...saved,shape:saved.shape.map(()=>NaN)},{...saved,size:[0,1,1]},
      {...saved,points:saved.points.map(()=>null)},{...saved,points:saved.points.map(q=>q&&[0,0,1e9])}]) {
    assert.equal(orbitRecallGuide(src,[ex]),null);
  }
  for(const input of [null,{}, {...src,rest:src.rest.slice(1)}, {...src,rest:new Float32Array(36)},
      {...src,up:[0,0,0]}, {...src,profile:'chain'}, {...src,joints:[[0,0,0]]}]) {
    assert.equal(orbitRigExample(input),null);
    assert.equal(orbitRecallGuide(input,[saved]),null);
  }
});
