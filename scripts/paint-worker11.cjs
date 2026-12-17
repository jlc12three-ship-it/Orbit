// One analysis per mesh revision. Keep large maps on the worker, not the DOM.
// Transfer only the requested mask or completed layer. Never transfer a live
// geometry attribute or the user's selection.
function paintTask11(input,state) {
  if(input.type==='init'){
    state.positions=input.positions;
    state.index=input.index;
    state.partition=null;
    state.maps=analyseSurface11(input.positions,input.index);
    return {};
  }
  if(!state.maps) throw Error('Surface unavailable. Try again.');
  if(input.type==='analyse'){
    const map=detectParts12({...input.hints,positions:state.positions,index:state.index});
    state.partition=map;
    // Preserve the worker's IDs. The UI uses a separate copy for hit testing.
    return {ids:map.ids.slice(),parts:map.parts,signature:map.signature};
  }
  if(input.type==='mask'){
    const mask=input.mode==='edges' ? state.maps.ridge.slice() :
      reliefMask11(input.mode,state.maps,input.detail);
    return {mask};
  }
  let partition=null;
  if(input.type==='parts'){
    const map=state.partition;
    if(!map||map.signature!==input.signature||map.parts.length!==input.looks?.length)
      throw Error('Part map changed. Analyse again.');
    partition={...map,looks:input.looks,only:input.only};
  }
  const count=state.positions.length/3;
  const layer={a:new Float32Array(4*count),finish:new Float32Array(3*count)};
  const affected=finishLayer11(layer,state.positions,state.maps,input.look,input.settings,input.selection,partition);
  return {...layer,affected};
}

function paintWorker11() {
  const state={};
  self.onmessage=({data})=>{
    try{
      const result=paintTask11(data.input,state);
      self.postMessage({id:data.id,result},Object.values(result).filter(ArrayBuffer.isView).map(v=>v.buffer));
    }catch(error){self.postMessage({id:data.id,error:String(error.message||error)});}
  };
}

function startPaintThread11(){
  const code=[analyseSurface11,finishLayer11,reliefMask11,classifyShell12,classifyRig12,classifyShape12,detectParts12,paintTask11].join('\n')+'\n('+paintWorker11+')();';
  const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
  let worker;
  try{worker=new Worker(url);}
  finally{URL.revokeObjectURL(url);}
  let serial=0,closed=false;
  const waiting=new Map();
  function close(message='Model changed.'){
    if(closed)return;
    closed=true;worker.terminate();
    for(const job of waiting.values())job.reject(Error(message));
    waiting.clear();
  }
  worker.onerror=e=>{e.preventDefault();close('Surface analysis stopped. Try a smaller model.');};
  worker.onmessageerror=()=>close('Could not read the surface result.');
  worker.onmessage=({data})=>{
    const job=waiting.get(data.id);if(!job)return;
    waiting.delete(data.id);
    if(data.error)job.reject(Error(data.error));else job.resolve(data.result);
  };
  function run(input,transfer=[]){
    return new Promise((resolve,reject)=>{
      if(closed)return reject(Error('Reopen Paint to try again.'));
      const id=++serial;
      worker.postMessage({id,input},transfer);
      waiting.set(id,{resolve,reject});
    });
  }
  return {run,close};
}

let paintSurface11=null;
function releaseSurface11(){
  paintSurface11?.thread.close();
  paintSurface11=null;
}
function surfaceFor11(geometry){
  const p=geometry.getAttribute('position'), idx=geometry.index;
  const prev=paintSurface11;
  if(prev&&prev.geometry===geometry&&prev.p===p&&prev.index===idx&&
     prev.version===p.version&&prev.indexVersion===idx?.version)return prev;
  releaseSurface11();
  if(p.count>3000000 || (idx && idx.count>9000000))
    throw Error('Surface detail supports up to 3 million vertices and 3 million triangles.');
  const positions=p.array.slice(0,p.count*3), index=idx?idx.array.slice(0,idx.count):null;
  let thread;
  try{thread=startPaintThread11();}
  catch(error){
    // Small meshes remain usable in embedded viewers without worker support.
    if(p.count>350000 || (idx&&idx.count>1050000))throw Error('Enable web workers for detailed models.');
    const state={};
    thread={run:async input=>paintTask11(input,state),close(){}};
  }
  const ready=thread.run({type:'init',positions,index},index?[positions.buffer,index.buffer]:[positions.buffer]);
  return paintSurface11={geometry,p,index:idx,version:p.version,indexVersion:idx?.version,thread,ready};
}

async function surfaceJob11(input,current){
  const session=surfaceFor11(pi.geometry);
  try{
    await session.ready;
    if(!current()||session!==paintSurface11)return null;
    const result=await session.thread.run(input);
    if(!current()||session!==paintSurface11)return null;
    if(session.p!==pi.geometry.getAttribute('position')||session.version!==session.p.version||
       session.index!==pi.geometry.index||session.indexVersion!==session.index?.version)
      throw Error('Model moved. Pause motion and preview again.');
    return result;
  }catch(error){
    if(paintSurface11===session)releaseSurface11();
    throw error;
  }
}
