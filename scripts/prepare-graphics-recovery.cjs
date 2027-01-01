'use strict';

module.exports = html => {
  function edit(from, to) {
    if (html.split(from).length !== 2) throw Error('Graphics recovery anchor changed: ' + from.slice(0, 100));
    html = html.replace(from, () => to);
  }
  edit('Dn;try{Dn=new Ua({antialias:!0,alpha:!0,preserveDrawingBuffer:!0})}catch(i){throw pl("WebGL 2 unavailable. Enable graphics acceleration in Chrome or Edge and restart the browser."),i}$n.prepend(Dn.domElement);',
    `Dn;
const orbitSafeGraphics=window.orbitGraphics?.safe===true;
let orbitGraphicsLost=false;
function reportOrbitGraphics(status){try{window.orbitGraphics?.report(status)?.catch(()=>{})}catch{}}
try{Dn=new Ua({antialias:!orbitSafeGraphics,alpha:!0,preserveDrawingBuffer:!0})}catch(i){
 reportOrbitGraphics('creation-failed');
 throw pl(window.orbitGraphics?'Graphics could not start. Try graphics safe mode.':'WebGL 2 unavailable. Enable graphics acceleration and restart your browser.'),i;
}
Dn.domElement.addEventListener('webglcontextlost',event=>{
 event.preventDefault();orbitGraphicsLost=true;reportOrbitGraphics('context-lost');
 window.dispatchEvent(new Event('orbit-graphics-lost'));
 pl('Graphics were interrupted. Wait for recovery or restart in graphics safe mode.');
});
Dn.domElement.addEventListener('webglcontextrestored',()=>{
 orbitGraphicsLost=false;reportOrbitGraphics('context-restored');
 if(Qt('error').textContent==='Graphics were interrupted. Wait for recovery or restart in graphics safe mode.')pl('');
 gi=true;
});
reportOrbitGraphics('ready');
$n.prepend(Dn.domElement);`);
  edit("try{activeTier13=qualityName13(localStorage.getItem(sceneQualityKey));scenePerformance=activeTier13==='performance';}catch{}",
    "try{activeTier13=qualityName13(localStorage.getItem(sceneQualityKey));scenePerformance=activeTier13==='performance';}catch{}\nif(orbitSafeGraphics){activeTier13='performance';scenePerformance=true;}");
  edit("select.add(new Option('Cinematic','cinematic'));select.value=activeTier13;",
    "select.add(new Option('Cinematic','cinematic'));select.value=activeTier13;select.disabled=orbitSafeGraphics;");
  edit("select.onchange=()=>{\n  activeTier13=qualityName13(select.value);", "select.onchange=()=>{\n  if(orbitSafeGraphics)return;\n  activeTier13=qualityName13(select.value);");
  edit('Dn.setAnimationLoop((time)=>{if(video85active)return;', 'Dn.setAnimationLoop((time)=>{if(video85active||orbitGraphicsLost)return;');
  return html;
};
