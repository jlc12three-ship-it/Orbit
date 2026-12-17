// Keep capture and classification independently serialisable. Capture never
// starts a bind, changes the geometry or hands the worker a live skin buffer.
function captureRig12(){
  if(typeof poseBinding==='undefined' || !poseBinding || typeof pi==='undefined' ||
     !pi?.geometry || poseBinding.geometry!==pi.geometry ||
     (typeof editingSkeleton!=='undefined' && editingSkeleton) ||
     (typeof skeletonDirty!=='undefined' && skeletonDirty) ||
     typeof poseJoints==='undefined' || !Array.isArray(poseJoints) ||
     typeof activeRig==='undefined' || !['anatomy','creature','humanoid','spider','crab'].includes(activeRig))return null;
  const {owners,weights,rest}=poseBinding;
  const count=pi.geometry.getAttribute('position')?.count;
  if(!count || !(owners instanceof Uint8Array) || !(weights instanceof Float32Array) ||
     owners.length!==4*count || weights.length!==owners.length || rest?.length!==3*count)return null;
  const atlas=activeRig==='anatomy' && typeof orbitFrame!=='undefined' ? orbitFrame?.atlas:null;
  if(activeRig==='anatomy' && !atlas?.nodes?.length)return null;
  const names=[],parents=[];
  for(let i=0;i<poseJoints.length;i++){
    if(!poseJoints[i]?.point){names.push('');parents.push(-1);continue;}
    names.push(atlas?atlas.nodes[i]?.label||'':rigName(i));
    parents.push(atlas?atlas.nodes[i]?.parent??-1:activePoseParent(i));
  }
  if(!names.some(Boolean))return null;
  return {owners:owners.slice(),weights:weights.slice(),names,parents,profile:activeRig,key:atlas?.key||''};
}

