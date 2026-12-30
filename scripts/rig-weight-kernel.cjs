const { buildRigVolume, buildRigGeodesics, applyRigGeodesics } = require('./rig-volume.cjs');
const {orbitTrimWeights}=require('./rig-trim.cjs');
const {orbitAnimalWeights}=require('./rig-animal.cjs');
const {orbitRegionWeights}=require('./rig-region.cjs');
const {orbitAtlasWeights}=require('./rig-atlas-motion.cjs');
const { orbitBasicWeights } = require('./rig-basic-idle.cjs');

const {orbitBipedSkin6}=require('./rig-biped6.cjs');
const {orbitQuadSkin6}=require('./rig-quad6.cjs');
const {orbitMultiSkin6}=require('./rig-multi6.cjs');
function computeRigWeights(input, onProgress) {
 if(input.activeRig==='anatomy'&&input.atlas?.lower){
  const a=input.atlas,l=a.lower;
  const base={...a,nodes:l.originalNodes||a.nodes.slice(0,l.start),lower:null};
  const skin=computeRigWeights({...input,atlas:base},onProgress);
  if(l.kind==='Biped')return orbitBipedSkin6(input,skin);
  if(l.kind==='Quadruped')return orbitQuadSkin6(input,skin);
  return orbitMultiSkin6(input,skin);
 }
 if(input.activeRig==='anatomy'&&input.atlas?.key==='animal')return orbitAnimalWeights(input);
 if(input.activeRig==='anatomy'&&input.atlas?.trim){
  const a=input.atlas;
  const skin=orbitAtlasWeights({...input,atlas:{...a,nodes:a.nodes.slice(0,a.trim.start)}});
  return orbitTrimWeights(input,skin);
 }
 if(input.activeRig==='anatomy'&&input.atlas)return input.atlas.v3?orbitRegionWeights(input):orbitAtlasWeights(input);
 if(input.activeRig==='basic'&&input.basicRig)return orbitBasicWeights(input.rest,input.basicRig,input.rigidOwners);
 const { vertexCount, rest, rigidOwners, joints, jointCount, parents, activeRig, span, segments, up, headForward, headHeight, headDepth, armJoints, armChains, headJoints, tailJoints, torsoJoints, planted, legIsolation, thighGate, shinGate, footwear, availableLegSegments }=input;
 const soft=Math.max(span*span*.00035,1e-12);
 const smooth=v=>{const t=Math.max(0,Math.min(1,v));return t*t*(3-2*t);};
 const owners=new Uint8Array(vertexCount*4),weights=new Float32Array(vertexCount*4);
 const distances=new Float64Array(jointCount),ranking=new Int8Array(4);
 // A null precomputed volume is a deliberate fallback. A caller with only
 // triangle soup can omit rigVolume and have the worker construct it.
 const volume=input.useVolume===true
  ? (input.rigVolume===undefined?buildRigVolume(rest,input.index):input.rigVolume)
  : null;
 const field=volume?buildRigGeodesics(volume,segments,jointCount):null;
 let influenced=0;
 const progressStep=Math.max(1,Math.floor(vertexCount/20));
 let nextProgress=progressStep;
 for(let vertex=0;vertex<vertexCount;vertex++){
  if(onProgress&&vertex===nextProgress){
   onProgress(Math.floor(100*vertex/vertexCount));
   nextProgress+=progressStep;
  }
  const rigid=rigidOwners[vertex];
  const slot=vertex*4;
  if(rigid>=0){owners[slot]=rigid;weights[slot]=1;continue;}
  const offset=vertex*3;
  distances.fill(Infinity);ranking.fill(-1);
  const height=up?rest[offset]*up.x+rest[offset+1]*up.y+rest[offset+2]*up.z:Infinity;
  if(legIsolation&&height<planted){
   let nearest=footwear[0],distance=Infinity;
   for(const foot of footwear){
    const p=foot.point,d=(rest[offset]-p.x)**2+(rest[offset+1]-p.y)**2+(rest[offset+2]-p.z)**2;
    if(d<distance){distance=d;nearest=foot;}
   }
   owners[slot]=nearest.i;owners[slot+1]=nearest.j;
   weights[slot+1]=Math.max(0,Math.min(.5,(height-(nearest.point.x*up.x+nearest.point.y*up.y+nearest.point.z*up.z))/(span*.085)));
   weights[slot]=1-weights[slot+1];
   continue;
  }
  const candidates=availableLegSegments.length&&height<thighGate?availableLegSegments:segments;
  for(const {i,start,delta,len} of candidates){
   if(legIsolation&&height<shinGate&&(i===17||i===18))continue;
   const x=rest[offset]-start.x,y=rest[offset+1]-start.y,z=rest[offset+2]-start.z;
   // Keep the endpoints distinct so adjoining joints don't tie at the pivot.
   const t=len?Math.max(.12,Math.min(.88,(x*delta.x+y*delta.y+z*delta.z)/len)):0;
   const distance=(x-delta.x*t)**2+(y-delta.y*t)**2+(z-delta.z*t)**2;
   distances[i]=Math.min(distances[i],distance);
  }
  if(field&&applyRigGeodesics(field,rest,offset,distances))influenced++;
  if(headForward){
   const depth=rest[offset]*headForward.x+rest[offset+1]*headForward.y+rest[offset+2]*headForward.z-headDepth;
   const armDistance=Math.sqrt(Math.min(distances[3],distances[4],distances[5],distances[6],distances[7],distances[8],distances[19],distances[20]));
   const wristDistance=Math.sqrt(Math.min(distances[5],distances[8],distances[19],distances[20]));
   const headDistance=Math.sqrt(distances[2]);
   // Exclude the neck and head from the influence of a hand raised next to the face.
   const wristIsolation=smooth((headDistance-wristDistance-span*.022)/(span*.09))
    *(1-smooth((wristDistance-span*.025)/(span*.10)));
   if(wristIsolation>.999){
    for(const i of headJoints)distances[i]=Infinity;
   }else if(wristIsolation>0){
    for(const i of headJoints)distances[i]/=(1-wristIsolation)**4;
   }
   if(wristIsolation>0){
    const chain=distances[5]<distances[8]?armChains[0]:armChains[1];
    for(const i of torsoJoints)if(!chain.includes(i)&&!headJoints.includes(i))
     distances[i]/=(1-wristIsolation*.97)**2;
   }
   // Fade smoothly into rigid head motion across the neck and away from the arms.
   const headBias=smooth((height-headHeight+span*.047)/(span*.063))
    *(1-smooth((Math.abs(depth)-span*.075)/(span*.065)))
    *smooth((armDistance/span-.035)/.065)*(1-wristIsolation);
   if(headBias>.998){owners[slot]=2;weights[slot]=1;continue;}
   distances[2]*=(1-headBias)**4;
   for(const i of armJoints)distances[i]/=(1-headBias)**2;
  }
  if(tailJoints.length>=2){
   // This is a per-vertex hot path. Avoid two short-lived arrays and
   // argument spreads for every vertex without changing the weight formula.
   let tailDistance=Infinity,bodyDistance=Infinity;
   for(const i of tailJoints)tailDistance=Math.min(tailDistance,distances[i]);
   for(const i of torsoJoints)bodyDistance=Math.min(bodyDistance,distances[i]);
   // Keep distant tail vertices on the tail chain and leave a blend at the root.
   const isolation=Math.max(0,Math.min(1,(Math.sqrt(bodyDistance)-Math.sqrt(tailDistance))/(span*.09)));
   if(isolation>0)for(const i of torsoJoints)distances[i]=isolation===1?Infinity:distances[i]/(1-isolation)**2;
  }
  for(const {i} of joints){
   if(!Number.isFinite(distances[i]))continue;
   for(let j=0;j<4;j++){
    if(ranking[j]>=0&&distances[ranking[j]]<=distances[i])continue;
    for(let z=3;z>j;z--)ranking[z]=ranking[z-1];
    ranking[j]=i;break;
   }
  }
  const first=ranking[0]>=0?ranking[0]:joints[0].i;
  let sum=0;
  for(let j=0;j<4;j++){
   const joint=ranking[j];if(joint<0)break;
   const adjacent=parents[first]===joint||parents[joint]===first;
   const score=(activeRig==='humanoid'||j===0||adjacent?1:.32)/(soft+distances[joint])**1.65;
   owners[slot+j]=joint;weights[slot+j]=score;sum+=score;
  }
  if(!sum){owners[slot]=first;weights[slot]=1;}
  else for(let j=0;j<4;j++)weights[slot+j]/=sum;
 }
 if(input.useVolume===true)return {owners,weights,volumeStats:{
  occupied:volume?.count??0,seeded:field?.seeded??0,influenced
 }};
 return {owners,weights};
}

if (typeof module !== "undefined" && module.exports) module.exports = {computeRigWeights};
