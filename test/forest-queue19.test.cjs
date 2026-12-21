const {test} = require('node:test');
const assert = require('node:assert/strict');
const {drainForest19,forestTiming19} = require('../scripts/forest-queue19.cjs');

test('forest loading yields at a bounded slice and can abandon the remaining jobs',()=>{
  const done=[];
  let t=0;
  const jobs=[1,2,3,4].map(i=>()=>{done.push(i);t+=3;});
  assert.equal(drainForest19(jobs,()=>t,assert.fail),false);
  assert.deepEqual(done,[1,2]);
  jobs.length=0;
  assert.equal(drainForest19(jobs,()=>t,assert.fail),true);
  assert.deepEqual(done,[1,2]);
});
test('a large decode or a missing prop does not discard pending work',()=>{
  let t=0,finished=0;
  const errors=[],jobs=[()=>{t+=45;},()=>{throw Error('missing')},()=>finished++];
  assert.equal(drainForest19(jobs,()=>t,assert.fail),false);
  assert.equal(jobs.length,2);
  assert.equal(drainForest19(jobs,()=>t,e=>errors.push(e.message)),true);
  assert.deepEqual(errors,['missing']);
  assert.equal(finished,1);
});
test('preview timing adapts to the first frame and is bounded on slow renderers',()=>{
  assert.deepEqual(forestTiming19(12),{begin:32,idle:240,finish:48});
  assert.deepEqual(forestTiming19(200),{begin:130,idle:320,finish:250});
  const slow=forestTiming19(10000);
  assert.deepEqual(slow,{begin:620,idle:1250,finish:1050});
  assert.ok(slow.begin+slow.finish<2200);
});
