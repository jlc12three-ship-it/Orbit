// The per-position ID is shared by picking, preview and commit. Unknown or
// hidden vertices have ID 255 and are never painted by a part operation.
function detectParts12(input) {
  const {positions,index,rig}=input,n=positions.length/3;
  if(!Number.isInteger(n)||!n)throw Error('No positions to analyse.');
  const shell=classifyShell12(input);
  if(!shell || shell.ids.length!==n)throw Error('Cannot read the model surface.');
  const bind=rig?classifyRig12({...rig,positions,index}):null;
  let bodyId=-1,largest=0;
  const named=p=>p?.source==='obj'||p?.source==='manual';
  for(let j=0;j<shell.parts.length;j++){
    const part=shell.parts[j];
    if(part.key==='body'&&!named(part)&&part.count>largest){largest=part.count;bodyId=j;}
  }
  const hasRig=bind&&bind.ids?.length===n&&bind.parts.some(p=>p.key!=='body'&&p.count>0);
  const shape=!hasRig&&bodyId>=0&&largest>=1200?
    classifyShape12({positions,index,shellIds:shell.ids,bodyId}):null;
  const anatomy=hasRig?bind:shape;
  const ids=new Uint8Array(n).fill(255),parts=[],lookup=new Map();
  const mapped=new Int16Array(anatomy?.parts.length??0).fill(-1);
  const byShell=new Int16Array(shell.parts.length).fill(-1);
  const mapPart=(src,id,source,table)=>{
    if(table[id]>=0)return table[id];
    const p=src.parts[id];
    if(!p)return 255;
    const label=String(p.label||'Surface').slice(0,66), key=p.key||'body';
    // Separate repeated OBJ names and disconnected accessories by ID.
    const serial=(lookup.get(label)||0)+1;
    lookup.set(label,serial);
    if(parts.length>=254)throw Error('Too many parts. Simplify the part groups.');
    table[id]=parts.length;
    parts.push({key,label:serial===1?label:label+' '+serial,
      confidence:Math.max(0,Math.min(1,Number(p.confidence)||0)),
      tone:p.tone,material:p.material||null,source,count:0});
    return table[id];
  };
  let fingerprint=2166136261;
  for(let i=0;i<n;i++){
    const sc=shell.ids[i],s=shell.parts[sc];
    if(!s)continue;
    const a=anatomy?.ids[i],r=anatomy?.parts[a];
    // Explicit part names win. A clearly bounded tiny feature or item takes
    // precedence over a bone which also carries the adjacent hand or head.
    const useRig=r&&!named(s)&&(hasRig?
      s.key==='body'||(s.key==='accessory'&&s.confidence<.5&&r.key!=='body'):
      sc===bodyId);
    const id=useRig?mapPart(anatomy,a,hasRig?'rig':'shape',mapped):
      mapPart(shell,sc,s.source||'shape',byShell);
    ids[i]=id;parts[id].count++;
    fingerprint=Math.imul(fingerprint^id,16777619);
  }
  if(!parts.length)throw Error('There are no visible parts to paint.');
  let alternate=null,mix=null;
  if(anatomy?.mix&&anatomy.alternate){
    alternate=ids.slice();mix=new Uint8Array(n);
    for(let i=0;i<n;i++){
      const id=ids[i],other=mapped[anatomy.alternate[i]];
      if((parts[id]?.source==='rig'||(!hasRig&&shell.ids[i]===bodyId))&&other>=0&&other!==id&&anatomy.mix[i]){
        alternate[i]=other;mix[i]=Math.min(127,anatomy.mix[i]);
      }
    }
  }
  for(const p of parts)for(const c of p.source+'/'+p.key+'/'+p.label)
    fingerprint=Math.imul(fingerprint^c.charCodeAt(0),16777619);
  return {ids,parts,alternate,mix,signature:n+'-'+(fingerprint>>>0).toString(16)};
}

// Palettes target material roles rather than array order, so separate hands or
// plates stay coordinated. Finishes are physical metalness/roughness triples
// for base, weathering and highlight. The user can override every assignment.
const partThemes12={
  crown:{name:'Royal cobalt',colours:['#244386','#088d81','#e5a53c','#d1dde0','#532346']},
  tide:{name:'Deep tide',colours:['#168697','#284e7d','#e38058','#d4eadb','#155565']},
  cinder:{name:'Ember guard',colours:['#8a3438','#4f3349','#efa442','#ebd1ab','#383449']},
  grove:{name:'Moss and oak',colours:['#456f49','#376960','#d6a34e','#ded9af','#725035']},
  plum:{name:'Orchid night',colours:['#67467e','#2e416f','#e99670','#dbc4db','#2a354b']}
};

