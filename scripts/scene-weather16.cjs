// One indexed draw per active field. A stable prefix of the same particles
// survives intensity and quality changes. Positions are in local world units.
const weatherSpec16 = {
  particles: { seed: 3187, capacity: 960, maximum: 4, min: .004, max: .061, exponent: 2.35, span: 12, height: 5 },
  snow:      { seed: 2117, capacity: 960, maximum: 3, min: .012, max: .074, exponent: 1.85, span: 12.5, height: 6.2 },
  bubbles:   { seed: 6779, capacity: 660, maximum: 3, min: .009, max: .109, exponent: 2.6, span: 12, height: 5.6 },
  rain:      { seed: 7439, capacity: 960, maximum: 2, min: .5, max: 1.5, exponent: 1, span: 18, height: 9 }
};

function weatherCount16(kind, strength, fast) {
  const { capacity, maximum } = weatherSpec16[kind];
  return Math.ceil(capacity * (fast ? .55 : 1) * Math.min(1, Math.max(0, strength / maximum)));
}

function scatterWeather16(kind) {
  const { capacity, min, max, exponent, span, height, seed } = weatherSpec16[kind];
  let state = seed;
  const random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
  const centres = new Float32Array(capacity * 12), traits = new Float32Array(capacity * 16);
  const uv = new Float32Array(capacity * 8), indices = new Uint16Array(capacity * 6);
  for (let i = 0; i < capacity; i++) {
    let x = (random() - .5) * span, z = (random() - .5) * span;
    if (kind === 'bubbles') {
      // Narrow, rising trails around the subject, with a few dispersed strays.
      const stream = i % 13, angle = stream * 2.399963 + .47;
      const radius = 1.78 + (stream * 7 % 13) * .225, spread = i % 4 ? .065 : .24;
      x = radius * Math.cos(angle) + x * spread;
      z = radius * Math.sin(angle) + z * spread;
    }
    const y = random() * height, phase = random() * 6.283185;
    const weight = random() ** exponent, diameter = min + (max - min) * weight;
    const variation = random();
    for (let j = 0; j < 4; j++) {
      const k = i * 4 + j;
      centres.set([x, y, z], k * 3);
      traits.set([diameter, weight, phase, variation], k * 4);
      uv[k * 2] = j === 1 || j === 2 ? 1 : 0;
      uv[k * 2 + 1] = j < 2 ? 0 : 1;
    }
    const k = i * 4;
    indices.set([k, k + 1, k + 2, k, k + 2, k + 3], i * 6);
  }
  return { centres, traits, uv, indices };
}

