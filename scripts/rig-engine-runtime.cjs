// Local fit policy. Kept inside the viewer closure. Positions always stay in import space.
let orbitLastRig=null,orbitLastMotion=null,orbitFrame=null;
function orbitEngineEnabled(){
 return document.body.dataset.workspace==='pose'&&poseField('engineMode')?.value!=='legacy';
}
function orbitReport(text){
 const field=poseField('fitSummary');
 orbitPresent();
 if(field){field.textContent=text;field.hidden=!text;}
}
function orbitNewFrame(choice,suggest){
 if(!suggest||!orbitEngineEnabled())return null;
 const rest=pi.geometry.attributes.position.array;
 const frame={up:[0,0,1],pairs:null,oriented:false,applied:false,manual:false};
 const sel=poseField('upAxis')?.value;
 const manual={xp:[1,0,0],xn:[-1,0,0],yp:[0,1,0],yn:[0,-1,0],zp:[0,0,1],zn:[0,0,-1]};
 const hidden=!!(poseLayers?.userFit||poseLayers?.ordered.some(p=>!p.visible||p.anatomyRole&&p.anatomyRole!=='auto'));
 frame.filtered=hidden;frame.mode='adaptive';
 try{
  if(!hidden&&(choice==='auto'||choice==='humanoid')&&!rigAnchors.length)frame.pairs=orbitPairedGuide(rest);
  if(Object.hasOwn(manual,sel)){
   frame.up=manual[sel];frame.manual=true;
   if(frame.pairs&&new N(...frame.up).dot(new N(...frame.pairs.up))<.8)frame.pairs=null;
  }else if(frame.pairs)frame.up=frame.pairs.up;
  else if(!hidden){
   const top=orbitUprightCandidates(rest)[0];
   if(top&&top.confidence>=.60)frame.up=top.up;
   frame.confidence=top?.confidence;frame.runnerUp=top?.up;
  }
 }catch(error){console.warn('Orientation fit unavailable',error);}
 if(choice==='auto'&&!hidden&&!rigAnchors.length){
  try{
   orbitPreparePrint(frame,rest);
   if(!frame.kit&&!frame.atlas&&!frame.plate&&['adaptive','adaptive9','adaptive8','adaptive7','adaptive6','adaptive5','adaptive4'].includes(poseField('engineMode')?.value)&&typeof orbitAnimal==='function'){
    const animal=orbitAnimal(rest,frame.up);
    if(animal){frame.atlas=animal;frame.pairs=null;}
   }
   if(frame.atlas&&['adaptive','adaptive9','adaptive8','adaptive7','adaptive6'].includes(poseField('engineMode')?.value))orbitLowerFit(frame.atlas,rest);
  }catch(err){console.warn('Print fit unavailable',err);}
 }
 const axis=new N(...frame.up).normalize();
 if(axis.z<.9999999){
  frame.oriented=true;
  frame.align=pi.quaternion.clone().setFromUnitVectors(axis,new N(0,0,1));
 }
 return frame;
}
// The scanner expects world Y-up. Rotate the virtual scan only for synchronous
// work, including each generator step. Never display or persist a rotated model.
function orbitInFrame(frame,work){
 if(!frame?.align||frame.applied)return work();
 const original=pi.quaternion.clone();
 try{
  frame.applied=true;
  pi.quaternion.multiply(frame.align);pi.updateWorldMatrix(true,false);
  return work();
 }finally{
  pi.quaternion.copy(original);pi.updateWorldMatrix(true,false);frame.applied=false;
 }
}
function orbitPoints(){return poseJoints.map(j=>j.point?.toArray()??null);}
function orbitRestorePoints(points){
 for(let i=0;i<poseJoints.length;i++)poseJoints[i].point=points[i]?new N(...points[i]):null;
}
function orbitProfileData(rest){
 return {rest,profile:activeRig,joints:orbitPoints(),names:poseJoints.map((_,i)=>rigName(i)),up:orbitFrame?.up??[0,0,1]};
}
function orbitMeasure(rest,weightData,evidence){
 return orbitMotionScore({...orbitProfileData(rest),owners:weightData.owners,weights:weightData.weights,
  parents:poseJoints.map((_,i)=>activePoseParent(i)),evidence:evidence||{},maxFaces:2304});
}
function orbitProxy(frame){
 const raw=pi.geometry.attributes.position.array;
 const faces=Math.floor(raw.length/9);
 // Keep all independent witnesses for small segmented meshes. For larger
 // triangle soups include whole triangles plus every witness exactly once.
 const max=3072, selected=new Set();
 for(let i=0;i<Math.min(faces,max);i++)selected.add(Math.floor((i+.5)*faces/Math.min(faces,max)));
 for(const arr of Object.values(frame.pairs?.evidence||{}))for(const id of arr)selected.add((id/3)|0);
 const rest=new Float32Array(selected.size*9),lookup=new Map();
 let index=0;
 for(const face of selected){
  rest.set(raw.subarray(face*9,face*9+9),index*9);
  lookup.set(face,index++);
 }
 const vertex=id=>3*lookup.get(Math.floor(id/3))+id%3;
 const evidence={};
 for(const [key,arr] of Object.entries(frame.pairs?.evidence||{}))evidence[key]=Array.from(arr,vertex);
 const rigidOwners=new Int8Array(rest.length/3).fill(-1);
 if(frame.pairs)for(const id of frame.pairs.rigidHead)if(lookup.has(Math.floor(id/3)))rigidOwners[vertex(id)]=2;
 return {rest,evidence,rigidOwners};
}
function orbitBasicGuide(){
 if(orbitFrame?.filtered)return 0;
 const rig=orbitBasicRig(pi.geometry.attributes.position.array,orbitFrame?.up??[0,0,1]);
 if(!rig)return 0;
 orbitRestorePoints(rig.points);
 orbitLastRig={method:'Basic idle',useVolume:false,attempts:[],profile:'basic',basic:rig};
 orbitReport('Grounded breathing only. Choose a rig type for articulated motion.');
 return 5;
}
const orbitMemoryKey='orbit.rig.examples.1';
function orbitExamples(){
 try{
  const json=localStorage.getItem(orbitMemoryKey);if(!json||json.length>2000000)return [];
  const a=JSON.parse(json);return Array.isArray(a)?a.slice(-20):[];
 }catch{return [];}
}
function orbitRemember(){
 if(!poseBinding||editingSkeleton||!['humanoid','creature'].includes(activeRig)){
  poseStatus('Bind a humanoid or creature rig before storing a fit.');return;
 }
 try{
  const ex=orbitRigExample(orbitProfileData(poseBinding.rest));
  if(!ex)throw Error('missing joints');
  orbitSaveExample(ex);
  poseStatus('Saved this example on this device. Similar models can try this guide.');
 }catch{poseStatus('Example unavailable. Check the joint layout and local storage.');}
}
// Compare guide hypotheses with identical proxy samples and attachment evidence.
// A high movement score on its own cannot establish anatomical correctness.
function orbitSelectGuide(mesh,scan){
 const frame=mesh.orbitFrame;
 if(!frame||frame.filtered||!['humanoid','creature'].includes(activeRig))return;
 const original=orbitPoints(), flags=[...autoRigReview],rest=pi.geometry.attributes.position.array;
 const base={method:'Contours',useVolume:false,profile:activeRig,attempts:[]};
 orbitLastRig=base;
 let chosen=original;
 try{
  const proxy=orbitProxy(frame),volume=getRigVolume(pi.geometry);
  const runs=[];
  function trial(points,method,geodesic,prior=0){
   orbitRestorePoints(points);
   const useVolume=!!(geodesic&&volume);
   const data=orbitProxyInputs(proxy.rest,proxy.rigidOwners,volume,useVolume);
   const skin=computeRigWeights(data);
   const motion=orbitMeasure(proxy.rest,skin,proxy.evidence);
   if(!motion.valid)return null;
   const result={method,points,motion,useVolume,rank:motion.score+prior};
   base.attempts.push({method,score:motion.score,useVolume,issues:motion.issues.slice(0,6)});
   runs.push(result);
   return result;
  }
  const classic=trial(original,'Contours',false);
  if(frame.pairs&&activeRig==='humanoid'&&!mesh.crouched&&!rigAnchors.length){
   const points=poseJoints.map((_,i)=>frame.pairs.points[rigName(i)]??null);
   if(points.slice(0,23).every(Boolean))trial(points,'Paired limbs',false,3);
  }
  if(!rigAnchors.length&&typeof orbitRecallGuide==='function'){
   orbitRestorePoints(original);
   const examples=orbitExamples();
   if(examples.length)try{
    const recalled=orbitRecallGuide(orbitProfileData(rest),examples);
    if(recalled)trial(recalled.joints,'Saved example',false,recalled.similarity*1.8);
   }catch{/* An invalid local example cannot block automatic fitting. */}
  }
  const best=()=>runs.slice().sort((a,b)=>b.rank-a.rank)[0];
  if(!classic)return;
  if(activeRig==='humanoid'&&!frame.pairs&&!mesh.crouched&&!rigAnchors.length&&volume&&
     (flags.length>=3||classic.motion.score<75)&&typeof orbitVolumeBiped==='function'){
   const medial=orbitVolumeBiped(volume,frame.up,original);
   if(medial&&medial.points.slice(0,23).every(p=>p?.length===3&&p.every(Number.isFinite)))
    trial(medial.points,'Volume skeleton',false,-2);
  }
  const first=best();
  if(volume&&first.method!=='Paired limbs'&&!rigAnchors.length){
   const adjusted=first.points.map(p=>p?.slice()||null);
   // Follow the interior ridge only at uncertain bends. End effectors
   // remain anchored and a new solution must also pass the motion check.
   const weak=new Set([...flags,...first.motion.weak]);
   let changed=false;
   for(const i of [4,7,9,11,17,18]){
    if(!weak.has(i)||!adjusted[i])continue;
    const p=rigMedialPoint(volume,adjusted[i],volume.step*2.5);
    if(p&&rigVolumeDepth(volume,p)>rigVolumeDepth(volume,adjusted[i])){
     adjusted[i]=p;changed=true;
    }
   }
   if(changed)trial(adjusted,'Interior bends',false,-.15);
  }
  const finalist=best();
  const style=poseField('skinMode')?.value;
  if(volume&&style!=='distance'){
   const vol=trial(finalist.points,finalist.method,true,style==='volume'?0:-.35);
   if(vol&&style==='volume')vol.rank=Infinity;
  }
  const winner=best();
  chosen=winner.points;
  Object.assign(base,{method:winner.method,useVolume:winner.useVolume,score:winner.motion.score});
  if(winner.method==='Interior bends')base.origin=first.method;
  orbitReport(base.method+' / '+base.attempts.length+' fits checked'+(frame.oriented?' / upright corrected':''));
 }catch(error){
  console.warn('Using the contour guide after a comparison error',error);
  orbitReport('Using the contour guide. Comparison unavailable.');
 }finally{orbitRestorePoints(chosen);}
}
function orbitCheckBound(weights,volumeStats){
 if(weights.engine?.mode!=='adaptive')return;
 if(activeRig==='anatomy'){
  const n=orbitFrame.atlas.nodes.length;
  orbitReport(rigProfiles.anatomy.label+' / '+n+' idle controls'+(orbitFrame.fixedParts?' / '+orbitFrame.fixedParts+' support pieces fixed':orbitFrame.plate?' / base fixed':'')+(orbitFrame.atlas.procedural?'\nFitted from cross sections. Idle only.':'\nMatched a labelled example. Walk is unavailable.'));
  return;
 }
 if(activeRig==='basic'){
  orbitReport((orbitFrame?.declined?'Uncertain limb fit. ':'')+'Basic idle / 5 controls / feet anchored. No walk rig.');return;
 }
 try{
  const m=orbitMeasure(weights.rest,weights,orbitFrame?.pairs?.evidence);
  orbitLastMotion=m;
  if(!m.valid){orbitReport('Motion test unavailable for this rig.');return;}
  if(m.independent||m.score<65)for(const i of m.weak)if(poseJoints[i]?.point)autoRigReview.add(i);
  const summary=(orbitFrame?.plate?'Base fixed / ':'')+(orbitFrame?.atlas?'Example / ':'')+(orbitLastRig?.origin?orbitLastRig.origin+' + bends':orbitLastRig?.method||'Bound rig')+' / '+(volumeStats?.influenced?'Volume':'Distance')+
   ' / '+m.probes.length+' movement tests'+(m.independent?' with independent regions':'');
  orbitReport(summary+(weights.engine?.limit?'\n'+weights.engine.limit+' Idle only. Choose a manual rig type for walk.':'')+(m.issues.length?'\n'+m.issues.slice(0,3).join(' '):''));
 }catch(error){console.warn('Could not evaluate motion',error);orbitReport('Movement test unavailable.');}
}

