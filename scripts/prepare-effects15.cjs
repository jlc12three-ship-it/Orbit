'use strict';

// Draw in the same coordinate space at each level. Mipmaps keep the bright
// centres of tiny distant particles visible while close sprites retain detail.
function paintSprite15(canvas, kind, detail) {
  canvas.width = canvas.height = 64 << detail;
  const c = canvas.getContext('2d');
  c.scale(canvas.width / 256, canvas.height / 256);
  c.lineCap = c.lineJoin = 'round';
  const tau = Math.PI * 2;
  let seed = 137;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  function ramp(gradient, stops) {
    for (const [pos, color] of stops) gradient.addColorStop(pos, color);
    return gradient;
  }
  function glow(x, y, r, stops) {
    c.fillStyle = ramp(c.createRadialGradient(x, y, 0, x, y, r), stops);
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function line(width, colour, ...points) {
    c.lineWidth = width;
    c.strokeStyle = colour;
    c.beginPath();
    c.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    c.stroke();
  }
  function arc(radius, start, end, width, colour) {
    c.strokeStyle = colour;
    c.lineWidth = width;
    c.beginPath();
    c.arc(128, 128, radius, start, end);
    c.stroke();
  }
  if (kind === 'rain') {
    // Transparent comet tail around a narrow specular streak and heavy tip.
    const stream = ramp(c.createLinearGradient(0, 4, 0, 250), [
      [0, '#b3d5ff00'], [.25, '#cdeaff40'], [.72, '#dbf1ffa0'],
      [.9, '#f9fdfff0'], [1, '#def6ff00']
    ]);
    c.fillStyle = stream;
    c.beginPath();
    c.moveTo(125, 4);
    c.bezierCurveTo(124, 115, 117, 186, 118, 222);
    c.bezierCurveTo(119, 256, 137, 251, 138, 222);
    c.lineTo(131, 4);
    c.fill();
    line(4, stream, 127, 23, 124, 212);
    glow(126, 222, 21, [[0, '#fffffffe'], [.4, '#eaf8ff88'], [1, '#b2ddff00']]);
    line(2, '#ffffffdf', 122, 213, 122, 224, 125, 232);
    line(1.5, '#b3ddffdc', 133, 195, 134, 222);
  } else if (kind === 'snow') {
    // A soft, uneven aggregate. Different rotation and foreshortening in
    // flight prevent a recognisable crystal stamp even in close focus.
    glow(128, 128, 119, [[0, '#fffffff6'], [.45, '#f7faffe4'], [.77, '#eef6ff4c'], [1, '#e5f3ff00']]);
    for (let i = 0; i < 12; i++) {
      const angle = random() * tau, r = 30 + random() * 47;
      glow(128 + Math.cos(angle) * r, 128 + Math.sin(angle) * r, 23 + random() * 20,
        [[0, '#ffffffaa'], [.56, '#f2f8ff69'], [1, '#e7f2ff00']]);
    }
  } else if (kind === 'bubbles') {
    // Clear centre, a dark refracted edge and broken highlights above
    // and below. Keep the light direction stable as the bubble wobbles.
    glow(128, 128, 118, [[0, '#4f777b00'], [.52, '#42717a09'], [.74, '#27434c31'],
      [.89, '#10242b94'], [.942, '#142a30c5'], [.975, '#476e7773'], [1, '#567a8200']]);
    arc(108, 3.83, 5.52, 8, '#bfe0e6a1');
    arc(103, 4.00, 4.84, 12, '#f2fdfff1');
    arc(99, .91, 2.23, 10, '#a4d6dc9f');
    arc(102, 1.60, 2.01, 5, '#eaffffe6');
    glow(64, 62, 22, [[0, '#ffffffed'], [.39, '#eafaff9e'], [1, '#cbe5ef00']]);
  } else if (kind === 'particles') {
    // Off-centre grains of suspended matter, without a luminous halo.
    glow(119, 133, 105, [[0, '#f9f9f7f7'], [.48, '#eeeef0de'],
      [.72, '#dddddf8b'], [1, '#d4d4d500']]);
    glow(159, 94, 65, [[0, '#eeeef1bc'], [.58, '#d9d9dc6f'], [1, '#cecece00']]);
  } else if (kind === 'embers197') {
    glow(128, 128, 126, [[0, '#fff6c4'], [.22, '#ffc54adf'], [.51, '#ff651842'], [1, '#ff320400']]);
    c.translate(128, 128);
    c.rotate(.34);
    c.scale(.53, 1);
    glow(0, 5, 84, [[0, '#ffffff'], [.23, '#ffffc6ff'], [.6, '#ff8a2060'], [1, '#ff540000']]);
    line(9, '#fffadaf0', -6, -35, 7, -9, -1, 14, 3, 32);
    line(5, '#ffc65aaa', 47, 31, 52, 43);
    line(3, '#ff8b24d0', -48, -42, -50, -48);
  } else if (kind === 'shafts197') {
    const beam = (x, radius, colour) => {
      c.fillStyle = ramp(c.createLinearGradient(x - radius, 0, x + radius, 0),
        [[0, '#fffbd900'], [.5, colour], [1, '#fffbd900']]);
      c.fillRect(x - radius, 0, radius * 2, 256);
    };
    beam(128, 127, '#fffae7d2');
    for (let i = 0; i < 36; i++) {
      const centre = (random() + random() - 1) * 90;
      beam(128 + centre, 2 + random() * 14, i % 4 ? '#fffbd922' : '#fffde961');
    }
    c.globalCompositeOperation = 'destination-in';
    c.fillStyle = ramp(c.createLinearGradient(0, 0, 0, 256),
      [[0, '#ffffff00'], [.16, '#ffffffca'], [.36, '#ffffff'], [1, '#ffffff00']]);
    c.fillRect(0, 0, 256, 256);
  } else if (kind === 'smoke197') {
    // Nested billows and finer, irregular curls. Seeded layers avoid flicker on resize.
    const lobes = [];
    for (let j = 0; j < 15; j++) {
      const a = random() * tau, r = 65 * Math.sqrt(random());
      const x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r;
      lobes.push([x, y]);
      glow(x, y, 52 + random() * 10, [[0, '#c9d0d634'], [.53, '#949da427'], [1, '#91959800']]);
    }
    for (let j = 0; j < 50 * detail; j++) {
      const [x, y] = lobes[j % lobes.length];
      const a = random() * tau, r = 6 + random() * 26;
      const size = 8 + 22 * random();
      glow(x + r * Math.cos(a), y + r * Math.sin(a), size,
        [[0, j % 3 ? '#b7c0c81e' : '#74818a29'], [1, '#8f959c00']]);
    }
  } else {
    throw new Error('Unknown effects sprite ' + kind);
  }
  return canvas;
}

function createEffects15() {
  const preference = 'orbit.effects.detail15';
  let detail = 2;
  try {
    const saved = Number(localStorage.getItem(preference));
    if ([1, 2, 3].includes(saved)) detail = saved;
  } catch {}

  function texture(kind, level = detail) {
    const map = new Be(paintSprite15(document.createElement('canvas'), kind, level));
    map.needsUpdate = true;
    return map;
  }

  function rebuild(level) {
    if (detail === level) return;
    const retired = new Set();
    for (const key of ['particles', 'rain', 'snow', 'bubbles']) {
      const sampler = weatherTypes172[key].mat.uniforms.sprite16;
      retired.add(sampler.value);
      sampler.value = texture(key, level);
    }
    for (const key of ['embers197', 'shafts197', 'smoke197']) {
      const next = texture(key, level);
      for (const { m } of fxGroups197[key].items) {
        retired.add(m.material.map);
        m.material.map = next;
      }
    }
    // Release shared GPU textures only after every clone has switched.
    for (const map of retired) map.dispose();
    detail = level;
    gi = true;
  }

  function mount(section) {
    const row = document.createElement('div');
    row.style.cssText = 'display:grid;grid-template-columns:auto minmax(34px,1fr) 42px;gap:9px;align-items:center;margin-block:7px 10px;font:500 12px system-ui;color:#ddebf4';
    const title = document.createElement('span');
    title.textContent = 'Effects detail';
    const slider = document.createElement('input');
    slider.id = 'effectsDetail15';
    slider.type = 'range';
    slider.min = '1';
    slider.max = '3';
    slider.step = '1';
    slider.value = String(detail);
    slider.setAttribute('aria-label', title.textContent);
    slider.title = 'Texture resolution for weather, particles, embers, smoke and light shafts';
    const output = document.createElement('output');
    output.setAttribute('for', slider.id);
    output.style.cssText = 'font:500 11px system-ui;text-align:right;color:#91dbce';
    function show() {
      const level = Number(slider.value);
      output.textContent = (64 << level) + ' px';
      slider.setAttribute('aria-valuetext', output.textContent);
      slider.style.setProperty('--orbitFill186', (level - 1) * 50 + '%');
    }
    let frame = 0;
    slider.addEventListener('input', () => {
      show();
      try { localStorage.setItem(preference, slider.value); } catch {}
      if (!frame) frame = requestAnimationFrame(() => {
        frame = 0;
        rebuild(Number(slider.value));
      });
    });
    show();
    row.append(title, slider, output);
    section.querySelector('summary').after(row);
  }
  return { texture, mount };
}

module.exports = function prepareEffects15(html) {
  function locate(marker) {
    const at = html.indexOf(marker);
    if (at < 0 || html.lastIndexOf(marker) !== at) throw new Error('Effects marker changed ' + marker);
    return at;
  }
  // Heat, mist and grain follow the same clock in Cinema and the viewer.
  const clock = locate('u.time172.value=performance.now()*.001;');
  html = html.slice(0, clock) + 'u.time172.value=timeUniform24.value;' +
    html.slice(clock + 'u.time172.value=performance.now()*.001;'.length);
  const weather = locate('function texture172(kind){');
  const inputs = locate("for(let k of ['particles','rain','storm','heat','snow','bubbles','mist'])");
  const extras = locate('function tex197(kind){');
  const leaves = locate("const leafPart24=meshes24('dry_quiver_leaf')");
  const panel = locate("const fxPanel25=Qt('effectsBox172');");
  if (!(weather < inputs && inputs < extras && extras < leaves && leaves < panel)) {
    throw new Error('Effects initialization order changed');
  }
  const read = filename => require('node:fs').readFileSync(require.resolve('./' + filename), 'utf8')
    .split('if (typeof module')[0];
  // Retain the existing controls, persistence and extra-effects pools.
  // Caustics now use the depth pass, with no atlas or duplicated planes.
  function cut(start, end, replacement) {
    const a = locate(start), b = locate(end);
    if (a >= b) throw Error('Effects section out of order: ' + start);
    html = html.slice(0, a) + replacement + html.slice(b);
  }
  cut("if(id==='caustics197'){const sc=", "if(id==='leaves197')m.scale.setScalar(scale*1.45)", '');
  cut("else if(id==='caustics197'){y=.025;", "else{if(id==='embers197'||id==='smoke197')", '');
  cut('const cf=Math.floor(sec*12)%24;', 'for(const [id,o] of Object.entries(fxGroups197))', '');
  cut('caustics197:16,', 'embers197:180,leaves197:65,smoke197:48', '');
  const create = locate('const group=new ri();Ga.add(group);group.visible=false;const mat=new Er({map:tex197(id)');
  html = html.slice(0, create) + "if(id==='caustics197')continue;" + html.slice(create);
  const mount = locate("const fxPanel25=Qt('effectsBox172');");
  const factory = [paintSprite15,createEffects15,'const effects15 = createEffects15();',
    read('scene-weather16.cjs'),read('weather-runtime16.cjs')].join('\n');
  return html.slice(0, weather) + factory + html.slice(inputs, extras) + `
function tex197(kind) {
  if (kind === 'leaves197') return assetTexture24('dry_quiver_leaf', false);
  return effects15.texture(kind);
}
` + html.slice(leaves, mount) + 'effects15.mount(effectsSection);\n' + html.slice(mount);
};
