function replace(source, before, after) {
  const start = source.indexOf(before);
  if (start < 0 || source.indexOf(before, start + before.length) >= 0) {
    throw new Error('Could not locate Orbit scene section: ' + before);
  }
  return source.slice(0, start) + after + source.slice(start + before.length);
}

module.exports = function prepareScenery(source) {
  const edit = (before, after) => { source = replace(source, before, after); };
  edit('function buildSet123(name){', "let orbitSceneryKeys;\nfunction buildSet123(name){");
  edit("const pack=JSON.parse(Qt('wood13').textContent),raw=", `const items=new Map();
orbitSceneryKeys??=new Set(JSON.parse(Qt('wood13').textContent));
function sceneryItem(key){
 if(items.has(key))return items.get(key);
 const id=key.startsWith('orbit-')?key:orbitSceneryKeys.has(key)?'scenery-'+key:null;
 if(!id)return null;
 const data=window.orbitEmbeddedAssets.read(id);
 if(!data)throw new Error('Missing scene asset: '+key);
 const item=JSON.parse(data);
 items.set(key,item);
 return item;
}
const raw=`);
  edit('let item=pack[key],v=item.models', "let item=sceneryItem(key);if(!item?.models?.length)throw Error('Missing scenery mesh: '+key);let v=item.models");
  edit('let swatch=pack[worlds15[name][0]];', 'let swatch=sceneryItem(worlds15[name][0]);');
  edit('let src=pack[id],m=', 'let src=sceneryItem(id),m=');
  edit('const bark=new xs({map:texture(pack.bark.diff,true),normalMap:texture(pack.bark.nor,false),',
    "const barkAsset=sceneryItem('bark');\nconst bark=new xs({map:texture(barkAsset.diff,true),normalMap:texture(barkAsset.nor,false),");
  edit('if(![\'Tavern\',\'Sky\',\'Sunset\',\'Town\',\'Road\',\'Meadow\'].includes(name)){',
    "if(!['Tavern','Sky','Sunset','Town','Road','Meadow','Reef','Abyss','Kelp','Lava','Ice','Sahara','Wastes'].includes(name)){");
  edit("if(j%3===0)scatter('rock_moss_set_0'+(j%2+1),x,z,1+rand()*1.35);",
    "if(j%3===0)scatter('orbit-moss',x,z,1+rand()*1.35);");
  edit('for(let k=0;k<65;k++){','for(let k=0;k<44;k++){');
  edit('if(k<44){let rot=rand()*tau;', 'if(k<29){let rot=rand()*tau;');
  const start = source.indexOf("if(name==='Reef'||name==='Abyss'||name==='Kelp'){");
  const end = source.indexOf("if(name==='Sahara'){", start);
  if (start < 0 || end < 0) throw new Error('Missing underwater scenes');
  const underwater = `if(['Reef','Abyss','Kelp'].includes(name)){
 const deep=name==='Abyss',kelp=name==='Kelp';
 const groundRock=deep?0x51617a:0x839b91;
 ring(deep?11:8,6.4,12,(x,z,a)=>stone16(x,z,2.8+rand()*3,a,groundRock,deep?1.55:.72,'orbit-basalt'));
 if(kelp){
  ring(17,3.2,10,(x,z,a)=>{let m=obj('orbit-kelp',x,z,2.8+rand()*2.7,a);m.userData.current180=true;m.userData.tallOccluder=true;m.castShadow=false});
  ring(8,2.3,5,(x,z,a)=>{let m=obj('orbit-seagrass',x,z,.6+rand()*.5,a);m.userData.current180=true;m.castShadow=false});
 }else{
  ring(deep?8:15,2.55,6.2,(x,z,a,i)=>{
   let m=obj(i%3===0?'orbit-brain':'orbit-staghorn',x,z,.55+rand()*.8,a);
   if(deep){m.material.color.set(0x54758f);m.material.emissive.set(0x102a41);m.material.emissiveIntensity=.45;}
   m.castShadow=false;
  });
  if(!deep)ring(10,2.45,6,(x,z,a)=>{let m=obj('orbit-seagrass',x,z,.45+rand()*.42,a);m.userData.current180=true;m.castShadow=false});
 }
 sparks(deep?35:24,deep?0x68b7cb:0xb5d7ce,.18,4.4);
}

`;
  source = source.slice(0, start) + underwater + source.slice(end);
  edit("ring(29,6,15,(x,z,a,i)=>{let m=stone16(x,z,5+rand()*4,a,0x483331,1.2+rand()*2.9);m.material.color.set(0x51403a)});",
    "ring(13,7,15,(x,z,a)=>stone16(x,z,3.6+rand()*4,a,0x5c514b,.75+rand()*1.8,'orbit-basalt'));");
  edit("ring(36,2.5,6,(x,z,a,i)=>{let m=stone16(x,z,.6+rand()*1.7,a,0x4f3930,.92,'rock_07');",
    "ring(22,2.7,6,(x,z,a,i)=>{let m=stone16(x,z,.55+rand()*1.35,a,0x635550,.78,'orbit-basalt');");
  edit("ring(18,3,10,(x,z,a,i)=>stone16(x,z,.25+rand()*.73,a,0xd6a675,.7,'boulder_01'));",
    "ring(14,3.4,10,(x,z,a)=>stone16(x,z,.35+rand()*1.1,a,0xffe3c0,.73,'orbit-desert'));");
  edit("stone16(x,z,.4+rand(),a,0xc78359,1,'boulder_01')",
    "stone16(x,z,.4+rand(),a,0xe6c0a4,.89,'orbit-desert')");
  edit("ring(17,8,17,(x,z,a,i)=>{let m=stone16(x,z,6+rand()*4,a,0xb6d3ee,1.5+rand()*1.6);m.material=ice;m.scale.z*=1.47});",
    "ring(11,9,17,(x,z,a)=>{let m=stone16(x,z,4+rand()*4,a,0xb6d3ee,1.05+rand()*1.12,'orbit-basalt');m.material=ice;m.scale.z*=1.26});");
  edit("ring(16,3.2,8,(x,z,a,i)=>{let m=stone16(x,z,.7+rand()*1.8,a,0xd7ebff,.68+rand(),'boulder_01');m.material=snow});",
    "ring(12,3.4,8,(x,z,a)=>{let m=stone16(x,z,.7+rand()*1.6,a,0xd7ebff,.55+rand()*.55,'orbit-basalt');m.material=snow});");
  edit("m.userData.rock23=/rock|boulder/.test(key)", "m.userData.rock23=/rock|boulder|orbit-basalt|orbit-desert|orbit-moss/.test(key)");
  edit("block(0,.97,-3.85,3.45,.16,1.04,oak);for(let x of [-1.45,1.45])for(let z of [-4.19,-3.51])block(x,.45,z,.15,.92,.15,dark);", "obj('orbit-table',-3.85*Math.sin(a),-3.85*Math.cos(a),2.45,a,0);");
  edit("block(0,.51,-2.94,2.76,.13,.43,oak);for(let x of [-1.1,1.1])block(x,.24,-2.94,.2,.48,.34,dark);", "for(const u of [-.76,.76])obj('orbit-stool',u*Math.cos(a)-2.98*Math.sin(a),-u*Math.sin(a)-2.98*Math.cos(a),.52,a+u*.3,0);");
  edit("let x=-3.85*Math.sin(a),z=-3.85*Math.cos(a);shaft(x,1.05,z,.34,.065,.065,material('',0xffebc1));shaft(x,1.39,z,.16,.045,0,gold);",
    "obj('orbit-crate',-4.3*Math.sin(a)+1.75*Math.cos(a),-4.3*Math.cos(a)-1.75*Math.sin(a),.78,a+.24,0);");
  edit("obj('wooden_barrels_01',x,z,.87+rand()*.4,a)", "obj(i%3?'orbit-crate':'wooden_barrels_01',x,z,.72+rand()*.43,a)");
  edit("ring(32,2.9,6,(x,z,a,i)=>stone16(x,z,.45+rand()*1.15,a,0x7c896e,.85,'rock_moss_set_01'));",
    "ring(17,3.3,6.5,(x,z,a)=>stone16(x,z,.55+rand()*1.2,a,0xe3deca,.84,'orbit-moss'));");
  edit("ring(55,2.4,8,(x,z,a,i)=>", "ring(32,2.8,8,(x,z,a,i)=>");
  edit("ring(38,2.5,9,(x,z,a,i)=>", "ring(22,2.9,9,(x,z,a,i)=>");
  edit(`function clearSight(){set123.position.y=floor.position.y;set123.visible=pi.visible&&Qt("ground").checked&&!Qt("env122").value.startsWith("Studio");floor.visible=!air17(setName123)&&pi.visible&&Qt('ground').checked;}`,
    `function frameOrbitScene(){
 const scale=Math.max(.6,Math.min(1.6,+Qt('terrain122').value/2));
 Yi.target.set(0,.6*scale,0);
 mi.position.set(4.2,2.8,6.3).multiplyScalar(scale);
 Yi.update();
 gi=true;
}
function clearSight(){
 const hasScenery=Boolean(setName123&&!setName123.startsWith('Studio'));
 set123.position.y=floor.position.y;
 set123.visible=hasScenery;
 floor.visible=(hasScenery||pi.visible)&&!air17(setName123)&&Qt('ground').checked;
}`);
  edit('function _l(){let i=', 'function _l(){if(!pi.visible&&setName123&&!setName123.startsWith("Studio")){frameOrbitScene();return;}let i=');
  edit('if(setName123!==name){buildSet123(name);}blockers23=new Map();',
    `if(setName123!==name){
 try{buildSet123(name);}
 catch(error){
  setName123='';
  clearSight();
  const status=Qt('envStatus122');
  status.dataset.sceneAssets='0';
  status.textContent='Could not build '+name+' scenery: '+error.message;
  console.error('Orbit scenery build failed',name,error);
  gi=true;
  return;
 }
}
if(!pi.visible&&!name.startsWith('Studio')&&mi.position.distanceTo(Yi.target)<1)frameOrbitScene();
blockers23=new Map();`);
  edit('clearSight();world134();gi=true;if(worlds15[name]){', `clearSight();
Qt('envStatus122').dataset.sceneAssets=String(set123.visible
 ?set123.children.filter(mesh=>mesh.visible&&mesh.isMesh&&!mesh.userData.sky183).length
 :0);
world134();gi=true;if(worlds15[name]){`);
  const buildStart = source.indexOf('function buildSet123(name){');
  const buildEnd = source.indexOf('var blockers23;', buildStart);
  if (buildStart < 0 || buildEnd < 0) throw Error('Could not locate scenery ownership.');
  const build = source.slice(buildStart, buildEnd);
  const cleanup = 'sky17?.dispose();sky17=null;setName123=name;while(set123.children.length){let m=set123.children[0];set123.remove(m);m.customDepthMaterial?.dispose();if(m.userData.wood){m.material.map?.dispose();m.material.normalMap?.dispose()}m.geometry.dispose();m.material.dispose();}';
  if (!build.includes(cleanup)) throw Error('Could not locate scenery cleanup.');
  const trackedBuild = build.replace(cleanup, 'disposeOrbitScenery();setName123=name;')
    .replace('if(mesh.isMesh)mesh.material=Array.isArray(mesh.material)?mesh.material.map(m=>m.clone()):mesh.material.clone();',
      'if(mesh.isMesh)mesh.material=Array.isArray(mesh.material)?mesh.material.map(cloneOrbitSceneryMaterial):cloneOrbitSceneryMaterial(mesh.material);')
    .replace(/new xs\(/g, 'createOrbitSceneryMaterial(');
  const ownership = `const orbitSceneryMaterials=new Set();
function createOrbitSceneryMaterial(options){
 const material=new xs(options);
 orbitSceneryMaterials.add(material);
 return material;
}
function cloneOrbitSceneryMaterial(original){
 const material=original.clone();
 orbitSceneryMaterials.add(material);
 return material;
}
function disposeOrbitScenery(){
 const resources=new Set();
 const collectMaterial=material=>{
  if(!material)return;
  resources.add(material);
  for(const key of ['map','normalMap','roughnessMap','emissiveMap','alphaMap'])if(material[key])resources.add(material[key]);
 };
 if(sky17)resources.add(sky17);
 sky17=null;
 if(surface15){
  if(floor.material.map===surface15.map)floor.material.map=null;
  if(floor.material.normalMap===surface15.nor)floor.material.normalMap=null;
  if(surface15.map)resources.add(surface15.map);
  if(surface15.nor)resources.add(surface15.nor);
  surface15=null;
 }
 for(const material of orbitSceneryMaterials)collectMaterial(material);
 orbitSceneryMaterials.clear();
 while(set123.children.length){
  const mesh=set123.children[0];
  set123.remove(mesh);
  if(mesh.geometry)resources.add(mesh.geometry);
  if(mesh.customDepthMaterial)collectMaterial(mesh.customDepthMaterial);
  for(const material of [].concat(mesh.material))collectMaterial(material);
 }
 for(const resource of resources)resource.dispose();
}
`;
  return source.slice(0, buildStart) + ownership + trackedBuild + source.slice(buildEnd);
};