// Detached parts have local boxes. Rebuild their analysis boxes in the same
// frame as the contour scanner. Leave selection, names and mesh data intact.
function orbitUpdatePartFit(layers){
 if(!layers||layers.ordered.length<2||layers.userFit||layers.ordered.some(p=>p.anatomyRole&&p.anatomyRole!=='auto'))return;
 if(layers.defaultFit){
  layers.ordered.forEach((p,i)=>{p.fit=layers.defaultFit[i].fit;p.tier=layers.defaultFit[i].tier;});
  layers.body=layers.baseBody;
 }
 if(!orbitFrame?.align)return;
 if(!layers.defaultFit){
  layers.defaultFit=layers.ordered.map(p=>({fit:p.fit,tier:p.tier}));
  layers.baseBody=layers.body;
 }
 const arr=pi.geometry.attributes.position,point=new N(),bounds=new Vn();
 const ordered=layers.ordered.map(p=>{
  const box=new Vn();
  for(const index of p.indices)box.expandByPoint(point.fromBufferAttribute(arr,index).applyQuaternion(orbitFrame.align));
  bounds.union(box);
  const size=box.getSize(new N()),v=size.toArray().sort((a,b)=>b-a);
  return {...p,bounds:box,size,center:box.getCenter(new N()),elongated:v[1]<v[0]*.25&&v[2]<v[0]*.16};
 });
 const body=orbitClassifyAligned(ordered,{boundingBox:bounds});
 for(let i=0;i<ordered.length;i++){
  const p=layers.ordered[i];
  if(!p.anatomyRole||p.anatomyRole==='auto'){p.fit=ordered[i].fit;p.tier=ordered[i].tier;}
  if(ordered[i]===body)layers.body=p;
 }
}
function orbitMotionAxis(angles){
 if(!orbitFrame?.align||activeRig==='basic'||poseIdle?.mode==='walk')return angles;
 return new N(...angles).applyQuaternion(orbitFrame.align.clone().invert()).toArray();
}

