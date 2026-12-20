// Keep the same seeded scatter sequence as the procedural shaft generator.
// Each group uses one transparent draw, with a soft core and no hard edges.
function scatterGlints13(count,min,max,rand){
  const n=Math.ceil(count*1.3),p=new Float32Array(n*12),corners=new Float32Array(n*8),
    detail=new Float32Array(n*12),ids=new Uint16Array(n*6);
  for(let i=0;i<n;i++){
    const angle=(i*2.399963+rand()*.2)%(Math.PI*2),distance=2.4+rand()*5.6;
    const width=.008+rand()*.026,y=min+rand()*(max-min),phase=rand()*6.283185;
    for(let j=0;j<4;j++){
      const a=i*4+j;
      p[a*3]=distance*Math.cos(angle);p[a*3+1]=y;p[a*3+2]=distance*Math.sin(angle);
      corners[a*2]=j===0||j===3?-1:1;corners[a*2+1]=j<2?-1:1;
      detail[a*3]=width;detail[a*3+1]=phase;detail[a*3+2]=(i+.5)/count*100;
    }
    const k=i*4;
    ids.set([k,k+1,k+2,k,k+2,k+3],i*6);
  }
  return {p,corners,detail,ids};
}
function glints13(count,color,min,max,rand,name){
  // Advance the original scenery generator even where the separate
  // pulsing layer is gone. Existing scene seeds keep their prop layout.
  if(name!=='Lava' && name!=='Burnt'){
    for(let i=0;i<Math.ceil(count*1.3)*5;i++)rand();
    return;
  }
  const {p,corners,detail,ids}=scatterGlints13(count,min,max,rand);
  const g=new Ce();
  g.setAttribute('position',new Oe(p,3));
  g.setAttribute('corner13',new Oe(corners,2));
  g.setAttribute('spark13',new Oe(detail,3));
  g.setIndex(new Oe(ids,1));
  const uniforms={seconds13:{value:0},density13:{value:100},power13:{value:1},glint13:{value:new Ft(color)}};
  const mat=new pn({uniforms,transparent:true,blending:2,depthWrite:false,
    vertexShader:`attribute vec2 corner13;attribute vec3 spark13;
      uniform float seconds13,density13;
      varying vec2 curl13;varying float fade13;
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.);
        float pulse=.78+.22*sin(spark13.y+seconds13*2.5);
        fade13=step(spark13.z,density13)*pulse*smoothstep(.8,2.,-v.z)*(1.-smoothstep(7.,19.,-v.z));
        curl13=corner13;
        v.xy+=corner13*spark13.x*1.45*length(modelMatrix[0].xyz)*pulse;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`varying vec2 curl13;varying float fade13;
      uniform vec3 glint13;uniform float power13;
      void main(){
        float r2=dot(curl13,curl13);
        float glow=exp(-r2*9.)*.12+exp(-r2*49.)*1.6;
        gl_FragColor=vec4(glint13*power13*glow,fade13);
      }`});
  const mesh=new Qe(g,mat);mesh.userData.lift=0;
  mesh.onBeforeRender=()=>{
    const embers=fx176('embers197');
    g.setDrawRange(0,embers?ids.length:0);
    uniforms.density13.value=+(Qt('density180')?.value??100);
    uniforms.seconds13.value=weatherTime16;
    uniforms.power13.value=embers*+(Qt('scenePower190')?.value??1);
  };
  set123.add(mesh);
}
if (typeof module !== 'undefined') module.exports={scatterGlints13};
