// Irregular slabs along the lost path. Chip the edges in geometry rather
// than painting the silhouette onto a plane.
function floor15(api){
  const {sin,cos,PI}=Math,rand=api.rand;
  const p=[],col=[],uv=[],idx=[];
  function point(x,y,z,u,v,c){
    const i=p.length/3;
    p.push(x,y,z);uv.push(u,v);col.push(c[0],c[1],c[2]);return i;
  }
  function slab(x,z,w,d,angle,top){
    const n=7+Math.floor(rand()*4),dx=cos(angle),dz=sin(angle),u=rand(),v=rand();
    const base=api.ground(x,z),height=base+top,shade=.49+rand()*.55;
    const ax=(rand()-.5)*.16,az=(rand()-.5)*.13;
    const center=point(x,height,z,u,v,[shade,shade,shade*.87]);
    const start=p.length/3;
    const radius=Array.from({length:n},()=>.81+rand()*.25);
    for(let k=0;k<4;k++)for(let j=0;j<n;j++){
      const a=PI*2*j/n,l=radius[j]*[.79,.955,1.,.87][k];
      const A=cos(a)*w*l,B=sin(a)*d*l,X=x+dx*A-dz*B,Z=z+dz*A+dx*B;
      const y=height+ax*A+az*B-[.006,.016,.039,top+.075][k]+(rand()-.5)*.009;
      const algae=k>1?rand()*.58:rand()*.11,lum=shade*[1,1.04,.76,.44][k];
      point(X,y,Z,u+A*.54,v+B*.54+.18*(y-height),[lum*(1-algae),lum*(1-.47*algae),lum*(.91-algae)]);
    }
    for(let i=0;i<n;i++){
      let j=start+i,h=start+(i+1)%n;
      idx.push(center,h,j);
      for(let k=0;k<3;k++,j+=n,h+=n) idx.push(j,h,h+n,j,h+n,j+n);
    }
  }
  let count=0;
  for(let i=0;i<19;i++){
    const a=i*Math.PI*2/19+.024*rand();
    if(i===5||i===11||i===16)continue;
    const r=.88+rand()*.09;
    slab(Math.cos(a)*r,Math.sin(a)*r,.13+rand()*.065,.083+rand()*.045,a+Math.PI*.5,.031+rand()*.043);count++;
  }
  for(let i=0;i<52;i++){
    const t=(i+rand())/52,x=1.08+2.75*t+(rand()-.5)*1.03,z=-.27-2.1*t+(rand()-.5)*.84;
    if(Math.hypot(x,z)<1.1)continue;
    slab(x,z,.12+rand()*.14,.085+rand()*.086,rand()*.7,.026+rand()*.075);count++;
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
  const p=[],c=[],a=[],uv=[],{sin,cos,PI}=Math,r=api.rand;
  const marsh=api.name==='Swamp',dead=api.name==='Dead';
  const reed=(x,z,h,w,ang)=>{
    const y=api.ground(x,z),u=cos(ang),v=sin(ang),b=p.length/3;
    const leaf=dead?[.40,.22,.08]:marsh?[.23,.36,.075]:[.40,.54,.10];
    const j=.72+r()*.55,bend=r()-.5;
    for(let i=0;i<=5;i++){
      const t=i/5,wide=w*(1.-t*.95);
      for(let k of [-1,1]){
        p.push(x+u*wide*k+v*bend*t*t*h,y-.02+h*t,z+v*wide*k-u*bend*t*t*h);
        uv.push(k<0?0:1,t);
        let q=j*(.24+t*.82);
        c.push(q*leaf[0],q*leaf[1],q*leaf[2]);
      }
      const o=b+i*2;if(i)a.push(o-2,o-1,o+1,o-2,o+1,o);
    }
    if(r()<.35){
      const k=p.length/3;
      for(let i=0;i<=4;i++){
        const t=i*.25;
        for(let side of [-1,1]){
          let f=(.2+Math.sin(t*PI))*(marsh?.018:.013)*side;
          p.push(x+u*f+v*bend*h*(1+t*.29),y-.02+h*(1+t*.24),z+v*f-u*bend*h*(1+t*.29));
          uv.push(side>0?1:0,t);
          c.push(...(marsh?[.25,.10,.032]:[.83,.51,.19]));
        }
        const n=k+i*2;if(i)a.push(n-2,n-1,n+1,n-2,n+1,n);
      }
    }
  };
  for(let j=0;j<72;j++){
    const theta=r()*PI*2,rr=1.55+3.1*r(),x=rr*cos(theta),z=rr*sin(theta);
    if(Math.abs(x)<1.22&&z>0)continue;
    for(let i=0;i<13;i++)reed(x+(r()-.5)*.52,z+(r()-.5)*.55,(.24+r()*.39)*(marsh?1.42:.83),.006+r()*.021,r()*PI*2);
  }
  const g=new Ce();g.setAttribute('position',new Oe(new Float32Array(p),3));
  g.setAttribute('uv',new Oe(new Float32Array(uv),2));g.setAttribute('color',new Oe(new Float32Array(c),3));
  g.setIndex(a);g.computeVertexNormals();
  const mesh=new Qe(g,new xs({vertexColors:true,roughness:.96,side:tn}));
  mesh.name=marsh?'Reed bed':dead?'Dried banks':'Barley stands';mesh.receiveShadow=true;
  api.group.add(mesh);api.stats.bankTriangles=a.length/3;
}
