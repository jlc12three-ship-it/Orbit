const fs = require('node:fs');

module.exports = function prepareCinemaExport(source) {
  function edit(before, after) {
    const index = source.indexOf(before);
    if (index < 0 || source.indexOf(before, index + before.length) >= 0) {
      throw Error('Could not locate Orbit Cinema export section: ' + before);
    }
    source = source.slice(0, index) + after + source.slice(index + before.length);
  }
  const helpers = fs.readFileSync(require.resolve('./cinema-export.cjs'), 'ascii').split('if (typeof module')[0];
  edit('function webm88(frames,w,h,codec,duration){', helpers + 'function webm88(w,h,codec,duration){');
  const start = source.indexOf(' let clusters=[],blocks=[],start=0;');
  const end = source.indexOf('\n}\nasync function offline88', start);
  if (start < 0 || end < 0) throw Error('Could not locate Orbit WebM muxer.');
  edit(source.slice(start, end), ` const clusters=[];
 let blocks=[],start=0,blockBytes=0;
 function flush(){
  if(!blocks.length)return;
  const timecode=u(0xe7,start);
  clusters.push(new Blob([uint(0x1f43b675),size(timecode.length+blockBytes),timecode,...blocks]));
  blocks=[];blockBytes=0;
 }
 return {
  add(frame){
   const time=Math.round(frame.timestamp/1000);
   if(!blocks.length||time-start>=2000&&frame.type==='key'){flush();start=time;}
   const d=time-start;
   const metadata=Uint8Array.of(0x81,(d>>8)&255,d&255,frame.type==='key'?128:0);
   const data=new Uint8Array(frame.byteLength);
   frame.copyTo(data);
   const block=new Blob([uint(0xa3),size(metadata.length+data.length),metadata,data]);
   blockBytes+=block.size;blocks.push(block);
  },
  finish(){
   flush();
   return new Blob([header,uint(0x18538067),Uint8Array.of(0x01,255,255,255,255,255,255,255),info,tracks,...clusters],{type:'video/webm'});
  }
 };`);
  edit('async function offline88(w,h,duration,speed,status){', 'async function offline88(w,h,duration,speed,status,signal){');
  edit("(await VideoEncoder.isConfigSupported(c)).supported", "(await waitForCinemaExport(VideoEncoder.isConfigSupported(c),signal,10000,'Encoder configuration timed out.')).supported");
  edit("}catch(e){}}if(!config)return null;", "}catch(e){signal.throwIfAborted();}}if(!config)return null;");
  edit(" let frames=[],failure=null;const enc=new VideoEncoder({output:c=>{let data=new Uint8Array(c.byteLength);c.copyTo(data);frames.push({timestamp:c.timestamp,key:c.type==='key',data})},error:e=>failure=e});",
    ` signal.throwIfAborted();
 const count=Math.max(1,Math.round(duration*60));
 const video=webm88(w,h,config.codec==='vp8'?'V_VP8':'V_VP9',count/60);
 const budget=cinemaExportBudget();
 let failure=null,encoded=0;
 const enc=new VideoEncoder({output:chunk=>{
  if(signal.aborted||failure)return;
  try{budget.add(chunk.byteLength+16);video.add(chunk);encoded++;}catch(error){failure=error;}
 },error:error=>{failure=error;}});`);
  edit('enc.configure(config);const count=Math.max(1,Math.round(duration*60));', 'enc.configure(config);');
  edit('for(let i=0;i<count;i++){if(video85cancel)return null;if(failure)throw failure;', 'for(let i=0;i<count;i++){if(video85cancel)return null;signal.throwIfAborted();if(failure)throw failure;');
  edit('while(enc.encodeQueueSize>6){await new Promise(r=>setTimeout(r,4));if(failure)throw failure;if(video85cancel)return null}', 'await waitForCinemaQueue(enc,signal,()=>failure);');
  edit("await enc.flush();if(failure)throw failure;return webm88(frames,w,h,config.codec==='vp8'?'V_VP8':'V_VP9',count/60)", "await waitForCinemaExport(enc.flush(),signal,120000,'Video encoder finalisation timed out.');if(failure)throw failure;if(encoded!==count)throw Error('The encoder did not produce every requested frame.');return video.finish()");
  edit('function renderExportIdle(elapsed){', 'function renderExportIdle(elapsed){\n renderWeatherExport16(elapsed);');
  edit('let video85active=false,video85cancel=false;', `let video85active=false,video85cancel=false,cinemaCancellation;
window.addEventListener('orbit-graphics-lost',()=>{if(video85active)cinemaCancellation?.abort(Error('The graphics context was lost during export. Try again after graphics recover.'));});`);
  edit('if(video85active){video85cancel=true;return;}', 'if(video85active){video85cancel=true;cinemaCancellation?.abort();return;}');
  edit("orbit60Stop();const base=orbit60Capture(),oldRatio=Dn.getPixelRatio(),oldAspect=mi.aspect,oldAuto=Yi.autoRotate,oldEnabled=Yi.enabled,oldLoop=Qt('loop60').checked;",
    `const cameraBeforeExport=orbit60Capture(),rotationBeforeExport=mi.quaternion.clone();
 const oldRatio=Dn.getPixelRatio(),oldAspect=mi.aspect,oldAuto=Yi.autoRotate,oldEnabled=Yi.enabled,oldLoop=Qt('loop60').checked;
 let base;`);
  edit("let stream,rec,finished;video85active=true;video85cancel=false;button.textContent='Cancel export';",
    "let stream,rec,finished,recordingError,stopping=false,weatherExport=false,nativeVideoLease=false;const budget=cinemaExportBudget();cinemaCancellation=new AbortController();const signal=cinemaCancellation.signal;video85active=true;video85cancel=false;button.textContent='Cancel export';");
  edit("if(Math.max(w,h)>Dn.capabilities.maxTextureSize)", "if(window.orbitNativeSave?.beginVideo){nativeVideoLease=await window.orbitNativeSave.beginVideo();signal.throwIfAborted();}if(!Number.isFinite(duration)||duration<=0||duration>144||!Number.isFinite(speed)||speed<.25||speed>3.38||![1080,2160].includes(h))throw Error('Invalid export settings.');orbit60Stop();base=orbit60Capture();weatherExport=true;beginWeatherExport16();if(Math.max(w,h)>Dn.capabilities.maxTextureSize)");
  edit('await offline88(w,h,duration,speed,status)', 'await offline88(w,h,duration,speed,status,signal)');
  edit("if(video85cancel){status.textContent='Export cancelled';return;}if(offline)","if(video85cancel){status.textContent='Export cancelled';return;}signal.throwIfAborted();if(offline)");
  edit("if(offline){const url=URL.createObjectURL(offline),a=document.createElement('a');a.href=url;a.download=Ih+'-'+mode.toLowerCase().replace(/ /g,'-')+'.webm';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);status.textContent='Video exported Â· 60 FPS';return;}", "if(offline){signal.throwIfAborted();status.textContent='Saving video...';const result=await saveOrbitBlob(offline,Ih+'-'+mode.toLowerCase().replace(/ /g,'-')+'.webm','video',signal,(bytes,total)=>{status.textContent='Saving video... '+Math.floor(bytes/total*100)+'%';});status.textContent=cinemaSavedMessage(result,true);return;}");
  edit("finished=new Promise((resolve,reject)=>{rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};rec.onstop=resolve;rec.onerror=e=>reject(e.error||Error('Recording failed'));});",
    `finished=new Promise(resolve=>{
  rec.ondataavailable=event=>{
   if(!event.data.size||recordingError||signal.aborted)return;
   try{budget.add(event.data.size);chunks.push(event.data);}
   catch(error){recordingError=error;if(rec.state!=='inactive')rec.stop();}
  };
  rec.onstop=()=>{if(!stopping&&!signal.aborted&&!recordingError)recordingError=Error('Video recording stopped early.');resolve();};
  rec.onerror=event=>{recordingError=event.error||Error('Recording failed');resolve();};
 });`);
  edit("while(!video85cancel){await new Promise(r=>requestAnimationFrame(r));const elapsed=", "while(!video85cancel&&!recordingError){await waitForCinemaExport(new Promise(r=>requestAnimationFrame(r)),signal,30000,'The graphics frame timed out.');const elapsed=");
  edit(' rec.stop();await finished;', " stopping=true;if(rec.state!=='inactive')rec.stop();await waitForCinemaExport(finished,signal,30000,'Video recording did not finish.');if(recordingError)throw recordingError;");
  edit("if(!video85cancel){const blob=new Blob(chunks,{type:rec.mimeType}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=Ih+'-'+mode.toLowerCase().replace(/ /g,'-')+'.'+(rec.mimeType.includes('mp4')?'mp4':'webm');a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);status.textContent='Video exported';}", "if(!video85cancel){const blob=new Blob(chunks,{type:rec.mimeType});if(!blob.size)throw Error('The encoder produced an empty video.');status.textContent='Saving video...';const result=await saveOrbitBlob(blob,Ih+'-'+mode.toLowerCase().replace(/ /g,'-')+'.'+(rec.mimeType.includes('mp4')?'mp4':'webm'),'video',signal,(bytes,total)=>{status.textContent='Saving video... '+Math.floor(bytes/total*100)+'%';});status.textContent=cinemaSavedMessage(result,false);}");
  edit("}catch(e){status.textContent='Export failed: '+e.message;}finally{if(rec&&rec.state!=='inactive')rec.stop();stream?.getTracks().forEach(t=>t.stop());orbit60Stop();Qt('loop60').checked=oldLoop;Yi.autoRotate=oldAuto;Yi.enabled=oldEnabled;Dn.setPixelRatio(oldRatio);Dn.setSize($n.clientWidth,$n.clientHeight);mi.aspect=oldAspect;mi.updateProjectionMatrix();controls.forEach(e=>e.disabled=false);video85active=false;",
    `}catch(e){status.textContent=video85cancel?'Export cancelled':'Export failed: '+e.message;}finally{
 const cleanupError=runCinemaCleanup([
 ()=>{stopping=true;if(rec&&rec.state!=='inactive')rec.stop();},
 ()=>stream?.getTracks().forEach(track=>{try{track.stop();}catch{}}),
 ()=>orbit60Stop(),
 ()=>{Qt('loop60').checked=oldLoop;Yi.enabled=oldEnabled;Yi.autoRotate=oldAuto;},
 ()=>{mi.position.copy(cameraBeforeExport.p);Yi.target.copy(cameraBeforeExport.t);mi.quaternion.copy(rotationBeforeExport);mi.fov=cameraBeforeExport.f;},
 ()=>{Dn.setPixelRatio(oldRatio);Dn.setSize($n.clientWidth,$n.clientHeight);},
 ()=>{mi.aspect=oldAspect;mi.updateProjectionMatrix();mi.updateMatrixWorld();},
 ()=>{if(poseIdle){applyPoseFrame(poseIdle.seconds,false);poseIdle.last=performance.now();}},
 ()=>{if(weatherExport)endWeatherExport16();},
 ]);
 if(nativeVideoLease){try{await window.orbitNativeSave.endVideo();}catch{}}
 controls.forEach(e=>e.disabled=false);video85active=false;cinemaCancellation=null;
 if(cleanupError)status.textContent+=' Viewer restoration needs attention; save your work and restart Orbit.';`);
  return source;
};