// Silhouettes independently count supports; abstain on uncertain anatomy.
function orbitClassify(mesh,choice,detected,report,compare){
 const frame=mesh.orbitFrame;
 if(!frame||frame.filtered||choice!=='auto'||compare)return [detected,report];
 if(frame.kit)return [null,'Separated print groups'];
 if(frame.atlas?.nodes&&orbitProfileFromAtlas(frame.atlas))return ['anatomy','Matched a labelled shape'];
 if(frame.pairs)return ['humanoid','Matched two symmetric arm and leg pairs'];
 if(!detected||mesh.comparisonRig||detected==='creature'||detected==='humanoid'&&mesh.rigRanking?.features?.upright>=.85){
  const v=frame.preVotes??orbitAnatomyVotes(pi.geometry.attributes.position.array,frame.up);
  frame.votes=v;
  if((!detected||detected==='humanoid')&&orbitFlaredBase(mesh,v)){
   frame.limit='Continuous base. Treat legs as estimates.';
   return ['humanoid','Flared base and upper body. Leg positions are uncertain'];
  }
  if((!detected||detected==='creature')&&orbitThreeSupports(mesh.rigRanking,v)){
   frame.limit='Three supports. Inspect the fourth leg.';
   return ['creature','Three stable supports and an elongated body'];
  }
  const tentative=!detected||!!mesh.comparisonRig;
  if(tentative&&v.biped>=.8&&v.biped-v.quadruped>=.3){
   mesh.comparisonRig='creature';return ['humanoid','Projected silhouettes support two legs'];
  }
  if(tentative&&v.quadruped>=.8&&v.quadruped-v.biped>=.3){
   mesh.comparisonRig='humanoid';return ['creature','Projected silhouettes support four legs'];
  }
 }
 return [detected,report];
}
function orbitTailAllowed(){
 const votes=orbitFrame?.votes;
 return poseField('tailHint').value==='present'||!(votes?.quadruped>=.8&&votes.tail<=.18);
}
function orbitSaveExample(ex){
 const data=orbitExamples().filter(a=>JSON.stringify(a)!==JSON.stringify(ex));
 data.push(ex);
 localStorage.setItem(orbitMemoryKey,JSON.stringify(data.slice(-20)));
}
async function orbitLoadGLB(file){
 if(!file)return;
 if(file.size>64*1024*1024){poseStatus('Choose a reference GLB under 64 MB.');return;}
 try{
  const data=orbitReadRigGLB(await file.arrayBuffer());
  if(!data)throw Error('No supported named joints');
  const names=poseDefs.map(([name],i)=>rigProfiles[data.profile].labels[i]||name);
  const example=orbitRigExample({profile:data.profile,names,rest:data.rest,up:data.up,joints:names.map(name=>data.points[name]??null)});
  if(!example)throw Error('Unsupported geometry');
  orbitSaveExample(example);
  poseStatus('Saved a '+(data.profile==='humanoid'?'biped':'creature')+' example from the GLB. Select Auto Rig to compare compatible shapes.');
 }catch{poseStatus('Could not store this example. Use one embedded GLB skin with named joints and enable local storage.');}
}
function orbitPresent(){
 const card=poseField('fitTrials');
 if(!card)return;
 const attempts=orbitLastRig?.attempts??[];
 card.hidden=!attempts.length;
 card.textContent=attempts.map(a=>a.method+' / '+(a.useVolume?'volume':'distance')+'   '+Math.round(a.score)+'/100').join('\n')+
  (attempts.length?'\nScores measure motion consistency. Check the actual joint positions.':'');
}

