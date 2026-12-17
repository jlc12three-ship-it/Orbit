const fs = require('node:fs');
module.exports = function prepareSceneTerrain13(source) {
  const code = fs.readFileSync(require.resolve('./scene-terrain13.cjs'),'ascii').split('if (typeof module')[0];
  function after(anchor, text) {
    const at = source.indexOf(anchor);
    if (at < 0 || source.indexOf(anchor,at+1) >= 0) throw Error('Missing terrain anchor '+anchor);
    source = source.slice(0,at+anchor.length)+text+source.slice(at+anchor.length);
  }
  after('floor.receiveShadow=true;Ga.add(floor);floor.visible=false;', '\n'+code+
    "\nconst refreshTerrain13=installTerrain13(floor.material);\nwindow.addEventListener('orbit-quality-13',refreshTerrain13);\n");
  after('function world134(){', '\nrefreshTerrain13();');
  after('s.uniforms.grassTime=timeUniform24;s.uniforms.grassWind=windUniform24;', '\nlightGrass13(s);');
  return source;
};
