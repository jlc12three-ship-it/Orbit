// Forest floor detail. One indexed draw, no external files, maps or extra shadow passes.
// Invoke after shape135() has prepared the Forest height field.
function dress14(){
  if(setName123!=='Forest'||!floor.userData.height174)return;
  const key=[Qt('seed13').value,Qt('land135').value,Qt('rise135').value].join('/');
  let old=set123.children.find(m=>m.userData?.forestDress14);
  if(old?.userData.forestDress14===key){old.position.y=0;return old;}
  if(old){set123.remove(old);old.geometry.dispose();old.material.dispose();}
  let state=(0x6d296423 ^ Math.imul(+Qt('seed13').value,7649) ^ Math.imul(+Qt('land135').value,641))>>>0;
  const random=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
  const {sin,cos,pow,max,min,sqrt}=Math, tau=Math.PI*2, height=floor.userData.height174;
  const pos=[],colour=[],axis=[],wind=[],tri=[];
  let grass=0,ferns=0,flowers=0,litter=0;
  const mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
  const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
  function vert(x,y,z,c,w=0,dx=0,dz=0){
    const i=wind.length;
    pos.push(x,y,z);colour.push(c[0],c[1],c[2]);axis.push(dx,1,dz);wind.push(w);
    return i;
  }
  function ribbon(x,y,z,ax,az,half,c,bend){
    const i=vert(x+ax*half,y,z+az*half,c,bend,.48*ax,.48*az);
    vert(x-ax*half,y,z-az*half,c,bend,-.48*ax,-.48*az);
    return i;
  }
  function bridge(a,b){tri.push(a,a+1,b,a+1,b+1,b);}
  // A tapered, bent blade with a bright, slightly translucent tip.
  function tuft(x,z,h,n,k){
    const yaw=random()*tau,dry=random()<.18;
    const green=mix([.058,.198,.027],[.27,.398,.042],random());
    const sun=mul(dry?[.58,.44,.135]:green,k);
    for(let i=0;i<n;i++){
      let a=i*2.39996+yaw+random()*.6,u=cos(a),v=sin(a),r=.22*h*random();
      let X=x+r*u,Z=z+r*v,Y=height(X,Z)-.012,L=h*(.52+random()*.69);
      let lean=L*(.16+random()*.63),b=.005+.011*random(),tip=mul(sun,.55+random()*.85);
      const base=ribbon(X,Y,Z,-v,u,b*.69,mul(tip,.085),0);
      const mid=ribbon(X+.21*u*lean,Y+.62*L,Z+.21*v*lean,-v,u,b*.5,mul(tip,.66),L*.36);
      bridge(base,mid);
      const t=vert(X+u*lean,Y+L,Z+v*lean,mul(tip,1.68),L,.65*u,.65*v);
      tri.push(mid,mid+1,t);grass++;
    }
  }
  // Lanceolate leaves with a folded central ridge. Bases and edges are
  // darker than ridges. The same function makes small copper fallen leaves.
  function leaflet(x,y,z,dx,dy,dz,width,c,bend,ridge){
    const len=Math.hypot(dx,dz)||1,wx=-dz/len*width,wz=dx/len*width;
    let i=vert(x,y,z,mul(c,.48),bend);
    const X=x+dx*.45,Y=y+dy*.55,Z=z+dz*.45;
    vert(X+wx,Y,Z+wz,mul(c,.73),bend,-wx/width,-wz/width);
    vert(X,Y+ridge,Z,mul(c,1.31),bend);
    vert(X-wx,Y,Z-wz,mul(c,.88),bend,wx/width,wz/width);
    vert(x+dx,y+dy,z+dz,mul(c,1.13),bend);
    tri.push(i,i+1,i+2,i+2,i+1,i+4,i,i+2,i+3,i+2,i+4,i+3);
  }
  function fern(x,z,L,count){
    const start=random()*tau,Y=height(x,z)-.016;
    for(let i=0;i<count;i++){
      const a=start+i*2.399963+random()*.34,u=cos(a),v=sin(a);
      const l=L*(.68+random()*.46),span=l*(.67+random()*.35),rise=l*(.39+random()*.49);
      const tone=mul(mix([.017,.097,.035],[.19,.33,.063],random()),.72+random()*.72);
      const pairs=8;
      let prev=ribbon(x,Y,z,-v,u,.006,mul(tone,.155),0);
      for(let m=1;m<=pairs+1;m++){
        const t=m/(pairs+1),d=t*span,up=rise*(.24*t+.74*sin(t*2.72)),X=x+u*d,Z=z+v*d,H=Y+up;
        const c=mul(tone,.33+.96*t),bend=up*.62;
        const next=ribbon(X,H,Z,-v,u,.005*(1.05-.87*t),mul(c,1.18),bend);
        bridge(prev,next);prev=next;
        if(m<=pairs){
          const size=l*(.19+.068*random())*pow(sin(Math.PI*t),.69);
          for(let side of [-1,1]){
            const fwd=.37+.51*t,lat=(.78-.29*t)*side;
            leaflet(X,H,Z,(fwd*u-lat*v)*size,size*(.32-.6*t),(fwd*v+lat*u)*size,
              l*(.058-.024*t),c,bend,.007);
          }
        }else leaflet(X,H,Z,u*.08*l,-.04*l,v*.08*l,.021*l,c,bend,.004);
      }
    }
    ferns++;
  }
  function bloom(x,z,h,r){
    const a=tau*random(),u=cos(a),v=sin(a),y=height(x,z)-.005;
    const X=x+u*h*.28,Z=z+v*h*.28,H=y+h;
    const stem=[.10,.19,.025],top=[.36,.38,.047];
    const root=ribbon(x,y,z,-v,u,.003,stem,0),end=ribbon(X,H,Z,-v,u,.002,top,h);
    bridge(root,end);
    const petal=mix([1.6,.51,.025],[2.18,1.48,.21],random());
    const leanX=.39+random()*.5,leanZ=.19+random()*.4;
    let core=vert(X,H+.014,Z,[1.4,.37,.018],h),prev;
    for(let i=0;i<=6;i++){
      const t=i*tau/6+a,f=cos(t),g=sin(t);
      let lip=vert(X+f*.36*r,H+.007-g*.24*r,Z+g*.36*r,[.76,.23,.01],h);
      if(i>0)tri.push(core,prev,lip);prev=lip;
      if(i===6)break;
      const d=r*(.91+random()*.15),j=vert(X,H,Z,[1.09,.21,.008],h);
      for(let k of [-1,1])vert(X+d*(f*.71-g*k*.32),H+d*(.25-g*leanX-f*leanZ*.25),Z+d*(g*.65+f*k*.32),petal,h,.2*f,.2*g);
      vert(X+d*f,H+d*(.44-g*leanX-f*leanZ*.25),Z+d*g*.88,mul(petal,1.18),h);
      tri.push(j,j+1,j+2,j+1,j+3,j+2);
    }
    flowers++;
  }
  // Main glade stays clear. A diagonal opening follows the foreground.
  const A=17*Math.PI/180,C=cos(A),S=sin(A);
  function spot(X,Z,spread=0){
    const a=random()*tau,r=sqrt(random())*spread;
    X+=r*cos(a);Z+=r*sin(a);
    if(X*X+Z*Z<.86||(Z>.05&&Math.abs(X)<.88))return null;
    return [C*X+S*Z,-S*X+C*Z];
  }
  function mound(X,Z,size,kind){
    const p=spot(X,Z);
    if(!p)return;
    const strength=.7+random()*.53;
    for(let i=0;i<15;i++){
      const q=spot(X,Z,size*.89);
      if(q)tuft(...q,size*(.16+.34*random()),7+Math.floor(random()*7),strength);
    }
    if(kind===1)fern(...p,size*.88,8);
    if(kind===2){
      for(let n=0;n<10;n++){
        const q=spot(X,Z,.29*size);
        if(q)bloom(...q,size*(.27+.33*random()),size*(.035+.036*random()));
      }
    }
  }
  for(let i=0;i<77;i++){
    const a=i*2.39996,d=1.7+random()*5.2;
    mound(cos(a)*d,sin(a)*d,.41+random()*.47,i%9===0?2:i%3===0?1:0);
  }
  // Focal banks frame the view with arching ferns and occasional yellow blooms.
  for(const m of [[-1.63,.73,.72,1],[-1.13,.78,.5,2],[1.72,.83,.87,1],[1.33,.53,.51,2],
    [-2.39,-.74,.83,1],[2.08,-1.17,.61,2],[-1.44,-.9,.49,2],[1.53,-.86,.59,1],
    [-1.35,1.35,.52,0],[1.19,1.26,.43,0],[2.45,.12,.9,0],[-1.72,-2.52,.64,1],
    [-1.29,1.53,.73,1],[1.58,1.55,.68,1],[-1.03,1.22,.32,0],[1.01,1.08,.28,0],
    [1.11,-1.06,.38,0],[-1.01,-.47,.34,0],[.73,-1.21,.36,0],[-.91,-2.15,.41,0]])mound(...m);
  for(let i=0;i<17;i++){
    const x=(random()-.5)*12,z=-4.-random()*3.8;
    mound(x,z,.61+random()*.34,i%4===0?1:0);
  }
  for(let i=0;i<380;i++){
    const a=random()*tau,d=.83+random()**1.6*3.3;
    const x=cos(a)*d,z=sin(a)*d,b=random()*tau,L=.044+random()*.069;
    const dx=cos(b)*L,dz=sin(b)*L,y=height(x,z)+.009;
    const c=mul(mix([.49,.086,.014],[.81,.41,.047],random()),.56+random()*.85);
    leaflet(x,y,z,dx,height(x+dx,z+dz)+.011-y,dz,L*.26,c,0,.005);litter++;
  }
  const geo=new Ce();
  const attr=(name,data,n)=>geo.setAttribute(name,new Oe(new Float32Array(data),n));
  attr('position',pos,3);attr('color',colour,3);attr('normal',axis,3);attr('stem14',wind,1);
  geo.setIndex(new Oe(new Uint32Array(tri),1));geo.computeBoundingSphere();
  const mat=new xs({vertexColors:true,side:tn,roughness:.89});
  mat.onBeforeCompile=s=>{
    s.uniforms.fernTime14=timeUniform24;s.uniforms.fernWind14=windUniform24;
    s.vertexShader='attribute float stem14;uniform float fernTime14,fernWind14;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ntransformed.x+=fernWind14*.071*stem14*sin(fernTime14*1.52+position.x*1.72+position.z*.82);');
    s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nnormal*=faceDirection;');
  };
  const mesh=new Qe(geo,mat);
  mesh.name='Forest undergrowth';
  mesh.userData={forestDress14:key,lift:0,grass,ferns,flowers,litter,triangles:tri.length/3};
  mesh.receiveShadow=true;mesh.castShadow=false;set123.add(mesh);gi=true;
  return mesh;
}