// IDs are zero-based indices into the returned parts. Confidence measures
// support from the binding, not a probability that an anatomical guess is true.
// Inputs and outputs use position indices, even when the mesh is indexed.
function classifyRig12(input){
  if(!input)return null;
  const {positions:p,index,owners,weights,names,parents=[],profile='',key=''}=input;
  if(!p?.length || p.length%3 || !Array.isArray(names) || !names.length || names.length>256 ||
     ['chain','basic','ooze'].includes(profile))return null;
  const n=p.length/3, corners=index?index.length:n;
  if(!corners || corners%3 || n>3000000 || corners>9000000 ||
     owners?.length!==4*n || weights?.length!==4*n)return null;
  const titles={
    body:'Body',head:'Head',neck:'Neck',arms:'Arms',hands:'Hands',legs:'Legs',feet:'Feet',
    wings:'Wings',tail:'Tail',ears:'Ears',hair:'Hair',tentacles:'Tentacles',claws:'Claws',
    weapon:'Weapon',armour:'Armour',cloth:'Cloth',accessory:'Accessory',staff:'Staff',
    shield:'Shield',base:'Base',detail:'Details'
  };
  // Keep the parent if an otherwise ambiguous label ("Tip", "End") follows
  // an identified chain. Names carry no model filename or author information.
  const categories=Object.keys(titles), K=categories.length;
  const group=new Int16Array(names.length).fill(-1);
  const reliability=new Float32Array(names.length).fill(1);
  function category(text,i){
    if(!text)return null;
    if(/\b(?:support|ground|anchor|root)\b/.test(text)&&!/(tail|leg|wing|claw|neck|arm|hand|hair|horn)/.test(text)){
      reliability[i]=.38;return 'body';
    }
    if(/\bstaff\b/.test(text)){
      if(/arm|grip/.test(text)){titles.staff=/arm/.test(text)?'Staff arm':'Staff grip';reliability[i]=.80;}
      return 'staff';
    }
    if(/\bshield\b/.test(text)){
      if(/arm/.test(text)){titles.shield='Shield arm';reliability[i]=.80;}
      return 'shield';
    }
    if(/\b(?:weapon|bow|sword|dagger|spear|axe|mace|blade)\b/.test(text))return 'weapon';
    if(/\b(?:armou?r|pauldron|breastplate|helmet|gauntlet)\b/.test(text))return 'armour';
    if(/\b(?:cloak|cape|cloth|robe|skirt|fabric|scarf)\b/.test(text))return 'cloth';
    if(/\b(?:pack|belt|pouch|saddle|accessory|bag|quiver)\b/.test(text))return 'accessory';
    if(/\b(?:pedestal|plinth|platform)\b/.test(text)||text==='base')return 'base';
    if(/\b(?:wings?|feathers?|wingtip|wingroot|membrane)\b/.test(text))return 'wings';
    if(/\b(?:hair|mane|braid)\b/.test(text))return 'hair';
    if(/\b(?:ears?)\b/.test(text))return 'ears';
    if(/\b(?:horns?|eyes?|teeth|tooth|fangs?|tusks?|beak)\b/.test(text))return 'detail';
    if(/\b(?:tail|stinger)\b/.test(text))return 'tail';
    if(/\b(?:claws?|pincers?)\b/.test(text))return 'claws';
    if(/\b(?:head|jaw|snout|muzzle|face|skull)\b/.test(text))return 'head';
    if(/\bneck\b/.test(text))return 'neck';
    if(/\b(?:tentacle|tentacles)\b/.test(text)||(key==='mantle'&&/\barm\b/.test(text)))return 'tentacles';
    if(/\b(?:foot|feet|heel|toes?|paw|hoof|hooves|ankle|boot)\b/.test(text))return 'feet';
    if(/\b(?:leg|legs|foreleg|hindleg|knee|shin|thigh|calf|upleg)\b/.test(text)||
       (/\b(?:fore|hind)\b/.test(text)&&/\b(?:shoulder|elbow|hip)\b/.test(text))||
       (text!=='hip'&&/\bhip\b/.test(text)))return 'legs';
    if(/\b(?:hands?|wrist|grip|fingers?)\b/.test(text))return 'hands';
    if(/\b(?:arm|arms|forearm|shoulder|elbow|upperarm|lowerarm)\b/.test(text))return 'arms';
    if(/\b(?:core|body|hip|hips|pelvis|chest|spine|waist|torso|trunk|barrel|rib|carapace|mantle|collarbone|haunches|coil|loop|abdomen)\b/.test(text))return 'body';
    return null;
  }
  const clean=names.map(s=>typeof s==='string'?s.replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[^a-z]+/g,' ').trim():'');
  for(let j=0;j<clean.length;j++)group[j]=categories.indexOf(category(clean[j],j));
  for(let j=0;j<group.length;j++){
    if(group[j]>=0)continue;
    let parent=parents?.[j],hops=0;
    while(parent>=0&&parent<group.length&&group[parent]===-1&&++hops<group.length)parent=parents[parent];
    if(parent>=0&&group[parent]>=0&&clean[j]){
      group[j]=group[parent];reliability[j]=.74*reliability[parent];
    }else{
      group[j]=0;reliability[j]=.22;
    }
  }
  if(!group.some(g=>g>0))return null;

  // Duplicate STL corners can be in different triangles. Weld exact coordinates
  // only. A distance tolerance can join a boot to a separate thin pedestal.
  const root=new Uint32Array(n),next=new Uint32Array(n);
  const size=2**Math.ceil(Math.log2(Math.max(8,n*1.33)));
  const buckets=new Uint32Array(size),mask=size-1;
  const bits=p instanceof Float32Array?new Uint32Array(p.buffer,p.byteOffset,p.length):null;
  const word=(k)=>p[k]===0?0:bits?bits[k]:Math.round(p[k]*1048576);
  for(let i=0;i<n;i++){
    const k=3*i;
    if(!Number.isFinite(p[k]+p[k+1]+p[k+2]))return null;
    let h=Math.imul(word(k),73856093)^Math.imul(word(k+1),19349663)^Math.imul(word(k+2),83492791);
    h=Math.imul(h^(h>>>16),0x7feb352d);
    h=(h^(h>>>15))&mask;
    while(buckets[h]){
      const a=3*(buckets[h]-1);
      if(p[k]===p[a]&&p[k+1]===p[a+1]&&p[k+2]===p[a+2])break;
      h=(h+1)&mask;
    }
    if(!buckets[h]){root[i]=i;buckets[h]=i+1;}
    else{
      const a=root[i]=buckets[h]-1;
      next[i]=next[a];next[a]=i;
    }
  }

  // Pool the weights for an anatomical chain BEFORE choosing the strongest
  // region. Two elbow/shoulder slots together can outweigh a single torso slot.
  // A motion anchor is weaker evidence than a named anatomical influence.
  const first=new Uint8Array(n),second=new Uint8Array(n),strength=new Uint8Array(n);
  const certainty=new Uint8Array(n),runnerConfidence=new Uint8Array(n);
  const scores=new Float64Array(K),support=new Float64Array(K);
  for(let i=0;i<n;i++){
    if(root[i]!==i)continue;
    scores.fill(0);support.fill(0);
    let total=0;
    let v=i;
    do{
      const k=v*4;
      for(let u=k;u<k+4;u++){
        const w=weights[u],bone=owners[u];
        if(w===0)continue;
        if(!(w>=0&&w<=1.0001&&Number.isInteger(bone)&&bone>=0&&bone<group.length)){
          return null;
        }
        const a=group[bone],r=reliability[bone];
        scores[a]+=w*(.42+.58*r);
        support[a]+=w*r;
        total+=w;
      }
      v=next[v];
    }while(v);
    if(!total)continue;
    let a=0,b=1;
    if(scores[b]>scores[a]){a=1;b=0;}
    for(let j=2;j<K;j++){
      if(scores[j]>scores[a]){b=a;a=j;}
      else if(scores[j]>scores[b])b=j;
    }
    first[i]=a;second[i]=b;
    certainty[i]=Math.round(255*support[a]/total);
    runnerConfidence[i]=Math.round(255*support[b]/total);
    strength[i]=Math.round(255*(scores[a]-scores[b])/(scores[a]+scores[b]));
  }

  // A single, synchronous mesh-neighbour pass can settle ambiguous boundaries
  // but never invents an influence or crosses a confident skin assignment.
  const margins=new Int32Array(n),eligible=new Uint32Array(n);
  function visit(a,b){
    if(a===b||strength[a]>=82||!runnerConfidence[a])return;
    const w=64+strength[b];
    if(first[b]===first[a])margins[a]+=w;
    else if(first[b]===second[a])margins[a]-=w;
    else return;
    eligible[a]+=w;
  }
  for(let i=0;i<corners;i+=3){
    const a=root[index?index[i]:i],b=root[index?index[i+1]:i+1],c=root[index?index[i+2]:i+2];
    if(a===undefined||b===undefined||c===undefined)return null;
    if(a===b||b===c||a===c)continue;
    visit(a,b);visit(b,a);visit(b,c);visit(c,b);visit(c,a);visit(a,c);
  }
  for(let i=0;i<n;i++){
    if(root[i]!==i||!eligible[i])continue;
    if(margins[i]*82+eligible[i]*strength[i]<0){
      const prior=first[i];
      first[i]=second[i];second[i]=prior;
      certainty[i]=runnerConfidence[i];strength[i]=0;
    }
  }
  const counts=new Uint32Array(K),sums=new Float64Array(K);
  for(let i=0;i<n;i++){
    const id=first[root[i]];
    counts[id]++;sums[id]+=certainty[root[i]];
  }
  const parts=[],compact=new Uint8Array(K);
  for(let j=0;j<K;j++)if(counts[j]){
    compact[j]=parts.length;
    const id=categories[j];
    parts.push({key:id,label:titles[id],count:counts[j],confidence:sums[j]/(counts[j]*255)});
  }
  if(parts.length<2)return null;
  // Feather a narrow band only across plausible neighbouring anatomy.
  // No bleed from an accessory into a hand, clothing, plate, or painted detail.
  const soft=new Uint8Array(K*K);
  for(const [u,list] of Object.entries({
    body:['neck','head','legs','arms','wings','tail','tentacles','claws'],
    neck:['head','wings'],head:['ears','tentacles'],legs:['feet'],arms:['hands','claws']
  })){
    const a=categories.indexOf(u);
    for(const name of list){
      const b=categories.indexOf(name);
      soft[a*K+b]=soft[b*K+a]=1;
    }
  }
  const ids=new Uint8Array(n),confidence=new Uint8Array(n);
  const alternate=new Uint8Array(n),mix=new Uint8Array(n);
  for(let i=0;i<n;i++){
    const j=root[i],a=first[j],b=second[j];
    ids[i]=alternate[i]=compact[a];confidence[i]=certainty[j];
    if(strength[j]<168 && counts[b] && runnerConfidence[j] && soft[a*K+b]){
      const t=1-strength[j]/168;
      mix[i]=Math.round(127*t*t*(3-2*t));
      if(mix[i])alternate[i]=compact[b];
    }
  }
  return {ids,confidence,parts,alternate,mix};
}

if (typeof module !== 'undefined')module.exports={captureRig12,classifyRig12};
