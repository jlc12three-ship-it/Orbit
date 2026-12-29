// Irregular slabs along the lost path. Chip the edges in geometry rather
// than painting the silhouette onto a plane.
function floor15(api){
  const {sin,cos,PI}=Math,rand=api.rand;
  const dead=api.name==='Dead',forest=api.name==='Forest';
  const p=[],col=[],uv=[],idx=[];
  function point(x,y,z,u,v,c){
    const i=p.length/3;
    p.push(x,y,z);uv.push(u,v);col.push(c[0],c[1],c[2]);return i;
  }
  function slab(x,z,w,d,angle,top){
    const n=7+Math.floor(rand()*4),dx=cos(angle),dz=sin(angle),u=rand(),v=rand();
    const base=api.ground(x,z),height=base+top,shade=(dead?.36:.48)+rand()*.41;
    const ax=(rand()-.5)*.16,az=(rand()-.5)*.13;
    const center=point(x,height,z,u,v,[shade,shade,shade*.87]);
    const start=p.length/3;
    const radius=Array.from({length:n},()=>.81+rand()*.25);
    const depths=[.006,.016,.039,top+.075];
    for(let k=0;k<4;k++)for(let j=0;j<n;j++){
      const a=PI*2*j/n,l=radius[j]*[.79,.955,1.,.87][k];
      const A=cos(a)*w*l,B=sin(a)*d*l,X=x+dx*A-dz*B,Z=z+dz*A+dx*B;
      let y=height+ax*A+az*B-depths[k]+(rand()-.5)*.009;
      if(k===3)y=Math.min(y,api.ground(X,Z)-.035);
      const algae=k>1?rand()*.58:rand()*.11,lum=shade*[1,1.04,.76,.44][k];
      point(X,y,Z,u+A*.54,v+B*.54+.18*(y-height),[lum*(1-algae),lum*(1-.47*algae),lum*(.91-algae)]);
    }
    for(let i=0;i<n;i++){
      let j=start+i,h=start+(i+1)%n;
      idx.push(center,h,j);
      for(let k=0;k<3;k++,j+=n,h+=n) idx.push(j,h,h+n,j,h+n,j+n);
    }
  }
  // A worn circle, with the largest gaps towards the viewer. The path only
  // runs all the way to the gate in Forest. Elsewhere it fades out sooner.
  let count=0;
  for(let i=0;i<19;i++){
    const a=i*Math.PI*2/19+.024*rand();
    if((i>=4&&i<=6)||i===11||i===16||(dead&&i%3===0))continue;
    const r=1.04+rand()*.085;
    slab(cos(a)*r,sin(a)*r,.126+rand()*.057,.076+rand()*.045,a+PI*.5,.024+rand()*.031);count++;
  }
  const rows=forest?13:dead?7:9;
  for(let i=0;i<rows;i++){
    const t=(i+.35)/rows;
    for(const side of [-1,1]){
      if(!forest&&rand()<.18+t*.34)continue;
      const off=side*(.16+rand()*.06);
      const x=1.2+(forest?2.65:2.13)*t+.54*off+.13*sin(t*PI*2);
      const z=-.38-2.05*t+.84*off+(rand()-.5)*.09;
      slab(x,z,.132+rand()*.065,.105+rand()*.056,-.64+(rand()-.5)*.52,.035+rand()*.03);count++;
    }
  }
  const g=new Ce();
  g.setAttribute('position',new Oe(new Float32Array(p),3));
  g.setAttribute('uv',new Oe(new Float32Array(uv),2));
  g.setAttribute('color',new Oe(new Float32Array(col),3));g.setIndex(idx);g.computeVertexNormals();
  const mesh=new Qe(g,new xs({...api.maps.stone,vertexColors:true,roughness:.97}));
  mesh.name='Weathered paving';mesh.receiveShadow=true;api.group.add(mesh);
  api.stats.flagstones=count;
}
function grove15(api){
  // A far bank of mixed, leaning stumps, reeds and dry grasses.
  const p=[],c=[],a=[],{sin,cos,PI}=Math,r=api.rand;
  const marsh=api.name==='Swamp',dead=api.name==='Dead';
  const reed=(x,z,h,w,ang)=>{
    const y=api.ground(x,z),u=cos(ang),v=sin(ang),b=p.length/3;
    const leaf=dead?[.40,.22,.08]:marsh?[.23,.36,.075]:[.40,.54,.10];
    const j=.72+r()*.55,bend=r()-.5;
    const segments=marsh?4:3;
    for(let i=0;i<=segments;i++){
      const t=i/segments,wide=w*(1.-t*.95);
      for(let k of [-1,1]){
        p.push(x+u*wide*k+v*bend*t*t*h,y-.02+h*t,z+v*wide*k-u*bend*t*t*h);
        let q=j*(.24+t*.82);
        c.push(q*leaf[0],q*leaf[1],q*leaf[2]);
      }
      const o=b+i*2;if(i)a.push(o-2,o-1,o+1,o-2,o+1,o);
    }
    if(r()<(marsh?.24:dead?.07:.13)){
      const k=p.length/3;
      for(let i=0;i<=4;i++){
        const t=i*.25;
        for(let side of [-1,1]){
          let f=(.2+Math.sin(t*PI))*(marsh?.018:.013)*side;
          p.push(x+u*f+v*bend*h*(1+t*.29),y-.02+h*(1+t*.24),z+v*f-u*bend*h*(1+t*.29));
          c.push(...(marsh?[.25,.10,.032]:dead?[.37,.24,.13]:[.58,.44,.18]));
        }
        const n=k+i*2;if(i)a.push(n-2,n-1,n+1,n-2,n+1,n);
      }
    }
  };
  // Place beds in drifts on the two banks. Keep the approach open in both
  // directions, and reserve the near edges for low blades and flowers.
  const banks=marsh?48:dead?28:36;
  for(let j=0;j<banks;j++){
    const x=(j%2?1:-1)*(1.98+r()*2.65),z=-4.1+r()*6.65;
    const scale=(.72+.43*r())*(marsh?1.31:dead?.64:.78)*(z>.4?.6:1);
    const blades=7+Math.floor(r()*6);
    for(let i=0;i<blades;i++)
      reed(x+(r()-.5)*.55,z+(r()-.5)*.62,(.24+r()*.39)*scale,.006+r()*.015,r()*PI*2);
  }
  if(dead){
    // Weather-bleached snags share the dry grass batch. The broken tops,
    // buttress roots and branch forks need no new texture or shader.
    function timber(path,sides,yaw,broken=false){
      const u=cos(yaw),v=sin(yaw),phase=r()*PI;
      for(let j=0;j<path.length;j++){
        const [x,y,z,w]=path[j],start=p.length/3;
        const lo=path[Math.max(0,j-1)],hi=path[Math.min(path.length-1,j+1)];
        const run=(hi[0]-lo[0])*u+(hi[2]-lo[2])*v,rise=hi[1]-lo[1];
        const len=Math.hypot(run,rise)||1;
        const split=broken&&j===path.length-1;
        for(let k=0;k<sides;k++){
          const t=phase+2*PI*k/sides;
          const lateral=w*cos(t),depth=w*sin(t);
          p.push(x-v*lateral+u*depth*rise/len,y-depth*run/len+(split?w*(r()-.46)*1.5:0),
                 z+u*lateral+v*depth*rise/len);
          const light=(.76+.28*cos(t*3)+.18*r())*(j===0?.58:split?1.65:1);
          c.push(.131*light,.104*light,.082*light);
          if(j){
            const m=start+k,n=start+(k+1)%sides;
            a.push(m-sides,n-sides,m,m,n-sides,n);
          }
        }
        if(split)for(let k=1;k<sides-1;k++)a.push(start,start+k,start+k+1);
      }
    }
    function snag(x,z,h,yaw,broken){
      const y=api.ground(x,z),lean=.04+.11*r();
      const trunk=[[-.04,0,.095],[.07,.008,.061],[.31,-.018,.047],[.49,.015,.04],
        [.69,.052,.03],[.82,.036,.024],[1,lean,broken?.019:.004]]
        .map(([t,d,w])=>[x+h*d*cos(yaw),y+h*t,z+h*d*sin(yaw),w*h]);
      timber(trunk,8,yaw,broken);
      for(let i=0;i<5;i++){
        const angle=yaw+i*2.4,u=cos(angle),v=sin(angle);
        const root=(d,lift,width)=>{
          const xx=x+h*d*u,zz=z+h*d*v;
          return [xx,api.ground(xx,zz)+h*lift,zz,h*width];
        };
        timber([root(0,.14,.042),root(.084,.025,.029),root(.19,-.031,.009)],5,angle);
        if(broken&&i===4)continue;
        const base=trunk[Math.min(i+2,5)];
        const size=h*(.2+r()*.19)*(1-i*.083);
        const arm=(d,lift,width)=>[base[0]+size*d*u,base[1]+size*lift,base[2]+size*d*v,size*width];
        const elbow=arm(.52,.35,.037),fork=arm(.69,.55,.023);
        timber([arm(0,0,.065),elbow,fork,arm(.94,.55+r()*.63,.005)],5,angle);
        timber([arm(.52,.35,.028),arm(.46,.72,.014),arm(.61,.92,.003)],4,angle);
        const turn=angle+1.11;
        timber([[fork[0],fork[1],fork[2],.018*size],
          [fork[0]+size*.33*cos(turn),fork[1]+size*.17,fork[2]+size*.33*sin(turn),.003*size]],3,turn);
      }
    }
    const trees=[[-3.71,-2.06,3.38,.53,false],[2.72,-1.18,1.96,2.28,true],
      [2.48,-5.8,2.71,1.6,false],[-7.02,-4.56,2.21,1.01,true],
      [-4.09,4.62,2.41,3.6,false],[4.51,4.37,2.98,.95,true]];
    for(const args of trees)snag(...args);
    api.stats.snags=trees.length;
  }
  const g=new Ce();g.setAttribute('position',new Oe(new Float32Array(p),3));
  g.setAttribute('color',new Oe(new Float32Array(c),3));
  g.setIndex(a);g.computeVertexNormals();
  const mesh=new Qe(g,new xs({vertexColors:true,roughness:.96,side:tn}));
  mesh.name=marsh?'Reed bed':dead?'Dried banks':'Barley stands';mesh.receiveShadow=true;
  api.group.add(mesh);api.stats.bankTriangles=a.length/3;
}