// Build the volume while the contour iterator yields to the event loop.
// Only copied buffers travel to the worker. Older browsers use the synchronous path.
let orbitCancelAnalysis=null;
function orbitRigSettings(){
 return String(!!poseField('skipCatalogue')?.checked)+'|'+['rig','engineMode','upAxis','skinMode','tailHint'].map(key=>poseField(key)?.value).join('|');
}
function orbitStartAnalysis(frame,geometry,revision){
 if(!frame||frame.filtered||typeof Worker!=='function')return null;
 const pos=geometry.attributes.position,version=pos.version;
 const index=poseLayers?.source===geometry?poseLayers.originalIndex:geometry.index;
 const indexVersion=index?.version,settings=orbitRigSettings();
 const source=[buildRigVolume.toString(),orbitAnatomyVotes.toString(),
  'self.onmessage=({data:d})=>{try{const volume=buildRigVolume(d.rest,d.index),votes=orbitAnatomyVotes(d.rest,d.up);self.postMessage({volume,votes},volume?[volume.depth.buffer]:[]);}catch{self.postMessage({unavailable:true});}};'].join('\n');
 let job,url;
 try{url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));job=new Worker(url);}
 catch{return null;}
 finally{if(url)URL.revokeObjectURL(url);}
 return new Promise(resolve=>{
  let done=false;
  const close=()=>{
   if(done)return;
   done=true;clearTimeout(timeout);job.terminate();
   if(orbitCancelAnalysis===close)orbitCancelAnalysis=null;
   resolve();
  };
  const timeout=setTimeout(close,12000);
  orbitCancelAnalysis=close;
  job.onerror=e=>{e.preventDefault();close();};
  job.onmessageerror=close;
  job.onmessage=({data})=>{
   if(!done&&revision===rigJob&&frame===orbitFrame&&pi.geometry===geometry&&geometry.attributes.position===pos&&
      pos.version===version&&indexVersion===index?.version&&settings===orbitRigSettings()&&!data.unavailable){
    if(data.volume)rigVolumeCache.set(pos.array,{version,index:index?.array,indexVersion,volume:data.volume});
    frame.preVotes=data.votes;
   }
   close();
  };
  try{
   const rest=pos.array.slice(),indices=index?.array.slice();
   job.postMessage({rest,index:indices,up:frame.up},indices?[rest.buffer,indices.buffer]:[rest.buffer]);
  }catch{close();}
 });
}
function orbitChangeSettings(){
 rigJob++;
 orbitCancelAnalysis?.();
 stopWeightWorker();
 poseStatus('Choose Auto Rig to refit with these settings.');
}
function orbitBindConfig(){
 return {mode:orbitFrame?.mode??(orbitEngineEnabled()?'adaptive':'legacy'),
  revision:poseField('engineMode')?.value==='adaptive2'?2:poseField('engineMode')?.value==='adaptive3'?3:poseField('engineMode')?.value==='adaptive4'?4:poseField('engineMode')?.value==='adaptive5'?5:poseField('engineMode')?.value==='adaptive6'?6:poseField('engineMode')?.value==='adaptive7'?7:poseField('engineMode')?.value==='adaptive8'?8:poseField('engineMode')?.value==='adaptive9'?9:10,print:orbitPrintFrameForSave(),plate:!!orbitFrame?.plate,method:orbitLastRig?.method,volume:orbitLastRig?.useVolume??(poseField('skinMode')?.value==='volume'),
  up:orbitFrame?.up,paired:!!orbitFrame?.pairs,limit:orbitFrame?.limit};
}


