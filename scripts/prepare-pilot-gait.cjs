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
  return source;
};
