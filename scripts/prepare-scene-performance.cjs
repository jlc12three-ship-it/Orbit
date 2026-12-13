module.exports = function prepareScenePerformance(source) {
  function edit(before, after) {
    const index = source.indexOf(before);
    if (index < 0 || source.indexOf(before, index + before.length) >= 0) {
      throw Error('Could not locate Orbit scene performance section: ' + before);
    }
    source = source.slice(0, index) + after + source.slice(index + before.length);
  }

  edit('async function applyPhotoAssets(name,token){', `async function readSceneTextureAsset(id){
 const asset=document.getElementById(id);
 if(!asset)throw Error('Missing scene texture: '+id);
 if(asset.hasAttribute('data-orbit-asset')&&window.orbitEmbeddedAssets?.readTexture){
  return window.orbitEmbeddedAssets.readTexture(id);
 }
 return asset.textContent;
}
async function applyPhotoAssets(name,token){`);
  edit("const img=new Image();img.src='data:image/webp;base64,'+Qt('ph-'+k).textContent;",
    "const payload=await readSceneTextureAsset('ph-'+k);if(token!==envToken122)return null;const img=new Image();img.src='data:image/webp;base64,'+payload;");
  edit('if(!envCache122[name]){const d=JSON.parse(document.getElementById("envAsset-"+name).textContent);envCache122[name]=Promise.all([load(d.diff),load(d.normal),load(d.arm)]).then(([diff,normal,arm])=>{',
    'if(!envCache122[name]){envCache122[name]=readSceneTextureAsset("envAsset-"+name).then(async payload=>{const d=JSON.parse(payload);const [diff,normal,arm]=await Promise.all([load(d.diff),load(d.normal),load(d.arm)]);');
  edit("if(name==='Lava'){let img=new Image(),t=new Be(img);t.wrapS=t.wrapT=1000;t.flipY=false;img.onload=()=>{t.needsUpdate=true;gi=true};img.src=JSON.parse(Qt('wood13').textContent).fire.diff;floor.material.emissiveMap=t;floor.material.emissive.set(0xff600d);floor.material.emissiveIntensity=2.6}",
    `if(name==='Lava')void window.orbitEmbeddedAssets.readTexture('scenery-fire').then(async payload=>{
      if(token!==envToken122)return;
      const img=new Image();img.src=JSON.parse(payload).diff;
      await img.decode();
      if(token!==envToken122)return;
      const texture=new Be(img);texture.wrapS=texture.wrapT=1000;texture.flipY=false;texture.needsUpdate=true;
      floor.material.emissiveMap=texture;floor.material.emissive.set(0xff600d);
      floor.material.emissiveIntensity=2.6;floor.material.needsUpdate=true;world134();gi=true;
    }).catch(error=>{if(token===envToken122)Qt('envStatus122').textContent=error.message;});`);

  edit("const count=id==='grass_medium_02'?210:600;",
    "const standardCount=id==='grass_medium_02'?210:600;\n const count=scenePerformance?Math.round(standardCount*.45):standardCount;");
  edit('const [u,y,v]=part.p.subarray(j,j+3),nx=part.n[j],ny=part.n[j+1],nz=part.n[j+2];',
    'const u=part.p[j],y=part.p[j+1],v=part.p[j+2],nx=part.n[j],ny=part.n[j+1],nz=part.n[j+2];');
  edit('world134();gi=true;if(worlds15[name]){', `Qt('envStatus122').dataset.grassTriangles=String(set123.children.reduce(
  (total,mesh)=>total+(mesh.userData.grass24?mesh.geometry.index.count/3:0),0));
world134();gi=true;if(worlds15[name]){`);

  edit('function Nh(){', `const sceneQualityKey='orbit-scene-quality';
let scenePerformance=false;
try{scenePerformance=localStorage.getItem(sceneQualityKey)==='performance';}catch{}
function applySceneQuality(){
 const shadow=lights[0].shadow, size=scenePerformance?2048:4096;
 if(shadow.mapSize.x!==size){
  shadow.map?.dispose();shadow.map=null;
  shadow.mapPass?.dispose();shadow.mapPass=null;
  shadow.mapSize.set(size,size);shadow.needsUpdate=true;
  Dn.shadowMap.needsUpdate=true;
 }
 Nh();
}
document.addEventListener('DOMContentLoaded',()=>{
 const settings=[...document.querySelectorAll('dialog.dialog194')].find(dialog=>dialog.querySelector('h3')?.textContent==='Settings');
 const close=settings?.querySelector('form[method="dialog"]');
 if(!close)return;
 const label=document.createElement('label');
 label.className='orbit-theme-setting';
 label.textContent='Scene quality';
 const select=document.createElement('select');
 select.id='orbitSceneQuality';
 select.add(new Option('Standard','standard'));
 select.add(new Option('Performance','performance'));
 select.value=scenePerformance?'performance':'standard';
 select.onchange=()=>{
  scenePerformance=select.value==='performance';
  try{localStorage.setItem(sceneQualityKey,select.value);}catch{}
  applySceneQuality();
  if(['Road','Swamp','Forest','Meadow'].includes(setName123)){setName123='';environment();}
 };
 label.append(select);close.before(label);
});
function Nh(){`);
  edit('Dn.setPixelRatio(Math.min(devicePixelRatio,2)),Dn.setSize', 'Dn.setPixelRatio(Math.min(devicePixelRatio,scenePerformance?1:2)),Dn.setSize');
  edit('}Nh();Lh();environment();material();', '}applySceneQuality();Lh();environment();material();');
  edit("let count=Math.ceil(o.items.length*Math.min(1,a/({particles:4,rain:2,snow:3,bubbles:3,mist:1.5}[kind])));",
    "let count=Math.ceil(o.items.length*(scenePerformance?.55:1)*Math.min(1,a/({particles:4,rain:2,snow:3,bubbles:3,mist:1.5}[kind])));");
  edit("m.visible=i<Math.ceil(o.items.length*a);if(!m.visible)", "m.visible=i<Math.ceil(o.items.length*a*(scenePerformance?.55:1));if(!m.visible)");
  return source;
};
