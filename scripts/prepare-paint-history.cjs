const fs = require('node:fs');

module.exports = function preparePaintHistory(source) {
  function edit(before, after) {
    const at = source.indexOf(before);
    if (at < 0 || source.indexOf(before, at + before.length) >= 0) throw Error('Could not locate paint history section: ' + before);
    source = source.slice(0, at) + after + source.slice(at + before.length);
  }
  // The model loader may replace a mesh while Paint is already open.
  edit("pi.geometry.dispose(),pi.geometry=i,pi.scale.setScalar(2/n)",
    "resetPaintForModel(),pi.geometry.dispose(),pi.geometry=i,pi.scale.setScalar(2/n)");
  edit("Ph=t.count/3,pi.visible=true,Lh()", "Ph=t.count/3,pi.visible=true,document.body.dataset.workspace==='paint'&&ready90(),Lh()");
  edit("function snapshot90(){return {layers:layers93.map(l=>({...l,a:l.a.slice(),finish:l.finish.slice()})),active:active93};}", "");
  edit("name.onclick=()=>{cancelPreview99();active93=i;", "name.onclick=()=>{finishPaintEdit();cancelPreview99();active93=i;");
  edit("layers93.splice(active93,1);active93=", "layers93.splice(active93,1);limitPaintHistory();active93=");
  edit("name:layer.name+' copy'", "name:layer.name.slice(0,251)+' copy'");
  edit("if(v){push90();layers93[active93].name=v;}", "if(v&&v!==layers93[active93].name){push90();layers93[active93].name=v;}");
  edit("if(k==='z'&&!e.shiftKey&&typeof undoEdit92", "if(k==='z'||k==='y')finishPaintEdit();if(k==='z'&&!e.shiftKey&&typeof undoEdit92");
  edit('paintGeo90=pi.geometry;undo90=[];', 'paintGeo90=pi.geometry;rememberPaintSurface11(pi.geometry);undo90=[];');
  edit('function restore90(s){cancelPreview99();',
    'function restore90(s,fromHistory=false){if(!fromHistory)originalPaintSurface11=null;cancelPreview99();');
  // Keep Undo and Redo available even when the brush panel is collapsed.
  edit("paintHeading97.textContent='Paint Layers';", `paintHeading97.textContent='Paint Layers';
const paintActions11=Qt('undo90').parentElement;
paintHeading97.append(paintActions11);`);
  // Keep all layer controls usable at the narrow desktop sidebar width.
  edit("lock.textContent=layer.locked?'Unlock':'Lock';", `lock.title=layer.locked?'Unlock layer':'Lock layer';
 lock.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M12 14v3M8 10V7a4 4 0 0 1 8 0'+(layer.locked?'v3':'')+'"/></svg>';`);
  edit("name.textContent=layer.name;name.classList.toggle", "name.textContent=layer.name;name.title=layer.name;name.classList.toggle");
  edit("minmax(25px,.85fr) 42px 21px 21px", "minmax(42px,.74fr) 24px 21px 21px");
  edit("#paintDock94 #layers93{display:flex!important;flex-direction:column;min-height:205px;gap:5px!important}", `#paintDock94 #layers93{display:flex!important;flex-direction:column;min-height:28px;max-height:114px;overflow:auto;gap:5px!important}
#paintDock94 .layersHeading97{display:flex;align-items:center;justify-content:space-between;gap:4px;margin-top:0}
#paintDock94 .layersHeading97 .row{display:flex;margin:0;gap:4px;width:auto}
#paintDock94 .layersHeading97 button{width:auto;padding:3px 8px;line-height:16px;font-size:12px}
#paintDock94 .layer98{flex:none}
#paintDock94 .layer98 svg{display:block;margin:auto}
#paintDock94 .row:has(#layerType98){display:grid!important;grid-template-columns:1fr auto auto;gap:4px;margin-top:6px}
#paintDock94 #layerType98{grid-column:1/-1;width:100%;height:29px;box-sizing:border-box;appearance:none;-webkit-appearance:none;background:#233243;color:#e4edf6;padding:3px 28px 3px 8px;
background-image:linear-gradient(45deg,transparent 50%,#a4d6ce 50%),linear-gradient(135deg,#a4d6ce 50%,transparent 50%);
background-position:calc(100% - 14px) 50%,calc(100% - 10px) 50%;background-size:4px 4px;background-repeat:no-repeat}
#paintDock94 #add93{grid-column:1}`);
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
    'if(a<=0||(erase&&!layers93[active93].a[i*4+3]))return;if(ongoingPaintPatch?.target===layers93[active93])recordPaintVertex(ongoingPaintPatch.data,layers93[active93],i);if(dirty96)dirty96.add(i);let l=layers93[active93].a');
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
  edit(`const {temp,newLayer}=preview99;preview99=null;push90();
 if(newLayer){active93=layers93.length;layers93.push(temp);}else layers93[active93]=temp;`,
    'const {temp,newLayer}=preview99;preview99=null;commitPaintPreview(temp,newLayer);');

  edit('function composite93(){', 'const paintTransparentCounts = new WeakMap();\nfunction composite93(){');
  edit("let out=c.array,finish=f.array,m=+Qt('metal54').value,r=+Qt('rough54').value;function update(i){let k=i*3,j=i*4,h=i*3;",
    "let out=c.array,finish=f.array,m=+Qt('metal54').value,r=.14+.86*Number(Qt('rough54').value);const partial=dirty96&&!fresh&&paintTransparentCounts.has(f);let transparent=partial?paintTransparentCounts.get(f):0;function update(i){let k=i*3,j=i*4,h=i*3;if(partial&&finish[h+2]>.001)transparent--;");
  edit("finish[h+t]+=(l.finish[h+t]-finish[h+t])*a}}}if(dirty96&&!fresh){for(let i of dirty96)update(i)}else for(let i=0;i<out.length/3;i++)update(i);c.needsUpdate=f.needsUpdate=true;g.userData.orbitPaint90=true;let trans=false;for(let i=2;i<finish.length;i+=3){if(finish[i]>.001){trans=true;break}}",
    "finish[h+t]+=(l.finish[h+t]-finish[h+t])*a}}if(finish[h+2]>.001)transparent++;}if(partial){for(let i of dirty96)update(i)}else for(let i=0;i<out.length/3;i++)update(i);paintTransparentCounts.set(f,transparent);c.needsUpdate=f.needsUpdate=true;g.userData.orbitPaint90=true;let trans=transparent>0;");
  return source;
};
