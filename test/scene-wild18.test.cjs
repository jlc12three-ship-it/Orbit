const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

// Exercise the actual renderer's indexed geometry and normal generation,
// without creating a WebGL context or downloading any texture files.
const read=file=>fs.readFileSync(require.resolve(file),'utf8');
const runtime=read('../renderer/viewer-runtime.js');
const marker=runtime.indexOf('var Qt=i=>document.getElementById(i)');
assert.ok(marker>0);
const layers=['oak','plants','ruin','elements','wild','dress']
  .map(file=>read('../scripts/elderwood/'+file+'.cjs')).join('\n');
const {ri,oak15,plants15,ruin15,elements15,wild15,dress14,set123}=vm.runInNewContext(
  runtime.slice(0,marker)+layers+`
    const setName123='Forest',set123=new ri(),floor={userData:{height174:()=>0}};
    const Qt=()=>({value:123});
    let gi=false;
    return {ri,oak15,plants15,ruin15,elements15,wild15,dress14,set123};})()`,
  {TextDecoder,TextEncoder});

function inspect(group,maxDraws,maxTriangles,clearance){
  assert.ok(group.children.length && group.children.length<=maxDraws);
  let triangles=0;
  for(const mesh of group.children){
    const {attributes,index}=mesh.geometry;
    const pos=attributes.position;
    for(const attr of Object.values(attributes)){
      assert.equal(attr.count,pos.count);
      assert.ok(attr.array.every(Number.isFinite),mesh.name);
    }
    assert.ok(pos.count<65535 && index.array.BYTES_PER_ELEMENT===2,mesh.name);
    assert.ok(index.count>0 && index.count%3===0);
    assert.ok(index.array.every(i=>i<pos.count),mesh.name);
    triangles+=index.count/3;
    const s=Math.sin(mesh.rotation.y),c=Math.cos(mesh.rotation.y);
    let nearest=Infinity;
    for(let i=0;i<pos.count;i++){
      const x=mesh.position.x+c*pos.getX(i)+s*pos.getZ(i);
      const z=mesh.position.z+c*pos.getZ(i)-s*pos.getX(i);
      nearest=Math.min(nearest,x*x+z*z);
    }
    assert.ok(nearest>=clearance*clearance,mesh.name+' intrudes on the model');
  }
  assert.ok(triangles<=maxTriangles,triangles+' triangles exceed '+maxTriangles);
}

function generate(build,name,draws,budget,clearance=1.2){
  let seed=4301;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const api={name,group:new ri(),maps:{},stats:{},rand,ground:(x,z)=>.15*Math.sin(x*.44-z*.38)};
  build(api);
  inspect(api.group,draws,budget,clearance);
  return api.stats;
}

test('woodland and meadow accents keep distinct plants and an open foreground',()=>{
  const meadow=generate(plants15,'Meadow',1,4000);
  assert.ok(meadow.daisies>0 && meadow.mushrooms===0);
  const forest=generate(plants15,'Forest',2,7500);
  const fairy=generate(plants15,'Fairy',2,11000);
  assert.ok(forest.mushrooms>0 && fairy.mushrooms>forest.mushrooms);
  assert.ok(generate(oak15,'Swamp',2,38000).oakTassels>0);
  assert.equal(generate(oak15,'Forest',2,40000).oakTassels,0);
  generate(ruin15,'Forest',3,27000,2.5);
  generate(ruin15,'Ruins',3,27000);
  const cover=dress14();
  assert.equal(dress14(),cover);
  inspect(set123,1,26000,.88);
});

test('exposed terrain leaves open space without extra material passes',()=>{
  for(const name of ['Sahara','Wastes','Burnt','Ice','Lava']){
    const {wildFormations,wildStones}=generate(wild15,name,3,21000);
    assert.ok(wildFormations>0 && wildStones<140);
  }
});

test('marine and airborne groups fit in their existing mesh batches',()=>{
  const reef=generate(elements15,'Reef',2,18000,1.6);
  const kelp=generate(elements15,'Kelp',2,12000,1.6);
  const deep=generate(elements15,'Abyss',2,16000,1.6);
  assert.ok(reef.coralPlates>0 && kelp.ribbons>reef.ribbons && deep.ventChimneys>0);
  generate(elements15,'Isles',3,15000,3.3);
  const sky=generate(elements15,'Sky',2,6000,4);
  const sunset=generate(elements15,'Sunset',2,4000,4);
  assert.ok(sky.balloons>sunset.balloons && sunset.swifts>sky.swifts);
});
