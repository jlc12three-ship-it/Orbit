'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = name => fs.readFileSync(require.resolve('../scripts/' + name + '.cjs'), 'utf8');
const { weatherSpec16, weatherCount16, scatterWeather16, weatherTint16 } = require('../scripts/scene-weather16.cjs');

test('seeded weather has finite indexed quads and a broad size range at every detail setting', () => {
  for (const [kind, spec] of Object.entries(weatherSpec16)) {
    const { capacity } = spec;
    const field = scatterWeather16(kind);
    assert.deepEqual(field, scatterWeather16(kind));
    const { centres, traits, uv, indices } = field;
    assert.equal(centres.length, capacity * 12);
    assert.equal(uv.length, capacity * 8);
    assert.equal(indices.length, capacity * 6);
    assert.ok(centres.every(Number.isFinite) && traits.every(Number.isFinite));
    const sizes = [];
    for (let i = 0; i < capacity; i++) {
      const k = i * 4;
      assert.deepEqual(Array.from(indices.subarray(i * 6, i * 6 + 6)), [k,k+1,k+2,k,k+2,k+3]);
      assert.ok(centres[k * 3 + 1] >= 0 && centres[k * 3 + 1] < spec.height);
      for (const data of [centres, traits]) {
        const stride = data === centres ? 3 : 4;
        for (let j = 1; j < 4; j++) {
          for (let h = 0; h < stride; h++) assert.equal(data[(k+j)*stride+h], data[k*stride+h]);
        }
      }
      sizes.push(traits[i * 16]);
    }
    assert.ok(Math.min(...sizes) >= spec.min && Math.max(...sizes) <= spec.max);
    if (kind !== 'rain') {
      assert.ok(Math.max(...sizes) / Math.min(...sizes) > (kind === 'snow' ? 5 : 10));
      assert.ok(sizes.filter(d => d < (spec.min + spec.max) / 2).length > capacity * .63);
    }
  }
});

test('intensity and Performance cap the existing particle budget, including zero', () => {
  const expected = { particles: 960, snow: 960, bubbles: 660, rain: 960 };
  for (const [kind, n] of Object.entries(expected)) {
    const max = weatherSpec16[kind].maximum;
    assert.equal(weatherCount16(kind, 0, false), 0);
    assert.equal(weatherCount16(kind, max / 2, false), n / 2);
    assert.equal(weatherCount16(kind, max + 1, false), n);
    assert.equal(weatherCount16(kind, max, true), Math.ceil(n * .55));
  }
  assert.equal(weatherCount16('snow', .65, false), 208);
  assert.equal(weatherCount16('bubbles', .45, false), 99);
  assert.equal(weatherCount16('particles', .18, false), 44);
});

test('dust adopts scene colours without affecting the tint of snow or bubbles', () => {
  const dust = scene => weatherTint16('particles', scene);
  assert.equal(dust('Kelp'), dust('Reef'));
  assert.notEqual(dust('Reef'), dust('Burnt'));
  assert.notEqual(dust('Forest'), dust('Sahara'));
  for (const kind of ['snow','bubbles']) assert.equal(weatherTint16(kind,'Ice'), weatherTint16(kind,'Lava'));
});

test('non-fire presets retire the extra sparkle layer without moving seeded scenery', () => {
  const glints = vm.runInNewContext(read('scene-glints13') + '\nglints13');
  for (const name of ['Reef','Kelp','Abyss','Ice','Fairy','Swamp']) {
    let n = 0;
    glints(135, 0xffffff, .1, 3, () => n++, name);
    assert.equal(n, Math.ceil(135 * 1.3) * 5);
  }
});

function runtime() {
  const children = [];
  const controls = { dir171: {value:90}, motion171:{checked:true}, rotation122:{value:0}, scenePower190:{value:1} };
  const values = { wind171:1, snow172:1, particles172:.5, bubbles172:.45, rain172:0 };
  class Geometry {
    setAttribute() {}
    setIndex() {}
    setDrawRange(start, count) { assert.equal(start, 0); this.count = count; }
  }
  class Colour {
    setHex(hex) { this.hex = hex; return this; }
    multiplyScalar(v) { this.level = v; }
  }
  const state = {
    Ce:Geometry, Oe:class {}, Ft:Colour,
    Qe:class { constructor(g,m) { this.geometry=g; this.material=m; this.position={}; } },
    pn:class { constructor(options) { Object.assign(this, options); } },
    weather172:{add:m=>children.push(m)}, weatherTypes172:{}, effects15:{texture:k=>k},
    fx176:id=>values[id]||0, Qt:id=>controls[id], floor:{position:{y:-.8}},
    rotationApplied188:0, weatherLight172:{}, extraReady197:false,
    Ga:{}, scenePerformance:false, timeUniform24:{}, windUniform24:{},
    lights:[{intensity:2},{intensity:1}], air17:()=>false, setName123:'Kelp',
    gi:false, performance:{now:()=>18000}
  };
  vm.runInNewContext(read('scene-weather16') + '\n' + read('weather-runtime16'), state);
  return { state, children, controls, values, fields: state.weatherTypes172 };
}

test('one mesh per field, no invisible mist pool, no new geometry on quality switches or mute', () => {
  const {state,children,fields,values} = runtime();
  assert.equal(children.length, 4);
  const snow = fields.snow.mesh;
  state.tick172(40);
  assert.equal(snow.geometry.count, 320 * 6);
  assert.equal(snow.position.y, -.8);
  assert.equal(snow.material.depthWrite, false);
  assert.equal(fields.rain.mesh.visible, false);
  state.scenePerformance = true;
  state.tick172(70);
  assert.equal(snow.geometry.count, 176 * 6);
  values.snow172 = 0;
  state.tick172(100);
  assert.equal(snow.visible, false);
  assert.equal(snow.geometry.count, 0);
  assert.equal(children.length, 4);
  assert.equal(snow, fields.snow.mesh);
});

test('motion pause, long stalls and Cinema scrubbing keep the same clock and restore drift', () => {
  const {state,fields,controls} = runtime();
  const u = fields.snow.mat.uniforms;
  state.tick172(40);
  assert.equal(u.seconds16.value,.04);
  assert.ok(Math.abs(u.travel16.value.x) < 1e-6);
  assert.equal(u.travel16.value.y, .04 * .9);
  controls.motion171.checked = false;
  state.tick172(1000);
  assert.equal(u.seconds16.value,.04);
  controls.motion171.checked = true;
  state.tick172(10000);
  const start = u.seconds16.value, y = u.travel16.value.y;
  assert.equal(start,.12);
  state.beginWeatherExport16();
  for (const t of [0,1,3,1.5,1.5]) {
    state.renderWeatherExport16(t);
    assert.equal(u.seconds16.value,start+t);
    assert.equal(state.timeUniform24.value,start+t);
  }
  state.endWeatherExport16();
  assert.equal(u.seconds16.value,start);
  assert.equal(u.travel16.value.y,y);
  state.tick172(18030);
  assert.equal(u.seconds16.value,start+.03);
});
