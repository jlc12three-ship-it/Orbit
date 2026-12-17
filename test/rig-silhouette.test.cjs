const assert=require('node:assert/strict');
const test=require('node:test');
const {orbitAnatomyVotes: votes}=require('../scripts/rig-silhouette.cjs');

// Deliberately give the silhouettes very little vertex evidence. None of the
// long rectangular limb facets has an endpoint in a detection band.
function box(out,x,y,z,w,d,h) {
  const p=Array.from({length:8},(_,i)=>[x+(i&1?w:-w)/2,y+(i&2?d:-d)/2,z+(i&4?h:-h)/2]);
  for(const [a,b,c,e] of [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]])
    out.push(...p[a],...p[b],...p[c], ...p[a],...p[c],...p[e]);
}
function biped(){
  const out=[];
  for(const x of [-.14,.14])box(out,x,0,.23,.087,.10,.46);
  box(out,0,0,.56,.40,.21,.32);
  box(out,0,0,.86,.26,.27,.28);
  box(out,0,0,.68,1.5,.11,.09);
  // A small irregularity at one boot must not force a new profile.
  box(out,.21,0,.04,.03,.03,.025);
  return out;
}
function animal({tail=false,width=.36,face=true}={}){
  const out=[];
  for(const x of [-width/2,width/2])for(const y of [-.38,.38])box(out,x,y,.25,.10,.10,.50);
  box(out,0,0,.52,width+.08,.88,.38);
  if(face)box(out,0,.49,.77,.25,.24,.46);
  if(tail)box(out,0,-.62,.61,.058,.45,.15);
  return out;
}
function rotate(triangles,angle,roll,scale){
  const out=[];
  for(let i=0;i<triangles.length;i+=3){
    const [x,y,z]=triangles.slice(i,i+3);
    const lateral=x*Math.cos(angle)-y*Math.sin(angle);
    const along=x*Math.sin(angle)+y*Math.cos(angle);
    out.push(10+lateral*scale, -3+(along*Math.cos(roll)-z*Math.sin(roll))*scale,
             5+(along*Math.sin(roll)+z*Math.cos(roll))*scale);
  }
  return [Float32Array.from(out),[0,-Math.sin(roll),Math.cos(roll)]];
}
test('separate lower silhouettes survive wide raised arms, axis changes and reversed faces',()=>{
  const data=biped();
  for(let i=0;i<13;i++){
    const [soup,up]=rotate(data,i*.312,i*.531,[.12,1,8][i%3]);
    const r=votes(soup,up);
    assert.ok(r.biped>=.8);
    assert.equal(r.quadruped,0);
    assert.equal(r.tail,.5);
    const reversed=[];
    for(let j=soup.length-9;j>=0;j-=9)reversed.push(...soup.slice(j,j+9));
    assert.deepEqual(votes(Float32Array.from(reversed),up),r);
  }
});
test('distinguishes a rear extension from a broad rump after arbitrary tilt and yaw',()=>{
  for(let i=0;i<11;i++)for(const tail of [false,true]){
    const [soup,up]=rotate(animal({tail}),.38*i,.72*i,1+i*.5);
    const r=votes(soup,up);
    assert.ok(r.quadruped>=.8);
    assert.equal(r.biped,0);
    assert.ok(tail?r.tail>=.8:r.tail<=.18, JSON.stringify(r));
    const dir=[-Math.sin(.38*i),Math.cos(.38*i)*Math.cos(.72*i),Math.cos(.38*i)*Math.sin(.72*i)];
    assert.ok(r.front.reduce((v,d,k)=>v+d*dir[k],0)>.98);
  }
});
test('narrow haunches and uncertain front direction cannot disprove a short tail',()=>{
  for(const p of [animal({width:.15}),animal({face:false})]){
    const r=votes(Float32Array.from(p));
    assert.equal(r.tail,.5);
    assert.ok(r.quadruped>=.8);
  }
});
test('a fused base and eight-legged creature stay undecided',()=>{
  const base=[];box(base,0,0,.5,.6,.6,1);
  const radial=[];
  for(let i=0;i<8;i++)box(radial,.75*Math.sin(i*Math.PI/4),.75*Math.cos(i*Math.PI/4),.27,.1,.1,.54);
  box(radial,0,0,.7,1.56,1.56,.6);
  for(const p of [base,radial]){
    const r=votes(Float32Array.from(p));
    assert.equal(r.biped,0);
    assert.equal(r.quadruped,0);
    assert.equal(r.tail,.5);
  }
});
test('bad data abstains and serialized scanner gives the same answer',()=>{
  const fn=Function('return ('+votes.toString()+')')();
  const a=Float32Array.from(animal());
  assert.deepEqual(fn(a),votes(a));
  assert.equal(fn(a,[0,0,0]).quadruped,0);
  a[9]=NaN;
  for(const data of [a,new Float32Array(9),new Float32Array(8),null]){
    assert.deepEqual([fn(data).biped,fn(data).quadruped,fn(data).tail],[0,0,.5]);
  }
});
