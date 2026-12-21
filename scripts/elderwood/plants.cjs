// Two indexed batches. A common up-facing leaf normal keeps the thin leaves
// luminous on both sides. Cap surfaces, pale ribs and veil flecks are geometry.
function plants15(api){
  const {ground,rand,group,stats}=api;
  const meadow=api.name==='Meadow',fairy=api.name==='Fairy';
  const {sin,cos,PI,hypot,sqrt}=Math, TAU=PI*2, gold=2.399963;
  const rng=(a,b)=>a+(b-a)*rand();
  const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
  const mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
  let counts={mushrooms:0,daisies:0,flowerSpikes:0,bells:0,clover:0,ferns:0,moss:0};
  let p=[],n=[],c=[],ix=[],triCount=0;
  function pt(x,y,z,rgb,a=0,b=1,d=0){
    let i=p.length/3,l=hypot(a,b,d)||1;
    p.push(x,y,z);n.push(a/l,b/l,d/l);c.push(...rgb);
    return i;
  }
  function connect(i,j,N){
    for(let k=0;k<N;k++){
      const m=(k+1)%N;
      ix.push(i+k,j+k,i+m,i+m,j+k,j+m);
    }
  }
  function flush(label,roughness){
    if(!ix.length)return;
    let geo=new Ce();
    for(let [key,values] of [['position',p],['normal',n],['color',c]])
      geo.setAttribute(key,new Oe(new Float32Array(values),3));
    geo.setIndex(new Oe(new Uint16Array(ix),1));geo.computeBoundingSphere();
    const mat=new xs({vertexColors:true,roughness,side:tn});
    mat.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\nnormal*=faceDirection;');
    };
    const m=new Qe(geo,mat);
    m.name=label;m.receiveShadow=true;m.castShadow=false;
    group.add(m);triCount+=ix.length/3;p=[];n=[];c=[];ix=[];
  }
  // Asymmetric fruiting bodies. The youngest have taller caps and a narrower rim.
  function amanita(x,z,h,R,age,orange){
    const y=ground(x,z)-.012,a=rng(0,TAU),sx=cos(a)*h*.16,sz=sin(a)*h*.16;
    const X=x+sx,Z=z+sz,Y=y+h,N=R>.08?24:16,L=R*(1.02-.55*age);
    const tiltX=rng(-.23,.20),tiltZ=rng(-.16,.1),cream=[.90,.72,.42],red=orange?[.92,.22,.014]:[.76,.044,.012];
    let prev;
    const rings=[[0,.35,.09],[.12,.37,.32],[.29,.27,.62],[.59,.18,.84],[.68,.18,.85],[.63,.32,.88],[.75,.21,.97],[.91,.16,.43],[1.07,.19,.31]];
    for(let [t,w,b] of rings){
      let head=p.length/3;
      for(let j=0;j<10;j++){
        const d=t*t,phi=j*TAU/10,ux=cos(phi),uz=sin(phi);
        const r=R*w*(1+.05*cos(phi*4+t)),m=mul(cream,b*(j%2?.91:1));
        pt(x+sx*d+r*ux,y+h*t+.085*w*R*sin(phi*3),z+sz*d+r*uz,m,ux,.08,uz);
      }
      if(prev!=null)connect(prev,head,10);
      prev=head;
    }
    function surface(u,v,b){
      const rad=hypot(u,v),phi=Math.atan2(v,u);
      const wave=.035*sin(5*phi+a)+.02*cos(3*phi+a)+.015*sin(9*phi);
      const k=1+rad*wave;
      return [X+R*u*k,Y+R*(tiltX*u+tiltZ*v+.91*wave*rad*rad)+L*b,Z+R*v*k*.93];
    }
    // Distance from centre, cap height, normal slope, colour near the rim.
    const cap=[[.15,.048,-1.06,[.30,.142,.063]],[.61,-.029,-1.32,[.70,.48,.23]],[.95,-.056,-.74,[.93,.66,.37]],[1,.032,.08,[.90,.31,.069]],[.985,.172,.28,mix(red,[.99,.28,.038],.27)],[.875,.43,.60,red],[.72,.652,.92,red],[.51,.843,1.55,mul(red,.89)],[.26,.956,3.62,mul(red,.83)]];
    prev=null;
    for(let [r,b,s,col] of cap){
      const first=p.length/3;
      for(let j=0;j<N;j++){
        const phi=j*TAU/N,ux=cos(phi),uz=sin(phi),w=.9+.08*sin(3*phi+a)+.09*sin(7*phi+b)+rng(-.08,.08);
        pt(...surface(r*ux,r*uz,b),mul(col,w),ux-tiltX*s,s,uz-tiltZ*s);
      }
      if(prev!=null)connect(prev,first,N);prev=first;
    }
    const peak=pt(...surface(0,0,1),mul(red,.65),-tiltX,1,-tiltZ);
    for(let j=0;j<N;j++)ix.push(prev+j,peak,prev+(j+1)%N);
    for(let j=0;j<N;j++){
      const phi=j*TAU/N,u=cos(phi),v=sin(phi);
      const root=pt(...surface(.16*u,.16*v,.03),[.39,.20,.105],-v,-1,u);
      const ridge=pt(...surface(.7*u,.7*v,-.1),cream,v,-1,-u);
      const outer=pt(...surface(.96*u,.96*v,-.046),mul(cream,.74),v,-1,-u);
      const left=pt(...surface(.63*u-.032*v,.63*v+.032*u,-.032),mul(cream,.58),-v,-1,u);
      ix.push(root,left,ridge,ridge,left,outer);
    }
    // Interpolate the underlying polygonal dome for each tiny flake of veil.
    function skin(u,v){
      const r=hypot(u,v);let low=cap.at(-1),high=[0,1];
      for(let i=4;i<cap.length;i++)if(r>=cap[i][0]){low=cap[i-1];high=cap[i];break;}
      return surface(u,v,low[1]+(high[1]-low[1])*(r-low[0])/(high[0]-low[0]));
    }
    const dots=R>.08?26:14;
    for(let j=0;j<dots;j++){
      const phi=j*gold+a+rng(-.21,.21),r=.883*sqrt((j+.24)/dots),u=r*cos(phi),v=r*sin(phi),s=rng(.030,.076);
      const ctr=skin(u,v),top=pt(ctr[0],ctr[1]+s*.46*R,ctr[2],[1,.88,.68],u,1,v);
      const first=p.length/3;
      for(let k=0;k<5;k++){
        const q=phi+k*TAU/5,rho=s*rng(.68,1.26);
        let [xx,yy,zz]=skin(u+rho*cos(q),v+rho*sin(q));
        pt(xx,yy+.002*R,zz,[.76,.62,.42],u+.44*cos(q),.69,v+.44*sin(q));
      }
      for(let k=0;k<5;k++)ix.push(top,first+(k+1)%5,first+k);
    }
    counts.mushrooms++;
  }
  // Keep the warm mushroom caps on one bank. Only Fairy has a second troop.
  if(!meadow){
    amanita(-1.79,.58,.21,.122,.89,false);
    amanita(-1.61,.687,.138,.087,.58,false);
    amanita(-1.755,.764,.107,.065,.22,true);
    if(fairy){
      amanita(1.82,-.28,.268,.148,.93,true);
      amanita(2.005,-.11,.189,.089,.38,true);
    }
    flush('Woodland amanitas',.62);
  }

  // Stem from one elliptical section to the next. Caps are concealed by flowers.
  function stalk(x,y,z,dx,h,dz,width,colour){
    let prev;
    for(let j=0;j<=3;j++){
      const t=j/3,head=p.length/3,s=width*(1-.54*t);
      for(let k=0;k<4;k++){
        const u=cos(k*PI*.5),v=sin(k*PI*.5);
        pt(x+dx*t*t+s*u,y+h*t,z+dz*t*t+s*v,mul(colour,.34+.89*t),u,.15,v);
      }
      if(j)connect(prev,head,4);prev=head;
    }
  }
  // Folded leaves have a central spine, arching shoulders and tapered tips.
  function blade(x,y,z,dx,dh,dz,w,tone,arch){
    const norm=hypot(dx,dz)||1,u=dx/norm,v=dz/norm;
    const root=pt(x,y,z,mul(tone,.28),-u*.35,1,-v*.35);
    let prev;
    for(let t of [.33,.69]){
      const H=y+dh*t+arch*sin(t*PI),f=t<.5?.99:.74;
      const row=p.length/3;
      for(let side of [-1,0,1]){
        const shift=w*f*side;
        pt(x+dx*t-shift*v,H+(side===0?.26*w:0),z+dz*t+shift*u,
          mul(tone,(side?.64:1.28)*(.68+.64*t)),-v*side*.57+u*(t-.45),1,u*side*.57+v*(t-.45));
      }
      if(prev==null)ix.push(root,row,row+1,root,row+1,row+2);
      else for(let k=0;k<2;k++)ix.push(prev+k,row+k,prev+k+1,prev+k+1,row+k,row+k+1);
      prev=row;
    }
    const tip=pt(x+dx,y+dh,z+dz,mul(tone,1.05),u*.58,1,v*.58);
    ix.push(prev,tip,prev+1,prev+1,tip,prev+2);
  }
  // Bellflower trumpets. Each corolla curls back at five points, with a
  // pale throat and a deep blue calyx visible when viewed from above.
  function bell(x,y,z,a,r,tint){
    const u=cos(a),v=sin(a),up=rng(-.6,.3),wine=mul(tint,.4);
    const spot=(d,side,h,col)=>pt(x+r*(d*u-side*v),y+r*(up*d+h),z+r*(d*v+side*u),col,u*.34-v*side,.8+h*.71,v*.34+u*side);
    const root=spot(0,0,0,wine),ring=p.length/3;
    for(let k=0;k<5;k++){
      const b=TAU*k/5;
      spot(.66,.34*cos(b),.34*sin(b),tint);
    }
    for(let k=0;k<5;k++){
      const b=TAU*(k+.5)/5;
      spot(1.13,.64*cos(b),.64*sin(b),mul(mix(tint,[.69,.67,1.2],.2),rng(.8,1.35)));
    }
    const core=spot(.89,0,0,[.98,.69,.24]);
    for(let k=0;k<5;k++){
      let i=ring+k,j=ring+(k+1)%5;
      // Join the throat to the entire rim. The old five-point ring
      // connected only one side of each petal and left triangular holes.
      ix.push(root,i,j,i,i+5,j,j,i+5,j+5,i+5,core,j+5);
    }
    counts.bells++;
  }
  function flowers(x,z,num,radius,H,lavender){
    const hue=lavender?[.44,.198,.62]:[.129,.22,.68];
    for(let j=0;j<num;j++){
      const a=gold*j+rng(-.31,.31),u=cos(a),v=sin(a),r=radius*sqrt((j+.13)/num);
      const X=x+u*r,Z=z+v*r,Y=ground(X,Z)-.009,h=H*rng(.71,1.17)*(j===0?1.08:1);
      const dx=u*h*.22,dz=v*h*.22,tone=mix([.027,.098,.024],[.14,.30,.028],rand());
      stalk(X,Y,Z,dx,h,dz,.0062,tone);
      for(let k=0;k<5;k++){
        const a1=a+k*gold,t=rng(.12,.36),b=rng(.24,.48)*h;
        blade(X+dx*t*t,Y+t*h,Z+dz*t*t,b*cos(a1),b*.31,b*sin(a1),b*.14,tone,b*.33);
      }
      const tint=mix(hue,[.46,.49,1],rng(.06,.36));
      for(let k=0;k<7;k++){
        const t=.586+k*.069,rad=.043*(1.15-.094*k)*rng(.83,1.14);
        bell(X+dx*t*t,Y+t*h,Z+dz*t*t,a+k*gold,rad,mul(tint,.74+.057*k));
      }
      counts.flowerSpikes++;
    }
  }
  // Meadow flowers lean on curved stalks. A small cupped disk and folded
  // petals give a distinct silhouette even when seen from the side.
  function oxeyes(x,z,count,spread,height){
    for(let i=0;i<count;i++){
      const yaw=i*gold+rng(-.23,.23),d=spread*sqrt((i+.1)/count);
      const X=x+d*cos(yaw),Z=z+d*sin(yaw),Y=ground(X,Z)-.013;
      const h=height*rng(.63,1.13),dx=.24*h*cos(yaw),dz=.24*h*sin(yaw);
      const stem=[.12,.24,.032];
      stalk(X,Y,Z,dx,h,dz,.0047,stem);
      for(const side of [-1,1]){
        const a=yaw+side*1.28,t=side>0?.24:.44;
        blade(X+dx*t*t,Y+h*t,Z+dz*t*t,.28*h*cos(a),.13*h,.28*h*sin(a),.043*h,stem,.052*h);
      }
      const radius=rng(.04,.064),tilt=rng(.22,.65),lean=yaw+.3;
      const nx=-tilt*cos(lean),nz=-tilt*sin(lean);
      const disk=(a,r,lift,col)=>{
        const u=r*cos(a),v=r*sin(a);
        return pt(X+dx+u*radius,Y+h+radius*(lift-u*nx-v*nz),Z+dz+v*radius,col,nx,1,nz);
      };
      const middle=disk(0,0,.164,[1.1,.57,.048]),golden=[.79,.31,.026];
      for(let k=0;k<11;k++){
        const a=yaw+k*TAU/11,reach=rng(.83,1.1),b=rng(-.23,.24);
        const root=disk(a,.314,.044,golden),next=disk(a+TAU/11,.314,.044,golden);
        const l=disk(a-.215,.76,b*.44,[.73,.69,.53]);
        const tip=disk(a,reach,b,[.96,.94,.8]);
        const r=disk(a+.215,.76,b*.48,[.88,.86,.71]);
        ix.push(middle,next,root,root,r,l,l,r,tip);
      }
      counts.daisies++;
    }
  }
  if(meadow){
    oxeyes(-1.93,.47,7,.35,.387);
    oxeyes(-2.28,-.47,4,.19,.33);
    oxeyes(1.73,.93,5,.25,.29);
    flowers(2.11,-.41,3,.17,.405,false);
  }else{
    flowers(fairy?1.77:2.07,.54,fairy?5:3,.21,fairy?.4:.324,fairy);
    if(fairy)flowers(-2.14,-.62,3,.178,.348,false);
  }
  function clover(x,z,num,span){
    for(let j=0;j<num;j++){
      const a=gold*j+rng(-.3,.3),s=span*sqrt((j+.34)/num),u=cos(a),v=sin(a);
      const X=x+u*s,Z=z+v*s,H=ground(X,Z)-.01,h=rng(.082,.164),size=rng(.039,.07);
      const tone=mix([.025,.142,.023],[.195,.34,.054],rand());
      const root=pt(X,H,Z,mul(tone,.18));
      pt(X-.004,H,Z,mul(tone,.25));pt(X+.018*u,H+h,Z+.018*v,tone);
      ix.push(root,root+1,root+2);
      for(let k=0;k<3;k++){
        const b=a+k*TAU/3,ux=cos(b),uz=sin(b),dy=rng(.12,.49);
        const point=(r,l,up,f)=>pt(X+.018*u+size*(r*ux-l*uz),H+h+size*(up+dy*r),Z+.018*v+size*(r*uz+l*ux),
          mul(tone,f),-uz*l-ux*dy,1,ux*l-uz*dy);
        const i=point(0,0,0,.39);
        point(.56,-.44,.14,.72);point(.97,-.28,.19,.92);point(.91,0,.18,1.14);
        point(.97,.28,.19,.89);point(.56,.44,.14,.71);point(.51,0,.06,1.52);
        for(let m=0;m<6;m++)ix.push(i+6,i+m,i+(m+1)%6);
      }
      counts.clover++;
    }
  }
  for(const [x,z] of [[-1.61,.82],[-1.94,.26],[1.66,.39],[1.79,.79]])
    clover(x,z,meadow?11:8,.173);
  function fern(x,z,scale){
    const y=ground(x,z)-.015;
    for(let i=0;i<7;i++){
      const a=i*gold+rng(-.32,.32),u=cos(a),v=sin(a),l=scale*rng(.66,1.18),h=l*rng(.52,.91);
      const tone=mix([.033,.135,.044],[.19,.377,.035],rand());
      let last;
      for(let j=0;j<9;j++){
        const t=j/8,X=x+u*l*t,Y=y+h*(.89*sin(t*2.59)+t*.16),Z=z+v*l*t;
        const w=.006*(1-.88*t),idx=pt(X-v*w,Y,Z+u*w,tone);
        pt(X+v*w,Y,Z-u*w,mul(tone,1.54));
        if(j)ix.push(last,idx,last+1,last+1,idx,idx+1);last=idx;
        if(j===0)continue;
        const col=mul(tone,.26+t*.98);
        if(j===8){blade(X,Y,Z,l*.16*u,-l*.09,l*.16*v,l*.029,col,.008);continue;}
        const m=l*(.24+.045*rand())*sin(t*PI)**.72;
        for(let side of [-1,1]){
          let f=.34+.51*t,g=(.97-.43*t)*side;
          blade(X,Y,Z,m*(f*u-g*v),m*(.29-.45*t),m*(f*v+g*u),m*.192,col,m*.22);
        }
      }
    }
    counts.ferns++;
  }
  if(!meadow){
    fern(-2.28,.096,.49);
    fern(2.36,.146,.449);
    if(fairy)fern(-2.06,1.09,.367);
  }
  for(let i=0;i<(meadow?6:14);i++){
    let x=(i%2?1:-1)*rng(1.51,2.36),z=rng(-.42,1.03);
    const hue=mix([.076,.166,.018],[.29,.36,.037],rand());
    for(let j=0;j<9;j++){
      const a=gold*j+rand(),u=cos(a),v=sin(a),d=rng(.01,.094);
      const X=x+u*d,Z=z+v*d,h=rng(.034,.086),Y=ground(X,Z)-.008;
      blade(X,Y,Z,h*.65*u,h,h*.65*v,.015,mul(hue,rng(.71,1.19)),h*.19);
    }
    counts.moss++;
  }
  flush(meadow?'Oxeye daisies, bluebells and clover':'Bellflowers, ferns and wood sorrel',.88);
  Object.assign(stats,counts,{botanicalTriangles:triCount});
}
