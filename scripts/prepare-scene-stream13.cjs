const fs = require('node:fs');

module.exports = function prepareSceneStream13(source) {
  function edit(before, after) {
    const start = source.indexOf(before);
    if (!before || start < 0 || source.indexOf(before, start + before.length) >= 0) {
      throw Error('Missing or ambiguous scene streaming anchor: ' + before.slice(0, 70));
    }
    source = source.slice(0, start) + after + source.slice(start + before.length);
  }
  const helper = ['scene-stream13','scene-cache18'].map(id =>
    fs.readFileSync(require.resolve('./'+id+'.cjs'), 'ascii').split('if (typeof module')[0]
  ).join('\n') + '\nconst readProp18=propReader18(id=>window.orbitEmbeddedAssets.read(id));\n';
  edit('function meshes24(id){', helper + 'function meshes24(id){');
  edit('new C(Uint8Array.from(atob(v),c=>c.charCodeAt(0)).buffer)', 'new C(sceneBytes13(v).buffer)');
  edit('const raw=x=>Uint8Array.from(atob(x),c=>c.charCodeAt(0)).buffer;',
    'const propTexture13=scenePropTextures13(texture);');
  edit("if(!v.geo){let [p,n,u,ix]=v,g=new Ce();g.setAttribute('position',new le(Float32Array.from(new Int16Array(raw(p)),a=>a/30000),3));g.setAttribute('normal',new le(Float32Array.from(new Int8Array(raw(n)),a=>a/127),3));g.setAttribute('uv',new le(new Float32Array(raw(u)),2));g.setIndex(Array.from(new Uint32Array(raw(ix))));v.geo=g}",
    `if(!v.geo){
 const {positions,normals,uvs,indices}=unpackSceneMesh13(v),g=new Ce();
 g.setAttribute('position',new Oe(positions,3));
 g.setAttribute('normal',new Oe(normals,3));
 g.setAttribute('uv',new Oe(uvs,2));
 g.setIndex(new Oe(indices,1));
 v.geo=g;
}`);
  edit('map:texture(item.diff,true),normalMap:item.nor?texture(item.nor,false):null',
    'map:propTexture13(item.diff,true),normalMap:item.nor?propTexture13(item.nor,false):null');
  edit('const decoded=atob(data.hdr),bytes=new Uint8Array(decoded.length);for(let i=0;i<decoded.length;i++)bytes[i]=decoded.charCodeAt(i);',
    'const bytes=sceneBytes13(data.hdr);');

  // Keep one copy of the asset lookup table for the runtime and packager.
  const start = source.indexOf('async function applyPhotoAssets(name,token){');
  const plan = source.indexOf(' const ground={', start);
  const end = source.indexOf(' const keys=ground?', plan);
  const assign = source.indexOf(' if(ground){\n const [diff,normal,arm]=photoMaps;', end);
  if (start < 0 || plan < start || end < plan || assign < end) throw Error('Cannot locate photo map plan.');
  const lookup = source.slice(plan, end);
  edit(source.slice(start, assign), `function scenePhotoPlan13(name,visible){
${lookup} const keys=ground&&visible?['Diffuse','nor_gl','arm'].map(k=>ground+'_'+k):[];
 if(sky)keys.push(sky);
 return {ground:visible&&ground,sky,keys};
}
async function applyPhotoAssets(name,token){
 if(token!==envToken122)return;
 const {ground,sky,keys}=scenePhotoPlan13(name,Qt('ground').checked);
 if(!keys.length)return;
 const serial=++photoSerial13,status=Qt('envStatus122');
 status.dataset.photoPhase='loading';
 try{
 const maps=await photoStream13.load(keys);
 if(token!==envToken122||serial!==photoSerial13||maps.some(map=>!map))return;
 photoMaps=maps;
`);
  edit(`var photoMaps, photoSky;
function releasePhotoAssets(){
 for(const t of photoMaps||[])t.dispose();
 photoMaps=[];photoSky=null;
}`, `var photoMaps, photoSky;
let photoSerial13=0;
const photoStream13=scenePhotoStream13(
 k=>sceneDeadline(()=>readSceneTextureAsset('ph-'+k),'Scene photo read'),
 payload=>sceneImage('data:image/webp;base64,'+payload,'Scene photo decode'),
 image=>{const tex=new Be(image);tex.needsUpdate=true;return tex}
);
function releasePhotoAssets(){
 const {keys}=scenePhotoPlan13(Qt('env122').value,Qt('ground').checked);
 photoStream13.keep(keys);
 Qt('envStatus122').dataset.photoPhase=keys.length?'pending':'off';
 photoMaps=[];photoSky=null;
}`);
  edit(` }else floor.material.normalScale.setScalar(.82);
 world134();lighting();gi=true;`, ` }else floor.material.normalScale.setScalar(.82);
 world134();lighting();gi=true;
 status.dataset.photoPhase='ready';`);
  edit(`if(token===envToken122){
   const status=Qt('envStatus122');
   status.dataset.photoError=error.message;`, `if(token===envToken122&&serial===photoSerial13){
   status.dataset.photoPhase='fallback';
   status.dataset.photoError=error.message;`);
  // Forest already waits for its first frame before requesting terrain.
  // Other scenes still need the sky for reflections when the floor is hidden.
  // Toggling visibility does not change any geometry, preset or seed.
  edit("Qt('ground').onchange=environment;", "Qt('ground').onchange=()=>{clearSight();world134();};");
  edit(`const frame=forestFrame;
 if(frame&&!frame.preview&&frame.token===envToken122&&Qt('ground').checked&&!photoMaps?.length){`,
    `const frame=forestFrame;
 if(!frame&&setName123&&Qt('ground').checked&&photoMaps?.length<3){
  void applyPhotoAssets(setName123,envToken122);
 }
 if(frame&&!frame.preview&&frame.token===envToken122&&Qt('ground').checked&&!photoMaps?.length){`);
  return source;
};
