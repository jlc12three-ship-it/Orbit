function orbitIs10(){return orbitHasClip()&&poseBinding.engine.revision===10;}
function orbitActive10(){return orbitIs10()&&orbitDuration8()===24&&!poseBinding.compare7;}
function orbitTissuePlan10(){
 return poseBinding.breathPlan10??=orbitBreathPlan10(orbitFrame.atlas,orbitPlan7(),poseBinding);
}
// Use absolute skin matrices so growth on a parent does not stretch its
// children. Each influence expands about its own animated pivot. The glTF
// writer compensates descendant scales and joint translations on export.
function orbitTissue10(seconds,amount){
 if(!orbitIs10())return;
 poseBinding.tissue10=null;
 const frozen=seconds===null;
 if(frozen&&!poseBinding.frozen10)return;
 if(!frozen&&(!orbitActive10()||pilot||gaitRotations.size||poseIdle?.mode==='walk'||!(amount>0)))return;
 const plan=orbitTissuePlan10(),{up,height,slots}=plan;
 let rows=frozen?orbitFrozen10(poseBinding.frozen10,plan):[];
 if(!rows)return;
 if(!frozen){
  const mode=poseField('breath10').value;
  if(mode==='off')return;
  const effort=(mode==='soft'?.45:1)*Math.min(1.17,amount/.32)*(orbitMode7()==='rest'?.76:1);
  const seed=orbitCurrent8(false).score.seed;
  const input=orbitInteraction9(seconds,.13);
  const u=((seconds%24)+24)%24;
  const edge=Math.sin(Math.min(1,u,24-u)*Math.PI/2)**4;
  const pulses=new Map();
  for(const {i,gain,lift,lag,flex} of slots){
   if(!pulses.has(lag))pulses.set(lag,(orbitBreathWave10(seconds-lag,plan.count,seed)*(1-.49*input.shock)+.10*input.release)*edge);
   const swell=pulses.get(lag);
   const force=effort*motionGuardScales[motionRegionByJoint[i]];
   let tension=0;
   if(flex>=0){
    const cosine=Math.abs(poseJoints[i].rotation.dot(poseJoints[flex].rotation));
    const bend=Math.max(0,1-cosine*cosine);
    tension=.004*bend/(.0014+bend)*edge;
   }
   rows.push([i,1+(gain*swell+tension)*force,lift*swell*force]);
  }
 }
 poseBinding.tissue10=rows;
 for(const [i,scale,raise] of rows){
  const mat=idleMatrices[i].elements;
  const p=poseJoints[i].target;
  for(let c=0;c<12;c+=4)for(let r=0;r<3;r++)mat[c+r]*=scale;
  for(let r=0;r<3;r++){
   const pivot=r===0?p.x:r===1?p.y:p.z;
   mat[12+r]+=(mat[12+r]-pivot)*(scale-1)+raise*height*up[r];
  }
 }
}
