module.exports = function preparePerformance(source) {
  function edit(before, after) {
    const start = source.indexOf(before);
    if (start < 0 || source.indexOf(before, start + before.length) >= 0) {
      throw new Error('Could not locate Orbit performance section: ' + before);
    }
    source = source.slice(0, start) + after + source.slice(start + before.length);
  }

  // Validate the replacement before touching the displayed model or its rig.
  edit('function Dh(i){clear175();', 'function Dh(i){const meshOffset=orbitValidatedCenter(i);clear175();');
  edit('let t=i.getAttribute("position");if(!t?.count||t.count%3||!t.array.every(Number.isFinite))throw Error("Invalid mesh");i.computeBoundingBox();let e=i.boundingBox.getSize(new N),n=Math.max(...e.toArray());if(!(n>0))throw Error("Empty mesh");resetPoseProject(),i.center(),i.computeBoundingSphere()',
    'const t=i.getAttribute("position"),e=i.boundingBox.getSize(new N),n=Math.max(e.x,e.y,e.z);resetPoseProject(),i.translate(meshOffset.x,meshOffset.y,meshOffset.z),i.computeBoundingSphere()');
  edit('function Dh(i){const meshOffset', `function orbitValidatedCenter(geometry){
  const positions=geometry.getAttribute("position");
  if(!positions?.count||positions.count%3||!positions.array.every(Number.isFinite)){
    geometry.dispose();
    throw Error("Invalid mesh");
  }
  geometry.computeBoundingBox();
  const size=geometry.boundingBox.getSize(new N);
  if(!(Math.max(size.x,size.y,size.z)>0)){
    geometry.dispose();
    throw Error("Empty mesh");
  }
  return geometry.boundingBox.getCenter(new N).negate();
}
function Dh(i){const meshOffset`);
  edit('let t=++Rh;loadedRigMesh=null;loadedRigSource=null;pl("");', 'let t=++Rh;pl("");');
  edit('textContent="Reading mesh\\u2026",pi.visible=false,gi=true;', 'textContent="Reading mesh\\u2026",gi=true;');
  edit('catch(error){console.error("Orbit model load failed",error);', 'catch(error){if(t!==Rh)return;console.error("Orbit model load failed",error);');
  // Reposition the current scene when replacing the model. Its terrain and textures are unchanged.
  edit('add(Yi.target),Yi.update(),material(),environment(),orbit75Init()', 'add(Yi.target),Yi.update(),material(),floor.position.y=gl.position.y-.003,clearSight(),orbit75Init()');
  edit('Nh();Lh();environment();lighting();material();', 'Nh();Lh();environment();material();');

  // Only ASCII STL requires a header decode. OBJ and normal binary STL can skip it.
  edit(String.raw`let n=new TextDecoder().decode(e.slice(0,512));if(!/\.obj$/i.test(i.name)&&(e.byteLength<84||84+50*new DataView(e).getUint32(80,!0)!==e.byteLength)&&(!/^\s*solid/i.test(n)||n.includes("\0")))throw Error();Dh(/\.obj$/i.test(i.name)?parseOrbitOBJ(e):new ka().parse(e))`, String.raw`const isObj=/\.obj$/i.test(i.name);if(!isObj&&(e.byteLength<84||84+50*new DataView(e).getUint32(80,!0)!==e.byteLength)){const header=new TextDecoder().decode(new Uint8Array(e,0,Math.min(e.byteLength,512)));if(!/^\s*solid/i.test(header)||header.includes("\0"))throw Error();}Dh(isObj?parseOrbitOBJ(e):new ka().parse(e))`);
  // Keep the collection cache bounded and release GPU resources even on thumbnail errors.
  edit('for(let [f,im] of jobs){if(token!==orbit55cr)break;try{let key=f.webkitRelativePath+f.lastModified+f.size;',
    'for(let [f,im] of jobs){if(token!==orbit55cr)break;let geo,mat,rt,previousTarget;try{const key=JSON.stringify([f.webkitRelativePath,f.lastModified,f.size]);');
  edit("let geo=/\\.obj$/i.test(f.name)?parseOrbitOBJ(buf):new ka().parse(buf);", "geo=/\\.obj$/i.test(f.name)?parseOrbitOBJ(buf):new ka().parse(buf);");
  edit('if(!(n>0)){geo.dispose();continue}geo.center();', 'if(!(n>0))continue;geo.center();');
  edit('cam=new De(35,1,.01,100),mat=new xs({color:0xc9c5bd,roughness:.6}),mesh=new Qe(geo,mat);',
    'cam=new De(35,1,.01,100);mat=new xs({color:0xc9c5bd,roughness:.6});const mesh=new Qe(geo,mat);');
  edit('let rt=new Xe(160,160);Dn.setRenderTarget(rt);', 'rt=new Xe(160,160);previousTarget=Dn.getRenderTarget();Dn.setRenderTarget(rt);');
  edit('orbit55thumbCache.set(key,canvas.toDataURL());rt.dispose();geo.dispose();mat.dispose();gi=true;}im.src=orbit55thumbCache.get(key)}catch(e){Dn.setRenderTarget(null);im.alt=\'Preview unavailable\'}',
    `orbit55thumbCache.set(key,canvas.toDataURL());
    if(orbit55thumbCache.size>128)orbit55thumbCache.delete(orbit55thumbCache.keys().next().value);
   }
   const thumbnail=orbit55thumbCache.get(key);
   orbit55thumbCache.delete(key);orbit55thumbCache.set(key,thumbnail);
   im.src=thumbnail;
  }catch(e){im.alt='Preview unavailable'}
  finally{if(rt){Dn.setRenderTarget(previousTarget);rt.dispose();}geo?.dispose();mat?.dispose();if(rt)gi=true;}`);
  edit('async function orbit55collectionDraw(){let token=++orbit55cr,', `let stopCollectionThumbnails=null;
async function* visibleCollectionThumbnails(jobs){
 if(!jobs.length)return;
 if(typeof IntersectionObserver!=='function'){yield* jobs;return;}
 const watched=new Map(jobs.map(job=>[job[1].parentElement,job]));
 const queue=[];
 let wake=null,stopped=false,read=0;
 const observer=new IntersectionObserver(entries=>{
  for(const entry of entries){
   if(!entry.isIntersecting)continue;
   const job=watched.get(entry.target);
   if(!job)continue;
   queue.push(job);watched.delete(entry.target);observer.unobserve(entry.target);
  }
  wake?.();
 },{root:orbit55cv,rootMargin:'160px'});
 function stop(){stopped=true;observer.disconnect();wake?.();}
 stopCollectionThumbnails=stop;
 for(const card of watched.keys())observer.observe(card);
 try{
  while(!stopped){
   if(read<queue.length){const job=queue[read];queue[read++]=null;yield job;}
   else if(watched.size){await new Promise(resolve=>wake=resolve);wake=null;}
   else break;
  }
 }finally{
  stop();
  if(stopCollectionThumbnails===stop)stopCollectionThumbnails=null;
 }
}
async function orbit55collectionDraw(){stopCollectionThumbnails?.();let token=++orbit55cr,`);
  edit('for(let [f,im] of jobs){if(token!==orbit55cr)break;', 'for await(const [f,im] of visibleCollectionThumbnails(jobs)){if(token!==orbit55cr)break;');
  return source;
};