// A flared base can conceal both feet. Require a second widening above
// the waist, then a narrower head. Do not infer walkable legs from a hem.
function orbitFlaredBase(mesh,v){
 const info=mesh.rigRanking;
 if(!info?.features||info.candidates[0]?.[0]!=='humanoid'||info.margin<12||
    info.features.upright<.85||info.features.narrow>.35||info.features.taper<.75||
    !Array.isArray(v?.supports)||v.supports.filter(n=>n===1).length<8)return false;
 const h=mesh.size.y;
 if(!(h>0))return false;
 const row=Array.from({length:5},()=>[Infinity,-Infinity,Infinity,-Infinity,0]);
 for(const p of mesh.samples){
  const t=(p.y-mesh.bounds.min.y)/h;
  const i=t<.18?0:t>=.30&&t<.45?1:t>=.52&&t<.71?2:t>=.77&&t<.92?3:t>=.92?4:-1;
  if(i<0)continue;
  const r=row[i];r[0]=Math.min(r[0],p.x);r[1]=Math.max(r[1],p.x);
  r[2]=Math.min(r[2],p.z);r[3]=Math.max(r[3],p.z);r[4]++;
 }
 if(row.some(r=>r[4]<6))return false;
 const [hem,waist,shoulders,head,top]=row.map(r=>Math.hypot(r[1]-r[0],r[3]-r[2])/h);
 return hem>waist*1.15&&waist>.14&&shoulders>waist*1.025&&shoulders>head*1.14&&head>.07&&top<head*1.1;
}
function orbitThreeSupports(info,v){
 return info?.candidates?.[0]?.[0]==='creature'&&info.features?.long>=.75&&info.features.round<.75&&
  Array.isArray(v?.supports)&&v.supports.filter(n=>n===3).length>=7;
}

