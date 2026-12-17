// A second opinion for fused, upright meshes. Follow the two planted paths
// into a common torso and search for a separate pair of hanging arms. Return
// model-local points for the normal triangle validation and motion probes.
function orbitVolumeBiped(volume, up, points) {
  if (!volume || !up || up.length!==3) return null;
  const {nx,ny,nz,depth,step,origin}=volume;
  const dims=[nx,ny,nz], strides=[1,nx,nx*ny];
  if (!depth || depth.length!==nx*ny*nz || !(step>0)) return null;
  const zAxis=up.map(Math.abs).indexOf(Math.max(...up.map(Math.abs)));
  const sign=Math.sign(up[zAxis]);
  if (!(Math.abs(up[zAxis])>.94*Math.hypot(...up))) return null;
  const axes=[(zAxis+1)%3,(zAxis+2)%3,zAxis];
  const [width,length,height]=axes.map(a=>dims[a]);
  // Reverse a horizontal axis together with the vertical one to preserve
  // handedness when the figure was imported upside down.
  const lattice=(v,k)=>sign<0&&k ? dims[axes[k]]-1-v : v;
  const at=(x,y,z)=>x*strides[axes[0]]+lattice(y,1)*strides[axes[1]]+lattice(z,2)*strides[axes[2]];
  const toModel=p=>{
    const q=[];
    for (const [k,a] of axes.entries()) q[a]=origin[a]+step*lattice(p[k],k);
    return q;
  };
  const fromModel=p=>axes.map((a,k)=>lattice((p[a]-origin[a])/step,k));
  const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
  const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const near=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]);
  const cell=p=>{
    const x=Math.round(p[0]),y=Math.round(p[1]),z=Math.round(p[2]);
    return x>=0&&x<width&&y>=0&&y<length&&z>=0&&z<height ? depth[at(x,y,z)] : 0;
  };
  const best=(list,cost)=>{
    let pick=null, min=Infinity;
    for (const item of list) {
      const n=cost(item);
      if (n<min) { min=n; pick=item; }
    }
    return pick;
  };
  // Local maxima with a small distance cost place pivots inside a limb,
  // even when a concave contour's mean lies outside it.
  function ridge(p,r) {
    let candidate=null, score=Infinity, count=0;
    for (let x=Math.ceil(p[0]-r); x<=p[0]+r; x++)
    for (let y=Math.ceil(p[1]-r); y<=p[1]+r; y++) {
      const q=[x,y,p[2]], d=cell(q), gap=dist(q,p);
      const cost=gap-d*.75;
      if (!d || gap>r || cost>score+1e-8) continue;
      if (cost<score-1e-8) {
        score=cost; candidate=q; count=1;
      } else {
        // A plateau between two equal cells must not depend on scan order.
        const middle=mix(candidate,q,1/(count+1));
        if (cell(middle)) { candidate=middle; count++; }
      }
    }
    return candidate;
  }
  const rows=[], seen=new Uint8Array(depth.length);
  for (let z=0; z<height; z++) {
    const row=[];
    rows.push(row);
    for (let y=1; y<length-1; y++) for (let x=1; x<width-1; x++) {
      const index=at(x,y,z);
      if (!depth[index] || seen[index]) continue;
      const queue=[[x,y]];
      let sx=0,sy=0,mass=0;
      seen[index]=1;
      for (let i=0; i<queue.length; i++) {
        const [u,v]=queue[i], w=depth[at(u,v,z)]**2;
        sx+=u*w; sy+=v*w; mass+=w;
        for (const [a,b] of [[u-1,v],[u+1,v],[u,v-1],[u,v+1]]) {
          const id=at(a,b,z);
          if (seen[id] || !depth[id]) continue;
          seen[id]=1;
          queue.push([a,b]);
        }
      }
      if (queue.length<2) continue;
      let p=[sx/mass,sy/mass,z];
      if (!cell(p)) p=ridge(p,2);
      if (p) row.push({p,z,size:queue.length,mass});
    }
    row.sort((a,b)=>b.mass-a.mass);
  }
  const floor=rows.findIndex(row=>row.length>0);
  const top=rows.findLastIndex(row=>row.length>0);
  const h=top-floor+1;
  if (floor<0 || h<18) return null;
  const level=t=>floor+Math.round(t*(h-1));
  const stepLimit=Math.max(2,h*.09);
  const minArea=Math.max(2,h*h*.0015);
  const supports=row=>{
    const parts=row.filter(c=>c.size>=minArea);
    if (parts.length<2 || (parts[2] && parts[2].size>parts[1].size*.5)) return null;
    const span=dist(parts[0].p,parts[1].p);
    return span>.1*h && span<.75*h ? parts.slice(0,2) : null;
  };
  const anchor=level(.1);
  const pair=supports(rows[anchor]);
  if (!pair) return null;
  const legs=pair.map(p=>[p]);
  // Keep the feet distinct. An early merge, extra planted pair or a prop
  // with no continuation toward the hips makes the proposal ambiguous.
  for (let z=anchor-1; z>=floor; z--) {
    const feet=supports(rows[z]);
    if (!feet) break;
    const next=legs.map(l=>best(feet,c=>dist(c.p,l[0].p)));
    if (next[0]===next[1] || next.some((c,i)=>dist(c.p,legs[i][0].p)>stepLimit*1.5)) break;
    legs.forEach((l,i)=>l.unshift(next[i]));
  }
  if (legs[0][0].z>level(.05)) return null;
  let join=anchor+1;
  for (; join<=level(.58); join++) {
    const next=legs.map(l=>{
      const prev=l.at(-1);
      return best(rows[join],c=>c.size<minArea || dist(c.p,prev.p)>stepLimit ?
        Infinity : dist(c.p,prev.p)+.6*Math.abs(Math.log(c.size/prev.size)));
    });
    if (!next[0] || !next[1] || next[0]===next[1]) break;
    legs.forEach((l,i)=>l.push(next[i]));
  }
  if (join<level(.30) || join>level(.58)) return null;
  const middle=mix(legs[0].at(-1).p,legs[1].at(-1).p,.5);
  const core=[];
  let center=middle;
  for (let z=join; z<=level(.90); z++) {
    const c=best(rows[z],p=>dist(p.p,center)-Math.sqrt(p.mass)*.45);
    if (!c || c.size<minArea*2 || dist(c.p,center)>h*.17) return null;
    core[z]=c;
    center=c.p;
  }
  const hips=core[join].p;
  const chest=core[level(.75)].p;
  let head=core[level(.90)].p;
  // Preserve a plausible upper landmark when the crest or a mantle
  // otherwise dominates the centre of the highest slice.
  if (points?.[2]) {
    const prior=fromModel(points[2]);
    if (cell(prior) && prior[2]>=level(.80) && near(prior,head)<.18*h) head=mix(head,prior,.65);
  }
  const tracks=[];
  for (let z=join; z<=level(.84); z++) {
    for (const part of rows[z]) {
      if (part===core[z] || part.size<minArea || part.size>core[z].size*.65) continue;
      const span=dist(part.p,core[z].p);
      if (span<h*.105 || span>h*.57) continue;
      const path=best(tracks,l=>{
        const prev=l.at(-1);
        const gap=dist(prev.p,part.p);
        return prev.z!==z-1 || gap>stepLimit ? Infinity : gap;
      });
      if (path) path.push(part);
      else tracks.push([part]);
    }
  }
  const arms=tracks.filter(l=>l.length>=Math.max(4,.12*h) && l.at(-1).z>=level(.62))
    .sort((a,b)=>b.length-a.length);
  if (arms.length!==2) return null;
  const axis=arms.map(l=>l.at(-1).p);
  if (dist(...axis)<.24*h || dist(mix(...axis,.5),chest)>.18*h) return null;
  const order=(a,b,fwd)=>(b[1]-a[1])*fwd[0]-(b[0]-a[0])*fwd[1];
  let forward=[head[0]-hips[0],head[1]-hips[1]];
  if (Math.hypot(...forward)<h*.07) {
    const toes=mix(legs[0][0].p,legs[1][0].p,.5);
    const ankles=mix(pair[0].p,pair[1].p,.5);
    forward=[toes[0]-ankles[0],toes[1]-ankles[1]];
  }
  if (Math.hypot(...forward)<.45) return null;
  if (order(...axis,forward)<0) arms.reverse();
  if (order(legs[0][0].p,legs[1][0].p,forward)<0) legs.reverse();

  const inside=(a,b)=>{
    let support=0;
    for (let i=1; i<=7; i++) if (cell(mix(a,b,i/8))) support++;
    return support;
  };
  // Trilinear clearance reduces ties along a one-voxel-wide shin.
  const quality=(a,b)=>{
    let score=0;
    for(let i=1;i<=7;i++){
      const p=mix(a,b,i/8), q=p.map(Math.floor);
      const [dx,dy,dz]=p.map((v,k)=>v-q[k]);
      for(let k=0;k<8;k++){
        const weight=(k&1?dx:1-dx)*(k&2?dy:1-dy)*(k&4?dz:1-dz);
        score+=weight*Math.min(1.5,cell([q[0]+(k&1),q[1]+((k>>1)&1),q[2]+(k>>2)]));
      }
    }
    return score;
  };
  const guide=[hips,chest,head];
  guide[13]=core[Math.round((join+chest[2])*.5)].p;
  guide[14]=mix(chest,head,.5);
  const coverage=[];
  for (let i=0; i<2; i++) {
    const leg=legs[i], arm=arms[i], toe=leg[0].p;
    const hip=leg.at(-1).p;
    // Select two straight bones through a bent or digitigrade track by
    // maximising the worse of their interior supports.
    const options=[];
    const ankles=leg.flatMap((c,k)=>k===0?[c.p]:[.25,.5,.75,1].map(t=>mix(leg[k-1].p,c.p,t)));
    const knees=leg.flatMap((c,k)=>k===0?[c.p]:[mix(leg[k-1].p,c.p,.5),c.p]);
    for (const ankle of ankles) {
      if (!cell(ankle) || ankle[2]<level(.065) || ankle[2]>floor+.145*(h-1) || ankle[2]<=toe[2]) continue;
      for (const knee of knees) {
        if (knee[2]-ankle[2]<.07*h || hip[2]-knee[2]<.07*h) continue;
        const a=quality(ankle,knee), b=quality(knee,hip), foot=quality(ankle,toe);
        const cost=Math.abs(knee[2]-(hip[2]+ankle[2])*.5)+Math.abs(ankle[2]-anchor);
        options.push({ankle,knee,score:Math.min(a,b)*2+a+b+foot-cost*.4});
      }
    }
    const lower=best(options,o=>-o.score);
    if (!lower) return null;
    guide[9+2*i]=lower.knee;
    guide[10+2*i]=lower.ankle;
    guide[17+i]=hip;
    guide[21+i]=toe;

    const root=arm.at(-1).p;
    const target=mix(root,chest,.14);
    target[2]=Math.min(level(.865),root[2]+Math.round(.125*h));
    const shoulder=ridge(target,2) ?? root;
    const path=arm.map(p=>p.p).reverse();
    // Continue the distal path briefly through a contact with the body.
    // A narrow held item must not turn into a second forearm.
    const extra=Math.max(1,Math.round(h*.065));
    for (let j=0;j<extra;j++) {
      const tip=path.at(-1), prev=path.at(-2);
      const predicted=mix(prev,tip,1.6);
      predicted[2]=tip[2]-1;
      const next=ridge(predicted,stepLimit*.72);
      if (!next || dist(next,tip)>stepLimit) break;
      path.push(next);
    }
    const palm=path.at(-1);
    const elbow=best(path.slice(1,-2),p=>{
      const a=inside(shoulder,p), b=inside(p,palm);
      return -Math.min(a,b)-.3*(a+b)+.6*Math.abs(near(p,shoulder)-near(p,palm));
    });
    if (!elbow) return null;
    const wrist=path[Math.round((path.indexOf(elbow)+path.length-1)*.5)];
    guide[3+3*i]=shoulder;
    guide[4+3*i]=elbow;
    guide[5+3*i]=wrist;
    guide[19+i]=palm;
    const collar=mix(chest,shoulder,.5);
    // In a hunch the straight shoulder-to-chest link can leave the body
    // around the armpit. Search the surrounding solid for an inside bridge.
    const bridges=[];
    const range=Math.max(1,Math.round(h*.085));
    for(let x=-range;x<=range;x++) for(let y=-range;y<=range;y++)
    for(let z=-range;z<=range;z++){
      const p=[collar[0]+x,collar[1]+y,collar[2]+z];
      if(cell(p))bridges.push(p);
    }
    guide[15+i]=best(bridges,p=>near(p,collar)*.6-cell(p)*.5-
      Math.min(inside(chest,p),inside(p,shoulder))*2)??collar;
    for (const chain of [[shoulder,elbow,wrist,palm],[hip,lower.knee,lower.ankle,toe]]) {
      for (let j=1;j<chain.length;j++) coverage.push(inside(chain[j-1],chain[j])/7);
    }
  }
  const mean=coverage.reduce((s,v)=>s+v,0)/coverage.length;
  if (mean<.75 || Math.min(...coverage)<.3) return null;
  return {points:guide.map(toModel),coverage:mean};
}

if (typeof module !== 'undefined') module.exports={orbitVolumeBiped};
