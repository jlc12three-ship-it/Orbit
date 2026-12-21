'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

// Exercise the bundled Three types before the viewer touches the DOM.
// The Gothic arch in Ruins is a separate detail layer with its own budget.
const read=file=>fs.readFileSync(require.resolve(file),'utf8');
const runtime=read('../renderer/viewer-runtime.js');
const marker=runtime.indexOf('var Qt=i=>document.getElementById(i)');
assert.ok(marker>0);
const {built15,ri}=vm.runInNewContext(
  runtime.slice(0,marker)+read('../scripts/elderwood/built.cjs')+';return {built15,ri};})()',
  {TextDecoder,TextEncoder,ruin15(){}});

// Scene name, triangle budget, max material batches and required texture.
for(const [name,limit,draws,tile] of [
  ['Town',5500,3,'wood'],['Road',2500,4,'wood'],['Tavern',4300,4,'wood'],
  ['Ruins',1400,1,'stone'],['Cave',3200,2,'basalt']
]){
  test(name+' dressing respects geometry, texture and model clearance budgets',()=>{
    const stats={},group=new ri(),requested=new Set();
    const maps=new Proxy({}, {get(_,key){requested.add(key);return {map:{}};}});
    built15({group,name,stats,maps,ground:(x,z)=>.05*Math.sin(x+z)});
    assert.deepEqual([...requested],[tile]);
    assert.ok(group.children.length>0&&group.children.length<=draws);
    let triangles=0;
    for(const {geometry,material} of group.children){
      const {position,uv,color,normal}=geometry.attributes;
      const indices=geometry.index;
      assert.ok(indices.count>0&&indices.count%3===0);
      assert.ok(indices.array.every(i=>i<position.count));
      triangles+=indices.count/3;
      // Only textured surfaces require UV buffers.
      assert.equal(Boolean(uv),Boolean(material.map));
      for(const attribute of [position,normal,color,...(uv?[uv]:[])]){
        assert.equal(attribute.count,position.count);
        assert.ok(attribute.array.every(Number.isFinite));
      }
      // The dressing is authored in a camera-aligned frame. Requiring each
      // triangle to lie on one side also catches faces spanning the model.
      for(let i=0;i<indices.count;i+=3){
        const a=position.getX(indices.getX(i)),side=Math.sign(a);
        assert.ok(side*a>1.5);
        assert.ok(side*position.getX(indices.getX(i+1))>1.5);
        assert.ok(side*position.getX(indices.getX(i+2))>1.5);
      }
    }
    assert.equal(stats.built.draws,group.children.length);
    assert.equal(stats.built.triangles,triangles);
    assert.ok(triangles<=limit,`${name} used ${triangles} triangles`);
  });
}
