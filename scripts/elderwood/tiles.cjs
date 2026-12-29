'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {setTimeout:pause}=require('node:timers/promises');

function validTile15(file,data){
  return data.length>10000&&data.length<12000000&&data[0]===255&&data[1]===216&&
    createHash('sha256').update(data).digest('hex')===file.sha256;
}
async function installTiles15(dir,cache,records,assets,native=false){
  await fs.mkdir(cache,{recursive:true});
  const work=[];
  for(const [name,pack] of Object.entries(records)){
    if(!/^[a-z]+$/.test(name)||pack.license!=='CC0-1.0')throw Error('Invalid material '+name);
    for(const key of ['Diffuse','nor_gl','arm']){
      const file=pack[key],id='tile15_'+name+'_'+key;
      if(!/^https:\/\/dl\.polyhaven\.org\/file\/ph-assets\/Textures\/jpg\/1k\/[a-zA-Z0-9_/-]+\.jpg$/.test(file.url)||
        !/^[a-f0-9]{64}$/.test(file.sha256))throw Error('Unrecognised tile '+id);
      work.push({file,id});
    }
  }
  const worker=async()=>{
    while(work.length){
      const {file,id}=work.shift();
      const cached=path.join(cache,file.sha256+'.jpg');
      let bytes=await fs.readFile(cached).catch(()=>null);
      if(!bytes||!validTile15(file,bytes)){
        for(let attempt=0;attempt<4;attempt++){
          try{
            const request=await fetch(file.url,{signal:AbortSignal.timeout(50000),headers:{'User-Agent':'Orbit-Desktop-Asset-Build/1.0'}});
            if(!request.ok)throw Error('HTTP '+request.status);
            const data=Buffer.from(await request.arrayBuffer());
            if(!validTile15(file,data))throw Error('Tile checksum mismatch');
            bytes=data;await fs.writeFile(cached,bytes);break;
          }catch(e){
            if(attempt===3)throw Error('Cannot verify '+id+' '+e.message);
            await pause(1200*(attempt+1));
          }
        }
      }
      const dest=id+(native?'.jpg':'.txt');
      await fs.writeFile(path.join(dir,dest),native?bytes:bytes.toString('base64'));
      assets.add(dest);
    }
  };
  await Promise.all([worker(),worker(),worker()]);
}
module.exports={installTiles15,validTile15};
