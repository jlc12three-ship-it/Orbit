// Group close triangle surfaces before deciding whether a model is a print kit.
// Disconnected STL shells alone are poor evidence. Clothing, eyes and props can
// each be separate shells on an assembled character. The returned piece count is
// the number of substantial spatial groups, not a bill of materials.
function orbitPrintLayout(rest, up=[0,0,1]) {
  if (!rest || rest.length<36 || rest.length%9 ||
      !up || up.length!==3 || !up.every(Number.isFinite)) return null;
  const axisLength=Math.hypot(...up);
  if (!(axisLength>0 && Number.isFinite(axisLength))) return null;
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
  for (let i=0;i<rest.length;i+=3) {
    const x=rest[i],y=rest[i+1],z=rest[i+2];
    x0=Math.min(x0,x); y0=Math.min(y0,y); z0=Math.min(z0,z);
    x1=Math.max(x1,x); y1=Math.max(y1,y); z1=Math.max(z1,z);
  }
  const span=Math.max(x1-x0,y1-y0,z1-z0);
  if (!(span>0 && Number.isFinite(span))) return null;
  const side=128,scale=side/span;
  if (!Number.isFinite(scale)) return null;
  const nx=5+Math.floor((x1-x0)*scale),ny=5+Math.floor((y1-y0)*scale),nz=5+Math.floor((z1-z0)*scale);
  const stride=nx*ny;
  const occ=new Uint8Array(stride*nz);
  let count=0,budget=12000000;
  function mark(x,y,z) {
    const j=2+(x|0)+nx*(2+(y|0))+stride*(2+(z|0));
    if (!occ[j]) {occ[j]=1;count++;}
  }
  // Barycentric coverage joins narrow connectors even on coarse meshes.
  // Bound work for triangle soups containing many overlapping large faces.
  for (let i=0;i<rest.length;i+=9) {
    const a=(rest[i]-x0)*scale,b=(rest[i+1]-y0)*scale,c=(rest[i+2]-z0)*scale;
    const d=(rest[i+3]-x0)*scale,e=(rest[i+4]-y0)*scale,f=(rest[i+5]-z0)*scale;
    const g=(rest[i+6]-x0)*scale,h=(rest[i+7]-y0)*scale,j=(rest[i+8]-z0)*scale;
    const n=Math.ceil(Math.max(Math.abs(a-d),Math.abs(b-e),Math.abs(c-f),
      Math.abs(a-g),Math.abs(b-h),Math.abs(c-j),Math.abs(d-g),Math.abs(e-h),Math.abs(f-j)));
    if (n<=1) {mark(a,b,c);mark(d,e,f);mark(g,h,j);continue;}
    budget-=n*n;
    if (budget<0) return null;
    for (let u=0;u<=n;u++) {
      const t=u/n,aa=a+t*(d-a),bb=b+t*(e-b),cc=c+t*(f-c);
      for (let v=0;v<=n-u;v++) mark(aa+v/n*(g-a),bb+v/n*(h-b),cc+v/n*(j-c));
    }
  }
  const near=[];
  for (let k=-1;k<=1;k++) for (let j=-1;j<=1;j++) for (let i=-1;i<=1;i++)
    if (i||j||k) near.push(i+nx*j+stride*k);
  const queue=new Int32Array(count),groups=[];
  for (let seed=0;seed<occ.length;seed++) {
    if (occ[seed]!==1) continue;
    let end=1;
    queue[0]=seed;occ[seed]=2;
    let xmin=nx,ymin=ny,zmin=nz,xmax=0,ymax=0,zmax=0;
    for (let k=0;k<end;k++) {
      const j=queue[k],x=j%nx,y=((j/nx)|0)%ny,z=(j/stride)|0;
      xmin=Math.min(xmin,x); ymin=Math.min(ymin,y); zmin=Math.min(zmin,z);
      xmax=Math.max(xmax,x); ymax=Math.max(ymax,y); zmax=Math.max(zmax,z);
      for (let h=0;h<26;h++) {
        const step=j+near[h];
        if (occ[step]===1) {occ[step]=2;queue[end++]=step;}
      }
    }
    if (end>=count*.98) return null;
    const diagonal=Math.hypot(xmax-xmin,ymax-ymin,zmax-zmin);
    if (diagonal>side*.095 && end>=Math.max(40,count*.018)) {
      groups.push({x:(xmin+xmax)/2,y:(ymin+ymax)/2,z:(zmin+zmax)/2,size:end});
    }
  }
  if (groups.length<2) return null;
  groups.sort((a,b)=>b.size-a.size);
  // A single displaced detail or a vertically stacked pedestal should still
  // receive a normal fit. Require visible spread among substantial groups.
  if (groups[1].size<.07*count) return null;
  let separation=0,lateral=0;
  for (let i=0;i<groups.length;i++) for (let j=0;j<i;j++) {
    const a=groups[i],b=groups[j],x=a.x-b.x,y=a.y-b.y,z=a.z-b.z;
    const height=(x*up[0]+y*up[1]+z*up[2])/axisLength;
    const d=x*x+y*y+z*z;
    separation=Math.max(separation,d);
    lateral=Math.max(lateral,d-height*height);
  }
  if (groups.length===2) {
    if (groups[1].size<.16*count || lateral<(side*.35)**2) return null;
  } else if (separation<(side*.36)**2 || lateral<(side*.18)**2) return null;
  return {pieces:groups.length,reason:'Several large parts are spaced apart. Check whether this is a print layout.'};
}
module.exports={orbitPrintLayout};
