// Original twin-centred Gothic gateway, built in metres relative to its spring line.
// Individual stones, arch mouldings and the smaller ornamental work share one draw.
function ruin15(api){
  let seed=0x1a7c9217;
  const r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const {PI,sin,cos,acos,hypot,min,max,pow,abs}=Math, tau=2*PI;
  const mix=(a,b,k)=>a.map((x,i)=>x+(b[i]-x)*k);
  const mul=(c,k)=>c.map(x=>x*k);
  const add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]);
  const cross=([x,y,z],[i,j,k])=>[y*k-z*j,z*i-x*k,x*j-y*i];
  const unit=v=>mul(v,1/(hypot(...v)||1));
  const jitter=d=>(2*r()-1)*d;
  // Let the woodland path end at a more distant, partially overgrown gate.
  const forest=api.name==='Forest',cx=forest?3.85:3.2,cz=forest?-2.43:-1.65;
  const ca=cos(.286),sa=sin(.286);
  const surface=(x,z)=>api.ground(cx+x*ca-z*sa,cz+x*sa+z*ca);
  const bounds=[surface(-1.059,0),surface(1.059,0)];
  const baseY=max(...bounds,.01)-.025;
  const data=()=>({p:[],c:[],u:[],i:[]}), stone=data(),moss=data(),ivy=data();
  const pale=[1.1,1.02,.91], ash=[.76,.79,.73],shadow=[.25,.26,.225],gold=[1.28,1.02,.63];
  const chalk=()=>mul(mix(ash,pale,r()),.83+.29*r());
  let blocks=0, leaves=0;
  // UV projection follows each facet's dominant plane, with the same texel size
  // on the vault, side faces and ledges. Never stretch one tile over a thin bevel.
  function face(dst,points,colour,scale=1.26,offset=0,falloff){
    // Ivy uses only vertex colour. Avoid generating unused UVs and
    // temporary vectors for every tiny facet of the chipped stone.
    let edge=false,top=false;
    if(dst!==ivy){
      const a=points[0],b=points[1],c=points[2];
      const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],u=c[0]-a[0],v=c[1]-a[1],w=c[2]-a[2];
      const nx=abs(y*w-z*v),ny=abs(z*u-x*w),nz=abs(x*v-y*u);
      edge=nx>max(ny,nz);top=ny>max(nx,nz);
    }
    const a=dst.p.length/3;
    for(let i=0;i<points.length;i++){
      const p=points[i],k=falloff?falloff[i]:1;
      dst.p.push(p[0],p[1],p[2]);dst.c.push(colour[0]*k,colour[1]*k,colour[2]*k);
      if(dst!==ivy)dst.u.push((edge?p[2]:p[0])*scale+offset,(top?p[2]:p[1])*scale+offset*.71);
      if(i>1)dst.i.push(a,a+i-1,a+i);
    }
  }
  // A chipped, shallow-bevel extrusion. Front and rear arrises are cut separately.
  function block(points,depth,c,bevel=.02,z=0,weather=1){
    blocks++;
    const offset=r()*6;
    const centre=[0,1].map(j=>points.reduce((sum,p)=>sum+p[j],0)/points.length);
    const profiles=[-1,1].map(s=>{
      const outer=[],inner=[];
      for(const p of points){
        const q=mix(p,centre,min(.21,bevel*(.56+r()*.8)*weather/(hypot(...sub(centre,p))||1)));
        outer.push([q[0],q[1],z+s*(depth-bevel*.9)]);
        const t=mix(q,centre,min(.24,bevel*(.67+r()*.71)/(hypot(...sub(centre,q))||1)));
        inner.push([t[0],t[1],z+s*depth]);
      }
      const f=inner.map(p=>.86+.14*sin(p[0]*5+p[1]*3)+.075*r());
      face(stone,inner,c,1.28,offset,f);
      for(let i=0;i<inner.length;i++){
        const j=(i+1)%inner.length;
        face(stone,[outer[i],outer[j],inner[j],inner[i]],mul(c,.87+.22*r()),1.28,offset);
      }
      return outer;
    });
    for(let i=0;i<points.length;i++){
      const j=(i+1)%points.length;
      face(stone,[profiles[0][i],profiles[1][i],profiles[1][j],profiles[0][j]],mul(c,.73),1.28,offset);
    }
  }
  function brick(x,y,w,h,d,c,bev=.018,z=0){
    const L=x-w*.5,R=x+w*.5,Y=y+h;
    const a=min(w*.22,h*.42,.01+.049*r()),b=min(w*.17,h*.36,.01+.045*r());
    block([[L,y+a],[L+a,y],[R,y],[R,Y-b],[R-b,Y],[L,Y]],d,c,bev,z);
  }
  // A tapered stone drum, root or winding vine with a parallel-transported frame.
  function winding(dst,points,radii,colour,sides=7,fade=.1){
    let right,last;
    for(let k=0;k<points.length;k++){
      const axis=unit(sub(points[min(points.length-1,k+1)],points[max(0,k-1)]));
      if(!right)right=abs(axis[2])>.88?[1,0,0]:[0,0,1];
      const up=unit(cross(axis,right));right=unit(cross(up,axis));
      const ring=[];
      for(let j=0;j<sides;j++){
        const angle=tau*j/sides;
        const dir=add(mul(right,cos(angle)),mul(up,sin(angle)));
        ring.push(add(points[k],mul(dir,radii[k])));
      }
      if(last)for(let j=0;j<sides;j++){
        const i=(j+1)%sides;
        face(dst,[last[j],last[i],ring[i],ring[j]],mul(colour,1+jitter(fade)),1.15);
      }
      if(k===0||k===points.length-1)face(dst,ring,colour);
      last=ring;
    }
  }
  function turned(x,y,z,sections,c,n=7){
    winding(stone,sections.map(a=>[x,y+a[0],z]),sections.map(a=>a[1]),c,n,.035);
  }
  // Soft convex patches straddle the ledges, with small irregular hanging lobes.
  function turf(x,y,z,rx,rz,h){
    const steps=6,top=[],skirt=[],bottom=[];
    const c=mul([.93,1.02,.67],.61+.46*r()),tip=[x+rx*jitter(.23),y+h,z+rz*jitter(.2)];
    for(let i=0;i<steps;i++){
      const q=tau*i/steps,dx=rx*cos(q)*(1+jitter(.22)),dz=rz*sin(q)*(1+jitter(.21));
      top.push([x+dx*.67,y+h*(.5+.39*r()),z+dz*.68]);
      skirt.push([x+dx,y+h*jitter(.37),z+dz]);
      bottom.push([x+dx*.81,y-h*(.49+r()*.97),z+dz*.79]);
    }
    for(let i=0;i<steps;i++){
      const j=(i+1)%steps;
      face(moss,[tip,top[i],top[j]],c,2.5);
      face(moss,[top[i],skirt[i],skirt[j],top[j]],c,2.5,0,[1,.8,.8,1]);
      face(moss,[skirt[i],bottom[i],bottom[j],skirt[j]],c,2.5,0,[.8,.31,.31,.8]);
    }
  }

  const spring=1.51,rad=1.26,shift=.455;
  function arc(side,t,offset){
    const radius=rad+offset,theta=acos(shift/radius)*t;
    return [side*(radius*cos(theta)-shift),spring+radius*sin(theta)];
  }
  function wedge(side,lo,hi,a,b,depth,c,bevel,z=0){
    const mid=(a+b)*.5;
    block([arc(side,a,lo),arc(side,mid,lo),arc(side,b,lo),
      arc(side,b,hi),arc(side,mid,hi),arc(side,a,hi)],depth,c,bevel,z,.45);
  }
  function archRib(side,offset,z,radius,c,first=0,last=1){
    const p=[],steps=max(4,Math.ceil((last-first)*(forest?11:15)));
    for(let k=0;k<=steps;k++)p.push([...arc(side,first+(last-first)*k/steps,offset),z]);
    winding(stone,p,p.map(()=>radius),c,6,.04);
  }
  for(const side of [-1,1]){
    const x=side*1.059;
    // Footings sink below both uneven banks. Cap and base overhang the pier.
    const foot=min(-.45,...[-.39,.39].flatMap(dx=>[-.43,.43].map(z=>surface(x+dx,z)-baseY-.09)));
    brick(x,foot,.79,.105-foot,.434,ash,.026);
    brick(x,.082,.738,.144,.398,chalk(),.029);
    brick(x,.207,.638,.096,.347,chalk());
    brick(x,.278,.597,.052,.305,pale,.012);
    brick(x,.301,.48,1.075,.246,shadow);
    for(let k=0;k<5;k++)brick(x,.316+k*.21,.528+jitter(.014),.211,.277+jitter(.009),chalk(),.018);
    brick(x,1.339,.597,.076,.31,chalk(),.012);
    brick(x,1.403,.677,.089,.36,pale,.014);
    brick(x,1.48,.714,.059,.387,chalk(),.011);
    // Clustered shafts and splayed capitals echo the three orders of archivolt.
    for(const f of [-1,1]){
      for(const j of [-1,0,1]){
        const X=x+j*.153,Z=f*(j?.271:.316),R=j?.057:.089;
        const bands=[[0,R*1.45],[.05,R*1.28],[.072,R*1.32],[.089,R]];
        turned(X,.305,Z,bands,pale);
        // A single tapered shaft avoids six hidden end caps between courses.
        turned(X,.391,Z,[[0,R*.92],[.018,R],[.44,R*.96],[.856,R],[.882,R*.88]],chalk(),j?7:9);
        turned(X,1.258,Z,[[0,R],[.024,R*1.15],[.046,R*.98],[.109,R*1.54],[.148,R*1.49]],pale);
      }
      for(let k=-2;k<=2;k++){
        const a=x+.107*k;
        block([[a-.043,1.444],[a,1.409],[a+.042,1.444],[a,1.481]],.019,k===0?gold:ash,.006,.36*f);
      }
    }
    // Full-depth bearing voussoirs plus a broken drip mould and string courses.
    for(let j=0;j<10;j++){
      const a=j/10,b=(j+1)/10;
      wedge(side,0,.436,a,b,.281+jitter(.012),chalk(),.014);
      if((side===-1&&j>6)||(side===1&&j===3))continue;
      wedge(side,.424,.521,a,b,.314+jitter(.014),chalk(),.016);
      if(jitter(1)>.2)turf(...arc(side,(a+b)/2,.493),.204,.119,.174,.052);
    }
    for(const f of [-1,1]){
      const z=.288*f;
      archRib(side,.062,z,.054,pale);
      archRib(side,.15,z,.024,ash);
      archRib(side,.343,z,.037,pale);
      archRib(side,.475,.319*f,.023,pale,0,side<0?.68:.27);
      if(side>0)archRib(side,.475,.319*f,.023,pale,.427,.984);
      // Alternating sunk lozenges cut into the face of the middle band.
      for(let j=0;j<10;j++){
        const t=(j+.5)/10;
        if(side===-1&&j===7)continue;
        block([arc(side,t-.031,.246),arc(side,t,.177),arc(side,t+.03,.246),
               arc(side,t,.312)],.018,mul(ash,.48),.006,z);
        if(j%4===0)block([arc(side,t-.018,.246),arc(side,t,.204),arc(side,t+.018,.246),
               arc(side,t,.287)],.019,gold,.006,z+f*.018);
      }
    }
  }


  // Carved keystone hangs down into the apex. The quatrefoil is modelled in relief.
  const apex=arc(1,1,0)[1];
  block([[-.086,apex+.069],[0,apex-.091],[.086,apex+.069],[.168,apex+.467],
         [.123,apex+.536],[-.092,apex+.57],[-.166,apex+.449]],.359,pale,.022);
  for(const f of [-1,1]){
    const y=apex+.238,z=.361*f;
    block([[-.116,y],[0,y-.167],[.116,y],[0,y+.177]],.014,shadow,.005,z);
    for(let k=0;k<4;k++){
      const a=tau*k/4,L=.065+.04*(k%2),R=.034;
      const p=(u,v)=>[cos(a)*u-sin(a)*v,y+sin(a)*u+cos(a)*v];
      block([p(.008,0),p(L*.56,-R),p(L*.85,-R*.75),p(L,0),p(L*.84,R*.76),p(L*.55,R)],
        .016,gold,.004,z+f*.018);
    }
    block([[-.027,y],[0,y-.031],[.027,y],[0,y+.03]],.021,pale,.005,z+f*.034);
  }
  // The surviving spandrel was a buttressed wall. Staggered ashlar courses
  // preserve the angle of the arch below the broken parapet.
  for(const side of [-1,1]){
    const x=side*1.39;
    for(let j=0;j<(side<0?9:5);j++){
      const Y=1.52+j*.153,A=Y-spring;
      const outer=1.778;
      const edge=y=>Math.sqrt(max(0,outer*outer-y*y))-shift;
      const extra=side<0?1.57:1.54;
      const E=extra-max(0,j-(side<0?5:2))*.122+jitter(.035);
      const T=Y+.15+jitter(.01);
      block([[side*edge(A),Y],[side*E,Y],[side*(E+.016),T-.027],
        [side*(E-.038),T],[side*edge(T-spring),T]],.206+jitter(.024),chalk(),.018);
    }
    for(let j=0;j<5;j++){
      brick(x,j*.31-.07,.353,.312,.274+jitter(.019),chalk(),.028);
    }
    brick(x,-.22,.49,.44,.37,ash,.028);
    if(side<0){
      brick(x,2.385,.296,.074,.282,pale,.012);
      block([[-1.491,2.454],[-1.196,2.452],[-1.228,2.618],[-1.34,2.685],[-1.492,2.674]],.225,ash,.025);
      // A crack bifurcates across the lintel. Keep the profile angular and shallow.
      block([[-1.15,2.884],[-.737,2.879],[-.713,3.037],[-.824,3.128],[-1.005,3.017],[-1.07,3.044]],
        .19,chalk(),.019);
      block([[-.82,2.901],[-.44,3.047],[-.478,3.188],[-.56,3.217],[-.736,3.169]],.201,ash,.022);
      block([[-.591,3.055],[-.266,3.127],[-.309,3.222],[-.459,3.245]],.154,chalk(),.019);
    }else{
      brick(1.281,2.256,.28,.121,.198,chalk(),.024);
    }
    // Broken receding wall stubs and rubble at the base.
    for(let j=0;j<3;j++){
      let X=x+side*.267+jitter(.013);
      brick(X,-.16+j*.257,.34-j*.024,.273,.281-j*.023,chalk(),.034,-.121*j);
    }
    for(let j=0;j<4;j++){
      const X=x+side*jitter(.35),Z=.38+r()*.47,h=.073+.16*r();
      const y=surface(X,Z)-baseY-.04;
      block([[X-h,y],[X+h*.78,y],[X+h*.63,y+h*.7],[X+h*.05,y+h],[X-h*.87,y+h*.7]],
        h*.54,chalk(),.022,Z);
      if(j%3===0)turf(X,y+h*.72,Z,h*.91,h*.62,.046);
    }
    for(let j=0;j<4;j++){
      const X=x+jitter(.155);
      turf(X,.225,.353+jitter(.006),.034+.086*r(),.065,.028+.049*r());
      if(j<2)turf(X,1.549,.31+jitter(.02),.08+.05*r(),.105,.025+.06*r());
    }
  }
  // Fractures snake across the masonry, including short branches and a pale
  // exposed rim beside the dark seam. Their depth is a few millimetres.
  function fissure(path,z,w){
    for(let i=1;i<path.length;i++){
      const p=path[i-1],q=path[i],a=.22+.74*(path.length-i)/path.length;
      const dir=unit([q[1]-p[1],p[0]-q[0]]);
      const u=mul(dir,w*a);
      face(stone,[[...p,z],[...q,z],[...add(q,u),z],[...add(p,u),z]],mul(shadow,.45));
      face(stone,[[...add(p,u),z],[...add(q,u),z],[...add(q,u),z+.006],[...add(p,u),z+.006]],pale);
    }
  }
  fissure([[-.024,3.175],[.037,3.122],[.021,3.087],[.09,3.058],[.116,2.998]],.364,.011);
  fissure([[.021,3.087],[.003,3.052],[.024,3.012]],.364,.006);
  for(const side of [-1,1]){
    for(let j=0;j<4;j++){
      const x=side*(1.02+jitter(.27));
      turf(x,1.546,.326,.048+.125*r(),.072,.029+.044*r());
    }
    for(let j=0;j<7;j++){
      const t=r()*.86+.103;
      if(side<0&&t<.67)continue;
      const [x,y]=arc(side,t,side<0?.408:.485);
      turf(x,y,.208+jitter(.135),.048+r()*.139,.128,.035+.081*r());
    }
  }
  for(const [x,y] of [[-1.376,2.666],[-1.035,2.91],[-.89,3.02],[-.63,3.17],[-.385,3.192],[.013,3.196],[1.296,2.334]])
    turf(x,y,.053,.192,.259,.068);

  // A lobed ivy leaf. Distinct veins, ridged midrib and a folded tip keep it
  // dimensional in glancing light. All shoots are part of the same ivy mesh.
  function leaf(origin,width,angle,back){
    const d=[sin(angle),-cos(angle),0],u=[cos(angle),sin(angle),0];
    const f=back?-1:1;
    const dark=[.028,.084,.012],light=[.226,.348,.037];
    const c=mul(mix(dark,light,pow(r(),1.65)),.8+.54*r());
    function pt(x,y,h){return add(origin,mul([d[0]*y+u[0]*x,d[1]*y+u[1]*x,f*(h+y*.36)],width));}
    const root=pt(0,0,0),centre=pt(0,.58,.176),tip=pt(jitter(.13),1.52,-.025);
    for(const sign of [-1,1]){
      const a=pt(sign*.58,-.095,.056),b=pt(sign*.486,.33,-.039);
      const p=pt(sign*.787,.72,-.11),q=pt(sign*.304,.774,.004);
      face(ivy,[root,a,b,centre],c,1,0,[.23,.74,.68,1.35]);
      face(ivy,[b,p,q,centre],c,1,0,[.69,.97,.81,1.39]);
      face(ivy,[centre,q,tip],c,1,0,[1.34,.89,1.09]);
    }
    if(width>.047){
      const vein=pt(-.043,.613,.188);
      face(ivy,[root,centre,vein],mul(c,1.74));
      face(ivy,[centre,tip,vein],mul(c,1.53));
    }
    leaves++;
  }
  function shoot(x,y,z,len,slope,back=false,size=1){
    const N=max(3,Math.ceil(len/.112)),phase=r()*tau,points=[],radii=[];
    for(let j=0;j<=N;j++){
      let t=j/N;
      const p=[x+slope*t+.031*sin(t*6.3+phase)+jitter(.008),y-t*len,z+(back?-1:1)*(.027*sin(phase+t*4.3)+jitter(.016))];
      points.push(p);radii.push((.012-.008*t)*size);
      for(let k=0;k<1+(r()<.29);k++){
        const w=size*(.039+r()*.049)*(1-.39*t);
        leaf(p,w,((j+k)%2?1:-1)*(.46+r()*.98),back);
      }
    }
    winding(ivy,points,radii,[.058,.041,.009],4);
  }
  for(const f of [-1,1]){
    for(const side of [-1,1]){
      for(let j=0;j<(side<0?(forest?4:3):2);j++){
        const t=.08+r()*.41,[x,y]=arc(side,t,.42);
        shoot(x,y,f*(.398+jitter(.024)),.32+pow(r(),2)*1.48,jitter(.27),f<0,.76+r()*.5);
      }
      for(let i=0;i<(forest?3:2);i++){
        let t=r()*.36+.58;
        if(side>0&&t>.81)continue;
        const [x,y]=arc(side,t,.453);
        shoot(x,y,f*.345,.182+pow(r(),1.83)*.734,side*(-.036+jitter(.081)),f<0,.91);
      }
    }
  }
  // Woody leaders rise from the footings, split and cling to the masonry.
  for(let j=0;j<3;j++){
    const p=[],w=[];
    for(let k=0;k<=18;k++){
      const t=k/18;
      p.push([-1.358+.72*t*t*t+.11*sin(t*10+j),3.024*t,.35+.044*sin(t*19+j*.58)]);
      w.push((.026-.021*t)*(.65+r()*.74));
    }
    winding(ivy,p,w,[.094,.061,.028],5);
    if(j%2===0)for(let k=3;k<18;k+=3)shoot(...p[k],.197+r()*.323,jitter(.074),false,.813);
  }

  function commit(dst,material,name,shadow){
    const geo=new Ce();
    geo.setAttribute('position',new Oe(new Float32Array(dst.p),3));
    geo.setAttribute('color',new Oe(new Float32Array(dst.c),3));
    if(dst.u.length)geo.setAttribute('uv',new Oe(new Float32Array(dst.u),2));
    geo.setIndex(dst.i);geo.computeVertexNormals();geo.computeBoundingSphere();
    const mesh=new Qe(geo,material);
    mesh.name=name;mesh.receiveShadow=true;mesh.castShadow=shadow;
    mesh.position.set(cx,baseY,cz);
    mesh.rotation.y=-.286;
    api.group.add(mesh);
  }
  commit(stone,new xs({...api.maps.stone,vertexColors:true,side:2,roughness:1}),'Chapel / weathered limestone',true);
  commit(moss,new xs({...api.maps.moss,vertexColors:true,side:2,roughness:1}),'Chapel / moss',false);
  commit(ivy,new xs({vertexColors:true,side:2,roughness:.78}),'Chapel / ivy',false);
  api.stats.ruin={blocks,leaves,triangles:(stone.i.length+moss.i.length+ivy.i.length)/3,draws:3};
}

