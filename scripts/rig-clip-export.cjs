// Portable skeletal clip writer. No imports, DOM, native handles or renderer
// globals. The build also serializes this function into the standalone viewer.
function orbitWriteAnimationGLB(input){
 const {rest,normals,owners,weights,joints,frames,rate=24,scale=1,up=[0,0,1],name='Living idle',credit=''}=input;
 const check=(ok,problem)=>{if(!ok)throw Error('GLB export | '+problem);};
 const count=rest?.length/3,n=joints?.length,t=frames?.length;
 check(new Uint8Array(new Uint16Array([1]).buffer)[0]===1,'Little-endian host required.');
 check(rest instanceof Float32Array&&count>0&&count%3===0&&count<=4500000,'Use a triangle mesh of at most 1.5 million faces.');
 check(!normals||(normals instanceof Float32Array&&normals.length===rest.length),'Incorrect normals.');
 check(weights instanceof Float32Array&&owners instanceof Uint8Array&&weights.length===count*4&&owners.length===count*4,'Incorrect skin dimensions.');
 check(Array.isArray(joints)&&n>0&&n<=256&&Array.isArray(frames)&&t>=2&&t<=10000&&t*n<=250000,'Unsupported clip dimensions.');
 check(rate>=.001&&rate<=1000&&Number.isFinite(rate)&&scale>=1e-10&&scale<=1e10&&Number.isFinite(scale),'Invalid frame rate or scale.');
 const vec3=a=>a?.length===3&&a.every(x=>Number.isFinite(x)&&Math.abs(x)<1e20);
 check(vec3(up)&&Math.hypot(...up)>1e-8,'Invalid up vector.');
 const ps=joints.map(j=>j?.parent??-1),root=ps.indexOf(-1);
 check(root>=0&&ps.lastIndexOf(-1)===root,'Expected one root.');
 for(let i=0;i<n;i++){
  check(vec3(joints[i]?.point),'Missing pivot.');
  let steps=0;
  for(let k=i;k!==-1;k=ps[k])check(Number.isInteger(k)&&k>=0&&k<n&&++steps<=n,'Invalid joint hierarchy.');
 }

 // Change basis everywhere, including inverse binds. Three-vector matrices are
 // row-major internally. Input skin matrices and glTF MAT4s are column-major.
 const unit=a=>{const d=Math.hypot(...a);return a.map(v=>v/d);};
 const [x,y,z]=unit(Array.from(up)),horizontal=Math.hypot(x,z);
 const [a,b]=horizontal?[x/horizontal,z/horizontal]:[1,0];
 const B=[1-(1-y)*a*a,-x,-(1-y)*a*b,x,y,z,-(1-y)*a*b,-z,1-(1-y)*b*b];
 const tr=m=>[m[0],m[3],m[6],m[1],m[4],m[7],m[2],m[5],m[8]];
 const mv=(m,p)=>[0,3,6].map(k=>m[k]*p[0]+m[k+1]*p[1]+m[k+2]*p[2]);
 const mm=(m,q)=>tr([0,3,6].flatMap(k=>mv(m,[q[k],q[k+1],q[k+2]]))); // m times q transposed
 const sub=(p,q)=>p.map((v,k)=>v-q[k]);
 const point=p=>mv(B,p).map(v=>v*scale);
 const local=(p,i)=>ps[i]<0?p[i]:sub(p[i],p[ps[i]]);
 const quat=m=>{
  const [a,b,c,d,e,f,g,h,i]=m;
  if(a+e+i>0)return unit([h-f,c-g,d-b,1+a+e+i]);
  if(a>=e&&a>=i)return unit([1+a-e-i,d+b,c+g,h-f]);
  if(e>=i)return unit([d+b,1-a+e-i,h+f,c-g]);
  return unit([g+c,h+f,1-a-e+i,d-b]);
 };
 const pivots=joints.map(j=>point(j.point)),ids=joints.map((_,i)=>i);
 const nodes=joints.map((j,i)=>{
  const children=ids.filter(k=>ps[k]===i);
  return {name:String(j.label||'Joint '+i).slice(0,160),translation:local(pivots,i),...(children.length?{children}:{})};
 });
 const bind=new Float32Array(n*16),tracks=joints.map(()=>({translation:new Float32Array(3*t),rotation:new Float32Array(4*t)}));
 for(const i of ids){
  const [x,y,z]=pivots[i];
  bind.set([1,0,0,0,0,1,0,0,0,0,1,0,-x,-y,-z,1],16*i);
 }
 for(let f=0;f<t;f++){
  // Undo each inverse bind in world space, then remove the parent transform.
  const world=[],rot=[],sizes=[];
  for(const i of ids){
   const m=frames[f]?.[i];
   check(m?.length===16&&m.every(Number.isFinite)&&Math.abs(m[3])+Math.abs(m[7])+Math.abs(m[11])+Math.abs(m[15]-1)<1e-5,'Invalid transform.');
   const R=[m[0],m[4],m[8],m[1],m[5],m[9],m[2],m[6],m[10]];
   const [a,b,c,d,e,h,g,j,k]=R,det=a*(e*k-h*j)-b*(d*k-h*g)+c*(d*j-e*g);
   // Small uniform changes in volume can be represented by glTF TRS in
   // any source orientation. Shear, reflection and axis scaling cannot
   // be baked through an arbitrary rotated hierarchy this way.
   const size=Math.abs(det-1)<3e-7?1:Math.cbrt(det);
   check(size>=.95&&size<=1.05,'Joint scale outside the supported range.');
   const rotation=size===1?R:R.map(v=>v/size);
   check(mm(rotation,rotation).every((v,l)=>Math.abs(v-(l%4?0:1))<1e-6),'Expected a rigid or uniformly scaled joint.');
   sizes.push(size);
   world.push(point(mv(R,joints[i].point).map((v,l)=>v+m[12+l])));
   rot.push(mm(mm(B,tr(rotation)),B));
  }
  for(const i of ids){
   const P=ps[i]<0?null:tr(rot[ps[i]]),shift=local(world,i),track=tracks[i];
   // Cancel parent expansion in the child pivot and local scale so a
   // breathing torso cannot drag a planted foot or swell its children.
   const parentSize=P?sizes[ps[i]]:1,relative=sizes[i]/parentSize;
   const v=P?mv(P,shift).map(x=>x/parentSize):shift;
   check(v.every(k=>Number.isFinite(k)&&Math.abs(k)<1e33),'Translation outside float range.');
   track.translation.set(v,3*f);
   if(Math.fround(relative)!==1){
    track.scale??=new Float32Array(3*t).fill(1);
    track.scale.fill(relative,3*f,3*f+3);
   }
   let q=quat(P?mm(P,tr(rot[i])):rot[i]);
   if(f&&q.reduce((s,c,l)=>s+c*track.rotation[(f-1)*4+l],0)<0)q=q.map(c=>-c);
   track.rotation.set(q,4*f);
  }
 }
 const accessors=[],bufferViews=[],chunks=[];
 let length=0;
 function add(data,type,width,bounds={},attribute=false){
  const bufferView=bufferViews.length;
  bufferViews.push({buffer:0,byteOffset:length,byteLength:data.byteLength,...(attribute?{target:34962}:{})});
  chunks.push(new Uint8Array(data.buffer,data.byteOffset,data.byteLength));length+=data.byteLength;
  return accessors.push({bufferView,componentType:data instanceof Uint8Array?5121:5126,count:data.length/width,type,...bounds})-1;
 }
 const p=new Float32Array(rest.length),dn=new Float32Array(rest.length),j=new Uint8Array(owners.length),w=new Float32Array(weights.length);
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(let i=0;i<rest.length;i+=3){
  const x=rest[i],y=rest[i+1],z=rest[i+2];
  for(let k=0;k<3;k++){
   p[i+k]=(B[k*3]*x+B[k*3+1]*y+B[k*3+2]*z)*scale;
   check(Number.isFinite(p[i+k]),'Invalid vertex.');
   min[k]=Math.min(min[k],p[i+k]);max[k]=Math.max(max[k],p[i+k]);
  }
  const c=i/3*4;
  let total=0,used=0;
  for(let k=c;k<c+4;k++){
   const id=owners[k],weight=weights[k];
   check(weight>=0&&weight<=1.00001&&(!weight||id<n),'Invalid skin weight.');
   if(weight>0){
    // Blended cells along a coiled tail can contribute twice to one joint.
    let slot=0;
    while(slot<used&&j[c+slot]!==id)slot++;
    if(slot===used){j[c+slot]=id;used++;}
    w[c+slot]+=weight;total+=weight;
   }
  }
  check(Math.abs(total-1)<1e-4,'Unnormalised skin weights.');
  for(let k=c;k<c+used;k++)w[k]/=total;
 }
 for(let i=0;i<p.length;i+=9){
  const ax=p[i+3]-p[i],ay=p[i+4]-p[i+1],az=p[i+5]-p[i+2];
  const bx=p[i+6]-p[i],by=p[i+7]-p[i+1],bz=p[i+8]-p[i+2];
  const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx,len=Math.hypot(nx,ny,nz);
  for(let k=i;k<i+9;k+=3){
   const d=normals?Math.hypot(normals[k],normals[k+1],normals[k+2]):0;
   if(d>0&&Number.isFinite(d)){
    for(let m=0;m<3;m++)dn[k+m]=(B[m*3]*normals[k]+B[m*3+1]*normals[k+1]+B[m*3+2]*normals[k+2])/d;
   }else if(len>0){
    dn[k]=nx/len;dn[k+1]=ny/len;dn[k+2]=nz/len;
   }else dn[k+1]=1;
  }
 }
 const attributes={
  POSITION:add(p,'VEC3',3,{min,max},true), NORMAL:add(dn,'VEC3',3,{},true),
  JOINTS_0:add(j,'VEC4',4,{},true), WEIGHTS_0:add(w,'VEC4',4,{},true)
 };
 const skin={joints:ids,skeleton:root,inverseBindMatrices:add(bind,'MAT4',16)};
 const time=Float32Array.from({length:t},(_,i)=>i/rate);
 const key=add(time,'SCALAR',1,{min:[0],max:[time[t-1]]});
 const clip={name:String(name).slice(0,200),channels:[],samplers:[]};
 for(const i of ids)for(const path of ['rotation','translation','scale']){
  if(!tracks[i][path])continue;
  const output=path==='rotation'?add(tracks[i][path],'VEC4',4):add(tracks[i][path],'VEC3',3);
  const sampler=clip.samplers.push({input:key,output,interpolation:'LINEAR'})-1;
  clip.channels.push({sampler,target:{node:i,path}});
 }
 nodes.push({name:'Orbit mesh',skin:0,mesh:0});
 const asset={version:'2.0',generator:'Orbit Adaptive 10'};
 if(credit)asset.copyright=String(credit).slice(0,8192);
 const doc={asset,scene:0,scenes:[{nodes:[root,n]}],nodes,skins:[skin],meshes:[{primitives:[{attributes,material:0}]}],
  materials:[{name:'Stone',doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[.60,.71,.79,1],metallicFactor:0,roughnessFactor:.72}}],
  animations:[clip],buffers:[{byteLength:length}],bufferViews,accessors};
 const text=new TextEncoder().encode(JSON.stringify(doc)),padded=Math.ceil(text.length/4)*4;
 const out=new Uint8Array(28+padded+length),dv=new DataView(out.buffer),put=(i,v)=>dv.setUint32(i,v,true);
 put(0,0x46546c67);put(4,2);put(8,out.length);put(12,padded);put(16,0x4e4f534a);
 out.fill(32,20,20+padded);out.set(text,20);put(20+padded,length);put(24+padded,0x004e4942);
 let cursor=28+padded;
 for(const chunk of chunks){out.set(chunk,cursor);cursor+=chunk.byteLength;}
 return out;
}
module.exports={orbitWriteAnimationGLB};
