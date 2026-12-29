// A single hand-shaped pollard oak. All coordinates are in clearing space.
// The paths describe the wood centreline and its local radius, in scene units.
function oak15(api) {
  const {sin,cos,hypot,min,max,pow}=Math, tau=2*Math.PI, rand=api.rand;
  const R=(lo,hi)=>lo+(hi-lo)*rand();
  const add=(a,b,t=1)=>[a[0]+b[0]*t,a[1]+b[1]*t,a[2]+b[2]*t];
  const mul=(a,t)=>[a[0]*t,a[1]*t,a[2]*t];
  const delta=(a,b)=>add(a,b,-1);
  const mix=(a,b,t)=>add(a,delta(b,a),t);
  const unit=a=>mul(a,1/max(.000001,hypot(...a)));
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const up=[0,1,0], wood={p:[],uv:[],c:[],i:[]}, leaves={p:[],c:[],i:[],w:[]};
  const marsh=api.name==='Swamp',fairy=api.name==='Fairy';
  const X=marsh?-4.48:-4.01,Z=fairy?-2.12:-1.88,Y=api.ground(X,Z);
  // Terrain changes should move the root collar while keeping the arch in frame.
  const at=(x,y,z,r)=>[X+x,y+Y*max(.12,1-y*.52),Z+z,r];
  let boughs=0,count=0;
  const seams=[];
  function spline(path,steps){
    const out=[];
    for(let j=0;j<path.length-1;j++){
      const a=path[max(0,j-1)],b=path[j],c=path[j+1],d=path[min(path.length-1,j+2)];
      for(let t=0;t<steps;t++){
        const u=t/steps;
        out.push(b.map((v,k)=>v+.5*u*(c[k]-a[k]+u*(2*a[k]-5*v+4*c[k]-d[k]+u*(-a[k]+3*v-3*c[k]+d[k])))));
      }
    }
    out.push(path[path.length-1]);return out;
  }
  // Parallel transported rings prevent UV rolls at elbows. Macro flutes continue
  // along the grain, with deep occlusion in the furrows between the buttresses.
  function limb(path,n=9,steps=2){
    boughs++;
    const points=steps===1?path:spline(path,steps),phase=R(0,tau);
    const span=max(.13,points[0][3]*tau/1.5),u0=R(0,1),v0=R(0,1);
    let side,arc=0;
    for(let j=0;j<points.length;j++){
      const p=points[j],prev=points[max(0,j-1)],t=unit(delta(points[min(points.length-1,j+1)],prev));
      arc+=hypot(...delta(p,prev));
      const across=unit(cross(t,side||(Math.abs(t[0])<.8?[1,0,0]:up)));
      side=unit(cross(across,t));
      const start=wood.p.length/3;
      if(n>=8)seams.push(start,start+n);
      for(let i=0;i<=n;i++){
        const a=i*tau/n,ang=a+phase+.14*sin(arc*1.4)+arc*.12;
        const ridge=n<8?0:.62*sin(5*ang+arc*.64)+.33*cos(9*ang+arc*1.32)+.27*sin(14*ang-arc*1.4);
        // Write directly into the batch. A full crown has thousands of
        // ring points and does not need temporary vectors for each one.
        const u=cos(a),v=sin(a),radius=p[3]*(1+ridge*.109);
        const ny=side[1]*u+across[1]*v;
        const x=p[0]+radius*(side[0]*u+across[0]*v),y=p[1]+radius*ny,z=p[2]+radius*(side[2]*u+across[2]*v);
        const moss=n<8?0:min(1,max(0,.18+ny+.43*cos(10*x+5*z+2*y)+.28*sin(13*y+x)-.16*arc));
        const gain=(.93+.32*ridge)*min(1,max(.29,.42+(y-Y)*2.5));
        wood.p.push(x,y,z);wood.uv.push(u0+span*i/n,v0+arc*.64);
        wood.c.push(gain*(1.17-.34*moss),gain*(1.02+.67*moss),gain*(.86-.29*moss));
        const k=start+i;
        if(j&&i<n)wood.i.push(k-n-1,k-n,k,k-n,k+1,k);
      }
    }
  }
  // Each crown spray has individually folded leaves in a spiral around the
  // living twig. Stiffer midribs lead into soft tips with a different wind phase.
  function blade(p,a,len,lift,tone){
    const u=cos(a),v=sin(a),roll=R(-.53,.53);
    const base=leaves.w.length,wide=(marsh?R(.16,.23):R(.24,.36))*len;
    function point(t,s,y,k){
      const l=t*len,w=s*wide;
      leaves.p.push(p[0]+u*l-v*w,p[1]+lift*l+roll*w+y*len,p[2]+v*l+u*w);
      leaves.c.push(tone[0]*k,tone[1]*k,tone[2]*k);leaves.w.push(l);
    }
    // Keep the fold and silhouette on high sprays with a four-face blade.
    // Low branches retain their rounded shoulders for close inspection.
    const high=p[1]>2.85||marsh,N=high?4:6;
    point(0,0,0,.31);
    if(high)point(.54,-1.12,.12,.94);
    else{point(.4,-.86,.12,.84);point(.65,-1,.12,1.1);}
    point(1,0,-.04,1.32);
    if(high)point(.57,1.07,.1,.92);
    else{point(.72,.94,.1,1.05);point(.36,.82,.09,.7);}
    point(.55,0,.18,.87);
    for(let i=0;i<N;i++)leaves.i.push(base+N,base+i,base+(i+1)%N);
    count++;
  }
  function spray(p,axis,size,tone){
    const tip=add(p,axis,size),mid=add(mix(p,tip,.5),up,.13*size);
    limb([[...p,.019*size],[...mid,.012*size],[...tip,.002*size]],3,1);
    const phase=R(0,tau),leafCount=marsh?6:7;
    for(let k=0;k<leafCount;k++){
      const u=(k+.5)/leafCount,base=u<.5?mix(p,mid,u*2):mix(mid,tip,2*u-1);
      blade(base,phase+2.4*k+R(-.26,.26),R(.119,.207),R(-.73,marsh?-.14:.41),mul(tone,R(.84,1.17)*(.7+.4*u)));
    }
  }
  function crown(p,yaw,reach,slope,fan=p[1]>2.85?4:5){
    const end=add(p,[cos(yaw),slope,sin(yaw)],reach);
    const knee=add(mix(p,end,.54),[.12,.095,.1],reach);
    limb([[...p,.057*reach],[...knee,.029*reach],[...end,.008*reach]],5,1);
    const gold=pow(rand(),2.6);
    const colour=marsh?mix([.06,.12,.054],[.2,.21,.063],gold)
      :fairy?mix([.065,.237,.118],[.43,.347,.089],gold)
      :mix([.112,.248,.038],[.46,.31,.064],gold);
    for(let i=0;i<fan;i++){
      const t=.15+.85*i/(fan-1);
      const base=t<.54?mix(p,knee,t/.54):mix(knee,end,(t-.54)/.46);
      const a=yaw+(i%2?-1:1)*R(.55,1.61)*(1.3-.61*t);
      const l=R(.21,.4),axis=[cos(a)+.19,R(-.72,.69),sin(a)];
      spray(base,axis,l,mul(colour,R(.73,1.25)));
    }
  }
  function fan(p,yaw,scale=1){
    const o=p.slice(0,3);
    for(let j=0;j<4;j++)crown(o,yaw+(j-1.5)*.82,scale*R(.36,.74),R(-.36,.63));
  }
  // The lower roots run over the actual sampled slope. Their tips disappear into
  // the earth so changing the landscape seed cannot leave floating rootlets.
  for(let k=0;k<10;k++){
    const a=k*tau/10+R(-.17,.17),r=R(.91,1.63);
    function foot(t,w,h,thick){
      const x=X+r*t*cos(a+w),z=Z+r*t*sin(a+w);
      return [x,api.ground(x,z)+h,z,thick];
    }
    const p=foot(.54,-.07,.035,.099);
    limb([at(.215*cos(a),R(.44,.84),.215*sin(a),.154),foot(.31,.08,.195,.185),p,
      foot(.79,.075,.011,.065),foot(.98,.11,-.035,.036),foot(1.13,.14,-.12,.006)],10,2);
    limb([p,foot(.64,-.2,.02,.054),foot(.86,-.32,-.02,.031),foot(.94,-.41,-.087,.007)],6,1);
  }
  function arm(path,n=14,steps=3){
    const pts=path.map(t=>at(...t));limb(pts,n,steps);return pts;
  }
  arm([[0,-.29,0,.675],[0,.04,0,.528],[-.025,.3,.015,.438],[-.058,.74,.036,.356],
    [.021,1.1,.01,.364],[.044,1.35,-.035,.386],[-.08,1.64,-.061,.305],
    [-.17,1.98,.012,.272],[-.145,2.41,.127,.247],[.04,2.83,.174,.204],
    [.13,3.37,.04,.157],[.01,3.93,.062,.119],[.32,4.34,.2,.062],[.64,4.83,.14,.012]],36,4);
  // The great, twice-forked lateral arm frames the sunlit gap.
  const arch=arm([[0,1.29,.01,.255],[.29,1.51,.025,.212],[.568,1.646,.106,.153],
    [.754,1.825,.095,.144],[1.083,1.897,.055,.11],[1.29,2.053,-.04,.091],
    [1.452,2.32,-.141,.071],[1.87,2.48,-.054,.053],[2.17,2.513,-.023,.029],
    [2.476,2.846,-.053,.009]],24,3);
  const tip=arm([[1.397,2.276,-.12,.066],[1.67,2.303,-.315,.056],
    [1.88,2.235,-.437,.034],[2.19,2.29,-.517,.018],[2.43,2.465,-.638,.004]],12,3);
  const low=arm([[.64,1.733,.07,.103],[.889,1.69,.185,.069],[1.13,1.703,.34,.052],
    [1.28,1.837,.515,.031],[1.467,1.825,.523,.007]],12,3);
  const upArm=arm([[1.045,1.897,.06,.079],[1.12,2.18,.205,.073],[1.031,2.461,.36,.044],
    [1.33,2.749,.57,.035],[1.63,2.864,.78,.016]],14,3);
  const fore=arm([[-.138,1.83,-.03,.173],[.01,2.109,.283,.136],[.052,2.12,.55,.113],
    [.362,2.365,.916,.096],[.865,2.45,1.27,.059],[1.25,2.684,1.48,.027],[1.37,3.001,1.55,.011]]);
  const rear=arm([[-.02,1.46,-.01,.188],[.071,1.822,-.381,.174],[.29,1.919,-.73,.128],
    [.33,2.251,-1.119,.099],[.795,2.73,-1.39,.068],[1.11,2.81,-1.47,.018]]);
  const side=arm([[-.085,1.62,-.09,.16],[-.426,1.76,-.175,.146],[-.702,2.09,-.104,.126],
    [-1.13,2.367,-.05,.081],[-1.4,2.752,.23,.047],[-1.55,3.45,.41,.016]]);
  // Minor forked spurs emerge from the knuckles along the heavier branches.
  fan(low[4],-.73,.66);fan(arch[8],.31,.68);fan(arch[9],.8,.79);
  crown(tip[4].slice(0,3),-.12,.41,.51);crown(tip[3].slice(0,3),-1.33,.39,.47);
  fan(upArm[2],-.01);fan(upArm[4],1.04);fan(fore[4],.35);fan(fore[5],1.24);
  fan(rear[3],-.68);fan(rear[5],.54);fan(side[4],1.25);
  for(let i=0;i<8;i++){
    const a=i*2.39996,d=R(.87,1.51),h=2.57+i*.215;
    const branch=arm([[.043,h,.136,.103],[.42*cos(a),h+.29,.43*sin(a),.082],
      [.75*d*cos(a),h+.36,.75*d*sin(a),.041],[d*cos(a+.14),h+.73,d*sin(a+.14),.013]],9,2);
    fan(branch[3],a);
  }
  // The wetland oak carries small curtains of grey-green moss. Roots
  // attach to the lower branches, with a shared wind weight on both edges.
  let tassels=0;
  if(marsh){
    for(const [branch,start] of [[arch,3],[fore,3],[side,2]]){
      for(let j=start;j<branch.length-1;j++){
        const point=mix(branch[j],branch[j+1],R(.14,.86));
        const length=R(.28,.85),angle=R(0,tau);
        for(let i=0;i<5;i++){
          const a=angle+i*2.4,L=length*R(.67,1.19),w=R(.011,.027);
          for(let k=0;k<=6;k++){
            const t=k/6,dx=.08*sin(a+4*t)*t,dz=.067*cos(a-6*t)*t;
            const span=w*(1-.94*t),s=leaves.w.length;
            const c=mix([.044,.078,.032],[.32,.34,.185],t);
            for(const edge of [-1,1]){
              leaves.p.push(point[0]+dx+edge*span*cos(a),point[1]-L*t,point[2]+dz+edge*span*sin(a));
              leaves.c.push(...c);leaves.w.push(L*t*t*.43);
            }
            if(k)leaves.i.push(s-2,s-1,s,s-1,s+1,s);
          }
          tassels++;
        }
      }
    }
  }
  function batch(data,mat,name){
    const geo=new Ce(),attr=(key,arr,n)=>geo.setAttribute(key,new Oe(new Float32Array(arr),n));
    attr('position',data.p,3);attr('color',data.c,3);
    if(data.uv)attr('uv',data.uv,2);
    if(data.w)attr('flutter15',data.w,1);
    geo.setIndex(data.i);geo.computeVertexNormals();
    if(data===wood){
      const normal=geo.attributes.normal;
      for(let j=0;j<seams.length;j+=2){
        const a=seams[j],b=seams[j+1],v=unit([normal.getX(a)+normal.getX(b),normal.getY(a)+normal.getY(b),normal.getZ(a)+normal.getZ(b)]);
        normal.setXYZ(a,...v);normal.setXYZ(b,...v);
      }
    }
    geo.computeBoundingSphere();
    const mesh=new Qe(geo,mat);mesh.name=name;mesh.receiveShadow=mesh.castShadow=true;
    api.group.add(mesh);
  }
  const bark=new xs({...api.maps.bark,vertexColors:true,roughness:.99,side:tn});
  bark.normalScale.set(1.56,1.56);
  // A little warm ground bounce keeps the bark relief legible in backlight.
  bark.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*vec3(.125,.106,.083);');
  };
  batch(wood,bark,'Old oak - trunk, roots and branchwork');
  const canopy=new xs({vertexColors:true,side:tn,roughness:.86});
  canopy.onBeforeCompile=s=>{
    s.uniforms.oakTime15=timeUniform24;s.uniforms.oakWind15=windUniform24;
    s.vertexShader='attribute float flutter15;uniform float oakTime15,oakWind15;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ntransformed.x+=oakWind15*.14*flutter15*sin(oakTime15*2.1+position.x*4.6+position.z*3.1);');
    s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>',
      '#include <normal_fragment_maps>\nnormal = normalize(mix(normal,mat3(viewMatrix)*vec3(0.,1.,0.),.64));');
  };
  batch(leaves,canopy,'Old oak - folded leaf sprays');
  Object.assign(api.stats,{oakLeaves:count,oakTassels:tassels,oakBranches:boughs,oakTriangles:(wood.i.length+leaves.i.length)/3});
}
