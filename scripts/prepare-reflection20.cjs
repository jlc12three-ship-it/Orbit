const fs = require('node:fs');
module.exports = function prepareReflection20(source) {
  function edit(anchor, replacement) {
    if (source.split(anchor).length !== 2) throw Error('Missing reflection anchor ' + anchor);
    source = source.replace(anchor, () => replacement);
  }
  const code=fs.readFileSync(require.resolve('./scene-reflection20.cjs'),'ascii').split('if (typeof module')[0];
  edit('var photoMaps, photoSky;', code + `
var photoMaps, photoSky;
const photoLighting20=new WeakMap();
function skyLight20(sky){
 if(!photoLighting20.has(sky)){
   photoLighting20.set(sky,reflectionSource20(sky,sceneTier13(),()=>document.createElement('canvas'),c=>new Be(c)));
 }
 return photoLighting20.get(sky);
}
`);
  edit('Ga.environment=photoSky;', 'Ga.environment=skyLight20(photoSky);');
  return source;
};
