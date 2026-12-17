// Cluster connected edges on the original signed 16-bit scene lattice.
// A separate island in the same cell must never be joined to its neighbour.
// Keep coincident chart borders fixed, even when the sides use different UVs.
function reduceProp13(position, normal, uv, index, detail) {
  const n=position.length/3;
  if(n<500||index.length<3000||index.length%3||normal.length!==position.length||uv.length!==n*2)return null;
  const cells=detail==='near'?44:22;
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
  for(let i=0;i<position.length;i+=3){
    const x=position[i],y=position[i+1],z=position[i+2];
    x0=Math.min(x0,x);y0=Math.min(y0,y);z0=Math.min(z0,z);
    x1=Math.max(x1,x);y1=Math.max(y1,y);z1=Math.max(z1,z);
  }
  const span=Math.max(x1-x0,y1-y0,z1-z0);
  if(!(span>0&&span<=2.19))return null;
  // Retain enough cross sections on thin props such as roots and trunks.
  const axis=extent=>(Math.max(cells*extent/span,detail==='near'?15:8)-.001)/Math.max(.000001,extent);
  const sx=axis(x1-x0),sy=axis(y1-y0),sz=axis(z1-z0);
  const parent=new Int32Array(n),cell=new Int32Array(n);
  let capacity=1;
  while(capacity<2*n)capacity*=2;
  const table=new Uint32Array(capacity);
  for(let i=0;i<n;i++){
    const a=i*3,x=position[a],y=position[a+1],z=position[a+2];
    parent[i]=i;
    cell[i]=Math.floor((x-x0)*sx)+64*Math.floor((y-y0)*sy)+4096*Math.floor((z-z0)*sz);
    let slot=(Math.imul(Math.round(x*30000),73856093)^Math.imul(Math.round(y*30000),19349663)^Math.imul(Math.round(z*30000),83492791))&(capacity-1);
    while(table[slot]){
      const j=table[slot]-1,b=j*3;
      if(x===position[b]&&y===position[b+1]&&z===position[b+2]){
        cell[i]=cell[j]=-1;
        break;
      }
      slot=(slot+1)&(capacity-1);
    }
    if(!table[slot])table[slot]=i+1;
  }
  function root(i){
    while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}
    return i;
  }
  function join(i,j){
    if(cell[i]<0||cell[i]!==cell[j])return;
    const a=root(i),b=root(j);
    if(a===b)return;
    const u=3*a,v=3*b;
    if(normal[u]*normal[v]+normal[u+1]*normal[v+1]+normal[u+2]*normal[v+2]<.62)return;
    if(Math.abs(uv[2*a]-uv[2*b])>.15||Math.abs(uv[2*a+1]-uv[2*b+1])>.15)return;
    parent[Math.max(a,b)]=Math.min(a,b);
  }
  for(let i=0;i<index.length;i+=3){
    const a=index[i],b=index[i+1],c=index[i+2];
    if(a>=n||b>=n||c>=n)return null;
    join(a,b);join(b,c);join(c,a);
  }
  let count=0;cell.fill(-1);
  for(let i=0;i<n;i++){
    const p=root(i);
    if(cell[p]===-1)cell[p]=count++;
    cell[i]=cell[p];
  }
  if(count>=n*.87)return null;
  const newIndex=count>65535?new Uint32Array(index.length):new Uint16Array(index.length);
  let end=0;
  for(let i=0;i<index.length;i+=3){
    const a=cell[index[i]],b=cell[index[i+1]],c=cell[index[i+2]];
    if(a===b||a===c||b===c)continue;
    newIndex[end++]=a;newIndex[end++]=b;newIndex[end++]=c;
  }
  if(end<12||end>.86*index.length)return null;
  const pos=new Float32Array(count*3),norm=new Float32Array(count*3),tex=new Float32Array(count*2);
  const weights=new Uint32Array(count);
  for(let i=0;i<n;i++){
    const a=cell[i],b=3*a,c=3*i;
    weights[a]++;
    for(let j=0;j<3;j++){pos[b+j]+=position[c+j];norm[b+j]+=normal[c+j];}
    tex[a*2]+=uv[i*2];tex[a*2+1]+=uv[i*2+1];
  }
  for(let a=0;a<count;a++){
    const b=3*a,w=weights[a],len=Math.sqrt(norm[b]**2+norm[b+1]**2+norm[b+2]**2);
    for(let j=0;j<3;j++){pos[b+j]/=w;norm[b+j]/=len||1;}
    tex[a*2]/=w;tex[a*2+1]/=w;
  }
  return {position:pos,normal:norm,uv:tex,index:newIndex.slice(0,end)};
}
function simplifyScenery13(geometry,classHint){
  const a=geometry.attributes;
  if(!geometry.index||!a.position||!a.normal||!a.uv)return null;
  const r=reduceProp13(a.position.array,a.normal.array,a.uv.array,geometry.index.array,classHint);
  if(!r)return null;
  const g=new Ce();
  for(const key of ['position','normal','uv'])g.setAttribute(key,new Oe(r[key],key==='uv'?2:3));
  g.setIndex(new Oe(r.index,1));
  g.boundingSphere=geometry.boundingSphere?.clone()||null;
  g.boundingBox=geometry.boundingBox?.clone()||null;
  return g;
}
if (typeof module !== 'undefined') module.exports={reduceProp13};
