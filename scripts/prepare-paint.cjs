const fs = require('node:fs');
module.exports = function preparePaint(source) {
  function edit(before, after) {
    const start = source.indexOf(before);
    if (start < 0 || source.indexOf(before, start + before.length) !== -1) {
      throw new Error('Could not locate Orbit painting section: ' + before);
    }
    source = source.slice(0, start) + after + source.slice(start + before.length);
  }
  function section(start, end, replacement) {
    const offset = source.indexOf(start);
    const finish = source.indexOf(end, offset + start.length);
    if (offset < 0 || finish < 0) throw new Error('Could not locate Orbit painting section: ' + start);
    edit(source.slice(offset, finish), replacement);
  }

  const topology = fs.readFileSync(require.resolve('./paint-topology.cjs'), 'ascii').split('if (typeof module')[0];
  edit('function layer93(name){', topology + 'function layer93(name){');
  const picking = fs.readFileSync(require.resolve('./mesh-picking.cjs'), 'ascii').split('if (typeof module')[0];
  section('function hit96(', 'let regionMode105', picking + `const paintPickingCache = new WeakMap();
function hit96(event){
 const rect=Dn.domElement.getBoundingClientRect();
 if(!rect.width||!rect.height)return null;
 mi.updateMatrixWorld();pi.updateMatrixWorld(true);
 const origin=pi.worldToLocal(mi.position.clone());
 const end=pi.worldToLocal(new N((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2,.5).unproject(mi));
 const ray=new oi(origin,end.sub(origin).normalize());
 const geometry=pi.geometry,position=geometry.getAttribute('position'),index=geometry.index;
 const count=Math.floor((index?.count??position.count)/3);
 const a=new N(),b=new N(),c=new N(),hit=new N();
 let best=Infinity,result=null;
 function testFace(face){
  const corner=face*3;
  const ia=index?index.getX(corner):corner,ib=index?index.getX(corner+1):corner+1,ic=index?index.getX(corner+2):corner+2;
  a.fromBufferAttribute(position,ia);b.fromBufferAttribute(position,ib);c.fromBufferAttribute(position,ic);
  if(ray.intersectTriangle(a,b,c,false,hit)){
   const distance=hit.distanceToSquared(origin);
   if(distance<best||(distance===best&&(!result||face<result.face))){
    best=distance;
    result={point:hit.clone(),ids:[ia,ib,ic],face,normal:new N().subVectors(b,a).cross(new N().subVectors(c,a)).normalize()};
   }
  }
  return best;
 }
 if(count<2048||poseIdle||pilot){
  for(let face=0;face<count;face++)testFace(face);
 }else{
  let cached=paintPickingCache.get(geometry);
  if(!cached||cached.position!==position||cached.index!==index||
      cached.positionVersion!==position.version||cached.indexVersion!==index?.version){
   try{
    cached={position,index,positionVersion:position.version,indexVersion:index?.version,tree:buildMeshPickingIndex(position,index)};
   }catch(error){
    if(!(error instanceof RangeError))throw error;
    cached={position,index,positionVersion:position.version,indexVersion:index?.version,tree:null};
   }
   paintPickingCache.set(geometry,cached);
  }
  if(cached.tree)visitMeshPickingIndex(cached.tree,ray,testFace);
  else for(let face=0;face<count;face++)testFace(face);
 }
 return result;
}
`);
  edit('let regionMode105=false,region105=null,regionMesh105=null;', `let regionMode105=false,region105=null,regionMesh105=null;
let paintTopology=null,paintTopologyGeometry=null,paintTopologyIndex=null,paintTopologyVersion=-1;
let paintTopologyPosition=null,paintTopologyPositionVersion=-1;
function paintTopologyIsCurrent(g){
 const p=g.getAttribute('position');
 return paintTopology&&g===paintTopologyGeometry&&g.index===paintTopologyIndex&&
  (g.index?.version??-1)===paintTopologyVersion&&p===paintTopologyPosition&&p.version===paintTopologyPositionVersion;
}
function cachedPaintTopology(g){
 if(!paintTopologyIsCurrent(g)){
  if(region105||fillSelection)clearRegion105();
  const index=g.index,p=g.getAttribute('position');
  paintTopology=null;
  paintTopology=buildPaintTopology(p,index,Math.max(1e-9,g.boundingSphere.radius*1e-6));
  paintTopologyGeometry=g;paintTopologyIndex=index;paintTopologyVersion=index?.version??-1;
  paintTopologyPosition=p;paintTopologyPositionVersion=p.version;
 }
 return paintTopology;
}
function paintLayerWritable(){
 const layer=layers93[active93];
 if(layer?.visible&&layer.opacity>0&&!layer.locked)return true;
 paintNote90('Choose a visible, unlocked layer with opacity above zero.');
 return false;
}
function canAddPaintLayer(){
 return layers93.length<8&&base93.length/3*28*(layers93.length+1)<=192*1024*1024;
}`);
  section('function selectRegion105(', 'function dab90(', `function showPaintRegion(g,topology,seen,seed){
 clearRegion105(true);
 const p=g.getAttribute('position'),vertices=topology.vertices;
 const points=fillSelection?.seen===seen?fillSelection.points:new Uint8Array(p.count);
 let count=0;
 for(let i=0;i<seen.length;i++)count+=seen[i];
 if(!count){Qt('regionNote105').textContent='Selection cleared.';return;}
 const overlay=new Float32Array(count*9);
 let write=0;
 for(let i=0;i<seen.length;i++)if(seen[i]){
  for(let corner=i*3;corner<i*3+3;corner++){
   const vertex=vertices[corner];points[vertex]=1;
   overlay[write++]=p.getX(vertex);overlay[write++]=p.getY(vertex);overlay[write++]=p.getZ(vertex);
  }
 }
 region105={geo:g,points,seen,seed,count};
 const geometry=new Ce();geometry.setAttribute('position',new le(overlay,3));
 regionMesh105=new Qe(geometry,new Er({color:0x39e9cf,transparent:true,opacity:.45,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,side:tn}));
 pi.add(regionMesh105);
 Qt('regionNote105').textContent=count.toLocaleString()+' faces highlighted.';
 gi=true;
}
let fillPointer=null,fillPreviewTimer=0,fillHeld=false,fillSelection=null;
function setFillSelection(selection){
 if(fillSelection===selection)return;
 fillSelection=selection;
 Qt('regionCancel105').disabled=!selection;
 if(!selection)Qt('regionNote105').textContent='';
 if(preview99||effectPending99)cancelPreview99();
 document.dispatchEvent(new Event('orbit-paint-selection'));
}
function resetPaintRegions(){
 clearTimeout(fillPreviewTimer);fillPreviewTimer=0;fillHeld=false;fillPointer=null;
 clearRegion105();
 paintTopology=paintTopologyGeometry=paintTopologyIndex=paintTopologyPosition=null;
 paintTopologyVersion=paintTopologyPositionVersion=-1;
 Qt('regionNote105').textContent='';
}
function clearFillHover(){
 clearTimeout(fillPreviewTimer);fillPreviewTimer=0;
 if(fillSelection?.geo===pi.geometry&&paintTopologyIsCurrent(pi.geometry)){
  if(region105?.seen!==fillSelection.seen)
   showPaintRegion(fillSelection.geo,fillSelection.topology,fillSelection.seen,null);
 }else if(region105||fillSelection){clearRegion105();Qt('regionNote105').textContent='';}
}
function previewFillAt(hit){
 const g=pi.geometry,topology=paintTopologyForFill(g);
 if(!topology)return;
 const tolerance=Number(Qt('fillTolerance100').value),protect=Qt('protectGrooves11').checked;
 if(region105?.geo===g&&region105.seed===hit.face&&region105.tolerance===tolerance&&region105.protect===protect)return;
 const seen=growPaintRegion(topology,hit.face,tolerance,protect);
 const selected=fillSelection?.topology===topology?fillSelection.seen:null;
 if(selected)for(let i=0;i<seen.length;i++)seen[i]|=selected[i];
 showPaintRegion(g,topology,seen,hit.face);
 if(region105){region105.tolerance=tolerance;region105.protect=protect;}
}
function queueFillHover(){
 if(fillPreviewTimer||!fillHeld||!fillPointer)return;
 fillPreviewTimer=setTimeout(()=>{
  fillPreviewTimer=0;
  if(!fillHeld||!fillPointer||document.body.dataset.workspace!=='paint'||!pi.visible||stroke90!==null)return;
  const hit=hit96(fillPointer);
  if(hit)previewFillAt(hit);else clearFillHover();
 },45);
}
Qt('fillTolerance100').addEventListener('input',()=>{
 Qt('fillToleranceValue').textContent=Qt('fillTolerance100').value+'%';
 queueFillHover();
});
Qt('protectGrooves11').addEventListener('change',queueFillHover);
Qt('regionCancel105').onclick=()=>{clearRegion105();clearFillHover();};
Dn.domElement.addEventListener('pointermove',e=>{
 fillPointer={clientX:e.clientX,clientY:e.clientY};
 fillHeld=e.ctrlKey;
 if(fillHeld)queueFillHover();else clearFillHover();
},true);
Dn.domElement.addEventListener('pointerleave',()=>{fillPointer=null;clearFillHover();});
document.addEventListener('keydown',e=>{
 if(e.key==='Control'&&document.body.dataset.workspace==='paint'){fillHeld=true;queueFillHover();}
 if(e.key==='Escape'&&document.body.dataset.workspace==='paint'){clearRegion105();clearFillHover();}
});
document.addEventListener('keyup',e=>{
 if(e.key==='Control'){fillHeld=false;clearFillHover();}
});
window.addEventListener('blur',()=>{fillHeld=false;fillPointer=null;clearFillHover();});
function paintTopologyForFill(g){
 try{
  const topology=cachedPaintTopology(g);
  if(!topology)paintNote90('This model has no paintable faces.');
  return topology;
 }catch(error){
  if(!(error instanceof RangeError))throw error;
  paintNote90('This mesh exceeds available memory for Smart Fill.');
  return null;
 }
}
function paintSelectedPoints(points){
 const alpha=+Qt('strength90').value/100;
 if(!alpha){paintNote90('Increase Strength to paint the selection.');return false;}
 push90();
 const colour=new Ft(Qt('color90').value);
 const finish=finish105();
 for(let i=0;i<points.length;i++)if(points[i])paintVertex93(i,colour,alpha,false,finish);
 composite93();
 return true;
}
function addCtrlFillRegion(event){
 if(!ready90())return;
 const hit=hit96(event);
 if(!hit)return;
 previewFillAt(hit);
 if(!region105||region105.geo!==pi.geometry||region105.seed!==hit.face)return;
 setFillSelection({geo:pi.geometry,topology:paintTopology,seen:region105.seen,points:region105.points});
 Qt('regionNote105').textContent=region105.count.toLocaleString()+' faces selected.';
}
function commitSmartFill(event){
 if(!ready90()||!paintLayerWritable())return;
 if(fillSelection?.geo===pi.geometry)clearFillHover();
 else{
  const hit=hit96(event);
  if(!hit)return;
  previewFillAt(hit);
  if(region105?.seed!==hit.face)return;
 }
 if(!region105||!paintSelectedPoints(region105.points))return;
 const count=region105.count;
 clearRegion105();Qt('regionNote105').textContent='';
 paintNote90('Filled '+count.toLocaleString()+' faces. Undo to revise.');
}
`);
  edit("if(regionMode105){selectRegion105(hit,ev.shiftKey);return}", "");
  section("if(tool==='Smart fill'){let a=adjacency93(p);", 'let hits=[],rr=0,gg=0,bb=0,w=0;', '{');
  edit("if(regionMode105){dab90(e);return}if(Qt('tool90').value!=='Pick colour')push90();", "if(Qt('tool90').value!=='Pick colour'){if(!paintLayerWritable())return;push90();}");
  edit("Qt('fill90').onclick=()=>{if(!ready90())return;", "Qt('fill90').onclick=()=>{if(!ready90()||!paintLayerWritable())return;");
  edit("Qt('clear90').onclick=()=>{if(!ready90())return;", "Qt('clear90').onclick=()=>{if(!ready90()||!paintLayerWritable())return;");
  edit("opacity:1,a:new Float32Array", "opacity:1,locked:false,a:new Float32Array");
  edit(' row.append(visibility,name,opacity);', ` const lock=document.createElement('button');lock.type='button';
 lock.textContent=layer.locked?'Unlock':'Lock';lock.setAttribute('aria-pressed',String(!!layer.locked));
 lock.setAttribute('aria-label',(layer.locked?'Unlock ':'Lock ')+layer.name);
 lock.onclick=()=>{push90();layer.locked=!layer.locked;drawLayers93();};
 row.append(visibility,name,opacity,lock);`);
  edit('21px 21px;gap:3px;align-items:center}', '42px 21px 21px;gap:3px;align-items:center}');
  edit('const list=Qt(\'layers93\');list.replaceChildren();', "const list=Qt('layers93');list.replaceChildren();Qt('rename94').value=layers93[active93]?.name??'';");
  section("const layerTypes98=Qt('layerType98')", 'const animationGroups98=', `const layerTypes98=Qt('layerType98');
layerTypes98.hidden=false;layerTypes98.setAttribute('aria-label','New layer type');
const duplicatePaintLayer=document.createElement('button');
duplicatePaintLayer.type='button';duplicatePaintLayer.textContent='Duplicate layer';
Qt('add93').after(duplicatePaintLayer);
duplicatePaintLayer.onclick=()=>{
 if(!ready90())return;
 if(!canAddPaintLayer()){paintNote90('Layer memory limit reached.');return;}
 push90();
 const layer=layers93[active93];
 layers93.splice(++active93,0,{...layer,name:layer.name+' copy',locked:false,a:layer.a.slice(),finish:layer.finish.slice()});
 drawLayers93();composite93();
};
Qt('opacity93').previousElementSibling.hidden=true;Qt('opacity93').hidden=true;
Qt('previewNote99').hidden=false;
Qt('previewNote99').setAttribute('role','status');
`);
  edit("function paintVertex93(i,v,a,erase=false)", "function paintVertex93(i,v,a,erase=false,finishValues=null)");
  edit("values=finish105();for(let h=0;h<3;h++)", "values=finishValues??finish105();for(let h=0;h<3;h++)");
  edit("let affected=0;for(let i=0;i<p.count;i++){let a=mask[i]*power;if(a>.001){paintVertex93(i,v,a);affected++;}}return affected;",
    "let affected=0;const finish=finish105();for(let i=0;i<p.count;i++){let a=mask[i]*power;if(a>.001&&(!selection||selection[i])){paintVertex93(i,v,a,false,finish);affected++;}}return affected;");
  edit("function effectRun99(){", "async function prepareEffectMask99(current){");
  edit('for(let g=0;g<adj.groups.length;g++){let i=adj.groups[g][0],normal=normals[g]',
    'for(let g=0;g<adj.groups.length;g++){if(g>0&&g%4096===0){await new Promise(resolve=>setTimeout(resolve,0));if(!current())return null;}let i=adj.groups[g][0],normal=normals[g]');
  edit('for(let i=0;i<p.count;i++){let up=Math.max(0,n.getZ(i))',
    'for(let i=0;i<p.count;i++){if(i>0&&i%4096===0){await new Promise(resolve=>setTimeout(resolve,0));if(!current())return null;}let up=Math.max(0,n.getZ(i))');
  edit('effectCache99={key:cacheKey,mask};}let affected=0;const finish=finish105();for(let i=0;i<p.count;i++)',
    `effectCache99={key:cacheKey,mask};}return {mask,power,colour:v};}
function effectRun99(selection,{mask,power,colour:v}){
 let affected=0;const finish=finish105();for(let i=0;i<mask.length;i++)`);
  edit("function cancelPreview99(){clearTimeout(timer99);", `let effectRequest99=0,effectPending99=false;
function cancelPreview99(){effectRequest99++;effectPending99=false;clearTimeout(timer99);if(regionMesh105)regionMesh105.visible=true;`);
  edit("Qt('delete93').onclick=()=>{if(!ready90()||layers93.length===1)return;",
    "Qt('delete93').onclick=()=>{if(!ready90()||layers93.length===1)return;if(layers93[active93].locked){paintNote90('Unlock this layer to delete it.');return;}");
  section('function previewEffect99(){', "Qt('cancel99').onclick", `async function previewEffect99(){
 clearTimeout(timer99);
 effectPending99=false;
 if(!ready90())return;
 const owner=active93, original=layers93[owner];
 const newLayer=Qt('fxOwnLayer').checked;
 if(fillSelection?.geo===pi.geometry)clearFillHover();
 if(newLayer&&!canAddPaintLayer()){
  cancelPreview99();Qt('previewNote99').textContent='Layer limit reached. Turn off New layer to use the active layer.';return;
 }
 if(!newLayer&&!paintLayerWritable()){
  cancelPreview99();Qt('previewNote99').textContent='Choose a visible, unlocked layer or turn on New layer.';return;
 }
 const request=++effectRequest99,geometry=pi.geometry;
 const current=()=>request===effectRequest99&&pi.geometry===geometry&&active93===owner&&layers93[owner]===original;
 effectPending99=true;
 Qt('previewNote99').textContent='Calculating preview...';
 let effect;
 try{effect=await prepareEffectMask99(current);}
 catch(error){
  if(current()){cancelPreview99();Qt('previewNote99').textContent='Effect error: '+error.message;}
  return;
 }finally{
  if(request===effectRequest99)effectPending99=false;
 }
 if(!effect||!current())return;
 const selection=Qt('fxSelection').checked&&fillSelection?.geo===geometry?fillSelection.points:null;
 const effectName=Qt('effect93').value;
 let name=effectName, suffix=2;
 while(layers93.some(layer=>layer.name===name))name=effectName+' '+suffix++;
 const temp=newLayer?layer93(name):{...original,a:original.a.slice(),finish:original.finish.slice()};
 if(newLayer)active93=layers93.length;
 layers93[active93]=temp;
 preview99=null;
 try{
  const affected=effectRun99(selection,effect);
  if(affected){
   if(regionMesh105)regionMesh105.visible=false;
   dirty96=null;composite93();
   preview99={temp,newLayer};
  }
  Qt('previewNote99').textContent=affected
   ?(selection?'Selection preview':'Effect preview')+' on '+temp.name+'. Apply to keep.'
   :'No matching surface points. Check the strength or selection.';
 }catch(error){
  Qt('previewNote99').textContent='Effect error: '+error.message;
 }finally{
  if(newLayer)layers93.pop();else layers93[owner]=original;
  active93=owner;
  if(!preview99){if(regionMesh105)regionMesh105.visible=true;composite93();}
 }
}
function queueEffect99(){
 Qt('previewNote99').textContent='Calculating preview...';
 effectRequest99++;effectPending99=true;
 clearTimeout(timer99);timer99=setTimeout(previewEffect99,120);
}
Qt('apply93').onclick=async()=>{
 const appliedRequest=effectRequest99+1;
 await previewEffect99();if(effectRequest99!==appliedRequest||!preview99)return;
 const {temp,newLayer}=preview99;preview99=null;push90();
 if(newLayer){active93=layers93.length;layers93.push(temp);}else layers93[active93]=temp;
 if(regionMesh105)regionMesh105.visible=true;
 drawLayers93();composite93();Qt('previewNote99').textContent='Applied to '+temp.name;
};
`);
  edit("for(let id of ['effectColor99','detail94','effectPower93'])", "for(let id of ['effectColor99','detail94','effectPower93','fxOwnLayer','fxSelection'])");
  edit("Qt('cancel99').onclick=cancelPreview99;", `Qt('cancel99').onclick=cancelPreview99;
const fxOptions=document.createElement('div');
fxOptions.innerHTML='<label><input id="fxOwnLayer" type="checkbox" checked> New layer</label> <label><input id="fxSelection" type="checkbox" checked> Use selection when active</label>';
Qt('previewNote99').before(fxOptions);`);
  edit('Mirror X</label>', 'Mirror X</label><label><input id="paintSurfaceOnly" type="checkbox" checked> Surface only</label>');
  edit("let hits=[],rr=0,gg=0,bb=0,w=0;for(let i=0;i<p.count;i++){", `let hits=[],rr=0,gg=0,bb=0,w=0;
 const normal=pi.geometry.getAttribute('normal'), surfaceOnly=Qt('paintSurfaceOnly').checked&&normal;
 for(let i=0;i<p.count;i++){`);
  edit("if(mirror)d=Math.min(d,(p.getX(i)+local.x)**2+dy*dy+dz*dz);if(d<r2){", `const mirroredDistance=mirror?(p.getX(i)+local.x)**2+dy*dy+dz*dz:Infinity;
 if(surfaceOnly&&Math.min(d,mirroredDistance)<r2){
  const {x,y,z}=hit.normal;
  const tangent=normal.getY(i)*y+normal.getZ(i)*z, nx=normal.getX(i)*x;
  if(tangent+nx<.08)d=Infinity;
  d=Math.min(d,tangent-nx>=.08?mirroredDistance:Infinity);
 }else d=Math.min(d,mirroredDistance);
 if(d<r2){`);
  edit("for(let [i,a] of hits)paintVertex93(i,v,a*alpha*(tool==='Airbrush'?.18:tool==='Blend'?.22:1),tool==='Erase')",
    "const finish=finish105();for(let [i,a] of hits)paintVertex93(i,v,a*alpha*(tool==='Airbrush'?.18:tool==='Blend'?.22:1),tool==='Erase',finish)");
  edit('performance.now()-last90>40', 'performance.now()-last90>(base93.length>1200000?40:26)');
  edit('#paint90 #note90{display:none}', '#paint90 #note90{display:block;min-height:1.25em}');
  edit('<small id="note90">', '<small id="note90" role="status">');
  edit('<label>Smart fill tolerance</label>', '<small>Ctrl-hover to preview. Ctrl-click adds regions. Click with Smart Fill to paint, or press Esc to clear.</small><label for="fillTolerance100">Smart fill tolerance</label>');
  edit("regionMode105=false;Qt('region105').classList.remove('on');clearRegion105();Qt('tool90').value=name;Qt('smartPanel113').style.display=name==='Smart fill'?'':'none';",
    "Qt('tool90').value=name;");
  edit('id="smartPanel113" style="display:none"', 'id="smartPanel113"');
  edit('id="fillTolerance100" type="range" min="0" max="100" value="45"', 'id="fillTolerance100" type="range" min="0" max="70" value="45"');
  const controls=source.match(/<div class="row"><button id="region105">[\s\S]*?<\/div>/);
  if(!controls)throw Error('Smart Fill buttons could not be located');
  edit(controls[0],'<output id="fillToleranceValue" for="fillTolerance100">45%</output><label title="Stop at repeated folds. Turn off to cover a broader surface."><input id="protectGrooves11" type="checkbox" checked> Protect grooves</label>');
  edit('<button id="regionCancel105" disabled>Clear selection</button><small id="regionNote105">Click to select; Shift-click to add or remove.</small>',
    '<button id="regionCancel105" disabled>Clear selection</button><small id="regionNote105"></small>');
  edit('function clearRegion105(){', 'function clearRegion105(keepSelection=false){');
  edit("Qt('regionApply105').disabled=true;Qt('regionCancel105').disabled=true;", "if(!keepSelection)setFillSelection(null);");
  section("Qt('region105').onclick=()=>", "function showPaintRegion(", "");
  edit("if(document.body.dataset.workspace!=='paint'||Qt('tool90').value==='Orbit camera'||e.button!==0||!ready90())return;",
    "if(document.body.dataset.workspace!=='paint'||e.button!==0)return;if(e.ctrlKey){e.stopImmediatePropagation();e.preventDefault();addCtrlFillRegion(e);return;}if(Qt('tool90').value==='Smart fill'){e.stopImmediatePropagation();e.preventDefault();commitSmartFill(e);return;}if(Qt('tool90').value==='Orbit camera'||!ready90())return;");
  edit('let saved93=Array(16).fill(null)', `for(const [palette,swatches] of Object.entries({
 Fantasy:[['Dragon Scale','#365853'],['Spellfire','#d65c38'],['Witchlight','#bccc5d'],['Moonstone','#9d9ac5'],['Royal Ink','#302853'],['Ivory Bone','#ece0ce']],
 Skin:[['Cool Porcelain','#efd5cf'],['Peach Beige','#dcac90'],['Warm Olive','#a48461'],['Rose Tan','#a96e60'],['Deep Umber','#51362e'],['Cool Espresso','#32252a']],
 Metallic:[['Pale Brass','#d9be80'],['Antique Gold','#9e783b'],['Burnished Copper','#ad6149'],['Blue Steel','#526877'],['Black Nickel','#38363c'],['Pewter','#8f8b81']],
 Transparent:[['Sea Glass','#6fb9ad'],['Ruby Glass','#ad3c5b'],['Smoky Violet','#785a91'],['Amber Resin','#c76d35'],['Glacier Blue','#bfebf0'],['Bottle Green','#426c4c']],
 Nature:[['Pine Shadow','#35473c'],['Spring Moss','#a8b56a'],['Dry Grass','#c9b389'],['Red Clay','#a5523d'],['Wet Slate','#495961'],['Lichen Grey','#b8bb9e']]
})){
 for(const [name,hex] of swatches){palettes93[palette].push(hex);paintNames112[palette].push(name);}
}
let saved93=Array(16).fill(null)`);
  return source;
};
