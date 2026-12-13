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
  edit('return {legs,creature,phase:0,weight:0,', 'return {legs,creature,phase:0,sprint:0,weight:0,');
  edit('gait.started=true;gait.phase=0;', 'gait.started=true;gait.phase=0;gait.sprint=0;');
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
  edit('function updatePilotGait(distance,dt,motion,sprinting,turnDelta){',
    'function updatePilotGait(distance,dt,motion,sprinting){');
  edit('updatePilotGait(travelled,dt,pilotOffset,sprinting,turnDelta);',
    'updatePilotGait(travelled,dt,pilotOffset,sprinting);');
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
  return source;
};
