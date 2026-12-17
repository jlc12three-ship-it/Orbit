const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const {terrainDetailMaps13,terrainLayers13,terrainShader13} = require('../scripts/scene-terrain13.cjs');
const manifest = require('../renderer/scene-assets.json');

test('every photographic terrain overlay uses a complete local PBR set',()=>{
  assert.equal(Object.keys(terrainDetailMaps13).length,10);
  for (const name of new Set(Object.values(terrainDetailMaps13))) {
    for (const channel of ['Diffuse','nor_gl','arm'])
      assert.ok(manifest.files['ph-'+name+'_'+channel]>0);
  }
});

test('terrain shares reads while loading and replaces whole PBR sets atomically',async()=>{
  const reads=[],released=[],states=[];
  const select=terrainLayers13(id=>{reads.push(id);return id;},async id=>id,
    texture=>released.push(texture),maps=>states.push(maps?.slice()||null),assert.fail);
  const first=select('a');
  assert.equal(first,select('a'));
  await first;
  const group=['ph-a_Diffuse','ph-a_nor_gl','ph-a_arm'];
  assert.deepEqual(reads,group);
  assert.deepEqual(states,[null,group]);
  await select('a');
  assert.equal(reads.length,3);
  await select('b');
  assert.deepEqual(released,group);
  assert.equal(states.length,4);
  select();
  assert.deepEqual(released,reads);
  assert.equal(states.at(-1),null);
});

test('stale terrain decodes never bind, and partial failures free their textures',async()=>{
  const live=[],freed=[],errors=[],pending=Promise.withResolvers();
  const select=terrainLayers13(id=>id,id=>{
    if(id==='ph-a_Diffuse')return pending.promise;
    if(id==='ph-b_nor_gl')throw Error('Bad normal map');
    return id;
  },id=>freed.push(id),maps=>{if(maps)live.push(maps.slice());},error=>errors.push(error.message));
  const old=select('a');
  await Promise.resolve();
  await select('b');
  pending.resolve('old');
  await old;
  assert.deepEqual(errors,['Bad normal map']);
  assert.deepEqual(live,[]);
  assert.deepEqual(freed,['ph-b_Diffuse','old']);
  await select('c');
  assert.equal(live.length,1);
});

const source=fs.readFileSync(require.resolve('../scripts/scene-terrain13.cjs'),'ascii').split('if (typeof module')[0];
function fixture(){
  const mesh={map:{},normalMap:{},roughnessMap:{}},reads=[];
  const controls={env122:{value:'Forest'},ground:{checked:true},seed13:{value:'765'},envStatus122:{dataset:{}}};
  const ctx={Qt:id=>controls[id],sceneTier13:()=>ctx.tier,tier:'standard',photoMaps:[mesh.map,mesh.normalMap,mesh.roughnessMap],
    sceneDeadline:f=>f(),readSceneTextureAsset:id=>{reads.push(id);return ''},sceneImage:async()=>({}),
    document:{createElement:()=>({getContext:()=>({drawImage(){}})})},terrainTexture:image=>({image,dispose(){}}),
    Dn:{capabilities:{getMaxAnisotropy:()=>4}},gi:false,console};
  const refresh=vm.runInNewContext(source+';installTerrain13',ctx)(mesh);
  return {mesh,controls,ctx,reads,refresh};
}
test('only Cinematic loads overlays, performance and studio restore the stock shader',async()=>{
  const {mesh,controls,ctx,reads,refresh}=fixture();
  refresh();
  assert.equal(mesh.customProgramCacheKey(),'base13');
  assert.equal(reads.length,0);
  ctx.tier='cinematic';
  refresh();
  await new Promise(r=>setImmediate(r));
  assert.equal(reads.length,3);
  assert.equal(mesh.customProgramCacheKey(),'layered13');
  assert.equal(controls.envStatus122.dataset.terrainDetail,'ready');
  controls.ground.checked=false;
  refresh();
  assert.equal(mesh.customProgramCacheKey(),'plain13');
  controls.ground.checked=true;
  controls.env122.value='StudioPrint';
  refresh();
  assert.equal(mesh.customProgramCacheKey(),'plain13');
  ctx.tier='performance';
  controls.env122.value='Forest';
  refresh();
  assert.equal(mesh.customProgramCacheKey(),'plain13');
  assert.equal(reads.length,3);
});

test('ground shader samples albedo, normal and ARM together and reuses ARM for occlusion',()=>{
  for (const layered of [false,true]){
    const shader={vertexShader:'#include <begin_vertex>',uniforms:{},
      fragmentShader:['map_fragment','roughnessmap_fragment','normal_fragment_maps','aomap_fragment'].map(n=>'#include <'+n+'>').join('\n')};
    terrainShader13(shader,{},layered);
    assert.match(shader.vertexShader,/terrain13 = vec4/);
    assert.match(shader.fragmentShader,/arm13.r/);
    assert.match(shader.fragmentShader,/arm13.g/);
    assert.equal(shader.fragmentShader.match(/texture2D\(/g).length,layered?6:3);
    assert.equal(shader.fragmentShader.includes('secondArm13'),layered);
  }
});

test('grass clusters receive light from above while retaining the wind and shadow code',()=>{
  const {lightGrass13}=require('../scripts/scene-terrain13.cjs');
  const shader={vertexShader:'#include <begin_vertex>\nwindBend();',
    fragmentShader:'#include <color_fragment>\n#include <normal_fragment_maps>\n#include <lights_fragment_begin>'};
  lightGrass13(shader);
  assert.match(shader.vertexShader,/grassTip13=smoothstep/);
  assert.match(shader.vertexShader,/windBend\(/);
  assert.match(shader.fragmentShader,/mix\(normal,growth13/);
  assert.match(shader.fragmentShader,/#include <lights_fragment_begin>/);
  assert.equal(shader.fragmentShader.includes('texture2D'),false);
});
