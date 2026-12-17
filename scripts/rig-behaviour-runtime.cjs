function orbitIs8(){return orbitHasClip()&&poseBinding.engine.revision>=8;}
function orbitDuration8(){return orbitIs8()&&poseField('sequence8').value!=='single'?24:8;}
function orbitLiving8(){return orbitDuration8()===24&&(orbitIs9()||!poseBinding.compare7);}
function orbitCurrent8(check=true){
 let track=poseBinding.track8;
 if(!check&&track)return track;
 const mode=orbitMode7(),clip=poseField('motionClip').value,feel=poseField('response').value;
 const seed=poseField('seed8').value,cues=poseField('cue8').value;
 const id=[mode,clip,feel,seed,cues].join('|');
 if(!track||track.id!==id){
  const plan=orbitPlan7(),fit=orbitFrame.atlas;
  const limits=poseBinding.limits8??=orbitLimits8(fit,poseBinding,poseJoints.map(j=>j.point?.toArray()));
  const score=orbitSchedule8(plan,seed,clip,mode,cues);
  track=poseBinding.track8=orbitTrack8(fit,plan,score,feel,limits);
  track.id=id;
 }
 return track;
}
function orbitShow8(){
 const panel=poseField('program8');
 panel.hidden=!orbitIs8();
 poseButton('motionSwap7').disabled=!panel.hidden&&orbitDuration8()===8;
 if(panel.hidden){poseField('events8')._behaviour=poseField('events8')._selectedTrack=null;return;}
 const on=orbitLiving8()&&!poseBinding.compare7;
 poseField('edit8').hidden=!on;poseButton('shuffle8').disabled=!on;
 poseField('sequence8').disabled=!!poseBinding.compare7;
 if(!on)return;
 const list=poseField('events8');
 if(typeof list.replaceChildren!=='function')return;
 const track=orbitCurrent8();
 if(list._behaviour===track)return;
 list._behaviour=track;
 list.replaceChildren();
 const cues=orbitCues8(poseField('cue8').value);
 poseButton('clearCues8').disabled=!cues.length;
 poseButton('clearCues8').textContent=cues.length?'Clear cues ('+cues.length+'/6)':'No manual cues';
 for(const e of track.score.events){
  const b=document.createElement('button');
  b.type='button';b.title=e.label+' / '+e.time+' s';
  b.setAttribute('aria-label',b.title);
  b.textContent=(e.manual?'+':'')+e.time.toFixed(1);
  b.style.cssText='min-height:24px;padding:2px;flex:1 0 13%;font-size:11px;color:'+(e.manual?'#94fbd7':'#dee9ff');
  b.onclick=()=>{if(!poseIdle)beginPoseIdle();orbitSeekClip(e.time);};
  list.append(b);
 }
}
function orbitClock8(time){
 if(!orbitLiving8())return;
 const list=poseField('events8');
 if(typeof list.replaceChildren!=='function')return;
 const tr=orbitCurrent8();
 if(tr!==list._behaviour)orbitShow8();
 const {events,seed}=tr.score;
 let best=Infinity,idx=-1;
 for(let i=0;i<events.length;i++){
  const e=events[i],d=Math.abs(time-e.time)*(e.manual?.54:1);
  if(d<best){idx=i;best=d;}
 }
 if(best>1.49)idx=-1;
 const e=events[idx],a=poseField('clock8');
 const message='Take '+seed+' / '+(e?(e.manual?'Cue - ':'')+e.label:'Breathing');
 if(a.textContent!==message)a.textContent=message;
 if(list._highlight!==idx||list._selectedTrack!==tr){
  list._highlight=idx;list._selectedTrack=tr;
  Array.from(list.children).forEach((b,i)=>b.style.setProperty('background',idx===i?'#287968':'#303952','important'));
 }
}
function orbitEdit8(key){
 if(!orbitLiving8()||poseBinding.compare7||poseBinding.react9?.record)return;
 const field=poseField('cue8'),seed=poseField('seed8'),pause=poseIdle?.paused;
 let preview=null;
 if(key==='shuffle')seed.value=String(1+orbitCurrent8().score.seed%9999);
 else if(key==='clear')field.value='[]';
 else{
  // Reserve the seam for the unposed bind. If close to the loop boundary
  // start on the following pass, without cancelling an existing earlier cue.
  const t=(poseIdle?.seconds||0)%24,at=t>20.65?0:+t.toFixed(2);
  const cues=orbitCues8(field.value).filter(([x])=>Math.abs(x-at)>2.72);
  cues.push([at,key]);field.value=JSON.stringify(cues.slice(-6));
  preview=(at+1.22)%24;
  if(t>20.65)poseStatus('The cue starts on the next loop.');
 }
 orbitChange7(false);
 if(pause&&preview!==null)orbitSeekClip(preview);
}
