const fs = require('node:fs');

module.exports = function prepareSceneShadows13(source) {
  function replace(before, after) {
    const start = source.indexOf(before);
    if (start < 0 || source.indexOf(before, start + before.length) >= 0) {
      throw Error('Missing or ambiguous shadow transform: ' + before.slice(0, 68));
    }
    source = source.slice(0, start) + after + source.slice(start + before.length);
  }

  const helpers = fs.readFileSync(require.resolve('./scene-shadows13.cjs'), 'ascii')
    .split('if (typeof module')[0];
  replace('function renderScene23(){', helpers +
    '\nconst renderWithSceneShadows13 = createSceneShadowRenderer13();\nfunction renderScene23(){');
  // A blanket invalidation here originally defeated the camera-only path.
  // Preserve explicit requests from pose skinning and manual shadow modes.
  replace('if(!poseIdle)Dn.shadowMap.needsUpdate=true;',
    'if(!poseIdle&&!Dn.shadowMap.autoUpdate)Dn.shadowMap.needsUpdate=true;');
  replace('Dn.render(Ga,mi)', 'renderWithSceneShadows13(Dn,Ga,mi)');
  replace('lights[0].shadow.mapSize.set(4096,4096);', '');
  replace('l.castShadow=l===caster;if(l.castShadow){l.shadow.mapSize.set(4096,4096);',
    'l.castShadow=l===caster;setSceneShadowSize13(Dn,l,scenePerformance);if(l.castShadow){');
  replace(` const shadow=lights[0].shadow, size=scenePerformance?2048:4096;
 if(shadow.mapSize.x!==size){
  shadow.map?.dispose();shadow.map=null;
  shadow.mapPass?.dispose();shadow.mapPass=null;
  shadow.mapSize.set(size,size);shadow.needsUpdate=true;
  Dn.shadowMap.needsUpdate=true;
 }`, ` Ga.traverse(light=>{
  if(light.isDirectionalLight)setSceneShadowSize13(Dn,light,scenePerformance);
 });`);
  return source;
};
