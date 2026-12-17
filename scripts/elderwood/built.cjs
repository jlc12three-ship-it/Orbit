// Original set dressing in a camera-aligned frame. All props in each material
// are combined at construction, including fittings and small brass work.
function built15(api){
  const {hypot,cos,sin,PI,abs,max}=Math,tau=PI*2;
  let seed=1524385;
  const r=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const mul=(c,k)=>c.map(x=>x*k),add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]);
  const cross=([x,y,z],[i,j,k])=>[y*k-z*j,z*i-x*k,x*j-y*i],norm=v=>mul(v,1/(hypot(...v)||1));
  const up=[0,1,0],right=[1,0,0];
  const data=()=>({p:[],c:[],u:[],i:[]});
  const wood=data(),metal=data(),solid=data(),fire=data(),stone=data(),gem=data();
  const iron=[.078,.067,.056],bronze=[.52,.28,.077],oak=[1.38,.96,.65],wax=[.88,.69,.39],red=[.43,.038,.022];
  let offset=[0,0,0],ca=1,sa=0;
  function place(x,z,angle){
    offset=[x,api.ground(x,z)-.018,z];ca=cos(angle);sa=sin(angle);
  }
  function face(d,ps,c,shade){
    const a=d.p.length/3;
    const normal=cross(sub(ps[1],ps[0]),sub(ps[2],ps[0]));
    const n=normal.map(abs),u=n[0]>max(n[1],n[2]),v=n[1]>max(n[0],n[2]);
    // Keep the grain lengthwise on each plank and barrel stave. Isolate
    // one strip of the siding scan so lap joints don't cross a carved edge.
    let grain,across,center,span;
    const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
    if(d===wood&&api.maps.wood){
      const p=sub(ps[1],ps[0]),q=sub(ps[ps.length-1],ps[0]);
      grain=norm(dot(p,p)>dot(q,q)?p:q);across=norm(cross(normal,grain));
      const vs=ps.map(p=>dot(across,p)),lo=Math.min(...vs),hi=max(...vs);
      center=(lo+hi)*.5;span=Math.min(.57,.122/(hi-lo||1));
    }
    for(let i=0;i<ps.length;i++){
      const [x,y,z]=ps[i];
      d.p.push(offset[0]+ca*x+sa*z,offset[1]+y,offset[2]+ca*z-sa*x);
      if(grain)d.u.push(dot(ps[i],grain)*.61+.151*(a%7),.159+.199*((a>>2)%4)+(dot(ps[i],across)-center)*span);
      else d.u.push((u?z:x)*1.36,(v?z:y)*1.36);
      d.c.push(...(shade?mul(c,shade[i]):c));
      if(i>1)d.i.push(a,a+i-1,a+i);
    }
  }
  function basis(a,b){
    const dir=norm(sub(b,a)),p=norm(cross(dir,abs(dir[1])>.98?right:up));
    return [p,cross(dir,p)];
  }
  // Turned objects along an arbitrary axis. Each profile row is [height,radius].
  function lathe(d,o,dir,profile,c,N=12,variation=.05){
    const [u,v]=basis(o,add(o,dir));
    const sides=Array.from({length:N},(_,i)=>add(mul(u,cos(i*tau/N)),mul(v,sin(i*tau/N))));
    let last;
    for(const [h,w] of profile){
      const p=add(o,mul(dir,h)),ring=sides.map(s=>add(p,mul(s,w)));
      if(last){
        for(let j=0;j<N;j++){
          const k=(j+1)%N;
          face(d,[last[j],last[k],ring[k],ring[j]],mul(c,1+(r()-.5)*variation));
        }
      }else face(d,ring.slice().reverse(),mul(c,.68));
      last=ring;
    }
    face(d,last,c);
  }
  const post=(d,a,b,w,c,N=8)=>lathe(d,a,norm(sub(b,a)),[[0,w],[hypot(...sub(b,a)),w]],c,N);
  function beam(d,a,b,w,h,c){
    const [u,v]=basis(a,b);
    const ends=[a,b].map(origin=>[[1,1],[-1,1],[-1,-1],[1,-1]].map(([s,t])=>add(origin,add(mul(u,w*.5*s),mul(v,h*.5*t)))));
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      face(d,[ends[0][i],ends[0][j],ends[1][j],ends[1][i]],mul(c,.92+.13*r()));
    }
    face(d,ends[0].reverse(),mul(c,.76));face(d,ends[1],mul(c,.9));
  }
  const plank=(x,y,z,w,h,t,c=oak)=>beam(wood,[x-w*.5,y,z],[x+w*.5,y,z],t,h,c);
  function barrel(x,y,z,s){
    const o=[x,y,z],profile=[[0,.29],[.1,.315],[.42,.35],[.74,.315],[.84,.29]];
    const scale=p=>p.map(([h,w])=>[h*s,w*s]);
    lathe(wood,o,up,scale(profile),oak,22,.42);
    for(let j=0;j<22;j++){
      const a=j*tau/22;
      const ps=profile.map(([h,w])=>add(o,mul([w*sin(a),h,-w*cos(a)],s)));
      for(let k=1;k<ps.length;k++)post(wood,ps[k-1],ps[k],.003*s,mul(oak,.18),4);
    }
    for(const [h,w] of [[.065,.314],[.208,.335],[.632,.335],[.775,.314]]){
      lathe(metal,o,up,scale([[h-.028,w-.004],[h-.022,w+.006],[h+.022,w+.006],[h+.028,w-.004]]),iron,22,.2);
      for(let j=0;j<6;j++){
        const a=j*tau/6,dir=[sin(a),0,cos(a)];
        lathe(metal,add(add(o,mul(dir,w*s)),[0,h*s,0]),dir,scale([[0,.012],[.012,.01]]),bronze,6);
      }
    }
    lathe(wood,o,up,scale([[.84,.29],[.86,.29],[.86,.264],[.844,.26]]),mul(oak,.79),22);
    for(let i=-2;i<=2;i++)plank(x,y+.846*s,z+i*.09*s,(.5-.036*i*i)*s,.01*s,.085*s,mul(oak,.8+.38*r()));
  }
  function box(x,y,z,w,h,t,closed){
    for(const s of [-1,1]){
      for(let i=0;i<3;i++){
        const v=y+(i+.5)*h/3;
        plank(x,v,z+t*s*.5,w,h*.3,.03,mul(oak,.84+r()*.39));
        beam(wood,[x+w*s*.5,v,z-t*.5],[x+w*s*.5,v,z+t*.5],.03,h*.3,mul(oak,.75));
      }
      for(const j of [-1,1]){
        const u=x+s*(w*.5-.05),v=z+j*(t*.5+.028);
        beam(wood,[u,y,v],[u,y+h,v],.045,.072,mul(oak,1.13));
        for(const f of [.14,.86])post(metal,[u,y+h*f,v],[u,y+h*f,v+.03*j],.009,iron);
      }
      if(closed)beam(wood,[x-w*.43,y+.03,z+(t*.5+.029)*s],[x+w*.43,y+h-.03,z+(t*.5+.029)*s],.034,.057,oak);
    }
    for(let i=0;i<5;i++)plank(x,y+(closed?h:h-.051),z+t*(i-2)/5,w,.028,t*.19,mul(oak,.94));
  }
  function flame(o,s){
    lathe(fire,o,norm([.13,1,.015]),[[0,.01],[.023,.018],[.045,.012],[.085,.001]].map(p=>mul(p,s)),[1,.7,.22],7);
  }
  function candle(x,y,z,h){
    const o=[x,y,z];
    lathe(metal,o,up,[[0,.073],[.01,.085],[.023,.07],[.04,.026],[.052,.032],[.068,.024],[.11,.016],[.118,.051],[.136,.056],[.139,.033]],bronze,16);
    lathe(solid,o,up,[[.13,.029],[h-.008,.03],[h,.028],[h-.005,.017]],wax,12);
    for(let i=0;i<7;i++){
      const a=tau*i/7;
      post(solid,[x+.029*cos(a),h+y-.01-.07*r(),z+.029*sin(a)],[x+.028*cos(a),h+y-.003,z+.028*sin(a)],.004,wax,5);
    }
    post(solid,[x,y+h-.01,z],[x,y+h+.014,z],.003,iron,5);
    flame([x,y+h+.012,z],1);
  }
  function lantern(x,y,z){
    for(const dy of [0,.284])lathe(metal,[x,y+dy,z],up,[[0,.128],[.02,.143],[.032,.121],[dy?.13:.05,dy?.027:.104]],iron,8);
    lathe(fire,[x,y,z],up,[[.045,.086],[.28,.093]],wax,8);
    for(let i=0;i<8;i++){
      const a=i*tau/8;
      post(metal,[x+.104*sin(a),y+.045,z+.104*cos(a)],[x+.12*sin(a),y+.3,z+.12*cos(a)],.01,bronze,5);
    }
    for(const h of [.078,.26])lathe(metal,[x,y+h,z],up,[[0,.113],[.012,.113]],iron,8);
  }
  function trestle(w,t,h){
    for(let i=0;i<6;i++)plank(0,h-.036,t*(i-2.5)/6,w,.072,t/6-.006,mul(oak,.84+r()*.46));
    for(const s of [-1,1]){
      const x=(w*.5-.2)*s;
      for(const j of [-1,1])beam(wood,[x,-.06,t*.41*j],[x,h-.05,t*.29*j],.097,.102,oak);
      beam(wood,[x,.24,-t*.41],[x,.24,t*.41],.13,.076,mul(oak,.72));
      plank(0,h-.137,s*t*.359,w-.25,.13,.059);
      for(const u of [-1,1])post(metal,[x*u,h-.12,s*t*.36],[x*u,h-.12,s*(t*.36+.038)],.016,iron,8);
    }
    plank(0,.292,0,w-.24,.082,.07,mul(oak,.81));
  }
  function mug(x,y,z,s){
    const o=[x,y,z];
    lathe(wood,o,up,[[0,.054],[.075,.064],[.143,.054],[.143,.046],[.136,.046]],oak,16,.56);
    for(const h of [.012,.129])lathe(metal,o,up,[[h-.009,.06],[h+.009,.06]],bronze,16);
    for(let i=0;i<9;i++){
      const point=k=>[x+s*(.054+.044*sin(k*PI/9)),y+.073+.047*cos(k*PI/9),z];
      post(metal,point(i),point(i+1),.009,bronze);
    }
    lathe(solid,o,up,[[.136,.046],[.142,.045]],wax,12);
  }
  if(api.name==='Tavern'){
    place(-2.33,-.77,.34);
    trestle(1.61,.84,.76);
    for(const [x,z,h] of [[-.25,.08,.42],[-.12,-.07,.29],[-.39,-.05,.24]])candle(x,.76,z,h);
    mug(.45,.76,.2,1);mug(.23,.76,-.19,-1);mug(-.59,.76,.21,-1);
    lathe(metal,[.07,.761,.18],up,[[0,.097],[.023,.14],[.027,.14],[.012,.11]],bronze,22);
    for(let i=0;i<3;i++)lathe(solid,[.07,.773+i*.024,.185],up,[[0,.062],[.026,.067],[.036,.056]],mul([.41,.16,.043],1+i*.18),12,.36);
    place(2.48,-.75,-.24);barrel(0,0,0,1.18);barrel(.7,0,-.37,1.04);
    lantern(-.07,1.004,.034);mug(.14,1.004,.103,1);box(-.42,0,.39,.61,.45,.4,true);
    candle(-.35,.464,.44,.29);candle(-.5,.464,.39,.21);
  }
  if(api.name==='Road'){
    place(2.17,-1.39,-.39);
    beam(wood,[.031,-.17,0],[0,2.434,0],.155,.15,oak);
    lathe(metal,[0,2.42,0],up,[[0,.128],[.025,.13],[.08,.096],[.165,.008]],iron,8);
    for(const h of [.18,.31,1.85,2.27])lathe(metal,[.02*(1-h/2.5),h,0],up,[[0,.122],[.052,.123]],iron,8);
    plank(-.22,2.23,0,1.03,.093,.12);
    beam(wood,[-.02,1.91,0],[-.39,2.2,0],.065,.06,mul(oak,.84));
    post(metal,[-.605,2.25,0],[-.605,2.053,0],.015,iron);
    lantern(-.605,1.65,0);
    for(const s of [-1,1]){
      const y=s===1?1.87:1.42;
      const strip=[[.0,-.112],[.81,-.112],[.97,0],[.81,.112],[0,.112]];
      const rings=[.075,.142].map(z=>strip.map(([x,v])=>[(x-.18)*s,y+v+.092*x*s,z]));
      face(wood,rings[0],oak);face(wood,rings[1],mul(oak,1.31));
      for(let i=0;i<5;i++){
        const j=(i+1)%5;face(wood,[rings[0][i],rings[1][i],rings[1][j],rings[0][j]],mul(oak,.76));
      }
      for(const f of [-1,1]){
        post(metal,[0,y+.056*f,.134],[0,y+.056*f,.155],.016,iron);
        beam(solid,[.22*s,y+.07*f+.032*s,.144],[.57*s,y+.07*f+.072*s,.144],.006,.012,wax);
        beam(solid,[.52*s,y+.047*f+.068*s,.144],[.63*s,y+.073*s,.144],.006,.018,wax);
      }
    }
    for(let i=0;i<10;i++)lathe(solid,[.015,.72+i*.023,0],up,[[0,.117],[.01,.124],[.022,.116]],mul([.45,.31,.164],.77+.37*r()),14);
    box(.48,0,.046,.65,.45,.51,true);
    place(-2.43,-.92,.3);
    barrel(-.14,0,-.3,1.13);
    box(.29,0,.32,.74,.49,.55,true);
    box(.31,.51,.34,.52,.34,.38,true);
    // An abandoned cart wheel, iron tyre and ash spokes on a turned hub.
    const axis=norm([.04,.27,1]),o=[-.42,.49,.53];
    const [u,v]=basis([0,0,0],axis);
    for(let j=0;j<12;j++){
      const dir=add(mul(u,cos(j*tau/12)),mul(v,sin(j*tau/12)));
      post(wood,o,add(o,mul(dir,.462)),.022,oak);
    }
    lathe(wood,o,axis,[[-.11,.065],[-.086,.088],[.086,.088],[.11,.065]],oak,16);
    lathe(metal,o,axis,[[.11,.066],[.137,.058],[.157,.02]],iron,12);
    for(let j=0;j<48;j++){
      const p=(i,w,h)=>add(add(o,mul(axis,h)),add(mul(u,w*cos(i*tau/48)),mul(v,w*sin(i*tau/48))));
      for(const [w,h,W,H,d,c] of [[.434,-.045,.434,.045,wood,oak],[.434,.045,.495,.045,wood,oak],[.495,-.045,.434,-.045,wood,oak],[.495,.045,.495,-.045,metal,iron]])
        face(d,[p(j,w,h),p(j+1,w,h),p(j+1,W,H),p(j,W,H)],mul(c,.81+.34*r()));
    }
  }
  if(api.name==='Town'){
    place(2.81,-1.29,-.31);
    trestle(2.18,.89,.67);
    for(const s of [-1,1]){
      const x=s*.995;
      beam(wood,[x,-.15,-.27],[x,2.52,-.27],.084,.079,oak);
      beam(wood,[x,1.48,-.27],[x,1.935,.378],.054,.065,oak);
      beam(wood,[x,2.435,-.91],[x,1.875,.62],.071,.07,oak);
      lathe(metal,[x,2.22,-.27],up,[[0,.075],[.043,.076]],bronze);
    }
    plank(0,1.905,.597,2.22,.088,.075);
    plank(0,2.463,-.912,2.21,.069,.078);
    // Alternating linen and madder-dyed canvas with a separate scalloped hem.
    for(let i=0;i<9;i++){
      const c=i%2?wax:red;
      function canopy(u,v,edge){
        const bend=sin(u*PI);
        return [-1.15+2.3*(i+u)/9,2.49-.557*v-.094*sin(v*PI)+.024*bend-(edge?.122+.086*bend:0),-.954+1.632*v+.024*bend-(edge?.012:0)];
      }
      for(let j=0;j<6;j++){
        const a=j/6,b=(j+1)/6;
        for(let k=0;k<7;k++)face(solid,[canopy(a,k/7),canopy(b,k/7),canopy(b,(k+1)/7),canopy(a,(k+1)/7)],c);
        face(solid,[canopy(a,1),canopy(b,1),canopy(b,1,true),canopy(a,1,true)],mul(c,.88));
      }
    }
    for(let i=0;i<3;i++){
      const x=.65*(i-1);
      box(x,.67,.122,.59,.185,.48,false);
      const c=[[.57,.038,.017],[.9,.276,.012],[.36,.48,.043]][i];
      for(let j=0;j<5;j++)for(let k=0;k<4;k++){
        const o=[x+(j-2)*.105,.851+r()*.012,(k-1.5)*.106+.115];
        lathe(solid,o,up,[[-.047,.028],[-.004,.057],[.029,.049],[.047,.019]],mul(c,.78+.41*r()),7,.13);
        post(wood,add(o,[0,.046,0]),add(o,[.01,.072,0]),.005,oak,4);
      }
    }
    place(-1.96,-.56,.2);
    box(-.35,0,.17,.68,.46,.46,true);
    barrel(.204,0,-.206,.88);
    barrel(-.62,0,-.52,1.17);
  }
  if(api.name==='Ruins'){
    ruin15(api);
    // The memorial opposite the chapel retains a fractured, fluted drum.
    const pale=[1.05,.994,.85],dark=[.47,.49,.388],stain=[.39,.54,.205];
    function remnant(x,z,angle,h,s){
      place(x,z,angle);
      const o=[0,0,0];
      for(const [y,t,w,c] of [[.03,.225,1.05,dark],[.185,.102,.95,pale],[.25,.064,.83,dark]]){
        beam(stone,[-w*.5*s,y,0],[w*.5*s,y,0],w*s,t,c);
      }
      lathe(stone,o,up,[[.276,.386*s],[.312,.42*s],[.35,.418*s],[.397,.362*s],[.417,.365*s],[.438,.371*s],[.456,.335*s]],pale,28,.2);
      const N=16*4;
      function ring(k,y,w,jag){
        const a=tau*(k%N)/N;
        const depth=[0,.018,.032,.018][k%4];
        return [cos(a)*(w-depth)*s,y+(jag||0),sin(a)*(w-depth)*s];
      }
      const fracture=Array.from({length:N},(_,i)=>.1*cos(tau*i/N)+.065*sin(3*tau*i/N)+.064*r());
      for(let j=0;j<N;j++){
        const k=(j+1)%N;
        const edge=i=>ring(i,h,.298,fracture[i]),lip=i=>ring(i,h+.027,.265,fracture[i]);
        const c=mul(pale,[.88,.69,.76,.91][j%4]);
        face(stone,[ring(j,.453,.344),edge(j),edge(k),ring(k,.453,.344)],c,[.66,1,.91,.58]);
        face(stone,[edge(j),lip(j),lip(k),edge(k)],mul(pale,.85+.36*r()));
        face(stone,[lip(j),[0,h-.04,0],lip(k)],mul(iGreen(j)?stain:dark,.74+.5*r()));
      }
      function iGreen(j){return sin(.4*j)+r()>.82}
      for(let i=0;i<17;i++){
        const a=tau*i/17;
        const v=[.49*cos(a)*s,.28,.47*sin(a)*s];
        lathe(stone,v,norm([r()-.5,.55,r()-.5]),[[-.092,.074],[0,.08],[.042,.029]],mul(stain,.43+.87*r()),6,.31);
      }
    }
    remnant(-2.72,-1.46,.43,1.91,1.02);
    remnant(-1.84,-.52,-.19,.786,.71);
    for(let k=0;k<16;k++){
      const p=[1.53*r()-.94,.034,.44+r()*.29];
      lathe(stone,p,norm([r()-.5,.8,r()-.5]),[[-.11,.092],[.037,.11],[.035+.125*r(),.074]],mul(dark,.66+r()),5,.31);
    }
  }
  if(api.name==='Cave'){
    // Quartz clusters with a colour-zoned prism, darker hexagonal root,
    // tiny secondary growths and offset terminations. Light comes from within.
    function crystal(o,axis,w,h,c){
      const dir=norm(axis),[u,v]=basis([0,0,0],dir),spin=r()*tau;
      const edge=(j,t,R)=>{
        const a=j*tau/6+spin;
        return add(add(o,mul(dir,h*t)),add(mul(u,w*R*cos(a)),mul(v,w*R*sin(a))));
      };
      const tip=add(add(o,mul(dir,h)),mul(v,w*(r()-.5)));
      const points=Array.from({length:6},(_,j)=>edge(j,.68+.155*r(),1));
      for(let j=0;j<6;j++){
        const k=(j+1)%6,col=mul(c,.67+.58*r());
        const base=(i,t)=>edge(i,t,t<.11?.89:1);
        face(gem,[base(j,0),base(k,0),base(k,.22),base(j,.22)],col,[.13,.14,.55,.52]);
        face(gem,[base(j,.22),base(k,.22),points[k],points[j]],col,[.51,.48,1.09,1]);
        face(gem,[points[j],points[k],tip],add(mul(col,1.14),[.093,.097,.101]),[.92,.85,1.65]);
        const split=(a,b,d)=>add(mul(a,d),mul(b,1-d));
        face(gem,[edge(j,.226,1.004),edge(j+.09,.226,1.006),split(points[k],points[j],.015),points[j]],mul(c,1.42),[.74,.73,1.16,1.18]);
      }
    }
    function cluster(x,z,size,angle){
      place(x,z,angle);
      const clr=[[.049,.455,.63],[.055,.293,.516],[.045,.48,.422],[.13,.18,.491]];
      for(let j=0;j<22;j++){
        const a=tau*j/22,s=size*(.095+r()*.133);
        const o=mul([cos(a)*.42,.025,sin(a)*.32],size);
        lathe(stone,o,norm([r()-.5,.8,r()-.5]),[[-.23,s*.7],[.025,s],[s*1.16,s*.64],[s*1.42,s*.21]],mul([.33,.441,.525],.54+.7*r()),7,.46);
      }
      crystal([0,-.082,0],[.13,1,-.07],.166*size,1.48*size,clr[0]);
      for(let j=0;j<32;j++){
        const a=tau*j*.381966,b=j<8?.21:.39,d=j<8?.31:.67;
        const p=mul([cos(a)*b,.04,sin(a)*b*.84],size);
        const axis=[cos(a)*d,.71+.4*r(),sin(a)*d];
        const h=size*(j<8?.65+.52*r():.17+.415*r());
        crystal(p,axis,h*(.113+.075*r()),h,clr[j%4]);
      }
    }
    cluster(2.48,-1.02,1.17,-.28);
    cluster(1.67,-.15,.44,-.5);
    cluster(-2.06,-.6,.83,.26);
    cluster(-3.52,-2.83,1.56,.37);
    cluster(-1.52,-2.12,.42,.72);
    cluster(1.41,-3.84,.67,.09);
  }
  const counts=api.stats.built={draws:0,triangles:0};
  function commit(d,label,options,shadow=true){
    if(!d.i.length)return;
    const g=new Ce();
    g.setAttribute('position',new Oe(new Float32Array(d.p),3));
    g.setAttribute('uv',new Oe(new Float32Array(d.u),2));
    g.setAttribute('color',new Oe(new Float32Array(d.c),3));
    g.setIndex(d.i);g.computeVertexNormals();g.computeBoundingSphere();
    const m=new Qe(g,new xs({side:2,vertexColors:true,...options}));
    m.name=api.name+' / '+label;
    m.receiveShadow=shadow;m.castShadow=shadow;
    api.group.add(m);counts.draws++;counts.triangles+=d.i.length/3;
  }
  // Map access starts a three-texture decode. Skip unused material families.
  if(stone.i.length){
    const rockMap=api.name==='Cave'&&api.maps.basalt||api.maps.stone;
    commit(stone,'Dressed stone',{...rockMap,roughness:.96});
  }
  if(wood.i.length)commit(wood,'Staved oak',{...(api.maps.wood||api.maps.bark),roughness:.87});
  commit(solid,'Market goods',{roughness:.81});
  commit(metal,'Antique brass and iron',{metalness:.53,roughness:.45});
  commit(fire,'Candle flame',{roughness:1,emissive:0xff7612,emissiveIntensity:1.65},false);
  commit(gem,'Zoned quartz',{roughness:.21,metalness:.16,emissive:0x043344,emissiveIntensity:.63});
}
