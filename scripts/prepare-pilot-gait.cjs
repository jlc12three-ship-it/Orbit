const fs = require('node:fs');

module.exports = function preparePilotGait(source) {
  function edit(before, after) {
    const index = source.indexOf(before);
    if (index < 0 || source.indexOf(before, index + before.length) >= 0) {
      throw new Error('Could not locate Pilot gait section: ' + before);
    }
    source = source.slice(0, index) + after + source.slice(index + before.length);
  }

  const helpers = fs.readFileSync(require.resolve('./pilot-gait.cjs'), 'ascii')
    .split("if (typeof module")[0];
  edit('const walkStance=.58;', helpers + 'const walkStance=.58;');
  edit('return {legs,creature,phase:0,weight:0,', 'return {legs,creature,phase:0,sprint:0,weight:0,paused:false,');
  edit('plant:new N(),swingFrom:new N()', 'plant:new N(),lastTarget:new N(),swingFrom:new N()');
  edit(' if(moving&&!gait.started){', ' if(moving&&(!gait.started||gait.paused)){');
  edit('gait.started=true;gait.phase=0;', 'gait.started=true;gait.phase=0;gait.sprint=0;');
  edit('  for(const leg of gait.legs){leg.plant.copy(pi.localToWorld(leg.foot.clone())).sub(motion);leg.swinging=false;}',
    `  for(const leg of gait.legs){
   if(gait.paused)leg.plant.copy(leg.lastTarget);
   else leg.plant.copy(pi.localToWorld(leg.foot.clone())).sub(motion);
   leg.lastTarget.copy(leg.plant);
   leg.swinging=false;
  }
  gait.paused=false;`);
  edit(` gait.weight+=(Number(moving)-gait.weight)*(1-Math.exp(-dt*(moving?10:14)));
 if(!moving&&gait.weight<.008){
  gait.weight=0;gait.started=false;clearWalkPose();previousGaitRotations.clear();return true;
 }`, ` // Turning in place can release the pose before the fore and hind legs cross.
 const holding=!moving&&!turnDelta;
 gait.paused=holding;
 if(!holding)gait.weight+=(Number(moving)-gait.weight)*(1-Math.exp(-dt*(moving?10:14)));
 if(!moving&&!holding&&gait.weight<.008){
  gait.weight=0;gait.started=false;clearWalkPose();previousGaitRotations.clear();return true;
 }`);
  edit(` const stride=length*(sprinting?1.34:1.04);
 const stance=gait.creature?(sprinting?.55:.68):sprinting?.47:walkStance;
 const worldStride=stride*pi.scale.x;
 gait.phase=(gait.phase+distance/worldStride)%1;`, ` const worldStride=advancePilotStride(gait,distance,length*pi.scale.x,sprinting);
 const blend=gait.sprint;
 const stance=gait.creature?.68-.13*blend:walkStance-.11*blend;`);
  edit('const phase=(gait.phase+(gait.creature&&sprinting?[0,.5,.5,0][index]:leg.phase))%1;',
    'const phase=pilotLegPhase(gait,leg.phase,index);');
  edit('(sprinting?1.25:.65)', '(.65+.60*blend)');
  edit('(sprinting?.19:.095)', '(.095+.095*blend)');
  edit('(sprinting?2.4:1)', '(1+1.4*blend)');
  edit('(sprinting?24:19)', '(19+5*blend)');
  edit(`  const inTurn=Math.min(1,Math.abs(turnDelta)*7);
  leg.plant.lerp(pi.localToWorld(leg.foot.clone()),inTurn);
  leg.swingTo.lerp(pi.localToWorld(leg.foot.clone()),inTurn);
`, '');
  edit(' const heading=motion.clone().normalize();',
    ' const heading=motion.clone().normalize();\n const worldSide=swingAxis.clone().applyQuaternion(pi.quaternion);');
  edit('   leg.swingTo.copy(neutral).addScaledVector(heading,worldStride*(1-phase+stance*.5));', `   const step=heading.clone().multiplyScalar(worldStride*(1-phase+stance*.5));
   const pairWidth=swingAxis.dot(leg.foot.clone().sub(gait.legs[index^1].foot))*pi.scale.x;
   const lateral=worldSide.dot(step);
   step.addScaledVector(worldSide,pilotLateralLanding(lateral,pairWidth)-lateral);
   leg.swingTo.copy(neutral).add(step);`);
  edit(`  const lane=swingAxis.dot(leg.foot.clone().sub(gait.legs[index^1].foot))*.32;
  const side=swingAxis.dot(localTarget.clone().sub(leg.foot));
  // Each foot stays on its side of the stance, including during a turn or strafe.
  localTarget.addScaledVector(swingAxis,Math.max(-Math.abs(lane),Math.min(Math.abs(lane),side))-side);
`, '');
  edit(`  target.lerp(neutral,1-gait.weight);
  const localTarget=pi.worldToLocal(target);`, `  if(holding){
   // A foot in flight can touch down underneath itself without sliding sideways.
   if(swing)leg.lastTarget.y=settlePilotPawHeight(leg.lastTarget.y,neutral.y,dt);
   target.copy(leg.lastTarget);
  }else{
   target.lerp(neutral,1-gait.weight);
   leg.lastTarget.copy(target);
  }
  const localTarget=pi.worldToLocal(target);`);
  edit('if(pilotGait){pilotGait.started=false;pilotGait.weight=0;}',
    'if(pilotGait){pilotGait.started=false;pilotGait.paused=false;pilotGait.weight=0;}');
  return source;
};
