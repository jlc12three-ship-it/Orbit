const fs = require('node:fs');

module.exports = function prepareModelWorker(source) {
  // Run the same parsers used by the viewer and collection, with lightweight
  // geometry adapters so the worker needs neither the DOM nor WebGL.
  const stlStart = source.indexOf('ka=class extends li{');
  const stlEnd = source.indexOf(';var Qt=i=>', stlStart);
  const objStart = source.indexOf('function parseOrbitOBJ(buffer){');
  const objEnd = source.indexOf('async function Uh(i){', objStart);
  if (stlStart < 0 || stlEnd < 0 || objStart < 0 || objEnd < 0) {
    throw new Error('Could not locate Orbit model parsers.');
  }
  const worker = fs.readFileSync(require.resolve('./model-worker.cjs'), 'ascii');
  const stlLoader = source.slice(stlStart, stlEnd);
  const dispatch = 'return e(c)?s(c):r(a(t))';
  if (!stlLoader.includes(dispatch)) throw new Error('Could not locate Orbit STL dispatch.');
  // Only read binary triangles when the file contains all the declared data.
  const checkedSTL = stlLoader.replace(dispatch,
    'return c.byteLength>=84&&84+50*new DataView(c).getUint32(80,true)===c.byteLength?s(c):r(a(t))');
  const programs = worker + '\nconst ' + checkedSTL + ';\n' + source.slice(objStart, objEnd);
  const openModel = source.indexOf('async function Uh(i){', objStart);
  const part = source.slice(openModel);
  const parse = 'Dh(isObj?parseOrbitOBJ(e):new ka().parse(e))';
  if (!part.startsWith('async function Uh(i){if(!i)return;stopPilot();') || !part.includes(parse)) {
    throw new Error('Could not locate Orbit model-open dispatch.');
  }
  const client = fs.readFileSync(require.resolve('./model-worker-client.cjs'), 'ascii');
  const prelude = source.slice(0, openModel)
    .replace('function Dh(i){const meshOffset=orbitValidatedCenter(i);clear175();',
      'function Dh(i,prepared=false){const meshOffset=prepared?null:orbitValidatedCenter(i);stopPilot();clear175();')
    .replace('resetPoseProject(),i.translate(meshOffset.x,meshOffset.y,meshOffset.z),i.computeBoundingSphere()',
      'resetPoseProject(),(!prepared&&(i.translate(meshOffset.x,meshOffset.y,meshOffset.z),i.computeBoundingSphere()))')
    .replace('(!i.getAttribute("normal")||!i.getAttribute("normal").array.every(Number.isFinite))',
      '(!prepared&&(!i.getAttribute("normal")||!i.getAttribute("normal").array.every(Number.isFinite)))');
  return prelude + 'const orbitModelWorkerProgram=' + JSON.stringify(programs) + ';\n' +
    client + part
      .replace('if(!i)return;stopPilot();','if(!i)return;cancelOrbitModelParse();')
      .replace(parse, 'const signature=rigMeshFingerprint(e);const showStage=stage=>{if(t===Rh)Qt("tip").textContent=stage;};showStage("Starting mesh parser...");const parsed=await parseOrbitModel(e,isObj,undefined,showStage);if(t!==Rh){parsed.geometry.dispose();return;}e=parsed.buffer;Dh(parsed.geometry,!!parsed.geometry.boundingSphere)')
      .replace('signature:rigMeshFingerprint(e)','signature');
};
