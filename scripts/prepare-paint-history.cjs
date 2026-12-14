const fs = require('node:fs');

module.exports = function preparePaintHistory(source) {
  function edit(before, after) {
    const at = source.indexOf(before);
    if (at < 0 || source.indexOf(before, at + before.length) >= 0) throw Error('Could not locate paint history section: ' + before);
    source = source.slice(0, at) + after + source.slice(at + before.length);
  }
  const start = source.indexOf('function push90(){');
  const end = source.indexOf("Qt('add93').onclick", start);
  if (start < 0 || end < 0) throw Error('Could not locate existing paint undo.');
  const helper = fs.readFileSync(require.resolve('./paint-history.cjs'), 'utf8').split("if (typeof module")[0];
  const runtime = fs.readFileSync(require.resolve('./paint-history-runtime.cjs'), 'utf8');
  edit(source.slice(start, end), Buffer.from(helper + runtime).toString('latin1'));

  edit("if(Qt('tool90').value!=='Pick colour'){if(!paintLayerWritable())return;push90();}",
    "if(Qt('tool90').value!=='Pick colour'){if(!paintLayerWritable())return;startPaintEdit();}");
  edit('if(stroke90===e.pointerId){stroke90=null;e.stopImmediatePropagation();}',
    'if(stroke90===e.pointerId){stroke90=null;finishPaintEdit();e.stopImmediatePropagation();}');
  edit('if(paintGeo90!==pi.geometry){clearRegion105();', 'if(paintGeo90!==pi.geometry){ongoingPaintPatch=null;clearRegion105();');
  edit('if(dirty96)dirty96.add(i);let l=layers93[active93].a',
    'if(a<=0)return;if(ongoingPaintPatch?.target===layers93[active93])recordPaintVertex(ongoingPaintPatch.data,layers93[active93],i);if(dirty96)dirty96.add(i);let l=layers93[active93].a');
  edit(` push90();
 const colour=new Ft(Qt('color90').value);
 const finish=finish105();
 for(let i=0;i<points.length;i++)if(points[i])paintVertex93(i,colour,alpha,false,finish);
 composite93();
 return true;`, ` startPaintEdit();
 dirty96=new Set();
 try{
  const colour=new Ft(Qt('color90').value);
  const finish=finish105();
  for(let i=0;i<points.length;i++)if(points[i]){
   paintVertex93(i,colour,alpha,false,finish);
   if(ongoingPaintPatch.data.full)dirty96=null;
  }
  composite93();
 }finally{dirty96=null;finishPaintEdit();}
 return true;`);
  for (const action of ['fill90', 'clear90']) {
    const prefix = "Qt('" + action + "').onclick=()=>{if(!ready90()||!paintLayerWritable())return;push90(";
    edit(prefix + ');', prefix + 'true);');
  }
  // Preview copies its own arrays. Applying in place can reuse an active-layer checkpoint.
  edit('const {temp,newLayer}=preview99;preview99=null;push90();', 'const {temp,newLayer}=preview99;preview99=null;push90(!newLayer);');

  edit('function composite93(){', 'const paintTransparentCounts = new WeakMap();\nfunction composite93(){');
  edit("let out=c.array,finish=f.array,m=+Qt('metal54').value,r=+Qt('rough54').value;function update(i){let k=i*3,j=i*4,h=i*3;",
    "let out=c.array,finish=f.array,m=+Qt('metal54').value,r=+Qt('rough54').value;const partial=dirty96&&!fresh&&paintTransparentCounts.has(f);let transparent=partial?paintTransparentCounts.get(f):0;function update(i){let k=i*3,j=i*4,h=i*3;if(partial&&finish[h+2]>.001)transparent--;");
  edit("finish[h+t]+=(l.finish[h+t]-finish[h+t])*a}}}if(dirty96&&!fresh){for(let i of dirty96)update(i)}else for(let i=0;i<out.length/3;i++)update(i);c.needsUpdate=f.needsUpdate=true;g.userData.orbitPaint90=true;let trans=false;for(let i=2;i<finish.length;i+=3){if(finish[i]>.001){trans=true;break}}",
    "finish[h+t]+=(l.finish[h+t]-finish[h+t])*a}}if(finish[h+2]>.001)transparent++;}if(partial){for(let i of dirty96)update(i)}else for(let i=0;i<out.length/3;i++)update(i);paintTransparentCounts.set(f,transparent);c.needsUpdate=f.needsUpdate=true;g.userData.orbitPaint90=true;let trans=transparent>0;");
  return source;
};
