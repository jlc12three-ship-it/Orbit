'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const { Readable } = require('node:stream');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { gzipSync } = require('node:zlib');
const { scenePayloadStream, extractSceneArchive } = require('../scripts/scene-archive.cjs');
const { scenePayloads13 } = require('../scripts/scene-package13.cjs');

async function collect(chunks, entries, omitted) {
  const result = [];
  for await (const item of scenePayloadStream(Readable.from(chunks), entries, omitted)) result.push(item);
  return result;
}

test('streamed archive is byte-identical across one-byte, mixed and whole chunks', async () => {
  const raw = Buffer.from('oneignoredHDRpropsfinal');
  const entries = [['first',3],['unused',7],['env',3],['wood',5],['last',5]];
  const omitted = new Set(['unused']);
  const reference = [...scenePayloads13(raw, entries, omitted)];
  for (const size of [1,2,3,5,7,23,99]) {
    const chunks = [];
    for (let i=0;i<raw.length;i+=size) chunks.push(raw.subarray(i,i+size));
    assert.deepEqual(await collect(chunks, entries, omitted), reference);
  }
});

test('streamed archive rejects truncated, trailing and entirely omitted invalid data', async () => {
  const entries = [['a',2],['b',3]];
  const skip = new Set(['a','b']);
  assert.deepEqual(await collect([Buffer.from('12345')], entries, skip), []);
  await assert.rejects(collect([Buffer.from('1234')],entries,skip),/size mismatch/);
  await assert.rejects(collect([Buffer.from('123456')],entries,skip),/size mismatch/);
  await assert.rejects(collect([Buffer.from('12345'),Buffer.from('6')],entries,new Set()),/size mismatch/);
});

test('manifest rejects duplicate, invalid and unknown omitted entries before allocation', async () => {
  for (const entries of [[['a',0]],[['a',1.5]],[['a',NaN]],[['../x',1]],[['a',1],['a',1]],[['x',Number.MAX_SAFE_INTEGER],['y',1]]]) {
    await assert.rejects(collect([],entries,new Set()),/Invalid or duplicate/);
  }
  await assert.rejects(collect([], [['a',1]], new Set(['b'])),/Unknown omitted/);
  await assert.rejects(collect(['x'], [['a',1]], new Set()),/binary data/);
});

test('gzip pipeline propagates CRC, input and destination errors without hanging', async t => {
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'orbit-archive-'));
  t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const file=path.join(dir,'scene.gz'), valid=gzipSync(Buffer.from('helloWORLD'));
  const entries=[['hello',5],['world',5]], saved=[];
  await fs.writeFile(file,valid);
  await extractSceneArchive(file,entries,new Set(['hello']),(id,bytes)=>saved.push([id,bytes.toString()]));
  assert.deepEqual(saved,[['world','WORLD']]);
  await assert.rejects(extractSceneArchive(file,entries,new Set(),()=>{throw Error('write failed')}),/write failed/);
  await assert.rejects(extractSceneArchive(file,entries,new Set(),async()=>{throw Error('async write failed')}),/async write failed/);
  await assert.rejects(extractSceneArchive(path.join(dir,'missing.gz'),entries,new Set(),()=>{}),/ENOENT/);
  const damaged=Buffer.from(valid);damaged[damaged.length-8]^=0xff;
  await fs.writeFile(file,damaged);
  await assert.rejects(extractSceneArchive(file,entries,new Set(),()=>{}),/incorrect data check|Z_DATA_ERROR/);
});
