// Keep a preview outside layers93 so saves, undo and exports see committed paint.
let studioLive11=false,studioBefore11=false;
const studioStatus11=Qt('studioStatus11'),studioCompare11=Qt('studioCompare11');
const studioTints11=Array.from(Qt('finishTints11').querySelectorAll('input'));
function studioButtons11(live,ready=false,before=false){
  studioLive11=live;studioBefore11=before;
  studioCompare11.disabled=!ready;
  studioCompare11.textContent=before?'See after':'See before';
  studioCompare11.setAttribute('aria-pressed',String(before));
  Qt('studioCancel11').disabled=!live;
  Qt('studioApply11').disabled=live&&!ready;
}
function restoreStudioBase11(preview) {
  if(preview.geometry!==pi.geometry)return;
  if(preview.fresh){
    const g=pi.geometry;
    for(const [name,attr] of [['color',preview.colour],['paintFinish95',preview.finish]]){
      if(attr)g.setAttribute(name,attr);else g.deleteAttribute(name);
    }
    if(preview.painted===undefined)delete g.userData.orbitPaint90;
    else g.userData.orbitPaint90=preview.painted;
    if(preview.trans===undefined)delete g.userData.trans106;
    else g.userData.trans106=preview.trans;
    material();
  }else{dirty96=null;composite93();}
}
function resetStudio11(){
  resetPartPreview12();
  if(!studioLive11)return;
  if(preview99?.studio){
    const last=preview99;preview99=null;
    restoreStudioBase11(last);
  }
  studioButtons11(false);
  studioStatus11.textContent='Preview cancelled.';
}
function drawStudio11(preview){
  if(regionMesh105)regionMesh105.visible=false;
  layers93.push(preview.temp);
  try{dirty96=null;composite93();}
  finally{layers93.pop();}
}
function selectedStudio11(){
  return Qt('studioSelected11').checked&&fillSelection?.geo===pi.geometry?fillSelection.points:null;
}
function commitStudio11(){
  if(!preview99?.studio||preview99.part)return;
  const {temp,geometry,selection,position,version,index,indexVersion}=preview99;
  if(geometry!==pi.geometry||selection!==selectedStudio11()||!canAddPaintLayer()||
     position!==geometry.getAttribute('position')||version!==position.version||
     geometry.index!==index||indexVersion!==index?.version){
    cancelPreview99();studioStatus11.textContent='Model or selection changed. Preview again.';return;
  }
  preview99=null;
  studioButtons11(false);
  push90();
  active93=layers93.length;
  layers93.push(temp);
  if(regionMesh105)regionMesh105.visible=true;
  drawLayers93();dirty96=null;composite93();
  studioStatus11.textContent='Applied to '+temp.name+'. Use Undo or adjust layer opacity.';
}
async function previewStudio11(apply=false){
  if(partLive12)cancelPreview99();
  if(!ready90()){studioStatus11.textContent='Open a model to paint.';return;}
  if(stroke90!==null){studioStatus11.textContent='Finish the current stroke first.';return;}
  const previous=preview99?.studio?preview99:null;
  if(!previous)cancelPreview99();
  clearTimeout(timer99);
  if(!canAddPaintLayer()){
    cancelPreview99();studioStatus11.textContent='No room for a new layer. Remove a layer or use Painting effects.';return;
  }
  const token=++effectRequest99,geometry=pi.geometry,selection=selectedStudio11();
  const position=geometry.getAttribute('position'),index=geometry.index;
  const current=()=>token===effectRequest99&&pi.geometry===geometry&&paintGeo90===geometry;
  const preset=paintLooks11[Qt('studioLook11').value];
  const look={...preset,colours:studioTints11.map(el=>el.value)};
  const settings={depth:+Qt('studioDepth11').value/100,wear:+Qt('studioWear11').value/100,mix:+Qt('studioMix11').value/100};
  effectPending99=true;
  studioButtons11(true);
  studioStatus11.textContent='Shading '+(selection?'selection':'model')+'...';
  try{
    const result=await surfaceJob11({type:'layer',look,settings,selection},current);
    if(!current())return;
    if(!result?.affected)throw Error('No surface selected.');
    let name=look.name,suffix=2;
    while(layers93.some(layer=>layer.name===name))name=look.name+' '+suffix++;
    const temp={name,a:result.a,finish:result.finish,visible:true,locked:false,opacity:1};
    const original=previous??{
      colour:geometry.getAttribute('color'),finish:geometry.getAttribute('paintFinish95'),
      painted:geometry.userData.orbitPaint90,trans:geometry.userData.trans106,
      fresh:!geometry.userData.orbitPaint90||!geometry.getAttribute('color')||!geometry.getAttribute('paintFinish95')
    };
    preview99={...original,studio:true,temp,newLayer:true,geometry,position,version:position.version,
      index,indexVersion:index?.version,selection};
    effectPending99=false;
    drawStudio11(preview99);
    studioButtons11(true,true);
    studioStatus11.textContent='Preview on '+(selection?'selection':'whole model')+' / '+result.affected.toLocaleString()+' vertices.';
    if(apply)commitStudio11();
  }catch(error){
    if(current()){cancelPreview99();studioStatus11.textContent=error.message;}
  }
}
function queueStudio11(){
  if(partLive12)cancelPreview99();
  if(!pi.visible)return;
  if(!preview99?.studio)cancelPreview99();
  clearTimeout(timer99);
  effectRequest99++;effectPending99=true;
  studioButtons11(true);
  studioStatus11.textContent='Updating finish...';
  timer99=setTimeout(()=>previewStudio11(false),120);
}
Qt('studioLook11').onchange=()=>{
  const look=paintLooks11[Qt('studioLook11').value];
  studioTints11.forEach((el,i)=>el.value=look.colours[i]);
  queueStudio11();
};
for(const el of Qt('finishForm11').querySelectorAll('input')){
  el.addEventListener('input',()=>{
    if(el.type==='range')el.parentElement.querySelector('output').textContent=el.value+'%';
    queueStudio11();
  });
}
Qt('studioPreview11').onclick=()=>previewStudio11();
Qt('studioApply11').onclick=()=>preview99?.studio&&!preview99.part?commitStudio11():previewStudio11(true);
Qt('studioCancel11').onclick=cancelPreview99;
studioCompare11.onclick=()=>{
  if(!preview99?.studio||preview99.geometry!==pi.geometry)return;
  const before=!studioBefore11;
  if(before)restoreStudioBase11(preview99);else drawStudio11(preview99);
  studioButtons11(true,true,before);
  studioStatus11.textContent=before?'Before / original paint.':'Preview / '+preview99.temp.name+'.';
};
document.addEventListener('orbit-paint-selection',()=>{
  studioStatus11.textContent=fillSelection?.geo===pi.geometry?
    'Region selected. Preview to see the finish.':'Preview a finish, then apply it as a new layer.';
});
new MutationObserver(()=>{
  if(document.body.dataset.workspace!=='paint'){
    if(studioLive11||effectPending99||preview99)cancelPreview99();
    releaseSurface11();clearPartMap12();
  }
}).observe(document.body,{attributes:true,attributeFilter:['data-workspace']});
Qt('effects94').addEventListener('click',event=>{
  if(event.target.closest('button'))queueEffect99();
});
const studioCss11=document.createElement('style');
studioCss11.textContent=`
#controlRail #panel #paint90 select,#paintDock94 select{appearance:none;-webkit-appearance:none;background:var(--orbit-control,#223444)!important;color:var(--orbit-text,#ebf5fc)!important;padding:4px 22px 4px 8px!important;background-image:linear-gradient(45deg,transparent 50%,currentColor 50%),linear-gradient(135deg,currentColor 50%,transparent 50%)!important;background-position:calc(100% - 14px) 50%,calc(100% - 10px) 50%!important;background-size:4px 4px!important;background-repeat:no-repeat!important}
@media(max-width:1520px){body[data-workspace="paint"] header .headerActions96 button>span{display:none!important}}

#panel #finishForm11{display:grid;gap:9px;padding:10px 12px 12px;box-sizing:border-box;min-width:0}
#panel #finishForm11>*{min-width:0;max-width:100%;margin:0!important}
#panel #finishForm11 select{width:100%!important;font-size:13px!important}
#panel #finishForm11 label{margin:0!important;font-size:11px!important}
#panel #finishTints11{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
#panel #finishTints11 label{display:grid;gap:3px;justify-items:center;cursor:pointer}
#panel #finishTints11 input[type=color]{width:100%!important;min-width:0;height:29px!important;cursor:pointer;padding:0!important;border-radius:5px;overflow:hidden;margin:0!important}
#finishTints11 input::-webkit-color-swatch-wrapper{padding:0}
#finishTints11 input::-webkit-color-swatch{border:0}
#panel #finishForm11 .finishSlider11{display:grid!important;align-items:center;grid-template-columns:67px minmax(0,1fr) 34px;gap:5px}
#panel #finishForm11 .finishSlider11 input{width:100%!important;min-width:0;margin:0!important}
#finishForm11 output{font:11px system-ui;font-variant-numeric:tabular-nums;text-align:right}
#panel #limitPaint11{display:flex!important;gap:6px;align-items:center}
#panel #limitPaint11 input{width:auto!important;margin:0!important}
#panel #finishForm11 .finishButtons11{display:grid;grid-template-columns:1.2fr 1fr;gap:6px}
#panel #finishForm11 button{margin:0!important;min-width:0;width:100%!important;min-height:30px!important;padding:4px!important;font-size:11px!important}
#panel #finishForm11 button:disabled{opacity:.52}
#panel #finishForm11 #studioApply11{background:#6de2c1!important;color:#092924!important;border-color:#6de2c1!important;font-weight:650}
#panel #finishForm11 #studioStatus11{display:block!important;line-height:1.4;font-size:11px;min-height:31px;letter-spacing:normal;white-space:normal;overflow-wrap:anywhere}
`;
studioCss11.textContent+=`
@media(max-height:800px){
 #panel #finishForm11{gap:5px;padding:7px 10px}
 #panel #finishForm11 #studioStatus11{min-height:16px;line-height:1.2;font-family:system-ui!important}
 #controlRail #panel #finishPanel11>summary{height:47px!important;min-height:47px!important;max-height:47px!important}
 #panel #finishTints11 input[type=color]{height:22px!important}
 #panel #finishForm11 button{min-height:26px!important}
}`;
document.head.append(studioCss11);
