// Normalised landmarks from 3 orthographic views of each labelled example.
// A node describes its pivot, region of influence, falloff radii and
// rotation vector (degrees at full strength). Coordinates are in a matched frame.
function orbitAtlasNodes(key){
 const node=(label,parent,pivot,centre,radius,spin,phase=0)=>({label,parent,pivot,centre,radius,spin,phase});
 const root=p=>node('Support',-1,p,p,[1,1,1],[0,0,0]);
 if(key==='folded'||key==='young'){
  const young=key==='young',x=young?.46:.42,high=young?.54:.65;
  return [
   root([x,.44,.27]),
   node('Chest',0,[x,.45,.39],[x,.5,.6],[.29,.34,.53],[.74,0,0]),
   node('Neck',1,[x,.60,high],[x,.72,high+.1],[.17,.28,.37],[.73,0,.52],.48),
   node('Head',2,[x,.84,young?.80:.84],[x,.935,.84],[.17,.21,.32],[-1.24,0,.45],.79),
   ...[-1,1].map((s,i)=>node(i?'Wing B':'Wing A',0,[x+s*.12,.50,high-.03],
     [x+s*(young?.31:.30),young?.59:.4,young?.41:.52],[.26,.49,.54],[0,s*.94,s*.30],.42)),
   node('Tail root',0,[x,.38,.24],[x,.26,.23],[.16,.19,.30],[0,0,1.2],.76),
   node('Tail arc',6,[x+.07,young?.1:.17,.18],[x+.26,young?.08:.15,.23],[.40,.146,.4],[0,0,1.38],1.36)
  ];
 }
 if(key==='twins')return [
  root([.5,.54,.52]),node('Rib cage',0,[.5,.55,.55],[.5,.39,.74],[.44,.47,.43],[-.92,0,.12]),
  ...[-1,1].map((s,i)=>node(i?'Head B':'Head A',1,[.5+s*.17,.21,.77],[.5+s*.205,.11,.78],[.28,.24,.31],[i?-1.3:1.14,s*.42,s*1.85],i?1.4:.24)),
  node('Tail',0,[.5,.7,.72],[.5,.90,.73],[.14,.26,.27],[0,0,2.38],1.2)
 ];
 if(key==='crawler')return [
  root([.5,.45,.19]),node('Rib cage',0,[.5,.42,.4],[.5,.38,.64],[.42,.44,.58],[-.48,0,.1]),
  node('Head',1,[.5,.19,.5],[.5,.09,.54],[.30,.21,.34],[.72,0,.68],.58),
  node('Tail',0,[.5,.70,.25],[.5,.87,.23],[.17,.28,.36],[0,0,1.05],1.1),
  ...[-1,1].flatMap((s,n)=>[.175,.31,.47,.60].map((y,j)=>node((n?'B':'A')+' leg '+(j+1),0,[.5+.2*s,y,.35],[.5+.28*s,y,.2],[.23,.103,.34],[0,0,0])))
 ];
 if(key==='pincers')return [
  root([.50,.50,.15]),node('Carapace',0,[.50,.5,.14],[.5,.4,.22],[.22,.29,.22],[-.75,0,0]),
  node('Tail bend',0,[.5,.73,.23],[.5,.80,.54],[.18,.22,.5],[0,1.0,.42],.42),
  node('Tail crest',2,[.5,.73,.84],[.5,.66,.92],[.19,.30,.28],[1.18,.54,0],.86),
  node('Stinger',3,[.5,.47,.90],[.5,.39,.87],[.16,.20,.24],[-1.6,.65,0],1.37),
  ...[-1,1].map((s,i)=>node(i?'Claw B':'Claw A',0,[.5+s*.23,.35,.2],[.5+s*.32,.19,.31],[.24,.26,.33],[0,0,s*1.24],.4+i*.61))
 ];
 if(key==='mantle')return [
  root([.5,.50,.25]),node('Mantle',0,[.50,.51,.39],[.5,.74,.67],[.3,.49,.64],[.7,0,0]),
  node('Head',1,[.50,.46,.54],[.5,.42,.65],[.25,.26,.59],[-.63,.25,.48],.3),
  ...[[.19,.23],[.26,.67],[.35,.19],[.43,.10],[.64,.15],[.8,.28],[.76,.56],[.72,.72]].map(([x,y],i)=>
    node('Arm '+(i+1),0,[.5+(x-.5)*.65,.44+(y-.44)*.6,.31],[x,y,.35],[.16,.22,.6],[.72,.27,.55],i*.73))
 ];
 if(key==='cloak')return [
  root([.50,.48,.34]),node('Torso',0,[.50,.48,.50],[.52,.49,.69],[.29,.36,.40],[-.88,.48,.30]),
  node('Head',1,[.52,.49,.79],[.52,.52,.90],[.20,.28,.25],[1.16,0,1.65],.59),
  node('Free arm',1,[.67,.50,.71],[.73,.53,.61],[.16,.19,.24],[.32,-.45,0],.82),
  node('Staff grip',0,[.28,.16,.59],[.28,.16,.59],[.18,.2,.58],[0,0,0])
 ];
 if(key==='hair')return [
  root([.49,.54,.38]),
  node('Torso',0,[.49,.51,.54],[.47,.50,.73],[.49,.54,.39],[-.98,.12,.15]),
  node('Head',1,[.49,.56,.81],[.49,.52,.944],[.37,.48,.17],[.85,-.42,1.68],.5),
  ...[-1,1].map((v,i)=>node(i?'Arm B':'Arm A',1,[.49+v*.22,.52,.74],[.49+v*.342,.34,.58],[.19,.46,.32],[.23,.26*v,-.18],.48+i*.72))
 ];
 if(key==='shield')return [
  root([.50,.68,.28]),
  node('Chest',0,[.5,.64,.45],[.51,.65,.66],[.46,.44,.48],[-.91,.14,.06]),
  node('Head',1,[.5,.66,.80],[.5,.64,.92],[.202,.26,.20],[.21,-.3,-1.72],.44),
  node('Raised arm',1,[.30,.69,.75],[.075,.35,.61],[.29,.53,.26],[0,.45,.12],.7),
  node('Shield arm',1,[.72,.68,.75],[.84,.45,.58],[.32,.36,.31],[.28,-.19,.02],.97)
 ];
 if(key==='staff')return [
  root([.51,.45,.31]),
  node('Torso',0,[.54,.46,.5],[.54,.53,.70],[.44,.34,.42],[-.85,.24,.14]),
  node('Head',1,[.54,.50,.81],[.54,.54,.91],[.195,.224,.18],[.75,-.16,-1.96],.62),
  node('Bent arm',1,[.41,.46,.74],[.35,.41,.68],[.24,.21,.22],[.53,.31,.18],.83),
  node('Pack',1,[.55,.59,.68],[.60,.72,.73],[.38,.33,.36],[0,0,0]),
  node('Staff arm',1,[.67,.43,.74],[.774,.39,.74],[.26,.28,.48],[.08,-.12,.32],.45)
 ];
 return null;
}