function makeWeather16(kind) {
  const field = scatterWeather16(kind), spec = weatherSpec16[kind];
  const geometry = new Ce();
  geometry.setAttribute('position', new Oe(field.centres, 3));
  geometry.setAttribute('traits16', new Oe(field.traits, 4));
  geometry.setAttribute('uv', new Oe(field.uv, 2));
  geometry.setIndex(new Oe(field.indices, 1));
  const uniforms = {
    sprite16: { value: effects15.texture(kind) }, light16: { value: new Ft() },
    strength16: { value: 0 }, seconds16: { value: 0 }, travel16: { value: { x: 0, y: 0 } },
    height16: { value: spec.height }, span16: { value: spec.span },
    fog16: { value: { x: 0, y: 1 } }, wind16: { value: 0 }
  };
  const mat = new pn({
    uniforms, transparent: true, depthWrite: false,
    defines: { ['FIELD_' + kind.toUpperCase()]: 1 },
    vertexShader: `
      attribute vec4 traits16;
      uniform float seconds16, strength16, height16, span16, wind16;
      uniform vec2 travel16, fog16;
      varying vec2 tex16;
      varying float alpha16;
      void main(){
        float size=traits16.x, mass=traits16.y, phase=traits16.z, var16=traits16.w;
        float t=seconds16, a=strength16*(.52+.48*var16);
        vec3 p=position;
        vec2 axes=vec2(size);
        float angle=phase;
        #ifdef FIELD_BUBBLES
          p.y=mod(p.y+t*(.23+.54*sqrt(mass)+.09*var16),height16);
          float sway=t*(1.84+var16)+phase;
          p.xz+=vec2(sin(sway),cos(sway*.72+phase))*(.024+.055*mass);
          p.xz+=vec2(.041*sin(.6*t+p.y),.027*cos(.53*t+p.x))+.11*p.y*wind16*vec2(.8,.6);
          axes*=.86+.20*p.y/height16;
          axes.y*=1.-mass*(.14+.064*sin(sway*1.8));
          angle=.16*sin(sway);
          a*=smoothstep(1.15,1.65,length(p.xz));
        #else
          #ifdef FIELD_SNOW
            p.y=mod(p.y-t*(.28+.46*mass+.15*var16),height16);
            float wave=t*(.83+.65*var16)+phase;
            p.xz+=travel16+vec2(.16*sin(wave)+.062*sin(.89*t+p.z),.095*cos(.7*wave+p.x));
            axes.x*=.72+.25*sin(wave*1.45);
            angle+=t*(var16-.5)*2.7;
          #elif defined(FIELD_RAIN)
            p.y=mod(p.y-t*(7.+size*3.),height16);
            p.xz+=travel16;
            axes=vec2(.18,.32)*size;
            angle=atan(.9*wind16,7.+size*3.);
          #else
            float swirl=t*(.35+.44*var16)+phase;
            p.y=mod(p.y+t*(.014-.047*mass)+.08*sin(swirl),height16);
            p.xz+=travel16+vec2(.075*cos(swirl),.11*sin(.74*swirl+p.z));
            axes.x*=.53+.46*var16;
            angle+=.34*sin(swirl);
          #endif
          p.xz=mod(p.xz+span16*.5,span16)-span16*.5;
          a*=1.-smoothstep(.43*span16,.50*span16,max(abs(p.x),abs(p.z)));
        #endif
        vec4 view=modelViewMatrix*vec4(p,1.);
        float d=-view.z;
        a*=smoothstep(.035,.34,p.y)*(1.-smoothstep(height16-.68,height16,p.y));
        a*=smoothstep(.32,1.32,d)*(1.-smoothstep(fog16.x,fog16.y,d));
        #ifdef FIELD_BUBBLES
          a*=smoothstep(.95,1.86,d);
        #endif
        vec2 corner=(uv-.5)*axes;
        float s=sin(angle),c=cos(angle);
        view.xy+=mat2(c,s,-s,c)*corner;
        gl_Position=projectionMatrix*view;
        tex16=uv;
        alpha16=a;
      }`,
    fragmentShader: `
      uniform sampler2D sprite16;
      uniform vec3 light16;
      varying vec2 tex16;
      varying float alpha16;
      void main(){
        vec4 sample16=texture2D(sprite16,tex16);
        gl_FragColor=vec4(sample16.rgb*light16,sample16.a*alpha16);
      }`
  });
  const mesh = new Qe(geometry, mat);
  mesh.name = 'Weather / ' + kind;
  mesh.visible = false;
  // Bounds change in the vertex shader. Clip quads on the GPU.
  mesh.frustumCulled = false;
  weather172.add(mesh);
  return { mesh, mat };
}

function weatherTint16(kind, scene) {
  if (kind === 'snow') return 0xeaf2fa;
  if (kind === 'rain') return 0xd2e5f2;
  if (kind === 'bubbles') return 0xe1f4fb;
  if (['Kelp', 'Reef', 'Abyss'].includes(scene)) return 0xb7d8d3;
  if (['Burnt', 'Lava', 'Dead'].includes(scene)) return 0xa99b8d;
  if (['Sahara', 'Wastes', 'Tavern'].includes(scene)) return 0xdab890;
  return 0xd6d0b6;
}

function updateWeather16(kind, field, strength, floorY, wind, illumination) {
  const { mesh, mat } = field;
  const count = weatherCount16(kind, strength, scenePerformance);
  mesh.visible = count > 0;
  mesh.geometry.setDrawRange(0, count * 6);
  if (!count) return;
  mesh.position.y = floorY;
  const u = mat.uniforms;
  u.seconds16.value = weatherTime16;
  u.wind16.value = wind;
  const travel = kind === 'particles' ? .50 : .9;
  u.travel16.value.x = drift16.x * travel;
  u.travel16.value.y = drift16.z * travel;
  u.fog16.value.x = Ga.fog?.near ?? 8;
  u.fog16.value.y = Math.max(u.fog16.value.x + .1, Ga.fog?.far ?? 16);
  u.light16.value.setHex(weatherTint16(kind, setName123)).multiplyScalar(illumination);
  u.strength16.value = kind === 'particles' ? Math.min(.62, .34 + strength * .18)
    : kind === 'bubbles' ? Math.min(.83, .54 + strength * .24)
    : kind === 'rain' ? Math.min(.85, .18 + strength * .6) : Math.min(.94, .60 + strength * .3);
}

if (typeof module !== 'undefined') module.exports = { weatherSpec16, weatherCount16, scatterWeather16, weatherTint16 };
