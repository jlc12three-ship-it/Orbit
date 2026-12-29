'use strict';
// Keep changes to the assembled legacy renderer in one checked transform.
module.exports = function prepareScenes21(source){
  function edit(from,to){
    const i=source.indexOf(from);
    if(!from||i<0||source.lastIndexOf(from)!==i)throw Error('Missing scene anchor: '+from.slice(0,58));
    source=source.slice(0,i)+to+source.slice(i+from.length);
  }
  // The photographic sky is already drawn by updateSky21. Retain clouds,
  // islands, their seeded heights and their shadows, but skip the hidden
  // dome, gradient, snow material and 161 x 161 terrain grid.
  const start=source.indexOf("let skyCanvas=document.createElement('canvas')");
  const end=source.indexOf("let cloud=document.createElement('canvas')",start);
  if(start<0||end<start||!source.slice(start,end).includes('set123.add(skyMesh)'))throw Error('Sky section missing');
  edit(source.slice(start,end),'');
  edit('let sky17;function air17','function air17');
  edit(' if(sky17)resources.add(sky17);\n sky17=null;','');
  edit('if(air17(name)&&sky17){','if(air17(name)){');
  edit(' if(air)for(const mesh of set123.children)if(mesh.userData.sky183)mesh.visible=false;','');
  edit('if(!atmosphere21.visible)return;',`if(!atmosphere21.visible){
   atmosphere21.material.uniforms.photoBorder.value=null;
   return;
 }`);
  edit('if(!hill135)hill135=new gs(100,100,160,160);','if(!air17(setName123)){\nif(!hill135)hill135=new gs(100,100,160,160);');
  edit('floor.geometry=hill135;','floor.geometry=hill135;\n}');
  edit('surface15?.map.dispose();surface15?.nor?.dispose();let swatch=',`surface15?.map?.dispose();surface15?.nor?.dispose();
if(air17(name))surface15={map:null,nor:null};
else {let swatch=`);
  edit('nor:swatch.nor?texture(swatch.nor,false):null};','nor:swatch.nor?texture(swatch.nor,false):null};}');
  edit("environment();shape135();Qt('density180').dispatchEvent", "environment();Qt('density180').dispatchEvent");
  // Match the scanned tabletop to its stools and rest the cups on it.
  // Retain the original seed progression and group-level sightline culling.
  edit("obj('orbit-table',-3.85*Math.sin(a),-3.85*Math.cos(a),2.45,a,0).userData.clearGroup='tavernTable'+i;",
    "const sideTable21=obj('orbit-table',-3.85*Math.sin(a),-3.85*Math.cos(a),2.10,a,0);sideTable21.scale.set(2.10,1.2,1.82);sideTable21.userData.clearGroup='tavernTable'+i;");
  edit('shaft(x,1.05,z,.14+rand()*.12,.068,.083,j%2?dark:oak,.018,18),shaft(x,1.16,z,.018,.078,.078,',
    'shaft(x,.844,z,.146+rand()*.009,.068,.083,j%2?dark:oak,.018,18),shaft(x,.989,z,.012,.078,.078,');
  edit('map:assetTexture24(id,false),side:tn,alphaTest:.38,roughness:.92',
    "map:assetTexture24(id,false),color:name==='Swamp'?0x899b69:name==='Road'?0xb4a471:0xffffff,side:tn,alphaTest:.38,roughness:.92");
  edit('emissiveIntensity:.65,opacity:.37','emissiveIntensity:.65,opacity:.18');
  // The centre of the lava plain should not compete with the subject.
  edit('floor.material.emissiveIntensity=1.32;', 'floor.material.emissiveIntensity=.69;');
  // A native URL avoids passing a base64 copy through both sides of the
  // desktop bridge. Keep the text path for older embedded scene documents.
  edit("if(asset.hasAttribute('data-orbit-asset')&&window.orbitEmbeddedAssets?.readTexture){",`
 if(asset.hasAttribute('data-native21')){
   return {localPhoto21:id,limit:photoLimit18(sceneTier13())};
 }
 if(asset.hasAttribute('data-orbit-asset')&&window.orbitEmbeddedAssets?.readTexture){`);
  return source;
};
