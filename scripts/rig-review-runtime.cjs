function selectedRigLimb() {
 const joint=activePoseJoint();
 const chains=activeRig==='humanoid'?[[15,3,4,5,19],[16,6,7,8,20],[17,9,10,21],[18,11,12,22]]:
  activeRig==='creature'?[[3,4,5],[6,7,8],[17,9,10],[18,11,12]]:radialRigChains[activeRig]||[];
 return chains.find(chain=>chain.includes(joint))?.filter(index=>poseJoints[index].point);
}

function refitSelectedLimb(target) {
 const limb=selectedRigLimb(),selected=activePoseJoint();
 if(!limb||limb.length<2)return;
 const anchor=limb.indexOf(selected);
 const original=poseJoints[selected].point;
 const delta=target.clone().sub(original);
 if(delta.lengthSq()<=1e-16){setPosePick('');gi=true;return;}
 const before=limb.map(index=>({index,point:poseJoints[index].point.clone(),flagged:autoRigReview.has(index)}));
 const weights=limbRefitWeights(before.map(entry=>entry.point.toArray()),anchor);
 const edited=new Set();
 limbRefitUndo={before,dirty:skeletonDirty};
 for(const [offset,index] of limb.entries()){
  if(weights[offset]===0)continue;
  poseJoints[index].point.addScaledVector(delta,weights[offset]);
  edited.add(index);
  autoRigReview.delete(index);
 }
 validateAutomaticJoints(edited);
 skeletonDirty=true;
 setPosePick('');
 poseStatus(rigName(selected)+' refitted. Apply joint changes to update weights.');
 drawPoseSkeleton();
 gi=true;
}

function undoLimbRefit() {
 if(!editingSkeleton||!limbRefitUndo)return;
 const {before,dirty}=limbRefitUndo;
 limbRefitUndo=null;
 for(const {index,point,flagged} of before){
  poseJoints[index].point.copy(point);
  if(flagged)autoRigReview.add(index);
  else autoRigReview.delete(index);
 }
 skeletonDirty=dirty;
 setPosePick('');
 poseStatus('Limb restored to its previous position.');
 drawPoseSkeleton();
 gi=true;
}

function clearJointInfluence() {
 if(!jointInfluenceMesh)return;
 pi.remove(jointInfluenceMesh);
 jointInfluenceMesh.geometry.dispose();
 jointInfluenceMesh.material.dispose();
 jointInfluenceMesh=null;
}

function drawJointInfluence() {
 clearJointInfluence();
 if(!jointInfluence||!poseBinding||poseIdle||editingSkeleton||document.body.dataset.workspace!=='pose')return;
 const joint=activePoseJoint(),{owners,weights}=poseBinding;
 if(!poseJoints[joint]?.point)return;
 const geometry=pi.geometry,positions=geometry.attributes.position,index=geometry.index;
 const triangles=(index?.count??positions.count)/3;
 const values=[],colors=[];
 const count=Math.min(triangles,Math.floor(geometry.drawRange.count/3));
 const weight=vertex=>{
  let amount=0;
  for(let slot=4*vertex;slot<4*vertex+4;slot++)if(owners[slot]===joint)amount+=weights[slot];
  return amount;
 };
 // Keep the overlay bounded on very dense models while still examining every
 // triangle for the selected weight instead of sampling arbitrary mesh parts.
 const stride=Math.max(1,Math.floor(count/24000));
 for(let face=0;face<count;face++){
  const corner=face*3;
  const a=index?index.getX(corner):corner,b=index?index.getX(corner+1):corner+1,c=index?index.getX(corner+2):corner+2;
  const w=Math.max(weight(a),weight(b),weight(c));
  if(w<.08||(face%stride!==0&&w<.65)||values.length>=216000)continue;
  for(const vertex of [a,b,c]){
   values.push(positions.getX(vertex),positions.getY(vertex),positions.getZ(vertex));
   const tint=weight(vertex);
   colors.push(.1+.85*tint,.75+.17*tint,1-.82*tint);
  }
 }
 if(!values.length){poseStatus(rigName(joint)+' has no visible weighted surface.');gi=true;return;}
 const overlay=new Ce();
 overlay.setAttribute('position',new le(values,3));
 overlay.setAttribute('color',new le(colors,3));
 jointInfluenceMesh=new Qe(overlay,new Er({vertexColors:true,transparent:true,opacity:.65,depthWrite:false,side:tn,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-3}));
 jointInfluenceMesh.raycast=()=>{};
 jointInfluenceMesh.renderOrder=4;
 pi.add(jointInfluenceMesh);
 gi=true;
}

