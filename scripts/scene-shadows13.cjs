// Keep one directional shadow map alive across camera-only redraws.
// Standard and Cinematic share one budget. Performance also survives a
// lighting preset change, including a switch to a different key light.
function setSceneShadowSize13(renderer, light, performanceMode) {
  const shadow = light.shadow;
  if (!shadow || !light.isDirectionalLight) return;
  const size = Math.min(performanceMode ? 2048 : 4096, renderer.capabilities.maxTextureSize);
  const changed = shadow.mapSize.x !== size || shadow.mapSize.y !== size;
  if (changed || !light.castShadow) {
    shadow.map?.dispose();
    shadow.mapPass?.dispose();
    shadow.map = shadow.mapPass = null;
    shadow.mapSize.set(size, size);
  }
  if (light.castShadow && !shadow.map) {
    // A previously disabled light may have the right size and no map.
    shadow.needsUpdate = true;
    renderer.shadowMap.needsUpdate = true;
  }
}

function createSceneShadowRenderer13() {
  // Exact comparisons instead of a frame hash. Matrix elements, buffer
  // versions and object identities all matter. Reuse storage across frames.
  const state = [];
  let cursor, same, eligible, shadow, previousMap, before;

  function visit(value) {
    if (state[cursor] !== value) {
      same = false;
      state[cursor] = value;
    }
    cursor++;
  }
  function matrix(m) {
    const elements = m.elements;
    for (let i = 0; i < 16; i++) visit(elements[i]);
  }
  function attribute(buffer) {
    visit(buffer);
    visit(buffer?.version ?? buffer?.data?.version);
  }
  function caster(mesh) {
    if (!eligible || !mesh.castShadow) return;
    if (mesh.isLight) {
      // Orbit's key light has a fixed orthographic projection. A point,
      // spot or additional shadow source needs its own pass.
      const s = mesh.shadow;
      if (shadow || !mesh.isDirectionalLight || !s?.camera?.isOrthographicCamera || !s.autoUpdate) {
        eligible = false;
        return;
      }
      shadow = s;
      visit(mesh);
      visit(mesh.layers.mask);
      matrix(mesh.matrixWorld);
      matrix(mesh.target.matrixWorld);
      visit(s);
      visit(s.camera.layers.mask);
      matrix(s.camera.projectionMatrix);
      visit(s.camera.up.x);
      visit(s.camera.up.y);
      visit(s.camera.up.z);
      visit(s.mapSize.x);
      visit(s.mapSize.y);
      return;
    }

    const g = mesh.geometry, m = mesh.material;
    if (!mesh.isMesh || !g?.attributes?.position || !m || Array.isArray(m) ||
        mesh.customDepthMaterial || mesh.isSkinnedMesh || mesh.isBatchedMesh ||
        mesh.morphTargetInfluences || Object.hasOwn(mesh, 'onBeforeShadow') ||
        m.isShaderMaterial || m.clipShadows || m.alphaTest > 0 ||
        m.alphaToCoverage || m.displacementMap) {
      eligible = false;
      return;
    }
    visit(mesh);
    visit(mesh.layers.mask);
    visit(mesh.frustumCulled);
    matrix(mesh.matrixWorld);
    visit(g);
    attribute(g.attributes.position);
    attribute(g.index);
    visit(g.drawRange.start);
    visit(g.drawRange.count);
    visit(mesh.count);
    attribute(mesh.instanceMatrix);
    visit(m);
    visit(m.version);
    visit(m.visible);
    visit(m.side);
    visit(m.shadowSide);
    visit(m.wireframe);
    visit(m.wireframeLinewidth);
  }

  // This public hook runs after world matrices have been updated and before
  // the renderer begins its light pass. Occluding trees are already hidden.
  function check(renderer, scene, camera, target) {
    before?.call(scene, renderer, scene, camera, target);
    const maps = renderer.shadowMap;
    eligible = true;
    same = true;
    cursor = 0;
    visit(maps);
    visit(camera.layers.mask);
    scene.traverseVisible(caster);
    if (!eligible || !shadow) return;
    if (same && cursor === state.length && previousMap && previousMap === shadow.map &&
        !maps.needsUpdate && !shadow.needsUpdate) {
      maps.autoUpdate = false;
    }
    state.length = cursor;
  }

  return function renderWithSceneShadows13(renderer, scene, camera) {
    const maps = renderer.shadowMap;
    // GPU idle animation owns autoUpdate and schedules its own depth passes.
    // Do not override its decisions or those of the Forest preview.
    if (!maps.enabled || !maps.autoUpdate || maps.type !== 1 ||
        renderer.clippingPlanes?.length || renderer.xr?.isPresenting) {
      state.length = 0;
      previousMap = null;
      return renderer.render(scene, camera);
    }
    const auto = maps.autoUpdate;
    before = scene.onBeforeRender;
    scene.onBeforeRender = check;
    shadow = null;
    let success = false;
    try {
      renderer.render(scene, camera);
      success = true;
    } finally {
      scene.onBeforeRender = before;
      maps.autoUpdate = auto;
      previousMap = success && eligible && shadow ? shadow.map : null;
      if (!previousMap) state.length = 0;
      before = shadow = null;
    }
  };
}

if (typeof module !== 'undefined') module.exports = { setSceneShadowSize13, createSceneShadowRenderer13 };
