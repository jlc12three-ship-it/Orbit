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

void main(){
  vec2 uv=screen14;
  float z=texture2D(depthMap,uv).x;
  float dist=nearZ*farZ/(farZ-z*(farZ-nearZ));
  vec3 cam=camera27[3].xyz;
  vec3 dir=mat3(camera27)*(proj27*vec4(uv*2.-1.,1.,1.)).xyz;
  vec2 axis=sun13.xz/max(.3,sun13.y);
  float tmax=min(dist,16.);
  float beams=0.;
  float fog=0.;
  {
    float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    const int samples14=40;
    for(int j=0;j<samples14;j++){
      float t=tmax*(float(j)+.15+.7*jitter)/float(samples14);
      vec3 q=cam+dir*t;
      float y=q.y-floor27;
      vec2 plane=q.xz-axis*y;
      float plume=smoothstep(.28,.76,texture2D(clouds13,q.xz*.07+time172*vec2(.003,.001)).x);
      float extinction=exp(-.068*t)*smoothstep(.15,4.8,t)*smoothstep(-.32,.4,y);
      extinction*=.58+plume*.85;
      float shaft=canopy14(plane)*visible14(q);
      beams+=shaft*extinction;
      fog+=exp(-abs(y)*1.5)*extinction;
    }
    beams*=tmax/float(samples14);
    fog*=tmax/float(samples14);

  }
  gl_FragColor=vec4(beams*.10,fog*.10,tmax/16.,1.);
}
