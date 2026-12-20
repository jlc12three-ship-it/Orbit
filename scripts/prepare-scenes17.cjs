const fs=require('node:fs');
module.exports=function(source){
  function edit(a,b){
    const i=source.indexOf(a);
    if(i<0||source.lastIndexOf(a)!==i)throw Error('Scene change missing or ambiguous '+a);
    source=source.slice(0,i)+b+source.slice(i+a.length);
  }
  for(const [id,old,max] of [['rain172',2,1.4],['heat172',1,.7]]){
    const head='id="'+id+'" type="range" min="0" max="';
    edit(head+old+'"',head+max+'"');
  }
  edit("e?.type==='change'?defaults198","e?.type==='change'||e?.currentTarget===Qt('resetWeather174')?defaults198");
  edit("Qt('thick134').value=1;world134();sync174();fogSync174();",
    "Qt('thick134').value=worlds15[Qt('env122').value]?.[3]??1;Qt('panorama122').checked=true;world134();sync174();fogSync174();");
  edit("Qt('env122').addEventListener('change',()=>{let n=setName123;Qt('wisps171')",
    "Qt('env122').addEventListener('change',()=>{let n=Qt('env122').value;Qt('wisps171')");
  edit("extraReady197=true;",`extraReady197=true;
function syncPreset17(){
 const n=Qt('env122').value;
 Qt('patch171').value=.65;
 Qt('wisps171').value=({Swamp:.9,Dead:.8,Cave:.65,Burnt:.7,Lava:.45,Meadow:.25,Town:.2,Road:.3,Tavern:.2,Sky:.65,Sunset:.65})[n]??.45;
 if(!n.startsWith('Studio'))Qt('tint134').value=worlds15[n]?.[1]??(n==='Forest'?'#526c63':'#777777');
 sceneMute176();world134();tick172(performance.now());
 for(const el of effectsSection.querySelectorAll('input[type=range]')){
   const fill=100*(+el.value- +el.min)/(+el.max- +el.min)+'%';
   for(const key of ['--fill180','--orbitFill186'])el.style.setProperty(key,fill);
 }
 gi=true;
}
Qt('resetWeather174').addEventListener('click',syncPreset17);
Qt('env122').addEventListener('change',syncPreset17);`);
  edit("u.drift27.value=+Qt('mistSpeed177').value*.6+fx176('wind171')*.16;",
    "u.drift27.value=+Qt('mistSpeed177').value*.6*(1+.55*fx176('wind171'))+fx176('wind171')*.16;");
  edit('m.rotateZ(-.35);opacity=a*.12;',`const sway=Math.sin(sec*.31+p.phase);
    x+=.055*sway;z+=.03*Math.cos(sec*.24+p.phase);
    m.rotateZ(-.35+.009*sway);opacity=a*.12*(1+.034*Math.sin(sec*1.23+p.phase)+.016*Math.sin(sec*2.3+p.phase));`);
  edit('r=lo+rand()*(hi-lo),start=set123.children.length;',`r=lo+rand()*(hi-lo),start=set123.children.length;
    if(!air17(name)&&lo>=2&&lo<7)r+=Math.min(1.35,.38*lo)*(1-Math.min(1,(r-lo)/Math.max(1,hi-lo))*.45);`);
  edit("Reef:'coast_sand_rocks_02',Abyss:'rock_wall_05',Cave:","Reef:'sand_01',Abyss:'rock_wall_05',Cave:");
  edit("k=>sceneDeadline(()=>readSceneTextureAsset('ph-'+k)", "k=>sceneDeadline(()=>k.startsWith('snow_04_')?tileRead15('snow',k.slice(8)):readSceneTextureAsset('ph-'+k)");
  edit("payload=>sceneImage('data:image/webp;base64,'+payload","payload=>sceneImage('data:image/'+(payload.startsWith('/9j/')?'jpeg':'webp')+';base64,'+payload");
  const a=source.indexOf("const leafPart24=meshes24("),b=source.indexOf('for(const [id,label,icon] of extra197)',a);
  if(a<0||b<a)throw Error('Missing leaf geometry');
  edit(source.slice(a,b),"const leafGeometry24=new gs(.63,1);\n");
  edit("return assetTexture24('dry_quiver_leaf', false);",`{
    const canvas=document.createElement('canvas');canvas.width=160;canvas.height=256;
    const ctx=canvas.getContext('2d'),g=ctx.createLinearGradient(8,20,146,210);
    g.addColorStop(0,'#d6b361');g.addColorStop(.5,'#a97e39');g.addColorStop(1,'#68512b');
    ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(73,227);
    ctx.bezierCurveTo(-38,153,48,66,96,5);ctx.bezierCurveTo(109,58,213,160,73,227);ctx.fill();
    ctx.strokeStyle='#e1bd76';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(71,254);
    ctx.quadraticCurveTo(78,123,96,8);ctx.stroke();
    ctx.lineWidth=1.4;for(let i=0;i<6;i++)for(const sign of [-1,1]){
      ctx.beginPath();ctx.moveTo(75+i*2,204-i*24);ctx.lineTo(75+i*2+sign*(48-i*4),162-i*24);ctx.stroke();
    }
    const map=new Be(canvas);map.colorSpace='srgb';map.needsUpdate=true;return map;
  }`);
  edit('m.scale.setScalar(scale*1.45)','m.scale.setScalar(scale*.83)');
  edit('y=((p.y-sec*.45)%7+7)%7','y=((p.y-sec*(.31+.09*Math.sin(p.phase)))%7+7)%7');
  edit("effectsSection.append(...rows23,mistFold177,distanceFold177,Qt('resetWeather174'));",
    "effectsSection.append(...rows23,mistFold177,distanceFold177,Qt('resetWeather174'));\n"+fs.readFileSync(require.resolve('./review17.cjs'),'utf8'));
  return source;
};
