// Run against a local folder after preparing the renderer. Inputs stay local.
const { spawn } = require('node:child_process');
const { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { setTimeout: delay } = require('node:timers/promises');

async function run() {
  const args = process.argv.slice(2);
  const motion = args.includes('--motion');
  const [folder, repeat = '1'] = args.filter(argument => argument !== '--motion');
  const passes = Number(repeat);
  if (!folder || !Number.isSafeInteger(passes) || passes < 1) {
    throw Error('Usage: node scripts/rig-fixtures.cjs <model-folder> [passes] [--motion]');
  }
  const models = readdirSync(folder, { withFileTypes: true })
    .filter(entry => entry.isFile() && /\.(obj|stl)$/i.test(entry.name))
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
    const hook = `window.runRigFixture=async(motion)=>{
 Dn.setAnimationLoop(null);
 const input=Qt('input'),file=input.files[0];
 input.value='';
 orbit56Workspace('viewer');
 const environmentField=Qt('env122');
 environmentField.value='Studio';
 environmentField.dispatchEvent(new Event('change'));
 if(!await Uh(file))throw Error(Qt('error').textContent||'Model import failed');
 orbit56Workspace('pose');
 poseField('rig').value='auto';
 const started=performance.now();
 startPoseGuide(true);
 const result={triangles:Ph,profile:hasPoseJoints()?activeRig:null,joints:poseJoints.filter(j=>j.point).length,
  review:[...autoRigReview].map(rigName),milliseconds:Math.round(performance.now()-started),
  status:posePanel.querySelector('.poseStatus').textContent};
 if(!motion)return result;
 if(!result.profile)return {...result,motion:'no guide'};
 if(Ph>posePreviewTriangleLimit)return {...result,motion:'above preview limit'};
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
          const result = await evaluate('runRigFixture(' + motion + ')');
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
