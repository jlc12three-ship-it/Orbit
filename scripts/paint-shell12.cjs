// Transfer source declarations and deliberate Mesh Parts overrides only. Auto
// Rig's display labels are estimates, not user-specified material assignments.
function captureShell12(){
  const g=pi.geometry;
  const tags=g.userData?.paintTags12||[];
  const manual=[];
  if(typeof poseLayers!=='undefined'&&poseLayers?.source===g){
    for(const p of poseLayers.ordered){
      if((!p.customName&&!p.anatomyRole)||!p.indices?.length||p.visible===false)continue;
      manual.push({indices:p.indices.slice(),name:p.customName?p.name:'',role:p.anatomyRole||''});
      if(manual.length>=256)break;
    }
  }
  return {tags,manual};
}

// The worker receives only serialisable data. IDs address the original
// position buffer, including OBJ faces reordered by the visibility index.
function classifyShell12({positions:p,index=null,tags=[],manual=[]}){
  const n=p.length/3,m=index?index.length:n,F=m/3,skip=65535;
  if(!Number.isInteger(n)||!Number.isInteger(F)||n>3000000||F>3000000)throw RangeError('Expected a triangle mesh within the surface limit.');
  const ids=new Uint16Array(n).fill(skip);
  const parts=[],labels=new Map();
  const body={key:'body',label:'Body',source:'shape',confidence:.50};
  function add(part){
    let k=JSON.stringify([part.source,part.key,part.label,part.material]);
    if(labels.has(k))return labels.get(k);
    // Reserve a stable overflow ID so printed tessellation debris and
    // thousands of source materials cannot overwhelm the part picker.
    if(parts.length>=23)return 23;
    const id=parts.length;
    parts.push({...part,count:0});labels.set(k,id);return id;
  }
  function finish(){
    if(parts.length===23)parts.push({key:'detail',label:'Other parts',source:'shape',confidence:.20,count:0});
    for(const id of ids)if(id!==skip)parts[id].count++;
    const remap=parts.map(()=>0),used=[];
    parts.forEach((part,i)=>{if(part.count){remap[i]=used.length;used.push(part);}});
    for(let i=0;i<n;i++)if(ids[i]!==skip)ids[i]=remap[ids[i]];
    return {ids,parts:used};
  }
  const sourceName=s=>typeof s==='string'?s.slice(0,80).replace(/[\x00-\x1f\x7f<>&"'\u202a-\u202e\u2066-\u2069]/g,' ').trim().replace(/\s+/g,' '):'';
  const roleRules=[
    ['eyes','eye|eyes|iris|irises|pupil|pupils|eyeballs?','obsidian'],
    ['teeth','fangs?|teeth|tooth|tusks?','bone'],['claws','claws?|talons?|horns?|nails?|spikes?','bone'],
    ['hair','hair|beard|mane|fur'],['ears','ears?'],['wings','wings?|feathers?|membrane'],
    ['staff','staff|stave|wand|spearshaft','wood'],['shield','shields?|buckler','iron'],
    ['weapon','swords?|knives|knife|blades?|dagger|weapon|axe|spear|hammer|mace|halberd|sabre|katana','iron'],
    ['armour','armou?r|helm(et)?|pauldrons?|bracers?|greaves?|mail|breastplate|visor|plate|cuirass','iron'],
    ['leather','belt|boots?|pouch|straps?|saddle|leather','leather'],
    ['cloth','clothes|clothing|cape|cloak|hood|shirt|robe|scarf|pants|tunic|dress|skirt|fabric|cloth','cloth'],
    ['base','base|pedestal|plinth|stand|ground|terrain|platform','stone'],
    ['accessory','rings?|loop|chain|buckle|pendant|jewel|crown|ornament','gold'],
    ['head','head|skull|face|muzzle|jaw'],['neck','neck'],['tail','tails?'],
    ['hands','hands?|fingers?|thumbs?|fists?'],['feet','foot|feet|toes?|paws?'],
    ['arms','arms?|elbows?|forearms?|shoulders?'],['legs','legs?|thighs?|knees?|calves|shins?'],
    ['tentacles','tentacles?'],['skin','skin|flesh|hide','skin'],
    ['body','torso|body|chest|hips?|spine|belly'],['metal','metal|steel|iron|bronze|brass|gold|silver','iron']
  ].map(([key,rule,material])=>[key,new RegExp('(?:^| )('+rule+')(?: |$)'),material]);
  const materialRules=[
    ['gold',/\b(gold|brass|bronze|copper|gilt)\b/],['iron',/\b(iron|steel|metal|silver|chrome|titanium)\b/],
    ['obsidian',/\b(glass|obsidian|onyx)\b/],['stone',/\b(stone|rock|marble|granite)\b/],
    ['wood',/\b(wood|oak|timber|wooden)\b/],['cloth',/\b(cotton|cloth|silk|wool|linen|fabric)\b/],
    ['leather',/\b(leather|suede)\b/],['skin',/\b(skin|flesh)\b/],['bone',/\b(bone|ivory)\b/],['enamel',/\b(enamel|lacquer)\b/]
  ];
  const words=v=>v.replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[^a-z]+/g,' ').trim();
  function fromTag(name,mat,source,role=''){
    const named=words(name),matter=words(mat);
    const rule=roleRules.find(([,re])=>re.test(named))||roleRules.find(([,re])=>re.test(matter));
    const key=({prop:'accessory',head:'head',body:'body',cape:'cloth',tail:'tail'})[role]||rule?.[0]||'accessory';
    const material=materialRules.find(([,re])=>re.test(matter))?.[0]||materialRules.find(([,re])=>re.test(named))?.[0]||rule?.[2];
    let label=name||mat||(role==='prop'?'Prop':role[0].toUpperCase()+role.slice(1));
    if(mat&&name&&mat!==name)label=name.slice(0,26)+' / '+mat.slice(0,15);
    return {source,key,label:label.slice(0,44),confidence:source==='manual'?1:(rule||material ? .96 : .75),...(material?{material}:{})};
  }
  const at=k=>index?index[k]:k;
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
  const pending=65534;
  for(let k=0;k<m;k++){
    const v=at(k);if(!Number.isInteger(v)||v<0||v>=n)throw RangeError('Invalid triangle index.');
    const i=v*3,x=p[i],y=p[i+1],z=p[i+2];
    x0=Math.min(x0,x);x1=Math.max(x1,x);
    y0=Math.min(y0,y);y1=Math.max(y1,y);
    z0=Math.min(z0,z);z1=Math.max(z1,z);
    ids[v]=pending;
  }
  if(!F)return finish();
  const span=Math.max(x1-x0,y1-y0,z1-z0);
  if(!Number.isFinite(span))throw RangeError('Invalid mesh coordinates.');
  const bodyId=add(body);
  for(const {name,role,indices} of manual){
    const label=sourceName(name);
    if(!label&&!['prop','head','body','cape','tail'].includes(role))continue;
    const id=add(fromTag(label,'','manual',role));
    for(const i of indices)if(ids[i]===pending)ids[i]=id;
  }
  for(const tag of tags){
    if(!Number.isInteger(tag.start)||!Number.isInteger(tag.count)||tag.start<0||tag.count<1)continue;
    const label=sourceName(tag.group)||sourceName(tag.object),mat=sourceName(tag.material);
    if(!label&&!mat)continue;
    // Ignore generic exporter placeholders that would blanket an entire model.
    if(!mat&&/^(?:default|obj(?:ect)?|shape|mesh|group|model|cube|sphere|part)[ ._\-\d]*$/i.test(label))continue;
    const part=fromTag(label,mat,'obj'),end=Math.min(n,tag.start+tag.count);
    // A single object name such as Dragon or ImportedMesh is often only
    // the export filename. Leave the sculpt available to the rig in that case.
    if(tag.start===0&&end===n&&!part.material&&(part.confidence<.90||part.key==='body'))continue;
    const id=add(part);
    for(let i=tag.start;i<end;i++)if(ids[i]===pending)ids[i]=id;
  }
  if(!ids.includes(pending))return finish();

  // Exact coordinate weld reunites split STL corners. Shells connect across
  // a shared edge only, never merely through a shared point or nearby wall.
  const welded=new Uint32Array(n);
  let unique=0;
  function weld(){
    const mask=(1<<Math.ceil(Math.log2(Math.max(8,n))))-1;
    const heads=new Uint32Array(mask+1),next=new Uint32Array(n);
    const floats=new Float32Array(3),bits=new Uint32Array(floats.buffer);
    for(let i=0;i<n;i++)if(ids[i]!==skip){
      const j=i*3;
      floats[0]=p[j]||0;floats[1]=p[j+1]||0;floats[2]=p[j+2]||0;
      const h=Math.imul(bits[0],73856093)^Math.imul(bits[1],19349663)^Math.imul(bits[2],83492791);
      const hash=(h^(h>>>16))&mask;
      let cursor=heads[hash];
      while(cursor){
        const b=(cursor-1)*3;
        if(p[b]===p[j]&&p[b+1]===p[j+1]&&p[b+2]===p[j+2])break;
        cursor=next[cursor-1];
      }
      if(cursor)welded[i]=welded[cursor-1];
      else{welded[i]=unique++;next[i]=heads[hash];heads[hash]=i+1;}
    }
  }
  weld();
  const parent=new Int32Array(F).fill(-1),smooth=new Int32Array(F).fill(-1);
  const area=new Float64Array(F);
  function root(par,i){while(par[i]>=0){const j=par[i];if(par[j]>=0)par[i]=par[j];i=par[i];}return i;}
  function join(par,a,b){
    a=root(par,a);b=root(par,b);if(a===b)return;
    if(par[a]>par[b]){const tmp=a;a=b;b=tmp;}
    par[a]+=par[b];par[b]=a;
  }
  function connect(){
    const heads=new Int32Array(unique).fill(-1),next=new Int32Array(m);
    const normals=new Float32Array(m),neighbors=new Int32Array(m).fill(-1);
    for(let f=0;f<F;f++){
      const k=3*f,i=at(k)*3,j=at(k+1)*3,l=at(k+2)*3;
      const u=p[j]-p[i],v=p[j+1]-p[i+1],w=p[j+2]-p[i+2];
      const a=p[l]-p[i],b=p[l+1]-p[i+1],c=p[l+2]-p[i+2];
      const x=v*c-w*b,y=w*a-u*c,z=u*b-v*a;
      const len=Math.sqrt(x*x+y*y+z*z);
      if(!len)continue;
      normals[k]=x/len;normals[k+1]=y/len;normals[k+2]=z/len;area[f]=len;
      for(let t=0;t<3;t++){
        const lo=Math.min(welded[at(k+t)],welded[at(k+(t+1)%3)]);
        next[k+t]=heads[lo];heads[lo]=k+t;
      }
    }
    const stamp=new Int32Array(unique).fill(-1),slot=new Int32Array(unique);
    for(let lo=0;lo<unique;lo++)for(let k=heads[lo];k>=0;k=next[k]){
      const t=k%3;
      const hi=Math.max(welded[at(k)],welded[at(k-t+(t+1)%3)]);
      if(stamp[hi]!==lo){stamp[hi]=lo;slot[hi]=k;continue;}
      const j=slot[hi];
      if(j<0)continue;
      if(neighbors[j]>=0){neighbors[neighbors[j]]=-1;neighbors[j]=-1;slot[hi]=-1;}
      else if(welded[at(j)]===welded[at(k)])slot[hi]=-1;
      else{neighbors[j]=k;neighbors[k]=j;}
    }
    const crease=Math.cos(43*Math.PI/180);
    for(let k=0;k<m;k++){
      const j=neighbors[k];if(j<=k)continue;
      const a=k-k%3,b=j-j%3;
      join(parent,a/3,b/3);
      if(normals[a]*normals[b]+normals[a+1]*normals[b+1]+normals[a+2]*normals[b+2]>=crease)join(smooth,a/3,b/3);
    }
    // A printed loop, inset eye or similar fused detail may be connected to
    // the main shell by a crisp perimeter. Consider only patches with a
    // dominant smooth host, rejoining adjacent facets across their own folds.
    let core=0;
    for(let i=1;i<F;i++)if(smooth[i]<smooth[core])core=i;
    if(-smooth[core]<Math.max(256,F*.65))return null;
    const owner=root(parent,core);
    for(let k=0;k<m;k++){
      const j=neighbors[k];if(j<=k)continue;
      const a=Math.floor(k/3),b=Math.floor(j/3);
      if(root(smooth,a)!==core&&root(smooth,b)!==core)join(smooth,a,b);
    }
    return {owner,core};
  }
  const fused=connect();
  const region=new Uint32Array(F),totals=new Float64Array(F);
  let maxArea=0;
  for(let f=0;f<F;f++){
    const shell=root(parent,f),id=fused&&shell===fused.owner?root(smooth,f):shell;
    region[f]=id;totals[id]+=area[f];maxArea=Math.max(maxArea,totals[id]);
  }

  // Keep records for significant surfaces only. Sparse, disconnected files
  // still receive complete IDs without allocating one JS object per face.
  const records=new Map();
  const chosen=[];
  for(let i=0;i<F;i++){
    if(!totals[i]||totals[i]<maxArea*.00012)continue;
    if(chosen.length===256&&totals[chosen[255]]>=totals[i])continue;
    let j=chosen.length;
    while(j&&totals[chosen[j-1]]<totals[i]){chosen[j]=chosen[j-1];j--;}
    chosen[j]=i;if(chosen.length>256)chosen.length=256;
  }
  for(const id of chosen){
    const owner=root(parent,id);
    records.set(id,{id,owner,embedded:fused&&owner===fused.owner&&id!==fused.core,
      area:totals[id],count:0,min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity],points:[]});
  }
  const stamps=new Uint32Array(F);
  for(let f=0;f<F;f++)stamps[region[f]]++;
  for(let f=0;f<F;f++){
    const rec=records.get(region[f]);if(!rec)continue;
    const sample=rec.count++%Math.ceil(stamps[rec.id]/180)===0;
    for(let c=0;c<3;c++){
      const i=3*at(3*f+c);
      for(let k=0;k<3;k++){
        const value=p[i+k];rec.min[k]=Math.min(rec.min[k],value);rec.max[k]=Math.max(rec.max[k],value);
        if(sample)rec.points.push(value);
      }
    }
  }
  const group=[...records.values()];
  const height=z1-z0,width=Math.max(x1-x0,y1-y0);
  for(const r of group){
    r.c=r.max.map((v,i)=>(v+r.min[i])/2);
    r.d=r.max.map((v,i)=>v-r.min[i]);
    [r.long,r.mid,r.short]=r.d.slice().sort((a,b)=>b-a);
    r.floor=r.min[2]<z0+height*.055;
    r.level=height?(r.c[2]-z0)/height:.5;
    r.plinth=!r.embedded&&r.floor&&r.d[2]<height*.49&&r.d[2]<r.long*.19&&
      Math.min(r.d[0],r.d[1])>r.long*.58&&r.long>width*.26;
  }
  const host=group.find(r=>!r.embedded&&!r.plinth)||group[0];
  function assign(r,key,label,confidence,material){
    r.out=add({key,label,source:'shape',confidence,...(material?{material}:{})});
  }
  // Paired near-round protrusions in the upper half, close in scale,
  // tessellation and elevation. Require evidence for both sides.
  const round=group.filter(r=>r!==host&&!r.plinth&&r.count>=32&&r.short>r.long*.52&&
    r.mid>r.long*.68&&r.long>span*.009&&r.long<span*(r.embedded ? .106 : .068)&&r.level>.48&&
    r.area<host.area*.024&&(!r.embedded||(r.level>.84&&r.count>=180&&group.length<64)));
  let pairs=0;
  for(const a of round){
    if(a.out!==undefined||pairs>=2)continue;
    let mate=null,score=Infinity;
    for(const b of round){
      if(a===b||b.out!==undefined||a.embedded!==b.embedded)continue;
      const d=Math.hypot(a.c[0]-b.c[0],a.c[1]-b.c[1])/a.long;
      const dz=Math.abs(a.c[2]-b.c[2])/a.long;
      if(d<.97||d>6.5||dz>.40||a.long/b.long<.8||a.long/b.long>1.25||
        a.area/b.area<.65||a.area/b.area>1.55||a.count/b.count<.70||a.count/b.count>1.43)continue;
      const cost=dz+Math.abs(a.area/b.area-1)+Math.abs(Math.log(d/2))*.22;
      if(cost<score){score=cost;mate=b;}
    }
    if(mate){
      pairs++;
      const label=pairs===1?'Eye pair':'Eye pair '+pairs;
      for(const r of [a,mate])assign(r,'eyes',label,.77,'obsidian');
    }
  }
  // Project the second and third dimensions along a thin axis. A loop
  // has a clear centre and samples in every angular sector.
  function loop(r){
    if(r.count<32||r.mid<.72*r.long||r.short>.7*r.long||r.long>span*.34||r.long<span*.035)return false;
    const axis=r.d.indexOf(r.short),u=(axis+1)%3,v=(axis+2)%3;
    let sectors=0;
    for(let j=0;j<r.points.length;j+=3){
      const x=(r.points[j+u]-r.c[u])/r.d[u],y=(r.points[j+v]-r.c[v])/r.d[v];
      const radius=x*x+y*y;
      if(radius<.025||radius>.37)return false;
      sectors|=1<<Math.min(15,Math.floor((Math.atan2(y,x)+Math.PI)*8/Math.PI));
    }
    return sectors===65535;
  }
  // Estimate orthogonal widths about a principal axis rather than relying
  // on axis-aligned boxes for long, angled accessories.
  function profile(r){
    const pts=r.points;
    let xx=0,xy=0,xz=0,yy=0,yz=0,zz=0;
    for(let j=0;j<pts.length;j+=3){
      const x=pts[j]-r.c[0],y=pts[j+1]-r.c[1],z=pts[j+2]-r.c[2];
      xx+=x*x;xy+=x*y;xz+=x*z;yy+=y*y;yz+=y*z;zz+=z*z;
    }
    let axis=[.37,.61,.71];
    const norm=a=>{const d=Math.hypot(...a)||1;return a.map(v=>v/d);};
    const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
    for(let i=0;i<10;i++){
      const [x,y,z]=axis;axis=norm([x*xx+y*xy+z*xz,x*xy+y*yy+z*yz,x*xz+y*yz+z*zz]);
    }
    const side=norm(cross(axis,Math.abs(axis[2])<.8?[0,0,1]:[1,0,0]));
    const up=cross(axis,side);
    function extent([x,y,z]){
      let lo=Infinity,hi=-Infinity;
      for(let j=0;j<pts.length;j+=3){
        const t=pts[j]*x+pts[j+1]*y+pts[j+2]*z;
        lo=Math.min(lo,t);hi=Math.max(hi,t);
      }
      return hi-lo;
    }
    let wide=0,thin=Infinity;
    for(let k=0;k<12;k++){
      const a=k*Math.PI/12,d=extent(side.map((v,i)=>v*Math.cos(a)+up[i]*Math.sin(a)));
      wide=Math.max(wide,d);thin=Math.min(thin,d);
    }
    return {aspect:extent(axis)/wide,flat:thin/wide};
  }
  let separate=0;
  const base=group.find(r=>r.plinth&&r!==host);
  for(const r of group){
    if(r.out!==undefined)continue;
    if(r===host){r.out=bodyId;continue;}
    if(r.plinth||base&&r.max[2]<=base.max[2]+height*.002&&r.floor){
      assign(r,'base','Base',.90,'stone');continue;
    }
    if(loop(r)){assign(r,'accessory','Loop',.81,'gold');continue;}
    if(r.embedded){r.out=bodyId;continue;}
    // Broad support under the core, including plinths taller than a disc.
    if(r.floor&&r.long>span*.21&&r.level<.29&&r.max[2]<z0+height*.58&&
       r.mid>r.long*.60&&Math.min(...r.d)>.22*r.long&&r.count<=256&&
       r.d[2]<Math.max(r.d[0],r.d[1])){
      assign(r,'base','Support',.63,'stone');continue;
    }
    if(r.long<span*.102||r.area<host.area*.0015){
      assign(r,'detail','Fine details',.51);continue;
    }
    const {aspect,flat}=profile(r);
    if(r.long>span*.255&&aspect>5.5&&r.count>=8&&r.mid<r.long*.75){
      if(flat<.58)assign(r,'weapon','Blade-like part',.64,'iron');
      else assign(r,'staff','Shaft',.67,'wood');
    }else if(r.long>span*.19&&flat<.32&&aspect<2.7&&r.level>.18&&!r.floor){
      if(aspect<1.35)assign(r,'shield','Plate',.58,'iron');
      else assign(r,'cloth','Drape',.52,'cloth');
    }else if(r.level>.82&&r.short>.47*r.long&&r.long<span*.29&&r.long>span*.12&&r.mid>.65*r.long){
      assign(r,'head','Head',.62);
    }else if(r.area>host.area*.18&&r.long>span*.32){
      // Large unlabelled pieces may be articulated anatomy. Allow the rig
      // (or connected sculpt classifier) to partition them with the body.
      r.out=bodyId;
    }else{
      assign(r,'accessory',++separate<=8?'Separate part '+separate:'Other pieces',.41);
    }
  }
  // A fused circular pedestal still has a broad planar rim at the
  // floor and a second broad horizontal deck above it. Reject separated
  // feet, small flats and prints resting directly on their belly.
  function pedestal(){
    if(base||!height||!host||host.count<512||!width)return null;
    let left=Infinity,right=-Infinity,front=Infinity,back=-Infinity;
    const bands=new Float64Array(401),epsilon=height*.00012;
    for(let f=0;f<F;f++){
      if(root(parent,f)!==host.owner)continue;
      const i=3*at(3*f),j=3*at(3*f+1),k=3*at(3*f+2);
      const low=Math.min(p[i+2],p[j+2],p[k+2]),high=Math.max(p[i+2],p[j+2],p[k+2]);
      if(high>z0+height*.2||high-low>epsilon)continue;
      bands[Math.round((high-z0)/height*2000)]+=area[f];
      if(high>z0+epsilon)continue;
      left=Math.min(left,p[i],p[j],p[k]);right=Math.max(right,p[i],p[j],p[k]);
      front=Math.min(front,p[i+1],p[j+1],p[k+1]);back=Math.max(back,p[i+1],p[j+1],p[k+1]);
    }
    const d=right-left;
    if(d<width*.24||Math.abs(d-(back-front))>d*.08||bands[0]<d*d*.2)return null;
    let top=0;
    for(let i=14;i<bands.length;i++)if(bands[i]>d*d*.45&&bands[i]<d*d*2.05)top=i;
    if(!top||top*height/2000>d*.23)return null;
    const cut=z0+height*(top+.85)/2000;
    const cx=(right+left)*.5,cy=(back+front)*.5;
    for(let i=0;i<n;i++){
      if(ids[i]===skip||p[3*i+2]>cut)continue;
      const x=p[3*i]-cx,y=p[3*i+1]-cy;
      if(x*x+y*y>.37*d*d)return null;
    }
    return {cut,id:add({key:'base',label:'Base',confidence:.79,material:'stone',source:'shape'})};
  }
  const deck=pedestal();
  for(let f=0;f<F;f++){
    const r=records.get(region[f]);
    let part=r?r.out:bodyId;
    if(deck&&part===bodyId&&Math.max(p[at(f*3)*3+2],p[at(f*3+1)*3+2],p[at(f*3+2)*3+2])<=deck.cut)part=deck.id;
    for(let j=f*3;j<f*3+3;j++){
      const i=at(j);
      if(ids[i]===pending)ids[i]=part;
    }
  }
  return finish();
}

if (typeof module !== 'undefined') module.exports={captureShell12,classifyShell12};
