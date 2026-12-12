const fs = require('node:fs');

function replaceSection(source, start, end, replacement) {
  const first = source.indexOf(start);
  const last = source.indexOf(end, first + start.length);
  if (first < 0 || last < 0 || source.indexOf(start, first + start.length) !== -1) {
    throw new Error('Could not locate the Orbit rig scan section: ' + start);
  }
  return source.slice(0, first) + replacement + source.slice(last);
}

module.exports = function prepareRigScan(source) {
  const helpers = fs.readFileSync(require.resolve('./rig-scan.cjs'), 'ascii')
    .split("if (typeof module")[0];

  source = replaceSection(source, 'function sampledRigMesh(){', ' for(let i=0;i<position.count;i+=stride){', helpers + `
function sampledRigMesh(){
 pi.updateWorldMatrix(true,false);
 const position=pi.geometry.attributes.position, stride=Math.max(1,Math.ceil(position.count/16000));
 const samples=[], bounds=new Vn(), probe=new N();
 const layers=ensurePoseLayers();
 if(layers){
  for(const {part,count} of rigSamplePlan(layers.ordered)){
   for(let i=0;i<count;i++){
    const face=Math.floor((i+.5)*part.count/count);
    for(let corner=face*3;corner<face*3+3;corner++){
     probe.fromBufferAttribute(position,part.indices[corner]).applyMatrix4(pi.matrixWorld);
     bounds.expandByPoint(probe);samples.push(probe.clone());
    }
   }
  }
  if(samples.length)return {samples,bounds,size:bounds.getSize(new N()),center:bounds.getCenter(new N())};
 }
`);
  source = replaceSection(source, '  part.fit=part===body||', '\n });\n const groups=labelMeshParts', '  part.tier=rigPartTier(part,body,accessory);\n  part.fit=part.tier<3;');
  return replaceSection(source, "  const count=document.createElement('small');count.textContent=part.count", '\n  row.append(box,select,count,fit);', `
  const count=document.createElement('small');
  const tiers=[...new Set(pieces.map(piece=>piece.tier))].sort();
  const tierNames=['','Core','Structural','Detail'];
  count.textContent=tiers.length===1?'T'+tiers[0]:'Mixed';
  count.title=tiers.map(tier=>'Tier '+tier+' '+tierNames[tier]).join(', ')+' | '+part.count.toLocaleString()+' triangles'+(group?' each':'');`);
};
