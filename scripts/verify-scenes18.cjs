const fs = require('node:fs');
const { _electron: electron } = require('playwright-core');
const assert = require('node:assert/strict');
(async () => {
  // Expose only diagnostics in this disposable CI checkout. Keep the
  // installed app, the source renderer and the release feed untouched.
  const file = 'renderer/generated/viewer-runtime.js';
  const runtime = fs.readFileSync(file,'utf8');
  const anchor = 'function frameOrbitScene(){';
  assert.equal(runtime.split(anchor).length,2);
  fs.writeFileSync(file,runtime.replace(anchor,`
    window.sceneTest20={
      memory:()=>({...Dn.info.memory,programs:Dn.info.programs.length}),
      maps:()=>photoMaps?.map(tex=>tex.image.width)||[],
      sky:()=>[photoSky?.image.width,Ga.environment?.image.width],
      stale:()=>!!(photoMaps?.length||bundle15||set123.visible),
      frame:()=>{
        mi.position.set(3.1,1.45,4.55);Yi.target.set(0,.85,0);Yi.update();
        gi=true;
      },
      render:()=>{orbit72Render();return Dn.domElement.toDataURL('image/jpeg',.86).split(',')[1]}
    };
    function frameOrbitScene(){`));
  const app=await electron.launch({args:['.','--use-angle=swiftshader','--enable-unsafe-swiftshader','--force-device-scale-factor=0.45']});
  const group=0;
  assert(Number.isInteger(group)&&group>=0&&group<=4);
  const errors=[];
  try {
    const page=await app.firstWindow();
    page.on('console',msg=>{
      if(['warning','error'].includes(msg.type()) && !msg.text().includes('GL Driver Message'))
        console.log('Viewer',msg.text().slice(0,220));
    });
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
    page.on('crash',()=>{errors.push('Renderer crashed');console.error('Renderer crashed')});
    await page.waitForFunction(()=>window.sceneTest20&&document.querySelector('#orbitSceneQuality'));
    await page.setViewportSize({width:970,height:610});
    const change=(id,name)=>page.evaluate(([id,value])=>{
      const el=document.getElementById(id);
      if(id==='env122'){
        document.getElementById('seed13').value='132';
        document.getElementById('land135').value='601';
      }
      const old=Math.random;
      if(id==='env122')Math.random=()=>.2571;
      try{
        el.value=value;
        if(el.value!==value)throw Error('Unknown '+value);
        el.dispatchEvent(new Event('change',{bubbles:true}));
      }finally{Math.random=old}
    },[id,name]);
    const wait=async (name,tier='standard')=>{
      await page.waitForFunction(([name,tier])=>{
        const d=document.getElementById('envStatus122').dataset;
        const plain=name.startsWith('Studio'),air=['Sky','Sunset','Isles'].includes(name);
        const extra=!plain&&tier!=='performance';
        return document.getElementById('env122').value===name&&
          d.assetPhase15===(extra?'ready':'off')&&
          (plain?d.photoPhase==='off':d.photoPhase==='ready')&&
          (extra&&!air?d.terrainDetail==='ready':!d.terrainDetail||d.terrainDetail==='off')&&
          (name!=='Forest'||(d.previewQuality==='full'&&d.loadPhase==='ready'));
      },[name,tier],{timeout:120000});
    };
    if(group===4){
    await change('env122','Reef');
    const seed = await page.locator('#seed13').inputValue();
    for (const [tier,width] of [['standard',2048],['performance',1024],['cinematic',4096],['standard',2048]]){
      if(await page.locator('#orbitSceneQuality').inputValue()!==tier)await change('orbitSceneQuality',tier);
      console.log('Checking tier',tier);
      try {await wait('Reef',tier)} catch(e) {
        console.log('Tier state',await page.evaluate(()=>({...document.getElementById('envStatus122').dataset})));
        throw e;
      }
      const sizes=await page.evaluate(()=>window.sceneTest20.maps());
      assert.deepEqual(sizes,[width,width,width]);
      assert.equal(await page.locator('#seed13').inputValue(),seed);
      console.log('Verified quality change',tier,sizes);
    }
    await page.evaluate(()=>{
      for(const n of ['Forest','Tavern','Sky','Town','Ice','Reef','Studio']){
        const el=document.getElementById('env122');el.value=n;
        el.dispatchEvent(new Event('change',{bubbles:true}));
      }
    });
    await wait('Studio');
    await page.waitForTimeout(750);
    assert.equal(await page.evaluate(()=>window.sceneTest20.stale()),false);
    assert.equal(await page.locator('#reviewDialog17 select option').count(),24);
    assert.deepEqual(errors,[]);
    console.log('Rapid switching cleared stale geometry and materials. 24 reviews available.');
    return;
    }

    const names=await page.locator('#env122 option').evaluateAll(items=>items.map(o=>o.value));
    assert.equal(names.length,24);
    const cut=[0,7,12,18,24];
    for(const name of [...names,'Town','Forest','Studio']){
      console.log('Opening',name);
      const start=Date.now();
      await change('env122',name);
      await page.evaluate(()=>window.sceneTest20.frame());
      try { await wait(name) } catch(e){
        console.log('Captured state',await page.evaluate(()=>JSON.stringify({...document.getElementById('envStatus122').dataset})));
        throw e;
      }
      const status=await page.evaluate(()=>({...document.getElementById('envStatus122').dataset}));
      if(['Town','Road','Sky','Isles','Sunset','Meadow'].includes(name))
        assert.deepEqual(await page.evaluate(()=>window.sceneTest20.sky()),[4096,1024]);
      const image=await page.evaluate(()=>window.sceneTest20.render());
      assert(image.length>300);
      assert(Buffer.from(image,'base64').readUInt16BE(0)===0xffd8);
      console.log('Scene ready',name,status.sceneAssets,Date.now()-start);
      const metrics=await app.evaluate(({app})=> app.getAppMetrics().map(m=>[m.type,Math.round(m.memory.workingSetSize/1024)]));
      const info=await page.evaluate(()=>window.sceneTest20.memory());
      console.log('Working set',name,JSON.stringify(metrics),JSON.stringify(info));
      if (name==='Studio') assert.equal(await page.evaluate(()=>window.sceneTest20.stale()),false);
      assert.deepEqual(errors,[]);
    }
  }finally{await app.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
