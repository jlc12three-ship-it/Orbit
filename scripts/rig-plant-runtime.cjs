// Called by the live CPU, GPU and glTF pose evaluator, including every
// motion-guard retry. Targets and rotations are in model space.
function orbitSupports6(){
 const fit=orbitFrame.atlas,lower=fit.lower;
 const basis=fit.axes.map(v=>new N(...v).normalize()),up=basis[2];
 const legs=lower.legs.map(({hip,knee,ankle,pole})=>{
  const h=poseJoints[hip].point,k=poseJoints[knee].point,c=poseJoints[ankle].point;
  if(!h||!k||!c)return null;
  const thigh=k.clone().sub(h),shin=c.clone().sub(k);
  const a=thigh.length(),b=shin.length(),axis=c.clone().sub(h).normalize();
  const dir=thigh.clone().addScaledVector(axis,-thigh.dot(axis));
  if(dir.length()<1e-7*(a+b)){
   dir.set(0,0,0);basis.forEach((v,j)=>dir.addScaledVector(v,pole[j]));
  }
  return {h,k,c,a,b,pole:dir.normalize(),thigh:thigh.normalize(),shin:shin.normalize()};
 });
 const span=legs.every(Boolean)?Math.min(...legs.map(l=>l.a+l.b),fit.size[2]*.55):0;
 const forward=fit.key==='saddle'?basis[0].clone().negate():basis[1];
 const lateral=fit.key==='saddle'?basis[1]:basis[0];
 return {legs,span,forward,lateral,up};
}
function orbitFootPlan9(){
 const off=reason=>({mode:'plant',enabled:false,reason,events:[]});
 if(!orbitReactive9())return off('Planted playback.');
 const fit=orbitFrame.atlas;
 if(!fit?.lower)return off('No leg chains fitted.');
 if(poseField('stanceStyle').value==='off'||!(+poseField('stanceAmount').value>0))return off('Weight transfer disabled.');
 if(poseField('foot9').value!=='step')return off('All feet anchored.');
 return poseBinding.footPlan9??=orbitPlanStep9(fit,poseBinding,poseJoints.map(j=>j.point?.toArray()));
}
function orbitPlant6(seconds,amount){
 const lower=orbitFrame?.atlas?.lower;
 if(!lower||!poseBinding||activeRig!=='anatomy'||pilot||gaitRotations.size||poseIdle?.mode==='walk')return;
 // Never overwrite artist-authored rotations. An unposed ground joint
 // counteracts any offset or rotation of the pelvis.
 const ground=poseJoints[lower.ground];
 if(ground?.point){ground.target.copy(ground.point);ground.rotation.identity();}
 poseBinding.plantOffset=null;poseBinding.stepOffset9=null;
 const frozen=seconds===null?poseBinding.frozen6:null;
 if(!frozen&&seconds===null)return;
 const touched=i=>poseJoints[i]?.angle?.some(v=>Math.abs(v)>1e-7);
 if(touched(0)||lower.legs.some(l=>[l.hip,l.knee,l.ankle,l.foot,l.toe,l.heel].some(touched)))return;
 const rig=poseBinding.supports6??=orbitSupports6();
 if(!rig.span)return;
 const {up,lateral,forward,span,legs}=rig;
 let delta,legIndex=-1,travel=null,angle=0,reserve=0;
 const H=orbitFrame.atlas.size[2];
 if(frozen){
  delta=new N(...frozen);
  const stored=poseBinding.frozen9;
  // A positive index denotes whole-paw translation. A negative index
  // encodes a toe roll with a fixed heel, ankle and foot.
  if(poseBinding.engine.revision>=9&&Array.isArray(stored)&&stored.length===4&&stored.every(Number.isFinite)&&Number.isInteger(stored[0])){
   const [k,x,y,z]=stored;
   if(k>=0&&k<legs.length&&Math.hypot(x,y,z)<=H*.04){
    legIndex=k;travel=new N(x,y,z);
   }else if(k<0&&k>=-legs.length&&x>0&&x<=.133){
    legIndex=-1-k;angle=x;
   }
  }
 }
 else{
  const force=Math.min(1.25,+poseField('stanceAmount').value/100);
  const plan=orbitPlan7();
  const move=orbitLiving8()?orbitTransfer8(orbitCurrent8(false),seconds,poseField('stanceStyle').value,amount/.32*force*motionGuardScales[0]):
   plan&&(poseBinding.engine.revision>=8||!poseBinding.compare7)?
   orbitTransfer7(plan,seconds,poseField('stanceStyle').value,poseField('motionClip').value,orbitMode7(),amount/.32*force*motionGuardScales[0]):
   orbitTransfer6(seconds,poseField('stanceStyle').value,poseField('motionClip').value,amount/.32*force*motionGuardScales[0]);
  const active=poseBinding.engine.revision>=9&&orbitReactive9()&&poseField('stanceStyle').value!=='off';
  if(!move&&!active)return;
  delta=move?lateral.clone().multiplyScalar(move[0]).addScaledVector(forward,move[1]).addScaledVector(up,move[2]).multiplyScalar(span*lower.scale):new N();
  if(active){
   const gain=Math.max(0,Math.min(1,amount/.32*force*motionGuardScales[0]));
   const info=orbitFootPlan9(),step=orbitSampleStep9(info,seconds,gain);
   const natural=typeof orbitActive10==='function'&&orbitActive10();
   const cue=orbitInteraction9(seconds,natural?.045:.165)||{};
   // A mirrored atlas can reverse the physical heading of the body.
   const basis=poseBinding.react9?.basis;
   const right=basis?(rig.right9??=new N(...basis.side)):lateral;
   const facing=basis?(rig.facing9??=new N(...basis.forward)):forward;
   const x=Math.max(-1,Math.min(1,+cue.x||0)),look=Math.max(0,Math.min(1,+cue.look||0));
   const flinch=Math.max(0,Math.min(1,+cue.shock||0));
   const load=(legs.length===2?.009:.007)*gain*span*lower.scale;
   if(natural){
    // The score is known in advance. Let the hips begin settling before a
    // scheduled change of direction. Pointer input remains strictly causal.
    const style=poseField('stanceStyle').value,track=orbitCurrent8(false);
    const level=amount/.32*force*motionGuardScales[0];
    const lead=orbitTransfer8(track,seconds+.37,style,level)||[0,0,0];
    const u=(seconds%24+24)%24;
    const gate=Math.sin(Math.min(1,u,24-u)*Math.PI/2)**4;
    const base=move||[0,0,0];
    delta.addScaledVector(lateral,(lead[0]-base[0])*.24*gate*span*lower.scale)
     .addScaledVector(forward,(lead[1]-base[1])*.24*gate*span*lower.scale)
     .addScaledVector(up,(lead[2]-base[2])*.70*gate*span*lower.scale);
    // x already includes the target envelope. Spread the load across the
    // first half-second of the response to absorb a sudden startle.
    const mid=orbitInteraction9(seconds,.245),late=orbitInteraction9(seconds,.445);
    const a=.25*(x+2*mid.x+late.x);
    const b=.25*(flinch+2*mid.shock+late.shock);
    const recovery=.25*(cue.release+2*mid.release+late.release);
    delta.addScaledVector(right,a*load*.92).addScaledVector(facing,load*(-.57*b+.092*recovery))
     .addScaledVector(up,-load*(.62*b+.082*recovery));
    orbitBalance10(rig,delta,seconds,info,gain,lower.scale);
    reserve=H*.00135*gain;
   }else{
    // A small load shift follows the look, then a brief crouch and recoil.
    delta.addScaledVector(right,x*look*load).addScaledVector(facing,-flinch*load*.73).addScaledVector(up,-flinch*load*.88);
    if(info.mode==='balance'){
     reserve=H*.0002*gain;
     // Plinths, ambiguous paws and two-legged rigs can transfer weight
     // without lifting either support. Zero velocity at the joins.
     const u=seconds*Math.PI/12;
     delta.addScaledVector(lateral,load*.94*Math.sin(2*u)*(1-Math.cos(u))*.5);
    }
   }
   if(step){
    legIndex=step.leg;
    // Anticipate unloading while all the feet are still planted.
    if(!natural)delta.addScaledVector(lateral,step.side*span*.012).addScaledVector(forward,step.forward*span*.006).addScaledVector(up,-step.brace*span*.0023);
    const arc=natural?orbitArc10(info,seconds,gain):0;
    if(step.mode==='toe')angle=natural?arc:step.angle;
    else travel=forward.clone().multiplyScalar(step.travel*H).addScaledVector(up,(natural?arc:step.rise)*H);
   }
   if(!move&&!travel&&!angle&&delta.lengthSq()<1e-24*H*H)return;
  }
 }
 // Recompute the two-bone IK against the moved ankle. If a hand-tuned
 // joint is near its reach limit, shorten the arc before giving up the step.
 let result;
 if(travel&&travel.lengthSq()>0){
  const changed=legs.slice();
  let lo=0,hi=1;
  for(let trial=0;trial<12;trial++){
   const f=trial?(lo+hi)*.5:1;
   changed[legIndex]={...legs[legIndex],c:legs[legIndex].c.clone().addScaledVector(travel,f)};
   const test=orbitSolveSupport6(changed,up,delta,reserve);
   if(test){result=test;lo=f;if(!trial)break;}
   else hi=f;
  }
  if(!result)travel=null;else travel.multiplyScalar(lo);
 }
 if(!result)result=orbitSolveSupport6(legs,up,delta,reserve);
 if(!result)return;
 const {offset,solved}=result;
 poseBinding.plantOffset=offset.toArray();
 for(let i=0;i<lower.start;i++)poseJoints[i].target.add(offset);
 lower.legs.forEach((leg,i)=>{
  const {hip,knee,ankle,foot,toe,heel}=leg,q=solved[i],ref=legs[i];
  poseJoints[hip].target.copy(q.hip);
  poseJoints[hip].rotation.setFromUnitVectors(ref.thigh,q.thigh);
  poseJoints[knee].target.copy(q.knee);
  poseJoints[knee].rotation.setFromUnitVectors(ref.shin,q.shin);
  for(const index of [ankle,foot,toe,heel]){
   const j=poseJoints[index];if(!j?.point)continue;
   j.target.copy(j.point);j.rotation.identity();
   if(i===legIndex&&travel)j.target.add(travel);
  }
  if(i===legIndex&&travel)poseBinding.stepOffset9=[i,...travel.toArray()];
  if(i===legIndex&&angle>0&&toe>=0){
   const pivot=poseJoints[foot].point,digit=poseJoints[toe];
   const axis=forward.clone().cross(up).normalize();
   digit.rotation.setFromAxisAngle(axis,angle);
   digit.target.copy(digit.point).sub(pivot).applyQuaternion(digit.rotation).add(pivot);
   poseBinding.stepOffset9=[-1-i,angle,0,0];
  }
 });
}
function orbitStanceControls6(){
 const isNew=orbitHasClip()&&poseBinding.engine.revision>=6;
 const lower=isNew?orbitFrame.atlas.lower:null;
 poseField('stanceBox').hidden=!isNew;
 if(!isNew)return;
 poseField('stanceTools').hidden=!lower;
 poseField('stanceInfo').textContent=lower?lower.kind+'  /  '+lower.legs.length+' feet planted'+(lower.floor>.01?' on base':''):'No clear leg fit. Using upper-body motion.';
 if(!lower){poseField('stanceValue').textContent='';return;}
 if(poseBinding.engine.revision>=9&&orbitReactive9()&&poseField('foot9').value==='step'){
  const p=orbitFootPlan9();
  poseField('stanceInfo').textContent=lower.kind+' / '+lower.legs.length+' feet. '+(p.mode==='step'?'One moving paw.':p.mode==='toe'?'Heels planted.':'Feet planted.');
 }
 const off=poseField('stanceStyle').value==='off';
 poseField('stanceValue').textContent=off?'Off':poseField('stanceAmount').value+'%';
 poseField('stanceAmount').disabled=off;
 const b=poseButton('stanceGuide');
 b.setAttribute('aria-pressed',String(!!poseBinding.showLegs));
 b.textContent=poseBinding.showLegs?'Hide leg guides':'Show leg guides';
}
function orbitStanceUpdate6(){
 if(!orbitHasClip())return;
 orbitStanceControls6();
 if(poseBinding.engine.revision>=9&&orbitReactive9())orbitShow9();
 lastGuardTime=-Infinity;
 if(poseIdle)applyPoseFrame(poseIdle.seconds,false);
 gi=true;
}
