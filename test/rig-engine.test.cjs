'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const source=fs.readFileSync(require.resolve('../scripts/rig-engine-runtime.cjs'),'utf8');
function fixture() {
 const fields={engineMode:{value:'adaptive'},skinMode:{value:'auto'},rig:{value:'auto'},tailHint:{value:'auto'},upAxis:{value:'auto'}};
 const values=new Map();
 const context=vm.createContext({
  fields, poseField:name=>fields[name],document:{body:{dataset:{workspace:'pose'}}},
  pi:{geometry:{attributes:{position:{array:new Float32Array(18)}}}},
  localStorage:{getItem:key=>values.get(key),setItem:(key,v)=>values.set(key,v)},
  stopWeightWorker(){context.stopped=true},poseStatus(){},rigJob:1,values,console
 });
 const exec=s=>vm.runInContext(s,context);
 exec(source);
 return {context,fields,exec};
}
test('up-axis scan restores the user transform on nested calls and exceptions',()=>{
 const {exec}=fixture();
 exec(`
  let updates=0;
  pi.updateWorldMatrix=()=>{updates++};
  pi.quaternion={v:4,clone(){return {v:this.v}},copy(q){this.v=q.v},multiply(q){this.v+=q.v}};
  orbitFrame={align:{v:8}};
 `);
 assert.throws(()=>exec("orbitInFrame(orbitFrame,()=>orbitInFrame(orbitFrame,()=>{throw Error('delta '+pi.quaternion.v)}))"), /delta 12/);
 assert.equal(exec('pi.quaternion.v'),4);
 assert.equal(exec('updates'),2);
 assert.equal(exec('orbitFrame.applied'),false);
});
test('silhouette evidence can resolve a tentative fit and respects manual choices',()=>{
 const {exec}=fixture();
 exec('var mesh={comparisonRig:"humanoid",orbitFrame:{preVotes:{biped:.95,quadruped:.10}}}');
 assert.equal(exec("orbitClassify(mesh,'auto','creature','initial',null)[0]"),'humanoid');
 assert.equal(exec("orbitClassify(mesh,'creature','creature','manual',null)[0]"),'creature');
 assert.equal(exec("orbitClassify(mesh,'auto','creature','initial','humanoid')[0]"),'creature');
 exec('mesh.orbitFrame.filtered=true');
 assert.equal(exec("orbitClassify(mesh,'auto','creature','initial',null)[0]"),'creature');
 exec('mesh.orbitFrame={preVotes:{biped:.85,quadruped:.80}}');
 assert.equal(exec("orbitClassify(mesh,'auto',null,'unclear',null)[0]"),null);
});
test('strong four-leg support can veto a tail unless the user requests one',()=>{
 const {exec,fields}=fixture();
 exec('orbitFrame={votes:{quadruped:.97,tail:.07}}');
 assert.equal(exec('orbitTailAllowed()'),false);
 fields.tailHint.value='present';
 assert.equal(exec('orbitTailAllowed()'),true);
 fields.tailHint.value='auto';
 exec('orbitFrame.votes.tail=.6');
 assert.equal(exec('orbitTailAllowed()'),true);
});
test('saved fit determines binding outside the Pose tab',()=>{
 const {exec,fields}=fixture();
 exec("orbitFrame={mode:'adaptive',up:[1,0,0]};orbitLastRig={method:'Contours',useVolume:true};document.body.dataset.workspace='scene'");
 fields.engineMode.value='legacy'; fields.skinMode.value='distance';
 assert.equal(exec('orbitBindConfig().mode'),'adaptive');
 assert.equal(exec('orbitBindConfig().volume'),true);
 assert.equal(exec('orbitBindConfig().up[0]'),1);
});
test('changing fit controls invalidates delayed analysis and binding callbacks',()=>{
 const {exec,context,fields}=fixture();
 const before=exec('orbitRigSettings()');
 fields.upAxis.value='yn';
 assert.notEqual(before,exec('orbitRigSettings()'));
 exec('var stoppedAnalysis=false;orbitCancelAnalysis=()=>{stoppedAnalysis=true};orbitChangeSettings()');
 assert.ok(context.stopped&&context.stoppedAnalysis);
 assert.equal(context.rigJob,2);
});
test('example storage survives malformed input and caps and deduplicates saved fits',()=>{
 const {exec}=fixture();
 exec("localStorage.setItem(orbitMemoryKey,'{bad json')");
 assert.equal(exec('orbitExamples().length'),0);
 exec("for(let i=0;i<25;i++)orbitSaveExample({id:i});orbitSaveExample({id:24})");
 assert.equal(exec("orbitExamples().length"),20);
 assert.equal(exec("orbitExamples()[0].id"),5);
 assert.equal(exec("orbitExamples()[19].id"),24);
});
test('analysis transfers a copy and ignores results after a superseding job',async()=>{
 const {exec,context}=fixture();
 Object.assign(context,{URL,Blob,clearTimeout,setTimeout,buildRigVolume(){},orbitAnatomyVotes(){}});
 exec(`
  let poseLayers=null,rigVolumeCache=new WeakMap(),pending;
  function Worker(){this.terminate=()=>{};this.postMessage=(d)=>{pending=this;this.d=d}}
  orbitFrame={up:[0,0,1]};
 `);
 const done=exec('orbitStartAnalysis(orbitFrame,pi.geometry,1)');
 assert.equal(exec('pending.d.rest.buffer===pi.geometry.attributes.position.array.buffer'),false);
 exec('++rigJob;pending.onmessage({data:{volume:{},votes:{biped:.9}}})');
 await done;
 assert.equal(exec('orbitFrame.preVotes'),undefined);
 assert.equal(exec('rigVolumeCache.has(pi.geometry.attributes.position.array)'),false);
});


test('an elongated creature with three repeatable supports is offered a limited idle',()=>{
 const {exec}=fixture();
 exec("var info={candidates:[['creature',56]],features:{long:1,round:.32}}");
 assert.equal(exec("orbitThreeSupports(info,{supports:[3,3,3,3,3,3,3,1,1,1]})"),true);
 assert.equal(exec("orbitThreeSupports(info,{supports:[3,3,3,3,3,3,2,2,1,1]})"),false);
 exec('info.features.long=.2');
 assert.equal(exec("orbitThreeSupports(info,{supports:Array(10).fill(3)})"),false);
});
test('continuous lower silhouettes need an upper body and neck to infer a clothed figure',()=>{
 const {exec}=fixture();
 exec(`
  const info={candidates:[['humanoid',62]],margin:20,features:{upright:1,narrow:.15,taper:1}};
  const votes={supports:Array(10).fill(1)};
  const section=(y,w)=>Array.from({length:10},(_,i)=>({x:w*Math.cos(i*.628),y,z:w*Math.sin(i*.628)}));
  const model={rigRanking:info,bounds:{min:{y:0}},size:{y:1},samples:[...section(.08,.21),...section(.36,.12),...section(.6,.18),...section(.84,.09),...section(.96,.067)]};
 `);
 assert.equal(exec("orbitFlaredBase(model,votes)"),true);
 exec('model.samples.splice(20,10,...section(.6,.105))');
 assert.equal(exec("orbitFlaredBase(model,votes)"),false);
});
