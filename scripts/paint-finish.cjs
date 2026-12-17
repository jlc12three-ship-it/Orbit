// Palette order is shade, body, weathering, highlight. Colours start in sRGB.
// PBR triples are metalness and roughness for the body, wear and raised edges.
const paintLooks11 = {
  bronze: { name:'Verdigris bronze', colours:['#231525','#aa6339','#35aaa1','#ffd68a'], metal:[.68,.04,.82], rough:[.44,.81,.28] },
  glacier:{ name:'Glacier blue', colours:['#0f193d','#277cab','#5ecec4','#efffff'], metal:[.18,.06,.38], rough:[.37,.54,.22] },
  ember:  { name:'Ember scale', colours:['#1a0d21','#8b2631','#ed5026','#ffbe52'], metal:[.18,.05,.42], rough:[.57,.7,.34] },
  bone:   { name:'Antique ivory', colours:['#381e19','#d1ad75','#8d5534','#fff4cf'], metal:[.03,.01,.08], rough:[.63,.83,.44] },
  jade:   { name:'Forest jade', colours:['#0b1a29','#187466','#98b258','#f4e7a7'], metal:[.07,.02,.26], rough:[.35,.62,.23] },
  claret: { name:'Royal crimson', colours:['#1c0c31','#99254b','#471956','#ffce88'], metal:[.24,.05,.79], rough:[.5,.68,.27] }
};

// The same position gets the same grain across STL seams and successive previews.
// All distances are relative to the bounds, not to print units or world origin.
function finishLayer11(layer, positions, maps, look, settings, selection = null, partition = null) {
  const {ridge, cavity, exposure} = maps;
  const {a,finish} = layer;
  const n=positions.length/3;
  if(!Number.isInteger(n) || !n || a.length!==4*n || finish.length!==3*n ||
     [ridge,cavity,exposure].some(m=>m.length!==n) || (selection && selection.length!==n))
    throw new Error('The surface changed. Preview again.');
  const clamp=x=>Math.min(1,Math.max(0,x));
  const {depth,wear,mix}=settings;
  if(![depth,wear,mix].every(k=>Number.isFinite(k)&&k>=0&&k<=1))
    throw new Error('Invalid paint strength.');
  function compile(style){
    if(!style)return null;
    const [shade,body,patina,edge]=style.colours.map(hex=>{
    if(!/^#[a-f\d]{6}$/i.test(hex))throw new Error('Invalid colour.');
    return [1,3,5].map(j=>parseInt(hex.slice(j,j+2),16)/255);
  });
    return {shade,body,patina,edge,metal:style.metal,rough:style.rough};
  }
  if(partition && (partition.ids.length!==n || !partition.looks.length))
    throw Error('Scan the current mesh again.');
  const styles=partition?partition.looks.map(compile):[compile(look)];
  const only=partition?.only??-1;
  const linear=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4;

  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
  for(let i=0;i<positions.length;i+=3){
    const x=positions[i],y=positions[i+1],z=positions[i+2];
    x0=Math.min(x0,x); x1=Math.max(x1,x);
    y0=Math.min(y0,y); y1=Math.max(y1,y);
    z0=Math.min(z0,z); z1=Math.max(z1,z);
  }
  const span=Math.max(x1-x0,y1-y0,z1-z0,1e-12);
  if(!Number.isFinite(span))throw new Error('Invalid mesh coordinates.');
  function hash(x,y,z){
    let h=Math.imul(x,0x9e3779b1)^Math.imul(y,0x85ebca77)^Math.imul(z,0xc2b2ae3d);
    h=Math.imul(h^(h>>>16),0x7feb352d);
    h=Math.imul(h^(h>>>15),0x846ca68b);
    return ((h^(h>>>16))>>>0)/4294967296;
  }
  const smooth=x=>x*x*(3-2*x);
  const lerp=(v,w,t)=>v+(w-v)*t;
  function grain(x,y,z){
    const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z);
    const u=smooth(x-i),v=smooth(y-j),w=smooth(z-k);
    return lerp(lerp(lerp(hash(i,j,k),hash(i+1,j,k),u),lerp(hash(i,j+1,k),hash(i+1,j+1,k),u),v),
                lerp(lerp(hash(i,j,k+1),hash(i+1,j,k+1),u),lerp(hash(i,j+1,k+1),hash(i+1,j+1,k+1),u),v),w);
  }
  let count=0;
  for(let i=0;i<n;i++){
    if(!mix || (selection&&!selection[i]))continue;
    const id=partition?partition.ids[i]:0;
    if(only>=0&&id!==only)continue;
    const style=styles[id];
    if(!style)continue;
    const {shade,body,patina,edge,metal,rough}=style;
    // An isolated edit must never borrow colour from another part. Whole
    // coats may feather adjacent anatomical colours at uncertain joints.
    const next=only<0&&partition?.mix?.[i]?styles[partition.alternate[i]]:null;
    const fade=next?partition.mix[i]/255:0;
    const j=i*3,k=i*4, r=ridge[i], c=cavity[i], light=exposure[i];
    let erosion=0;
    if(wear>0){
      const x=(positions[j]-x0)*16/span,y=(positions[j+1]-y0)*16/span,z=(positions[j+2]-z0)*16/span;
      const cloud=.64*grain(x,y,z)+.36*grain(x*4.3,y*4.3,z*4.3);
      erosion=smooth(clamp((cloud-.61+.24*wear+.2*c-.16*r)*4.5))*Math.sqrt(wear);
    }
    const recess=clamp(depth*(1.12*c+.46*(1-light)**2));
    const high=clamp(depth*(1.25*r+.45*light**3)*(1-.68*c));
    for(let t=0;t<3;t++){
      const base=lerp(body[t],patina[t],erosion);
      let value=lerp(lerp(base,shade[t],recess),edge[t],high);
      if(next){
        const other=lerp(next.body[t],next.patina[t],erosion);
        value=lerp(value,lerp(lerp(other,next.shade[t],recess),next.edge[t],high),fade);
      }
      a[k+t]=linear(value);
    }
    a[k+3]=mix;
    finish[j]=lerp(lerp(metal[0],metal[1],erosion),metal[2],high);
    finish[j+1]=lerp(lerp(rough[0],rough[1],erosion),rough[2],high);
    if(next){
      finish[j]=lerp(finish[j],lerp(lerp(next.metal[0],next.metal[1],erosion),next.metal[2],high),fade);
      finish[j+1]=lerp(finish[j+1],lerp(lerp(next.rough[0],next.rough[1],erosion),next.rough[2],high),fade);
    }
    finish[j+2]=0;
    count++;
  }
  return count;
}

// Match a real drybrush to the raised profile. A flat upward-facing surface
// alone should not take paint, and a deep crease should stay dark.
function reliefMask11(mode,maps,detail){
  const {ridge,cavity,exposure}=maps;
  const mask=new Float32Array(ridge.length);
  const exponent=.52+detail*.96;
  for(let i=0;i<mask.length;i++){
    const r=ridge[i],c=cavity[i];
    const value=mode==='Wash'? c*(1-.6*r) : r*(1-.7*c)*(.76+.24*exposure[i]);
    mask[i]=Math.min(1,Math.max(0,value)**exponent);
  }
  return mask;
}

if (typeof module !== 'undefined') module.exports={paintLooks11,finishLayer11,reliefMask11};
