// Runtime helpers, inserted in the viewer closure. Keep exported playback
// on the same CPU bone evaluation path used by live preview and Freeze Frame.
function orbitHasClip(){
 return activeRig==='anatomy'&&!!orbitFrame?.atlas&&poseBinding?.engine?.revision>=4;
}
function orbitSyncClipTime(){
 const play=poseIdle?.mode==='idle'&&orbitHasClip();
 const duration=orbitDuration8(),time=play?poseIdle.seconds%duration:0;
 const slider=poseField('clipTime'),button=poseButton('clipPause');
 slider.max=String(duration);slider.value=String(time);
 slider.disabled=!play;button.disabled=!play;
 button.textContent=play&&poseIdle.paused?'Resume':'Pause';
 poseField('clipClock').textContent=time.toFixed(2)+' / '+duration+' s';orbitClock8(time);orbitClock9();
}
function orbitSeekClip(seconds){
 if(!orbitHasClip()||poseIdle?.mode!=='idle')return;
 if(poseBinding?.react9?.record)return;
 poseIdle.paused=true;
 if(poseBinding.react9)poseBinding.react9.events=[];
 poseIdle.seconds=Math.min(orbitDuration8()-.00001,Math.max(0,Number(seconds)||0));
 poseIdle.last=performance.now();
 applyPoseFrame(poseIdle.seconds,false);orbitSyncClipTime();gi=true;
}
function orbitPauseClip(){
 if(!orbitHasClip()||poseIdle?.mode!=='idle')return;
 poseIdle.paused=!poseIdle.paused;poseIdle.last=performance.now();orbitSyncClipTime();
}
function orbitClipPaint11(){
 const g=pi.geometry;
 if(g!==paintGeo90)return;
 // The live colour buffer can show an uncommitted effect. Restore the same
 // composite used for static paint export, without committing a preview.
 if(preview99||effectPending99)cancelPreview99();
 if(stroke90!==null)throw Error('Finish the paint stroke before exporting.');
 // Opening Paint, undoing the last stroke or hiding all painted layers
 // can leave colour attributes on the mesh. Keep the original clip in
 // those cases, including its material and compact unpainted file size.
 const painted=layers93.some(layer=>{
  if(!layer.visible||!layer.opacity)return false;
  for(let i=3;i<layer.a.length;i+=4)if(layer.a[i]>0)return true;
  return false;
 });
 if(!painted)return;
 const colors=g.getAttribute('color'),finish=g.getAttribute('paintFinish95');
 if(colors?.itemSize!==3||finish?.itemSize!==3)throw Error('Missing paint buffers. Reapply the layer and try again.');
 return {colors:colors.array,finish:finish.array,opacity:Number(Qt('opacity54').value)};
}
function orbitCaptureClip(){
 if(!orbitHasClip()||editingSkeleton||skeletonDirty||pilot||gaitRotations.size)
  throw Error('Bind a fitted anatomy first.');
 if(pi.geometry.attributes.position.count>motionTriangleLimit()*3)throw Error('Mesh exceeds the motion preview limit.');
 const {rest,normals,owners,weights}=poseBinding;
 const joints=orbitFrame.atlas.nodes.map(({label,parent},i)=>({label,parent,point:poseJoints[i].point.toArray()}));
 const key=poseField('motionClip').value;
 const title=({life:'Living idle',look:'Look around',stretch:'Stretch',calm:'Quiet breathing',alert:'Startle'})[key]||'Living idle';
 const name=poseBinding.engine.revision>=8||poseBinding.engine.revision===7&&!poseBinding.compare7?
  title+(orbitReactive9()?' / '+({demo:'Reactions',live:'Idle',off:'Idle',recorded:'Recorded'})[orbitMode9()]:'')+(orbitLiving8()?' #'+orbitCurrent8().score.seed:'')+' | '+orbitPlan7().info.name+' | '+({auto:'Matched',rest:'At ease',curious:'Curious',poised:'Watchful'})[orbitMode7()]:title;
 const speed=Number(poseField('speed').value)||1;
 const frames=[];
 if(poseBinding.react9?.record)throw Error('Stop recording before exporting this take.');
 const paint=orbitClipPaint11();
 const preview=poseIdle,frozen=poseBinding.frozen6,frozen9=poseBinding.frozen9,frozen10=poseBinding.frozen10;
 const reactive=orbitReactive9()?orbitState9():null;
 if(reactive)reactive.baking=true;
 const prevScales=motionGuardScales.slice(),prevTargets=motionGuardTargets.slice();
 const prevOwner=guardOwner,prevTime=lastGuardTime;
 try{
  if(!preview)beginPoseIdle();
  poseIdle={...poseIdle,seconds:0,mode:'idle'};
  for(let i=0;i<=24*orbitDuration8();i++){
   poseIdle.seconds=i/24;
   // Force deterministic guard sampling when baking faster than wall time.
   if(i%4===0)lastGuardTime=-Infinity;
   applyPoseFrame(poseIdle.seconds,false);
   frames.push(joints.map((_,k)=>idleMatrices[k].toArray()));
  }
 }finally{
  if(reactive)reactive.baking=false;
  if(preview){
   poseIdle=preview;
   for(let j=0;j<prevScales.length;j++){
    motionGuardScales[j]=prevScales[j];motionGuardTargets[j]=prevTargets[j];
   }
   guardOwner=prevOwner;lastGuardTime=prevTime;
   applyPoseFrame(preview.seconds,false);
  }else{stopPoseIdle();if(frozen||frozen10){poseBinding.frozen10=frozen10;poseBinding.frozen6=frozen;poseBinding.frozen9=frozen9;applyPoseFrame();}}
 }
 const credit=loadedRigMesh?.name==='long-neck-dino.stl'?'Long-neck dino by Levi / Cyberlevi. https://github.com/Cyberlevi/levi-3d-printables/blob/bea0f52e578a0cf83a147f478996167bfac2ec61/models/long-neck-dino-keyring/files/single-colour.stl | Skin, skeleton and motion added by Orbit. CC BY-NC-SA 4.0 https://creativecommons.org/licenses/by-nc-sa/4.0/':orbitFrame.atlas.key==='reach'?'Armadillo scan, Stanford University Computer Graphics Laboratory. Noncommercial research only.':
  ['folded','young'].includes(orbitFrame.atlas.key)?'DragonWars by William Ivy. https://github.com/wivy1/DragonWars | Skin, skeleton and motion added by Orbit. CC BY-NC-SA 4.0 https://creativecommons.org/licenses/by-nc-sa/4.0/':'';
 try{return orbitWriteAnimationGLB({rest,normals,owners,weights,joints,frames,rate:24*speed,name,up:orbitFrame.up,scale:.001,credit,paint});}
 finally{if(preview)preview.last=performance.now();}
}
function orbitDownloadClip(){
 try{
  const bytes=orbitCaptureClip();
  const a=document.createElement('a'),url=URL.createObjectURL(new Blob([bytes],{type:'model/gltf-binary'}));
  a.href=url;a.download=(loadedRigMesh?.name||'Orbit').replace(/\.(stl|obj)$/i,'')+'-'+poseField('motionClip').value+'.glb';
  a.click();setTimeout(()=>URL.revokeObjectURL(url),15000);
  poseStatus('Exported '+a.download+'. Mesh, skeleton, animation and any applied paint. Source units treated as mm.');
 }catch(err){poseStatus('Export failed. '+err.message);}
}

