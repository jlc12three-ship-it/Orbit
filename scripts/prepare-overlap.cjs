const fs = require('node:fs');

module.exports = function prepareOverlap(source) {
  function edit(before, after) {
    const index = source.indexOf(before);
    if (index < 0 || source.indexOf(before, index + before.length) >= 0) throw Error('Could not locate overlap section: ' + before);
    source = source.slice(0, index) + after + source.slice(index + before.length);
  }
  const read = file => fs.readFileSync(require.resolve(file), 'ascii');
  const worker = read('./mesh-picking.cjs') + '\n' + read('./overlap-kernel.cjs') + `
self.onmessage = ({ data: { source, target } }) => {
  try {
    const distances = measureOverlapSurfaces(source, target);
    self.postMessage({ distances }, [distances.buffer]);
  } catch {
    self.postMessage({ error: 'The comparison surfaces could not be measured.' });
  }
};`;
  const marker = 'window.onkeydown=i=>{i.ctrlKey&&i.key==="o"?';
  edit(marker, 'const orbitOverlapProgram=' + JSON.stringify(worker) + ';\n' + read('./overlap-runtime.cjs') + '\n' + marker);
  edit('function groundCompare82(){\n if(!comparison72||!pi.visible)return;',
    'function groundCompare82(){\n if(!comparison72||!pi.visible)return;\n if(overlapActive()){groundOverlap();return;}\n if(overlapPlacement){comparison72.position.z=0;overlapPlacement=undefined;}');
  edit("if(layout==='Compare'){groundCompare82();comparison72.visible=true;",
    "if(layout==='Compare'){if(overlapActive()){renderOverlap();return;}groundCompare82();comparison72.visible=true;");
  edit("note72(f.name+' Â· same file-unit scale');fitCompare83();gi=true;", "note72(f.name+' Â· same file-unit scale');overlapPanel.open=true;fitCompare83();gi=true;");
  edit('function renderInspectionFrame(){', 'function renderInspectionFrame(){if(!overlapActive()&&overlapInputs)cancelOverlap();');
  return source;
};
