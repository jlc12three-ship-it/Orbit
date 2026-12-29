// All props are in the clearing's local frame. Build each material once,
// retaining a per-colony pivot so nearby foliage can yield to the camera.
function elements15(api){
  const {name,rand,stats}=api;
  const reef=name==='Reef',kelp=name==='Kelp',deep=name==='Abyss';
  const sea=reef||kelp||deep, sunset=name==='Sunset', isles=name==='Isles';
  if(!sea&&!sunset&&!isles&&name!=='Sky')return;
  const {sin,cos,max,min,hypot,pow,PI}=Math,TAU=2*PI;
  const R=(a,b)=>a+(b-a)*rand(), up=[0,1,0];
  const mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
  const plus=(a,b,k=1)=>[a[0]+k*b[0],a[1]+k*b[1],a[2]+k*b[2]];
  const mix=(a,b,k)=>plus(mul(a,1-k),b,k);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const norm=a=>mul(a,1/max(.00001,hypot(...a)));
  const radial=(a,r,y=0)=>[r*cos(a),y,r*sin(a)];
  const batch=()=>({p:[],c:[],u:[],i:[],anchor:[],motion:[]});
  const main=batch(),stone=batch(),detail=batch();
  let pivot=[0,0,0], draws=0,triangles=0;
  function vertex(g,p,c,lit=0,wave=0,u,v){
    const i=g.p.length/3;
    g.p.push(p[0],p[1],p[2]);g.c.push(c[0],c[1],c[2]);if(isles&&g===detail)g.c.push(lit);
    g.anchor.push(pivot[0],pivot[1],pivot[2]);
    if(sea&&g===stone)g.u.push(u,v);
    g.motion.push(lit,wave);return i;
  }
  function quad(g,a,b,c,d){g.i.push(a,b,d,b,c,d)}
  function join(g,s,n,width=n){
    for(let j=0;j<n;j++){
      const a=s+j,b=s+(j+1)%width;
      quad(g,a-width,a,b,b-width);
    }
  }
  // Each stem follows its centreline. A transported local frame avoids the
  // pinched joints of a string of cylinders and keeps the tips softly rounded.
  function stem(g,path,n,c,tip=c,shine=0,sway=0){
    let side;
    for(let i=0;i<path.length;i++){
      const t=i/(path.length-1),p=path[i];
      const axis=norm(plus(path[min(i+1,path.length-1)],path[max(i-1,0)],-1));
      const v=norm(cross(side||(Math.abs(axis[0])<.83?[1,0,0]:up),axis));
      side=norm(cross(axis,v));
      const s=g.p.length/3,colour=mix(c,tip,t*t);
      for(let j=0;j<n;j++){
        const a=j*TAU/n,q=plus(plus(p,side,p[3]*cos(a)),v,p[3]*sin(a));
        vertex(g,q,colour,shine*t*t*t,sway*t*t);
      }
      if(i)join(g,s,n);
      if(i===0||i===path.length-1)for(let k=1;k<n-1;k++)
        g.i.push(s,s+k+(i?1:0),s+k+(i?0:1));
    }
  }
  function outcrop(p,r,h,colour,n=11){
    const ridges=Array.from({length:n},()=>R(.69,1.16));
    const rings=[[-.62,.65,.33],[-.27,1,.53],[.3,.94,.72],[.67,.55,.95],[.78,.11,1]];
    rings.forEach(([y,radius,gain],i)=>{
      const s=stone.p.length/3;
      for(let j=0;j<n;j++){
        const a=TAU*j/n,q=plus(p,radial(a,r*radius*ridges[j],h*(y+R(-.07,.07))));
        vertex(stone,q,mul(colour,gain*ridges[j]),0,0,q[0]*.85+q[2]*.3,q[1]+q[2]*.8);
      }
      if(i)join(stone,s,n);
      if(i===rings.length-1)for(let k=1;k<n-1;k++)stone.i.push(s,s+k+1,s+k);
    });
  }
  // Gorgonians grow on a shallow, undulating plane. Secondary shoots follow
  // their parent's direction before turning upward and splitting again.
  function fan(p,size,yaw,colour,tip){
    const along=radial(yaw,1), across=radial(yaw+PI*.5,1);
    const at=(x,y,z,r)=>[...plus(plus(plus(p,along,size*x),up,y*size),across,size*(z+.055*sin(4*x+2*y))),r*size];
    stem(main,[at(0,-.04,0,.082),at(.025,.09,0,.064),at(0,.23,0,.045),at(.04,.37,0,.02)],7,mul(colour,.34),colour);
    for(let i=-4;i<=4;i++){
      const t=i/4,bend=t*R(.52,.73),height=(1-.43*t*t)*R(.78,1.01),phase=R(0,TAU);
      const point=(u,r)=>at(bend*pow(u,.81)+.026*sin(phase+9*u)*u,.15+height*u,.075*sin(phase+6*u)*u,r);
      const curve=Array.from({length:8},(_,j)=>point(j/7,.037-.025*j/7));
      stem(main,curve,5,mul(colour,.66),mix(colour,tip,.58),.32);
      for(let k=3;k<8;k++){
        const a=curve[k],sign=k%2?-1:1,reach=R(.052,.118)*size;
        const b=plus(plus(a,along,reach*(sign*.63+t*.26)),up,reach*.68);
        const c=plus(plus(b,along,reach*.34*sign),up,reach*R(.55,1.25));
        b[2]+=R(-.018,.018)*size;
        stem(main,[[...a.slice(0,3),.016*size],[...b,.012*size],[...c,.013*size]],4,colour,tip,.49,.009);
        if(k===4||k===7){
          const d=plus(plus(b,along,reach*-.47*sign),up,reach*.8);
          stem(main,[[...b,.011*size],[...d,.007*size]],4,colour,tip,.26,.009);
        }
      }
    }
    stats.seaFans=(stats.seaFans||0)+1;
  }
  // Pleated blades have a raised centre vein and two independently curling edges.
  function blades(p,size,count,colour){
    const phase=R(0,TAU);
    for(let k=0;k<count;k++){
      const a=phase+2.39996*k,h=size*R(.54,1.16),bend=R(.14,.39)*size,width=R(.026,.069)*size;
      const curl=R(2.2,5.7),n=h>1?12:7;
      for(let j=0;j<=n;j++){
        const t=j/n,ang=a+.9+curl*t+.46*sin(6*t+a);
        const b=plus(p,radial(a,bend*(t+.12*sin(t*7))+size*.035*sin(8*t+a),t*h));
        b[0]+=size*.092*sin(7*t+a)*t;
        const w=width*(.04+pow(max(0,sin(PI*t)),.69))*(.85+.15*sin(26*t+a));
        const s=main.p.length/3,tint=mix(colour,[.77,.76,.17],.31*t*t);
        for(const edge of [-1,0,1]){
          const q=plus(b,radial(ang,edge*w,edge*w*.24*sin(24*t+a)));
          if(!edge)q[2]+=w*.34;
          vertex(main,q,mul(tint,(.25+.84*t)*(edge?1:1.38)),.08*t,t*t*h*.036);
        }
        if(j)for(let l=s;l<s+2;l++)quad(main,l-3,l,l+1,l-2);
      }
    }
    stats.ribbons=(stats.ribbons||0)+count;
  }
  // Bull kelp has one curved stipe, an amber float and a streaming crown.
  // The crown and buoy share a fixed join. Only the free blades sway.
  function bullKelp(p,size,side){
    const at=(x,y,z,w)=>[...plus(p,[side*x,y,z],size),w*size];
    const point=at(.27,.91,.13,.02);
    stem(main,[at(0,-.06,0,.035),at(.04,.22,.05,.026),at(.24,.48,.09,.018),
      at(.29,.74,.11,.015),at(.27,.85,.13,.027),at(.27,.90,.13,.053),
      at(.27,.934,.13,.041),at(.27,.947,.13,.015)],7,[.047,.109,.032],[.59,.36,.064],.08);
    blades(point.slice(0,3),size*.46,6,[.25,.367,.047]);
    stats.kelpCrowns=(stats.kelpCrowns||0)+1;
  }
  function anemone(p,size,c,tips){
    const collar=plus(p,up,size*.34),phase=R(0,TAU);
    stem(main,[[...plus(p,up,-.06*size),.24*size],[...plus(p,up,.18*size),.245*size],[...collar,.281*size]],13,mul(c,.16),c,.18);
    const n=deep?(size>1?17:12):11;
    for(let j=0;j<n;j++){
      const t=Math.sqrt((j+.5)/n), a=j*2.39996+phase, h=R(.52,.79)-.19*t;
      const path=[];
      for(let i=0;i<7;i++){
        const u=i/6;
        const q=plus(collar,radial(a+.23*sin(6*u+a),size*t*(.238+.49*u*u-.13*u*u*u),size*h*u));
        q[0]+=size*.11*sin(a+8*u)*u;
        path.push([...q,size*[.044,.036,.026,.019,.017,.040,.024][i]]);
      }
      stem(main,path,5,mul(c,R(.6,1.27)),tips,deep?2.1:.45,.035*size);
    }
    stats.anemones=(stats.anemones||0)+1;
  }
  // Stacked, scalloped plates grow out from a shaded foot. Radial
  // folds continue across the rolled lip, so the edge catches side light.
  function plates(p,size,yaw){
    const N=16;
    for(let k=0;k<4;k++){
      const phase=yaw+k*2.39996,r=size*(.48-.062*k);
      const base=plus(p,radial(phase,.19*size,(k*.095-.04)*size));
      const hue=mix([.433,.19,.056],[.79,.327,.094],k/4);
      const rings=[[.03,-.17,.28],[.7,.04,.49],[1,.16,.74],[.958,.217,1.17],[.64,.135,.94],[.03,.04,.58]];
      for(let j=0;j<rings.length;j++){
        const [reach,height,gain]=rings[j],start=main.p.length/3;
        for(let i=0;i<N;i++){
          const a=i*TAU/N,wave=.11*sin(4*a+phase)+.068*cos(7*a+2*phase);
          const d=reach*r*(1+wave),y=r*(height+reach*(wave*.79+.16*cos(a-phase)));
          const tone=mul(j===3?[.91,.61,.32]:hue,gain*(.95+.104*sin(8*a)));
          vertex(main,plus(base,radial(a,d,y)),tone,j===3?.14:.02);
        }
        if(j)join(main,start,N);
        if(j===0||j===rings.length-1)for(let i=1;i<N-1;i++){
          if(j)main.i.push(start,start+i+1,start+i);
          else main.i.push(start,start+i,start+i+1);
        }
      }
    }
    stats.coralPlates=(stats.coralPlates||0)+4;
  }
  // Hollow mineral chimneys carry a small colony of red tube worms.
  // The dark throats, pale rims and plumes share the existing organic batch.
  function vents(p,size){
    for(let k=0;k<5;k++){
      const a=k*2.4,h=size*(1-.155*k)*R(.78,1.1),r=size*(.176-.02*k);
      const base=plus(p,radial(a,size*.081*k,-.108*size));
      const N=9,rough=Array.from({length:N},()=>R(.87,1.12));
      const rings=[[0,1.47,.23],[.17,1.18,.44],[.7,.74,.53],[.91,.92,.76],[1,.83,1],[1.013,.52,.71],[.78,.38,.06]];
      for(let j=0;j<rings.length;j++){
        const [t,span,gain]=rings[j],start=main.p.length/3;
        const centre=plus(base,radial(a,.19*t*h,t*h));
        for(let i=0;i<N;i++){
          const d=rough[i],b=i*TAU/N;
          const tone=mul(j===4?[.48,.66,.67]:[.158,.244,.29],d*gain);
          vertex(main,plus(centre,radial(b,span*r*d,(d-1)*.34*t*h)),tone,j===4?.17:0);
        }
        if(j)join(main,start,N);
        if(j===rings.length-1)for(let i=1;i<N-1;i++)main.i.push(start,start+i+1,start+i);
      }
    }
    for(let k=0;k<8;k++){
      const a=k*2.39996,reach=R(.19,.38),h=size*R(.24,.51);
      const root=plus(p,radial(a,size*reach,-.09*size));
      const point=(t,r)=>[...plus(root,radial(a,t*t*h*.37,t*h)),r*size];
      stem(main,[point(0,.034),point(.54,.022),point(1,.02)],5,[.135,.15,.18],[.65,.72,.64]);
      stem(main,[point(.99,.02),point(1.13,.042),point(1.28,.009)],5,[.442,.055,.024],[1,.207,.085],.58,size*.012);
    }
    stats.ventChimneys=(stats.ventChimneys||0)+5;
  }
  function seabed(){
    // Each bank has a dominant silhouette, with lower companion colonies.
    const sites=[[-3.26,-1.57,1.24],[2.48,-1.58,1.04],[2.52,.72,.38],[-2.58,.52,.46],
      [-4.83,-3.74,.89],[3.81,-4.64,1.04],[-3.75,2.86,1.08],[3.56,3.09,.84],[-1.31,4.78,.83]];
    sites.forEach(([x,z,s],k)=>{
      const base=api.ground(x,z);
      pivot=[x,base,z];
      const p=[x,base+.1*s,z],colour=deep?[.71,.88,1.09]:kelp?[.89,.96,.66]:[.47,.63,.61];
      outcrop(pivot,.45*s,.36*s,colour,12);
      for(let i=0;i<(s<.9?0:2);i++){
        const a=i*2.17+k,r=s*R(.24,.4),[dx,,dz]=radial(a,r);
        outcrop([x+dx,api.ground(x+dx,z+dz),z+dz],s*R(.12,.24),s*R(.12,.27),colour,8);
      }
      if(reef){
        if(k===0||k===5||k===7)fan(p,s,R(-.37,.37),[.83,.064,.059],[1.08,.36,.14]);
        if(k===1||k===3||k===6)plates(p,s,R(0,TAU));
        if(k===2||k===4||k===8)
          anemone(p,s*.76,[.34,.067,.2],[1.14,.46,.29]);
        if(k!==3&&k!==2)blades(plus(p,[.21,.04,-.12],s),s*.42,4,[.133,.36,.15]);
      }else if(kelp){
        blades(p,s*(k===1?1.43:k===0?1.22:1.16),k<2?9:6,k%2?[.14,.34,.066]:[.24,.395,.072]);
        if(k===0||k===1||k===7)bullKelp(p,s*(k===1?1.52:1.13),Math.sign(x));
        if(k===0||k===3||k===6)blades(plus(p,[-.22,.04,.09],s),s*.57,5,[.084,.32,.17]);
        if(k===1||k===2||k===6)anemone(plus(p,[.11,.023,.19],s),s*.54,[.42,.105,.04],[.97,.49,.109]);
      }else{
        if(k===0||k===4||k===7)vents(p,s);
        else if(k===1||k===6)fan(p,s*.94,R(-.34,.34),[.063,.064,.34],[.28,.46,.9]);
        else anemone(p,s*.84,[.097,.031,.21],[.095,.74,.92]);
      }
    });
  }
  // Tailored gores meet at the crown and taper into the dark burner skirt.
  // Alternating seam radii and individual panel colours give the silk volume.
  function aerostat(p,r,index){
    pivot=p;
    const here=(x,y,z)=>plus(p,[x,y,z],r);
    const midnight=[.031,.052,.13],wine=[.65,.036,.015],ochre=[1,.39,.033];
    const linen=[1.03,.82,.52],trim=[.8,.42,.082];
    const ink=index%2?midnight:sunset?[.06,.09,.14]:wine;
    const panel=index%2?ochre:sunset?[.91,.22,.046]:linen;
    const n=r>.65?14:10,folds=r>.65?3:2;
    const profile=[[-1.35,.19],[-1.25,.215],[-1.16,.247],[-1,.34],[-.79,.49],[-.57,.66],
      [-.42,.768],[-.21,.88],[.02,.946],[.26,.947],[.49,.886],[.68,.777],
      [.84,.62],[.95,.44],[1,.273],[1.024,.14],[1.024,.003]];
    for(let j=0;j<n;j++){
      const dark=j%2===0;
      const base=mul(dark?ink:panel,R(.88,1.12));
      for(let k=0;k<profile.length;k++){
        const [y,rho]=profile[k],s=main.p.length/3;
        // A woven gold band around the sunset envelope picks up the sun.
        const c=k<2?midnight:(k===2||k===14?trim:base);
        for(let l=0;l<=folds;l++){
          const t=l/folds, a=(j+t)*TAU/n;
          const bulge=sin(t*PI),radius=rho*(1+.033*bulge);
          const band=sunset&&index===0&&k===8;
          const tone=mul(band?linen:c,(.75+.24*bulge)*(.93+.16*y));
          vertex(main,here(radius*cos(a),y,radius*sin(a)),tone,sunset?.2:.08);
        }
        if(k)join(main,s,folds,folds+1);
      }
    }
    const point=(a,y,d,thickness)=>[...here(d*cos(a),y,d*sin(a)),thickness*r];
    for(let j=0;j<8;j++){
      const a=TAU*j/8;
      stem(main,[point(a,-1.65,.119,.009),point(a,-1.26,.235,.009),point(a,-.993,.36,.007)],4,midnight,trim);
    }
    stem(main,[point(0,-1.85,0,.114),point(0,-1.68,0,.14),point(0,-1.64,0,.15)],8,[.14,.047,.012],trim);
    stem(main,[point(0,-1.5,0,.034),point(0,-1.32,0,.057)],7,trim,[1.45,.39,.04],2.5);
    stats.balloons=(stats.balloons||0)+1;
  }
  function swifts(x,y,z,n){
    pivot=[x,y,z];
    for(let i=0;i<n;i++){
      const dir=i%2?1:-1;
      const p=[x+dir*.265*i,y+R(-.12,.14)+i*.048,z-.18*i];
      const roll=R(-.45,.54),size=R(.126,.187);
      const tone=sunset?[.083,.039,.061]:[.054,.095,.15];
      const at=(u,v,w)=>plus(p,[u*cos(roll)-v*sin(roll),u*sin(roll)+v*cos(roll),w],size);
      stem(detail,[[...at(0,.05,.33),size*.059],[...at(0,0,0),size*.123],
        [...at(0,-.04,-.46),size*.028]],5,tone,tone);
      for(const side of [-1,1]){
        const h=R(-.08,.31),s=detail.p.length/3;
        for(const [u,v,w] of [[0,0,.11],[.36,.28,.22],[.64,.31,.12],[1.03,h,-.21],
          [.73,.18,-.10],[.35,.12,-.14],[0,0,-.26]])
          vertex(detail,at(u*side,v,w),tone);
        for(let j=1;j<6;j++)detail.i.push(s,s+j,s+j+1);
      }
    }
    stats.swifts=(stats.swifts||0)+n;
  }
  // A single whitewashed mill among shorter trees. Build the roof, axle
  // and four linen sails in the existing garden batch, behind the model.
  function windmill(here,r){
    const oak=[.127,.053,.022],slate=[.065,.113,.14],lime=[.83,.73,.48];
    const site=(x,y,z)=>here(x+.11,y,z+.135);
    const section=(y,w)=>[...site(0,y,0),w*r];
    stem(main,[section(-.04,.179),section(.17,.164),section(.6,.111)],12,mul(lime,.46),lime);
    stem(main,[section(.566,.141),section(.614,.148),section(.817,.008)],12,oak,slate);
    stem(main,[[...site(0,.549,.051),.036*r],[...site(0,.549,.258),.029*r]],7,oak,slate);
    for(let k=0;k<4;k++){
      const a=PI*(.19+k*.5);
      const sail=(u,v,z)=>site(u*cos(a)-v*sin(a),.549+u*sin(a)+v*cos(a),z);
      stem(main,[[...sail(0,0,.211),.017*r],[...sail(.448,0,.211),.009*r]],4,oak);
      const s=main.p.length/3;
      for(const [u,v] of [[.104,0],[.432,0],[.432,.101],[.104,.047]])
        vertex(main,sail(u,v,.212-v*.23),mul(lime,1.24),.12);
      quad(main,s,s+1,s+2,s+3);
    }
    // Recessed doorway with an arched head on the tapered wall.
    const s=main.p.length/3;
    for(const [x,y] of [[-.044,.04],[.044,.04],[.044,.17],[0,.193],[-.044,.17]])
      vertex(main,site(x,y,.184-y*.09),oak);
    main.i.push(s,s+1,s+2,s,s+2,s+4,s+2,s+3,s+4);
    stats.mills=1;
  }
  function hangingGarden(p,r,side,mill=false){
    pivot=p;
    const here=(x,y,z)=>plus(p,[x,y,z],r);
    // A fractured overhang with fused vertical columns. Narrower, darker
    // courses taper down toward a crag below the floating garden.
    const n=29, ridges=Array.from({length:n},()=>R(.76,1.15));
    const rings=[[-1.81,.009,.26],[-1.55,.18,.33],[-.97,.37,.46],[-.78,.58,.58],
      [-.35,.81,.79],[-.26,.94,.73],[-.13,.91,.88],[0,.94,1.12],[.04,.64,1.12],[.05,.02,1.05]];
    rings.forEach(([y,radius,tint],k)=>{
      const s=stone.p.length/3;
      for(let i=0;i<n;i++){
        const a=TAU*i/n, d=radius*ridges[i],h=y+R(-.064,.064)*min(1,-y+.35);
        const q=here(d*cos(a)-side*y*.14,h,.83*d*sin(a));
        const tone=k>=7?[.098,.25,.058]:k===4?[.269,.216,.168]:[.145,.159,.18];
        vertex(stone,q,mul(tone,tint*ridges[i]));
      }
      if(k)join(stone,s,n);
      if(k===rings.length-1)for(let i=1;i<n-1;i++)stone.i.push(s,s+i+1,s+i);
    });
    for(let i=0;i<11;i++){
      const a=TAU*i/11,reach=R(.62,.83);
      const bottom=R(-1.29,-.39),w=R(.073,.18);
      const path=[[-.05,.91,1.1],[-.27,1,1],[-.53,.92,.86],[bottom,.68,.37]];
      if(bottom>-.53)path.splice(2,1);
      stem(stone,path.map(([h,d,b])=>[...here(reach*cos(a)*d,h,reach*sin(a)*d*.83),r*w*b]),6,
        [.216,.186,.134],[.079,.087,.115]);
    }
    if(mill)windmill(here,r);
    // Small windswept cypress crowns, built from uneven layered foliage.
    for(let i=0;i<(mill?3:5);i++){
      const a=mill?2.77+i*.68:i*2.39996,d=R(mill?.47:.17,.65),h=(mill?R(.35,.58):i===0?.76:R(.25,.58))*r;
      const b=here(d*cos(a),-.085,d*sin(a)*.76);
      const q=t=>plus(b,[.063*side*t*t,t,.033*sin(t*5+a)],h);
      stem(main,[[...q(0),h*.033],[...q(.82),h*.021]],5,[.164,.084,.03]);
      for(let j=0;j<6;j++){
        const t=.23+j*.116,w=(.214-.024*j)*h,l=R(.27,.42);
        const branch=plus(q(t),radial(j*2.4,w*.22));
        stem(main,[[...branch,w*.76],[...plus(branch,up,h*.036),w],[...q(t+l),w*.08]],7,
          [.024,.067,.036],[.12,.32,.094],.08);
        // Staggered tiers of short side sprays break up the outline.
        for(let k=0;k<7;k++){
          const theta=j*.73+k*TAU/7,s=main.p.length/3;
          const end=plus(branch,radial(theta,w*(1.12+.33*sin(k*3+j)),w*.1*cos(k*2+j)));
          vertex(main,plus(branch,radial(theta+.76,w*.72)),[.041,.103,.047]);
          vertex(main,end,[.074,.184,.035]);
          vertex(main,plus(branch,radial(theta-.74,w*.72)),[.034,.119,.041]);
          vertex(main,plus(branch,up,h*.22),[.117,.229,.071]);
          main.i.push(s,s+1,s+3,s+1,s+2,s+3);
        }
      }
    }
    // Paired leaves follow a spiralling vine, with shorter sprays at its tip.
    for(let i=0;i<8;i++){
      const a=i*2.39996,reach=R(.82,.98),length=R(.34,1.18);
      const path=[];
      for(let j=0;j<=10;j++){
        const t=j/10,w=reach-.36*pow(1-t,7)+.03*sin(a+t*7);
        const b=here(w*cos(a)+.064*sin(7*t),.10-t*length,w*sin(a)*.83);
        path.push([...b,r*.011*(1-.75*t)]);
        if(!j)continue;
        for(const side of [-1,1]){
          const colour=[.16,.36,.04],s=main.p.length/3,L=R(.03,.071)*r*(1.42-.86*t);
          vertex(main,b,mul(colour,.44));
          vertex(main,plus(b,[side*.78,-.08,.47],L),colour);
          vertex(main,plus(b,[side,-1.5,.51],L),mul(colour,1.21),.14);
          vertex(main,plus(b,[side*.19,-.94,.38],L),mul(colour,.74));
          quad(main,s,s+1,s+2,s+3);
        }
      }
      stem(main,path,3,[.047,.141,.021],[.143,.22,.046]);
    }
    // Thin veils gather over the lip and dissolve into the cloud layer.
    for(let j=0;j<6;j++){
      const x=side*.29+j*.026,spread=R(.019,.035),length=R(1.65,2.15);
      for(let k=0;k<=16;k++){
        const t=k/16,s=detail.p.length/3;
        const z=.46+.53*(1-pow(1-t,8))+.12*t;
        const u=x+side*.29*t*t+.016*sin(11*t+j);
        for(const edge of [-1,1])vertex(detail,here(u+edge*spread,.074-length*t*t,z+.016*j),[.81,.95,1],.58*(1-t*t),.008*t);
        if(k)quad(detail,s-2,s,s+1,s-1);
      }
    }
    stats.floatingGardens=(stats.floatingGardens||0)+1;
  }
  function horizon(){
    if(isles){
      hangingGarden([-3.99,.61,-4.11],1.35,-1,true);
      hangingGarden([2.62,.21,-5.42],.94,1);
      hangingGarden([-3.1,-.53,5.54],1.37,-1);
    }else{
      const k=sunset?-1:1;
      aerostat([sunset?2.54:-4.36,1.32,-5.14],sunset?.71:.81,0);
      if(!sunset)aerostat([3.17,.39,-6.54],.41,1);
      aerostat([-4.15*k,1.05,5.95],.62,1);
      swifts(sunset?-4.22:2.37,sunset?1.44:1.81,-4.61,sunset?6:4);
      swifts(2.94*k,.86,5.51,3);
    }
  }
  function finish(g,label){
    if(!g.i.length)return;
    const geo=new Ce();
    function attribute(key,array,n){geo.setAttribute(key,new Oe(new Float32Array(array),n))}
    attribute('position',g.p,3);attribute('color',g.c,isles&&g===detail?4:3);
    if(g.u.length)attribute('uv',g.u,2);
    attribute('colony15',g.anchor,3);attribute('sway15',g.motion,2);
    geo.setIndex(g.i);geo.computeVertexNormals();geo.computeBoundingSphere();
    // Reuse the seabed's material images. Distant islands use vertex colours.
    const surface=g===stone&&sea?api.maps[deep?'basalt':kelp?'coast':'sand']:undefined;
    const material=new xs({...surface,side:tn,vertexColors:true,roughness:g===stone?.98:.76});
    if(isles&&g===detail){material.transparent=true;material.depthWrite=false;}
    material.onBeforeCompile=shader=>{
      shader.uniforms.clock15=timeUniform24;shader.uniforms.wind15=windUniform24;
      shader.vertexShader='attribute vec3 colony15;attribute vec2 sway15;uniform float clock15,wind15;varying float lit15;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        lit15=sway15.x;
        float wave15=clock15*1.67+1.85*position.y+position.z*.52+colony15.x;
        transformed.x+=sway15.y*wind15*sin(wave15);
        // In local coordinates, retract each entire colony as its anchor
        // rotates towards the viewer. No per-prop sorting or CPU traversal.
        vec2 cam15=vec2(modelViewMatrix[0].z,modelViewMatrix[2].z);
        vec2 axis15=cam15/max(length(cam15),.00001);
        float dot15=dot(axis15,normalize(colony15.xz));
        float hidden15=smoothstep(.33,.63,dot15);
        transformed=mix(transformed,colony15-vec3(0.,.2,0.),hidden15);
      `);
      shader.fragmentShader='varying float lit15;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*lit15;');
    };
    const mesh=new Qe(geo,material);
    mesh.name=label;mesh.receiveShadow=sea;mesh.castShadow=false;
    api.group.add(mesh);
    draws++;triangles+=g.i.length/3;
  }
  if(sea)seabed();else horizon();
  finish(stone,sea?'Tidal rock shelves':'Suspended basalt columns');
  finish(main,sea?'Coral gardens':isles?'Hanging gardens':'Painted silk aerostats');
  finish(detail,isles?'Mist falls':'Highland swifts');
  Object.assign(stats,{elementsDraws:draws,elementsTriangles:triangles});
}
