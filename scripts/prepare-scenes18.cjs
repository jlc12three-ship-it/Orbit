// Apply to the assembled legacy scene builder. Match each site exactly so
// an upstream change fails the build instead of silently dropping a fix.
module.exports = function prepareScenes18(source) {
  function edit(before, after) {
    const at = source.indexOf(before);
    if (at < 0 || source.lastIndexOf(before) !== at) throw Error('Missing or ambiguous scene anchor: ' + before);
    source = source.slice(0,at) + after + source.slice(at + before.length);
  }
  function section(from, to, replacement) {
    const start = source.indexOf(from), end = source.indexOf(to, start);
    if (start < 0 || end < 0) throw Error('Scene section missing: ' + from);
    edit(source.slice(start,end), replacement);
  }
  // The late grass pass needs only the saved height function. Never rebuild
  // the entire terrain or disturb the positions of unrelated scenery.
  const grass = 'const p=m.geometry.attributes.position,base=m.geometry.attributes.bladeHeight;';
  const body = source.slice(source.indexOf(grass),source.indexOf('continue}',source.indexOf(grass)));
  edit(body+'continue}', 'alignGrass18(m,height);continue}');
  edit('function shape135(){','function alignGrass18(m,height){'+body+'}\nfunction shape135(){');
  // Reuse bounds across instances. Include low rocks in the lens check even
  // without a model. A camera can enter an outcrop while orbiting an empty set.
  edit('if(mesh.userData.rock23){mesh.geometry.computeBoundingBox();',
       'if(mesh.userData.rock23){if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();');
  edit('if(!mesh.userData.tallOccluder&&!mesh.userData.clearView13)return;\n mesh.geometry.computeBoundingBox();',
       'if(!mesh.userData.rock23&&!mesh.userData.tallOccluder&&!mesh.userData.clearView13)return;\n if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();');
  edit('if(set123.visible&&(sightGrass13||(pi.visible&&blockers23?.size)))','if(set123.visible&&(sightGrass13||blockers23?.size))');
  edit('if(pi.visible&&set123.visible&&blockers23?.size){\n const start=mi.position,end=pi.position;',
       'if(set123.visible&&blockers23?.size){\n const start=mi.position,end=pi.visible?pi.position:Yi.target;');
  edit('return scenerySight13(box,start,delta,mesh.userData.clearView13?viewSize13:0);',
       'return box.distanceToPoint(start)<.56||scenerySight13(box,start,delta,mesh.userData.clearView13?viewSize13:.14);');
  edit('!!sightGrass13||(pi.visible&&blockers23?.size));','!!sightGrass13||!!blockers23?.size);');
  // Material maps are marked sRGB only on their colour path. Do not start
  // two photo decodes for the same wood swatch, or load it for the ocean.
  edit("if(src){m.map=texture(src.diff,true);m.normalMap=texture(src.nor,false);",
       "if(src){m.map=propTexture13(src.diff,true);m.normalMap=src.nor?propTexture13(src.nor,false):null;");
  edit("let rock=material('rock_wall_03',0xa3abb3,.28),oak=material('brown_planks_04',0x94704c),gold=material('',0xffc372,.4,0xff771c);",
       "const rock=(name==='Cave'||name==='Isles')&&material('rock_wall_03',0xa3abb3,.28),oak=name==='Tavern'&&material('brown_planks_04',0x94704c);");
  edit("let red=material('sandstone_cracks',0xf4b678);",'');
  edit("let stone=material('sandstone_cracks',0xb97755),cap=material('sandstone_blocks_05',0xb78568);",'');
  // Small gravel gets a reusable asymmetric, bevelled 24-face mesh. The old
  // scanned stones cost 12-15k triangles each even when only a few pixels tall.
  section("if(!['Tavern','Sky','Sunset','Town','Road','Meadow','Reef'",'if(worlds15[name]){',`
let chipGeometry18,chipMaterial18;
function gravel18(x,z,size,a,tint){
 if(!chipGeometry18){
  const p=[0,.49,0, 0,-.14,0],uv=[.5,.5,.5,.5],ix=[];
  for(let j=0;j<6;j++){
   const b=j*Math.PI/3,r=.46+.065*Math.sin(23*j),u=r*Math.cos(b),v=r*Math.sin(b);
   p.push(u,.07,v*.8, u*.76+.025,.34+.044*Math.sin(11*j),v*.6);
   uv.push(.5+u,.5+v,.5+u*.76,.5+v*.75);
   const k=2+j*2,l=2+((j+1)%6)*2;
   ix.push(k,k+1,l, l,k+1,l+1, 0,l+1,k+1, 1,k,l);
  }
  const g=chipGeometry18=new Ce();
  g.setAttribute('position',new le(p,3));g.setAttribute('uv',new le(uv,2));
  g.setIndex(ix);g.computeVertexNormals();
  chipMaterial18=createOrbitSceneryMaterial({roughness:.95});
 }
 const m=new Qe(chipGeometry18,cloneOrbitSceneryMaterial(chipMaterial18));
 m.material.color.set(tint);m.receiveShadow=true;
 m.userData={wood:true,bury:.1};m.position.set(x,0,z);
 m.scale.set(size,size*(.5+.23*Math.cos(7*a)),size);m.rotation.y=a;set123.add(m);
}
if(['Forest','Fairy','Dead','Burnt','Swamp','Ruins','Cave'].includes(name)){
 const green=['Forest','Fairy','Ruins'].includes(name);
 const tint=({Cave:0x708392,Dead:0x827461,Burnt:0x624c44})[name]||0x7c896e;
 for(let i=0;i<8;i++){
  const a=i*2.4+rand()*.5,r=2.15+rand()*2.4,x=r*Math.cos(a),z=r*Math.sin(a);
  for(let j=0;j<3;j++){
   const b=rand()*6.28,d=rand()*.26;
   gravel18(x+d*Math.sin(b),z+d*Math.cos(b),.055+rand()**3*.2,b,tint);
  }
  if(green&&i%2===0)place(i%4?'fern_02':'periwinkle_plant',x,z,.21+rand()*.28,a);
  if(i%3===0&&(name==='Dead'||name==='Forest'))place('dry_branches_medium_01',x,z,.35+rand()*.46,a);
 }
}
`);
  edit('for(let i=0;i<28;i++){let side=i%2?1:-1,z=(rand()-.5)*16;', 'for(let i=0;i<16;i++){let side=i%2?1:-1,z=(rand()-.5)*16;');
  edit("stone16(x,z,.07+rand()*.13,rand()*tau,0xa79b83,.6,'rock_07');","gravel18(x,z,.07+rand()*.13,rand()*tau,0xa79b83);");
  // A continuous gable, rather than fifteen overlapping plank-shaped boxes.
  edit('for(let j=0;j<15;j++)part(0,h+j*w*.018,0,w*(1-j/15),w*.02,3.46,plaster);',`
 const peak=new Ce(),u=w*.5,H=w*.274;
 peak.setAttribute('position',new le([-u,0,1.73,u,0,1.73,0,H,1.73,-u,0,-1.73,u,0,-1.73,0,H,-1.73],3));
 peak.setAttribute('uv',new le([0,0,1,0,.5,.36,0,0,1,0,.5,.36],2));
 peak.setIndex([0,1,2,3,5,4]);peak.computeVertexNormals();
 const gable=add(peak,plaster,x,h,z,a);
 gable.userData.clearGroup=building;gable.userData.tallOccluder=true;
 part(0,h+H*.43,1.765,.115,H*.91,.095,wood);`);
  edit('ring(12,4.4,5.7,','ring(5,4.6,5.7,');
  edit("obj('orbit-crate',-4.3*Math.sin(a)", "if(i%2===0)obj('orbit-crate',-4.3*Math.sin(a)");
  edit("obj('wooden_barrels_01',-4.4*Math.cos(a)","if(i%2===1)obj('wooden_barrels_01',-4.4*Math.cos(a)");
  section('ring(10,4.4,5.05,','for(let i=0;i<4;i++){let a=i*tau/4;for(let j=0;j<6;j++)','');
  edit('for(let j=0;j<6;j++){let u=-1.3+j*.48,v=-3.96+rand()*.34', 'for(let j=0;j<2;j++){let u=-.64+j*1.11,v=-3.96+rand()*.34');
  edit('ring(24,2.9,5,','ring(12,3.2,5.3,');
  edit("let m=obj('rock_07',x,z,.4+rand()*1.2,a);m.material=rock;", "let m=obj('orbit-basalt',x,z,.4+rand()*.86,a);m.material=rock;");
  edit('ring(8,1.9,3.3,','ring(4,2.6,3.8,');
  edit('ring(58,2.6,8,','ring(19,3.1,8,');
  edit("stone16(x,z,3+rand()*4,a,0x76816b,1.5);obj('shrub_02',x*.86,z*.86,2+rand(),a)", "stone16(x,z,3+rand()*4,a,0x76816b,1.5,'orbit-moss');obj('shrub_02',x*.86,z*.86,1.35+rand(),a)");
  edit('ring(17,3.3,6.5,','ring(8,3.6,6.8,');
  edit('ring(32,2.5,6,','ring(14,3.2,6.5,');
  edit('ring(28,4,13,(x,z,a,i)=>{obj(\'pine_roots0\'', "ring(17,4.4,13,(x,z,a,i)=>{if(i%4===0)obj('pine_roots0'");
  edit("obj('shrub_02',x+.52,z,2.9,a);obj('fern_02',x-.6,z,1.6,a)", "if(i%2)obj('shrub_02',x+.52,z,2.05,a);else obj('fern_02',x-.6,z,1.23,a)");
  edit('ring(22,2.9,9,','ring(13,3.2,9,');
  edit('ring(39,2,11,','ring(21,2.6,11,');
  edit('ring(39,4.5,15,','ring(magic?26:23,5,15,');
  edit('if(i<22){let branch=', 'if(i<11){let branch=');
  edit('if(magic&&i<23)','if(magic&&i<15)');
  edit("if(i%3===0)obj('pine_roots0'","if(i%7===0)obj('pine_roots0'");
  edit('ring(32,2.8,8,','ring(16,3.25,8,');
  edit('ring(18,3.3,10,','ring(9,3.7,10,');
  edit('for(let j=0;j<12;j++){\nlet a=j*2.4+rand()*.8,r=3+rand()*5','for(let j=0;j<8;j++){\nlet a=j*2.4+rand()*.8,r=3.7+rand()*5');
  edit("for(let k=0;k<9;k++){let b=rand()*tau,t=.35+rand()*1.7;scatter", "for(const k of [0,1,2,4,6]){let b=rand()*tau,t=.35+rand()*1.25;scatter");
  edit("scatter('boulder_01',10*Math.cos(a)","scatter('orbit-moss',10*Math.cos(a)");
  edit('for(let k=0;k<44;k++){','for(let k=0;k<34;k++){');
  edit('if(k<29){let rot=rand()*tau;','if(k<18){let rot=rand()*tau;');
  edit('for(let k=0;k<15;k++){let a=k*2.4+rand(),r=4+rand()*5','for(let k=0;k<9;k++){let a=k*2.4+rand(),r=5+rand()*5');
  edit('const standardCount=id===\'grass_medium_02\'?210:600;', "const standardCount=({Forest:345,Meadow:460,Swamp:176,Road:390})[name];");
  edit("0xe4ae78,.55+rand()*.6)","0xe4ae78,.55+rand()*.6,'orbit-desert')");
  edit("ring(15,8,17,","ring(10,8,17,");
  edit('0xcf7954,.85+rand()*1.8);stone16(x*.77,z*.77,w*.49,a+.3,0xcf7954,.9)',"0xcf7954,.85+rand()*1.8,'orbit-desert');if(i%2)stone16(x*.77,z*.77,w*.49,a+.3,0xcf7954,.9,'orbit-desert')");
  edit('ring(26,2.9,8,','ring(14,3.5,8,');
  edit('ring(34,7,17,','ring(21,7,17,');
  edit('ring(10,6,18,','ring(6,7,18,');
  edit("0x66865b,.65+rand()*.6)","0x66865b,.65+rand()*.6,'orbit-moss')");
  edit('ring(17,3.2,10,','ring(12,3.7,10,');
  edit('ring(deep?8:15,2.55,6.2,','ring(deep?5:8,3.1,6.4,');
  edit("i%3===0?'orbit-brain':'orbit-staghorn',x,z,.55+rand()*.8", "i%3===0?'orbit-brain':'orbit-staghorn',x,z,.34+rand()*.48");
  edit("ring(10,2.45,6,","ring(6,2.8,6,");
  edit('ring(22,2.7,6,','ring(12,3.2,6.3,');
  edit('floor.material.emissiveIntensity=2.6;', 'floor.material.emissiveIntensity=1.32;');
  // Photo maps depend on tier. Re-select the maps even on a non-grass
  // scene; keep its layout and only rebuild meshes when grass changes.
  edit("if(['Road','Swamp','Forest','Meadow'].includes(setName123)){setName123='';environment();}else{world134();lighting();}",
       "photoStream13.keep([]);if(['Road','Swamp','Forest','Meadow'].includes(setName123))setName123='';environment();");
  return source;
};
