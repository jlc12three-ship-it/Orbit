  function refreshDetails15(){
    const field=Qt('assetDetail15'),title=Qt('assetLabel15');
    if(!field||!title)return;
    const active=detail15(),label=scenePerformance?'Performance':['Classic','Balanced','Full'][active];
    if(title.textContent!==label){title.textContent=label;field.setAttribute('aria-valuetext',label);}
    if(field.disabled!==scenePerformance)field.disabled=scenePerformance;
    const hide=setName123!=='Forest'||sceneTier13()!=='cinematic';
    if(Qt('amberRow15').hidden!==hide)Qt('amberRow15').hidden=hide;
  }

// PBR tiles complement the original high resolution primary ground. The
// open-sky scenes get their detail on props, never on a visible ground plane.
const groundTiles15={
  Forest:'forest',Fairy:'forest',Dead:'mud',Swamp:'mud',Meadow:'grass',Road:'path',
  Town:'stone',Ruins:'stone',Tavern:'wood',Cave:'basalt',Sahara:'sand',Wastes:'red',
  Lava:'basalt',Burnt:'red',Ice:'snow',Reef:'coast',Kelp:'coast',Abyss:'basalt'
};
function plan15(name){
  switch(name){
    case 'Forest':return ['oak','ruin','floor','plants'];
    case 'Fairy':return ['oak','plants','floor'];
    case 'Meadow':return ['plants','grove'];
    case 'Swamp':return ['oak','grove'];
    case 'Dead':return ['grove','floor'];
    case 'Town':case 'Tavern':case 'Ruins':case 'Cave':case 'Road':return ['built'];
    case 'Lava':case 'Burnt':case 'Sahara':case 'Wastes':case 'Ice':return ['wild'];
    case 'Abyss':case 'Kelp':case 'Reef':case 'Sky':case 'Sunset':case 'Isles':return ['elements'];
    default:return [];
  }
}
function detail15(){return sceneTier13()==='performance'?0:+(Qt('assetDetail15')?.value??2);}
function amber15(){return sceneTier13()==='cinematic'&&!!Qt('amber15')?.checked;}
function tileRead15(key,field){
  return window.orbitEmbeddedAssets.readTexture('tile15_'+key+'_'+field);
}
function tileChoice15(name,detail,level){
  if(detail>0&&groundTiles15[name])return 'new_'+groundTiles15[name];
  return level==='cinematic'?terrainDetailMaps13[name]:undefined;
}
function sightMaterial15(mat){
  // Cut away only fragments between the lens and the subject. Keep the
  // original shadow geometry so an orbit doesn't invalidate its depth map.
  const prev=mat.onBeforeCompile,cache=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>cache+'-sight15';
  mat.onBeforeCompile=function(shader,renderer){
    prev.call(this,shader,renderer);
    shader.uniforms.centre15={value:pi.position};
    shader.uniforms.extent15=extent15;
    shader.vertexShader='varying vec3 xyz15;\n'+shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nxyz15=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader='varying vec3 xyz15;uniform vec3 centre15;uniform float extent15;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
      #include <clipping_planes_fragment>
      vec3 v15=centre15-cameraPosition;
      vec3 r15=xyz15-cameraPosition;
      float t15=dot(r15,v15)/max(.01,dot(v15,v15));
      if(extent15>0.&&t15>0.&&t15<.94){
        float cone15=length(r15-v15*t15)/(extent15*max(.12,t15));
        if(cone15<.94)discard;
        if(cone15<1.19&&fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>smoothstep(.94,1.19,cone15))discard;
      }`);
  };
}
const extent15={value:0};
let bundle15;
function clearAssets15(){
  const state=bundle15;
  if(!state)return;
  bundle15=null;
  set123.remove(state.root);
  state.root.traverse(m=>{
    if(!m.isMesh)return;
    m.geometry.dispose();
    for(const mat of [].concat(m.material))mat.dispose();
  });
  for(const tex of state.textures)tex.dispose();
  state.textures.clear();
}
function syncAssets15(visible){
  const name=setName123,status=Qt('envStatus122').dataset;
  const detail=detail15(),density=+(Qt('density180')?.value??100);
  if(!visible||!detail||density===0||!name||name.startsWith('Studio')){
    clearAssets15();
    if(status.assetPhase15!=='off'){status.assetPhase15='off';delete status.assets15;}
    return;
  }
  const key=[name,detail,Qt('seed13').value,Qt('land135').value,Qt('rise135').value].join('/');
  if(key!==bundle15?.key){
    clearAssets15();
    const layers=plan15(name);
    if(!layers.length)return;
    const root=new ri();
    root.rotation.y=17*Math.PI/180;
    const state=bundle15={root,key,textures:new Set(),layers:[],stats:{}};
    status.assetPhase15='loading';
    set123.add(root);
    const jobs=[],maps={},ct=Math.cos(root.rotation.y),st=Math.sin(root.rotation.y);
    const ground=(x,z)=>floor.userData.height174?.(x*ct+z*st,z*ct-x*st)||0;
    function texture(k,field){
      const tex=new Be();
      tex.wrapS=tex.wrapT=1000;
      tex.anisotropy=Math.min(detail===2?8:2,Dn.capabilities.getMaxAnisotropy());
      tex.flipY=false;
      if(field==='Diffuse')tex.colorSpace='srgb';
      state.textures.add(tex);
      jobs.push(async()=>{
        const encoded=await tileRead15(k,field);
        if(bundle15!==state)return;
        const img=await sceneImage('data:image/jpeg;base64,'+encoded,'Surface '+k);
        if(bundle15!==state)return;
        if(detail===1){
          const tile=document.createElement('canvas');
          tile.width=tile.height=512;
          const ctx=tile.getContext('2d',{alpha:false});
          ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,512,512);tex.image=tile;
        }else tex.image=img;
        tex.needsUpdate=true;
      });
      return tex;
    }
    const type15={oak:oak15,plants:plants15,ruin:ruin15,floor:floor15,grove:grove15,wild:wild15,built:built15,elements:elements15};
    const cache={};
    for(const k of ['stone','bark','moss','wood','sand','snow','red','basalt','coast','grass']){
      Object.defineProperty(maps,k,{get(){
        const tile=k==='moss'?'forest':k;
        return cache[tile]??={map:texture(tile,'Diffuse'),normalMap:texture(tile,'nor_gl'),roughnessMap:texture(tile,'arm')};
      }});
    }
    for(const [i,layer] of layers.entries()){
      const group=new ri();root.add(group);
      let seed=(Number(Qt('seed13').value)*48611+layer.charCodeAt(0)*541+layer.length*131)>>>0;
      const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
      type15[layer]({group,rand,ground,maps,name,stats:state.stats,detail});
      group.traverse(m=>{
        if(!m.isMesh)return;
        for(const mat of [].concat(m.material)){
          if(mat.map&&/^(Chapel \/ weathered|Weathered paving|Dressed stone)/.test(m.name)){
            // Sandstone value compensation for the dark medieval masonry scan.
            mat.color.multiplyScalar(m.name==='Weathered paving'?1.96:2.4);
            mat.emissiveMap=mat.map;mat.emissive.setRGB(.108,.113,.124);
          }
          if(layer!=='floor'&&layer!=='plants')sightMaterial15(mat);
        }
      });
      state.layers.push({layer,group,threshold:i*18+1});
    }
    root.visible=false;
    status.assets15=JSON.stringify(state.stats);
    // Two decodes in flight at most. A seed/scene change cancels the rest.
    const worker=async()=>{while(jobs.length&&state===bundle15)await jobs.shift()();};
    Promise.all([worker(),worker()]).then(()=>{
      if(bundle15!==state)return;
      root.visible=true;status.assetPhase15='ready';gi=true;
    }).catch(error=>{
      if(bundle15!==state)return;
      jobs.length=0;status.assetPhase15='failed';
      console.warn('Additional scenery skipped',error.message);
    });
  }
  extent15.value=pi.visible?Math.min(1.2,(pi.geometry.boundingSphere?.radius||1)*pi.scale.x*.88):0;
  for(const part of bundle15.layers){
    part.group.visible=density>=part.threshold&&window[({oak:'oak15On',floor:'floor15On',plants:'plants15On',ruin:'ruin15On'})[part.layer]||part.layer+'15On']!==false;
  }
}
if (typeof module !== 'undefined') module.exports={plan15,groundTiles15,tileChoice15};
