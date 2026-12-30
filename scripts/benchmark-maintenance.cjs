// Run with an untouched release checkout: node scripts/benchmark-maintenance.cjs ../baseline
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { tmpdir } = require('node:os');
const { performance } = require('node:perf_hooks');
const { createHash } = require('node:crypto');
const baseline = path.resolve(process.argv[2] || '../baseline');
const candidate = path.resolve(__dirname, '..');

function overlap(root) {
  const source = ['mesh-picking.cjs','overlap-kernel.cjs'].map(file =>
    readFileSync(path.join(root, 'scripts', file), 'utf8')).join('\n');
  return new Function(source + '\nreturn measureOverlapSurfaces;')();
}
function grid(n, z) {
  const positions = [];
  for (let y=0;y<n;y++) for(let x=0;x<n;x++) {
    const p=(a,b)=>[a,b,z+.04*Math.sin(a*.6)*Math.cos(b*.5)];
    positions.push(...p(x,y),...p(x+1,y),...p(x,y+1),...p(x+1,y),...p(x+1,y+1),...p(x,y+1));
  }
  return { positions: Float32Array.from(positions), matrix: [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1] };
}
const hash = (...arrays) => createHash('sha256').update(Buffer.concat(arrays.map(a => Buffer.from(a.buffer,a.byteOffset,a.byteLength)))).digest('hex');
const median = a => [...a].sort((a,b)=>a-b)[Math.floor(a.length/2)];
async function measure(name, functions, signature, trials=7) {
  const results=[[],[]], hashes=[];
  for (let i=0;i<trials+1;i++) for(const j of i%2?[1,0]:[0,1]) {
    const start=performance.now(), result=await functions[j](), elapsed=performance.now()-start;
    const sign=signature(result);
    if(hashes[j]) assert.equal(sign,hashes[j]); else hashes[j]=sign;
    if(i) results[j].push(elapsed);
  }
  assert.equal(hashes[0],hashes[1],name+' output mismatch');
  const [before,after]=results.map(median);
  return {name, trials, beforeMs:before, afterMs:after, speedup:before/after, identical:true,
    hash:hashes[0], samples:results};
}
async function main() {
  const roots=[baseline,candidate];
  const primary=grid(75,0), reference=grid(75,.25);
  const p=(x,y,z)=>({x,y,z});
  const jointCount=26, vertexCount=200000;
  const joints=Array.from({length:jointCount},(_,i)=>({i}));
  const segments=joints.map(({i})=>({i,start:p(i*.12,Math.sin(i)*.5,0),delta:p(.13,.06,.01),len:.0206}));
  const rest=Float32Array.from({length:vertexCount*3},(_,i)=>Math.sin(i*.123)*1.5+1);
  const input={vertexCount,rest,rigidOwners:new Int8Array(vertexCount).fill(-1),joints,jointCount,
    parents:new Int8Array(jointCount).fill(-1),activeRig:'creature',span:3,segments,up:null,headForward:null,
    tailJoints:[20,21,22,23,24,25],torsoJoints:[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19],
    planted:-Infinity,legIsolation:false,thighGate:0,shinGate:0,footwear:[],availableLegSegments:[]};
  const results=[];
  results.push(await measure('Overlap: 11,250 triangles per mesh',roots.map(root=>{const fn=overlap(root);return ()=>fn(primary,reference);}),v=>hash(v)));
  results.push(await measure('Creature weights: 200,000 vertices / 26 joints',roots.map(root=>{const fn=require(path.join(root,'scripts/rig-weight-kernel.cjs')).computeRigWeights;return ()=>fn(input);}),v=>hash(v.owners,v.weights)));
  const temp=await fs.mkdtemp(path.join(tmpdir(),'orbit-maintenance-'));
  try {
    const models=path.join(temp,'models'); await fs.mkdir(models);
    for(let i=0;i<2500;i+=100) await Promise.all(Array.from({length:100},(_,j)=>fs.writeFile(path.join(models,'mesh-'+String(i+j).padStart(5,'0')+'.obj'),'v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n')));
    const collections=roots.map((root,i)=>require(path.join(root,'collection-folders.cjs')).createCollectionFolders(path.join(temp,'prefs'+i+'.json'),1024));
    await Promise.all(collections.map(c=>c.choose(models)));
    const sig=v=>createHash('sha256').update(JSON.stringify(v.files.map(({name,size,lastModified,relativeFolder})=>({name,size,lastModified,relativeFolder})))).digest('hex');
    results.push(await measure('Collection listing: 2,500 files',collections.map(c=>()=>c.browse('last')),sig));
    results.push(await measure('Collection search: 2,500 matches',collections.map(c=>()=>c.search('mesh-','OBJ')),sig));
  } finally { await fs.rm(temp,{recursive:true,force:true}); }
  console.log(JSON.stringify({node:process.version, platform:process.platform, arch:process.arch, results},null,2));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
