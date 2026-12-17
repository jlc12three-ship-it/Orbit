// Linear-light colour and depth here. ACES and the display transfer are
// applied by the original final pass, exactly once.
uniform float tier13, contact13, volume13, mood13, lightPower13, mistSteps13;
uniform vec3 sun13, centre13, scatterTint13;
uniform float size13;uniform vec2 hazeRange13;
uniform sampler2D clouds13, bright13;
uniform float useBright13;

float viewDepth13(vec2 uv) {
  float z=texture2D(depthMap,uv).x;
  return nearZ*farZ/(farZ-z*(farZ-nearZ));
}
float occlusion13(vec2 uv, float depth, vec3 p) {
  vec3 n=normalize(cross(dFdx(p),dFdy(p))+vec3(0.,0.,1.e-10));
  float r=clamp(depth*.032,.025,.36);
  vec2 screenR=min(vec2(.049),r/(depth*2.*vec2(proj27[0][0],proj27[1][1])));
  float ao=0.;
  vec2 wind=vec2(.78,.62);
  float count=tier13>1.5?12.:4.;
  for(int j=0;j<12;j++){
    if(float(j)>=count)break;
    vec2 s=uv+wind*screenR*(.18+.82*float(j)/count);
    float z=viewDepth13(s);
    vec3 offset=(proj27*vec4(s*2.-1.,1.,1.)).xyz*z-p;
    float dist=length(offset);
    float a=dot(offset,n)/max(.0001,dist)-.14;
    ao+=max(a,0.)*(1.-smoothstep(r*.3,r*1.75,dist));
    wind=mat2(-.73737,.67549,-.67549,-.73737)*wind;
  }
  return 1.-min(.69,ao*3.4/count);
}
float leaf13(vec3 p,vec2 axis) {
  vec2 xz=p.xz-axis*(p.y-floor27);
  float broad=texture2D(clouds13,xz*.112+vec2(.13,.85)).x;
  float small=texture2D(clouds13,xz*.365+vec2(.61,.08)).x;
  return smoothstep(.39,.73,broad*.71+small*.41);
}
// Smooth isolated subpixel edges while retaining flat painted regions.
vec3 antialias13(vec3 col,vec2 uv){
  vec2 t=pixel*.66;
  vec3 a=texture2D(image,uv+t).rgb,b=texture2D(image,uv-t).rgb;
  vec3 c=texture2D(image,uv+vec2(t.x,-t.y)).rgb,d=texture2D(image,uv+vec2(-t.x,t.y)).rgb;
  vec3 lum=vec3(.299,.587,.114);
  vec4 light=vec4(dot(a,lum),dot(b,lum),dot(c,lum),dot(d,lum));
  float low=min(min(light.x,light.y),min(light.z,light.w));
  float high=max(max(light.x,light.y),max(light.z,light.w));
  if(high-low<max(.024,high*.12))return col;
  vec2 grad=vec2(light.x-light.y+light.z-light.w,light.x-light.y-light.z+light.w);
  vec2 along=vec2(-grad.y,grad.x)*pixel/max(.04,max(abs(grad.x),abs(grad.y)));
  vec3 edge=.5*(texture2D(image,uv-along*.75).rgb+texture2D(image,uv+along*.75).rgb);
  return mix(col,mix(edge,.25*(a+b+c+d),.33),.59);
}
vec3 finishScene13(vec3 rgb, float dist,vec2 uv){
  vec3 ray=(proj27*vec4(uv*2.-1.,1.,1.)).xyz;
  vec3 cam=camera27[3].xyz;
  vec3 dir=mat3(camera27)*ray;
  vec3 p=cam+dir*dist;
  float ao=occlusion13(uv,dist,ray*dist);
  bool surface=dist<min(farZ*.998,120.);
  float lift=max(p.y-floor27,0.);
  float footprint=size13>.0001?length((p-centre13).xz)/size13:9.;
  float baseShadow=(1.-smoothstep(.47,1.52,footprint))*(1.-smoothstep(.001,.14,lift));
  if(surface)rgb*=mix(1.,ao*(1.-baseShadow*.66),contact13);
  // Colour adaptation by scene. A point on the viewing ray stops the
  // integration at the nearest surface, including the user's model.
  float travel=min(dist,18.);
  float mist=smoothstep(2.,18.,travel);
  float clearView=1.-smoothstep(hazeRange13.x,hazeRange13.y,dist);
  if(mood13==1.||mood13==2.){
    bool water=mood13==2.;
    vec3 sunlight=scatterTint13;
    vec2 axis=sun13.xz/max(.31,sun13.y);
    float leaf=surface?leaf13(p,axis):.5;
    float shafts=0.;
    float steps=tier13>1.5?10.:4.;
    float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    if(volume13>.001){
      for(int i=0;i<12;i++){
        if(float(i)>=steps)break;
        vec3 q=cam+dir*(travel*(float(i)+.44+.12*jitter)/steps);
        vec2 shaftUV=(q.xz-axis*(q.y-floor27))*.112+vec2(.13,.85);
        float light=smoothstep(.53,.86,texture2D(clouds13,shaftUV).x);
        light*=smoothstep(1.,5.8,length(cam-q));
        shafts+=light*light*smoothstep(-.5,1.,q.y-floor27);
      }
    }
    float a=clamp(shafts/steps,0.,1.)*smoothstep(2.,10.,travel);
    vec3 tint=water?vec3(.43,.79,.98):vec3(.64,.80,.91);
    if(surface){
      float bias=smoothstep(.02,.38,lift)*(1.-smoothstep(.70,1.23,footprint));
      vec3 lit=(water?vec3(.88,1.06,1.12):vec3(1.15,1.07,.84))*(water?1.24:1.76);
      rgb*=mix(vec3(1.),mix(tint*.61,lit,smoothstep(.20,.97,leaf)),volume13*(1.-.67*bias)*clearView);
    }
    rgb+=volume13*sunlight*(a*(water?.17:.23)+mist*.011);
  }
  if(mood13==3.&&surface){
    float ember=max(0.,rgb.r-rgb.g*1.8);
    rgb*=mix(vec3(1.),mix(vec3(.66,.81,.95),vec3(1.,.78,.53),smoothstep(.15,1.1,ember)),clearView);
    rgb+=lightPower13*vec3(.086,.016,.003)*exp(-lift*1.6)*(1.-smoothstep(0.,1.4,footprint));
  }
  if(mood13==4.||mood13==5.){
    rgb+=volume13*vec3(.062,.032,.009)*mist;
    rgb*=vec3(1.024,.985,.947);
  }
  if(useBright13>.5){
    vec3 halo=texture2D(bright13,uv).rgb;
    rgb+=halo*(bloom*1.35+volume13*(mood13==3.?.32:.14));
  }
  float edge=smoothstep(.16,.72,length(uv-.5));
  return max(vec3(0.),(rgb-.057)*1.10+.057)*(1.-.21*edge);
}
