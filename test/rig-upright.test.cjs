'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { orbitUprightCandidates } = require('../scripts/rig-upright.cjs');

function box(x,y,z,w,d,h){
 const v=Array.from({length:8},(_,i)=>[x+((i&1)?w:-w)/2,y+((i&2)?d:-d)/2,z+((i&4)?h:-h)/2]);
 return [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]].flatMap(([a,b,c,d])=>[a,b,c,c,d,a].flatMap(i=>v[i]));
}
const figure=[...box(0,0,1.25,.75,.4,.95),...box(0,0,1.95,.32,.36,.39),...[-1,1].flatMap(s=>[...box(s*.24,0,.5,.19,.21,1),...box(s*.24,0,.065,.26,.47,.13),...box(s*.7,0,1.65,.68,.17,.12)])];


function transform(positions, fn) {
 const out = [];
 for (let i=0; i<positions.length; i+=3) out.push(...fn(...positions.slice(i,i+3)));
 return new Float32Array(out);
}

test('upright finder recovers axis-aligned ground, preserves exact axes and does not edit the source', () => {
 for (const [rotate,up] of [
  [(x,y,z)=>[x,y,z],[0,0,1]],
  [(x,y,z)=>[x,-z,y],[0,-1,0]],
  [(x,y,z)=>[x,-y,-z],[0,0,-1]],
  [(x,y,z)=>[z,y,-x],[1,0,0]]
 ]) {
  const stream=transform(figure,rotate),copy=stream.slice();
  const best=orbitUprightCandidates(stream)[0];
  assert.deepEqual(best.up,up);
  assert.equal(best.source,'axis');
  assert.ok(best.confidence>=.6);
  assert.deepEqual(copy,stream);
 }
});

test('support planes recover an oblique model after scaling, translating and reversing the face order', () => {
 const az=.79,ax=.63,s=Math.sin(az),c=Math.cos(az),u=Math.sin(ax),v=Math.cos(ax);
 const data=transform(figure,(x,y,z)=>[3+27*(c*x-s*(v*y-u*z)), -8+27*(s*x+c*(v*y-u*z)), 2+27*(u*y+v*z)]);
 const expected=[s*u,-c*u,v];
 const reversed=new Float32Array(data.length);
 for(let k=0;k<data.length;k+=9)reversed.set(data.subarray(k,k+9),data.length-9-k);
 const worker=Function('return ('+orbitUprightCandidates.toString()+')')();
 for(const input of [data,reversed]){
  const candidates=worker(input),top=candidates[0];
  assert.ok(candidates.length>1&&candidates.length<=6);
  assert.ok(candidates.every((c,i)=>c.score>=0&&c.score<=1&&c.confidence>=0&&c.confidence<=1&&(!i||c.score<=candidates[i-1].score)));
  assert.ok(top.confidence>=.6);
  assert.ok(top.up.reduce((n,x,i)=>n+x*expected[i],0)>Math.cos(.04));
 }
});

test('balanced opposite faces are ambiguous, and malformed or planar input abstains', () => {
 assert.ok(orbitUprightCandidates(box(0,0,0,1,1,1))[0].confidence<.6);
 for(const p of [null,[],[1,2,3],Array(90).fill(3),[NaN,...figure.slice(1)],transform(figure,(x,y)=>[x,y,x+y])])
  assert.deepEqual(orbitUprightCandidates(p),[]);
});
