// Extra photographic layers use the existing local Poly Haven maps.
// Terrain is already lit as a standard material, so sample its packed
// ambient occlusion and roughness together rather than binding a second AO map.
const terrainDetailMaps13 = {
  Forest:'forest_leaves_04', Dead:'forest_leaves_04', Fairy:'forest_leaves_04',
  Meadow:'grass_ground', Road:'grass_ground', Ruins:'grass_ground',
  Swamp:'brown_mud_leaves_01', Burnt:'brown_mud_leaves_01',
  Kelp:'sand_01', Reef:'sand_01'
};

// Load in sequence to bound transient decode memory. Never publish partial
// sets, or a late material after the user changes scenes or quality levels.
function terrainLayers13(readTexture, decode, release, changed, failed) {
  let active;
  const discard = item => item.maps.splice(0).forEach(release);
  return key => {
    if (active?.key === key) return active?.ready;
    if (active) discard(active);
    active = undefined;
    changed(null,!!key);
    if (!key) return;
    const item = active = {key, maps:[]};
    return item.ready = (async () => {
      try {
        for (const field of ['Diffuse','nor_gl','arm']) {
          const data = await readTexture('ph-'+key+'_'+field);
          if (item !== active) return;
          const texture = await decode(data,field);
          if (item !== active) { release(texture); return; }
          item.maps.push(texture);
        }
        changed(item.maps);
      } catch (error) {
        if (item === active) {
          discard(item);
          failed(error);
        }
      }
    })();
  };
}

