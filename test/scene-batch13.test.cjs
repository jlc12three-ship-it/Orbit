const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {sceneryDetail13,sceneryGroups13}=require('../scripts/scene-batch13.cjs');

// Exercise the actual bundled renderer types. This does not require a DOM or
// a GPU, and detects incompatible changes in the tree-shaken Three runtime.
const read=file=>fs.readFileSync(require.resolve(file),'utf8');
const runtime=read('../renderer/viewer-runtime.js');
const marker=runtime.indexOf('var Qt=i=>document.getElementById(i)');
assert(marker>0);
const core=read('../scripts/scene-batch13.cjs').split('if (typeof module')[0];
const {makeSceneBatches13,scenerySight13,grassSight13,ri,De,Qe,Oi,xs,N,Vn,Ce,Oe}=vm.runInNewContext(runtime.slice(0,marker)+core+
 ';return {makeSceneBatches13,scenerySight13,grassSight13,ri,De,Qe,Oi,xs,N,Vn,Ce,Oe};})()',{TextDecoder,TextEncoder,
  simplifyScenery13(g){const copy=g.clone();copy.userData.reduced=true;return copy;}});

function props({detailed=false,positions=[0,-.5,.5],cast=true}={}){
 const source=new ri(),scene=new ri(),camera=new De(45,1,.01,200);
 camera.position.z=5;
 scene.add(source);
 const base=new xs(),geo=detailed&&new Oi(1,1,1,20,20,20);
 for(const x of positions){
   const mesh=new Qe(geo||new Oi(1,1,1),base.clone());
   mesh.material.userData.sourceMaterial13=base.id;
   mesh.position.x=x;mesh.castShadow=cast;mesh.userData.wood=true;
   source.add(mesh);
 }
 const batch=makeSceneBatches13(source,scene),root=scene.children.at(-1);
 const draw=(tier='standard',height=1080,shadows=true)=>batch.start(camera,height,tier,shadows,false);
 const proxies=shadow=>root.children.filter(child=>child.castShadow===shadow&&child.visible);
 return {batch,source,root,scene,camera,draw,proxies};
}

test('projected size tiers use hysteresis, full detail for cinematic, and no simplification on invalid input',()=>{
 const detail=(p,previous)=>sceneryDetail13(p,'standard',previous);
 assert.equal(detail(50),'far');
 assert.equal(detail(50,'near'),'near');
 assert.equal(detail(56,'far'),'far');
 assert.equal(detail(195,'near'),'near');
 assert.equal(detail(195),'full');
 assert.equal(detail(1000),'full');
 assert.equal(detail(Infinity),'full');
 assert.equal(sceneryDetail13(220,'performance'),'near');
 assert.equal(sceneryDetail13(8,'cinematic'),'full');
});

test('draw groups respect material variants and exclude animated, transparent and custom depth meshes',()=>{
 const {source}=props({positions:[0,1,2,3,4,5,6,7,8]});
 const m=source.children;
 m[2].userData.current180=true;
 m[3].userData.grass24=[];
 m[4].material.transparent=true;
 m[5].material.color.setHex(0xff2200);
 m[6].customDepthMaterial={};
 m[7].userData.sky183=true;
 m[8].material.alphaTest=.3;
 const groups=sceneryGroups13(m);
 assert.equal(groups.length,1);assert.equal(groups[0].merge,true);
 assert.deepEqual(groups[0].members,[m[0],m[1]]);
});

test('instancing keeps off-screen casters, avoids light-side writes during camera motion and restores visibility',()=>{
 const {source,batch,proxies,draw,camera,root}=props({detailed:true,positions:[0,24,.5]});
 source.children[2].visible=false;
 draw('cinematic');
 const colour=proxies(false)[0],depth=proxies(true)[0];
 assert.equal(colour.count,1);assert.equal(depth.count,2);
 assert.equal(colour.instanceMatrix.meshPerAttribute,1);
 assert.equal(depth.instanceMatrix.array[28],24);
 assert.equal(depth.geometry,source.children[0].geometry);
 depth.onBeforeRender();assert.equal(depth.count,0);
 depth.onAfterRender();assert.equal(depth.count,2);
 const lightVersion=depth.instanceMatrix.version;
 batch.end();
 assert.equal(root.visible,false);
 assert.deepEqual([...source.children].map(x=>x.visible),[true,true,false]);
 camera.position.x=24;draw('cinematic');
 assert.equal(depth.instanceMatrix.version,lightVersion);
 assert.equal(colour.count,1);
 assert.equal(colour.instanceMatrix.array[12],24);
 batch.end();
 source.children[1].position.y=.55;draw('cinematic');
 assert(depth.instanceMatrix.version>lightVersion);
 assert.equal(colour.instanceMatrix.array[13],Math.fround(.55));
 batch.end();
});

