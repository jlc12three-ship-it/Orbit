// Geometric votes from projected silhouettes. No renderer state or dependencies,
// so the same routine runs in both the scanner and headless checks. These are
// strength-of-evidence scores, not probabilities. Missing evidence abstains.
function orbitAnatomyVotes(positions, up = [0,0,1]) {
  const result = {biped:0, quadruped:0, tail:.5, reason:'No stable support pattern'};
  const p=positions;
  if (!p || p.length<9 || p.length%9 || !up) return result;
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const unit=a=>{const len=Math.sqrt(dot(a,a));return a.map(v=>v/len);};
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const axis=unit([up[0]??up.x,up[1]??up.y,up[2]??up.z]);
  if (!axis.every(Number.isFinite)) return result;
  const u=unit(cross(Math.abs(axis[1])<.8?[0,1,0]:[0,0,1],axis)),v=cross(axis,u);
  const direction=(x,y)=>unit(u.map((a,i)=>a*x+v[i]*y));
  const proj=(i,d)=>p[i]*d[0]+p[i+1]*d[1]+p[i+2]*d[2];
  let minX=Infinity,minY=Infinity,bottom=Infinity,maxX=-Infinity,maxY=-Infinity,top=-Infinity;
  for (let i=0;i<p.length;i+=3) {
    const x=proj(i,u),y=proj(i,v),z=proj(i,axis);
    minX=Math.min(minX,x);maxX=Math.max(maxX,x);
    minY=Math.min(minY,y);maxY=Math.max(maxY,y);
    bottom=Math.min(bottom,z);top=Math.max(top,z);
  }
  const h=top-bottom, w=maxX-minX, d=maxY-minY;
  if (!(h>0) || !Number.isFinite(w+d+h) || Math.min(w,d)<.01*h || Math.max(w,d)>3.5*h) return result;
  const scale=Math.min(104/h,220/Math.max(w,d));
  const W=Math.ceil(w*scale)+9,H=Math.ceil(d*scale)+9,size=W*H;
  const levels=10, first=.045, pitch=.025;
  const image=new Uint8Array(size*levels);
  const x=new Float64Array(3),y=new Float64Array(3),z=new Float64Array(3);
  let remaining=6000000;
  // Intersect every relevant face, including long facets without any vertex
  // in the slice. One pixel of closure bridges small gaps on fragmented scans.
  for(let i=0;i<p.length;i+=9){
    const a=((proj(i,axis)-bottom)/h-first)/pitch;
    const b=((proj(i+3,axis)-bottom)/h-first)/pitch;
    const c=((proj(i+6,axis)-bottom)/h-first)/pitch;
    const from=Math.max(0,Math.ceil(Math.min(a,b,c))),to=Math.min(levels-1,Math.floor(Math.max(a,b,c)));
    if(from>to)continue;
    z[0]=a;z[1]=b;z[2]=c;
    for(let k=0;k<3;k++){
      x[k]=(proj(i+3*k,u)-minX)*scale+4;
      y[k]=(proj(i+3*k,v)-minY)*scale+4;
    }
    for(let row=from;row<=to;row++){
      let ax=0,ay=0,bx=0,by=0,n=0;
      for(let k=0;k<3;k++){
        const m=(k+1)%3;
        if((z[k]>row)===(z[m]>row))continue;
        const t=(row-z[k])/(z[m]-z[k]);
        const tx=x[k]+t*(x[m]-x[k]),ty=y[k]+t*(y[m]-y[k]);
        if(n++){bx=tx;by=ty;}else{ax=tx;ay=ty;}
      }
      if(n!==2)continue;
      const steps=Math.max(1,Math.ceil(Math.max(Math.abs(ax-bx),Math.abs(ay-by))));
      // Pathological soups of repeated, model-spanning facets must not
      // monopolise the UI. An incomplete cross-section cannot cast a vote.
      remaining-=steps+1;
      if(remaining<0)return result;
      for(let s=0;s<=steps;s++){
        const k=row*size+Math.round(ay+(by-ay)*s/steps)*W+Math.round(ax+(bx-ax)*s/steps);
        for(let l=k-W;l<=k+W;l+=W)image[l-1]=image[l]=image[l+1]=1;
      }
    }
  }
  const queue=new Int32Array(size);
  const neighbours=[-1,1,W,-W,W-1,W+1,-W+1,-W-1];
  const pairs=[],quads=[];
  const lengths=[];
  for(let row=0;row<levels;row++){
    const mask=image.subarray(row*size,(row+1)*size);
    // Exterior flood fills the complement of each silhouette. The empty
    // border connects the end of each row to the next without crossing ink.
    queue[0]=0;mask[0]=2;
    let head=0,tail=1;
    while(head<tail){
      const k=queue[head++];
      for(let i=0;i<4;i++){
        const t=k+neighbours[i];
        if(mask[t]===0){queue[tail++]=t;mask[t]=2;}
      }
    }
    const blobs=[];
    for(let k=0;k<size;k++){
      if(mask[k]===2)continue;
      queue[0]=k;mask[k]=2;head=0;tail=1;
      let cx=0,cy=0;
      while(head<tail){
        const id=queue[head++];
        cx+=id%W;cy+=Math.floor(id/W);
        for(let j=0;j<8;j++){
          const t=id+neighbours[j];
          if(mask[t]!==2){queue[tail++]=t;mask[t]=2;}
        }
      }
      if(tail>=12)blobs.push({x:((cx/tail-4)/scale)/h,y:((cy/tail-4)/scale)/h,area:tail});
    }
    blobs.sort((a,b)=>b.area-a.area);
    const feet=blobs.filter(b=>b.area>=blobs[0].area*.22);
    lengths.push(feet.length);
    if(feet.length!==2&&feet.length!==4)continue;
    if(feet[0].area>3.5*feet.at(-1).area || feet[0].area>.105*(scale*h)**2)continue;
    const center=k=>feet.reduce((s,f)=>s+f[k],0)/feet.length;
    const mx=center('x'),my=center('y');
    let xx=0,yy=0,xy=0;
    for(const f of feet){xx+=(f.x-mx)**2;yy+=(f.y-my)**2;xy+=(f.x-mx)*(f.y-my);}
    const theta=.5*Math.atan2(2*xy,xx-yy);
    const tx=Math.cos(theta),ty=Math.sin(theta);
    const along=feet.map(f=>(f.x-mx)*tx+(f.y-my)*ty);
    const across=feet.map(f=>-(f.x-mx)*ty+(f.y-my)*tx);
    const length=Math.max(...along)-Math.min(...along);
    if(length<.055)continue;
    if(feet.length===2){
      if(length<=.85)pairs.push({tx,ty,mx,my,row,feet,length});
      continue;
    }
    const width=Math.max(...across)-Math.min(...across);
    const quadrants=new Set(along.map((s,i)=>+(s>0)+2*(across[i]>0)));
    if(length<.18||width<.075||quadrants.size!==4||
       along.some(t=>Math.abs(t)<length*.14)||across.some(t=>Math.abs(t)<width*.10))continue;
    quads.push({tx,ty,mx,my,row,feet,length,width});
  }
  // The profile has to persist from near the ground through multiple cuts.
  // Large skirts, wings and one-off contacts should remain undecided.
  const evaluate=rows=>{
    if(rows.length<2 || rows[0].row>2)return 0;
    const seed=rows[Math.floor(rows.length/2)];
    let count=0;
    for(const r of rows){
      const aligned=Math.abs(r.tx*seed.tx+r.ty*seed.ty);
      if(aligned>.79 && Math.hypot(r.mx-seed.mx,r.my-seed.my)<.18)count++;
    }
    return Math.min(1,count/8);
  };
  result.biped=evaluate(pairs);
  result.quadruped=evaluate(quads);
  result.supports=lengths;
  if(result.biped>=.75){
    result.reason='Two grounded silhouettes through multiple heights';
    const r=pairs[Math.floor(pairs.length/2)];
    result.lateral=direction(r.tx,r.ty);
  }
  if(result.quadruped<.75)return result;
  result.reason='Four persistent support silhouettes';
  const mid=quads[Math.floor(quads.length/2)];
  if(mid.length<mid.width*1.25)return result;
  const dir=direction(mid.tx,mid.ty);
  const orig=(minX+mid.mx*h)*mid.tx+(minY+mid.my*h)*mid.ty;
  let highA=0,highB=0;
  for(let i=0;i<p.length;i+=3){
    const t=(proj(i,dir)-orig)/h;
    if(t>mid.length*.32)highA=Math.max(highA,(proj(i,axis)-bottom)/h);
    if(t<-mid.length*.32)highB=Math.max(highB,(proj(i,axis)-bottom)/h);
  }
  if(Math.abs(highA-highB)<.09)return result;
  const sign=highA>highB?1:-1;
  result.front=dir.map(t=>t*sign);
  const right=cross(result.front,axis);
  // Rear foot centres locate the two flanks. Compare the central rear
  // silhouette with both sides above the legs. A rounded rump alone should
  // not imply a tail. A narrow hanging or projecting branch is positive.
  const back=mid.feet.slice().sort((a,b)=>sign*((a.x-b.x)*mid.tx+(a.y-b.y)*mid.ty)).slice(0,2);
  const across=(a,b)=>u.map((x,i)=>(a*h+minX)*x+(b*h+minY)*v[i]);
  const center=across((back[0].x+back[1].x)*.5,(back[0].y+back[1].y)*.5);
  const width=Math.abs((back[0].x-back[1].x)*mid.ty-(back[0].y-back[1].y)*mid.tx);
  if(width<.075)return result;
  const f0=dot(center,result.front),s0=dot(center,right);
  const bins=18;
  const inner=new Float64Array(bins).fill(-Infinity);
  const left=new Float64Array(bins).fill(-Infinity);
  const rightmost=new Float64Array(bins).fill(-Infinity);
  let far=-Infinity;
  function mark(t,offset,rear){
    const k=Math.floor(t);
    if(k<0||k>=bins)return;
    if(Math.abs(offset)<.22)inner[k]=Math.max(inner[k],rear);
    if(offset<-.30&&offset>-.78)left[k]=Math.max(left[k],rear);
    if(offset>.30&&offset<.78)rightmost[k]=Math.max(rightmost[k],rear);
    far=Math.max(far,rear);
  }
  // The three rear strips also need coverage inside large faces. Otherwise
  // a coarse mesh with all of its vertices on the flanks looks hollow.
  const reach=new Float64Array(3);
  for(let i=0;i<p.length;i+=9){
    for(let k=0;k<3;k++)z[k]=((proj(i+3*k,axis)-bottom)/h-.25)*bins/.7;
    if(Math.max(z[0],z[1],z[2])<0 || Math.min(z[0],z[1],z[2])>=bins)continue;
    for(let k=0;k<3;k++){
      x[k]=(proj(i+3*k,right)-s0)/(width*h);
      reach[k]=(f0-proj(i+3*k,result.front))/h;
      mark(z[k],x[k],reach[k]);
    }
    if(Math.max(reach[0],reach[1],reach[2])<-.1)continue;
    const rows=Math.ceil(Math.min(z[0],z[1],z[2])-.5),last=Math.floor(Math.max(z[0],z[1],z[2])-.5);
    if(rows>last)continue;
    for(let j=Math.max(rows,0);j<=Math.min(last,bins-1);j++){
      if(--remaining<0)return result;
      let ax=0,ar=0,bx=0,br=0,n=0;
      for(let k=0;k<3;k++){
        const m=(k+1)%3;
        if((z[k]>j+.5)===(z[m]>j+.5))continue;
        const t=(j+.5-z[k])/(z[m]-z[k]);
        const l=x[k]+(x[m]-x[k])*t, r=reach[k]+(reach[m]-reach[k])*t;
        if(n++){bx=l;br=r;}else{ax=l;ar=r;}
      }
      if(n!==2)continue;
      mark(j,ax,ar);mark(j,bx,br);
      if(ax!==bx)for(let s=-1;s<=1;s++){
        const t=(.48*s-ax)/(bx-ax);
        if(t>=0&&t<=1)mark(j,s*.48,ar+t*(br-ar));
      }
    }
  }
  let narrow=0,rounded=0,reached=0,paired=0,extension=-Infinity;
  for(let k=0;k<bins;k++){
    const flank=Math.max(left[k],rightmost[k]);
    const both=Math.min(left[k],rightmost[k]);
    if(inner[k]>.035&&inner[k]>flank+.05)narrow++;
    if(both>-.06)paired++;
    if(both>-.06&&inner[k]<flank+.036)rounded++;
    if(inner[k]>.09)reached++;
    extension=Math.max(extension,inner[k]);
  }
  if (!Number.isFinite(extension) || !Number.isFinite(far)) return result;
  result.rear={narrow,rounded,reached,paired,extension,far,width};
  if(narrow>=3||extension>.26&&reached>=2){
    result.tail=.90;
    result.reason+=' with a narrow rear extension';
  // A short tail on a slender animal may disappear between the rear leg
  // contours. Abstain unless the broad rump spans both sides for a full
  // quarter of body height and shows neither a thin tip nor a rear spur.
  }else if(width>=.20 && !narrow && paired>=7 && rounded>=paired*.75 && far<.14 && extension<.13){
    result.tail=.08;
    result.reason+=' with a broad rump and no projecting tail';
  }
  return result;
}

module.exports={orbitAnatomyVotes};
