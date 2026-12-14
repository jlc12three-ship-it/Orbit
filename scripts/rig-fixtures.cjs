// Run against a local folder after preparing the renderer. Inputs stay local.
const { spawn } = require('node:child_process');
const { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { setTimeout: delay } = require('node:timers/promises');

async function run() {
  const args = process.argv.slice(2);
  const review = args.includes('--review');
  const snapshots = args.includes('--snapshots');
  const motion = review || args.includes('--motion');
  const landmarks = process.env.ORBIT_FIXTURE_LANDMARKS === '1';
  const [folder, repeat = '1'] = args.filter(argument => !['--motion', '--review', '--snapshots'].includes(argument));
  const passes = Number(repeat);
  if (!folder || !Number.isSafeInteger(passes) || passes < 1) {
    throw Error('Usage: node scripts/rig-fixtures.cjs <model-folder> [passes] [--motion] [--review] [--snapshots]');
  }
  const selection = process.env.ORBIT_FIXTURE_MATCH;
  const forcedRig = process.env.ORBIT_FIXTURE_RIG || 'auto';
  const snapshotTrial = process.env.ORBIT_FIXTURE_SNAPSHOT_TRIAL === '1';
  const models = readdirSync(folder, { withFileTypes: true })
    .filter(entry => entry.isFile() && /\.(obj|stl)$/i.test(entry.name) && (!selection || entry.name.includes(selection)))
    .map(entry => path.resolve(folder, entry.name)).sort();
  if (!models.length) throw Error('The folder contains no STL or OBJ files.');

  const renderer = path.resolve(__dirname, '../renderer');
  const generated = path.join(renderer, 'generated');
  const temporary = mkdtempSync(path.join(os.tmpdir(), 'orbit-fixtures-'));
  const suffix = path.basename(temporary);
  const htmlPath = path.join(generated, suffix + '.html');
  const scriptPath = path.join(generated, suffix + '.js');
  let chrome, socket;
  try {
    const source = readFileSync(path.join(generated, 'viewer-runtime.js'), 'latin1');
    const runtimeEnd = source.lastIndexOf('})();');
    if (runtimeEnd < 0) throw Error('Could not locate the generated viewer runtime.');
    const hook = `window.runRigFixture=async(motion,review)=>{
 Dn.setAnimationLoop(null);
 const input=Qt('input'),file=input.files[0];
 input.value='';
 orbit56Workspace('viewer');
 const environmentField=Qt('env122');
 environmentField.value='Studio';
 environmentField.dispatchEvent(new Event('change'));
 if(!await Uh(file))throw Error(Qt('error').textContent||'Model import failed');
 orbit56Workspace('pose');
 let snapshotViews;
 if(${JSON.stringify(snapshots)}){
  const before=mi.matrixWorld.toArray().join(','),width=Dn.domElement.width,height=Dn.domElement.height;
  const frame=Dn.getRenderTarget();
  poseButton('snapshots').click();
  if(!rigSnapshotDialog.open)throw Error(posePanel.querySelector('.poseStatus').textContent);
  const images=[...rigSnapshotDialog.querySelectorAll('img')];
  const bounds=new Vn().setFromObject(pi);
  const draw=document.createElement('canvas');draw.width=draw.height=640;
  const ctx=draw.getContext('2d',{willReadFrequently:true});
  const views=[];
  for(const image of images){
   await image.decode();
   ctx.drawImage(image,0,0);
   const data=ctx.getImageData(0,0,640,640).data;
   let foreground=0,border=0;
   for(let pixel=0;pixel<640*640;pixel++){
    const i=4*pixel;
    if(Math.max(Math.abs(data[i]-data[0]),Math.abs(data[i+1]-data[1]),Math.abs(data[i+2]-data[2]))<6)continue;
    foreground++;
    if(pixel%640===0||pixel%640===639||pixel<640||pixel>=639*640)border++;
   }
   if(foreground<40||border)throw Error(image.alt+' failed framing: '+foreground+' foreground, '+border+' border');
   views.push(image.src);
  }
  if(images.length!==10||new Set(views).size<3)throw Error('Expected distinct orbit renders.');
  let bundle;
  const createUrl=URL.createObjectURL,clickLink=HTMLAnchorElement.prototype.click;
  try{
   URL.createObjectURL=blob=>{bundle=blob;return 'blob:fixture';};
   HTMLAnchorElement.prototype.click=()=>{};
   rigSnapshotDialog.querySelector('footer button').click();
  }finally{
   URL.createObjectURL=createUrl;HTMLAnchorElement.prototype.click=clickLink;
  }
  const exported=JSON.parse(await bundle.text());
  const maps=images[0].closest('figure').querySelector('button');
  maps.click();await images[0].decode();const depth=images[0].src;
  maps.click();await images[0].decode();const normals=images[0].src;
  if(depth===normals||images[0].naturalWidth!==48)throw Error('Depth and normal maps were missing.');
  const projection=pi.matrixWorld.clone().fromArray(exported.views[0].projection);
  const center=new Vn().setFromObject(pi).getCenter(new N());
  const ray=([x,y,z])=>new oi(new N(x,y,z).add(center),new N(x,y,z).negate().normalize());
  const picked=snapshotJointTarget(ray([1,0,0]),ray([0,0,1]),.001);
  if(!picked||picked.distanceTo(center)>1e-6||snapshotJointTarget(ray([1,0,0]),ray([2,0,0]),.001)||
   projection.elements.some(value=>!Number.isFinite(value)))throw Error('Two-view joint placement validation failed.');
  const matrix=values=>values.length===16&&values.every(Number.isFinite);
  if(!matrix(exported.modelToWorld)||!exported.views.every((view,index)=>
   view.image===views[index]&&matrix(view.cameraToWorld)&&matrix(view.projection))){
   throw Error('Snapshot export did not preserve the rendered images and camera matrices.');
  }
  if(mi.matrixWorld.toArray().join(',')!==before||Dn.getRenderTarget()!==frame||
   Dn.domElement.width!==width||Dn.domElement.height!==height||
   !new Vn().setFromObject(pi).equals(bounds))throw Error('Snapshot capture changed viewer state.');
  rigSnapshotDialog.close();
  snapshotViews=images.length;
 }
 poseField('snapshotTrial').checked=${JSON.stringify(snapshotTrial)};
 poseField('rig').value=${JSON.stringify(forcedRig)};
 const started=performance.now();
 startPoseGuide(true);
 const result={snapshotViews,triangles:Ph,profile:hasPoseJoints()?activeRig:null,joints:poseJoints.filter(j=>j.point).length,
  review:[...autoRigReview].map(rigName),milliseconds:Math.round(performance.now()-started),
  status:posePanel.querySelector('.poseStatus').textContent};
 if(${JSON.stringify(landmarks)}&&result.profile){
  const bounds=new Vn().setFromObject(pi),extent=bounds.getSize(new N()).max(new N(1e-9,1e-9,1e-9));
  result.landmarks=Object.fromEntries(poseJoints.flatMap((joint,index)=>{
   if(!joint.point)return [];
   const point=pi.localToWorld(joint.point.clone()).sub(bounds.min).divide(extent);
   return [[rigName(index),point.toArray().map(value=>Number(value.toFixed(4)))]];
  }));
 }
 if(!motion)return result;
 if(!result.profile)return {...result,motion:'no guide'};
 if(Ph>motionTriangleLimit())return {...result,motion:'above preview limit'};
 const bindStarted=performance.now();
 await new Promise((resolve,reject)=>{
  const timeout=setTimeout(()=>reject(Error(posePanel.querySelector('.poseStatus').textContent)),65000);
  try{finishManualPose(()=>{clearTimeout(timeout);resolve();});}
  catch(error){clearTimeout(timeout);reject(error);}
 });
 const bindMs=Math.round(performance.now()-bindStarted);
 const previews={};
 for(const mode of ['idle','walk']){
  const button=poseButton(mode);
  if(button.disabled)continue;
  button.click();
  if(!poseIdle)throw Error(mode+' preview did not start');
  poseIdle.seconds=.73;
  freezePoseFrame();
  if(activeRig==='crab'&&mode==='idle'&&[3,6].some(index=>!poseJoints[index].angle.some(angle=>Math.abs(angle)>.001))){
   throw Error('Crab Idle did not move both claw joints.');
  }
  const {rest}=poseBinding,array=pi.geometry.attributes.position.array;
  let max=0;
  for(let i=0;i<array.length;i+=3){
   const x=array[i]-rest[i],y=array[i+1]-rest[i+1],z=array[i+2]-rest[i+2];
   if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(z))throw Error(mode+' produced a non-finite position');
   max=Math.max(max,x*x+y*y+z*z);
  }
  if(max<=0)throw Error(mode+' freeze did not move any vertices');
  previews[mode]={maxDisplacement:Number((Math.sqrt(max)*pi.scale.x).toFixed(5))};
  poseButton('zero').click();
 }
 if(review){
  if(radialRigChains[activeRig]){
   const saved=serializeOrbitRig(),expectedProfile=activeRig;
   await openOrbitRig(new Blob([JSON.stringify(saved)]),true);
   if(activeRig!==expectedProfile||!poseBinding||poseJoints.filter(joint=>joint.point).length!==26){
    throw Error('Saved multi-limb rig did not reopen with its original profile.');
   }
   result.rigRoundTrip='passed';
  }
  const candidates=poseJoints.map((_,index)=>index).filter(index=>{
   if(!poseJoints[index].point)return false;
   poseField('joint').value=String(index);
   return selectedRigLimb()?.length>2;
  });
  if(candidates.length){
   const index=candidates.find(index=>poseBinding.owners.some((owner,slot)=>owner===index&&poseBinding.weights[slot]>.2));
   if(index===undefined)throw Error('No weighted joint in the selected limbs.');
   poseField('joint').value=String(index);
   poseButton('influence').click();
   if(!jointInfluenceMesh?.geometry.attributes.position.count)throw Error('Joint Influence did not produce an overlay.');
   const rest=poseBinding.rest;
   const vertices=pi.geometry.attributes.position.array;
   poseButton('testBend').click();
   if(!vertices.some((value,i)=>Math.abs(value-rest[i])>1e-6))throw Error('Test Bend did not move the mesh.');
   poseButton('testBend').click();
   if(vertices.some((value,i)=>value!==rest[i]))throw Error('Test Bend did not restore the original pose.');
   poseButton('rebake').click();
   const limb=selectedRigLimb();
   const before=poseJoints.map(joint=>joint.point?.clone());
   const target=before[index].clone().lerp(before[limb[1]],.12);
   if(target.equals(before[index]))target.lerp(before[limb.at(-1)],.12);
   poseButton('refitLimb').click();
   if(posePick!=='limb')throw Error('Refit Limb did not enter mesh-picking mode.');
   refitSelectedLimb(target);
   if(!skeletonDirty||poseJoints.some((joint,i)=>!limb.includes(i)&&before[i]&&!joint.point.equals(before[i])))throw Error('Refit moved joints outside the selected limb.');
   poseButton('undoRefit').click();
   if(poseJoints.some((joint,i)=>before[i]&&!joint.point.equals(before[i])))throw Error('Undo Refit did not restore the original joint positions.');
   if(${JSON.stringify(snapshots)}){
    const capture=captureRigSnapshots(1,false);
    const pick=before[index].clone().lerp(before[limb[1]],.18);
    if(pick.equals(before[index]))pick.lerp(before[limb.at(-1)],.18);
    const world=pi.localToWorld(pick);
    poseButton('snapshots').click();
    if(!rigSnapshotDialog.open)throw Error('Snapshot joint picker did not open.');
    const images=rigSnapshotDialog.querySelectorAll('img');
    for(const viewIndex of [0,2]){
     const view=capture.views[viewIndex],rect=images[viewIndex].getBoundingClientRect();
     const clip=world.clone().applyMatrix4(pi.matrixWorld.clone().fromArray(view.cameraToWorld).invert())
      .applyMatrix4(pi.matrixWorld.clone().fromArray(view.projection));
     images[viewIndex].dispatchEvent(new MouseEvent('click',{
      clientX:rect.left+(clip.x+1)*rect.width/2,clientY:rect.top+(1-clip.y)*rect.height/2
     }));
    }
    if(rigSnapshotDialog.open||!limbRefitUndo)throw Error('Two snapshot clicks did not refit the limb.');
    poseButton('undoRefit').click();
    if(poseJoints.some((joint,i)=>before[i]&&!joint.point.equals(before[i])))throw Error('Snapshot refit undo changed the original rig.');
    result.snapshotRefit='passed';
   }
   result.reviewTools='passed';
   const accessory=poseLayers?.ordered.find(part=>part!==poseLayers.body&&!part.fit&&part.visible);
   if(accessory&&poseJoints[2].point){
    posePart=accessory.id;
    syncPoseControls();
    const role=poseField('partRole');
    role.value='head';
    role.dispatchEvent(new Event('change'));
    const record=serializeOrbitRig().parts.find(item=>item.id===accessory.id);
    const expected=radialRigChains[activeRig]?1:2;
    if(record.role!=='head'||record.fit||record.joint!==expected)throw Error('Part role did not save or attach to the head.');
    result.partRoles='passed';
   }
  }
 }
 return {...result,bindMs,previews};
};\n`;
    const assets = pathToFileURL(path.join(renderer, 'assets') + path.sep).href;
    const preload = `<script>window.orbitEmbeddedAssets={read(id){const request=new XMLHttpRequest();request.open('GET',${JSON.stringify(assets)}+id+'.txt',false);request.send();return request.responseText;}};</script>`;
    writeFileSync(scriptPath, source.slice(0, runtimeEnd) + hook + source.slice(runtimeEnd), 'latin1');
    writeFileSync(htmlPath, readFileSync(path.join(generated, 'index.html'), 'utf8')
      .replace('<html lang=en>', '<html lang=en>' + preload)
      .replace('viewer-runtime.js', path.basename(scriptPath)));
    const flags = ['--headless', '--window-size=1000,720', '--allow-file-access-from-files',
      '--disable-dev-shm-usage', '--enable-unsafe-swiftshader', '--remote-debugging-port=0',
      '--user-data-dir=' + temporary];
    if (process.env.ORBIT_FIXTURE_NO_SANDBOX === '1') flags.push('--no-sandbox');
    chrome = spawn(process.env.ORBIT_FIXTURE_CHROMIUM || 'chromium', [...flags, pathToFileURL(htmlPath).href], { stdio: 'ignore' });
    let launchError;
    chrome.on('error', error => { launchError = error; });
    const deadline = Date.now() + 15000;
    let port;
    while (!port && Date.now() < deadline) {
      if (launchError) throw launchError;
      try { port = readFileSync(path.join(temporary, 'DevToolsActivePort'), 'utf8').split('\n')[0]; }
      catch { await delay(150); }
    }
    if (!port) throw Error('Chromium did not start the test page.');
    const tabs = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
    const tab = tabs.find(entry => entry.type === 'page');
    if (!tab) throw Error('Chromium did not create a viewer tab.');
    socket = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
    let sequence = 0;
    const pending = new Map();
    socket.onmessage = ({ data }) => {
      const reply = JSON.parse(data);
      pending.get(reply.id)?.(reply);
    };
    async function call(method, params = {}) {
      const id = ++sequence;
      try {
        return await new Promise((resolve, reject) => {
          const timeout = setTimeout(() => reject(Error(method + ' timed out')), 90000);
          pending.set(id, reply => {
            clearTimeout(timeout);
            if (reply.error) reject(Error(reply.error.message));
            else resolve(reply.result);
          });
          socket.send(JSON.stringify({ id, method, params }));
        });
      } finally { pending.delete(id); }
    }
    async function evaluate(expression) {
      const result = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
      return result.result.value;
    }
    const readyDeadline = Date.now() + 15000;
    while (!await evaluate('Boolean(window.runRigFixture)')) {
      if (Date.now() >= readyDeadline) throw Error('The Orbit viewer did not initialise.');
      await delay(150);
    }
    await evaluate('document.querySelector("#input").onchange=null');
    const { root } = await call('DOM.getDocument');
    const { nodeId } = await call('DOM.querySelector', { nodeId: root.nodeId, selector: '#input' });
    for (let pass = 1; pass <= passes; pass++) {
      for (const model of models) {
        const name = path.basename(model);
        try {
          await call('DOM.setFileInputFiles', { nodeId, files: [model] });
          const result = await evaluate('runRigFixture(' + motion + ',' + review + ')');
          console.log(JSON.stringify({ pass, model: name, ...result }));
        } catch (error) {
          console.log(JSON.stringify({ pass, model: name, error: error.message }));
          process.exitCode = 1;
        }
      }
    }
  } finally {
    socket?.close();
    if (chrome) chrome.kill();
    rmSync(htmlPath, { force: true });
    rmSync(scriptPath, { force: true });
  }
}
run().catch(error => { console.error(error.message); process.exitCode = 1; });