// Grass cards represent clusters of thin leaves. Blend their two-sided
// normals toward the growth axis so light reaches their undersides, while
// retaining the standard shadow test and the existing wind animation.
function lightGrass13(shader) {
  shader.vertexShader = 'varying float grassTip13;\n'+shader.vertexShader
    .replace('#include <begin_vertex>', '#include <begin_vertex>\ngrassTip13=smoothstep(.006,.21,bladeHeight);');
  shader.fragmentShader = 'varying float grassTip13;\n'+shader.fragmentShader
    .replace('#include <color_fragment>', `
      #include <color_fragment>
      // Mipmaps interpolate transparent borders into narrow silhouettes.
      float edge13 = 1.0 / max(.5,diffuseColor.a);
      vec3 tint13 = mix(vec3(.86,1.02,.79),vec3(1.52,1.82,1.14),grassTip13);
      diffuseColor.rgb = min(vec3(.95),diffuseColor.rgb * tint13 * edge13);
    `)
    .replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      vec3 growth13 = mat3(viewMatrix) * vec3(0.,1.,0.);
      normal = normalize(mix(normal,growth13,.61));
    `);
}

function terrainShader13(shader, params, layered) {
  // Only installed on Orbit's terrain PlaneGeometry, never on the user's model.
  // Evaluate broad variation per vertex in local terrain space. The pattern
  // follows the seed, rotation, slopes and scale even as the camera moves.
  Object.assign(shader.uniforms, params);
  shader.vertexShader = `
    varying vec4 terrain13;
    #ifdef USE_EMISSIVEMAP
      varying float crust21;
    #endif
    uniform vec4 groundStyle13;
  ` + shader.vertexShader.replace('#include <begin_vertex>', `
    #include <begin_vertex>
    vec2 land13 = position.xy + groundStyle13.x * vec2(.42,-.75);
    vec2 broad13 = vec2(
      sin(dot(land13,vec2(.92,.50))) + .5*sin(dot(land13,vec2(1.66,-1.87))),
      cos(dot(land13,vec2(-.41,1.12))) + .5*cos(dot(land13,vec2(1.81,.78))));
    float mottling13 = .5 + .17 * (broad13.x+broad13.y)
      + .12 * sin(land13.x*3.3+land13.y*4.+broad13.x)
      + .085 * cos(land13.y*7.4-land13.x*4.2+broad13.y);
    #ifdef USE_EMISSIVEMAP
      crust21 = smoothstep(1.1,3.8,length(position.xy)+broad13.x*.24);
    #endif
    terrain13 = vec4(broad13*.042*groundStyle13.y, mottling13, position.x);
  `);
  shader.fragmentShader = `
    varying vec4 terrain13;
    #ifdef USE_EMISSIVEMAP
      varying float crust21;
    #endif
    uniform vec4 groundStyle13;
    uniform float meadow13;
    ${layered ? 'uniform sampler2D secondColour13, secondNormal13, secondArm13; uniform float detailEnergy13;' : ''}
  ` + shader.fragmentShader
    .replace('#include <map_fragment>', `
      vec2 uv13 = vMapUv + terrain13.xy;
      vec3 albedo13 = texture2D(map,uv13).rgb;
      vec3 terrainNormal13 = texture2D(normalMap,uv13).xyz*2.-1.;
      vec2 arm13 = texture2D(roughnessMap,uv13).rg;
      float variation13 = clamp(terrain13.z,0.,1.);
      if(meadow13>.5){
        // Warm, worn earth gives way to greener turf in sheltered pockets.
        vec3 turf13=mix(vec3(1.04,1.36,.68),vec3(.53,2.53,.55),smoothstep(.03,.67,variation13));
        albedo13*=turf13;
      }
      ${layered ? `
      // Independent tiling rates reduce recognisable repeats. Occlusion
      // channels break up the transition along existing crevices and pebbles.
      vec2 detailUv13 = uv13*(1.63-.74*meadow13) + vec2(.11,.47);
      vec2 detailArm13 = texture2D(secondArm13,detailUv13).rg;
      float patch13 = variation13 + .12*meadow13 + (detailArm13.r - arm13.r)*.34;
      float shoulder13 = smoothstep(.85,1.81,abs(terrain13.w));
      patch13 += groundStyle13.z * (shoulder13-.46)*1.05;
      float cover13 = smoothstep(.32,.68,patch13);
      vec3 tone13 = mix(vec3(1.),vec3(.56,1.96,.65),meadow13);
      albedo13 = mix(albedo13,texture2D(secondColour13,detailUv13).rgb*detailEnergy13*tone13,cover13);
      terrainNormal13 = mix(terrainNormal13,texture2D(secondNormal13,detailUv13).xyz*2.-1.,cover13);
      arm13 = mix(arm13,detailArm13,cover13);
      ` : ''}
      float macro13 = (variation13-.5)*groundStyle13.y;
      diffuseColor.rgb *= albedo13 * (1.+vec3(.32,.24,.15)*macro13);
    `)
    .replace('#include <emissivemap_fragment>', `
      #include <emissivemap_fragment>
      #ifdef USE_EMISSIVEMAP
        totalEmissiveRadiance *= mix(.12,1.,crust21);
      #endif
    `)
    .replace('#include <roughnessmap_fragment>', `
      float roughnessFactor = clamp(roughness*arm13.g + .1*macro13,max(.33,roughness*.58),1.);
    `)
    .replace('#include <normal_fragment_maps>', `
      terrainNormal13.xy *= normalScale * groundStyle13.w;
      normal = normalize(tbn * terrainNormal13);
    `)
    .replace('#include <lights_fragment_end>', `
      #include <lights_fragment_end>
      // Softly roll off the floor's brightest white or coloured glints.
      // Preserve hue, the diffuse response and the model's own material.
      vec3 flash21 = reflectedLight.directSpecular;
      float peak21 = max(max(flash21.r,flash21.g),flash21.b);
      reflectedLight.directSpecular = flash21 / (1.0 + 12.0*peak21);
    `)
    .replace('#include <aomap_fragment>', `
      #include <aomap_fragment>
      float cavity13 = mix(.25,1.,arm13.r);
      reflectedLight.indirectDiffuse *= cavity13;
      #ifdef USE_ENVMAP
        reflectedLight.indirectSpecular *= computeSpecularOcclusion(
          saturate(dot(geometryNormal,geometryViewDir)),cavity13,material.roughness);
      #endif
    `);
}

function installTerrain13(material) {
  const style = new Float32Array(4);
  const params = {
    meadow13:{value:0}, groundStyle13:{value:style}, secondColour13:{value:null},
    secondNormal13:{value:null}, secondArm13:{value:null}, detailEnergy13:{value:1}
  };
  let enabled = false;
  const key = () => !enabled?'plain13':params.secondColour13.value?'layered13':'base13';
  material.customProgramCacheKey = key;
  material.onBeforeCompile = shader => {
    if (enabled) terrainShader13(shader,params,!!params.secondColour13.value);
    // Three keeps the latest uniforms on the material when it reuses an older
    // program. Preserve the layered samplers even while plain ground is active.
    else Object.assign(shader.uniforms, params);
  };
  const state = () => Qt('envStatus122').dataset;
  const select = terrainLayers13(
    id => sceneDeadline(() => readSceneTextureAsset(id),'Terrain detail read'),
    async (data,field) => {
      const image = await sceneImage('data:image/webp;base64,'+data,'Terrain detail decode');
      const tile = document.createElement('canvas');
      tile.width=tile.height=1024;
      const ctx=tile.getContext('2d',{alpha:false});
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(image,0,0,1024,1024);
      const texture=terrainTexture(tile);
      texture.anisotropy=Math.min(4,Dn.capabilities.getMaxAnisotropy());
      if(field==='Diffuse')texture.colorSpace='srgb';
      return texture;
    },
    texture => { texture.dispose();if(texture.image?.getContext)texture.image.width=texture.image.height=1; },
    (maps,pending) => {
      [params.secondColour13.value,params.secondNormal13.value,params.secondArm13.value]=maps||[null,null,null];
      state().terrainDetail = maps?'ready':pending?'loading':'off';
      material.needsUpdate=true;
      gi=true;
    },
    error => {
      state().terrainDetail='fallback';
      console.warn('Orbit terrain detail unavailable',error.message);
    }
  );
  return function refreshTerrain13(){
    const name=Qt('env122').value;
    const tier=sceneTier13();
    const before=key();
    enabled=!!(tier!=='performance'&&!name.startsWith('Studio')&&Qt('ground').checked&&
      material.map&&material.normalMap&&material.roughnessMap);
    const ordered=['Tavern','Ruins','Town','Lava'].includes(name);
    params.meadow13.value=name==='Meadow'?1:0;
    style[0]=(+Qt('seed13').value%127)*.41;
    style[1]=ordered?0:1;
    style[2]=name==='Road'?1:0;
    style[3]=ordered?1:1.14;
    const detail=enabled&&tier==='cinematic'&&photoMaps?.length>=3&&photoMaps[0]===material.map
      ?terrainDetailMaps13[name]:undefined;
    // Dry dune sand is much brighter than the submerged rocky substrate.
    params.detailEnergy13.value=detail==='sand_01'?.34:1;
    select(detail);
    if(before!==key())material.needsUpdate=true;
  };
}

if (typeof module !== 'undefined') module.exports = {terrainDetailMaps13, terrainLayers13, terrainShader13, installTerrain13, lightGrass13};
