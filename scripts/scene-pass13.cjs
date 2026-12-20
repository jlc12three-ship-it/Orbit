// The effects panel mounts after the film pass. A muted control, an
// unlit scene or an inspection view should skip the entire projection.
function prepareWater16(u,name,plain){
  const enabled=!plain&&!air17(name)&&Qt('caustics197');
  u.causticPower16.value=enabled?
    fx176('caustics197')*Math.min(1,u.lightPower13.value,+(Qt('scenePower190')?.value??1)):0;
  u.causticTime16.value=u.causticPower16.value>0?weatherTime16:0;
}
// Render bright values before they are clipped to the display range. Only
// allocate the two reduced-resolution buffers when Cinematic bloom is used.
function createFilm13(){
  const gl=Dn.getContext();
  const canFloat=!!gl.getExtension('EXT_color_buffer_float');
  const field=new Ar(makeCanopy13(),256,256,1023,1009);
  field.wrapS=field.wrapT=1000;
  field.minFilter=field.magFilter=1006;
  field.needsUpdate=true;
  let glow=null,half=false;
  function allocate(type){
    const make=()=>new Xe(1,1,{type,depthBuffer:false,stencilBuffer:false});
    const uniforms={source13:{value:null},stride13:{value:{x:1,y:1}},extract13:{value:0}};
    const screen=new cs(),geometry=new gs(2,2);
    const mat=new pn({depthTest:false,depthWrite:false,toneMapped:false,uniforms,
      vertexShader:'varying vec2 screen13;void main(){screen13=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:`uniform vec2 stride13;uniform sampler2D source13;uniform float extract13;varying vec2 screen13;
      vec3 fetch13(vec2 off){
        vec3 v=texture2D(source13,screen13+off*stride13).rgb;
        if(extract13>.5){
          float lum=max(v.r,max(v.g,v.b));
          v*=smoothstep(.55,1.65,lum)*.88;
        }
        return min(vec3(5.),v);
      }
      void main(){
        vec3 col=fetch13(vec2(0.))*4.;
        col+=fetch13(vec2(1.,1.))+fetch13(vec2(1.,-1.))+fetch13(vec2(-1.,1.))+fetch13(vec2(-1.,-1.));
        col+=2.*(fetch13(vec2(0.,1.))+fetch13(vec2(0.,-1.))+fetch13(vec2(1.,0.))+fetch13(vec2(-1.,0.)));
        gl_FragColor=vec4(col*.0625,1.);
      }`});
    const quad=new Qe(geometry,mat);quad.frustumCulled=false;screen.add(quad);
    return {a:make(),b:make(),uniforms,screen,dispose(){this.a.dispose();this.b.dispose();mat.dispose();geometry.dispose();}};
  }
  const uniforms={
    causticPower16:{value:0},causticTime16:{value:0},
    hazeRange13:{value:{x:0,y:1}},tier13:{value:0},mood13:{value:0},mistSteps13:{value:16},lightPower13:{value:1},contact13:{value:0},volume13:{value:0},
    centre13:{value:new N()},sun13:{value:new N()},scatterTint13:{value:new Ft()},size13:{value:0},clouds13:{value:field},bright13:{value:null},useBright13:{value:0}
  };
  function prepare(w,h){
    const name=Qt('env122').value;
    const plain=name.startsWith('Studio')||document.body.dataset.workspace==='inspector';
    const spec=sceneBudget13(sceneTier13(),plain,forestFastPreview(),w,h,canFloat);
    if(half!==spec.hdr){
      orbit54Target.dispose();
      half=spec.hdr;
      orbit54Target.texture.type=half?1016:1009;
      if(glow){glow.dispose();glow=null;}
    }
    const u=uniforms;
    u.tier13.value=spec.level;
    u.hazeRange13.value.x=Ga.fog?.near??1e4;
    u.hazeRange13.value.y=Ga.fog?.far??2e4;
    u.mistSteps13.value=spec.mist;
    u.mood13.value=mood13(name);
    u.scatterTint13.value.setHex(({Forest:0xffdfa1,Swamp:0x8bc186,Dead:0x7d94a3,Fairy:0x90cbff,
      Ruins:0xffe7bb,Reef:0x72e8ff,Abyss:0x409cff,Kelp:0x73f5bf})[name]||0xffdeaa);
    u.contact13.value=+Qt('contact13').value/100;
    u.sun13.value.copy(lights[0].position).normalize();
    u.lightPower13.value=Math.min(1.45,lights[0].intensity*.42);
    prepareWater16(u,name,plain);
    u.volume13.value=(+Qt('volume13').value/100)*u.lightPower13.value;
    u.centre13.value.copy(pi.position);
    const bounds=pi.geometry.boundingSphere;
    u.size13.value=floor.visible&&pi.visible&&bounds?Math.min(3,bounds.radius*pi.scale.x*.57):0;
    if(spec.level===2&&!glow)glow=allocate(half?1016:1009);
    if(spec.level!==2&&glow){glow.dispose();glow=null;}
    u.useBright13.value=glow?1:0;
    u.bright13.value=glow?glow.b.texture:null;
    const sceneStatus=Qt('envStatus122');
    const profile=spec.level===2?(half?'cinematic-hdr':'cinematic-sdr'):spec.level?'standard':plain?'studio':'fast';
    if(sceneStatus.dataset.renderProfile!==profile)sceneStatus.dataset.renderProfile=profile;
  }
  function bloom(){
    if(!glow)return;
    const {a,b,screen,uniforms:u}=glow;
    const w=orbit54Target.width,h=orbit54Target.height;
    function pass(source,target,scale,r,extract){
      target.setSize(Math.max(1,Math.ceil(w/scale)),Math.max(1,Math.ceil(h/scale)));
      u.source13.value=source.texture;
      u.extract13.value=extract;
      u.stride13.value.x=r/w;u.stride13.value.y=r/h;
      Dn.setRenderTarget(target);Dn.render(screen,orbit54Camera);
    }
    try{
      pass(orbit54Target,a,4,1.45,1);
      pass(a,b,8,5.5,0);
      pass(b,a,8,12.,0);
      pass(a,b,8,8.,0);
    }finally{Dn.setRenderTarget(null);}
  }
  return {uniforms,prepare,bloom};
}
const filmPass13=createFilm13();
