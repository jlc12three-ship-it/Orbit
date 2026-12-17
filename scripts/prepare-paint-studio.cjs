const fs = require('node:fs');
const {paintLooks11} = require('./paint-finish.cjs');

module.exports = function preparePaintStudio(html) {
  function replace(before, after) {
    const start = html.indexOf(before);
    if (start<0 || html.indexOf(before,start+before.length)!==-1)
      throw Error('Missing or ambiguous Paint Studio anchor ' + before.slice(0,72));
    html=html.slice(0,start)+after+html.slice(start+before.length);
  }
  function replaceUntil(start,end,after){
    const a=html.indexOf(start), b=html.indexOf(end,a+start.length);
    if(a<0||b<0)throw Error('Cannot update Paint Studio '+start);
    replace(html.slice(a,b),after);
  }
  const looks=Object.entries(paintLooks11).map(([id,look])=>'<option value="'+id+'">'+look.name+'</option>').join('');
  const colours=['Shade','Base','Wear','Edge'].map((name,i)=>
    '<label><input type="color" aria-label="'+name+' colour" id="studioTint'+i+'11" value="'+paintLooks11.bronze.colours[i]+'">'+name+'</label>').join('');
  const ranges=[['Depth','Relief',78],['Wear','Weathering',48],['Mix','Coverage',100]].map(([key,label,v])=>
    '<label class="finishSlider11"><span>'+label+'</span><input type="range" id="studio'+key+'11" min="'+(key==='Mix'?1:0)+'" max="100" value="'+v+'"><output for="studio'+key+'11">'+v+'%</output></label>').join('');
  const partPanel=require('./paint-part-panel12.cjs')();
  const partCss=fs.readFileSync(require.resolve('./paint-parts12.css'),'latin1');
  const styles='<style>'+partCss+'</style>';
  const panel=`<details id="finishPanel11"><summary>Colour schemes</summary>
<div id="finishForm11">
<select id="studioLook11" aria-label="Colour scheme">${looks}</select>
<div id="finishTints11">${colours}</div>
${ranges}
<label id="limitPaint11"><input id="studioSelected11" type="checkbox" checked> Use selection when active</label>
<div class="finishButtons11"><button type="button" id="studioPreview11">Preview</button><button type="button" id="studioCompare11" aria-pressed="false" disabled>See before</button>
<button type="button" id="studioApply11">Apply to layer</button><button type="button" id="studioCancel11" disabled>Cancel</button></div>
<small id="studioStatus11" role="status">Preview a finish, then apply it as a new layer.</small>
</div></details>`;
  replace('<div id="paint90" hidden>', '<div id="paint90" hidden>'+styles+partPanel+panel);
  replace(" 'Paint studio':['Choose brushes and colours'", " 'Paint by part':['Choose materials and recolour regions','M3 7l9-5 9 5v10l-9 5-9-5V7z M3 7l9 5 9-5 M12 12v10 M8 5l9 5'],\n 'Colour schemes':['Shade, weather and highlight','M12 3L3 8l9 5 9-5-9-5M3 12l9 5 9-5M3 16l9 5 9-5'],\n 'Paint studio':['Choose brushes and colours'");
  const code=['paint-surface','paint-finish','paint-shell12','paint-rig12','paint-shape12','paint-parts12','paint-worker11','paint-studio-runtime','paint-part-runtime12'].map(n=>
    fs.readFileSync(require.resolve('./'+n+'.cjs'),'latin1').split('if (typeof module')[0]).join('\n');
  replaceUntil('function normals96(a){','function effectColor99(){',code+'\n');
  replace("  Qt('layers93').replaceChildren();", "  Qt('layers93').replaceChildren();\n  clearPartMap12();studioStatus11.textContent='Preview a finish, then apply it as a new layer.';");
  // A restored or removed layer can change the latest saved material plan.
  // Keep the expensive surface maps, but re-read part choices on the next scan.
  replace('layers93=s.layers;active93=s.active;', 'layers93=s.layers;active93=s.active;clearPartMap12();');
  replace('layers93.splice(active93,1);limitPaintHistory();', 'layers93.splice(active93,1);clearPartMap12();limitPaintHistory();');
  replace('move.onclick=()=>{push90();[layers93[i]', 'move.onclick=()=>{push90();clearPartMap12();[layers93[i]');
  replace('function cancelPreview99(){effectRequest99++;','function cancelPreview99(){effectRequest99++;resetStudio11();');
  replace('if(paintGeo90!==pi.geometry){ongoingPaintPatch=null;', 'if(paintGeo90!==pi.geometry){cancelPreview99();releaseSurface11();ongoingPaintPatch=null;');
  replace('async function previewEffect99(){','async function previewEffect99(){\n if(studioLive11)cancelPreview99();');
  replace('function queueEffect99(){','function queueEffect99(){\n if(studioLive11)cancelPreview99();');
  // Use the same surface model for hand-tuned effects and automatic finishes.
  // Rust formerly requested a curvature value without building its adjacency.
  replaceUntil('let cacheKey=mode+', 'for(let i=0;i<p.count;i++){if(i>0&&i%4096===0)', `
if(mode==='Drybrush'||mode==='Wash'){
 const result=await surfaceJob11({type:'mask',mode,detail:Number(Qt('detail94').value)/100},current);
 return result?{mask:result.mask,power,colour:v}:null;
}
const cacheKey=mode+':'+detail;
let mask=effectCache99?.key===cacheKey&&effectCache99.p===p&&effectCache99.version===p.version&&
 effectCache99.index===pi.geometry.index&&effectCache99.indexVersion===pi.geometry.index?.version?effectCache99.mask:null;
if(!mask){
 mask=new Float32Array(p.count);
 let edges=null;
 if(mode==='Chipped paint'||mode==='Rust'){
   const result=await surfaceJob11({type:'mask',mode:'edges'},current);
   if(!result)return null;
   edges=result.mask;
 }
`);
  replace('edge=curv?curv[adj.ids[i]]:0','edge=edges?edges[i]:0');
  replace("case 'Wash':a=pool[adj.ids[i]];break;default:a=edge*.75+up*.25;",'default:a=0;');
  replace('effectCache99={key:cacheKey,mask}', 'effectCache99={key:cacheKey,mask,p,version:p.version,index:pi.geometry.index,indexVersion:pi.geometry.index?.version}');
  // The original adjacency graph had no callers remaining after this change.
  if(html.split('adjacency93(').length===2)
    replaceUntil('function adjacency93(p){','function buildMeshPickingIndex(', '');
  return html;
};