const paintMaterials12={
 enamel:['Enamel','#3867a5',[.16,.07,.32],[.40,.62,.27]],
 skin:['Skin','#b4765a',[0,0,.01],[.61,.70,.49]],
 cloth:['Cloth','#86465d',[0,0,.015],[.84,.88,.70]],
 leather:['Leather','#844926',[.02,0,.055],[.60,.78,.48]],
 iron:['Steel','#9db0bc',[.82,.43,.9],[.34,.58,.24]],
 gold:['Gold','#e2a444',[.88,.78,.94],[.32,.43,.23]],
 bone:['Bone','#ead5a6',[0,.01,.045],[.66,.8,.47]],
 stone:['Stone','#6a707c',[.035,0,.05],[.83,.94,.71]],
 obsidian:['Obsidian','#202336',[.21,.13,.36],[.19,.28,.095]],
 wood:['Wood','#88512d',[0,0,.04],[.66,.82,.48]]
};

function harmony12(hex) {
  if(!/^#[a-f\d]{6}$/i.test(hex))throw Error('Choose a base colour.');
  const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
  const v=Math.max(r,g,b),d=v-Math.min(r,g,b);
  const h=d<.0001?210:60*(v===r?(g-b)/d:v===g?2+(b-r)/d:4+(r-g)/d);
  const tone=(hue,s,l)=>{
    const a=s*Math.min(l,1-l);
    return '#'+[0,8,4].map(n=>{
      const k=(n+(hue+720)/30)%12;
      return Math.round(255*(l-a*Math.max(-1,Math.min(k-3,9-k,1)))).toString(16).padStart(2,'0');
    }).join('');
  };
  return {name:'Custom harmony',colours:[hex,tone(h-32,.50,.34),tone(h+180,.73,.60),tone(h-12,.33,.83),tone(h+24,.32,.23)]};
}

function partLooks12(parts,theme='crown',edits={}){
  const palette=typeof theme==='string'?partThemes12[theme]:theme;
  if(!palette?.colours)throw Error('Select a colour scheme.');
  const [body,second,accent,pale,dark]=palette.colours;
  const blend=(a,b,t)=>'#'+[1,3,5].map(j=>Math.round(
    (1-t)*parseInt(a.slice(j,j+2),16)+t*parseInt(b.slice(j,j+2),16)).toString(16).padStart(2,'0')).join('');
  const map={
    body:['enamel',body],head:['enamel',blend(body,pale,.32)],neck:['enamel',blend(body,second,.30)],
    tail:['enamel',second],wings:['enamel',second],tentacles:['enamel',second],ears:['skin',accent],
    arms:['enamel',blend(body,second,.78)],legs:['enamel',blend(body,dark,.62)],limb:['enamel',second],
    hands:['leather',dark],feet:['leather',dark],claws:['bone',pale],teeth:['bone','#ffedc9'],
    eyes:['obsidian','#171829'],base:['stone','#575b6a'],detail:['gold',accent],
    hair:['cloth',dark],accessory:['gold',accent],weapon:['iron',pale],armour:['iron',second],
    shield:['iron',accent],staff:['wood','#9a6336'],metal:['iron',pale],skin:['skin','#bc8064'],
    cloth:['cloth',second],leather:['leather','#81492f']
  };
  return parts.map((p,i)=>{
    const override=edits[i]||{};
    if(override.skip)return null;
    const role=Object.hasOwn(map,p.key)?map[p.key]:
      ['enamel',p.key==='branch'?[second,accent,second,dark][(p.tone??(i+3))%4]:second];
    const suggested=Object.hasOwn(paintMaterials12,p.material)?p.material:role[0];
    const material=Object.hasOwn(paintMaterials12,override.material)?override.material:suggested;
    const [,defaultTint,metal,rough]=paintMaterials12[material];
    const natural=material!==role[0]||override.material?defaultTint:role[1];
    const base=/^#[a-f\d]{6}$/i.test(override.tint)?override.tint:natural;
    const glint=material==='gold'?'#fff0b4':material==='obsidian'?'#abbcde':pale;
    const shade=blend(base,'#110e1d',.73);
    const worn=blend(base,material==='gold'?'#427265':dark,.45);
    const edge=blend(base,glint,(material==='cloth'||material==='skin') ? .43 : material==='enamel' ? .55 : .68);
    return {name:p.label,material,colours:[shade,base,worn,edge],metal,rough};
  });
}

if (typeof module !== 'undefined') {
  var {classifyShell12}=require('./paint-shell12.cjs');
  var {classifyRig12}=require('./paint-rig12.cjs');
  var {classifyShape12}=require('./paint-shape12.cjs');
  module.exports={detectParts12,partLooks12,harmony12,partThemes12,paintMaterials12};
}