function orbitAtlasWeights(input){
 const {rest,rigidOwners,atlas}=input,{nodes,axes,size,origin,key}=atlas;
 const n=rest.length/3,weights=new Float32Array(n*4),owners=new Uint8Array(n*4);
 const smooth=x=>x<0?0:x>1?1:x*x*(3-2*x);
 const row=new Float64Array(nodes.length),best=new Int32Array(3);
 const h0=atlas.shelf??0;
 for(let v=0;v<n;v++){
  const k=v*4,rigid=rigidOwners[v];
  if(rigid>=0){owners[k]=rigid;weights[k]=1;continue;}
  const a=rest[v*3]-origin[0],b=rest[v*3+1]-origin[1],c=rest[v*3+2]-origin[2];
  const local=i=>(a*axes[i][0]+b*axes[i][1]+c*axes[i][2])/size[i];
  const x=local(0),y=local(1),z=local(2);
  let amount=smooth((z-h0-.036)/.22);
  if(key==='young'||key==='folded')amount=smooth((z-.115)/.24);
  if(key==='crawler')amount=smooth((z-.080)/.28);
  if(key==='hair')amount=smooth((z-.38)/.22);
  if(key==='staff')amount=smooth((z-.42)/.23);
  if(key==='shield')amount=smooth((z-.31)/.23);
  if(key==='twins')amount=smooth((z-.41)/.2);
  if(key==='cloak')amount*=smooth((Math.hypot(x-.28,y-.16)-.15)/.14)*smooth((z-.39)/.22);
  if(!amount){weights[k]=1;continue;}
  best.fill(0);
  for(let j=1;j<nodes.length;j++){
   const obj=nodes[j],p=obj.centre,r=obj.radius;
   let t=((x-p[0])/r[0])**2+((y-p[1])/r[1])**2+((z-p[2])/r[2])**2;
   row[j]=smooth(1-t*.67)**2;
   if(key==='twins'&&(j===2||j===3))row[j]*=smooth((j===2?.5-x:x-.5)/.12);
   if(row[j]>row[best[0]]){best[2]=best[1];best[1]=best[0];best[0]=j;}
   else if(row[j]>row[best[1]]){best[2]=best[1];best[1]=j;}
   else if(row[j]>row[best[2]])best[2]=j;
  }
  const sum=row[best[0]]+row[best[1]]+row[best[2]];
  const m=amount*smooth(sum/.42);
  weights[k]=1-m;
  if(sum>0)for(let j=0;j<3;j++){
   owners[k+1+j]=best[j];weights[k+1+j]=m*row[best[j]]/sum;
  }
  for(let j=1;j<4;j++)if(weights[k+j]>weights[k]){
   const u=owners[k],w=weights[k];owners[k]=owners[k+j];weights[k]=weights[k+j];owners[k+j]=u;weights[k+j]=w;
  }
 }
 // Preserve narrow triangles on folded membranes. Nonlinear weight
 // falloff can move the middle corner across the edge. Interpolate its
 // influences from the endpoints and weld all copies to the same result.
 if(atlas.refineThin&&!input.index&&(key==='folded'||key==='young')&&n%3===0){
  const edits=new Map(),point=i=>rest[i]+','+rest[i+1]+','+rest[i+2];
  const sq=(p,q)=>(rest[p]-rest[q])**2+(rest[p+1]-rest[q+1])**2+(rest[p+2]-rest[q+2])**2;
  for(let k=0;k<rest.length;k+=9){
   const ab=sq(k,k+3),ac=sq(k,k+6),bc=sq(k+3,k+6),L=Math.max(ab,ac,bc);
   if(!(L>0))continue;
   const a=bc===L?k+3:k,b=bc===L||ac===L?k+6:k+3,c=3*k+9-a-b;
   const t=(sq(a,c)+L-sq(b,c))/(2*L);
   const aspect=sq(a,c)/L-t*t;
   if(t<=0||t>=1||aspect>=.023*.023||rigidOwners[a/3]>=0||rigidOwners[b/3]>=0||rigidOwners[c/3]>=0)continue;
   const mix=new Map();
   for(const id of [a,b]){
    const start=id/3*4;
    for(let q=start;q<start+4;q++)if(weights[q]>0){
     const owner=owners[q];
     mix.set(owner,(mix.get(owner)||0)+weights[q]*(id===a?1-t:t));
    }
   }
   if(mix.size>4)continue;
   const id=point(c);
   if(edits.has(id)&&edits.get(id).aspect<=aspect)continue;
   edits.set(id,{aspect,parts:[...mix.entries()].sort((u,v)=>v[1]-u[1])});
  }
  if(edits.size){
   const X=new Set([...edits.keys()].map(k=>Number(k.split(',')[0])));
   for(let v=0;v<n;v++)if(X.has(rest[3*v])&&rigidOwners[v]<0){
    const match=edits.get(point(3*v));
    if(!match)continue;
    for(let j=0;j<4;j++){
     const item=match.parts[j];owners[4*v+j]=item?.[0]??0;weights[4*v+j]=item?.[1]??0;
    }
   }
  }
 }
 return {weights,owners};
}

function orbitAtlasAngles(i,seconds,amount,fit){
 const node=fit?.nodes?.[i];
 if(!node||!seconds||!amount)return [0,0,0];
 const t=seconds*Math.PI/2.6;
 const w=Math.sin(t-node.phase)*Math.min(1,seconds*1.75)+.12*Math.sin(2*t);
 return fit.axes.map((_,j)=>fit.axes.reduce((s,axis,k)=>s+axis[j]*node.spin[k],0)*w*Math.min(amount,1));
}
module.exports={orbitAtlasNodes,orbitAtlasWeights,orbitAtlasAngles};

