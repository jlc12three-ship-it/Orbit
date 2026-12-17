// Browser control state lives on the binding. A fresh rig must never inherit
// the previous mesh's near-surface pairs, projected axes or live events.
function orbitIs9(){return orbitHasClip()&&poseBinding.engine.revision>=9;}
function orbitReactive9(){return orbitIs9()&&orbitDuration8()===24&&(orbitIs10()||!poseBinding.compare7);}
function orbitMode9(){
 const key=poseField('react9').value;
 return ['demo','recorded','off'].includes(key)?key:'live';
}
function orbitState9(){
 if(poseBinding.react9)return poseBinding.react9;
 const fit=orbitFrame.atlas,plan=orbitPlan7();
 const clearance=orbitClearance9(fit,poseBinding,poseJoints.map(j=>j.point?.toArray()));
 return poseBinding.react9={basis:orbitBasis9(fit,plan),clearance,events:[],demo:orbitDemo9(),record:false,baking:false};
}
function orbitSource9(){
 const s=orbitState9(),mode=orbitMode9();
 if(mode==='demo')return s.demo;
 if(mode==='recorded'){
  const text=poseField('tape9').value;
  if(text!==s.saved){s.tape=orbitTape9(text);s.saved=text;}
  return s.tape||[];
 }
 if(mode==='off'||s.baking)return [];
 return s.events;
}
function orbitInteraction9(seconds,delay=0){
 if(!orbitReactive9())return orbitSample9(null,0);
 const s=orbitState9();
 const loop=orbitMode9()!=='live'||s.record;
 if(orbitActive10())return orbitSample10(orbitSource9(),seconds,delay,loop,s.tempo10??=orbitTempo10(orbitPlan7()));
 return orbitSample9(orbitSource9(),seconds,delay,loop);
}
function orbitRead9(track,fit,i,t,amount,strength,mute){
 const raw=orbitRead7(track,fit,i,t,amount,strength,mute);
 if(!i||!fit.nodes[i]||!Number.isFinite(t)||!(amount>0))return raw;
 const n=fit.nodes[i],label=n.label;
 if(!n.spin?.some(Boolean)||n.trim)return raw;
 const s=orbitState9(),group=track.groups[i];
 const lag=group==='Ears'?.016:/Wolf head|Head B/.test(label)?.31:/Neck/.test(label)?.145:
   group==='Head'?.043:group==='Tail'?.23+Math.min(.48,.07*track.plan.roles[i].order):group==='Wings'?.19:.17;
 const input=orbitInteraction9(t,lag);
 const detail=mute?.split(',').includes(group)?0:Math.max(0,Math.min(1.24,strength/.8));
 const v=orbitReactAngles9(fit,track.plan,s.basis,poseBinding.limits8,i,raw,input,amount,detail);
 return poseField('avoid9').value==='off'?v:orbitAvoid9(s.clearance,i,v,fit);
}
function orbitStopRecord9(play){
 const s=poseBinding?.react9;
 if(!s?.record)return;
 s.record=false;
 poseField('tape9').value=JSON.stringify(s.events.map(e=>[e.time,e.x,e.y,e.shock]));
 s.events=[];
 if(play){
  poseField('react9').value='recorded';
  if(poseIdle){poseIdle.seconds=0;poseIdle.last=performance.now();poseIdle.paused=false;}
 }
}
function orbitRecord9(){
 if(!orbitReactive9())return;
 const s=orbitState9();
 if(s.record)orbitStopRecord9(true);
 else{
  if(!poseIdle)beginPoseIdle();
  if(poseIdle?.mode!=='idle')return;
  poseField('react9').value='live';
  poseIdle.seconds=0;poseIdle.last=performance.now();poseIdle.paused=false;
  s.events=[];s.record=true;
  poseField('tape9').value='[]';
 }
 orbitChange7(false);
}
function orbitPush9(x,y,shock){
 if(!orbitReactive9()||!poseIdle||poseIdle.mode!=='idle'||poseIdle.paused||orbitMode9()!=='live')return;
 const s=orbitState9(),a=s.events,time=Math.round(poseIdle.seconds*1000)/1000;
 if(s.baking||s.record&&time>=24||!Number.isFinite(x+y+time))return;
 if(a.length&&time<a[a.length-1].time)a.splice(a.findIndex(e=>e.time>time));
 if(!s.record)while(a.length&&a[0].time<time-4)a.shift();
 const last=a[a.length-1];
 if(last&&time-last.time<(shock?.38:.056)&&last.shock===shock)return;
 if(a.length>=895)return;
 a.push({time,x:+x.toFixed(4),y:+y.toFixed(4),shock});
 if(s.record)poseField('tape9').value=JSON.stringify(a.map(e=>[e.time,e.x,e.y,e.shock]));
}
function orbitStartle9(){
 if(!orbitReactive9())return;
 if(!poseIdle)beginPoseIdle();
 if(poseIdle?.mode!=='idle')return;
 if(orbitMode9()!=='live'){poseField('react9').value='live';orbitState9().events=[];}
 poseIdle.paused=false;poseIdle.last=performance.now();
 orbitPush9(0,0,1);
 orbitShow9();orbitSyncClipTime();
}
function orbitPointer9(event,kind){
 if(!orbitReactive9()||!poseIdle||poseIdle.mode!=='idle'||poseIdle.paused||orbitMode9()!=='live'||
    editingSkeleton||pilot||posePick||event.isPrimary===false||document.body.dataset.workspace!=='pose')return;
 const s=orbitState9(),p=[event.clientX,event.clientY];
 if(kind==='down'){
  s.down=event.button===0?[...p,event.pointerId,performance.now()]:null;return;
 }
 if(kind==='cancel'){s.down=null;return;}
 if(kind==='up'){
  const d=s.down;s.down=null;
  if(!d||d[2]!==event.pointerId||Math.hypot(d[0]-p[0],d[1]-p[1])>7||performance.now()-d[3]>600)return;
  orbitPush9(0,0,1);
  return;
 }
 if(event.buttons||event.pointerType==='touch')return;
 const target=poseJoints[orbitPlan7().head]?.point||poseJoints[orbitPlan7().torso]?.point||poseJoints[0].point;
 if(!target)return;
 const r=Dn.domElement.getBoundingClientRect();
 const project=v=>{
  const w=pi.localToWorld(v).project(mi);
  return [r.left+(w.x+1)*r.width/2,r.top+(1-w.y)*r.height/2];
 };
 const origin=project(target.clone());
 const vector=axis=>project(target.clone().addScaledVector(new N(...axis),orbitFrame.atlas.size[2]*.18)).map((v,k)=>v-origin[k]);
 const size=Math.max(48,.34*Math.min(r.width,r.height));
 const xy=orbitProject9(p[0]-origin[0],p[1]-origin[1],vector(s.basis.side),vector(s.basis.up),size);
 orbitPush9(xy[0],xy[1],0);
}
function orbitTick9(previous){
 if(!orbitReactive9()||!poseIdle||poseIdle.mode!=='idle')return;
 const s=orbitState9();
 if(s.record&&poseIdle.seconds>=24){
  orbitStopRecord9(true);orbitShow9();return;
 }
 if(orbitMode9()==='live'&&!s.record&&poseField('flow9').value==='on'&&
  Math.floor(previous/24)<Math.floor(poseIdle.seconds/24)){
  // Every track starts from an identical rest pose. Only the schedule
  // advances. The input history is continuous across the 24 second seam.
  poseField('seed8').value=String(1+orbitCurrent8().score.seed%9999);
  orbitShow8();
 }
}
function orbitShow9(){
 const panel=poseField('reactBox9');
 panel.hidden=!orbitIs9()||orbitDuration8()!==24;
 if(panel.hidden)return;
 const active=orbitReactive9(),s=orbitState9(),mode=orbitMode9(),hasTape=!!orbitTape9(poseField('tape9').value).length;
 poseField('breathBox10').hidden=!orbitIs10();
 poseField('breath10').disabled=!orbitActive10()||s.record;
 if(orbitIs10()){
  const plan=orbitTissuePlan10();
  poseField('breathInfo10').textContent=poseBinding.compare7?'Comparing A9':!plan.slots.length?'Fixed contacts':poseField('breath10').value==='off'?'Base motion':plan.count+' breaths / 24 s';
 }
 const field=poseField('react9'),rec=poseButton('record9');
 const option=field.querySelector?.('option[value="recorded"]');
 if(option)option.disabled=!hasTape;
 if(mode==='recorded'&&!hasTape&&!s.record)field.value='live';
 field.disabled=!active||s.record;
 poseButton('startle9').disabled=!active;
 rec.setAttribute?.('aria-pressed',String(s.record));rec.disabled=!active;rec.textContent=s.record?'Stop & play':'Record 24 s';
 poseField('flow9').disabled=!active||s.record||mode!=='live';
 poseField('foot9').disabled=!active||!orbitFrame.atlas.lower||s.record;
 poseField('avoid9').disabled=!active||s.record;
 poseField('sequence8').disabled=!active||s.record;
 poseButton('motionSwap7').disabled=s.record;
 poseButton('shuffle8').disabled=!active||s.record;
 for(const k of ['cueLeft8','cueRight8','cueSettle8'])poseButton(k).disabled=s.record;
 poseButton('clearCues8').disabled=s.record||!orbitCues8(poseField('cue8').value).length;
 poseField('events8').inert=s.record;
 poseField('clipTime').disabled=s.record||!poseIdle;
 const status=poseField('footNote9');
 if(!active)status.textContent='Original A8 motion with planted supports.';
 else if(!orbitFrame.atlas.lower)status.textContent='Fixed base. Reactions use the upper rig.';
 else if(poseField('foot9').value==='step'){
  const f=orbitFootPlan9();
  status.textContent=f?.reason||'Support check in progress';
 }else status.textContent=orbitFrame.atlas.lower.legs.length+' planted feet. Choose Footwork for a support check.';
 const hint=poseField('avoid9');
 hint.title='Nearby surfaces sampled on '+s.clearance.info.protected+' moving controls. This limits bends and cannot prevent all intersections.';
 orbitClock9();
}
function orbitClock9(){
 if(!orbitIs9()||orbitDuration8()!==24)return;
 const s=orbitState9(),mode=orbitMode9(),t=poseIdle?.seconds||0;
 const q=orbitInteraction9(t);
 const dot=poseField('gaze9');
 if(dot.style){
  dot.style.left=(50+41*q.x)+'%';dot.style.top=(50-39*q.y)+'%';
  dot.style.background=q.shock>.1?'#ffc083':'#67e2cb';
  dot.style.transform='translate(-50%,-50%) scale('+(1+q.shock)+')';
 }
 const field=poseField('status9');
 const prefix=s.record?'Recording '+Math.ceil(24-t)+' s / ':'';
 const message=prefix+(!orbitReactive9()?'Comparing Adaptive 8':q.shock>.06?'Startle':q.release>.12?'Recovering':
  q.look>.025?'Following target':mode==='off'?'Idle only':mode==='demo'?'Scripted reactions':mode==='recorded'?'Playing your take':
  poseIdle?.paused?'Resume for live input':'Move to lead / tap to startle');
 if(field.textContent!==message)field.textContent=message;
 if(s.record)poseField('clipTime').disabled=true;
}
function orbitChange9(){
 if(!orbitIs9())return;
 const s=orbitState9();
 if(!s.record)s.events=[];
 orbitChange7(false);
}
function orbitAttach9(){
 poseButton('record9').onclick=orbitRecord9;
 poseButton('startle9').onclick=orbitStartle9;
 for(const k of ['react9','foot9','avoid9','flow9','breath10'])poseField(k).onchange=orbitChange9;
 const canvas=Dn.domElement;
 for(const kind of ['move','down','up','cancel'])canvas?.addEventListener?.('pointer'+kind,e=>orbitPointer9(e,kind),true);
}
