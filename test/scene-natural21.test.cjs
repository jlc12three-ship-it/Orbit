'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

// Exercise the same indexed meshes as the viewer, without opening a window.
const read=id=>fs.readFileSync(require.resolve(id),'utf8');
const runtime=read('../renderer/viewer-runtime.js');
const end=runtime.indexOf('var Qt=i=>document.getElementById(i)');
assert.ok(end>0);
const layers=['ground','oak','ruin','plants','wild']
  .map(layer=>read('../scripts/elderwood/'+layer+'.cjs')).join('\n');
const builder=vm.runInNewContext(runtime.slice(0,end)+layers+
  ';return {ri,grove15,floor15,oak15,ruin15,plants15,wild15};})()', {TextDecoder,TextEncoder});

function build(layer,name,id=132){
  let seed=(id*48611+layer.charCodeAt(0)*541+layer.length*131)>>>0;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const group=new builder.ri(),stats={};
  const ground=(x,z)=>.18*Math.sin(x*.65+z*.36);
  builder[layer+'15']({name,rand,group,ground,maps:{},stats});
  let triangles=0;
  for(const {geometry} of group.children){
    const {index,attributes}=geometry;
    assert.ok(index.count>0&&index.count%3===0);
    assert.equal(index.array.BYTES_PER_ELEMENT,2);
    assert.ok(index.array.every(i=>i<attributes.position.count));
    for(const attribute of Object.values(attributes)){
      assert.equal(attribute.count,attributes.position.count);
      assert.ok(attribute.array.every(Number.isFinite));
    }
    triangles+=index.count/3;
  }
  return {meshes:group.children,triangles,stats};
}

test('Wetland, meadow and dead forest keep both approaches clear across seeds',()=>{
  for(const name of ['Swamp','Meadow','Dead']){
    for(const seed of [0,132,1009]){
      const {meshes,triangles,stats}=build('grove',name,seed);
      assert.equal(meshes.length,1);
      assert.equal(triangles,stats.bankTriangles);
      assert.ok(triangles<6000);
      const {position,uv}=meshes[0].geometry.attributes;
      assert.equal(uv,undefined);
      let highLeft=false,highRight=false;
      for(let i=0;i<position.count;i++){
        const x=position.getX(i),y=position.getY(i);
        assert.ok(Math.abs(x)>1.17,name+' encroaches on the model');
        if(y>1.5){if(x<0)highLeft=true;else highRight=true;}
      }
      assert.equal(highLeft&&highRight,name==='Dead');
      assert.equal(stats.snags||0,name==='Dead'?6:0);
    }
  }
});

test('The dead forest reproduces the saved seed and varies between seeds',()=>{
  const positions=seed=>build('grove','Dead',seed).meshes[0].geometry.attributes.position.array;
  const first=positions(132);
  assert.deepEqual(first,positions(132));
  assert.notDeepEqual(first,positions(133));
});

test('Clearing paving keeps an open centre and runs the full distance only in Forest',()=>{
  for(const name of ['Forest','Fairy','Dead']){
    const {meshes,triangles,stats}=build('floor',name);
    assert.equal(meshes.length,1);
    assert.ok(stats.flagstones>0&&stats.flagstones<=(name==='Forest'?40:name==='Dead'?24:32));
    assert.ok(triangles<=2800);
    const position=meshes[0].geometry.attributes.position;
    let farX=0;
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),z=position.getZ(i);
      assert.ok(Math.hypot(x,z)>.88);
      farX=Math.max(farX,x);
    }
    assert.equal(farX>3.66,name==='Forest');
  }
});

test('Tree, gate and geology budgets apply to the whole detail layer',()=>{
  const oak=build('oak','Forest'),gate=build('ruin','Forest');
  assert.ok(oak.stats.oakLeaves>1900&&oak.triangles<30000);
  assert.ok(gate.stats.ruin.leaves>200&&gate.triangles<20000);
  assert.equal(gate.meshes[2].geometry.attributes.uv,undefined);
  const plants=build('plants','Fairy');
  assert.ok(plants.stats.mushrooms>=4&&plants.triangles<8000);
  for(const name of ['Lava','Ice','Burnt','Sahara','Wastes']){
    const {triangles,meshes,stats}=build('wild',name);
    assert.ok(stats.wildFormations>0&&stats.wildStones<=65);
    assert.ok(meshes.length<=3&&triangles<10000,name);
  }
});
