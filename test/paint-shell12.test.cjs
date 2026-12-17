const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {captureShell12,classifyShell12}=require('../scripts/paint-shell12.cjs');
const prepareTags=require('../scripts/prepare-paint-tags12.cjs');
const prepareWorker=require('../scripts/prepare-model-worker.cjs');
const viewer=fs.readFileSync(require.resolve('../renderer/viewer-runtime.js'),'latin1');
const markup=fs.readFileSync(require.resolve('../renderer/viewer.html'),'latin1');
const full=markup.replace('<script src="viewer-runtime.js"></script>',()=>'<script>'+viewer+'</script>');
const prereqs=['prepare-rig-scan','prepare-scenery','prepare-paint','prepare-paint-history','prepare-performance'];
const prepared=prepareTags(prereqs.reduce((src,n)=>require('../scripts/'+n+'.cjs')(src),full));
const program=JSON.parse(prepareWorker(prepared).split('const orbitModelWorkerProgram=')[1].split(';\n')[0]);
function loadOBJ(text,worker=true){
 const input=new TextEncoder().encode(text).buffer;
 let raw;
 const context={TextDecoder,self:{postMessage:result=>{raw=result;}}};
 if(worker){
   vm.runInNewContext(program,context);
   context.self.onmessage({data:{buffer:input,isObj:true,prepareForViewer:true}});
 }else{
   vm.runInNewContext(program+'\nthis.parse=parseOrbitOBJ',context);
   raw={geometry:context.parse(input)};
 }
 assert(!raw.error,raw.error);
 return {positions:raw.geometry.attributes.position.array,tags:raw.geometry.userData.paintTags12};
}
const square='v 0 0 0\nv 3 0 0\nv 3 4 0\nv 0 4 0\n';
const face='f 1 2 3 4\n';
const byId=({parts,ids},i)=>parts[ids[i]];
test('OBJ object, group and material names follow actual parsed fan ranges, including negative indices and fallback parser',()=>{
 const source=square+'o Warrior\ng Sword\nusemtl Brass\n'+face+'g Cloak\nusemtl Velvet\nf -4 -3 -2\n';
 const input=loadOBJ(source),alt=loadOBJ(source,false);
 assert.deepEqual(JSON.parse(JSON.stringify(input.tags)),[
   {object:'Warrior',group:'Sword',material:'Brass',start:0,count:6},
   {object:'Warrior',group:'Cloak',material:'Velvet',start:6,count:3}
 ]);
 assert.deepEqual(JSON.stringify(alt.tags),JSON.stringify(input.tags));
 const mesh=classifyShell12(input);
 assert.equal(byId(mesh,5).material,'gold');assert.equal(byId(mesh,5).key,'weapon');
 assert.equal(byId(mesh,8).key,'cloth');assert.equal(byId(mesh,8).source,'obj');
 assert.deepEqual([...classifyShell12(alt).ids],[...mesh.ids]);
});
test('reordered and hidden OBJ triangle corners retain the original group',()=>{
 const input=loadOBJ(square+'g Sword\n'+face+'g Cloak\n'+face);
 const output=classifyShell12({...input,index:Uint16Array.of(6,7,8,0,1,2)});
 assert.equal(byId(output,0).label,'Sword');assert.equal(byId(output,6).label,'Cloak');
 assert.equal(output.ids[4],65535);assert.equal(output.parts.length,2);
 assert(output.parts.every(p=>p.count===3));
});
test('manual role and name win over the source. Unconfirmed rig names never supply paint hints',()=>{
 const input=loadOBJ(square+'g Cloak\n'+face);
 const g={userData:{paintTags12:input.tags}};
 const keep=Uint32Array.of(3,4,5);
 const manual=vm.runInNewContext('('+captureShell12.toString()+')()',{
   pi:{geometry:g},poseLayers:{source:g,ordered:[
     {name:'Clothing item 1',indices:Uint32Array.of(0,1,2)},
     {name:'Gold buckle',customName:true,anatomyRole:'prop',indices:keep},
     {name:'Hidden part',customName:true,visible:false,indices:Uint32Array.of(0,1,2)}
   ]}
 });
 assert.equal(manual.manual.length,1);assert.notEqual(manual.manual[0].indices,keep);
 const result=classifyShell12({...input,...manual});
 assert.equal(byId(result,0).source,'obj');assert.equal(byId(result,3).source,'manual');
 assert.equal(byId(result,3).material,'gold');assert.equal(byId(result,3).label,'Gold buckle');
});
test('single generic model names permit geometric classification, but an explicit material is usable',()=>{
 const unknown=classifyShell12(loadOBJ(square+'o ImportedDragon\n'+face));
 assert.equal(byId(unknown,0).key,'body');assert.equal(byId(unknown,0).source,'shape');
 const named=classifyShell12(loadOBJ(square+'o ImportedDragon\nusemtl Steel\n'+face));
 assert.equal(byId(named,0).material,'iron');
});
test('oversized or markup-like groups cannot create unbounded labels or part lists',()=>{
 const text=Array.from({length:4100},(_,i)=>'g <script> '+i+'-'+('a'.repeat(110))+'\nf 1 2 3\n').join('');
 const mesh=loadOBJ(square+text);
 assert.equal(mesh.tags.length,4096);
 const out=classifyShell12(mesh);
 assert(out.parts.length<=24);assert(out.parts.every(p=>p.label.length<=44&&!/[<>]/.test(p.label)));
 assert.equal(out.parts.reduce((acc,p)=>acc+p.count,0),4100*3);
});
function box(x,y,z,X,Y,Z){
 const corners=Array.from({length:8},(_,i)=>[i&1?X:x,i&2?Y:y,i&4?Z:z]);
 return [[0,2,3,1],[4,5,7,6],[0,1,5,4],[3,2,6,7],[2,0,4,6],[1,3,7,5]].flatMap(
   ([a,b,c,d])=>[a,b,c,a,c,d].flatMap(i=>corners[i]));
}
test('a base and two disconnected features stay separate from the core at every print scale',()=>{
 const p=new Float32Array([...box(-1,-2,1,1,2,11),...box(-4,-4,0,4,4,.5),...box(1,2,11,1.4,2.4,11.4)]);
 const classify=vm.runInNewContext('('+classifyShell12.toString()+')');
 const a=classify({positions:p}),b=classify({positions:p.map(x=>x*1024+128)});
 assert.equal(byId(a,0).key,'body');assert.equal(byId(a,36).key,'base');
 assert.equal(byId(a,72).key,'detail','one shared point must not merge shells');
 assert.deepEqual([...a.ids],[...b.ids]);
});
test('matched upper details are recognised as a pair while a single feature stays unclassified',()=>{
 function orb(x){
   const triangles=[];
   const point=(yaw,lat)=>[x+.18*Math.sin(lat)*Math.cos(yaw),-1+.18*Math.sin(lat)*Math.sin(yaw),8+.18*Math.cos(lat)];
   for(let i=0;i<12;i++)for(let j=0;j<6;j++){
     const u=2*Math.PI*i/12,v=2*Math.PI*((i+1)%12)/12;
     const a=Math.PI*j/6,b=Math.PI*(j+1)/6;
     if(j)triangles.push(...point(u,a),...point(u,b),...point(v,a));
     if(j<5)triangles.push(...point(v,a),...point(u,b),...point(v,b));
   }
   return triangles;
 }
 const single=[...box(-2,-1,0,2,1,10),...orb(-.5)];
 assert(!classifyShell12({positions:Float32Array.from(single)}).parts.some(p=>p.key==='eyes'));
 const b=classifyShell12({positions:Float32Array.from(single.concat(orb(.5)))});
 assert.equal(byId(b,36).key,'eyes');assert.equal(byId(b,36).material,'obsidian');
 assert.equal(byId(b,36).count,720);
});
test('bad geometry cannot create sparse out-of-range IDs',()=>{
 assert.throws(()=>classifyShell12({positions:new Float32Array(8)}));
 assert.throws(()=>classifyShell12({positions:new Float32Array(9),index:[0,1,3]}));
 assert.throws(()=>classifyShell12({positions:new Float32Array(9).fill(NaN)}));
});

