const {partThemes12,paintMaterials12}=require('./paint-parts12.cjs');
function partPanel12(){
  const options=(map,title)=>Object.entries(map).map(([key,item])=>
    '<option value="'+key+'">'+title(item)+'</option>').join('');
  return `<details id="partPanel12"><summary>Paint by part</summary><div id="partForm12">
  <div class="partPair12">
   <select id="partTheme12" aria-label="Part palette">${options(partThemes12,t=>t.name)}<option value="custom">My colour</option></select>
   <input type="color" value="#244386" id="partSeed12" aria-label="Generate palette from colour" title="Generate a palette from your colour">
  </div>
  <div id="partStripe12" aria-hidden="true"></div>
  <div class="partPair12 partStart12"><button id="partScan12" type="button">Analyse &amp; preview</button>
   <label id="partRigLabel12" hidden title="Turn off to separate the surface without the current rig"><input type="checkbox" id="partRig12" checked> Use rig</label></div>
  <div id="partTools12" hidden>
   <div class="partPair12"><select id="partList12" aria-label="Paint target"><option value="all">All parts</option></select>
    <button id="partPick12" type="button" title="Click a part in the viewport" aria-label="Pick part on model" aria-pressed="false">Pick</button></div>
   <small id="partSource12"></small>
   <div id="partEdit12" hidden>
    <div class="partPair12">
     <select id="partMaterial12" aria-label="Material"><option value="auto">Suggested</option>${options(paintMaterials12,v=>v[0])}</select>
     <input type="color" id="partTint12" aria-label="Part colour" title="Change this part's colour">
    </div>
    <div class="partPair12 partOption12"><label><input type="checkbox" id="partOnly12" checked> This part only</label>
    <label title="Preserve the current paint on this part"><input type="checkbox" id="partSkip12"> Protect</label></div>
   </div>
   <div class="partCommands12">
    <button id="partCompare12" type="button" aria-pressed="false" disabled>See before</button>
    <button id="partApply12" type="button" disabled>Apply to layer</button>
   </div>
  </div>
  <div class="partFoot12"><small id="partStatus12" role="status">Use model names, rig joints or surface shape to suggest paint regions.</small>
   <button id="partCancel12" type="button" hidden>Cancel</button></div>
  </div></details>`;
}
module.exports=partPanel12;

