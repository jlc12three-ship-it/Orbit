// A part preview shares Paint Studio's transaction and cancellation token.
// The map itself is never saved as a dense copy in a project. Reapply small
// swatch choices only when the recomputed partition has the same signature.
let partMap12=null,partLive12=false,partPicking12=false,partScanning12=false;
const partStatus12=Qt('partStatus12'),partList12=Qt('partList12');
function readPartPlan12(v){
  if(!v||typeof v.signature!=='string'||!/^\d{1,8}-[a-f0-9]{1,8}$/.test(v.signature)||
    typeof v.theme!=='string'||typeof v.seed!=='string'||(!Object.hasOwn(partThemes12,v.theme)&&v.theme!=='custom')||
    !/^#[a-f\d]{6}$/i.test(v.seed)||!v.edits||typeof v.edits!=='object')return null;
  const edits={};
  for(const [key,e] of Object.entries(v.edits)){
    if(!/^\d{1,3}$/.test(key)||+key>253||!e||typeof e!=='object')continue;
    const item={};
    if(typeof e.material==='string'&&Object.hasOwn(paintMaterials12,e.material))item.material=String(e.material);
    if(typeof e.tint==='string'&&/^#[a-f\d]{6}$/i.test(e.tint))item.tint=e.tint;
    if(e.skip===true)item.skip=true;
    edits[key]=item;
  }
  return {signature:v.signature,theme:v.theme,seed:v.seed,useRig:v.useRig!==false,edits};
}
function themeParts12(){
  return partThemes12[Qt('partTheme12').value]||harmony12(Qt('partSeed12').value);
}
function drawPartStripe12(){
  const palette=themeParts12();
  Qt('partStripe12').replaceChildren(...palette.colours.map(c=>{
    const swatch=document.createElement('span');swatch.style.backgroundColor=c;return swatch;
  }));
}
function pickMode12(active){
  partPicking12=active;
  Qt('partPick12').setAttribute('aria-pressed',String(active));
  Qt('partPick12').textContent=active?'Stop':'Pick';
  Dn.domElement.classList.toggle('partPicking12',active);
}
function resetPartPreview12(){
  pickMode12(false);
  if(!partLive12)return;
  partLive12=false;partScanning12=false;
  Qt('partCancel12').hidden=true;
  Qt('partCompare12').disabled=true;Qt('partApply12').disabled=true;
  Qt('partCompare12').textContent='See before';
  Qt('partCompare12').setAttribute('aria-pressed','false');
  Qt('partScan12').disabled=false;
  Qt('partRig12').disabled=false;partList12.disabled=false;
  if(partMap12){
    const saved=readPartPlan12(partMap12.committed);
    partMap12.edits=saved?.edits||{};
    if(saved){
      Qt('partTheme12').value=saved.theme;Qt('partSeed12').value=saved.seed;drawPartStripe12();
    }
    syncPartTarget12();
  }
  partStatus12.textContent='Preview cancelled.';
}
function clearPartMap12(){
  partMap12=null;pickMode12(false);
  partList12.replaceChildren(new Option('All parts','all'));
  Qt('partTools12').hidden=true;
  Qt('partRigLabel12').hidden=true;
  Qt('partRig12').checked=true;
  Qt('partScan12').textContent='Analyse & preview';
  Qt('partScan12').disabled=false;
  Qt('partRig12').disabled=false;partList12.disabled=false;
  Qt('partOnly12').checked=true;
  partStatus12.textContent='Preview to find paintable regions.';
}
function partSource12(part){
  return ({obj:'OBJ label',manual:'Mesh Parts',rig:'Rig estimate',shape:'Shape estimate'})[part.source]||'Estimate';
}
function syncPartTarget12(){
  if(!partMap12)return;
  const {parts,edits}=partMap12;
  const id=partList12.value==='all'?-1:Number(partList12.value);
  const item=parts[id];
  Qt('partEdit12').hidden=!item;
  const source=Qt('partSource12');
  if(!item){
    const methods=[...new Set(parts.map(p=>partSource12(p)))];
    const protectedCount=parts.filter((_,i)=>edits[i]?.skip).length;
    source.textContent=parts.length+' '+(parts.length===1?'region':'regions')+' / '+methods.join(' + ')+
      (protectedCount?' / '+protectedCount+' protected':'');
    return;
  }
  const edit=edits[id]||{};
  const look=partLooks12([item],themeParts12(),{0:{...edit,skip:false}})[0];
  Qt('partTint12').value=look.colours[1];
  Qt('partMaterial12').value=edit.material||'auto';
  Qt('partMaterial12').options[0].textContent='Suggested / '+paintMaterials12[partLooks12([item],themeParts12())[0].material][0];
  Qt('partSkip12').checked=!!edit.skip;
  Qt('partTint12').disabled=Qt('partMaterial12').disabled=!!edit.skip;
  source.textContent=partSource12(item)+' / '+item.count.toLocaleString()+' vertices';
}
function partButtons12(ready){
  partLive12=true;studioLive11=true;
  Qt('partScan12').disabled=partScanning12;
  Qt('partRig12').disabled=partScanning12;
  partList12.disabled=partScanning12;
  Qt('partCancel12').hidden=false;
  Qt('partCompare12').disabled=Qt('partApply12').disabled=!ready;
  Qt('partCompare12').setAttribute('aria-pressed','false');
  Qt('partCompare12').textContent='See before';
}
function installPartMap12(result,session,binding,readPlan){
  const {parts,ids,signature}=result;
  const saved=readPlan?layers93.slice().reverse().map(l=>readPartPlan12(l.partPlan12))
    .find(plan=>plan?.signature===signature):null;
  if(saved){
    Qt('partTheme12').value=saved.theme;Qt('partSeed12').value=saved.seed;drawPartStripe12();
  }
  partMap12={parts,ids,signature,session,binding,useRig:Qt('partRig12').checked,edits:readPartPlan12(saved)?.edits||{},committed:saved};
  partList12.replaceChildren(new Option('All parts ('+parts.length+')','all'));
  parts.forEach((p,i)=>{
    const o=new Option(p.label,String(i));
    o.dataset.key=p.key;o.dataset.source=p.source;o.dataset.count=String(p.count);
    partList12.append(o);
  });
  Qt('partTools12').hidden=false;
  Qt('partOnly12').checked=true;
  Qt('partScan12').textContent='Preview parts';
  syncPartTarget12();
}
function validPartMap12(){
  if(!partMap12||partMap12.session!==paintSurface11||partMap12.useRig!==Qt('partRig12').checked||partMap12.binding!==poseBinding)return false;
  const session=partMap12.session,g=pi.geometry;
  return session.geometry===g&&session.p===g.getAttribute('position')&&session.version===session.p.version&&
    session.index===g.index&&session.indexVersion===g.index?.version;
}
async function previewParts12(readPlan=true){
  if(!ready90()){partStatus12.textContent='Open a model to paint.';return;}
  if(stroke90!==null){partStatus12.textContent='Finish the current stroke first.';return;}
  if(!partLive12)cancelPreview99();
  clearTimeout(timer99);
  if(!canAddPaintLayer()){
    cancelPreview99();partStatus12.textContent='No room for another layer. Remove a layer first.';return;
  }
  const geometry=pi.geometry,binding=poseBinding,token=++effectRequest99;
  const current=()=>token===effectRequest99&&geometry===pi.geometry&&paintGeo90===geometry;
  const previous=preview99?.part?preview99:null;
  if(!partMap12&&readPlan){
    const previousPlan=layers93.slice().reverse().map(l=>readPartPlan12(l.partPlan12)).find(Boolean);
    if(previousPlan)Qt('partRig12').checked=previousPlan.useRig;
  }
  effectPending99=true;partScanning12=!validPartMap12();
  partButtons12(false);
  try{
    if(partScanning12){
      partStatus12.textContent='Reading surface and part boundaries...';
      const rig=Qt('partRig12').checked?captureRig12():null;
      Qt('partRigLabel12').hidden=!rig&&(!binding||Qt('partRig12').checked);
      const result=await surfaceJob11({type:'analyse',hints:{...captureShell12(),rig}},current);
      if(!current())return;
      if(!result||poseBinding!==binding)throw Error('Rig changed. Preview again.');
      installPartMap12(result,paintSurface11,binding,readPlan);
    }
    partScanning12=false;
    const {parts,edits,signature,session}=partMap12;
    const target=partList12.value==='all'?-1:+partList12.value;
    const only=Qt('partOnly12').checked?target:-1;
    const theme=themeParts12(),looks=partLooks12(parts,theme,edits);
    const selection=fillSelection?.geo===geometry?fillSelection.points:null;
    partStatus12.textContent='Preparing colours...';
    const settings={depth:.78,wear:.22,mix:1};
    const result=await surfaceJob11({type:'parts',signature,looks,settings,only,selection},current);
    if(!current())return;
    if(!validPartMap12())throw Error('Model changed. Preview again.');
    effectPending99=false;
    if(!result?.affected){
      if(previous){preview99=null;restoreStudioBase11(previous);}
      if(regionMesh105)regionMesh105.visible=true;
      partButtons12(false);
      partStatus12.textContent=selection?'Nothing to paint inside the selection. Esc clears it.':'Protected. Choose another part to paint.';
      return;
    }
    const caption=only>=0?parts[only].label:theme.name;
    let name=caption,suffix=2;
    while(layers93.some(l=>l.name===name))name=caption+' '+suffix++;
    const plan=readPartPlan12({signature,theme:Qt('partTheme12').value,seed:Qt('partSeed12').value,useRig:Qt('partRig12').checked,edits});
    const temp={name,visible:true,locked:false,opacity:1,a:result.a,finish:result.finish,partPlan12:plan};
    const original=previous??{
      colour:geometry.getAttribute('color'),finish:geometry.getAttribute('paintFinish95'),
      painted:geometry.userData.orbitPaint90,trans:geometry.userData.trans106,
      fresh:!geometry.userData.orbitPaint90||!geometry.getAttribute('color')||!geometry.getAttribute('paintFinish95')
    };
    preview99={...original,studio:true,part:true,temp,newLayer:true,geometry,position:session.p,
      version:session.version,index:session.index,indexVersion:session.indexVersion,selection};
    drawStudio11(preview99);partButtons12(true);
    partStatus12.textContent='Preview / '+result.affected.toLocaleString()+' vertices'+(selection?' in selection':'')+'.';
  }catch(error){
    if(current()){
      cancelPreview99();if(!validPartMap12())clearPartMap12();
      partStatus12.textContent=error.message;
    }
  }
}
function queueParts12(){
  if(!pi.visible||partScanning12)return;
  if(!partLive12)cancelPreview99();
  clearTimeout(timer99);effectRequest99++;effectPending99=true;
  partButtons12(false);partStatus12.textContent='Updating colours...';
  timer99=setTimeout(()=>previewParts12(false),120);
}
function choosePart12(id){
  if(!validPartMap12()||!partMap12.parts[id])return;
  partList12.value=String(id);Qt('partOnly12').checked=true;
  pickMode12(false);syncPartTarget12();queueParts12();
}
Qt('partScan12').onclick=()=>previewParts12();
Qt('partRig12').onchange=()=>{
  if(partLive12)cancelPreview99();
  pickMode12(false);previewParts12(false);
};
partList12.onchange=()=>{pickMode12(false);Qt('partOnly12').checked=true;syncPartTarget12();queueParts12();};
Qt('partTheme12').onchange=()=>{
  Qt('partSeed12').value=themeParts12().colours[0];
  drawPartStripe12();syncPartTarget12();queueParts12();
};
Qt('partSeed12').oninput=()=>{
  Qt('partTheme12').value='custom';drawPartStripe12();syncPartTarget12();queueParts12();
};
function editPart12(action){
  if(!validPartMap12()||partList12.value==='all')return;
  const id=+partList12.value;
  const edit=partMap12.edits[id]??={};
  action(edit);syncPartTarget12();queueParts12();
}
Qt('partTint12').oninput=e=>editPart12(edit=>edit.tint=e.target.value);
Qt('partMaterial12').onchange=e=>editPart12(edit=>{
  delete edit.tint;
  if(e.target.value==='auto')delete edit.material;else edit.material=e.target.value;
});
Qt('partOnly12').onchange=queueParts12;
Qt('partSkip12').onchange=e=>{
  if(e.target.checked)Qt('partOnly12').checked=false;
  editPart12(edit=>edit.skip=e.target.checked);
};
Qt('partPick12').onclick=()=>{
  if(!validPartMap12()){partStatus12.textContent='Preview the parts first.';return;}
  pickMode12(!partPicking12);
  partStatus12.textContent=partPicking12?'Click a surface to pick its part.':'Pick cancelled.';
};
Dn.domElement.addEventListener('pointerdown',e=>{
  if(!partPicking12||document.body.dataset.workspace!=='paint'||e.button!==0)return;
  e.preventDefault();e.stopImmediatePropagation();
  if(!validPartMap12()){pickMode12(false);partStatus12.textContent='Model changed. Preview again.';return;}
  const hit=hit96(e);
  if(!hit)return;
  const p=pi.geometry.getAttribute('position'),v=new N();
  let nearest=Infinity,id=255;
  for(const i of hit.ids){
    const d=v.fromBufferAttribute(p,i).distanceToSquared(hit.point);
    if(d<nearest){id=partMap12.ids[i];nearest=d;}
  }
  choosePart12(id);
},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&partPicking12)pickMode12(false);});
Qt('partPanel12').addEventListener('toggle',()=>{if(!Qt('partPanel12').open)pickMode12(false);});
Qt('partCompare12').onclick=()=>{
  if(!preview99?.part||effectPending99)return;
  const before=Qt('partCompare12').getAttribute('aria-pressed')!=='true';
  if(before)restoreStudioBase11(preview99);else drawStudio11(preview99);
  Qt('partCompare12').setAttribute('aria-pressed',String(before));
  Qt('partCompare12').textContent=before?'See after':'See before';
  partStatus12.textContent=before?'Before / current paint.':'Preview / '+preview99.temp.name+'.';
};
Qt('partApply12').onclick=()=>{
  if(!preview99?.part||effectPending99)return;
  const {temp,selection}=preview99;
  if(!validPartMap12()||!canAddPaintLayer()||selection!==(fillSelection?.geo===pi.geometry?fillSelection.points:null)){
    cancelPreview99();partStatus12.textContent='Model or selection changed. Preview again.';return;
  }
  partMap12.committed=temp.partPlan12;
  preview99=null;resetPartPreview12();studioButtons11(false);
  push90();active93=layers93.length;layers93.push(temp);
  if(regionMesh105)regionMesh105.visible=true;
  dirty96=null;drawLayers93();composite93();
  partStatus12.textContent='Applied to '+temp.name+'.';
};
Qt('partCancel12').onclick=cancelPreview99;
drawPartStripe12();
