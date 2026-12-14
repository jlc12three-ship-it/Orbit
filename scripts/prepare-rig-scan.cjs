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
  source = replaceSection(source, "  const count=document.createElement('small');count.textContent=part.count", '\n  row.append(box,select,count,fit);', `
  const count=document.createElement('small');
  const tiers=[...new Set(pieces.map(piece=>piece.tier))].sort();
  const tierNames=['','Core','Structural','Detail'];
  count.textContent=tiers.length===1?'T'+tiers[0]:'Mixed';
  count.title=tiers.map(tier=>'Tier '+tier+' '+tierNames[tier]).join(', ')+' | '+part.count.toLocaleString()+' triangles'+(group?' each':'');`);
  const edit = (before, after) => {
    const index = source.indexOf(before);
    if (index < 0 || source.indexOf(before, index + before.length) !== -1) {
      throw new Error('Could not locate Orbit rig integration: ' + before);
    }
    source = source.slice(0, index) + after + source.slice(index + before.length);
  };
  edit("if(points<65||margin<8)return", `if(points<65||margin<8){
   const provisional=provisionalRig(candidates,mesh.rigRanking.features);
   if(provisional && document.body.dataset.workspace==='pose') {
    mesh.comparisonRig=provisional==='humanoid'?'creature':'humanoid';
    return [provisional,'Provisional guide ('+report+'). Compare the other layout before posing'];
   }
  }
  if(points<65||margin<8)return`);
  edit('<button data-action="manual">Place Joints</button>', '<button data-action="manual">Place Joints</button><button data-action="compareRig" hidden>Compare rig</button>');
  edit(" const [kind,reason]=choice==='auto'?detectRig(mesh):[choice==='crouched'?'humanoid':choice,'manual selection'];\n mesh.crouched=choice==='crouched';", ` const [detected,report]=choice==='auto'?detectRig(mesh):[choice==='crouched'?'humanoid':choice,'manual selection'];
 mesh.crouched=choice==='crouched';
 const kind=compare??detected,reason=compare?'Comparison guide. Check the joints before posing':report;
 const alternate=compare?detected:mesh.comparisonRig;
 const compareButton=poseButton('compareRig');
 compareButton.hidden=!suggest||!alternate;
 compareButton.textContent='Try '+(alternate==='humanoid'?'Humanoid':'Creature');
 compareButton.onclick=()=>runRigTask('Fitting the comparison layout...',()=>startPoseGuide(true,true,true,alternate));`);
  edit('function resetPoseProject(restore=false,keepParts=false){', "function resetPoseProject(restore=false,keepParts=false){\n poseButton('compareRig').hidden=true;");
  edit(" ['Left Toes',10],['Right Toes',12]", " ['Left Toes',10],['Right Toes',12],['Tail Base',0],['Tail Middle',23],['Tail Tip',24]");
  edit("const rigDetail=()=>rigProfiles[activeRig].detail||poseDefs.slice(mainPoseJoints).map((_,i)=>mainPoseJoints+i);",
    "const rigDetail=()=>rigProfiles[activeRig].detail||poseDefs.slice(mainPoseJoints).map((_,i)=>mainPoseJoints+i).filter(i=>i<23||poseJoints[i].point);");
  edit(' points.forEach((point,i)=>{\n  probe.set', ` const tail=poseField('tailHint').value==='none'?[]:scanBipedTail(samples,points[0],coreDepth,range.toArray());
 points.push(...tail);
 points.forEach((point,i)=>{
  probe.set`);
  edit("activeRig==='creature'?[21,20,22].filter(i=>poseJoints[i].point):[]", "(activeRig==='creature'?[21,20,22]:activeRig==='humanoid'?[23,24,25]:[]).filter(i=>poseJoints[i].point)");
  edit('   !Array.isArray(data.joints)||data.joints.length!==poseJoints.length||', '   !Array.isArray(data.joints)||![23,poseJoints.length].includes(data.joints.length)||');
  edit('  const corrected=validateAutomaticJoints();', '  populateJointSelect();\n  const corrected=validateAutomaticJoints();');
  edit("  if(data.bound===true){", "  populateJointSelect();\n  if(data.bound===true){");
  edit("  joints:poseJoints.map(joint=>", "  joints:poseJoints.slice(0,poseJoints[23].point||poseJoints[24].point||poseJoints[25].point?poseJoints.length:23).map(joint=>");
  edit("poseStatus(rigProfiles[kind].label+", "poseStatus(rigProfiles[kind].label+(kind==='humanoid'&&poseJoints[25].point?' with tail':'')+");
  edit('const sections=creatureSections(mesh,axis,side);', `const sections=mesh.rigSections??creatureSections(mesh,axis,side);
 mesh.rigSections=sections;
 const ground=rigGroundEvidence(sections,h);
 mesh.rigGround=ground;`);
  edit('const [kind,points]=candidates[0],margin=points-candidates[1][1];', `if(ground.three>=.42&&ground.three>ground.two)mesh.rigLegTracks=traceCreatureLegs(sections,h);
 const {ranked,preferred,raised,raisedArachnid,support:groundSupport}=rigAnatomyChoice(candidates,ground,h/l,mesh.rigLegTracks?.size,b/l,sections);
 mesh.rigRaisedPaw=raised&&preferred==='creature';
 const [kind,points]=ranked[0],margin=points-ranked[1][1];`);
  edit("const report=candidates.map", "const report=ranked.map");
  edit('mesh.rigRanking={candidates,margin,features:', 'mesh.rigRanking={candidates:ranked,margin,ground,features:');
  edit("if(kind==='arachnid')return", "if(raisedArachnid)return ['spider','Several raised leg pairs detected'];\n if(preferred)return [preferred,(raised?'Four leg tracks, including a raised paw':groundSupport===4?'Four persistent ground supports':groundSupport===2?'Two persistent ground supports':'One persistent ground support with matching body proportions')+' · '+report];\n if(kind==='arachnid')return");
  edit('provisionalRig(candidates,mesh.rigRanking.features)', 'provisionalRig(ranked,mesh.rigRanking.features)');
  edit('const feet2=persistence(2),feet4=persistence(4),feet8=lower.length?lower.filter(x=>x>=6).length/lower.length:0;',
    'const feet2=ground.two,feet4=ground.four,feet8=ground.many;');
  source = replaceSection(source, 'function traceCreatureLegs(mesh,direction,side){', 'function creatureLegLandmarks', '');
  edit(' if(count.every(Boolean)&&low[0]/count[0]>low[1]/count[1])direction.negate();',
    ' const reverse=count.every(Boolean)&&low[0]/count[0]>low[1]/count[1];\n if(reverse)direction.negate();');
  edit('const legs=traceCreatureLegs(mesh,direction,side);', `const tracks=mesh.rigLegTracks??traceCreatureLegs(sections,size.y);
 const legs=reverse?new Map([...tracks].map(([key,track])=>[3-key,track])):tracks;`);

  edit(' const low=[0,0],count=[0,0];', ` const sections=mesh.rigSections??creatureSections(mesh,direction,side);
 const ground=mesh.rigGround??rigGroundEvidence(sections,size.y);
 const fitHeight=ground.four>=0.42||mesh.rigRaisedPaw?quadrupedFitHeight(sections,size.y):size.y;
 const low=[0,0],count=[0,0];`);
  edit('if(point.y<bounds.min.y+size.y*.78)', 'if(point.y<bounds.min.y+fitHeight*.78)');
  edit('.setY(bounds.min.y+h*size.y);', '.setY(bounds.min.y+h*fitHeight);');
  edit('&&Math.abs(d.y)<size.y*.15;', '&&Math.abs(d.y)<fitHeight*.15&&p.y<=bounds.min.y+fitHeight;');
  edit('const body=ordered.find(part=>!part.elongated&&!isSheet(part)&&!outlyingShapes.has(shape(part))&&part.size.length()>overall*.35)', `const floor=geometry.boundingBox.min.z;
 const height=geometry.boundingBox.max.z-floor;
 const substantial=part=>!part.elongated&&!isSheet(part)&&!outlyingShapes.has(shape(part))&&part.size.length()>overall*.35;
 const largest=ordered[0];
 const groundedCore=largest.area>=2.5*(ordered[1]?.area??0)
  &&largest.bounds.min.z<floor+height*.1&&largest.size.z>height*.55
  &&largest.size.length()>overall*.65&&!largest.elongated;
 const body=(groundedCore?largest:null)??ordered.find(part=>substantial(part)&&part.bounds.min.z<floor+height*.36&&part.size.z>height*.35)
  ??ordered.find(substantial)`);
  const review = fs.readFileSync(require.resolve('./rig-review-runtime.cjs'), 'ascii');
  edit('function completePoseGuide(', review + '\nfunction completePoseGuide(');
  return source;
};
