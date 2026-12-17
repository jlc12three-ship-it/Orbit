// The three profiles share scene geometry and colour controls. Use a half-float
// target only for Cinematic. Other profiles and unsupported drivers stay RGBA8.
function qualityName13(value){
  return value==='cinematic'||value==='performance'?value:'standard';
}
function sceneTier13(){return activeTier13;}
function sceneBudget13(tier,studio,fast,w,h,canFloat){
  const cinema=tier==='cinematic'&&!studio&&!fast;
  const enhanced=tier!=='performance'&&!studio&&!fast;
  return {
    hdr:cinema&&canFloat&&w*h<=16777216,
    level:cinema?2:enhanced?1:0,
    mist:cinema||studio?16:enhanced?8:4
  };
}
// Periodic value noise shared by the overhead canopy and suspended dust.
// It is sampled in world space so moving the camera never moves the light.
function makeCanopy13(){
  const size=256,bytes=new Uint8Array(size*size*4);
  let state=1371935;
  const random=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
  const channels=new Float32Array(size*size);
  for(let n=4;n<=128;n*=2){
    const lattice=Float32Array.from({length:n*n},()=>random()-.5);
    const weight=Math.pow(4/n,.56);
    for(let j=0;j<size;j++)for(let i=0;i<size;i++){
      let x=i*n/size,y=j*n/size,u=x|0,v=y|0;
      x-=u;y-=v;x=x*x*(3-2*x);y=y*y*(3-2*y);
      const a=u,b=(u+1)%n,c=v*n,d=((v+1)%n)*n;
      channels[i+j*size]+=weight*((lattice[c+a]*(1-x)+lattice[c+b]*x)*(1-y)+(lattice[d+a]*(1-x)+lattice[d+b]*x)*y);
    }
  }
  for(let i=0;i<channels.length;i++){
    const k=i*4;
    bytes[k]=Math.round(Math.max(0,Math.min(1,.5+channels[i]*.74))*255);
    bytes[k+1]=Math.round(Math.max(0,Math.min(1,.5+channels[(i*163+917)%channels.length]*.9))*255);
    bytes[k+2]=Math.floor(random()*256);bytes[k+3]=255;
  }
  return bytes;
}
function mood13(name){
  if(['Reef','Abyss','Kelp'].includes(name))return 2;
  if(['Forest','Ruins','Swamp','Fairy','Dead'].includes(name))return 1;
  if(['Lava','Burnt'].includes(name))return 3;
  if(['Town','Sunset','Road','Sahara','Wastes'].includes(name))return 4;
  if(['Tavern','Cave'].includes(name))return 5;
  return 0;
}
if (typeof module !== 'undefined') module.exports={qualityName13,sceneBudget13,makeCanopy13,mood13};
