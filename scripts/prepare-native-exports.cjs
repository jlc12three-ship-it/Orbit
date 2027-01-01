'use strict';
module.exports = source => {
  function edit(before, after) {
    if (source.split(before).length !== 2) throw Error('Native export anchor changed: ' + before.slice(0, 100));
    source = source.replace(before, () => after);
  }
  const validationStart = source.indexOf("  if(data?.format!=='orbit-rig'||");
  const validationEnd = source.indexOf("  const parts=Array.isArray(data.parts)?data.parts:[];", validationStart);
  if (validationStart < 0 || validationEnd <= validationStart) throw Error('Rig validation anchor changed.');
  source = source.slice(0, validationStart) +
    '  validateOrbitRigData(data,rigProfiles,poseJoints.length,current.signature);\n' + source.slice(validationEnd);
  edit("function saveOrbitRig(){", "async function saveOrbitRig(){");
  edit(" const anchor=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(serializeOrbitRig(),null,2)],{type:'application/json'}));\n anchor.href=url;anchor.download=loadedRigMesh.name.replace(/\\.[^.]+$/,'')+'.orbit-rig.json';\n anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1500);poseStatus('Rig saved. Keep it with the original model.');",
    " try{const filename=loadedRigMesh.name.replace(/\\.[^.]+$/,'')+'.orbit-rig.json';const result=await saveOrbitBlob(new Blob([JSON.stringify(serializeOrbitRig(),null,2)],{type:'application/json'}),filename,'rig');poseStatus(result==='saved'?'Rig saved. Keep it with the original model.':result==='download'?'Rig download started.':'Rig save cancelled.');}catch(error){poseStatus('Could not save rig. '+error.message);}");
  edit("function orbitDownloadClip(){", "async function orbitDownloadClip(){");
  edit("  const a=document.createElement('a'),url=URL.createObjectURL(new Blob([bytes],{type:'model/gltf-binary'}));\n  a.href=url;a.download=(loadedRigMesh?.name||'Orbit').replace(/\\.(stl|obj)$/i,'')+'-'+poseField('motionClip').value+'.glb';\n  a.click();setTimeout(()=>URL.revokeObjectURL(url),15000);\n  poseStatus('Exported '+a.download+'. Mesh, skeleton, animation and any applied paint. Source units treated as mm.');",
    "  const filename=(loadedRigMesh?.name||'Orbit').replace(/\\.(stl|obj)$/i,'')+'-'+poseField('motionClip').value+'.glb';\n  const result=await saveOrbitBlob(new Blob([bytes],{type:'model/gltf-binary'}),filename,'mesh');\n  poseStatus(result==='saved'?'Exported '+filename+'. Mesh, skeleton, animation and any applied paint. Source units treated as mm.':result==='download'?'GLB download started.':'GLB export cancelled.');");
  // Painted GLB has its own existing export function, kept unchanged until the
  // buffer has been composed; only final delivery moves to the native writer.
  const output = "let url=URL.createObjectURL(new Blob([buf],{type:'model/gltf-binary'})),a=document.createElement('a');a.href=url;a.download=Ih+'-painted.glb';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);paintNote90('GLB exported.');";
  const position = source.indexOf(output);
  if (position < 0) throw Error('Painted GLB export anchor changed.');
  const handler = source.lastIndexOf(".onclick=()=>{", position);
  if (handler < 0 || position-handler > 10000) throw Error('Paint GLB handler anchor changed.');
  source = source.slice(0, handler) + source.slice(handler).replace(".onclick=()=>{", ".onclick=async()=>{");
  edit(output, "const result=await saveOrbitBlob(new Blob([buf],{type:'model/gltf-binary'}),Ih+'-painted.glb','mesh');paintNote90(result==='saved'?'GLB exported.':result==='download'?'GLB download started.':'GLB export cancelled.');");
  // The older compact Paint layout explicitly hid this section. A native
  // export is not useful if the customer cannot reach its real control.
  edit("Qt('export90').closest('details').hidden=true;", "Qt('export90').closest('details').hidden=false;");
  return source;
};
