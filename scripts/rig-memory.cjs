// Both functions are copied into the renderer as function declarations.
// Only normalised guides and a coarse geometric signature leave this scope.
// No file identifier, name, vertex buffer or absolute scale goes into storage.
function orbitRigExample(input,withFrame=false) {
  const {rest:p,up,joints,names,profile}=input||{};
  const xyz=a=>Array.isArray(a)&&a.length===3&&Number.isFinite(a[0])&&Number.isFinite(a[1])&&Number.isFinite(a[2]);
  if (!['humanoid','creature'].includes(profile) || !Array.isArray(joints) ||
      joints.length<3 || joints.length>32 || !Array.isArray(names) || names.length!==joints.length ||
      !names.every(name=>typeof name==='string' && name.length<=80) ||
      !joints.every(q=>q===null||xyz(q)) || joints.filter(Boolean).length<3 ||
      !xyz(up) || Math.hypot(...up)<1e-8 || !p || p.length<9 || p.length%9) return null;
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=a=>{ const d=Math.hypot(...a);return a.map(v=>v/d); };
  const z=unit(up);
  const joint=name=>joints[names.indexOf(name)];
  function planar(a,b) {
    if (!a || !b) return null;
    const delta=b.map((v,i)=>v-a[i]),along=dot(z,delta);
    const side=delta.map((v,i)=>v-along*z[i]);
    return Math.hypot(...side)>.1*Math.hypot(...delta) ? unit(side) : null;
  }
  // A semantic axis resolves the sign on near-symmetric characters.
  const ahead=planar(joint('Rear Body'),joint('Front Body'));
  let x=(profile==='creature' && ahead ? cross(ahead,z) : null) ||
    planar(joint('Left Shoulder'),joint('Right Shoulder')) ||
    planar(joint('Left Hip'),joint('Right Hip')) ||
    planar(joint('Left Front Paw'),joint('Right Front Paw'));
  if (!x) return null;
  let y=cross(z,x);
  const origin=[p[0],p[1],p[2]];
  function at(i,axis) {
    return (p[i]-origin[0])*axis[0]+(p[i+1]-origin[1])*axis[1]+(p[i+2]-origin[2])*axis[2];
  }

  // Exact first and second moments of each triangle, weighted by its area.
  // Repeated corners, face order and local subdivision do not bias this frame.
  let mass=0,sx=0,sy=0,xx=0,xy=0,yy=0;
  let bottom=Infinity,top=-Infinity;
  for (let i=0;i<p.length;i+=9) {
    const a=p[i+3]-p[i],b=p[i+4]-p[i+1],c=p[i+5]-p[i+2];
    const d=p[i+6]-p[i],e=p[i+7]-p[i+1],f=p[i+8]-p[i+2];
    const u=b*f-c*e,v=c*d-a*f,w=a*e-b*d,area=Math.sqrt(u*u+v*v+w*w);
    if (!Number.isFinite(area)) return null;
    if (!area) continue;
    const ax=at(i,x),bx=at(i+3,x),cx=at(i+6,x);
    const ay=at(i,y),by=at(i+3,y),cy=at(i+6,y);
    const X=ax+bx+cx,Y=ay+by+cy;
    mass+=area;
    sx+=area*X/3; sy+=area*Y/3;
    xx+=area*(X*X+ax*ax+bx*bx+cx*cx)/12;
    xy+=area*(X*Y+ax*ay+bx*by+cx*cy)/12;
    yy+=area*(Y*Y+ay*ay+by*by+cy*cy)/12;
    const az=at(i,z),bz=at(i+3,z),cz=at(i+6,z);
    bottom=Math.min(bottom,az,bz,cz);
    top=Math.max(top,az,bz,cz);
  }
  if (!(mass>0 && top>bottom)) return null;
  xx-=sx*sx/mass;xy-=sx*sy/mass;yy-=sy*sy/mass;
  if (Math.hypot(xx-yy,2*xy)>.05*(xx+yy)) {
    let angle=.5*Math.atan2(2*xy,xx-yy);
    angle-=Math.round(angle/(Math.PI/2))*(Math.PI/2);
    x=unit(x.map((v,i)=>Math.cos(angle)*v+Math.sin(angle)*y[i]));
    y=cross(z,x);
  }
  const height=top-bottom, axes=[x,y,z];
  const edges=new Float64Array(11*8).fill(-Infinity);
  const dir=new Float64Array(8),diag=Math.SQRT1_2;
  let left=Infinity,right=-Infinity,back=Infinity,front=-Infinity;
  // Eight horizontal support directions at eleven relative heights. A
  // linear height penalty fills sparse slices without a hard bin boundary.
  for (let i=0;i<p.length;i+=3) {
    const a=at(i,x),b=at(i,y),h=Math.max(0,Math.min(10,10*(at(i,z)-bottom)/height));
    left=Math.min(left,a); right=Math.max(right,a);
    back=Math.min(back,b); front=Math.max(front,b);
    dir[0]=a;dir[1]=(a+b)*diag;dir[2]=b;dir[3]=(b-a)*diag;
    const row=Math.min(9,Math.floor(h)),dist=(h-row)*height*.2;
    for (let k=0;k<4;k++) {
      const q=dir[k],j=row*8+k;
      edges[j]=Math.max(edges[j],q-dist);
      edges[j+4]=Math.max(edges[j+4],-q-dist);
      edges[j+8]=Math.max(edges[j+8],q+dist-height*.2);
      edges[j+12]=Math.max(edges[j+12],-q+dist-height*.2);
    }
  }
  for(let i=8;i<88;i++) edges[i]=Math.max(edges[i],edges[i-8]-height*.2);
  for(let i=79;i>=0;i--) edges[i]=Math.max(edges[i],edges[i+8]-height*.2);
  const size=[right-left,front-back,height],span=Math.max(...size);
  if (!Number.isFinite(span) || Math.min(...size)<.015*span) return null;
  const cx=(left+right)/2,cy=(back+front)/2,cz=(bottom+top)/2;
  const center=origin.map((v,i)=>v+cx*x[i]+cy*y[i]+cz*z[i]);
  const shift=[cx,(cx+cy)*diag,cy,(cy-cx)*diag,-cx,-(cx+cy)*diag,-cy,(cx-cy)*diag];
  const round=v=>Math.round(v*1e5)/1e5;
  const shape=Array.from(edges,(d,i)=>round((d-shift[i%8])/span));
  const points=joints.map(q=>q&&axes.map((axis,i)=>round(dot(axis,q.map((v,k)=>v-center[k]))/size[i])));
  if (points.some(q=>q&&q.some(v=>!Number.isFinite(v)||Math.abs(v)>.75))) return null;
  // Detect an incompatible joint ordering without persisting labels.
  let schema=2166136261;
  for(const ch of names.join('|'))schema=Math.imul(schema^ch.charCodeAt(0),16777619)>>>0;
  const record={version:1,profile,schema,shape,size:size.map(v=>round(v/span)),points};
  return withFrame ? {record,center,axes,size} : record;
}

