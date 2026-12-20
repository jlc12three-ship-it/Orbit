const fs=require('node:fs');
module.exports=function prepareSceneLight13(source){
  const read=p=>fs.readFileSync(require.resolve('./'+p),'ascii').split('if (typeof module')[0];
  function edit(before,after){
    const at=source.indexOf(before);
    if(at<0||source.indexOf(before,at+before.length)!==-1)throw Error('Invalid scene light anchor '+before.slice(0,80));
    source=source.slice(0,at)+after+source.slice(at+before.length);
  }
  // Declare before terrain and lighting initialization.
  edit('const floor=new Qe(new gs(100,100)',read('scene-light13.cjs')+"\nlet activeTier13='standard';\nconst floor=new Qe(new gs(100,100)");
  edit("try{scenePerformance=localStorage.getItem(sceneQualityKey)==='performance';}catch{}",
    "try{activeTier13=qualityName13(localStorage.getItem(sceneQualityKey));scenePerformance=activeTier13==='performance';}catch{}");
  edit("select.value=scenePerformance?'performance':'standard';","select.add(new Option('Cinematic','cinematic'));select.value=activeTier13;");
  edit("scenePerformance=select.value==='performance';","activeTier13=qualityName13(select.value);scenePerformance=activeTier13==='performance';");
  edit("if(['Road','Swamp','Forest','Meadow'].includes(setName123)){setName123='';environment();}",
    "if(['Road','Swamp','Forest','Meadow'].includes(setName123)){setName123='';environment();}else{world134();lighting();}window.dispatchEvent(new Event('orbit-quality-13'));gi=true;");
  edit('<div id="scene134">',`<div id="scene134"><div id="film13"><label for="volume13">Atmospheric light</label><input type="range" id="volume13" min="0" max="150" step="5" value="85">
    <label for="contact13">Contact shading</label><input type="range" id="contact13" min="0" max="100" step="5" value="80"></div>`);
  edit("Qt('scene134').hidden=studio;","Qt('scene134').hidden=studio;Qt('film13').hidden=scenePerformance;");
  edit("const envIds194=['seed13',","const envIds194=['volume13','contact13','seed13',");
  edit("function reset174(){saved174.clear();",`function resetFilm13(){Qt('contact13').value=80;Qt('volume13').value=85;gi=true;}
Qt('contact13').oninput=Qt('volume13').oninput=()=>gi=true;
Qt('resetAll58').addEventListener('click',resetFilm13);
function reset174(){resetFilm13();saved174.clear();`);
  edit("const projectSceneFields = [","const projectSceneFields = ['volume13','contact13',");
  edit('function buildSet123(name){',read('scene-glints13.cjs')+'\nfunction buildSet123(name){');
  edit("function sparks(count,color,min,max){let m=material('',color,.5,color);ring(count,2.4,8,(x,z)=>{let w=.008+rand()*.026;shaft(x,min+rand()*(max-min),z,w*2,w,w*.2,m,0,5)})}",
    "function sparks(count,color,min,max){glints13(count,color,min,max,rand,name)}");
  // Let the lava pools illuminate the terrain without rendering opaque discs.
  edit("if(i%5===0)shaft(x,.04,z,.06,.88,.7,material('',0xff4a03,.4,0xff3000),.18,21)",
    "if(i%5===0){const pool=shaft(x,.04,z,.06,.88,.7,material('',0xff4a03,.4,0xff3000),.18,21);pool.material.visible=false;}");
  // Use the same panorama that lights the surface. A sky-only crop fades
  // to the local haze above the photograph's ground line.
  edit("u.warm.value=warm?1:0;",`u.warm.value=warm?1:0;
  u.angle24.value=rotationApplied188||0;
  u.photoBorder.value=photoSky||null;
  u.usePhoto.value=photoSky?(air?2:1):0;
  u.fogEnabled.value=fogOn?1:0;`);
  edit("sky+=vec3(.32,.15,.055)*glow*warm;",`sky+=vec3(.32,.15,.055)*glow*warm;
  if(usePhoto>.5){
    float az=atan(ray.z,ray.x)/6.2831853+.5+angle24/6.2831853;
    float slope=usePhoto>1.5?.17:.043;
    float lat=clamp(.5+asin(clamp(ray.y,-1.,1.))/3.14159265+slope,warm>.5?.56:.535,.993);
    vec3 clouds=texture2D(photoBorder,vec2(fract(az),lat)).rgb;
    float mask=usePhoto>1.5?smoothstep(-.68,-.21,ray.y):smoothstep(-.06,.17,ray.y);
    clouds=mix(clouds,clouds*vec3(1.2,.96,.85),warm);
    sky=mix(sky,clouds*1.08,mask*(1.-fogEnabled*.09));
  }`);
  edit("const orbit54Shader=new pn(",read('scene-pass13.cjs')+"\nconst orbit54Shader=new pn(");
  edit('uniforms:{image:{value:orbit54Target.texture}', 'uniforms:{...filmPass13.uniforms,image:{value:orbit54Target.texture}');
  edit(' float waveFog27(vec3 p){',read('scene-film13.glsl')+'\n float waveFog27(vec3 p){');
  edit('orbit54Target.setSize(w,h);','filmPass13.prepare(w,h);orbit54Target.setSize(w,h);');
  edit('Dn.render(orbit54Scene,orbit54Camera);','filmPass13.bloom();Dn.render(orbit54Scene,orbit54Camera);');
  edit('vec3 sum=col;vec3 glow=vec3(0.);','if(tier13>1.5&&blur<.1)col=antialias13(col,heatUV);vec3 sum=col;vec3 glow=vec3(0.);');
  edit('if(blur>.1||bloom>.001){','if(blur>.1||(bloom>.001&&useBright13<.5)){');
  edit('vec2 tap=heatUV+dir*pixel*blur;','if(blur>.1){vec2 tap=heatUV+dir*pixel*blur;');
  edit('vec3 q=texture2D(image,uv54+dir*pixel*9.).rgb;', '}else{sum+=col;}if(bloom>.001&&useBright13<.5){vec3 q=texture2D(image,uv54+dir*pixel*9.).rgb;');
  edit('glow+=max(q-vec3(.65),vec3(0.));}', 'glow+=max(q-vec3(.65),vec3(0.));}}');
  // Light the surface before applying haze. This also runs in Performance,
  // where the more expensive contact and scattering pass is disabled.
  edit(' if(density27>0.){',` if(causticPower16>0.)col=waterLight16(col,distanceZ,uv54,blur);
 if(density27>0.){`);
  edit('vec3 p=camera27[3].xyz+worldRay*(float(step)+.5)*range/16.;','if(float(step)>=mistSteps13)break;vec3 p=camera27[3].xyz+worldRay*(float(step)+.5)*range/mistSteps13;');
  edit('optical*range*density27/16.', 'optical*range*density27/mistSteps13');
  edit('}col=max(vec3(0.),(col*exposure-', '}if(tier13>.5)col=finishScene13(col,distanceZ,uv54);col=max(vec3(0.),(col*exposure-');
  return source;
};
