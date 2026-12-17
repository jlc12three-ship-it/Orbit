// Local landmarks for the three labelled examples. Each extra control
// takes influence from just one existing joint. Its motion driver may be
// different, e.g. the robe is attached to the base and reacts to the torso.
// Both functions must be serializable in isolation for the viewer and worker.
function orbitTrimNodes(fit){
 if(!fit?.nodes||fit.trim)return fit;
 const start=fit.nodes.length;
 function add(label,parent,driver,kind,side,pivot,centre,spin,phase){
  fit.nodes.push({label,parent,pivot,centre,spin,phase,trim:{kind,driver,side,restCentre:centre.slice()}});
 }
 if(fit.key==='hair'&&fit.nodes[2]?.label==='Head'){
  // Two lateral locks and one crown. Stop at the hairline and leave eyes,
  // cheeks and jaw with their original controls.
  for(const s of [-1,1])add(s<0?'Hair A':'Hair B',2,2,'hair',s,
   [.5+s*.088,.485,.922],[.5+s*.183,.476,.906],[1.35,s*5.8,s*2.3],s<0?.30:.62);
  add('Hair crest',2,2,'hair',0,[.509,.51,.932],[.514,.525,.981],[2.65,-3.6,1.20],.89);
 }else if(fit.key==='cloak'&&fit.nodes[0]?.parent===-1&&fit.nodes[1]?.label==='Torso'){
  // The draped panel is fused to a pedestal at its lower rim. The middle
  // billows while both the shoulder seam and the bottom stay attached.
  for(const s of [-1,1])add(s<0?'Cloak A':'Cloak B',0,1,'cloth',s,
   [.5+s*.108,.526,.432],[.5+s*.141,.56,.245],[1.54,s*.85,-s*.4],s<0?.42:.82);
 }else if(fit.key==='staff'&&fit.nodes[4]?.label==='Pack'){
  // The small closed pouch sits proud of the back of the pack.
  add('Pack flap',4,1,'flap',0,[.645,.826,.648],[.646,.849,.612],[4.25,.42,-.55],.74);
 }
 if(fit.nodes.length>start)fit.trim={start};
 return fit;
}

function orbitTrimWeights(input,skin){
 const {atlas,rest,rigidOwners}=input;
 if(!atlas?.trim||!skin)return skin;
 const {origin,axes,size,nodes,trim:{start}}=atlas;
 const {owners,weights}=skin;
 if(start>=nodes.length)return skin;
 const parent=nodes[start].parent;
 const offsets=nodes.slice(start).map(n=>n.centre.map((v,j)=>v-n.trim.restCentre[j]));
 const code=nodes[start].trim.kind;
 const [ex,ey,ez]=axes.map((axis,j)=>axis.map(v=>v/size[j]));
 const smooth=(a,b,t)=>{const q=(t-a)/(b-a);return q<0?0:q>1?1:q*q*(3-2*q);};
 const shares=new Float64Array(nodes.length-start);
 const slots=new Int32Array(4);
 for(let v=0;v<rest.length/3;v++){
  if(rigidOwners&&rigidOwners[v]>=0)continue;
  const a=rest[3*v]-origin[0],b=rest[3*v+1]-origin[1],c=rest[3*v+2]-origin[2];
  const px=a*ex[0]+b*ex[1]+c*ex[2],py=a*ey[0]+b*ey[1]+c*ey[2],pz=a*ez[0]+b*ez[1]+c*ez[2];
  const k=v*4;
  let source=-1,free=0;
  for(let j=k;j<k+4;j++){
   if(!weights[j])slots[free++]=j;
   else if(owners[j]===parent)source=j;
  }
  // Never drop an existing influence to make room for secondary motion.
  if(!free||source<0)continue;
  let sum=0;
  for(let j=0;j<shares.length;j++){
   const d=offsets[j],s=nodes[start+j].trim.side;
   const x=px-d[0],y=py-d[1],z=pz-d[2];
   let w=0;
   if(code==='hair'){
    const crown=smooth(.924,.983,z);
    if(!s)w=crown;
    else w=(1-crown)*smooth(.859,.908,z)*smooth(.071,.182,s*(x-.5)+.048*Math.abs(y-.49));
   }else if(code==='cloth'){
    // The rear and side panels meet in a soft overlap. The staff line
    // passes in front of the left hand and is excluded at every height.
    const reach=smooth(.085,.225,z)*smooth(.456,.283,z)*smooth(.276,.519,y);
    w=reach*smooth(-.11,.11,s*(x-.50))*smooth(.132,.244,Math.hypot(x-.25,y-.16));
   }else if(code==='flap'){
    w=smooth(.797,.854,y)*smooth(.536,.596,z)*smooth(.672,.617,z)*smooth(.181,.087,Math.abs(x-.646));
   }
   shares[j]=w;sum+=w;
  }
  if(sum<=0)continue;
  const old=weights[source],scale=old/Math.max(1,sum);
  let used=0,taken=0;
  for(let j=0;j<shares.length&&used<free;j++)if(shares[j]>0){
   const id=slots[used++],share=scale*shares[j];
   weights[id]=share;owners[id]=start+j;taken+=share;
  }
  weights[source]=Math.max(0,old-taken);
  // Preserve the dominant-owner convention for picking and rig review.
  for(let j=k+1;j<k+4;j++)if(weights[j]>weights[k]){
   const id=owners[k],value=weights[k];owners[k]=owners[j];weights[k]=weights[j];
   owners[j]=id;weights[j]=value;
  }
 }
 return skin;
}
module.exports={orbitTrimNodes,orbitTrimWeights};
