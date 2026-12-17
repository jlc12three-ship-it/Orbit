const fs=require('node:fs');
module.exports=function prepareSceneBatch13(source){
  function edit(before,after){
    const i=source.indexOf(before);
    if(i<0||source.indexOf(before,i+1)!==-1)throw Error('Missing/ambiguous batch anchor: '+before);
    source=source.slice(0,i)+after+source.slice(i+before.length);
  }
  const code=['scene-lod13','scene-batch13'].map(name=>
    fs.readFileSync(require.resolve('./'+name+'.cjs'),'ascii').split('if (typeof module')[0]).join('\n');
  edit('function disposeOrbitScenery(){',code+`
let sceneryBatches13=null;
function disposeOrbitScenery(){
 sceneryBatches13?.dispose();sceneryBatches13=null;`);
  edit(' const material=original.clone();\n orbitSceneryMaterials.add(material);',
       ' const material=original.clone();\n material.userData.sourceMaterial13=original.id;\n orbitSceneryMaterials.add(material);');
  edit('var blockers23;', 'var blockers23, sightGrass13;');
  edit('blockers23=new Map();set123.traverse(registerScenery23);',
       'blockers23=new Map();sightGrass13=null;set123.traverse(registerScenery23);');
  edit('function registerScenery23(mesh){',`function registerScenery23(mesh){
 if(mesh.userData.grass24)sightGrass13=mesh;`);
  edit('m.userData.rock23=/rock|boulder|orbit-basalt|orbit-desert|orbit-moss/.test(key);',
       `m.userData.rock23=/rock|boulder|orbit-basalt|orbit-desert|orbit-moss/.test(key);
 m.userData.clearView13=!!item.mat.userData.leaves||/^(orbit-(table|stool|crate|staghorn|brain|seagrass)|wooden_barrels|dry_branches|tree_stump|pine_roots)/.test(key);`);
  // The tableware is generated in a separate loop from the tables.
  // Register complete sets together so removing a table never leaves floating cups.
  const table="obj('orbit-table',-3.85*Math.sin(a),-3.85*Math.cos(a),2.45,a,0)";
  const cups="shaft(x,1.05,z,.14+rand()*.12,.068,.083,j%2?dark:oak,.018,18);shaft(x,1.16,z,.018,.078,.078,material('',0x998157,.33),0,18)";
  edit(table,table+".userData.clearGroup='tavernTable'+i");
  edit(cups,`for(const mug of [${cups.replace(';',',')}]){mug.userData.clearGroup='tavernTable'+i;mug.userData.clearView13=true}`);
  edit(' if(!mesh.userData.tallOccluder)return;', ' if(!mesh.userData.tallOccluder&&!mesh.userData.clearView13)return;');
  edit(' if(pi.visible&&set123.visible&&blockers23?.size){\n set123.updateWorldMatrix(true,true);',` const viewSize13=pi.visible?Math.min(1.05,(pi.geometry.boundingSphere?.radius||1)*pi.scale.x*.57):0;
 if(set123.visible&&(sightGrass13||(pi.visible&&blockers23?.size)))set123.updateWorldMatrix(true,true);
 if(set123.visible&&sightGrass13?.visible)grassSight13(sightGrass13,mi.position,pi.position,viewSize13);
 if(pi.visible&&set123.visible&&blockers23?.size){`);
  const start=source.indexOf(' let lo=0,hi=.985;',source.indexOf('function renderScene23(){'));
  const end=source.indexOf(' for(const members of blockers23.values())',start);
  if(start<0||end<0)throw Error('Missing view corridor.');
  edit(source.slice(start,end),` return scenerySight13(box,start,delta,mesh.userData.clearView13?viewSize13:0);
 }
`);

  edit(' try{Dn.render(Ga,mi)}finally{for(const mesh of hidden)mesh.visible=true;}',`
 let active13;
 try{
  if(set123.visible&&set123.children.length&&!forestFastPreview()){
   active13=sceneryBatches13??=makeSceneBatches13(set123,Ga);
   const tier=typeof sceneTier13==='function'?sceneTier13():(scenePerformance?'performance':'standard');
   active13.start(mi,Dn.domElement.height,tier,Dn.shadowMap.enabled,!!sightGrass13||(pi.visible&&blockers23?.size));
  }
  Dn.render(Ga,mi);
 }finally{
  active13?.end();
  for(const mesh of hidden)mesh.visible=true;
 }`);
  return source;
};