function orbitRecallGuide(input,examples) {
  if (!Array.isArray(examples) || !examples.length) return null;
  const frame=orbitRigExample(input,true);
  if (!frame) return null;
  const {record,center,axes,size}=frame;
  const bounded=(a,n,limit)=>Array.isArray(a)&&a.length===n&&
    a.every(v=>Number.isFinite(v)&&Math.abs(v)<=limit);
  let best=null;
  // Bound both the storage window and work on JSON read from local storage.
  // Newest examples take priority when scores are equal.
  for (const ex of examples.slice(-20).reverse()) {
    if (ex?.version!==1 || ex.profile!==record.profile || ex.schema!==record.schema ||
        !bounded(ex.shape,88,1) || !bounded(ex.size,3,1) || ex.size.some(v=>v<=0) ||
        !Array.isArray(ex.points) || ex.points.length!==record.points.length ||
        !ex.points.every((q,i)=>record.points[i]===null ? q===null : bounded(q,3,.75))) continue;
    // Test quarter turns so a mistaken source heading can be corrected.
    // Ties preserve the signed semantic frame, avoiding arbitrary mirroring.
    for (const turn of [0,2,1,3]) {
      const aspect=Math.max(...ex.size.map((v,i)=>Math.abs(Math.log(v/record.size[i===2?2:(i+turn)%2]))));
      if (aspect>.15) continue;
      let total=0,worst=0;
      for (let i=0;i<88;i++) {
        const q=record.shape[i-i%8+(i+turn*2)%8];
        const delta=Math.abs(ex.shape[i]-q);
        total+=delta*delta;
        worst=Math.max(worst,delta);
      }
      const rms=Math.sqrt(total/88);
      if (rms>.045 || worst>.14) continue;
      const cost=rms+.22*aspect+.12*worst;
      if (best && best.cost<=cost+1e-5) continue;
      best={turn,ex,cost};
    }
  }
  if (!best) return null;
  const {turn,ex,cost}=best;
  const joints=ex.points.map(q=>{
    if (!q) return null;
    const [a,b,c]=q;
    const local=[[a,b,c],[-b,a,c],[-a,-b,c],[b,-a,c]][turn];
    return center.map((v,k)=>v+local.reduce((s,d,i)=>s+d*size[i]*axes[i][k],0));
  });
  return {joints,similarity:Math.max(0,1-4*cost)};
}

module.exports={orbitRigExample,orbitRecallGuide};
