// Apply the existing Amber Clearing study after the Update 13 lighting pipeline.
// These are exact single-occurrence edits so a change of base fails at build time.
module.exports = function amberClearing(edit, read) {
  edit("function createFilm13(){", read("dress.cjs") + "\nfunction createFilm13(){");
  edit("const sources=[...lights,top,ground,side190].filter(Boolean),caster=", "\nif(Qt('env122').value==='Forest'){\n lights[0].position.set(-5.4,6.,-4.45);\n lights[0].color.set(0xffdf9b);lights[0].intensity=3.68*v;\n lights[1].position.set(2.4,4.,6.);lights[1].color.set(0xc0ddff);lights[1].intensity=1.05*v;\n lights[2].position.set(3.6,2.5,-5.5);lights[2].color.set(0xffc57c);lights[2].intensity=1.1*v;\n if(side190)side190.intensity=.12*v;\n Ga.environmentIntensity*=.68;\n}\nconst sources=[...lights,top,ground,side190].filter(Boolean),caster=");
  edit("hazeRange13:{value:{x:0,y:1}}", "sunlightDepth14:{value:null},sunMatrix14:{value:mi.matrixWorld.clone()},channel14:{value:0},lens14:{value:0},forest14:{value:0},\n    hazeRange13:{value:{x:0,y:1}}");
  edit("function bloom(){\n    if(!glow)return;", "function bloom(){\n    const u14=uniforms,shadow=lights[0].shadow;\n    u14.sunlightDepth14.value=shadow.map?.texture||null;\n    u14.sunMatrix14.value.copy(shadow.matrix);\n    u14.channel14.value=window.beams14!==false&&shadow.map ? Math.min(1.5,+Qt('volume13').value/85):0;\n    u14.lens14.value=window.focus14===false?0:1;\n    if(!glow)return;");
  edit("u.tier13.value=spec.level;", "u.tier13.value=spec.level;\n    u.forest14.value=name==='Forest'&&spec.level===2?1:0;\n    if(!u.forest14.value){ const cover=set123.children.find(m=>m.userData?.forestDress14);if(cover)cover.visible=false;}\n    if(u.forest14.value){\n      const patch=dress14();\n      if(patch)patch.visible=window.nature14!==false;\n    }");
  edit("float occlusion13(vec2 uv, float depth, vec3 p) {", read("light.glsl") + "\nfloat occlusion13(vec2 uv, float depth, vec3 p) {");
  edit("if(mood13==1.||mood13==2.){", "if(forest14>.5){\n    rgb=woods14(rgb,p,cam,dir,dist,volume13,uv);\n  }else if(mood13==1.||mood13==2.){");
  edit("vec3 sum=col;vec3 glow=vec3(0.);", "if(forest14>.5&&lens14>.001)col=lensSample14(col,heatUV,distanceZ);\n vec3 sum=col;vec3 glow=vec3(0.);");
  edit("rgb+=halo*(bloom*1.35+", "rgb+=halo*(forest14*.09+bloom*1.35+");
  edit("function createFilm13(){", read('sun.cjs').replace('@LIGHT14@',read('scatter.glsl')) + "\nfunction createFilm13(){");
  edit("sunlightDepth14:{value:null}", "radiance14:{value:null},texel14:{value:{x:1,y:1}},sunlightDepth14:{value:null}");
  edit("function bloom(){\n    const u14", "const scatter14=sunlight14(uniforms);\n  function bloom(){\n    const u14");
  edit("u14.lens14.value=window.focus14===false?0:1;", "u14.lens14.value=window.focus14===false?0:1;scatter14(orbit54Shader.uniforms);");
};
