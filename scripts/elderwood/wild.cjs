// Small, terrain-conforming formations for the five exposed environments.
// Keep the dominant silhouettes to the sides and leave the central dais open.
function wild15(api){
  const {name,rand,ground}=api;
  const ice=name==='Ice',lava=name==='Lava',burnt=name==='Burnt',waste=name==='Wastes',dune=name==='Sahara';
  if(!ice&&!lava&&!burnt&&!waste&&!dune)return;
  const {sin,cos,hypot,abs,floor,min,max,pow}=Math,tau=2*Math.PI;
  const R=(a,b)=>a+(b-a)*rand(),mul=(v,k)=>[v[0]*k,v[1]*k,v[2]*k];
  const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
  const mix=(a,b,k)=>add(a,add(b,a,-1),k);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=v=>mul(v,1/max(.00001,hypot(...v)));
  const data=()=>({p:[],uv:[],c:[],i:[]}),bed=data(),accent=data(),scrub=data();
  let rocks=0,spires=0,plants=0,draws=0;
  function pt(buf,p,c,u=0,v=0){
    const i=buf.p.length/3;buf.p.push(...p);buf.uv.push(u,v);buf.c.push(...c);return i;
  }
  function strip(buf,a,b,c,d){buf.i.push(a,b,c,c,b,d);}
  // Faceted struts. These make both the branching thorns and the glowing
  // hairline fissures. Their cross section tapers along each individual path.
  function sliver(buf,a,b,r,r1,c,c1,n=4){
    const t=unit(add(b,a,-1));
    const x=unit(cross(t,abs(t[1])>.95?[1,0,0]:[0,1,0])),z=cross(t,x);
    const start=buf.p.length/3;
    for(let j=0;j<n;j++){
      const angle=tau*j/n,d=add(mul(x,cos(angle)),z,sin(angle));
      pt(buf,add(a,d,r),c,j/n,0);pt(buf,add(b,d,r1),c1,j/n,1);
      const l=start+2*j,m=start+2*((j+1)%n);
      strip(buf,l,m,l+1,m+1);
    }
  }
  const lavaAsh=[.21,.17,.156],limestone=[1.42,1.15,.81],redrock=[1.56,.89,.49];
  const baseTone=lava?lavaAsh:ice?[.41,.74,.99]:burnt?[.36,.32,.31]:waste?limestone:redrock;
  // Ring profiles hold relative elevation, radius and ambient exposure.
  const rockProfile=[[-.49,.76,.24],[.05,1,.62],[.68,.84,.91],[1,.56,1.2]];
  // A broken ice shelf has a sloping fracture face rather than a field
  // of identical pointed crystals. Shorter shards brace the main slab.
  const frostProfile=[[-.32,.78,.23],[.12,1,.61],[.42,.96,.72],[.45,.97,.92],
    [.56,.91,.79],[.84,.82,1.04],[.96,.71,1.27],[1,.57,1.43]];
  const basaltProfile=[[-.41,.88,.17],[.11,.98,.36],[.63,.92,.64],[.81,.83,.85],[.98,.8,1],[1,.62,1.46]];
  const charProfile=[[-.18,1.63,.28],[.03,1.41,.47],[.19,1,.71],[.57,.86,.51],
    [.78,.76,.7],[1,.66,1.34],[.97,.46,.57],[.82,.12,.21]];
  // Eroded, undercut ledges with an upwind overhang.
  const boulderProfile=dune?[[-.38,.8,.49],[.07,1,.7],[.21,.96,.79],[.39,.82,.81],[.54,.86,.91],[.58,.87,.97],[.69,.78,.84],[.85,.73,.95],[1,.41,1.25]]:[[-.29,.68,.43],[.03,.96,.66],[.19,.88,.76],
    [.25,1,.95],[.3,1.02,1],[.34,.89,.72],[.57,.73,.84],[.61,.79,1.03],
    [.66,.71,.86],[.78,.74,.64],[.83,.98,.97],[.92,.95,1.17],[1,.72,1.28]];
  function pillar(x,y,z,r,h,profile,colour,n,leanX=0,leanZ=0,shape=1){
    const phase=rand()*tau,slope=R(-.24,.24),rot=R(0,tau);
    const frost=profile===frostProfile,char=profile===charProfile,wall=profile===boulderProfile;
    const lengths=[],factors=[],lips=[],rimX=[],rimZ=[],axis=[];
    const ca=cos(rot),sa=sin(rot);
    const edge=t=>wall?Math.sign(t)*pow(abs(t),.65):t;
    for(let i=0;i<n;i++){
      lengths.push(frost?R(.96,1.04):R(.82,1.15));factors.push(R(.82,1.18));
      lips.push((char?R(-.26,.18):R(-.052,.052)));
      const angle=phase+tau*i/n,a=edge(cos(angle)),b=edge(sin(angle));
      axis.push(a);rimX.push(a*ca-shape*b*sa);rimZ.push(a*sa+shape*b*ca);
    }
    const ring=[];
    for(let j=0;j<profile.length;j++){
      const [u,w,k]=profile[j],row=[];
      for(let i=0;i<=n;i++){
        const l=i%n,a=axis[l];
        const width=r*w*lengths[l]*(frost?1:R(.955,1.045));
        const px=width*rimX[l],pz=width*rimZ[l];
        const rim=char?lips[l]*max(0,(u-.68)/.32):lips[l]*w;
        // Copy the first position exactly at the UV seam, including its
        // random erosion. Re-rolling its width used to leave a narrow split.
        const cut=frost?a*.165*max(0,(u-.56)/.44):0;
        const q=i===n?row[0]:[x+u*leanX+px,y+(u+rim+cut)*h+width*a*slope,z+u*leanZ+pz];
        row.push(q);
        const tint=mul(colour,factors[l]*k);
        const tone=frost?mix(tint,[.8,1.24,1.6],pow(max(0,u),5)*.67):tint;
        const p=pt(bed,q,tone,i/n*max(.32,r*5),u*h);
        if(j&&i)strip(bed,p-n-2,p-1,p-n-1,p);
      }
      ring.push(row);
    }
    const top=ring[ring.length-1],mid=top.slice(0,n).reduce((v,p)=>add(v,p,1/n),[0,0,0]);
    const cap=mul(colour,profile.at(-1)[2]);
    const center=pt(bed,mid,cap,mid[0],mid[2]);
    for(let i=0;i<n;i++){
      pt(bed,top[i],cap,top[i][0],top[i][2]);
      bed.i.push(center,center+1+(i+1)%n,center+1+i);
    }
    // Crack traces follow the actual triangle edges, including the bark splits.
    if(char||profile===basaltProfile){
      const c=[.79,.091,.008],hot=[1,.32,.031],end=[.29,.024,.003];
      for(let l=0;l<(char?2:r>.24?2:1);l++){
        let a=floor(rand()*n),s=floor(R(1,3)),d=ring[s][a];
        const r0=min(.021,r*R(.027,.069)),stop=min(profile.length-1,s+floor(R(2,5)));
        for(let j=s;j<stop;j++){
          const advance=rand()<.53;
          if(advance)a=(a+n-1)%n;
          const q=ring[j+1][a],k=(j-s)/(stop-s);
          sliver(accent,d,q,r0*(1-k),r0*max(.11,1-k-.27),k===0?hot:c,j===stop-1?end:c,5);
          if(rand()<.36)sliver(accent,q,ring[j+1][(a+1)%n],r0*.55,.001,c,end);
          d=q;
        }
      }
    }
  }
  function debris(x,z,r,h){
    if(hypot(x,z)<1.35+1.7*r)return;
    pillar(x,ground(x,z)-.013,z,r,h,rockProfile,mul(baseTone,R(.62,1.25)),r>.16?7:5,r*R(-.26,.26),0,R(.56,1.3));
    rocks++;
  }
  function scatter(x,z,w,count){
    for(let i=0;i<count;i++){
      const a=rand()*tau,d=R(.24,1.74)*w,r=w*(.045+.25*pow(rand(),2.35));
      debris(x+cos(a)*d,z+sin(a)*d,r,r*R(.49,1.53));
    }
  }
  // Loose hexagonal jointing for volcanic columns, radial growth for ice.
  function cluster(x,z,size,h){
    const n=ice?5:size<.7?4:7;
    for(let k=0;k<n;k++){
      const a=k*2.39996+R(-.17,.17),dist=Math.sqrt(k/n);
      const r=size*(ice?R(.26,.44):R(.28,.46))*(1-.39*dist);
      const length=h*(1-.8*dist)*R(.73,1.21)*(lava?.83:1);
      const dx=cos(a),dz=sin(a),X=x+dx*dist*size,Z=z+dz*dist*size;
      const tilt=length*(ice?.42*dist:.093);
      const tone=ice?mix([.17,.44,.63],[.55,.78,.95],rand()):mul(lavaAsh,R(.85,1.71));
      pillar(X,ground(X,Z)-r*.2,Z,r,length,ice?frostProfile:basaltProfile,tone,6,
        dx*tilt+(ice?.14:-.065)*length,dz*tilt,ice?R(.56,.89):1);
      spires++;
    }
    scatter(x,z,size,ice?5:7);
  }
  function mesa(x,z,size,h){
    // One wind-cut cap and a low shoulder at the nearer banks. Distant
    // clusters retain the stepped profile without repeating a wall of stacks.
    const near=size<1,n=near?2:waste?4:3;
    for(let i=0;i<n;i++){
      const t=i/n,a=2.4*i+.29,X=x+cos(a)*size*t*1.24,Z=z+sin(a)*size*t*.79;
      const r=size*R(.49,.74)*(1-.48*t),len=h*(1-(near?1.21:.73)*t)*R(.84,1.16);
      pillar(X,ground(X,Z)-.15*r,Z,r,len,boulderProfile,mul(baseTone,R(.79,1.19)),near?11:8,
        len*(dune?.24:.14),len*.06,R(.68,1.4));spires++;
    }
    scatter(x,z,size,dune?5:7);
  }
  function thorn(x,z,h){
    if(hypot(x,z)<1.35+1.36*h)return;
    plants++;
    const dry=burnt?[.082,.04,.019]:[.35,.178,.059],light=burnt?[.19,.1,.055]:[.64,.44,.213];
    function branch(a,b,r,depth){
      const dir=unit(add(b,a,-1)),len=hypot(...add(b,a,-1));
      const mid=add(mix(a,b,.49),[R(-.16,.16),R(-.06,.09),R(-.16,.16)],len);
      sliver(scrub,a,mid,r,r*.76,dry,dry);
      sliver(scrub,mid,b,r*.76,r*.29,dry,light);
      if(!depth)return;
      for(let i=0;i<2;i++){
        const p=i===0?mid:b,yaw=R(0,tau),axis=add(dir,[cos(yaw),R(-.6,.93),sin(yaw)],.91);
        branch(p,add(p,axis,len*R(.37,.55)),r*.55,depth-1);
      }
    }
    const center=[x,ground(x,z)-.034,z];
    for(let i=0;i<3;i++){
      const a=i*2.4;
      branch(center,add(center,[cos(a)+.36,R(.45,1.14),sin(a)],h*R(.36,.72)),.042*h,i===2?1:2);
    }
  }
  function stump(x,z,h){
    const y=ground(x,z),r=h*R(.134,.243),u=R(-.31,.24),v=R(-.17,.15);
    pillar(x,y,z,r,h,charProfile,[.36,.33,.34],13,u*h,v*h);
    for(let k=0;k<5;k++){
      const a=2.4*k,t=R(.2,.67),dx=cos(a),dz=sin(a),l=R(.34,.82);
      const p=[x+t*u*h,y+t*h,z+t*v*h],q=add(p,[dx,R(.1,.92),dz],l*h*.46);
      const e=add(q,[dx+.22,R(-.44,1.12),dz+.25],l*h*.34);
      sliver(scrub,p,q,r*.32,r*.21,[.03,.019,.014],[.045,.029,.013],7);
      sliver(scrub,q,e,r*.21,r*.046,[.045,.029,.013],[.17,.088,.039],6);
      const root=[x+dx*r*2.7,0,z+dz*r*2.7];root[1]=ground(root[0],root[2])-.05;
      sliver(scrub,[x,y+r,z],root,r*.74,r*.19,[.018,.012,.012],[.05,.036,.021],6);
    }
    spires++;
    for(let i=0;i<6;i++){
      const a=R(0,tau),d=R(1,4)*r,X=x+cos(a)*d,Z=z+sin(a)*d;
      const p=[X,ground(X,Z)+.011,Z];
      sliver(accent,p,add(p,[R(-.1,.1),.005,R(-.085,.084)]),R(.005,.017),.002,[1,.29,.015],[.32,.03,.002]);
    }
  }
  // The edge groups differ in height and distance. Short talus piles
  // belong at their feet, leaving the open centre and front approach clean.
  if(ice||lava){
    const banks=ice?
      [[-3.51,-1.84,1.06,1.48],[-2.8,-1.11,.39,.39],[3.26,-2.43,.74,.82],
       [-5.24,-5.41,1.36,1.82],[4.38,3.7,.96,1.62],[-3.74,5.37,1.18,1.49]]:
      [[-3.32,-2.28,.96,1.48],[3.09,-1.14,.54,.54],[3.66,-1.74,.69,1.08],
       [4.93,-4.67,1.2,1.78],[-5.37,-5.1,1.32,2.21],[-4.22,4.67,1.17,1.58],[4.63,3.89,1.26,1.31]];
    for(const row of banks)cluster(...row);
  }else if(burnt){
    for(const row of [[-3.14,-1.58,1.23],[2.96,-.92,.61],[3.21,-1.19,.24],
      [-4.28,-3.84,1.87],[4.38,3.76,1.4],[-4.56,4.17,1.2]])stump(...row);
  }else{
    const banks=dune?
      [[-3.69,-2.1,.98,.87],[3.29,-.85,.58,.3],[-5.4,-5.51,1.62,1.39],
       [5.84,-3.98,1.83,1.57],[5.18,4.17,1.51,.83],[-4.37,4.99,1.78,1.21]]:
      [[-3.48,-2.02,.94,1.11],[3.19,-1.22,.62,.61],[-5.82,-4.15,1.61,2.68],
       [4.65,-4.18,1.53,2.54],[5.82,2.62,1.48,1.75],[-4.62,4.83,1.87,2.2]];
    for(const row of banks)mesa(...row);
  }
  if(!ice&&!lava){
    for(const row of [[2.43,-.47,.31],[-2.73,-1.08,.34]])thorn(...row);
    for(let i=0;i<(dune?4:6);i++){
      const a=i*2.4,d=i%2?R(3.1,4.48):R(5.49,7.15);thorn(cos(a)*d,sin(a)*d,R(.2,.47));
    }
  }
  for(const [x,z,scale] of [[-2.56,-.62,.34],[2.55,-.76,.39],[2.64,.62,.21]])
    scatter(x,z,scale,dune?3:4);
  function finish(b,label,material,shadow=true){
    if(!b.i.length)return;
    const g=new Ce();
    g.setAttribute('position',new Oe(new Float32Array(b.p),3));
    g.setAttribute('color',new Oe(new Float32Array(b.c),3));
    g.setAttribute('uv',new Oe(new Float32Array(b.uv),2));
    g.setIndex(b.i);g.computeVertexNormals();g.computeBoundingSphere();
    const m=new Qe(g,material);m.name=label;m.castShadow=shadow;m.receiveShadow=shadow;
    api.group.add(m);draws++;
  }
  const map=ice?null:burnt?api.maps.bark:api.name==='Lava'?api.maps.basalt:api.name==='Wastes'?api.maps.red:api.maps.sand;
  const geology=new xs({...(ice?{}:map),vertexColors:true,side:tn,flatShading:true,
    roughness:ice?.23:lava?.74:.95,metalness:ice?.1:0});
  geology.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 strata15;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nstrata15=position;');
    const bands=ice?
      'float lines=vHeight+.11*strata15.z+.12*strata15.x;float frost=pow(.5+.5*sin(lines*97.+.69*sin(lines*31.)),19.); diffuseColor.rgb+=vec3(.068,.093,.11)*frost;':
      'float ridge=.5+.5*sin(vHeight*152.+.84*sin(vHeight*38.)); diffuseColor.rgb*=.88+.19*ridge+.068*sin(vHeight*61.);';
    s.fragmentShader='varying vec3 strata15;\n'+s.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\nfloat vHeight=strata15.y+.021*sin(strata15.x*4.7+strata15.z*3.4);\n'+bands);
    if(ice)s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\nfloat edge15=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),2.5);totalEmissiveRadiance+=diffuseColor.rgb*(.128+.41*edge15)*vec3(.63,.94,1.);');
  };
  finish(bed,ice?'Glacier splinters':lava?'Basalt joints':burnt?'Fire scarred stumps':'Eroded scarps',geology);
  if(accent.i.length){
    const glow=new xs({vertexColors:true,side:tn,roughness:1});
    glow.onBeforeCompile=s=>{
      s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*1.86;');
    };
    finish(accent,'Hot fissures',glow,false);
  }
  if(scrub.i.length)finish(scrub,'Wind bent thorns',new xs({vertexColors:true,roughness:1,side:tn,flatShading:true}));
  Object.assign(api.stats,{wildFormations:spires,wildStones:rocks,wildShrubs:plants,wildDraws:draws,wildTriangles:(bed.i.length+accent.i.length+scrub.i.length)/3});
}
