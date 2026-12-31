'use strict';
const { test }=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

function harness({workerFailure=false,postFailure=false}={}) {
  const instances=[],revoked=[];
  class MockWorker {
    constructor(){if(workerFailure)throw Error('Worker unavailable');instances.push(this);this.terminations=0;this.posts=0;}
    terminate(){this.terminations++;}
    postMessage(){this.posts++;if(postFailure)throw Error('Cannot transfer');}
  }
  const ctx=vm.createContext({
    Worker:MockWorker,Blob,URL:{createObjectURL:()=> 'blob:test',revokeObjectURL:url=>revoked.push(url)},
    orbitModelWorkerProgram:'test',parseOrbitOBJ:()=>{throw Error('Invalid OBJ fallback')},
  });
  vm.runInContext(fs.readFileSync(require.resolve('../scripts/model-worker-client.cjs'),'utf8'),ctx);
  return {parse:ctx.parseOrbitModel,cancel:ctx.cancelOrbitModelParse,instances,revoked};
}

test('cancelled model worker ignores queued progress and terminal events', async()=>{
  const h=harness(),stages=[];
  const result=h.parse(new ArrayBuffer(12),true,undefined,stage=>stages.push(stage));
  const worker=h.instances[0],late=worker.onmessage,lateError=worker.onmessageerror;
  h.cancel();
  await assert.rejects(result,/replaced/);
  late({data:{stage:'old progress'}});late({data:{error:'old error'}});lateError();
  assert.deepEqual(stages,[]);
  assert.equal(worker.terminations,1);
  assert.equal(worker.onmessage,null);
  assert.deepEqual(h.revoked,['blob:test']);
});

test('model progress callback failures settle the worker once instead of hanging',async()=>{
  const h=harness(),result=h.parse(new ArrayBuffer(12),true,undefined,()=>{throw Error('Progress failed')});
  const worker=h.instances[0],late=worker.onmessage;
  late({data:{stage:'processing'}});
  await assert.rejects(result,/Progress failed/);
  late({data:{stage:'again'}});
  assert.equal(worker.terminations,1);
});

test('failed transfer, malformed responses and aborted preview release workers',async()=>{
  const transfer=harness({postFailure:true}),r=transfer.parse(new ArrayBuffer(12),false);
  await assert.rejects(r,/Cannot transfer/);
  assert.equal(transfer.instances[0].terminations,1);
  const bad=harness(),b=bad.parse(new ArrayBuffer(12),true);
  bad.instances[0].onmessage({data:null});
  await assert.rejects(b,/Invalid model parser response/);
  assert.equal(bad.instances[0].terminations,1);
  const preview=harness(),controller=new AbortController(),p=preview.parse(new ArrayBuffer(12),true,controller.signal);
  controller.abort();await assert.rejects(p,/replaced/);
  assert.equal(preview.instances[0].terminations,1);
});

test('unavailable Worker fallback errors reject the same asynchronous interface',async()=>{
  const h=harness({workerFailure:true});
  await assert.rejects(h.parse(new ArrayBuffer(12),true),/Invalid OBJ fallback/);
  assert.deepEqual(h.revoked,['blob:test']);
});
