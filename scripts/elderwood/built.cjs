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
  const iron=[.078,.067,.056],bronze=[.52,.28,.077],oak=[1.38,.96,.65],wax=[.88,.69,.39],red=[.285,.043,.027];
  let offset=[0,0,0],ca=1,sa=0;
  function place(x,z,angle){
    offset=[x,api.ground(x,z)-.018,z];ca=cos(angle);sa=sin(angle);
  }
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  function face(d,ps,c,shade){
    const a=d.p.length/3;
    // Only stone and oak sample maps. Skip UV projection, allocation and
    // upload for metal, glaze, fire and quartz.
    let u,v;
    // Keep the grain lengthwise on each plank and barrel stave. Isolate
    // one strip of the siding scan so lap joints don't cross a carved edge.
    let grain,across,center,span;
    if(d===wood){
      const p=sub(ps[1],ps[0]),q=sub(ps[ps.length-1],ps[0]);
      grain=norm(dot(p,p)>dot(q,q)?p:q);across=norm(cross(cross(p,q),grain));
      const vs=ps.map(p=>dot(across,p)),lo=Math.min(...vs),hi=max(...vs);
      center=(lo+hi)*.5;span=Math.min(.57,.122/(hi-lo||1));
    }else if(d===stone){
      const n=cross(sub(ps[1],ps[0]),sub(ps[2],ps[0])).map(abs);
      u=n[0]>max(n[1],n[2]);v=n[1]>max(n[0],n[2]);
    }
    for(let i=0;i<ps.length;i++){
      const [x,y,z]=ps[i];
      d.p.push(offset[0]+ca*x+sa*z,offset[1]+y,offset[2]+ca*z-sa*x);
      if(grain)d.u.push(dot(ps[i],grain)*.61+.151*(a%7),.159+.199*((a>>2)%4)+(dot(ps[i],across)-center)*span);
      else if(d===stone)d.u.push((u?z:x)*1.36,(v?z:y)*1.36);
      const k=shade?shade[i]:1;
      d.c.push(c[0]*k,c[1]*k,c[2]*k);
      if(i>1)d.i.push(a,a+i-1,a+i);
    }
  }
  function basis(a,b){
    const dir=norm(sub(b,a)),p=norm(cross(dir,abs(dir[1])>.98?right:up));
    return [p,cross(dir,p)];
  }
  // Turned objects along an arbitrary axis. Each profile row is [height,radius].
  // Suppress hidden end faces where a fitting meets the wood. A hoop
  // needs only its outer profile, never two disks through the whole cask.
  function lathe(d,o,dir,profile,c,N=12,variation=.05,base=true,cap=true){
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
      }else if(base)face(d,ring.slice().reverse(),mul(c,.68));
      last=ring;
    }
    if(cap)face(d,last,c);
  }
  const post=(d,a,b,w,c,N=8,base=true,cap=true)=>lathe(d,a,norm(sub(b,a)),[[0,w],[hypot(...sub(b,a)),w]],c,N,.05,base,cap);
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
    // One continuous grain and one narrow inset seam per stave. No tiny
    // cylinders along every edge of the cask.
    const N=18;
    for(let j=0;j<N;j++){
      const plankColour=mul(oak,.81+.38*r());
      const edge=(k,a)=>add(o,mul([profile[k][1]*sin(a),profile[k][0],profile[k][1]*cos(a)],s));
      const a=tau*j/N,b=tau*(j+.967)/N,d=tau*(j+1)/N;
      for(let k=1;k<profile.length;k++){
        face(wood,[edge(k-1,a),edge(k-1,b),edge(k,b),edge(k,a)],plankColour);
        face(wood,[edge(k-1,b),edge(k-1,d),edge(k,d),edge(k,b)],mul(oak,.24));
      }
    }
    for(const [h,w] of [[.065,.314],[.208,.335],[.632,.335],[.775,.314]]){
      lathe(metal,o,up,scale([[h-.028,w-.017],[h-.022,w+.008],[h+.022,w+.008],[h+.028,w-.017]]),iron,N,.2,false,false);
      for(let j=0;j<4;j++){
        const a=j*tau/4,dir=[sin(a),0,cos(a)];
        lathe(metal,add(add(o,mul(dir,w*s)),[0,h*s,0]),dir,scale([[0,.012],[.014,.01]]),bronze,5,.05,false);
      }
    }
    lathe(wood,o,up,scale([[.84,.29],[.86,.29],[.86,.264],[.844,.26]]),mul(oak,.79),N,.05,false);
    for(let i=-2;i<=2;i++)plank(x,y+.846*s,z+i*.09*s,(.5-.036*i*i)*s,.01*s,.085*s,mul(oak,.8+.38*r()));
  }
  // Thrown ceramics with a rolled lip, a dark recessed opening and a pair
  // of bent handles. Paint bands directly on the vessel, sharing one mesh.
  function pitcher(x,y,z,s,c){
    const profile=[[0,.118],[.044,.126],[.142,.174],[.34,.208],[.367,.208],
      [.421,.197],[.442,.19],[.536,.106],[.641,.088],[.661,.108],[.687,.106],
      [.687,.079],[.614,.076]];
    const point=(a,k)=>[x+s*profile[k][1]*cos(a),y+s*profile[k][0],z+s*profile[k][1]*sin(a)];
    const N=16;
    for(let j=0;j<N;j++){
      const a=j*tau/N,b=(j+1)*tau/N;
      for(let k=1;k<profile.length;k++){
        const colour=(k===4||k===6||k===10)?wax:k===12?mul(c,.24):c;
        face(solid,[point(a,k-1),point(a,k),point(b,k),point(b,k-1)],colour);
      }
      face(solid,[point(a,12),[x,y+.56*s,z],point(b,12)],mul(c,.09));
    }
    for(const side of [-1,1]){
      // Share the section between adjacent bends so the glazed handle
      // remains sealed at its outer edge.
      const path=[[.081,.609],[.151,.637],[.211,.632],[.254,.601],
        [.272,.55],[.264,.499],[.229,.459],[.175,.431]];
      let previous;
      for(let i=0;i<path.length;i++){
        const [u,v]=path[i],a=path[max(0,i-1)],b=path[Math.min(path.length-1,i+1)];
        const du=b[0]-a[0],dv=b[1]-a[1],scale=.021/hypot(du,dv);
        const ring=Array.from({length:6},(_,j)=>{
          const angle=j*tau/6,d=cos(angle)*scale;
          return [x+side*(u-d*dv)*s,y+(v+d*du)*s,z+.021*s*sin(angle)];
        });
        if(previous)for(let j=0;j<6;j++){
          const k=(j+1)%6;
          face(solid,[previous[j],previous[k],ring[k],ring[j]],c);
        }
        previous=ring;
      }
    }
  }
  function box(x,y,z,w,h,t,closed){
    for(const s of [-1,1]){
      const rows=closed?3:1;
      for(let i=0;i<rows;i++){
        const v=y+(i+.5)*h/rows;
        plank(x,v,z+t*s*.5,w,h*.9/rows,.03,mul(oak,.84+r()*.39));
        beam(wood,[x+w*s*.5,v,z-t*.5],[x+w*s*.5,v,z+t*.5],.03,h*.9/rows,mul(oak,.75));
      }
      for(const j of [-1,1]){
        const u=x+s*(w*.5-.05),v=z+j*(t*.5+.028);
        beam(wood,[u,y,v],[u,y+h,v],.045,.072,mul(oak,1.13));
        for(const f of closed?[.14,.86]:[.5])post(metal,[u,y+h*f,v],[u,y+h*f,v+.03*j],.009,iron,6,false);
      }
      if(closed)beam(wood,[x-w*.43,y+.03,z+(t*.5+.029)*s],[x+w*.43,y+h-.03,z+(t*.5+.029)*s],.034,.057,oak);
    }
    if(closed)for(let i=0;i<5;i++)plank(x,y+h,z+t*(i-2)/5,w,.028,t*.19,mul(oak,.94));
    else plank(x,y+h-.051,z,w,.028,t-.01,mul(oak,.77));
  }
  function flame(o,s){
    lathe(fire,o,norm([.13,1,.015]),[[0,.01],[.023,.018],[.045,.012],[.085,.001]].map(p=>mul(p,s)),[1,.7,.22],7);
  }
  function candle(x,y,z,h){
    const o=[x,y,z];
    lathe(metal,o,up,[[0,.073],[.01,.085],[.023,.07],[.04,.026],[.052,.032],[.068,.024],[.11,.016],[.118,.051],[.136,.056],[.139,.033]],bronze,10);
    lathe(solid,o,up,[[.13,.029],[h-.008,.03],[h,.028],[h-.005,.017]],wax,12);
    for(let i=0;i<4;i++){
      const a=tau*i/4;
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
      post(metal,[x+.104*sin(a),y+.04,z+.104*cos(a)],[x+.12*sin(a),y+.3,z+.12*cos(a)],.01,bronze,5,false,false);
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
      for(const u of [-1,1])post(metal,[x*u,h-.12,s*t*.36],[x*u,h-.12,s*(t*.36+.038)],.016,iron,6,false);
    }
    plank(0,.292,0,w-.24,.082,.07,mul(oak,.81));
  }
  function mug(x,y,z,s){
    const o=[x,y,z];
    lathe(wood,o,up,[[0,.054],[.075,.064],[.143,.054],[.143,.046],[.136,.046]],oak,16,.56);
    for(const h of [.012,.129])lathe(metal,o,up,[[h-.009,.06],[h+.009,.06]],bronze,12);
    for(let i=0;i<6;i++){
      const point=k=>[x+s*(.054+.044*sin(k*PI/6)),y+.073+.047*cos(k*PI/6),z];
      post(metal,point(i),point(i+1),.009,bronze,5);
    }
    lathe(solid,o,up,[[.136,.046],[.142,.045]],wax,12);
  }
  if(api.name==='Tavern'){
    place(-2.47,-.87,.24);
    trestle(1.54,.76,.76);
    // A single folded runner links the two place settings. Follow the
    // edge of the trestle so the fabric reads from either side.
    const cloth=x=>[[x,.483,-.41],[x,.751,-.393],[x,.766,-.378],
      [x,.766,.378],[x,.751,.393],[x,.417+.014*cos(18*x),.41+.018*sin(35*x)]];
    const stripes=[-.26,-.228,-.214,.214,.228,.26];
    for(let i=1;i<stripes.length;i++){
      const a=cloth(stripes[i-1]),b=cloth(stripes[i]);
      for(let k=1;k<a.length;k++)face(solid,[a[k-1],a[k],b[k],b[k-1]],i%2?red:wax);
    }
    candle(-.13,.767,-.119,.435);
    pitcher(.099,.767,.078,.54,[.123,.238,.193]);
    mug(.48,.76,.17,1);mug(-.48,.76,-.071,-1);
    place(2.49,-.85,-.32);
    barrel(0,0,0,1.13);
    lantern(0,.972,0);
    // Bung, brass tap and small cross handle on the front of the cask.
    post(wood,[0,.377,.359],[0,.377,.426],.073,mul(oak,.8),12);
    post(metal,[0,.377,.425],[0,.377,.543],.032,bronze,10);
    post(metal,[0,.379,.53],[0,.313,.53],.022,bronze);
    post(metal,[0,.401,.476],[0,.452,.476],.017,bronze);
    post(metal,[-.048,.452,.476],[.048,.452,.476],.014,bronze);
  }
  if(api.name==='Road'){
    place(2.43,-1.54,-.31);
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
      // Painted trail markers distinguish the two destinations at a glance.
      const mark=(u,v)=>[u*s,y+v+.092*(u+.18)*s,.145];
      face(solid,[mark(.155,-.09),mark(.616,-.09),mark(.742,0),mark(.616,.09),mark(.155,.09)],
        s>0?[.042,.113,.088]:red);
      const emblem=(...points)=>face(solid,points.map(([u,v])=>[...mark(u,v).slice(0,2),.148]),wax);
      if(s>0){
        for(const u of [.257,.393]){
          emblem([u-.082,-.044],[u,.074],[u+.082,-.044]);
          emblem([u-.012,-.069],[u+.012,-.069],[u+.012,-.038],[u-.012,-.038]);
        }
      }else{
        emblem([.207,-.009],[.324,.071],[.446,-.009]);
        for(const u of [.259,.39])emblem([u-.027,-.067],[u+.027,-.067],[u+.027,-.006],[u-.027,-.006]);
      }
      for(const f of [-1,1]){
        post(metal,[0,y+.056*f,.134],[0,y+.056*f,.155],.016,iron);
        emblem([.528,.061*f],[.58,.061*f],[.674,0],[.62,0]);
      }
    }
    for(let i=0;i<4;i++)lathe(solid,[.015,.72+i*.025,0],up,[[0,.117],[.012,.124],[.024,.116]],mul([.45,.31,.164],.77+.37*r()),12);
    place(-2.51,-1.1,.33);
    box(.05,0,-.042,.91,.59,.604,true);
    // An abandoned cart wheel, iron tyre and ash spokes on a turned hub.
    const axis=norm([.04,.27,1]),o=[-.22,.49,.397];
    const [u,v]=basis([0,0,0],axis);
    for(let j=0;j<12;j++){
      const dir=add(mul(u,cos(j*tau/12)),mul(v,sin(j*tau/12)));
      post(wood,o,add(o,mul(dir,.462)),.022,oak,6,false,false);
    }
    lathe(wood,o,axis,[[-.11,.065],[-.086,.088],[.086,.088],[.11,.065]],oak,16);
    lathe(metal,o,axis,[[.11,.066],[.137,.058],[.157,.02]],iron,12);
    for(let j=0;j<32;j++){
      const p=(i,w,h)=>add(add(o,mul(axis,h)),add(mul(u,w*cos(i*tau/32)),mul(v,w*sin(i*tau/32))));
      for(const [w,h,W,H,d,c] of [[.434,-.045,.434,.045,wood,oak],[.434,.045,.495,.045,wood,oak],[.495,-.045,.434,-.045,wood,oak],[.495,.045,.495,-.045,metal,iron]])
        face(d,[p(j,w,h),p(j+1,w,h),p(j+1,W,H),p(j,W,H)],mul(c,.81+.34*r()));
    }
  }
  if(api.name==='Town'){
    place(2.865,-1.27,-.22);
    trestle(2.18,.89,.67);
    for(const s of [-1,1]){
      const x=s*.995;
      beam(wood,[x,-.15,-.27],[x,2.099,-.27],.084,.079,oak);
      beam(wood,[x,1.48,-.27],[x,1.903,.329],.054,.065,oak);
      // The canvas droops between the crossbars. Bow the support down
      // with it so the beam never pokes through the roof.
      beam(wood,[x,2.416,-.91],[x,2.073,-.27],.071,.07,oak);
      beam(wood,[x,2.073,-.27],[x,1.851,.62],.071,.07,oak);
      lathe(metal,[x,1.991,-.27],up,[[0,.075],[.043,.076]],bronze);
    }
    plank(0,1.892,.597,2.22,.088,.075);
    plank(0,2.413,-.912,2.21,.069,.078);
    // Alternating linen and madder-dyed canvas with a separate scalloped hem.
    for(let i=0;i<5;i++){
      const c=i%2?red:mul(wax,.79);
      function canopy(u,v,edge){
        const bend=sin(u*PI);
        return [-1.15+2.3*(i+u)/5,2.49-.557*v-.094*sin(v*PI)+.024*bend-(edge?.122+.086*bend:0),-.954+1.632*v+.024*bend-(edge?.012:0)];
      }
      for(let j=0;j<6;j++){
        const a=j/6,b=(j+1)/6;
        for(let k=0;k<5;k++)face(solid,[canopy(a,k/5),canopy(b,k/5),canopy(b,(k+1)/5),canopy(a,(k+1)/5)],c);
        face(solid,[canopy(a,1),canopy(b,1),canopy(b,1,true),canopy(a,1,true)],mul(c,.88));
      }
    }
    // Apples and pears sit in low trays. Stagger and tilt the fruit instead
    // of repeating a grid of identical oranges under the canopy.
    for(const pear of [false,true]){
      const x=pear?.236:-.53;
      box(x,.67,.07,.696,.124,.521,false);
      const c=pear?[.37,.416,.079]:[.53,.061,.023];
      const shape=pear?[[-.06,.034],[-.017,.074],[.026,.068],[.081,.031],[.114,.024]]:
        [[-.06,.029],[-.009,.072],[.046,.061],[.067,.027]];
      for(let k=0;k<3;k++)for(let j=0;j<4-k%2;j++){
        const o=[x+(j-1.5+.5*(k%2))*.152,.816,.07+(k-1)*.149];
        const dir=norm([.38*r()-.19,1,.33*r()-.165]);
        lathe(solid,o,dir,shape,mul(c,.71+.45*r()),7,.13);
        const stem=add(o,mul(dir,shape.at(-1)[0]));
        post(solid,stem,add(stem,[.011,.028,0]),.005,iron,4,false);
        if((j+k)%3===1){
          const leaf=[[0,.014,0],[.025,.029,.019],[.068,.027,.006],[.029,.035,-.025]];
          face(solid,leaf.map(point=>add(stem,point)),[.047,.178,.038]);
        }
      }
    }
    pitcher(.823,.67,.093,.644,[.135,.234,.213]);
    place(-2.48,-.89,.33);
    pitcher(-.212,0,-.08,1.28,[.425,.141,.055]);
    pitcher(.236,0,.144,.867,[.158,.28,.216]);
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
      const N=12*4;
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
      // A patch of lichen on the shaded corner of the footing.
      for(let i=0;i<7;i++){
        const a=.69+i*.135;
        const v=[.425*cos(a)*s,.246,.411*sin(a)*s];
        lathe(stone,v,norm([r()-.5,.55,r()-.5]),[[-.092,.074],[0,.08],[.042,.029]],mul(stain,.43+.87*r()),6,.31);
      }
    }
    remnant(-2.72,-1.46,.43,1.91,1.02);
    // The fallen upper drum has the same flutes as the surviving shaft.
    place(-2.347,-.562,-.117);
    const edge=(j,x)=>{
      const a=tau*j/48,w=.237-[0,.011,.023,.011][j%4];
      return [x,.199+cos(a)*w,sin(a)*w];
    };
    const fracture=Array.from({length:48},(_,i)=>.386+.049*cos(i*.3927)+.064*r());
    for(let j=0;j<48;j++){
      const k=(j+1)%48;
      const a=edge(j,fracture[j]),b=edge(k,fracture[k]);
      face(stone,[edge(j,-.343),edge(k,-.343),b,a],mul(pale,[.84,.69,.72,.82][j%4]));
      face(stone,[a,b,[.342,.199,0]],mul(dark,.73+r()*.46));
    }
    lathe(stone,[0,.199,0],right,[[-.44,.244],[-.416,.276],[-.39,.272],[-.377,.248],[-.337,.242]],pale,24,.17);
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
    function cluster(x,z,size,angle,count,tint){
      place(x,z,angle);
      const clr=[[.059,.334,.481],[.05,.22,.396],[.051,.369,.345]];
      for(let j=0;j<7;j++){
        const a=tau*j/7,s=size*(.153+r()*.115);
        const o=mul([cos(a)*.42,.025,sin(a)*.32],size);
        lathe(stone,o,norm([r()-.5,.8,r()-.5]),[[-.23,s*.7],[.025,s],[s*1.16,s*.64],[s*1.42,s*.21]],mul([.33,.441,.525],.54+.7*r()),7,.46,false);
      }
      const lean=tint===0?.24:-.192;
      crystal([0,-.082,0],[lean,1,-.07],.19*size,1.48*size,clr[tint]);
      for(let j=0;j<count;j++){
        const a=tau*j*.381966,b=j<4?.214:.391,d=j<4?.342:.71;
        const p=mul([cos(a)*b,-.041,sin(a)*b*.84],size);
        const axis=[cos(a)*d+lean,.71+.4*r(),sin(a)*d];
        const h=size*(j<4?.62+.51*r():.283+.341*r());
        crystal(p,axis,h*(.14+.068*r()),h,j%4?clr[tint]:clr[1]);
      }
    }
    cluster(2.53,-1.43,1.11,-.28,10,0);
    cluster(-2.45,-.65,.57,.26,5,2);
    cluster(-3.92,-3.12,1.36,.37,8,1);
  }
  const counts=api.stats.built={draws:0,triangles:0};
  function commit(d,label,options,shadow=true){
    if(!d.i.length)return;
    const g=new Ce();
    g.setAttribute('position',new Oe(new Float32Array(d.p),3));
    if(d.u.length)g.setAttribute('uv',new Oe(new Float32Array(d.u),2));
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
  const candlelight=api.name==='Tavern'?{emissive:0x421e10,emissiveIntensity:.26}:{};
  if(wood.i.length)commit(wood,'Staved oak',{...(api.maps.wood||api.maps.bark),roughness:.87,...candlelight});
  commit(solid,'Market goods',{roughness:.81,...candlelight});
  commit(metal,'Antique brass and iron',{metalness:.53,roughness:.45});
  commit(fire,'Candle flame',{roughness:1,emissive:0xff7612,emissiveIntensity:1.65},false);
  commit(gem,'Zoned quartz',{roughness:.27,metalness:.12,emissive:0x074153,emissiveIntensity:.77});
}
