const fs = require('node:fs');

module.exports = function prepareProject(source) {
  const start = source.indexOf('async function Uh(i){');
  const end = source.indexOf('Qt("open").onclick', start);
  if (start < 0 || end < 0) throw Error('Could not locate Orbit project integration.');
  const loader = source.slice(start, end);
  const attach = 'e=parsed.buffer;Dh(parsed.geometry,!!parsed.geometry.boundingSphere)';
  const complete = "await openOrbitRig(embedded.rig);}}catch(error)";
  if (!loader.includes(attach) || !loader.includes(complete)) throw Error('Outdated Orbit model loader.');
  const modified = loader.replace('async function Uh(i){', 'async function Uh(i,expectedVertices,expectedRigSignature){')
    .replace('const signature=rigMeshFingerprint(e);const showStage',
      "const signature=rigMeshFingerprint(e);if(expectedRigSignature!==undefined&&expectedRigSignature!==signature&&expectedRigSignature!==signature.split('~')[0])throw Error('This project rig belongs to a different model.');const showStage")
    .replace(attach, `e=parsed.buffer;
if(expectedVertices!==undefined&&parsed.geometry.getAttribute('position').count!==expectedVertices){
 parsed.geometry.dispose();
 throw Error('The model does not match this project.');
}
// Native Collection entries are lazy objects rather than browser File instances.
const projectFile=i instanceof Blob?i:new File([e],i.name);
Dh(parsed.geometry,!!parsed.geometry.boundingSphere);orbitProjectModel=projectFile;scheduleProjectRecovery();`)
    .replace('scheduleProjectRecovery();,orbit54Points', 'scheduleProjectRecovery();orbit54Points')
    .replace('if(embedded.rig){', 'if(embedded.rig&&expectedVertices===undefined){')
    .replace(complete, 'await openOrbitRig(embedded.rig);}return true;}catch(error)');
  const save = fs.readFileSync(require.resolve('./save-blob.cjs'), 'ascii').split("if (typeof module")[0];
  const runtime = save + '\n' + fs.readFileSync(require.resolve('./project-runtime.cjs'), 'ascii');
  const withProject = source.slice(0, start) + runtime + '\n' + modified + source.slice(end);
  // A hidden overlay from the previous model can still be present when the
  // project is opened. Only the current geometry determines its floor contact.
  const bounds='let box=new Vn().setFromObject(pi);pi.position.y+=floor.position.y-box.min.y';
  if (!withProject.includes(bounds)) throw Error('Missing model elevation code.');
  return withProject
    .replace(bounds, 'if(!pi.geometry.boundingBox)pi.geometry.computeBoundingBox();let box=pi.geometry.boundingBox.clone().applyMatrix4(pi.matrixWorld);pi.position.y+=floor.position.y-box.min.y')
    .replace('renderPoseLayers();syncPoseControls();gi=true;\n}\nfunction activePoseParent',
      'renderPoseLayers();syncPoseControls();gi=true;scheduleProjectRecovery();\n}\nfunction activePoseParent')
    .replace("renderPoseLayers();poseStatus('Mesh bound.", "scheduleProjectRecovery();renderPoseLayers();poseStatus('Mesh bound.")
    .replace('Qt("input").onchange=', `Qt("input").addEventListener('orbit-open-file',async event=>{
 const input=event.currentTarget,file=input.files[0];input.value='';
 try{await Uh(file);}finally{input.dispatchEvent(new Event('orbit-file-opened'));}
});Qt("input").onchange=`);
};
