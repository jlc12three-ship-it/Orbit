const fs = require('node:fs');

module.exports = function prepareSceneReliability(source) {
  function edit(before, after) {
    const start = source.indexOf(before);
    if (start < 0 || source.indexOf(before, start + before.length) >= 0) {
      throw Error('Could not locate scene reliability section: ' + before);
    }
    source = source.slice(0, start) + after + source.slice(start + before.length);
  }

  const helper = fs.readFileSync(require.resolve('./scene-loading.cjs'), 'ascii').split("if (typeof module")[0];
  edit('const envAssets122=null,envCache122={};let envToken122=0;', helper + `
const envCache122=new Map();
let envToken122=0;

function sceneLoadStatus(token,phase,text){
 if(token!==envToken122)return;
 const status=Qt('envStatus122');
 status.dataset.loadPhase=phase;
 status.textContent=text;
 let retry=Qt('sceneTextureRetry');
 if(!retry){
  retry=document.createElement('button');
  retry.type='button';retry.id='sceneTextureRetry';retry.textContent='Retry textures';
  retry.onclick=environment;
  status.after(retry);
 }
 retry.hidden=phase!=='fallback';
}
function sceneImage(src,label){
 if(typeof src!=='string'||!src)throw Error(label+' is missing');
 return sceneDeadline(async()=>{
  const image=new Image();
  image.src=src;
  await image.decode();
  return image;
 },label,45000);
}
function terrainTexture(image){
 const texture=new Be(image);
 texture.wrapS=texture.wrapT=1000;
 texture.needsUpdate=true;
 return texture;
}
`);
  edit("const payload=await readSceneTextureAsset('ph-'+k);if(token!==envToken122)return null;const img=new Image();img.src='data:image/webp;base64,'+payload;\n await img.decode();return img;",
    "const payload=await sceneDeadline(()=>readSceneTextureAsset('ph-'+k),'Scene photo read');if(token!==envToken122)return null;return sceneImage('data:image/webp;base64,'+payload,'Scene photo decode');");
  edit("}catch(e){if(token===envToken122)Qt('envStatus122').textContent='Photo assets could not load';}", `
 }catch(error){
  if(token===envToken122){
   const status=Qt('envStatus122');
   status.dataset.photoError=error.message;
   status.title='Optional photo textures: '+error.message;
   if(name!=='Forest')status.textContent='Using base scene textures';
  }
 }`);
  edit("const name=Qt('env122').value,token=++envToken122;if(name!==\"Forest\")",
    "const name=Qt('env122').value,token=++envToken122;const status=Qt('envStatus122');status.title='';delete status.dataset.photoError;delete status.dataset.textureMs;sceneLoadStatus(token,'geometry',name==='Forest'?'Building Forest...':'');if(name!==\"Forest\")");

  const start = source.indexOf("Qt('envStatus122').textContent='Loading environment");
  const end = source.indexOf('function match17(){', start);
  if (start < 0 || end < 0) throw Error('Could not locate Forest terrain loader.');
  edit(source.slice(start, end), `
 const started=performance.now();
 const request=sceneTextureRequest(envCache122,name,async()=>{
  sceneLoadStatus(token,'read','Reading '+name+' textures...');
  const data=JSON.parse(await sceneDeadline(()=>readSceneTextureAsset('envAsset-'+name),'Environment texture read'));
  sceneLoadStatus(token,'decode','Decoding '+name+' textures...');
  const [diffImage,normalImage,armImage]=await Promise.all([
   sceneImage(data.diff,'Diffuse texture'),
   sceneImage(data.normal,'Normal texture'),
   name==='Forest'?null:sceneImage(data.arm,'Roughness texture'),
  ]);
  const bytes=Uint8Array.from(atob(data.hdr),c=>c.charCodeAt(0));
  if(bytes.byteLength!==1024*512*4*2)throw Error('Invalid environment sky data');
  const sky=new Ar(new Uint16Array(bytes.buffer),1024,512,1023,1016);
  sky.colorSpace='srgb-linear';sky.mapping=303;sky.flipY=true;
  sky.minFilter=sky.magFilter=1006;sky.needsUpdate=true;
  const diff=terrainTexture(diffImage),normal=terrainTexture(normalImage),arm=armImage&&terrainTexture(armImage);
  diff.colorSpace='srgb';
  return {diff,normal,arm,sky};
 },error=>{
  if(token===envToken122)Qt('envStatus122').title='Retrying after '+error.message;
 });
 sceneLoadStatus(token,'textures','Loading '+name+' textures...');
 request.then(({diff,normal,arm,sky})=>{
  if(token!==envToken122)return;
  const repeat=(name==='Forest'?90:200)/+Qt('terrain122').value;
  for(const texture of [diff,normal,arm])if(texture){
   texture.repeat.set(repeat,repeat);texture.anisotropy=8;
  }
  Object.assign(floor.material,{map:diff,normalMap:normal,roughnessMap:arm,needsUpdate:true});
  floor.material.color.setHex(0xffffff);
  Ga.environment=sky;Ga.environmentIntensity=+Qt('reflect122').value;
  Ga.environmentRotation.y=+Qt('rotation122').value*Math.PI/180;
  Ga.backgroundRotation.y=Ga.environmentRotation.y;
  if(name==='Forest'){Ga.background=new Ft(0x425b50);Ga.backgroundIntensity=1;Ga.backgroundBlurriness=0;}
  world134();lighting();
  Qt('envStatus122').dataset.textureMs=String(Math.round(performance.now()-started));
  sceneLoadStatus(token,'ready',name+' \\u00b7 Ready');
  void applyPhotoAssets(name,token);
 }).catch(error=>{
  if(token!==envToken122)return;
  sceneLoadStatus(token,'fallback',name+' \\u00b7 Using base scenery');
  Qt('envStatus122').title=error.message;
  void applyPhotoAssets(name,token);
 });
}
`);
  return source;
};
