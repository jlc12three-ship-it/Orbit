const fs = require('node:fs');

module.exports = function prepareRigWorker(source) {
  function edit(before, after) {
    const index = source.indexOf(before);
    if (index < 0 || source.indexOf(before, index + before.length) >= 0) {
      throw Error('Could not locate Orbit rig binding section: ' + before);
    }
    source = source.slice(0, index) + after + source.slice(index + before.length);
  }
  edit('<p class="poseStatus" role="status"></p>', '<progress data-pose="bindProgress" max="100" aria-label="Skin weights progress" hidden></progress><p class="poseStatus" role="status"></p>');
  const start = source.indexOf(' const owners=new Uint8Array(position.count*4)', source.indexOf('function bindPoseMesh'));
  const setup = source.indexOf(' const hip=poseJoints[0].point', start);
  const loop = source.indexOf(' for(let vertex=0;vertex<position.count;vertex++){', setup);
  const apply = source.indexOf(" geometry.deleteAttribute('orbitIdleIndices');", loop);
  if (start < 0 || setup < 0 || loop < 0 || apply < 0) throw Error('Could not locate skin-weight loop.');
  const volume = fs.readFileSync(require.resolve('./rig-volume.cjs'), 'ascii').split('if (typeof module')[0];
  const kernel = volume + '\n' + require('./rig-weight-kernel.cjs').computeRigWeights.toString() + '\n';
  const legs=[require('./rig-biped6.cjs').orbitBipedSkin6,require('./rig-quad6.cjs').orbitQuadSkin6,require('./rig-multi6.cjs').orbitMultiSkin6].map(f=>f.toString()).join('\n')+'\n';
  const worker = legs + require('./rig-trim.cjs').orbitTrimWeights.toString() + '\n' + require('./rig-animal.cjs').orbitAnimalWeights.toString() + '\n' + require('./rig-region.cjs').orbitRegionWeights.toString() + '\n' + require('./rig-atlas-motion.cjs').orbitAtlasWeights.toString() + '\n' + require('./rig-basic-idle.cjs').orbitBasicWeights.toString() + '\n' + kernel + `
self.onmessage=({data})=>{
 try{
  const result=computeRigWeights(data,progress=>self.postMessage({progress}));
  self.postMessage({...result,rest:data.rest},[result.owners.buffer,result.weights.buffer,data.rest.buffer]);
 }catch(error){self.postMessage({error:error.message});}
};`;
  const setupCode = source.slice(setup, loop).replace(/^ const smooth=.*\n/m, '');
  edit(source.slice(start, apply), setupCode + ` const useVolume=typeof orbitEngineEnabled==='function'&&orbitEngineEnabled()&&(activeRig==='humanoid'||activeRig==='creature');
 const inputs={
  useVolume,rigVolume:useVolume?getRigVolume(geometry):null,
  vertexCount:position.count,rest,rigidOwners,joints:joints.map(({i})=>({i})),jointCount:poseJoints.length,
  parents:poseJoints.map((_,i)=>activePoseParent(i)),activeRig,span,segments,up,headForward,headHeight,
  headDepth,armJoints,armChains,headJoints,tailJoints,torsoJoints,planted,legIsolation,thighGate,shinGate,
  footwear,availableLegSegments
 };
 const finish=({owners,weights},modelRest=rest)=>{
`);
  edit('poseBinding={geometry,rest,normals,owners,weights};', 'poseBinding={geometry,rest:modelRest,normals,owners,weights};');
  edit(" syncPoseControls();applyPoseFrame();\n}\nconst poseEuler", ` syncPoseControls();applyPoseFrame();
  complete?.();
 };
 if(!background||position.count<60000||typeof Worker!=='function'){finish(computeRigWeights(inputs));return;}
 const url=URL.createObjectURL(new Blob([${JSON.stringify(worker)}],{type:'text/javascript'}));
 let job;
 try{job=new Worker(url);}catch{finish(computeRigWeights(inputs));return;}finally{URL.revokeObjectURL(url);}
 weightWorker=job;
 const revision=rigJob;
 const signature=poseJoints.map(j=>j.point?.toArray().join(',')).join('|');
 function accept(){
  if(weightWorker!==job)return false;
  stopWeightWorker();
  return pi.geometry===geometry&&revision===rigJob&&signature===poseJoints.map(j=>j.point?.toArray().join(',')).join('|');
 }
 function failed(){
  if(accept())poseStatus('Could not compute skin weights. Try Auto Rig again.');
 }
 job.onerror=event=>{event.preventDefault();failed();};
 job.onmessageerror=failed;
 job.onmessage=({data})=>{
  if(data.progress!==undefined){
   if(weightWorker===job)poseProgress.value=data.progress;
   return;
  }
  if(data.error){failed();return;}
  if(accept())finish(data,data.rest);
 };
 poseStatus('Computing skin weights...');
 poseProgress.value=0;poseProgress.hidden=false;
 try{job.postMessage(inputs,[rest.buffer,rigidOwners.buffer]);}
 catch{failed();}
}
const poseEuler`);
  edit('function bindPoseMesh(){', kernel + `const poseProgress=poseField('bindProgress');
let weightWorker=null;
function stopWeightWorker(){
 weightWorker?.terminate();
 weightWorker=null;
 poseProgress.hidden=true;
}
function bindPoseMesh(background=false,complete){
 stopWeightWorker();`);
  edit('function resetPoseProject(restore=false,keepParts=false){', 'function resetPoseProject(restore=false,keepParts=false){\n stopWeightWorker();');
  edit('function finishManualPose(){', 'function finishManualPose(complete){');
  edit(' bindPoseMesh();\n}\nfunction runRigTask', ' bindPoseMesh(true,complete);\n}\nfunction runRigTask');
  edit('()=>{finishManualPose();resumePoseIdle();}', '()=>finishManualPose(resumePoseIdle)');
  // Editing invalidates weights that are still being calculated for the old pose.
  edit("poseButton('rebake').onclick=()=>{", "poseButton('rebake').onclick=()=>{\n stopWeightWorker();");
  return source;
};