// Print miniatures. Match in geometry space, never by a file name or mesh checksum.
function orbitPreparePrint(frame,rest){
 const shelf=orbitPedestal(rest,frame.up);
 if(shelf&&(!frame.manual||shelf.up.reduce((s,q,k)=>s+q*frame.up[k],0)>.999)){
  frame.plate=shelf;frame.up=shelf.up;
 }
 frame.kit=orbitPrintLayout(rest,frame.up);
 if(frame.kit||poseField('skipCatalogue')?.checked)return;
 const v2=poseField('engineMode')?.value==='adaptive2';
 const library=v2?orbitPrintData.slice(0,orbitPreviousCount):orbitPrintData;
 function match(axis){
  const sig=orbitPrintSignature(rest,axis);
  const fit=orbitFindPrint(sig,library);
  if(!fit)return v2?null:orbitStance(rest,sig);
  fit.nodes=orbitAtlasNodes(fit.key);
  if(!fit.nodes){fit.nodes=orbitRegionNodes(fit.key);fit.v3=true;}
  if(['adaptive','adaptive9','adaptive8','adaptive7','adaptive6','adaptive5'].includes(poseField('engineMode')?.value))orbitTrimNodes(fit);
  fit.shelf=frame.plate?(frame.plate.top-sig.floor)/sig.H:0;
  return fit;
 }
 frame.atlas=match(frame.up);
 if(frame.atlas||frame.manual||v2||frame.plate)return;
 // A broad horizontal platform can tip both the general silhouette solver
 // and the contact-plane score. Never change orientation on this cue alone.
 for(const up of [orbitShelfNormal(rest),frame.runnerUp]){
  if(!up||up.reduce((s,q,k)=>s+q*frame.up[k],0)>.99999999)continue;
  const alt=match(up);
  if(!alt)continue;
  frame.up=up;frame.pairs=null;frame.atlas=alt;break;
 }
}
function orbitProfileFromAtlas(fit){
 if(!fit?.nodes)return false;
 const name={animal:'Scanned quadruped',stance:'Scanned biped',companions:'Wings and companion',double:'Twin heads',reach:'Raised arms',thorn:'Thorn biped',
  feline:'Seated cat',saddle:'Pack animal',curl:'Coiled snake',staff:'Travelling druid',shield:'Armoured cleric',hair:'Medusa',folded:'Winged dragon',young:'Winged dragon',crawler:'Eight-legged crawler',
   twins:'Two-headed creature',cloak:'Robed figure',mantle:'Octopus',pincers:'Scorpion'}[fit.key];
 rigProfiles.anatomy={label:name,labels:Object.fromEntries(fit.nodes.map((n,i)=>[i,n.label])),
  main:fit.nodes.map((_,i)=>i),detail:[]};
 return true;
}
function orbitSetPrintGuide(){
 const fit=orbitFrame.atlas;
 const controls=fit.nodes.map(node=>orbitAtlasPoint(fit,node.pivot));
 orbitRestorePoints(controls);
 orbitLastRig={method:fit.key==='animal'?'Animal scan':fit.procedural?'Stance scan':'Example fit',useVolume:false,profile:'anatomy',attempts:[]};
 orbitReport(rigProfiles.anatomy.label+' / '+controls.length+' idle controls. Inspect the fitted guide.');
 return controls.length;
}
function orbitPrintFrameForSave(){
 return orbitFrame?.atlas?.key;
}
function orbitRestorePrintFrame(saved){
 if(!orbitFrame||orbitFrame.mode!=='adaptive')return;
 const rest=pi.geometry.attributes.position.array;
 if(saved.plate)orbitFrame.plate=orbitPedestal(rest,orbitFrame.up);
 if(saved.print==='animal'&&saved.revision>=4){
  orbitFrame.atlas=orbitAnimal(rest,orbitFrame.up);
 }else if(saved.print==='stance'){
  orbitFrame.atlas=orbitStance(rest,orbitPrintSignature(rest,orbitFrame.up));
 }else if(saved.print){
  const sig=orbitPrintSignature(rest,orbitFrame.up);
  const fit=orbitFindPrint(sig,orbitPrintData.filter(r=>r.key===saved.print));
  if(fit){
   fit.nodes=orbitAtlasNodes(fit.key);
   if(!fit.nodes){fit.nodes=orbitRegionNodes(fit.key);fit.v3=true;}
   if(saved.revision>=5)orbitTrimNodes(fit);
   fit.shelf=orbitFrame.plate?(orbitFrame.plate.top-sig.floor)/sig.H:0;
   orbitFrame.atlas=fit;
  }
 }
 if(saved.revision>=6&&orbitFrame.atlas)orbitLowerFit(orbitFrame.atlas,rest);
 if(activeRig==='anatomy'&&!orbitProfileFromAtlas(orbitFrame.atlas))throw Error('This example needs a fresh Auto Rig pass.');
}
// Keep the falloff shapes attached to edited joints when the user rebinds.
// Recompute from the saved point every time to avoid accumulating offsets.
function orbitPrintSkin(){
 const fit=orbitFrame.atlas;
 const nodes=fit.nodes.map((node,i)=>{
  const pos=poseJoints[i]?.point;
  if(!pos)return node;
  const actual=pos.toArray(),pivot=orbitAtlasPoint(fit,node.pivot);
  const centre=node.centre.map((v,k)=>{
   const shift=fit.axes[k].reduce((s,q,j)=>s+q*(actual[j]-pivot[j]),0)/fit.size[k];
   return Math.abs(shift)<1e-7?v:v+shift;
  });
  return {...node,centre};
 });
 return {...fit,nodes};
}
function orbitPrintAnchors(rigidOwners,rest){
 if(!poseJoints[0].point)return;
 const fit=orbitFrame?.atlas;
 if(activeRig==='basic'||(activeRig==='anatomy'&&['folded','young'].includes(fit?.key))){
  // A print stand may touch the floor only through its locating key. Use
  // the entire connected component, even where it overlaps a moving wing.
  const layers=ensurePoseLayers(),[a,b,c]=orbitFrame.up;
  let floor=Infinity,top=-Infinity;
  for(let i=0;i<rest.length;i+=3){
   const d=a*rest[i]+b*rest[i+1]+c*rest[i+2];
   floor=Math.min(floor,d);top=Math.max(top,d);
  }
  const h=top-floor;
  if(!(h>0))return;
  orbitFrame.fixedParts=0;
  for(const part of layers?.ordered??[]){
   if(part.count>rest.length/9*.02)continue;
   let low=Infinity,high=-Infinity;
   for(const i of part.indices){
    const y=(rest[3*i]*a+rest[3*i+1]*b+rest[3*i+2]*c-floor)/h;
    low=Math.min(low,y);high=Math.max(high,y);
   }
   if(low>(activeRig==='basic'?.01:.075)||high>.55)continue;
   for(const i of part.indices)rigidOwners[i]=0;
   orbitFrame.fixedParts++;
  }
 }
 const p=orbitFrame?.plate;
 if(!p)return;
 const [x,y,z]=p.up,cap=p.top+.0005*p.radius;
 for(let i=0,k=0;i<rest.length;i+=3,k++)
  if(x*rest[i]+y*rest[i+1]+z*rest[i+2]<=cap)rigidOwners[k]=0;
}

