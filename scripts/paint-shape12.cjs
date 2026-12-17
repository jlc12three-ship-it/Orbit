// Optional fallback for an unlabelled connected sculpt. Components above a
// geodesic threshold form a tree. A branch is paintable when it has a large
// exposed area and a small attachment loop, independent of the mesh's up axis.
function classifyShape12({positions:p, index, shellIds, bodyId=0}) {
  if (!p || p.length % 3) return null;
  const n=p.length/3, corners=index?index.length:n;
  if (n<100 || n>3000000 || corners<300 || corners>9000000 || corners%3 ||
      (shellIds && shellIds.length!==n)) return null;
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
  let included=0;
  for(let i=0;i<n;i++){
    if(shellIds && shellIds[i]!==bodyId)continue;
    const x=p[3*i],y=p[3*i+1],z=p[3*i+2];
    x0=Math.min(x0,x);y0=Math.min(y0,y);z0=Math.min(z0,z);
    x1=Math.max(x1,x);y1=Math.max(y1,y);z1=Math.max(z1,z);included++;
  }
  const span=Math.max(x1-x0,y1-y0,z1-z0);
  if(included<100 || !(span>0) || !Number.isFinite(span) ||
     Math.min(x1-x0,y1-y0,z1-z0)<span*.018)return null;
  const pointAt=i=>index?index[i]:i;
  if(index)for(let i=0;i<corners;i++)
    if(!Number.isInteger(index[i])||index[i]<0||index[i]>=n)return null;
  function root(par,a){
    while(par[a]!==a){par[a]=par[par[a]];a=par[a];}
    return a;
  }
  // Exact welding preserves thin gaps. Collapse only connected edges within
  // the same small grid cell. Close fingers in different shells stay separate.
  const node=new Int32Array(n).fill(-1);
  function coarsen(){
    const slots=2**Math.ceil(Math.log2(included*1.35));
    const hash=new Uint32Array(slots);
    let distinct=0;
    const scale=1073741824/span;
    for(let i=0;i<n;i++){
      if(shellIds && shellIds[i]!==bodyId)continue;
      const x=p[3*i],y=p[3*i+1],z=p[3*i+2];
      let key=Math.imul((x-x0)*scale,73856093)^Math.imul((y-y0)*scale,19349663)^Math.imul((z-z0)*scale,83492791);
      key=Math.imul(key^(key>>>16),0x7feb352d);
      let h=(key^(key>>>15))&(slots-1),probes=0;
      while(hash[h]){
        const j=hash[h]-1;
        if(p[j*3]===x&&p[j*3+1]===y&&p[j*3+2]===z)break;
        if(++probes>384)return 0;
        h=(h+1)&(slots-1);
      }
      if(hash[h])node[i]=node[hash[h]-1];
      else{hash[h]=i+1;node[i]=distinct++;}
    }
    if(distinct<100)return 0;
    const parent=new Int32Array(distinct),cell=new Int32Array(distinct);
    for(let i=0;i<distinct;i++)parent[i]=i;
    const width=104/span;
    for(let i=0;i<n;i++)if(node[i]>=0){
      const x=Math.floor((p[3*i]-x0)*width),y=Math.floor((p[3*i+1]-y0)*width),z=Math.floor((p[3*i+2]-z0)*width);
      cell[node[i]]=x+(y<<7)+(z<<14);
    }
    const link=(a,b)=>{if(a!==b&&cell[a]===cell[b])parent[root(parent,a)]=root(parent,b);};
    for(let i=0;i<corners;i+=3){
      const a=node[pointAt(i)],b=node[pointAt(i+1)],c=node[pointAt(i+2)];
      if(a<0||b<0||c<0)continue;
      link(a,b);link(b,c);link(c,a);
    }
    cell.fill(-1);
    let count=0;
    for(let i=0;i<n;i++)if(node[i]>=0){
      const k=root(parent,node[i]);
      if(cell[k]<0)cell[k]=count++;
      node[i]=cell[k];
    }
    return count;
  }
  const m=coarsen();
  if(m<100||m>200000)return null;
  const doubles=()=>new Float64Array(m),ints=()=>new Int32Array(m);
  const x=doubles(),y=doubles(),z=doubles(),area=doubles(),degree=ints();
  function graph(){
    // Triangle area, rather than duplicated corner count, drives all scores.
    let edges=0;
    const valid=new Uint8Array(corners/3);
    for(let i=0;i<corners;i+=3){
      const u=pointAt(i),v=pointAt(i+1),w=pointAt(i+2),a=node[u],b=node[v],c=node[w];
      if(a<0||b<0||c<0)continue;
      const ax=(p[3*v]-p[3*u])/span,ay=(p[3*v+1]-p[3*u+1])/span,az=(p[3*v+2]-p[3*u+2])/span;
      const bx=(p[3*w]-p[3*u])/span,by=(p[3*w+1]-p[3*u+1])/span,bz=(p[3*w+2]-p[3*u+2])/span;
      const d=Math.sqrt((ay*bz-az*by)**2+(az*bx-ax*bz)**2+(ax*by-ay*bx)**2)/6;
      if(!(d>1e-18))continue;
      valid[i/3]=1;
      for(let k=i;k<i+3;k++){
        const j=pointAt(k),h=node[j];
        x[h]+=d*((p[j*3]-x0)/span-.5);y[h]+=d*((p[j*3+1]-y0)/span-.5);z[h]+=d*((p[j*3+2]-z0)/span-.5);
        area[h]+=d;
      }
      if(a!==b){degree[a]++;degree[b]++;edges+=2;}
      if(b!==c){degree[b]++;degree[c]++;edges+=2;}
      if(c!==a){degree[c]++;degree[a]++;edges+=2;}
    }
    if(edges>8000000)return null;
    const offset=new Int32Array(m+1);
    for(let i=0;i<m;i++){
      if(area[i]){x[i]/=area[i];y[i]/=area[i];z[i]/=area[i];}
      offset[i+1]=offset[i]+degree[i];
    }
    const ids=new Int32Array(edges),write=offset.slice();
    function connect(a,b){
      if(a===b)return;
      ids[write[a]++]=b;ids[write[b]++]=a;
    }
    for(let i=0;i<corners;i+=3){
      if(!valid[i/3])continue;
      const a=node[pointAt(i)],b=node[pointAt(i+1)],c=node[pointAt(i+2)];
      connect(a,b);connect(b,c);connect(c,a);
    }
    // Compact duplicate edges in place, including nonmanifold fans.
    let pos=0;
    const seen=ints().fill(-1);
    for(let a=0;a<m;a++){
      const start=offset[a];offset[a]=pos;
      for(let k=start;k<offset[a+1];k++){
        const b=ids[k];
        if(seen[b]===a)continue;
        ids[pos++]=b;seen[b]=a;
      }
    }
    offset[m]=pos;
    return {offset,ids};
  }
  const g=graph();if(!g)return null;
  const {offset,ids:adj}=g;
  // Ignore disconnected scraps elsewhere in the same source material.
  const queue=ints(),component=ints().fill(-1);
  let anchor=-1,total=0,sx=0,sy=0,sz=0,priority=0;
  for(let i=0;i<m;i++)if(component[i]===-1&&area[i]>0){
    let count=1,A=0,X=0,Y=0,Z=0;
    component[i]=i;queue[0]=i;
    for(let j=0;j<count;j++){
      const a=queue[j],w=area[a];A+=w;X+=w*x[a];Y+=w*y[a];Z+=w*z[a];
      for(let k=offset[a];k<offset[a+1];k++){
        const b=adj[k];if(component[b]===-1){component[b]=i;queue[count++]=b;}
      }
    }
    // A low-detail pedestal may have more area than the sculpt. Prefer
    // bodies with both substantial area and many occupied cells.
    const strength=A*Math.sqrt(count);
    if(strength>priority){priority=strength;total=A;sx=X/A;sy=Y/A;sz=Z/A;anchor=i;}
  }
  if(anchor===-1||!(total>1e-6))return null;
  const distance=doubles().fill(Infinity);
  function distances(){
    // Multi-source Dijkstra from the central fifth of the surface, measured
    // by area. Reduces the single-source bias towards one side of the trunk.
    const hist=new Float64Array(256),rank=ints(),heap=new Int32Array(m+1);
    let size=0,used=0;
    for(let a=0;a<m;a++)if(component[a]===anchor){
      const d=Math.sqrt((x[a]-sx)**2+(y[a]-sy)**2+(z[a]-sz)**2);
      distance[a]=d;hist[Math.min(255,Math.floor(d*192))]+=area[a];
    }
    let threshold=0,mass=0;
    while(threshold<256 && mass<total*.22)mass+=hist[threshold++];
    function insert(a){
      let j=rank[a]||++size;
      while(j>1&&distance[heap[j>>1]]>distance[a]){
        heap[j]=heap[j>>1];rank[heap[j]]=j;j>>=1;
      }
      heap[j]=a;rank[a]=j;
    }
    for(let a=0;a<m;a++){
      if(distance[a]<threshold/192)insert(a);
      else distance[a]=Infinity;
    }
    while(size){
      const a=heap[1],last=heap[size--];
      queue[used++]=a;rank[a]=-1;
      if(size){
        let j=1;
        while(2*j<=size){
          let h=j*2;
          if(h<size&&distance[heap[h+1]]<distance[heap[h]])h++;
          if(distance[heap[h]]>=distance[last])break;
          heap[j]=heap[h];rank[heap[j]]=j;j=h;
        }
        heap[j]=last;rank[last]=j;
      }
      for(let k=offset[a];k<offset[a+1];k++){
        const b=adj[k];if(rank[b]===-1)continue;
        const next=distance[a]+Math.sqrt((x[a]-x[b])**2+(y[a]-y[b])**2+(z[a]-z[b])**2);
        if(next<distance[b]){distance[b]=next;insert(b);}
      }
    }
    return used;
  }
  const used=distances();
  if(used<100)return null;
  // Sweep inward. Each component records the moments of all edges crossing
  // its attachment, so the RMS cut radius can be evaluated in constant time.
  const parent=ints().fill(-1),up=ints().fill(-1),peak=doubles(),mass=doubles(),count=ints();
  const mx=doubles(),my=doubles(),mz=doubles(),m2=doubles(),score=doubles(),sizes=ints();
  for(let i=used-1;i>=0;i--){
    const a=queue[i];parent[a]=a;mass[a]=area[a];peak[a]=distance[a];sizes[a]=1;
    for(let k=offset[a];k<offset[a+1];k++){
      const b=adj[k],active=parent[b]!==-1;
      if(active){
        const r=root(parent,b);
        if(r!==a){
          parent[r]=a;up[r]=a;
          mx[a]+=mx[r];my[a]+=my[r];mz[a]+=mz[r];m2[a]+=m2[r];
          count[a]+=count[r];mass[a]+=mass[r];sizes[a]+=sizes[r];
          peak[a]=Math.max(peak[a],peak[r]);
        }
      }
      const X=(x[a]+x[b])/2,Y=(y[a]+y[b])/2,Z=(z[a]+z[b])/2;
      const sign=active?-1:1;
      count[a]+=sign;mx[a]+=sign*X;my[a]+=sign*Y;mz[a]+=sign*Z;m2[a]+=sign*(X*X+Y*Y+Z*Z);
    }
    if(count[a]<6||sizes[a]<24||mass[a]<total*.006||mass[a]>total*.32)continue;
    const radius=Math.sqrt(Math.max(0,m2[a]/count[a]-(mx[a]**2+my[a]**2+mz[a]**2)/count[a]**2)+.00008);
    const length=peak[a]-distance[a], slender=length/radius,ratio=mass[a]/(radius*radius);
    if(length>.07&&slender>1.6&&ratio>8.5)score[a]=Math.sqrt(mass[a]/total)*Math.min(7,slender)*Math.min(30,ratio);
  }
  // Number the merge tree in preorder. Intersecting candidates are always
  // nested, so disjoint intervals enforce one paint ID per attachment.
  const start=ints(),cursor=ints();
  for(let i=0;i<used;i++){
    const a=queue[i],b=up[a];
    if(b!==-1){start[a]=cursor[b];cursor[b]+=sizes[a];}
    cursor[a]=start[a]+1;
  }
  const selected=[];let coverage=0;
  const ordered=Array.from(queue.subarray(0,used)).filter(a=>score[a]>0).sort((a,b)=>score[b]-score[a]||a-b);
  for(const a of ordered){
    if(coverage+mass[a]/total>.72)continue;
    if(selected.some(b=>start[a]<start[b]+sizes[b]&&start[b]<start[a]+sizes[a]))continue;
    selected.push(a);coverage+=mass[a]/total;
    if(selected.length===8)break;
  }
  if(!selected.length)return null;
  const labels=new Uint8Array(m);
  const parts=[{key:'body',label:'Body',confidence:.5,count:0}];
  for(const a of selected){
    labels[a]=parts.length;
    parts.push({key:'branch',label:'Branch '+parts.length,confidence:Math.min(.72,.42+score[a]*.009),count:0});
  }
  for(let i=0;i<used;i++){
    const a=queue[i];
    if(!labels[a]&&up[a]!==-1)labels[a]=labels[up[a]];
  }
  // A single smoothing pass removes serrations from sparse triangulation.
  // Limit the transition to a narrow geodesic band on the same connected
  // surface. Neighbouring but physically separate limbs never cross-fade.
  const original=labels.slice(), votes=new Float64Array(parts.length);
  const alternateNodes=new Uint8Array(m),fade=new Uint8Array(m);
  for(let pass=0;pass<2;pass++){
    const source=pass===0?original:labels;
    for(let i=0;i<used;i++){
      const a=queue[i],id=source[a];
      let border=false;
      for(let k=offset[a];k<offset[a+1];k++)if(source[adj[k]]!==id){border=true;break;}
      if(!border)continue;
      votes.fill(0);
      let weight=0,other=id;
      for(let k=offset[a];k<offset[a+1];k++){
        const b=adj[k],label=source[b];
        const scale=Math.sqrt((x[a]-x[b])**2+(y[a]-y[b])**2+(z[a]-z[b])**2);
        const w=1/Math.max(.004,scale);
        votes[label]+=w;weight+=w;
        if(label!==id&&(other===id||votes[label]>votes[other]))other=label;
      }
      if(pass===0){
        if(votes[other]>.56*weight)labels[a]=other;
      }else{
        alternateNodes[a]=other;
        fade[a]=Math.min(127,Math.round(238*votes[other]/weight));
      }
    }
  }
  const centers=parts.map(()=>({x:0,y:0,z:0,mass:0,radius:0}));
  for(let i=0;i<used;i++){
    const a=queue[i],c=centers[labels[a]],w=area[a];
    c.x+=w*x[a];c.y+=w*y[a];c.z+=w*z[a];c.mass+=w;
  }
  for(const c of centers){
    if(!c.mass)return null;
    c.x=c.x/c.mass-sx;c.y=c.y/c.mass-sy;c.z=c.z/c.mass-sz;
    c.radius=Math.hypot(c.x,c.y,c.z);
  }
  // A capsule, cone or long pipe also has geodesically distant tips. With
  // one or two cuts require the central surface to spread noticeably wider
  // than a cut, measured across the direction towards the distant region.
  if(selected.length<=2){
    const c=centers[0];
    let wider=false;
    for(let b=1;b<centers.length;b++){
      const p=centers[b],u=selected[b-1];
      const X=p.x-c.x,Y=p.y-c.y,Z=p.z-c.z,len2=X*X+Y*Y+Z*Z;
      if(len2<1e-12)continue;
      let cross=0;
      for(let i=0;i<used;i++){
        const a=queue[i];if(labels[a])continue;
        const dx=x[a]-sx-c.x,dy=y[a]-sy-c.y,dz=z[a]-sz-c.z;
        cross+=area[a]*(dx*dx+dy*dy+dz*dz-(dx*X+dy*Y+dz*Z)**2/len2);
      }
      const neck2=m2[u]/count[u]-(mx[u]**2+my[u]**2+mz[u]**2)/count[u]**2;
      if(cross/c.mass>1.50*neck2){wider=true;break;}
    }
    if(!wider)return null;
  }
  // Attach a shared palette slot to a plausible symmetric pair. IDs remain
  // separate for one-sided edits. The score never invents an anatomical name.
  let slot=0;
  for(let a=1;a<parts.length;a++){
    if(parts[a].tone!==undefined)continue;
    parts[a].tone=slot++;
    const p=centers[a],u=selected[a-1];
    let best=.44,match=-1;
    for(let b=a+1;b<parts.length;b++){
      if(parts[b].tone!==undefined)continue;
      const q=centers[b],v=selected[b-1];
      if(Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)<.48*(p.radius+q.radius))continue;
      const diff=Math.abs(Math.log(p.mass/q.mass))+
        Math.abs(Math.log((peak[u]-distance[u])/(peak[v]-distance[v])))+
        Math.abs(Math.log((p.radius+.01)/(q.radius+.01)));
      if(diff<best){best=diff;match=b;}
    }
    if(match!==-1)parts[match].tone=parts[a].tone;
  }
  const ids=new Uint8Array(n),alternate=new Uint8Array(n),mix=new Uint8Array(n);
  for(let i=0;i<n;i++){
    const a=node[i],label=a===-1?0:labels[a];
    ids[i]=label;parts[label].count++;
    if(a!==-1&&fade[a]){alternate[i]=alternateNodes[a];mix[i]=fade[a];}
    else alternate[i]=label;
  }
  return {ids,parts,alternate,mix};
}

if (typeof module!=='undefined'&&module.exports)module.exports={classifyShape12};