function stopJointInspection() {
 jointInfluence=false;
 testBendJoint=-1;
 clearJointInfluence();
}

function fitRadialGuide(mesh,kind) {
 const {center,size,samples}=mesh;
 const paths=radialLimbGuides(samples.map(point=>point.toArray()),center.toArray(),size.y);
 if(paths.length!==8)return paths.length;
 if(kind==='crab'){
  const forward=scanRigOrbit(mesh).axis.clone();
  const end=path=>new N(...path.at(-1)).sub(center);
  const reach=paths.reduce((best,path)=>Math.abs(end(path).dot(forward))>Math.abs(end(best).dot(forward))?path:best);
  if(end(reach).dot(forward)<0)forward.negate();
  const right=new N().crossVectors(new N(0,1,0),forward);
  const byReach=paths.slice().sort((a,b)=>end(b).dot(forward)-end(a).dot(forward));
  const leftClaw=byReach.find(path=>end(path).dot(right)<0);
  const rightClaw=byReach.find(path=>end(path).dot(right)>=0);
  if(leftClaw&&rightClaw)paths.splice(0,paths.length,leftClaw,rightClaw,...paths.filter(path=>path!==leftClaw&&path!==rightClaw));
 }
 poseJoints[0].point=pi.worldToLocal(center.clone());
 const front=new N(...paths[0][0]).lerp(new N(...paths[1][0]),.5);
 poseJoints[1].point=pi.worldToLocal(center.clone().lerp(front,.6));
 for(const [i,path] of paths.entries()){
  path.forEach((point,segment)=>{
   poseJoints[eightLimbs[i][segment]].point=pi.worldToLocal(new N(...point));
  });
 }
 return paths.length;
}

function applyAnatomyAttachments() {
 if(!poseLayers)return;
 for(const part of poseLayers.ordered){
  let candidates;
  if(part.anatomyRole==='head')candidates=radialRigChains[activeRig]?[1]:[2,1];
  else if(part.anatomyRole==='cape')candidates=[1,0];
  else if(part.anatomyRole==='prop'){
   if(activeRig==='humanoid')candidates=[5,8,19,20];
   else if(activeRig==='crab')candidates=[4,7];
   else candidates=rigMain();
  }else continue;
  const available=candidates.filter(joint=>poseJoints[joint]?.point);
  if(!available.length)continue;
  const selected=part.anatomyRole==='prop'?available.reduce((best,joint)=>
   poseJoints[joint].point.distanceToSquared(part.center)<poseJoints[best].point.distanceToSquared(part.center)?joint:best):available[0];
  poseLayers.attachments.set(part.id,selected);
 }
 refreshLayerAttachments();
}

function fitKnuckleSupportedBiped(mesh) {
 fitHumanoidGuide(mesh);
 const original=poseJoints.map(joint=>joint.point?.clone()??null);
 const legs=fitCreatureGuide(mesh);
 if(legs!==4){
  poseJoints.forEach((joint,i)=>{joint.point=original[i];});
  return legs;
 }
 // The forward contact pair is the hands on a knuckle-supported biped.
 for(const [shoulder,elbow,wrist,hand,hip,knee,ankle,toe,collar] of [
  [3,4,5,19,17,9,10,21,15],[6,7,8,20,18,11,12,22,16]
 ]){
  const armEnd=poseJoints[wrist].point;
  const foot=poseJoints[ankle].point;
  const armDirection=armEnd.clone().sub(poseJoints[elbow].point);
  const footDirection=foot.clone().sub(poseJoints[knee].point);
  poseJoints[hand].point=armEnd.clone().addScaledVector(armDirection,.12);
  footDirection.z=0;
  poseJoints[toe].point=foot.clone().addScaledVector(footDirection,.12);
  poseJoints[collar].point=poseJoints[1].point.clone().lerp(poseJoints[shoulder].point,.55);
 }
 poseJoints[13].point=poseJoints[0].point.clone().lerp(poseJoints[1].point,.5);
 return legs;
}
