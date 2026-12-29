'use strict';
// Build the working sizes once. The high-resolution files are copied byte
// for byte, including panoramas, so a secondary size can always fall back.
const fs = require('node:fs/promises');
const path = require('node:path');
const {createHash} = require('node:crypto');
const tiers = [2048,1024];
const options = {quality:92, effort:3, smartSubsample:true};
async function buildPhotos21(dir,cache,assets) {
  const sharp = require('sharp');
  await fs.mkdir(cache,{recursive:true});
  const queue = [...assets].filter(s=>/^ph-[\w-]+\.txt$/.test(s));
  const write = async (name,bytes) => {
    await fs.writeFile(path.join(dir,name),bytes);
    assets.add(name);
  };
  async function worker(){
    while(queue.length){
      const file=queue.shift(),id=file.slice(0,-4);
      const input = Buffer.from(await fs.readFile(path.join(dir,file),'ascii'),'base64');
      const photo = sharp(input,{failOn:'error'});
      const {width,height,format} = await photo.metadata();
      if(format!=='webp'||width!==4096||![2048,4096].includes(height))throw Error('Unexpected source photo: '+id);
      await write(id+'.webp',input);
      if(height===4096){
        const hash=createHash('sha256').update(input).update(JSON.stringify(options)).update(sharp.versions.sharp).digest('hex');
        for(const size of tiers){
          const cached=path.join(cache,hash+'-'+size+'.webp');
          let data;
          try {
            data=await fs.readFile(cached);
            const meta=await sharp(data).metadata();
            if(meta.width!==size||meta.height!==size||meta.format!=='webp')data=null;
          }catch{data=null}
          if(!data){
            data=await photo.clone().resize(size,size,{kernel:'lanczos3'}).webp(options).toBuffer();
            await fs.writeFile(cached,data);
          }
          await write(id+'-'+size+'.webp',data);
        }
      }
      // Never ship both a binary photo and a base64 text copy of it.
      assets.delete(file);
    }
  }
  await Promise.all([worker(),worker()]);
}
module.exports={buildPhotos21};