function lathe(profile,count=64){
 const p=[];
 function vertex([r,h],i){
   const phi=(i%count)*2*Math.PI/count;
   return [r*Math.cos(phi),r*Math.sin(phi),h];
 }
 for(let j=1;j<profile.length;j++){
  const a=profile[j-1],b=profile[j];
  for(let i=0;i<count;i++){
   if(a[0])p.push(...vertex(a,i),...vertex(a,i+1),...vertex(b,i));
   if(b[0])p.push(...vertex(b,i),...vertex(a,i+1),...vertex(b,i+1));
  }
 }
 return new Float32Array(p);
}
test('a crisp annular fitting stays separate even when joined to a smooth plate along its full rim',()=>{
 const p=lathe([[1,0],[.8,0],[.65,0],[.5,0],[.35,0],[.22,0],[.14,0],[.14,.07],[.08,.07],[.08,0]]);
 const result=classifyShell12({positions:p});
 assert.deepEqual(result.parts.map(x=>x.label),['Body','Loop']);
 assert.equal(result.parts[1].count,3*2*64*3);
 const capped=classifyShell12({positions:lathe([[1,0],[.8,0],[.65,0],[.5,0],[.35,0],[.22,0],[.14,0],[.14,.07],[0,.07]])});
 assert(!capped.parts.some(x=>x.label==='Loop'));
});
test('a fused pedestal stops at its flat top while a stepped tapered body remains untouched',()=>{
 const stand=lathe([[0,0],[2.4,0],[2.4,.30],[.5,.30],[.5,10],[0,10]],96);
 const a=classifyShell12({positions:stand});
 assert.equal(byId(a,0).key,'base');
 assert.equal(byId(a,3*96*5).key,'body');
 const noDeck=lathe([[0,0],[2.4,0],[2.4,.3],[.5,2.5],[.5,10],[0,10]],96);
 assert(!classifyShell12({positions:noDeck}).parts.some(p=>p.key==='base'));
});

