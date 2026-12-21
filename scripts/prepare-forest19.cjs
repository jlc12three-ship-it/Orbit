const fs=require('node:fs');
module.exports=function prepareForest19(source){
  function edit(a,b){
    const i=source.indexOf(a);
    if(i<0||source.lastIndexOf(a)!==i)throw Error('Missing Forest loading anchor '+a.slice(0,64));
    source=source.slice(0,i)+b+source.slice(i+a.length);
  }
  const helpers=fs.readFileSync(require.resolve('./forest-queue19.cjs'),'ascii').split('if (typeof module')[0];
  edit('let forestGrassJob;',helpers+`
const forestProps19=[];
let forestGrassJob;
function loadForestProps19(frame,loadTerrain){
 if(frame!==forestFrame||frame.token!==envToken122)return;
 const complete=drainForest19(forestProps19,()=>performance.now(),error=>{
  console.warn('Forest prop skipped',error.message);
 });
 if(!complete){
  forestAfterQuiet(frame,0,()=>loadForestProps19(frame,loadTerrain));
  return;
 }
 // Inspector or export can have drawn a non-preview frame in the meantime.
 // Invalidate any partial batch before the first full-quality view.
 sceneryBatches13?.dispose();sceneryBatches13=null;
 loadTerrain();
}
`);
  edit('function buildSet123(name){forestGrassJob=undefined;', 'function buildSet123(name){forestProps19.length=0;forestGrassJob=undefined;');
  // Reserve the variation at placement time. Job scheduling cannot change the
  // seed sequence, positions, rotations, wind, grass distribution or materials.
  edit('function place(key,x,z,size,rot){',`function place(key,x,z,size,rot,crown19=false){
 const sample19=rand();
 if(name==='Forest'&&forestFastPreview()&&key!=='fern_02'){
  forestProps19.push(()=>{
   const m=makeProp19();
   m.position.y=(floor.userData.height174?.(x,z)||0)-size*(m.userData.bury||.014);
   registerScenery23(m);
  });
 }else makeProp19();
 function makeProp19(){`);
  edit('let v=item.models[Math.floor(rand()*item.models.length)];',
       'let v=item.models[Math.floor(sample19*item.models.length)];');
  edit('set123.add(m);protectScenery(m)}\nfunction stone16',`set123.add(m);protectScenery(m);
  if(crown19){m.userData.bury=-.36;m.castShadow=false}
  return m;
 }
}
function stone16`);
  edit("part,x,z,h*.72,rot);let m=set123.children.at(-1);m.userData.bury=-.36;m.castShadow=false",
       "part,x,z,h*.72,rot,true);");
  edit("forestLastInput?240-(performance.now()-forestLastInput):0",
       "forestLastInput?frame.timing.idle-(performance.now()-forestLastInput):0");
  edit('forestAfterQuiet(frame,48,','forestAfterQuiet(frame,frame.timing.finish,');
  edit('status.dataset.firstFrameMs=String(Math.round(performance.now()-frame.started));',`const first=performance.now()-frame.started;
  frame.timing=forestTiming19(first);
  status.dataset.firstFrameMs=String(Math.round(first));
  status.dataset.pendingForestProps=String(forestProps19.length);`);
  edit("for(const key of ['firstFrameMs','cameraDistance'", "for(const key of ['pendingForestProps','firstFrameMs','cameraDistance'");
  edit('if(rendered)forestAfterQuiet(frame,64,loadTerrain);',
       'if(rendered)forestAfterQuiet(frame,frame.timing.begin,()=>loadForestProps19(frame,loadTerrain));');
  edit('restoreForestGrass(token);\n const started=performance.now();',
       "if(name==='Forest')Qt('envStatus122').dataset.pendingForestProps='0';\n restoreForestGrass(token);\n const started=performance.now();");
  edit('[[trees,44],[props,28]]','[[trees,24],[props,14]]');
  edit('const quality=forestFastPreview() ? .65 : 1;', 'const quality=forestFastPreview() ? .5 : 1;');
  return source;
};
