module.exports = function prepareForestStartup(source) {
  function edit(before, after) {
    const start = source.indexOf(before);
    if (start < 0 || source.indexOf(before, start + before.length) >= 0) {
      throw Error('Could not locate Forest startup section: ' + before);
    }
    source = source.slice(0, start) + after + source.slice(start + before.length);
  }

  edit('let envToken122=0;', `let envToken122=0;
let forestFrame;
let forestGrassJob;

function beginForestFrame(name, token) {
 const status=Qt('envStatus122');
 for(const key of ['firstFrameMs','cameraDistance','cameraAzimuth','frameSerial'])delete status.dataset[key];
 forestFrame?.finish(false);
 forestFrame=undefined;
 if(name!=='Forest')return;
 const started=performance.now();
 let finish;
 const rendered=new Promise(resolve=>{finish=resolve;});
 forestFrame={token,started,rendered,finish,serial:0};
}

function recordForestFrame() {
 const frame=forestFrame;
 if(!frame||frame.token!==envToken122||setName123!=='Forest'||!set123.visible)return;
 const status=Qt('envStatus122');
 if(!frame.serial){
  status.dataset.firstFrameMs=String(Math.round(performance.now()-frame.started));
  // Let the browser present the base scene before starting grass and texture work.
  requestAnimationFrame(()=>setTimeout(()=>frame.finish(frame===forestFrame),0));
 }
 status.dataset.frameSerial=String(++frame.serial);
 status.dataset.cameraDistance=String(mi.position.distanceTo(Yi.target));
 status.dataset.cameraAzimuth=String(Yi.getAzimuthalAngle());
}

function restoreForestGrass(token){
 if(token!==envToken122||!forestGrassJob)return;
 const build=forestGrassJob;
 forestGrassJob=undefined;
 try{
  build();
  const grass=set123.children.at(-1);
  registerScenery23(grass);
  shape135();
  const status=Qt('envStatus122');
  status.dataset.grassTriangles=String(grass.geometry.index.count/3);
  status.dataset.sceneAssets=String(set123.children.filter(mesh=>mesh.visible&&mesh.isMesh&&!mesh.userData.sky183).length);
  gi=true;
 }catch(error){
  console.warn('Forest grass could not load',error);
 }
}
`);
  edit('function buildSet123(name){', 'function buildSet123(name){forestGrassJob=undefined;');
  edit('grassPatch24(name,rand);\nreturn}', 'forestGrassJob=()=>grassPatch24(name,rand);\nreturn}');
  edit("sceneLoadStatus(token,'geometry',name==='Forest'?'Building Forest...':'');", "beginForestFrame(name,token);sceneLoadStatus(token,'geometry',name==='Forest'?'Building Forest...':'');");
  edit("const started=performance.now();\n const request=sceneTextureRequest", `
 const loadTerrain=()=>{
 if(token!==envToken122)return;
 restoreForestGrass(token);
 const started=performance.now();
 const request=sceneTextureRequest`);
  edit("void applyPhotoAssets(name,token);\n });\n}\nfunction match17()", `void applyPhotoAssets(name,token);
 });
 };
 if(name==='Forest'){
  sceneLoadStatus(token,'frame','Preparing Forest preview...');
  void forestFrame.rendered.then(rendered=>{if(rendered)loadTerrain();});
 }else loadTerrain();
}
function match17()`);
  edit("const bytes=Uint8Array.from(atob(data.hdr),c=>c.charCodeAt(0));",
    "const decoded=atob(data.hdr),bytes=new Uint8Array(decoded.length);for(let i=0;i<decoded.length;i++)bytes[i]=decoded.charCodeAt(i);");
  edit("sceneLoadStatus(token,'ready',name+' \\u00b7 Ready');\n  void applyPhotoAssets(name,token);", `sceneLoadStatus(token,'ready',name+' \\u00b7 Ready');
  if(name==='Forest'){
   requestAnimationFrame(()=>setTimeout(()=>{if(token===envToken122)void applyPhotoAssets(name,token);},0));
  }else void applyPhotoAssets(name,token);`);
  edit('orbit72Render();draw75();', 'orbit72Render();recordForestFrame();draw75();');
  return source;
};