test('packed procedural geometry follows density, terrain and swaps of equal visible counts',()=>{
 const {source,batch,proxies,draw}=props();
 source.children[1].visible=false;
 draw();
 const c=proxies(false)[0],g=c.geometry,n=source.children[0].geometry.index.count;
 assert.equal(g.drawRange.count,n*2);
 const first=Array.from(g.index.array.slice(0,n*2)),version=g.index.version;
 batch.end();draw();
 assert.equal(g.index.version,version);
 batch.end();
 source.children[1].visible=true;source.children[0].visible=false;
 draw();assert.notDeepEqual(Array.from(g.index.array.slice(0,n*2)),first);
 const pos=g.attributes.position;
 const low=pos.getY(24);
 batch.end();source.children[1].position.y+=.375;draw();
 assert.equal(pos.getY(24),low+.375);
 batch.end();
 source.children[2].visible=false;
 draw();assert.equal(g.drawRange.count,n);batch.end();
 source.children[0].visible=true;source.children[1].visible=false;source.children[2].visible=true;
 draw();assert.deepEqual(Array.from(g.index.array.slice(0,n*2)),first);
 batch.end();
});

test('switching tiers preserves the original, releases derived buffers once and leaves animated props alone',()=>{
 const {source,root,scene,batch,draw,proxies}=props({detailed:true,cast:false});
 let meshDisposals=0,reducedDisposals=0,sourceDisposals=0;
 const original=source.children[0].geometry;
 original.addEventListener('dispose',()=>sourceDisposals++);
 draw('performance',180,false);
 const reduced=proxies(false)[0].geometry;
 assert(reduced.userData.reduced);
 reduced.addEventListener('dispose',()=>reducedDisposals++);
 assert.equal(proxies(true).length,0);
 batch.end();draw('cinematic',180,false);
 assert.equal(proxies(false)[0].geometry,original);
 for(const mesh of root.children)mesh.addEventListener('dispose',()=>meshDisposals++);
 batch.dispose();
 assert(source.children.every(x=>x.visible));
 assert.equal(scene.children.length,1);
 assert.equal(reducedDisposals,1);
 assert.equal(sourceDisposals,0);
 assert.equal(meshDisposals,2);
});

test('foreground protection narrows at the lens and excludes scenery behind the subject',()=>{
 const eye=new N(0,0,6),direction=new N(0,0,-6);
 function intersects(x,z,pad=.75){
   return scenerySight13(new Vn(new N(x,-.02,z),new N(x+.04,.02,z+.04)),eye,direction,pad);
 }
 assert(intersects(.3,2));
 assert(!intersects(.3,5.6));
 assert(!intersects(.3,2,0));
 assert(!intersects(.1,-1));
 assert(!intersects(.1,7));
 assert(intersects(0,1));
});

test('grass clipping preserves whole patches and restores them after motion, terrain edits or subject removal',()=>{
 const g=new Ce(),eye=new N(0,0,4),target=new N();
 const p=new Oe(new Float32Array([0,0,2,.1,0,2,0,.1,2, 1,0,2,1.1,0,2,1,.1,2]),3);
 g.setAttribute('position',p);
 g.setIndex([0,1,2,3,4,5]);
 const grass=new Qe(g,new xs());
 grass.userData.grass24=[{start:0,end:3},{start:3,end:6}];
 const visible=()=>Array.from(g.index.array.slice(0,g.drawRange.count));
 grassSight13(grass,eye,target,.7);
 assert.deepEqual(visible(),[3,4,5]);
 const v=g.index.version;
 grassSight13(grass,eye,target,.7);
 assert.equal(g.index.version,v);
 eye.x=2;grassSight13(grass,eye,target,.7);
 assert.deepEqual(visible(),[0,1,2]);
 for(let i=3;i<6;i++)p.setY(i,1);
 p.needsUpdate=true;
 grassSight13(grass,eye,target,.7);
 assert.deepEqual(visible(),[0,1,2,3,4,5]);
 eye.x=0;grassSight13(grass,eye,target,.7);
 assert.deepEqual(visible(),[3,4,5]);
 grassSight13(grass,eye,target,0);
 assert.deepEqual(visible(),[0,1,2,3,4,5]);
});
