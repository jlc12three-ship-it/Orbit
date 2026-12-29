'use strict';
const fs=require('node:fs');
const path=require('node:path');
module.exports=function prepareAssets15(input){
  let source=input;
  function edit(key,value){
    const i=source.indexOf(key);
    if(i<0||i!==source.lastIndexOf(key))throw Error('Scene anchor invalid: '+key.slice(0,55));
    source=source.slice(0,i)+value+source.slice(i+key.length);
  }
  function read(file){
    const code=fs.readFileSync(path.join(__dirname,'elderwood',file),'utf8').replace(/\r\n/g,'\n');
    if(/[^\x00-\x7F]/.test(code))throw Error('Expected ASCII shader or source file: '+file);
    return code.split('if (typeof module')[0];
  }
  require('./elderwood/amber.cjs')(edit,read);
  const helpers=['collection','ground','oak','plants','ruin','built','elements','wild'].map(file=>read(file+'.cjs')).join('\n');
  edit('function disposeOrbitScenery(){',helpers+'\nfunction disposeOrbitScenery(){\n clearAssets15();');
  edit('u.tier13.value=spec.level;',`u.tier13.value=spec.level;
    syncAssets15(!!spec.level);
    refreshDetails15();`);
  edit("if(Qt('env122').value==='Forest'){\n lights[0].position.set(-5.4", "if(Qt('env122').value==='Forest'&&amber15()){\n lights[0].position.set(-5.4");
  edit("u.forest14.value=name==='Forest'&&spec.level===2?1:0;", "u.forest14.value=name==='Forest'&&spec.level===2&&amber15()?1:0;");
  edit('const data = await readTexture(\'ph-\'+key+\'_\'+field);',`const data = key.startsWith('new_') ? await tileRead15(key.slice(4),field) : await readTexture('ph-'+key+'_'+field);`);
  edit('const texture = await decode(data,field);','const texture = await decode(data,field,key);');
  edit("async (data,field) => {\n      const image = await sceneImage('data:image/webp;base64,'+data,'Terrain detail decode');",
     `async (data,field,materialKey) => {
      if(materialKey.startsWith('new_')){
        const texture=terrainTexture(data);
        texture.anisotropy=Math.min(4,Dn.capabilities.getMaxAnisotropy());
        if(field==='Diffuse')texture.colorSpace='srgb';
        return texture;
      }
      const image = await sceneImage('data:image/webp;base64,'+data,'Terrain detail decode');`);
  edit("const detail=enabled&&tier==='cinematic'&&photoMaps?.length>=3&&photoMaps[0]===material.map\n      ?terrainDetailMaps13[name]:undefined;",
    `// The 1k detail tiles are independent of the primary maps. Start the
    // bounded secondary stream in parallel, even before the first photo binds.
    // The terrain shader remains disabled until its primary maps are valid.
    const detail=tier!=='performance' && Qt('ground').checked && name===setName123 &&
      !name.startsWith('Studio') && !forestFastPreview()
      ? tileChoice15(name,detail15(),tier):undefined;`);
  edit("params.detailEnergy13.value=detail==='sand_01'?.34:1;","params.detailEnergy13.value=detail==='sand_01'?.34:detail==='new_coast'?.66:detail==='new_basalt'?.73:detail==='new_stone'?.71:1;");
  edit('<div id="scene134">',`<div id="scene134"><div id="collection15">
  <label id="amberRow15" hidden><input type="checkbox" id="amber15" checked> Amber Clearing</label></div>`);
  edit("const projectSceneFields = [","const projectSceneFields = ['amber15',");
  edit("const envIds194=[","const envIds194=['amber15',");
  edit("function applyDensity(){gi=true;}",`function applyDensity(){gi=true;}
  Qt('amber15').addEventListener('change',()=>{lighting();gi=true;});
  Qt('resetAll58').addEventListener('click',()=>{Qt('amber15').checked=true;refreshDetails15();});`);
  // Output quality is a local preference. It must not silently change when
  // a project restores effect intensities from another machine.
  edit('if (field) fields[field.id] = field.type', "if (field&&field.id!=='effectsDetail15') fields[field.id] = field.type");
  edit('const field = Qt(id), value = scene.fields[id];',"if(id==='effectsDetail15')continue;const field = Qt(id), value = scene.fields[id];");
  return source;
};
