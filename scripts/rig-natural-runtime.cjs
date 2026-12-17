// Bind once to the actual fitted pose. Do not modify a reused atlas or
// carry a previous mesh's sampling tables across a rebind.
function orbitPlan7(){
 if(!orbitHasClip()||poseBinding.engine.revision<7)return null;
 return poseBinding.plan7??=orbitMeasure7(orbitFrame.atlas,poseBinding,poseJoints.map(j=>j.point?.toArray()));
}
function orbitMode7(){
 const mode=poseField('performance7')?.value;
 return ['poised','curious','rest'].includes(mode)?mode:'auto';
}
function orbitNatural7(i,t,amount,fit,clip,strength,feel,mute){
 const plan=orbitPlan7();
 if(orbitLiving8())return (orbitReactive9()?orbitRead9:orbitRead7)(orbitCurrent8(i===0),fit,i,t,amount,strength,mute);
 let track=poseBinding.track7;
 if(!track||i===0){
  const mode=orbitMode7();
  if(!track||mode!==track.mode||clip!==track.clip||feel!==track.feel){
   track=poseBinding.track7=orbitTrack7(fit,plan,clip,mode,feel);
  }
 }
 return orbitRead7(track,fit,i,t,amount,strength,mute);
}
function orbitShow7(){
 const plan=orbitPlan7(),box=poseField('match7');
 box.hidden=!plan;orbitShow8();orbitShow9();
 if(!plan)return;
 const previous=!!poseBinding.compare7,button=poseButton('motionSwap7');
 const {name,description,features}=plan.info;
 poseField('matchName7').textContent=previous?(orbitIs10()?'Adaptive 9':orbitIs9()?'Adaptive 8':orbitIs8()?'Adaptive 7':'Adaptive 6'):name;
 poseField('matchSummary7').textContent=previous?'Playing the previous timing on this rig.':description;
 poseField('matchDetails7').textContent=features.join('  /  ');
 button.textContent=orbitIs10()?(previous?'Return to A10':'Compare A9'):orbitIs9()?(previous?'Return to A9':'Compare A8'):orbitIs8()?(previous?'Return to A8':'Compare A7'):(previous?'Return to A7':'Compare A6');
 button.setAttribute('aria-pressed',String(previous));
 poseField('performance7').disabled=previous;
}
function orbitChange7(swap){
 if(!orbitPlan7())return;
 poseBinding.compare7=swap?!poseBinding.compare7:false;
 lastGuardTime=-Infinity;
 orbitShow7();
 if(poseIdle){applyPoseFrame(poseIdle.seconds,false);poseIdle.last=performance.now();}
 else if(!editingSkeleton&&pi.geometry.attributes.position.count<=motionTriangleLimit()*3)beginPoseIdle();
 orbitSyncClipTime();
 gi=true;
}
