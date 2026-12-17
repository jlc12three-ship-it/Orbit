const fs = require('node:fs');
module.exports=function prepareRigEngine(source){
 function change(before,after){
  const at=source.indexOf(before);
  if(at<0||source.indexOf(before,at+before.length)>=0)throw Error('Missing or ambiguous rig engine hook '+before.slice(0,100));
  source=source.slice(0,at)+after+source.slice(at+before.length);
 }
 function slice(from,to,start){
  const a=source.indexOf(from,start),b=source.indexOf(to,a+1);
  if(a<0||b<0)throw Error('Missing rig setup '+from);
  return source.slice(a,b);
 }
 const bind=source.indexOf('function bindPoseMesh(background=false,complete)');
 const segmentCode=slice(' const legBoneOwner=', ' const hands=',bind);
 const jointSetup=slice(' const hip=poseJoints[0].point,head=', ' const useVolume=',bind);
 const inputs=slice(' const inputs={\n  useVolume,rigVolume:', ' const finish=({owners,weights}',bind);
 const proxy=`
function orbitProxyInputs(rest,rigidOwners,volume,useVolume){
 const position={count:rest.length/3},span=pi.geometry.boundingBox.getSize(new N()).length();
 const joints=poseJoints.map((j,i)=>({j,i})).filter(({j})=>j.point);
 ${segmentCode}
 if(activeRig==='creature')for(const i of [5,8,10,12]){
  const point=poseJoints[i].point;if(point)segments.push({i,start:point,delta:new N(),len:0});
 }
 ${jointSetup}
 ${inputs.replace('getRigVolume(geometry)','volume')}
 return inputs;
}
`;
 const libs=['rig-pairs','rig-motion-score','rig-basic-idle','rig-upright','rig-memory','rig-silhouette','rig-glb','rig-volume-biped','rig-atlas','rig-atlas-motion','rig-pedestal','rig-print-layout','rig-region','rig-stance','rig-animal','rig-performance','rig-secondary','rig-trim','rig-clip-export','rig-biped6','rig-quad6','rig-multi6','rig-plant','rig-natural7','rig-behaviour8','rig-reactive9','rig-clearance9','rig-step9','rig-ease10','rig-breath10']
   .flatMap(name=>Object.values(require('./'+name+'.cjs'))).map(fn=>fn.toString()).join('\n');
 const classification=slice(' const outlyingShapes=', ' const groups=labelMeshParts',source.indexOf('function ensurePoseLayers()'));
 const alignParts='function orbitClassifyAligned(ordered,geometry){\n const overall=geometry.boundingBox.getSize(new N()).length();\n'+classification+' return body;\n}\n';
 const policy='const orbitPreviousCount='+require('./rig-atlas-data.json').length+';\nconst orbitPrintData='+JSON.stringify(require('./rig-atlas-data.json').concat(require('./rig-regions.json')))+';\n'+alignParts+fs.readFileSync(require.resolve('./rig-engine-runtime.cjs'),'ascii')+'\n'+fs.readFileSync(require.resolve('./rig-clip-runtime.cjs'),'ascii')+'\n'+fs.readFileSync(require.resolve('./rig-plant-runtime.cjs'),'ascii')+'\n'+fs.readFileSync(require.resolve('./rig-natural-runtime.cjs'),'ascii')+'\n'+fs.readFileSync(require.resolve('./rig-behaviour-runtime.cjs'),'ascii')+'\n'+fs.readFileSync(require.resolve('./rig-reactive-runtime.cjs'),'ascii')+'\n'+fs.readFileSync(require.resolve('./rig-breath-runtime.cjs'),'ascii')+'\n';

 change("['Tail Middle',23],['Tail Tip',24]", "['Tail Middle',23],['Tail Tip',24],...Array.from({length:22},(_,i)=>['Support '+(i+1),0])");
 change('![23,poseJoints.length].includes', '![23,26,poseJoints.length].includes');
 change('poseJoints[23].point||poseJoints[24].point||poseJoints[25].point?poseJoints.length:23','poseJoints.slice(26).some(j=>j.point)?poseJoints.length:poseJoints.slice(23,26).some(j=>j.point)?26:23');
 change(' updatePoseMatrices(spread);\n };', ' if(activeRig==="anatomy")orbitPlant6(seconds,amount);\n updatePoseMatrices(spread);\n orbitTissue10(seconds,amount);\n };');
 change("function drawPoseSkeleton(){","function drawPoseSkeleton(){\n const guide=poseBinding?.showLegs&&!editingSkeleton&&activeRig==='anatomy'?orbitFrame?.atlas?.lower:null;");
 change("(editingSkeleton||posePick==='joint')&&pi.visible","(editingSkeleton||posePick==='joint'||guide)&&pi.visible");
 change("  const visible=j.point&&jointInPicker(i);","  marker.style.pointerEvents=guide?'none':'';marker.setAttribute('tabindex',guide?'-1':'0');\n  const visible=j.point&&jointInPicker(i)&&(!guide||guide.legs.some(l=>[l.hip,l.knee,l.ankle,l.foot,l.heel,l.toe].includes(i)));");
 change("  const visibleParent=poseJoints[parentIndex];","  const visibleParent=guide&&parentIndex===0?null:poseJoints[parentIndex];");
 change(' endGpuIdle();poseIdle=null;\n poseJoints.forEach((joint,i)=>angles', ' if(poseBinding&&(orbitFrame?.atlas?.lower||orbitActive10())){applyPoseFrame(t,false);poseBinding.frozen10=poseBinding.tissue10;poseBinding.frozen6=poseBinding.plantOffset;poseBinding.frozen9=poseBinding.stepOffset9;}if(poseBinding?.react9){orbitStopRecord9(true);poseBinding.react9.events=[];}\n endGpuIdle();poseIdle=null;\n poseJoints.forEach((joint,i)=>angles');
 change("poseButton('zero').onclick=()=>{endGpuIdle();","poseButton('zero').onclick=()=>{if(poseBinding){poseBinding.frozen6=null;poseBinding.frozen9=null;poseBinding.frozen10=null;if(poseBinding.react9){orbitStopRecord9(true);poseBinding.react9.events=[];}}endGpuIdle();");
 change(' startGpuIdle();poseIdle={start:performance.now()', ' if(poseBinding){poseBinding.frozen6=null;poseBinding.frozen9=null;poseBinding.frozen10=null;if(poseBinding.react9){orbitStopRecord9(true);poseBinding.react9.events=[];}}\n startGpuIdle();poseIdle={start:performance.now()');
 change('  bindPoseMesh();\n }else editingSkeleton=true;', '  bindPoseMesh();\n  if(poseBinding&&savedEngine?.revision>=6&&validVector(savedEngine.frozen6)&&Math.hypot(...savedEngine.frozen6)<(orbitFrame?.atlas?.size[2]??0)*.2){poseBinding.frozen6=savedEngine.frozen6.slice();if(savedEngine.revision>=9&&Array.isArray(savedEngine.frozen9)&&savedEngine.frozen9.length===4&&savedEngine.frozen9.every(Number.isFinite))poseBinding.frozen9=savedEngine.frozen9.slice();applyPoseFrame();}\n  if(orbitIs10()&&savedEngine?.frozen10){poseBinding.frozen10=orbitFrozen10(savedEngine.frozen10,orbitTissuePlan10());applyPoseFrame();}\n }else editingSkeleton=true;');
 change('const mainPoseJoints=13;', 'const mainPoseJoints=13;\n'+libs+'\n'+proxy+'\n'+policy+'\n');
 change('const rigProfiles={',`const rigProfiles={
 anatomy:{label:'Example idle',labels:{},main:[0,1,2],detail:[]},
 basic:{label:'Basic idle',labels:{0:'Anchor',1:'Core',2:'Crown',15:'Left side',16:'Right side'},main:[0,1,2,15,16],detail:[]},`);
 change(' <label>Rig type <select data-pose="rig">',` <label>Engine <select data-pose="engineMode"><option value="adaptive">Adaptive 10</option><option value="adaptive9">Adaptive 9</option><option value="adaptive8">Adaptive 8</option><option value="adaptive7">Adaptive 7</option><option value="adaptive6">Adaptive 6</option><option value="adaptive5">Adaptive 5</option><option value="adaptive4">Adaptive 4</option><option value="adaptive3">Adaptive 3</option><option value="adaptive2">Adaptive 2</option><option value="legacy">Classic</option></select></label>
 <label>Rig type <select data-pose="rig">`);
 change('<option value="auto">Auto Detect</option><option value="humanoid">','<option value="auto">Auto Detect</option><option value="basic">Basic idle only</option><option value="humanoid">');
 change(' <button data-action="snapshots" disabled>',` <output data-pose="fitSummary" aria-live="polite" hidden style="white-space:pre-line;line-height:1.5;font-size:12px;overflow-wrap:anywhere"></output>
 <details class="orbitFitOptions"><summary>Fit options</summary>
 <label><input type="checkbox" data-pose="skipCatalogue"> Ignore built-in examples</label>
 <label>Up axis <select data-pose="upAxis"><option value="auto">Detect upright</option><option value="zp">+Z</option><option value="zn">-Z</option><option value="yp">+Y</option><option value="yn">-Y</option><option value="xp">+X</option><option value="xn">-X</option></select></label>
 <label>Binding <select data-pose="skinMode"><option value="auto">Compare weights</option><option value="volume">Through volume</option><option value="distance">Nearest bones</option></select></label>
 <button data-action="guideHints">Mark head, chest and hips</button>
 <div class="poseButtons"><button data-action="keepGuide">Remember fit</button><button data-action="forgetGuide">Clear examples</button></div>
 <button data-action="learnGLB">Learn from a rigged GLB</button>
 <input type="file" data-pose="learnFile" accept=".glb" hidden>
 <output data-pose="fitTrials" hidden></output>
 <small>Up to 20 examples on this device. Select Auto Rig to refit after a change.</small>
 </details>
 <button data-action="snapshots" disabled>`);
 change('function resetPoseProject(restore=false,keepParts=false){',`function resetPoseProject(restore=false,keepParts=false){
 orbitCancelAnalysis?.();orbitFrame=null;orbitLastRig=null;orbitLastMotion=null;orbitReport('');
 if(!keepParts){poseField('upAxis').value='auto';rigAnchors=[];anchorPicking=false;}`);
 change(" const mesh=sampledRigMesh(),choice=poseField('rig').value;",` const choice=poseField('rig').value;
 orbitFrame=orbitNewFrame(choice,suggest);
 if(orbitFrame?.kit&&!compare){
  const message='Separate print groups detected. Open an assembled model, or choose the rig type manually to continue.';
  rigAnatomyPrompt.hidden=false;orbitReport(message);poseStatus(message);syncPoseControls();return;
 }
 const mesh=orbitInFrame(orbitFrame,()=>sampledRigMesh());
 mesh.orbitFrame=orbitFrame;`);
 change('do{step=scan.next();}while','do{step=orbitInFrame(mesh.orbitFrame,()=>scan.next());}while');
 change('function completePoseGuide(mesh,choice,suggest,compare,ready){',`function completePoseGuide(mesh,choice,suggest,compare,ready){
 return orbitInFrame(mesh.orbitFrame,()=>orbitCompleteGuide(mesh,choice,suggest,compare,ready));
}
function orbitCompleteGuide(mesh,choice,suggest,compare,ready){`);
 change('const kind=compare??detected,reason=',`const fallback=!!(suggest&&mesh.orbitFrame&&choice==='auto'&&!mesh.orbitFrame.filtered&&!compare&&!detected);
 const kind=compare??(fallback?'basic':detected),reason=`);
 change('const traced=mesh.crouched?',`const traced=kind==='anatomy'?orbitSetPrintGuide():kind==='basic'?orbitBasicGuide():mesh.crouched?`);
 change('  if(radial&&traced<8){',`  if((radial&&traced<8||kind==='chain'&&traced<2)&&choice==='auto'&&mesh.orbitFrame&&!mesh.orbitFrame.filtered&&!compare){
   poseJoints.forEach(j=>{j.point=null;});
   return orbitCompleteGuide(mesh,'basic',true,null,ready);
  }
  if(kind==='basic'||kind==='anatomy'){
   if(!traced){poseStatus('Could not fit a breathing guide.');return;}
   editingSkeleton=true;rigAnatomyPrompt.hidden=!fallback||!!ready;
   renderPoseLayers();syncPoseControls();gi=true;
   poseStatus(kind==='anatomy'?'Example ready. Adjust the controls or bind to preview idle.':'Basic breathing only. Choose an anatomy to fit individual limbs.');
   ready?.();return;
  }
  if(radial&&traced<8){`);
 change('  const corrected=validateAutomaticJoints(null,groundedBiped,scan);',`  let corrected=validateAutomaticJoints(null,groundedBiped,scan);
  orbitSelectGuide(mesh,scan);
  if(orbitLastRig&&orbitLastRig.method!=='Contours'){
   autoRigReview.clear();
   if(scan){scan.segments=[];scan.trial=null;}
   corrected=validateAutomaticJoints(null,groundedBiped,scan,true);
  }
  if(ready&&choice==='auto'&&!compare&&mesh.orbitFrame&&!mesh.orbitFrame.filtered&&!rigAnchors.length
     &&['humanoid','creature'].includes(kind)&&orbitLastRig&&(orbitLastRig.score<60||autoRigReview.size>=8)){
   mesh.orbitFrame.declined=true;mesh.orbitFrame.pairs=null;
   poseJoints.forEach(j=>{j.point=null;});
   autoRigReview.clear();showPoseScan();
   return orbitCompleteGuide(mesh,'basic',true,null,ready);
  }
  if(orbitLastRig?.method==='Paired limbs'||orbitLastRig?.method==='Saved example')populateJointSelect();`);
 change(" const useVolume=typeof orbitEngineEnabled==='function'&&orbitEngineEnabled()&&", " const engine=orbitBindConfig();\n const useVolume=engine.volume&&engine.mode==='adaptive'&&");
 change("if(rigidAccessoryJoints.has(part?.id))rigidOwners[index]=rigidAccessoryJoints.get(part.id);","if(activeRig!=='basic'&&activeRig!=='anatomy'&&rigidAccessoryJoints.has(part?.id))rigidOwners[index]=rigidAccessoryJoints.get(part.id);");
 change(' if(poseRigid)for(let corner=0;corner<poseRigid.length*3;corner++){',` if(activeRig==='humanoid'&&orbitFrame?.pairs&&poseJoints[2].point){
  for(const v of orbitFrame.pairs.rigidHead)if(v<rigidOwners.length)rigidOwners[v]=2;
 }
 orbitPrintAnchors(rigidOwners,rest);
 if(poseRigid)for(let corner=0;corner<poseRigid.length*3;corner++){`);
 change(' const finish=({owners,weights},modelRest=rest)=>{',` if(activeRig==='basic'){
  inputs.basicRig=orbitBasicFrame(orbitPoints());
  if(!inputs.basicRig){poseStatus('Basic controls need a base, core, crown and both sides.');return;}
 }
 if(activeRig==='anatomy')inputs.atlas={...orbitPrintSkin(),refineThin:engine.revision>=4};
 const finish=({owners,weights,volumeStats},modelRest=rest)=>{`);
 change(' poseBinding.guard=buildPoseGuard(poseBinding);',` poseBinding.guard=buildPoseGuard(poseBinding);
 poseBinding.basic=inputs.basicRig;poseBinding.engine={...engine,volume:!!(useVolume&&inputs.rigVolume)};
 orbitCheckBound(poseBinding,volumeStats);`);
 change(' const angles=rawIdleRigAngles(i,wave,shift,amount,seconds,preset);',` if(activeRig==='anatomy'&&poseBinding?.engine?.revision>=5)return orbitSampleDetail(i,seconds,amount);
 if(activeRig==='anatomy')return poseBinding?.engine?.revision===4
  ?orbitMotionAngles(i,seconds,amount,orbitFrame.atlas,poseField('motionClip').value)
  :orbitAtlasAngles(i,seconds,amount,orbitFrame.atlas);
 if(activeRig==='basic')return orbitBasicAngles(i,seconds,amount,poseBinding.basic);
 const angles=rawIdleRigAngles(i,wave,shift,amount,seconds,preset);`);
 change(' <label>Idle preset <select data-pose="idlePreset">', '<label hidden>Animation <select data-pose="motionClip"><option value="life">Living idle</option><option value="look">Look around</option><option value="stretch">Stretch</option><option value="calm">Quiet breathing</option><option value="alert">Startle</option></select></label>\n <label>Idle preset <select data-pose="idlePreset">');
 change(" const idlePreset=poseField('idlePreset');", ` const idlePreset=poseField('idlePreset');
 const performanceReady=orbitHasClip();
 poseField('motionClip').closest('label').hidden=!performanceReady;
 idlePreset.closest('label').hidden=performanceReady;
 poseField('clipDeck').hidden=!performanceReady||editingSkeleton;
 orbitShow7();orbitStanceControls6();orbitDetailControls();if(performanceReady)orbitSyncClipTime();`);
 change("poseField('idlePreset').onchange=()=>{syncPoseControls();};", `poseField('idlePreset').onchange=()=>{syncPoseControls();};
poseField('motionClip').onchange=()=>{
 if(!orbitHasClip())return;
 if(poseIdle){poseIdle.seconds=0;poseIdle.last=performance.now();applyPoseFrame(0,false);}
 else if(!editingSkeleton&&pi.geometry.attributes.position.count<=motionTriangleLimit()*3)beginPoseIdle();
 syncPoseControls();
};`);
 change(' <button data-action="freeze">Freeze Frame</button>',` <div hidden data-pose="clipDeck" style="display:grid;gap:6px;margin:4px 0">
  <div hidden data-pose="reactBox9" style="display:grid;gap:7px;padding:10px;border:1px solid #33655f;border-radius:10px;background:#102a2c">
   <input type="hidden" data-pose="tape9" value="[]">
   <div style="display:flex;align-items:center;gap:10px">
    <span style="position:relative;width:40px;height:30px;flex-shrink:0;border:1px solid #446c6a;border-radius:6px;background:#142125;display:block"><span data-pose="gaze9" style="display:block;position:absolute;left:50%;top:50%;height:7px;width:7px;border-radius:50%;background:#67e2cb;transform:translate(-50%,-50%)"></span></span>
    <div><strong style="font-size:14px;color:#b2f7e2">Reactions</strong><div data-pose="status9" style="font-size:11px;color:#b2d7d4;margin-top:3px">Move to lead / tap to startle</div></div>
   </div>
   <div style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px">
    <select style="max-width:100%;min-width:0" aria-label="Reaction mode" data-pose="react9"><option value="live">Live pointer</option><option value="demo">Reaction demo</option><option value="recorded">My recording</option><option value="off">Idle only</option></select>
    <button data-action="startle9" title="Switch to live and trigger a startle">Startle</button>
    <select style="max-width:100%;min-width:0" aria-label="Foot controls" data-pose="foot9"><option value="plant">Planted</option><option value="step">Footwork</option></select>
    <button data-action="record9" title="Capture pointer and tap reactions from the start for up to 24 seconds">Record 24 s</button>
   </div>
   <div data-pose="breathBox10" hidden style="display:grid;grid-template-columns:1fr auto;align-items:center;gap:5px">
    <select aria-label="Breathing" data-pose="breath10" style="max-width:100%;min-width:0"><option value="pulse">Breathing</option><option value="soft">Soft breath</option><option value="off">Breath off</option></select>
    <small data-pose="breathInfo10" style="font-size:11px;color:#aee1d7"></small>
   </div>
   <div data-pose="footNote9" style="font-size:11px;line-height:1.34;color:#aacbc7"></div>
   <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:5px">
    <select aria-label="Variation across live loops" data-pose="flow9" style="max-width:100%;min-width:0;font-size:11px"><option value="on">Vary loops</option><option value="off">Repeat</option></select>
    <select aria-label="Clearance protection" data-pose="avoid9" style="max-width:100%;min-width:0;font-size:11px"><option value="on">Clearance on</option><option value="off">Clearance off</option></select>
   </div>
   <div style="font-size:11px;line-height:1.34;color:#9bc4be">Record to keep live reactions in a rig or GLB.</div>
  </div>
  <div hidden data-pose="match7" style="display:grid;gap:7px;background:#12282b;padding:10px;border:1px solid #386861;border-radius:9px">
   <strong data-pose="matchName7" style="font-size:14px;color:#aff3d9"></strong>
   <span data-pose="matchSummary7" style="font-size:12px;line-height:1.35;color:#e3f3ed"></span>
   <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:6px">
    <select aria-label="Performance" data-pose="performance7" style="max-width:100%;min-width:0;width:100%"><option value="auto">Matched</option><option value="rest">At ease</option><option value="curious">Curious</option><option value="poised">Watchful</option></select>
    <button data-action="motionSwap7" aria-pressed="false" title="Switch to the previous motion without changing playback time">Compare A6</button>
   </div>
   <span data-pose="matchDetails7" style="font-size:11px;color:#9cc6bd;line-height:1.38"></span>
  </div>
  <div hidden data-pose="program8" style="display:grid;gap:6px;padding:9px;background:#222637;border:1px solid #474e6b;border-radius:9px">
   <input type="hidden" data-pose="seed8" value="1"><input type="hidden" data-pose="cue8" value="[]">
   <div style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:5px">
    <select data-pose="sequence8" aria-label="Sequence length" style="max-width:100%;width:100%;min-width:0"><option value="living">Behaviour / 24 s</option><option value="single">A7 idle / 8 s</option></select>
    <button data-action="shuffle8" title="Generate new timing and preserve your cues">Shuffle</button>
   </div>
   <div data-pose="edit8" style="display:grid;gap:6px">
    <span data-pose="clock8" style="font-size:12px;color:#d0ddfc"></span>
    <div data-pose="events8" aria-label="Jump to a gesture" style="display:flex;gap:3px;flex-wrap:wrap"></div>
    <span style="font-size:11px;color:#bccbe2">Add a cue here. Pause to preview its peak.</span>
    <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px">
     <button data-action="cueLeft8">Left</button><button data-action="cueRight8">Right</button><button data-action="cueSettle8">Settle</button>
    </div>
    <button data-action="clearCues8">Clear cues</button>
   </div>
  </div>
  <div hidden data-pose="stanceBox" style="padding:10px;background:#172d38;color:#dffafa;border:1px solid #376273;border-radius:9px;display:grid;gap:7px">
   <div style="display:flex;justify-content:space-between;font-size:12px"><strong>Foot contact</strong><span data-pose="stanceValue"></span></div>
   <span style="font-size:12px;color:#abe7dc" data-pose="stanceInfo"></span>
   <div data-pose="stanceTools" style="display:grid;gap:7px">
    <select data-pose="stanceStyle" aria-label="Stance"><option value="balance">Balanced</option><option value="soft">Relaxed shift</option><option value="brace">Low brace</option><option value="off">Still</option></select>
    <input type="range" data-pose="stanceAmount" aria-label="Stance strength" min="0" max="125" value="100" style="width:100%;margin:0">
    <button data-action="stanceGuide">Show leg guides</button>
   </div>
  </div>
  <div hidden data-pose="detailBox" style="padding:9px 11px;background:#132730;color:#e4f2f1;border:1px solid #335459;border-radius:9px;display:grid;gap:8px;margin-bottom:3px">
   <div style="display:flex;align-items:center;justify-content:space-between"><label for="orbitFollow" style="font-weight:600;color:#a9ede0">Follow-through</label><span data-pose="followValue" style="font-variant-numeric:tabular-nums"></span></div>
   <input type="range" data-pose="followThrough" id="orbitFollow" min="0" max="125" value="80" style="width:100%;margin:0">
   <div class="poseButtons" style="align-items:center;grid-template-columns:1.25fr 1fr">
    <select data-pose="response" aria-label="Spring response" style="margin:0"><option value="natural">Natural</option><option value="soft">Loose</option><option value="quick">Snappy</option></select>
    <button type="button" data-action="detailSwap" aria-pressed="false">Bypass</button>
   </div>
   <input type="hidden" data-pose="mutedGroups" value="">
   <div data-pose="groupList" aria-label="Secondary motion by region" style="display:flex;gap:4px;flex-wrap:wrap"></div>
  </div>
  <label class="poseRange">Time <input type="range" data-pose="clipTime" min="0" max="8" step="0.01" value="0" aria-label="Clip position"></label>
  <div class="poseButtons"><button data-action="clipPause">Pause</button><span data-pose="clipClock" style="font-size:12px;align-self:center;text-align:center;font-variant-numeric:tabular-nums">0.00 / 8 s</span></div>
  <button data-action="clipGLB" title="Save the current animated mesh and skeleton. Source units are treated as millimetres.">Export animated GLB</button>
 </div>
 <button data-action="freeze">Freeze Frame</button>`);
 change(" if(!poseIdle||video85active)return;", " if(!poseIdle||video85active||poseIdle.paused)return;");
 change(" poseIdle.seconds+=Math.min(250,", " const prevSeconds9=poseIdle.seconds;poseIdle.seconds+=Math.min(250,");
 change(" poseIdle.last=now;\n if(orbit60Playing", " orbitTick9(prevSeconds9);poseIdle.last=now;\n if(orbit60Playing");
 change("function stopPoseIdle(){", "function stopPoseIdle(){if(poseBinding?.react9){orbitStopRecord9(true);poseBinding.react9.events=[];}");
 change("poseIdle.frame=now;applyPoseFrame(poseIdle.seconds,false);","poseIdle.frame=now;applyPoseFrame(poseIdle.seconds,false);if(orbitHasClip())orbitSyncClipTime();");
 change("poseField('idlePreset').onchange=()=>{syncPoseControls();};",`poseField('idlePreset').onchange=()=>{syncPoseControls();};
poseField('clipTime').oninput=()=>orbitSeekClip(poseField('clipTime').value);
poseButton('clipPause').onclick=orbitPauseClip;
poseField('performance7').onchange=()=>orbitChange7(false);
orbitAttach9();
poseField('sequence8').onchange=()=>orbitChange7(false);
poseButton('shuffle8').onclick=()=>orbitEdit8('shuffle');
poseButton('cueLeft8').onclick=()=>orbitEdit8('left');
poseButton('cueRight8').onclick=()=>orbitEdit8('right');
poseButton('cueSettle8').onclick=()=>orbitEdit8('settle');
poseButton('clearCues8').onclick=()=>orbitEdit8('clear');
poseButton('motionSwap7').onclick=()=>orbitChange7(true);
poseField('stanceStyle').onchange=poseField('stanceAmount').oninput=orbitStanceUpdate6;
poseButton('stanceGuide').onclick=()=>{if(orbitHasClip()){poseBinding.showLegs=!poseBinding.showLegs;orbitStanceUpdate6();drawPoseSkeleton();}};
poseButton('clipGLB').onclick=orbitDownloadClip;
poseField('followThrough').oninput=poseField('response').onchange=()=>{if(poseBinding)poseBinding.bypassDetail=false;orbitDetailRefresh();};
poseButton('detailSwap').onclick=()=>{if(poseBinding){poseBinding.bypassDetail=!poseBinding.bypassDetail;orbitDetailRefresh();}};
poseField('amount').addEventListener('input',()=>{if(poseIdle?.paused&&orbitHasClip())orbitSeekClip(poseIdle.seconds);});`);
 const settingsList="['blend','speed','amount','idlePreset','motionGuard','tailHint']";
 if(source.split(settingsList).length!==3)throw Error('Expected save and restore hooks');
 source=source.replaceAll(settingsList,"['blend','speed','amount','idlePreset','motionClip','followThrough','response','mutedGroups','performance7','sequence8','seed8','cue8','react9','foot9','flow9','avoid9','tape9','breath10','stanceStyle','stanceAmount','motionGuard','tailHint']");
 change("option.disabled=activeRig==='creature'?", "option.disabled=activeRig==='anatomy'||activeRig==='basic'?option.value!=='breath':activeRig==='creature'?");
 change("if(poseBinding?.geometry!==pi.geometry||activeRig==='ooze'||activeRig==='chain')return null;", "if(poseBinding?.geometry!==pi.geometry||activeRig==='anatomy'||activeRig==='basic'||activeRig==='ooze'||activeRig==='chain')return null;");
 change("poseField('rig').onchange=()=>poseStatus",`poseButton('keepGuide').onclick=orbitRemember;
poseButton('learnGLB').onclick=()=>poseField('learnFile').click();
poseField('learnFile').onchange=()=>{const field=poseField('learnFile');const file=field.files?.[0];field.value='';orbitLoadGLB(file);};
poseButton('forgetGuide').onclick=()=>{
 try{localStorage.removeItem(orbitMemoryKey);poseStatus('Removed local examples.');}catch{poseStatus('Local storage is unavailable.');}
};
poseButton('guideHints').onclick=()=>{
 if(!pi.visible)return;
 resetPoseProject(true,true);rigAnchors=[];anchorPicking=true;
 poseField('rig').value='humanoid';setPosePick('hint');poseStatus('1 / 3. Click the centre of the head.');
};
for(const key of ['engineMode','skinMode','upAxis','skipCatalogue'])poseField(key).onchange=orbitChangeSettings;
poseField('rig').onchange=()=>poseStatus`);
 change("posePick==='joint'||posePick==='limb');","posePick==='joint'||posePick==='limb'||posePick==='hint');");
 change(" if(posePick==='limb'){refitSelectedLimb(hit);return;}",` if(posePick==='hint'){
  rigAnchors.push(hit.clone());
  if(rigAnchors.length<3){poseStatus(rigAnchors.length===1?'2 / 3. Click the chest.':'3 / 3. Click the pelvis.');return;}
  anchorPicking=false;setPosePick('');runRigTask('Using the three landmarks...',()=>startPoseGuide(true,true,true));return;
 }
 if(posePick==='limb'){refitSelectedLimb(hit);return;}`);
 change("  poseStatus('Idle preview playing.'+", "  poseStatus((activeRig==='basic'?'Basic breathing only. Choose anatomy to fit limbs.':'Idle preview playing.')+");
 // Projects made by older builds carry a sparse fingerprint. Preserve their lookup,
 // but save a full byte-stream checksum to distinguish opposite rotations.
 change(" return bytes.length+':'+(hash>>>0).toString(16);",` let dense=2166136261;
 for(let i=0;i<bytes.length;i++)dense=Math.imul(dense^bytes[i],16777619);
 return bytes.length+':'+(hash>>>0).toString(16)+'~'+(dense>>>0).toString(16);`);
 change('if(data.mesh?.signature!==current.signature)throw Error(', "if(data.mesh?.signature!==current.signature&&data.mesh?.signature!==current.signature.split('~')[0])throw Error(");
 change('  settings,parts:serializeOrbitMeshParts()};',`  engine:{...(poseBinding?.engine??orbitBindConfig()),frozen6:poseBinding?.frozen6??undefined,frozen9:poseBinding?.frozen9??undefined,frozen10:poseBinding?.frozen10??undefined,review:[...autoRigReview]},settings,parts:serializeOrbitMeshParts()};`);
 change('  restoreOrbitMeshParts(parts);',`  restoreOrbitMeshParts(parts);
  const savedEngine=data.engine;
  if(savedEngine){
   poseField('engineMode').value=savedEngine.mode==='legacy'?'legacy':savedEngine.revision===2?'adaptive2':savedEngine.revision>=10?'adaptive':savedEngine.revision===9?'adaptive9':savedEngine.revision===8?'adaptive8':savedEngine.revision===7?'adaptive7':savedEngine.revision===6?'adaptive6':savedEngine.revision===5?'adaptive5':savedEngine.revision===4?'adaptive4':'adaptive3';
   const up=validVector(savedEngine.up)&&Math.abs(Math.hypot(...savedEngine.up)-1)<.001?savedEngine.up:[0,0,1];
   orbitFrame={up,mode:savedEngine.mode==='legacy'?'legacy':'adaptive',
    limit:['Continuous base. Treat legs as estimates.','Three supports. Inspect the fourth leg.'].includes(savedEngine.limit)?savedEngine.limit:undefined,pairs:savedEngine.paired===true?orbitPairedGuide(pi.geometry.attributes.position.array):null};
   orbitLastRig={method:['Animal scan','Stance scan','Example fit','Contours','Saved example','Paired limbs','Volume skeleton','Interior bends','Basic idle'].includes(savedEngine.method)?savedEngine.method:'Saved fit',useVolume:savedEngine.volume===true};
   if(Array.isArray(savedEngine.review))for(const i of savedEngine.review.slice(0,poseJoints.length))if(Number.isInteger(i)&&poseJoints[i]?.point)autoRigReview.add(i);
  }else{orbitFrame={up:[0,0,1],mode:'legacy'};orbitLastRig={method:'Saved fit',useVolume:false};}`);
 change(' if(layers){\n  for(const {part,count} of rigSamplePlan(layers.ordered)){',' if(layers){\n  orbitUpdatePartFit(layers);\n  for(const {part,count} of rigSamplePlan(layers.ordered)){');
 change('const include=!part.fit;for(const piece of pieces)piece.fit=include;', 'poseLayers.userFit=true;const include=!part.fit;for(const piece of pieces)piece.fit=include;');
 change(" if(!autoRigReview.size||!angles.some(Boolean))return angles;", " if(!autoRigReview.size||!angles.some(Boolean))return orbitMotionAxis(angles);");
 change(' return gain===1?angles:angles.map(angle=>angle*gain);',' return orbitMotionAxis(gain===1?angles:angles.map(angle=>angle*gain));');
 change('const dx=left&&right?right.x-left.x:0,dy=left&&right?right.y-left.y:0;',`const delta=left&&right?right.clone().sub(left):new N();
  if(orbitFrame?.align)delta.applyQuaternion(orbitFrame.align);
  const dx=delta.x,dy=delta.y;`);
 change(' const axis=new N(-forward.y,forward.x,0);',` const up=orbitFrame?.up?new N(...orbitFrame.up):new N(0,0,1);
     const axis=activeRig==='humanoid'&&poseJoints[6].point&&poseJoints[3].point?
      poseJoints[6].point.clone().sub(poseJoints[3].point):new N().crossVectors(up,forward);`);
 change('const legAxis=radial?new N(-outward.y,outward.x,0).normalize().toArray():axis;', 'const legAxis=radial?new N().crossVectors(new N(...(orbitFrame?.up??[0,0,1])),outward).normalize().toArray():axis;');
 change('   if(Array.isArray(savedEngine.review))',`   orbitRestorePrintFrame(savedEngine);
   if(up[2]<.9999999)orbitFrame.align=pi.quaternion.clone().setFromUnitVectors(new N(...up),new N(0,0,1));
   if(Array.isArray(savedEngine.review))`);
 change(" const [detected,report]=choice==='auto'?detectRig(mesh):[choice==='crouched'?'humanoid':choice,'manual selection'];",` const detectedBase=choice==='auto'?detectRig(mesh):[choice==='crouched'?'humanoid':choice,'manual selection'];
 const [detected,report]=orbitClassify(mesh,choice,...detectedBase,compare);`);
 change("if(poseField('tailHint').value!=='none'&&hasTail){","if(poseField('tailHint').value!=='none'&&(markedTail||hasTail&&orbitTailAllowed()||poseField('tailHint').value==='present')){");
 change('<option value="none">No tail</option>', '<option value="none">No tail</option><option value="present">Include tail</option>');
 change('<input type="checkbox" data-pose="motionGuard" hidden>', '<label><input type="checkbox" data-pose="motionGuard" checked> Protect against stretching</label>');
 change("if(key!=='motionGuard'&&typeof value==='boolean')field.checked=value;", "if(typeof value==='boolean')field.checked=value;");

 change('#panel .poseContent output{text-align:right}',`#panel .poseContent output{text-align:right}
#panel .poseContent .orbitFitOptions{border:1px solid #375363;border-radius:7px;padding:7px 9px;margin:0}
#panel .poseContent .orbitFitOptions summary{cursor:pointer;color:#9ee3d4;font-size:12px}
#panel .poseContent .orbitFitOptions[open]{display:grid;gap:8px}
#panel .poseContent .orbitFitOptions small{font-size:11px;line-height:1.35;color:#b2c4cf}
#panel .poseContent output[data-pose]{font-size:11px;line-height:1.5;white-space:pre-line;text-align:left;overflow-wrap:anywhere;background:#10232d;padding:8px;border-radius:6px;color:#a9e6dc}
#panel .poseContent output[hidden],#panel .poseContent input[hidden]{display:none!important}`);

 change("function validateAutomaticJoints(only=null,groundedBiped=null,scan=null){","function validateAutomaticJoints(only=null,groundedBiped=null,scan=null,audit=false){");
 change("  const counterpart=estimated[opposite.get(jointIndex)];",`  if(audit){
   if(constraint||ground&&joint.point.dot(ground.up)>cap||!inside(joint.point))autoRigReview.add(jointIndex);
   continue;
  }
  const counterpart=estimated[opposite.get(jointIndex)];`);
 change(" if(!only){\n  const limbs=radialRigChains"," if(!only&&!audit){\n  const limbs=radialRigChains");
 change("  if(typeof row.fit==='boolean')part.fit=row.fit;", "  if(typeof row.fit==='boolean'){if(part.fit!==row.fit)layers.userFit=true;part.fit=row.fit;}");
 change("  const dx=(front?.x??0)-(rear?.x??0),dy=(front?.y??-1)-(rear?.y??0);",`  const axis=(front?.clone()??new N(0,-1,0)).sub(rear??new N());
  if(orbitFrame?.align)axis.applyQuaternion(orbitFrame.align);
  const dx=axis.x,dy=axis.y;`);
 change("   idleMatrices[i].scale(softScale.set(1+scale*.32,1+scale*.32,1-scale));",`   if(orbitFrame?.align)idleMatrices[i].multiply(softFrameMatrix.makeRotationFromQuaternion(orbitFrame.align.clone().invert()));
   idleMatrices[i].scale(softScale.set(1+scale*.32,1+scale*.32,1-scale));
   if(orbitFrame?.align)idleMatrices[i].multiply(softFrameMatrix.makeRotationFromQuaternion(orbitFrame.align));`);
 change("let softSquash=0;","const softFrameMatrix=pi.matrixWorld.clone();\nlet softSquash=0;");
 change("  const geometry=pi.geometry,revision=rigJob;\n  function advance(){",`  const geometry=pi.geometry,revision=rigJob,settings=orbitRigSettings();
  const pending=orbitStartAnalysis(mesh.orbitFrame,geometry,revision);
  function advance(){`);
 change("     completePoseGuide(mesh,choice,suggest,compare,ready);",`     const finishScan=()=>{
      if(revision!==rigJob||geometry!==pi.geometry||document.body.dataset.workspace!=='pose'||settings!==orbitRigSettings())return;
      completePoseGuide(mesh,choice,suggest,compare,ready);
     };
     if(pending)pending.then(finishScan).catch(e=>{console.error(e);poseStatus('Scan failed. Try a manual rig type.');});
     else finishScan();`);
 change(" const revision=rigJob;\n const signature=poseJoints",` const revision=rigJob,settings=orbitRigSettings(),workspace=document.body.dataset.workspace;
 const signature=poseJoints`);
 change("return pi.geometry===geometry&&revision===rigJob&&signature===", "return pi.geometry===geometry&&revision===rigJob&&settings===orbitRigSettings()&&workspace===document.body.dataset.workspace&&signature===");
 change(" const model=pi.geometry,token=++rigJob;", " const model=pi.geometry,token=++rigJob,workspace=document.body.dataset.workspace,settings=orbitRigSettings();");
 change("if(token!==rigJob||pi.geometry!==model)return;", "if(token!==rigJob||pi.geometry!==model||workspace!==document.body.dataset.workspace||settings!==orbitRigSettings())return;");
 // Detached arms can be omitted from the contour planner. A paired fit
 // uses those components explicitly, so audit against all visible surfaces.
 change("  return part?.visible&&(!useFit||part.fit);","  return part?.visible&&(audit&&orbitFrame?.pairs||!useFit||part.fit);");
 // Keep the front supports in the manually posed chest frame. The small
 // breathing rotation is inherited only by the upper torso and head.
 change(" const calculate=()=>{\n\n flexAmount.fill(0);",` const planted=seconds!==null&&activeRig==='creature'&&poseBinding.engine?.mode==='adaptive'&&!pilot&&poseIdle?.mode!=='walk'&&!gaitRotations.size;
 const steady=planted?{point:poseJoints[1].point,target:poseJoints[1].target,rotation:pi.quaternion.clone()}:null;
 const calculate=()=>{

 flexAmount.fill(0);`);
 change("  const parent=poseJoints[activePoseParent(i)];\n  const [x,y,z]=j.angle;",`  let parent=poseJoints[activePoseParent(i)];
  const [x,y,z]=j.angle;
  if(steady&&i===1){
   poseEuler.set(x*Math.PI/180,y*Math.PI/180,z*Math.PI/180,'XYZ');
   steady.rotation.setFromEuler(poseEuler);
   if(parent)steady.rotation.premultiply(parent.rotation);
  }
  if(steady&&parent===poseJoints[1]&&(i===3||i===6||i===15||i===16))parent=steady;`);
 change('function walkPreviewLegs(){', 'function walkPreviewLegs(){\n if(orbitFrame?.limit||activeRig===\'anatomy\'||activeRig===\'basic\')return null;');
 change('function activePoseParent(i){', "function activePoseParent(i){\\n if(activeRig==='anatomy')return orbitFrame?.atlas?.nodes?.[i]?.parent??-1;".replace('\\n','\n'));
 change("activeRig=data.profile;poseField('rig').value=activeRig;", "activeRig=data.profile;poseField('rig').value=activeRig==='anatomy'?'auto':activeRig;");
 change("  const parts=Array.isArray(data.parts)?", "  if(data.profile==='anatomy'&&(!data.engine?.print||data.engine.mode!=='adaptive'))throw Error('Missing example metadata.');\n  const parts=Array.isArray(data.parts)?");
 change("for(const i of radialRigChains[activeRig]?[0,1,...radialRigChains[activeRig].flat()]:poseHierarchy)", "for(const i of activeRig==='anatomy'?rigMain():radialRigChains[activeRig]?[0,1,...radialRigChains[activeRig].flat()]:poseHierarchy)");
 return source;
};
