const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {classifyRig12}=require('../scripts/paint-rig12.cjs');
const {classifyShape12}=require('../scripts/paint-shape12.cjs');
const {classifyShell12}=require('../scripts/paint-shell12.cjs');
const {detectParts12,partLooks12,harmony12,partThemes12,paintMaterials12}=require('../scripts/paint-parts12.cjs');
const {analyseSurface11}=require('../scripts/paint-surface.cjs');
const {finishLayer11,reliefMask11}=require('../scripts/paint-finish.cjs');
const positions=Float32Array.from([0,0,0,1,0,0,0,1,0,1,0,0,1,1,0,0,1,0]);
const tags=[{start:0,count:3,group:'Sword',material:'steel'},{start:3,count:3,group:'Cloak',material:'linen'}];
const maps=analyseSurface11(positions);
const options={depth:.78,wear:.22,mix:1};
const paint=()=>({a:new Float32Array(24),finish:new Float32Array(18)});
const detect=()=>detectParts12({positions,tags,index:null});
test('explicit OBJ roles take priority over an unrelated rig assignment on shared edges',()=>{
  const rig={owners:new Uint8Array(24),weights:Float32Array.from({length:24},(_,i)=>+(i%4===0)),names:['head'],parents:[-1],profile:'humanoid'};
  const m=detectParts12({positions,tags,rig});
  assert.deepEqual(m.parts.map(p=>[p.key,p.material,p.source,p.count]),[['weapon','iron','obj',3],['cloth','cloth','obj',3]]);
  assert.deepEqual([...m.ids],[0,0,0,1,1,1]);
  assert.equal(m.signature,detect().signature);
  assert.notEqual(m.signature,detectParts12({positions,tags:[{...tags[0],group:'Helm'},tags[1]]}).signature);
});
test('selection and target masks intersect. An overlapping tag never overwrites the adjacent face',()=>{
  const m=detect(),out=paint();
  const looks=partLooks12(m.parts,'crown',{0:{material:'gold'}});
  const count=finishLayer11(out,positions,maps,null,options,Uint8Array.of(1,0,1,1,1,1),{...m,looks,only:0});
  assert.equal(count,2);
  assert.deepEqual([...out.a.filter((_,i)=>i%4===3)],[1,0,1,0,0,0]);
  assert(out.finish[0]>=.75&&out.finish[1]<.45);
  assert(out.finish.slice(9).every(v=>!v));
  assert(out.a.slice(12).every(v=>!v));
});
test('protect skips the selected area in a whole coat and hidden vertices keep a sentinel ID',()=>{
  const m=detect(),out=paint();
  const looks=partLooks12(m.parts,'tide',{1:{skip:true}});
  assert.equal(finishLayer11(out,positions,maps,null,options,null,{...m,looks}),3);
  assert(out.a.slice(12).every(v=>!v));
  const hidden=detectParts12({positions,index:Uint16Array.of(0,1,2),tags});
  assert.deepEqual([...hidden.ids.slice(3)],[255,255,255]);
  const a=paint();
  assert.equal(finishLayer11(a,positions,maps,null,options,null,{...hidden,looks:partLooks12(hidden.parts)}),3);
  assert(a.finish.slice(9).every(v=>!v));
});
test('isolated edits ignore blended rig neighbours while a whole coat feathers adjacent roles',()=>{
  const m=detect(),a=paint(),b=paint(),c=paint();
  const looks=partLooks12(m.parts);
  const joint={...m,looks,mix:new Uint8Array(6).fill(127),alternate:Uint8Array.of(1,1,1,0,0,0)};
  finishLayer11(a,positions,maps,null,options,null,joint);
  finishLayer11(b,positions,maps,null,options,null,{...joint,only:0});
  finishLayer11(c,positions,maps,null,options,null,{...m,looks});
  assert.notDeepEqual(a.a,c.a);
  assert.deepEqual(b.a.slice(0,12),c.a.slice(0,12));
  assert(b.a.slice(12).every(v=>!v));
});
test('custom palettes, default looks and ten material presets produce finite linear colour and physical finishes',()=>{
  const m=detect();
  for(const seed of ['#000000','#ffffff','#9966cc','#ff5500']){
    const palette=harmony12(seed);
    assert.equal(palette.colours[0],seed);assert(palette.colours.every(c=>/^#[a-f0-9]{6}$/.test(c)));
  }
  assert.throws(()=>harmony12('blue'));
  for(const name of Object.keys(partThemes12))for(const material of Object.keys(paintMaterials12)){
    const looks=partLooks12(m.parts,name,{0:{material,tint:'#0066ff'}}),out=paint();
    assert.equal(looks[0].colours[1],'#0066ff');
    assert.equal(finishLayer11(out,positions,maps,null,options,null,{...m,looks}),6);
    assert([...out.a,...out.finish].every(n=>n>=0&&n<=1));
  }
});
test('the inlined worker keeps its part map after transferring IDs and rejects a mismatched map',()=>{
  const source=fs.readFileSync(require.resolve('../scripts/paint-worker11.cjs'),'utf8');
  const context={analyseSurface11,finishLayer11,reliefMask11,classifyShell12,classifyRig12,classifyShape12,detectParts12};
  let posted;
  const code=vm.runInNewContext(source+';'+source.match(/const code=(.+);\n  const url=/)[1],context);
  const self={postMessage:(m,t=[])=>posted=structuredClone(m,{transfer:t})};
  vm.runInNewContext(code,{self});
  const send=input=>{self.onmessage({data:{input,id:42}});return posted};
  assert(!send({type:'init',positions,index:null}).error);
  const m=send({type:'analyse',hints:{tags}}).result;
  const job={type:'parts',signature:m.signature,settings:options,looks:partLooks12(m.parts),only:1};
  m.ids.fill(0);
  assert.equal(send(job).result.affected,3);
  assert.equal(send(job).result.affected,3);
  assert.match(send({...job,signature:'stale'}).error,/changed/);
});
test('project import validates material names, tints and plan keys without retaining extra properties',()=>{
 const s=fs.readFileSync(require.resolve('../scripts/paint-part-runtime12.cjs'),'utf8');
 const read=vm.runInNewContext(s.slice(s.indexOf('function readPartPlan12'),s.indexOf('function themeParts12'))+';readPartPlan12',{partThemes12,paintMaterials12});
 const plan={signature:'6-deadbeef',seed:'#223344',theme:'plum',edits:{0:{material:'gold',tint:'#abcdef'},1:{material:'__proto__',tint:'red',skip:true},500:{skip:true}}};
 assert.deepEqual(JSON.parse(JSON.stringify(read(plan).edits)),{0:{material:'gold',tint:'#abcdef'},1:{skip:true}});
 assert.equal(read({...plan,theme:'constructor'}),null);
 assert.equal(read({...plan,signature:''}),null);
});

test('reopened recipes survive preview edits and cancellation without shared draft state',()=>{
  const s=fs.readFileSync(require.resolve('../scripts/paint-part-runtime12.cjs'),'utf8');
  const saved={signature:'6-deadbeef',seed:'#223344',theme:'plum',edits:{0:{material:'gold'}}};
  const inputs={},Qt=id=>inputs[id]??={setAttribute(){}};
  const env={Qt,partThemes12,paintMaterials12,partList12:{replaceChildren(){},append(){}},
    Option:class{dataset={}},layers93:[{partPlan12:saved}],partStatus12:{},partLive12:true,
    pickMode12(){},drawPartStripe12(){},syncPartTarget12(){}};
  const section=(a,b)=>s.slice(s.indexOf('function '+a),s.indexOf('function '+b));
  vm.runInNewContext(section('readPartPlan12','themeParts12')+section('resetPartPreview12','clearPartMap12')+
    section('installPartMap12','validPartMap12'),env);
  env.installPartMap12({signature:saved.signature,parts:[],ids:[]},{},null,true);
  env.partMap12.edits[0].material='cloth';
  env.partMap12.edits[1]={skip:true};
  Qt('partTheme12').value='custom';
  env.resetPartPreview12();
  assert.equal(Qt('partTheme12').value,'plum');
  assert.deepEqual(JSON.parse(JSON.stringify(env.partMap12.edits)),{0:{material:'gold'}});
  assert.deepEqual(saved.edits,{0:{material:'gold'}});
});
