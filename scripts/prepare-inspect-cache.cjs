const fs = require('node:fs');

module.exports = function prepareInspectCache(source) {
  function edit(before, after) {
    const at = source.indexOf(before);
    if (at < 0 || source.indexOf(before, at + before.length) >= 0) throw Error('Could not locate Inspector section: ' + before);
    source = source.slice(0, at) + after + source.slice(at + before.length);
  }
  function section(start, end, replacement) {
    const at = source.indexOf(start);
    const finish = source.indexOf(end, at + start.length);
    if (at < 0 || finish < 0) throw Error('Could not locate Inspector section: ' + start);
    edit(source.slice(at, finish), replacement);
  }
  section('function drawLabels73(', 'function lines72(', fs.readFileSync(require.resolve('./inspect-cache.cjs'), 'ascii') + '\n');

  edit("line72.visible=axis!=='Off'&&q72('contour72').checked;pi.updateMatrixWorld(true);let arr=[];if(line72.visible){let p=pi.geometry.getAttribute('position');for(let i=0;i<p.count;i+=3){let pts=[0,1,2].map(j=>new N().fromBufferAttribute(p,i+j).applyMatrix4(pi.matrixWorld)),hits=[];",
    `line72.visible=axis!=='Off'&&q72('contour72').checked;
const box=inspectionBounds(pi);
const contourInputs=line72.visible?[box,axis,orbit54Plane.constant,q72('invert72').checked]:[];
if(!sameInspectionInputs(inspectionContourInputs,contourInputs)){
 let arr=[];
 if(line72.visible){
 const p=pi.geometry.getAttribute('position'),index=pi.geometry.index;
 for(let i=0;i<(index?.count??p.count);i+=3){let pts=[0,1,2].map(j=>new N().fromBufferAttribute(p,index?index.getX(i+j):i+j).applyMatrix4(pi.matrixWorld)),hits=[];`);
  edit('lines72(line72,arr);let box=new Vn().setFromObject(pi),a=box.min,b=box.max,g=[];marks73=[];',
    ` lines72(line72,arr);inspectionContourInputs=contourInputs;
}
const guideInputs=[box,base75,q72('unit').value,q72('dimensions72').checked,q72('realUnit80').value,scaleReference93(),q72('human76').checked,gl.position.y];
if(sameInspectionInputs(inspectionGuideInputs,guideInputs)){
 guide72.visible=marks73.length>0;
 human74.visible=q72('human76').checked;
 gi=true;return;
}
inspectionGuideInputs=guideInputs;
let a=box.min,b=box.max,g=[];marks73=[];`);
  section('function groundCompare82()', 'function fitCompare83()', `function groundCompare82(){
 if(!comparison72||!pi.visible)return;
 const primary=inspectionBounds(pi);
 const humanRight=human74.visible?inspectionHumanRight:-Infinity;
 const inputs=[primary,comparison72,...geometryRevision(comparison72.geometry),gl.position.y,pi.scale.x,humanRight,
  comparison72.rotation.x,comparison72.rotation.y,comparison72.rotation.z];
 if(sameInspectionInputs(comparePlacementInputs,inputs))return;
 comparison72.scale.setScalar(pi.scale.x);
 const bounds=inspectionBounds(comparison72);
 comparison72.position.y+=gl.position.y-bounds.min.y;
 comparison72.position.x+=Math.max(primary.max.x,humanRight)+.35-bounds.min.x;
 comparison72.updateMatrixWorld(true);
 comparePlacementInputs=inputs;
}
`);
  // The human helper only changes when the guide is rebuilt.
  edit('lines72(guide72,g);guide72.visible=g.length>0;gi=true;', 'inspectionHumanRight=human74.visible?new Vn().setFromObject(human74).max.x:-Infinity;lines72(guide72,g);guide72.visible=g.length>0;gi=true;');
  edit('let box=new Vn().setFromObject(pi).union(new Vn().setFromObject(comparison72)),center=',
    'let box=inspectionBounds(pi).clone().union(inspectionBounds(comparison72)),center=');
  edit('if(!labels73.contains(document.activeElement))labels73.replaceChildren();', '');
  edit('function orbit72Render(){', `function orbit72Render(){
 nextDimensionLabel=0;
 try{renderInspectionFrame();}finally{finishDimensionLabels();}
 if(orbit54Points.length)orbit57Draw();
}
function renderInspectionFrame(){`);
  edit("(pi.geometry!==source72||!lastInspect93)", "(inspectionBounds(pi)!==lastInspect93)");
  edit('lastInspect93=true;', 'lastInspect93=inspectionBounds(pi);');
  edit("let distance=orbit54Points.length===2?(orbit54Points[0].distanceTo(orbit54Points[1])/(base75||pi.scale.x)).toPrecision(5)+' '+Qt('unit').value:'';",
    'let distance=measuredDistance();');
  edit('orbit57Overlay.innerHTML=(pts.length===2?', 'const overlay=(pts.length===2?');
  edit("if(distance)Qt('measureResult54').textContent=distance", "if(orbit57Overlay.dataset.projection!==overlay){orbit57Overlay.dataset.projection=overlay;orbit57Overlay.innerHTML=overlay;}if(distance&&Qt('measureResult54').dataset.distance!==distance){Qt('measureResult54').dataset.distance=distance;Qt('measureResult54').textContent=distance");
  edit(" Â· Drag either marker to adjust.';}"," Â· Drag either marker to adjust.';}if(!distance)delete Qt('measureResult54').dataset.distance;}");
  return source;
};
