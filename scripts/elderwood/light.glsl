uniform sampler2D sunlightDepth14;
uniform mat4 sunMatrix14;
uniform float channel14, lens14, forest14;

// Project into the same packed directional-light map used for the surface.
// A point outside the useful map gets canopy cover only.
float visible14(vec3 p){
  vec3 v=(sunMatrix14*vec4(p,1.)).xyz;
  if(any(lessThan(v,vec3(0.)))||any(greaterThan(v,vec3(1.))))return 1.;
  vec4 enc=texture2D(sunlightDepth14,v.xy);
  float z=dot(enc,vec4(.99609375,.00389099121,.0000151992,.0000000596046));
  return step(v.z-.000022,z);
}
float canopy14(vec2 plane){
  float wide=texture2D(clouds13,plane*.093+vec2(.303,.324)).x;
  float twigs=texture2D(clouds13,plane*.31+vec2(.73,.318)).x;
  float cover=smoothstep(.56,.71,wide*.76+twigs*.24);
  vec2 d=plane-vec2(-.1,.24);
  float clearing=1.-smoothstep(.14,1.74,length(d*vec2(.88,1.25)));
  return max(clearing*.90,cover);
}
uniform sampler2D radiance14;
uniform vec2 texel14;
vec3 woods14(vec3 rgb,vec3 p,vec3 cam,vec3 dir,float dist,float influence,vec2 uv){
  vec2 axis=sun13.xz/max(.3,sun13.y);
  float elevation=max(0.,p.y-floor27);
  float d=length(p-cam);
  float tmax=min(dist,16.);
  vec3 v=normalize(dir);
  float light=mix(canopy14(p.xz-axis*elevation),.22,smoothstep(6.5,13.,d));
  float safe=1.-smoothstep(.75,1.6,length(p.xz-centre13.xz)/max(.1,size13));
  float farMask=smoothstep(5.,16.,d);
  vec3 shade=vec3(.22,.41,.56);
  vec3 honey=vec3(1.39,1.18,.83);
  rgb*=mix(mix(shade,honey,light*.90+.10),vec3(.94,.97,.99),safe*.81);
  rgb=mix(rgb,rgb*vec3(.19,.32,.40)+vec3(.008,.035,.057),farMask*.82);

  if(channel14>.001){
    vec2 sum=vec2(0.);float w=0.;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
       vec3 h=texture2D(radiance14,uv+texel14*vec2(float(x),float(y))*.76).xyz;
       float depthError=abs(h.z*16.-tmax);
       float weight=exp(-.48*float(x*x+y*y)-.74*depthError);
       sum+=h.xy*weight;w+=weight;
    }
    float beams=sum.x*10./max(.01,w), fog=sum.y*10./max(.01,w);
    float phase=.65+1.45*pow(max(0.,dot(sun13,v)),4.);
    rgb+=channel14*(vec3(1.,.54,.19)*beams*.069*phase*smoothstep(3.9,10.,d)+vec3(.52,.77,.91)*fog*.010*smoothstep(3.9,10.,d));
  }
  float mini=smoothstep(.01,.25,elevation)*safe;
  rgb*=mix(vec3(.90,.98,1.),vec3(1.05,1.03,1.),mini);
  return rgb;
}
vec3 lensSample14(vec3 orig,vec2 uv,float z){
  float outside=max(0.,abs(z-focus)-max(focus*.12,.64));
  float amount=smoothstep(.0,1.,outside/max(z*.51,.1));
  float radius=amount*pixel.y*5.8*lens14;
  if(radius<pixel.y*.35)return orig;
  vec2 unit=vec2(.7071,.7071);
  vec3 sum=orig;
  float weights=1.;
  for(int k=0;k<20;k++){
    vec2 s=uv+radius*unit*vec2(pixel.x/pixel.y,1.)*sqrt((float(k)+.5)/20.);
    float tap=viewDepth13(s);
    vec3 tex=texture2D(image,s).rgb;
    float same=step(z-tap,max(.5,z*.15));
    float weight=same*(1.+min(3.,dot(tex,vec3(.28,.52,.2))));
    sum+=tex*weight;weights+=weight;
    unit=mat2(-.73737,.67549,-.67549,-.73737)*unit;
  }
  return sum/weights;
}