// Read the controls once per sample, shared by all joint slots. Keep the
// bypass local to the live binding. A saved rig retains the slider setting.
function orbitSampleDetail(i,t,amount){
 const fit=orbitFrame.atlas;
 if(!i||!poseBinding.detailParams){
  const v=Number(poseField('followThrough').value);
  poseBinding.detailParams=[
   poseField('motionClip').value,poseBinding.bypassDetail?0:Number.isFinite(v)?v/100:.8,
   poseField('response').value,String(poseField('mutedGroups').value)
  ];
 }
 if(poseBinding.engine.revision>=8||poseBinding.engine.revision===7&&!poseBinding.compare7)return orbitNatural7(i,t,amount,fit,...poseBinding.detailParams);
 return orbitDetailAngles(i,t,amount,fit,...poseBinding.detailParams);
}
function orbitDetailControls(){
 const field=poseField('detailBox');
 const show=orbitHasClip()&&poseBinding.engine.revision>=5;
 const clip=poseField('motionClip');
 const alertOption=clip.querySelector('option[value="alert"]');
 if(alertOption)alertOption.hidden=alertOption.disabled=!show;
 if(!show&&orbitHasClip()&&clip.value==='alert')clip.value='life';
 field.hidden=!show;
 if(!show)return;
 const fit=orbitFrame.atlas;
 const muted=String(poseField('mutedGroups').value).split(',');
 const bypass=!!poseBinding.bypassDetail;
 poseField('followValue').textContent=bypass?'Off':poseField('followThrough').value+'%';
 const button=poseButton('detailSwap');
 button.textContent=bypass?'Restore':'Bypass';
 button.setAttribute('aria-pressed',String(bypass));
 const panel=poseField('groupList');
 const groups=[...new Set(fit.nodes.map(orbitDetailGroup).filter(Boolean))];
 if(panel.dataset.keys!==groups.join(',')){
  panel.dataset.keys=groups.join(',');panel.replaceChildren();
  for(const label of groups){
   const chip=document.createElement('button');chip.type='button';chip.textContent=label;
   chip.dataset.region=label;
   chip.onclick=()=>{
    const disabled=new Set(String(poseField('mutedGroups').value).split(',').filter(Boolean));
    if(disabled.has(label))disabled.delete(label);else disabled.add(label);
    poseField('mutedGroups').value=[...disabled].join(',');
    poseBinding.bypassDetail=false;
    orbitDetailRefresh();
   };
   panel.append(chip);
  }
 }
 for(const chip of panel.children){
  const enabled=!muted.includes(chip.dataset.region);
  chip.style.cssText='min-height:24px;flex:1 0 auto;border-radius:5px;font-weight:550;padding:3px 7px;background:'+(enabled?'#254b50':'#212e38')+'!important;color:'+(enabled?'#baf8ec':'#a1a8b3')+'!important;text-decoration:'+(enabled?'none':'line-through');
  chip.setAttribute('aria-pressed',String(enabled));chip.title=(enabled?'Mute ':'Enable ')+chip.dataset.region.toLowerCase()+' follow-through';
 }
}
function orbitDetailRefresh(){
 if(!orbitHasClip())return;
 orbitDetailControls();poseBinding.detailParams=null;
 if(poseIdle){applyPoseFrame(poseIdle.seconds,false);poseIdle.last=performance.now();gi=true;}
}

