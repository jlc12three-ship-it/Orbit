const {test}=require('node:test');
const assert=require('node:assert/strict');
const {orbitPrintLayout}=require('../scripts/rig-print-layout.cjs');

function box(x,y,z,w,h,d) {
  const v=Array.from({length:8},(_,i)=>[
    x+(i&1?w:0),y+(i&2?h:0),z+(i&4?d:0)
  ]);
  const rect=(a,b,c,d)=>[...v[a],...v[b],...v[c],...v[c],...v[d],...v[a]];
  return [...rect(0,1,3,2),...rect(4,5,7,6),...rect(0,4,5,1),
    ...rect(2,6,7,3),...rect(0,2,6,4),...rect(1,3,7,5)];
}
const soup=(...pieces)=>Float32Array.from(pieces.flat());
const main=box(-1,-1,0,2,2,3);
const wings=[box(-4,-1,0,1.7,3,.3),box(2.3,-1,0,1.7,3,.3)];

test('spaced pairs and groups are detected in the standalone renderer function',()=>{
  const detect=Function('return ('+orbitPrintLayout.toString()+')')();
  const raw=soup(main,...wings);
  const two=detect(soup(...wings),[0,0,1]);
  assert.equal(two.pieces,2);
  assert.equal(typeof two.reason,'string');
  assert.equal(detect(raw).pieces,3);
  const spun=new Float32Array(raw.length);
  for(let i=0;i<raw.length;i+=3){
    const x=raw[i],y=raw[i+1],z=raw[i+2];
    spun[i]=4*x+12;
    spun[i+1]=4*(.6*y-.8*z)-7;
    spun[i+2]=4*(.8*y+.6*z)+23;
  }
  assert.equal(detect(spun,[0,-.8,.6]).pieces,3);
  const reversed=[];
  for(let i=spun.length-9;i>=0;i-=9)reversed.push(...spun.subarray(i,i+9));
  assert.equal(detect(reversed,[0,-.8,.6]).pieces,3);
});

test('adjacent shells, vertically stacked parts and small detached details do not make a print kit',()=>{
  assert.equal(orbitPrintLayout(soup(main,box(-1,-1,3.002,2,2,1))),null);
  assert.equal(orbitPrintLayout(soup(main,box(-1,-1,6,2,2,2))),null);
  assert.equal(orbitPrintLayout(soup(main,box(-8,0,2,.1,.1,.1))),null);
  assert.equal(orbitPrintLayout(soup(main,box(-1.01,-1.01,0,2.02,2.02,3))),null);
});

test('thin geometry connecting separate volumes is kept by triangle coverage',()=>{
  const bridge=box(-3,0,.1,6,.01,.01);
  assert.equal(orbitPrintLayout(soup(main,...wings,bridge)),null);
});

test('invalid and collapsed soups abstain without allocating a grid',()=>{
  for (const raw of [undefined,[],new Float32Array(10),new Float32Array(54),main.map(()=>NaN)])
    assert.equal(orbitPrintLayout(raw),null);
  for (const up of [null,[1],[Infinity,0,0],[0,0,0]])
    assert.equal(orbitPrintLayout(soup(main,...wings),up),null);
});
