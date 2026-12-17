// Reduce scattering cost to one ninth of the full viewport.
// March the light's packed depth map, then preserve foreground depth boundaries
// when filtering and upsampling the radiance for the final pass.
function sunlight14(shared){
  let screen,quad,target,mat;
  const u=shared;
  return function draw14(film){
    if(u.forest14.value<.5||!u.channel14.value){
      if(target){target.dispose();mat.dispose();quad.geometry.dispose();screen=quad=mat=target=null;u.radiance14.value=null;}
      return;
    }
    if(!target){
      target=new Xe(1,1,{type:1009,depthBuffer:false,stencilBuffer:false});
      const params={};
      for(const k of ['floor27','nearZ','farZ','depthMap','time172','camera27','proj27'])params[k]=film[k];
      for(const k of ['sun13','sunlightDepth14','sunMatrix14','clouds13'])params[k]=u[k];
      mat=new pn({depthTest:false,depthWrite:false,toneMapped:false,uniforms:params,
        vertexShader:'varying vec2 screen14;void main(){screen14=uv;gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader:`varying vec2 screen14;
        uniform mat4 camera27,proj27;
        uniform float floor27,nearZ,farZ,time172;
        uniform sampler2D depthMap,clouds13;
        uniform vec3 sun13;
        @LIGHT14@`});
      screen=new cs();quad=new Qe(new gs(2,2),mat);quad.frustumCulled=false;screen.add(quad);
    }
    const w=Math.ceil(orbit54Target.width/3),h=Math.ceil(orbit54Target.height/3);
    target.setSize(w,h);
    const px=u.texel14.value;px.x=1/w;px.y=1/h;
    try{
      Dn.setRenderTarget(target);Dn.render(screen,orbit54Camera);
    }finally{Dn.setRenderTarget(null);}
    u.radiance14.value=target.texture;
  };
}
