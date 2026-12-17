const test=require('node:test');
const assert=require('node:assert/strict');
const {orbitReadRigGLB}=require('../scripts/rig-glb.cjs');

// Deliberately pose the nodes far away from the actual inverse bind locations.
function fixture(change=()=>{}) {
  const positions={Hips:[0,1,0],Spine:[0,1.2,0],Spine2:[0,1.4,0],Neck:[0,1.7,0],Head:[0,1.8,0]};
  for(const [side,s] of [['Left',1],['Right',-1]]) {
    for(const [name,x,y,z=0] of [['Shoulder',.1,1.5],['Arm',.2,1.5],['ForeArm',.5,1.5],
      ['Hand',.8,1.5],['UpLeg',.1,.95],['Leg',.1,.5],['Foot',.1,.1],['ToeBase',.1,.03,.13]]) {
      positions[side+name]=[s*x,y,z];
    }
  }
  const names=Object.keys(positions),n=names.length;
  const nodes=names.map(name=>({name:'mixamorig:'+name,translation:[100,0,0]}));
  // A rigid attachment under the head and the main skinned mesh.
  nodes[4].children=[n];
  nodes.push({mesh:0,translation:[0,.25,0]},{skin:0,mesh:0,translation:[1,2,3]});
  const raw=Buffer.alloc(n*64+48+4);
  function put(offset,values){values.forEach((v,i)=>raw.writeFloatLE(v,offset+i*4));}
  names.forEach((name,i)=>{
    const [x,y,z]=positions[name];
    put(i*64,[1,0,0,0,0,1,0,0,0,0,1,0,-x,-y,-z,1]);
  });
  put(n*64,[0,0,0,9,1,1,0,9,1,0,1,9]);
  raw.set([0,1,2],n*64+48);
  const doc={
    asset:{version:'2.0'},scene:0,scenes:[{nodes:[...names.map((_,i)=>i),n+1]}],nodes,
    meshes:[{primitives:[{attributes:{POSITION:1},indices:2}]}],
    skins:[{joints:names.map((_,i)=>i),inverseBindMatrices:0}],
    buffers:[{byteLength:raw.length}],
    bufferViews:[
      {buffer:0,byteLength:n*64},
      {buffer:0,byteOffset:n*64,byteLength:48,byteStride:16},
      {buffer:0,byteOffset:n*64+48,byteLength:3}
    ],
    accessors:[
      {bufferView:0,type:'MAT4',componentType:5126,count:n},
      {bufferView:1,type:'VEC3',componentType:5126,count:3},
      {bufferView:2,type:'SCALAR',componentType:5121,count:3}
    ]
  };
  change(doc,raw);
  const json=Buffer.from(JSON.stringify(doc));
  const len=Math.ceil(json.length/4)*4;
  const out=Buffer.alloc(28+len+raw.length,32);
  [0x46546c67,2,out.length,len,0x4e4f534a].forEach((v,i)=>out.writeUInt32LE(v,4*i));
  json.copy(out,20);
  out.writeUInt32LE(raw.length,20+len);
  out.writeUInt32LE(0x004e4942,24+len);
  raw.copy(out,28+len);
  return out;
}

test('standalone GLB adapter uses inverse binds, Mixamo semantics and attached geometry',()=>{
  const read=Function('return ('+orbitReadRigGLB.toString()+')')();
  const file=fixture(),bytes=Buffer.concat([Buffer.alloc(13),file]).subarray(13);
  for (const input of [bytes,new Uint8Array(file).buffer]) {
    const r=read(input);
    assert.equal(r.profile,'humanoid');
    assert.deepEqual(r.up,[0,1,0]);
    assert.equal(Object.keys(r.points).length,23);
    assert.ok(r.inferred.includes('Left Hand'));
    const close=(actual,expected)=>assert.ok(expected.every((x,i)=>Math.abs(actual[i]-x)<1e-5));
    close(r.points.Head,[1,3.8,3]);
    close(r.points['Left Shoulder'],[1.2,3.5,3]);
    close(r.points['Left Collarbone'],[1.1,3.5,3]);
    close(r.points['Right Ankle'],[.9,2.1,3]);
    close(r.points['Left Elbow'],[1.5,3.5,3]);
    assert.equal(r.rest.length,18);
    close(r.rest,[1,4.05,3]);
    close(r.rest.slice(9),[1,2,3,2,3,3,2,2,4]);
  }
});

test('animal limb names transfer and tail data is optional',()=>{
  const animal=tail=>fixture(doc=>{
    const names=['Back','Torso','Torso3','Neck2','Head'];
    for (const s of ['.L','.R']) {
      names.push(...['FrontUpperLeg','FrontLowerLeg','FF','BackLeg','BackLowerLeg','FFB'].map(n=>n+s));
    }
    names.push(...tail);
    doc.skins[0].joints.forEach((id,i)=>{doc.nodes[id].name=names[i]||'other'+i;});
  });
  const r=orbitReadRigGLB(animal([]));
  assert.equal(r.profile,'creature');
  assert.equal(Object.keys(r.points).length,16);
  assert.ok(r.points['Left Hind Hip']);
  assert.ok(r.points['Right Front Paw']);
  assert.equal(r.points['Tail Base'],undefined);
  const withTail=orbitReadRigGLB(animal(['Tail1','Tail2']));
  assert.equal(Object.keys(withTail.points).length,19);
  assert.deepEqual(withTail.inferred,['Tail Middle']);
});

test('invalid or unsupported GLBs fail closed before import',()=>{
  const file=fixture();
  for (const f of [null,{},file.subarray(1),file.subarray(0,file.length-4),new Uint8Array(28)]) {
    assert.equal(orbitReadRigGLB(f),null);
  }
  for(const mutation of [
    doc=>doc.buffers[0].uri='external.bin',
    doc=>doc.extensionsRequired=['KHR_draco_mesh_compression'],
    doc=>doc.accessors[1].sparse={},
    doc=>doc.bufferViews[0].byteOffset=1000000,
    doc=>doc.bufferViews[1].byteStride=8,
    doc=>doc.accessors[0].count=100000000,
    doc=>doc.nodes[4].children=[4],
    doc=>doc.skins.push(doc.skins[0]),
    doc=>doc.nodes.forEach(node=>{node.name='unknown';}),
    doc=>doc.nodes[4].name='Tentacle1',
    (_,buf)=>buf.fill(0,0,64),
    (_,buf)=>buf.writeFloatLE(NaN,40),
    (_,buf)=>buf[buf.length-3]=250
  ]) assert.equal(orbitReadRigGLB(fixture(mutation)),null,mutation.toString());
});
