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
    glow(128, 128, 119, [[0, '#fffffff5'], [.36, '#d4eeff79'], [.7, '#cef1ff29'], [1, '#dbedff00']]);
    c.translate(128, 128);
    for (let i = 0; i < 6; i++) {
      c.rotate(tau / 6);
      line(11, '#a6d8fd98', 0, 0, 0, -109);
      line(5, '#ffffffed', 0, 0, 0, -112);
      for (const sign of [-1, 1]) {
        line(5, '#f3faffec', 0, -20, sign * 21, -36, 0, -47);
        for (const [y, w] of [[51, 30], [73, 22], [91, 11]]) {
          line(6, '#e9f7ffe6', 0, -y, sign * w, -y - w * .82);
          line(2.5, '#ffffffde', sign * w * .55, -y - w * .45, sign * w * .6, -y - w);
        }
      }
      glow(0, -104, 13, [[0, '#ffffff'], [1, '#ddf4ff00']]);
    }
  } else if (kind === 'bubbles') {
    // Thin-film colours and opposite reflection arcs leave the centre clear.
    glow(128, 128, 120, [[0, '#78bbef05'], [.63, '#58b3df18'], [.84, '#72cef340'],
      [.924, '#cef9ffa0'], [.948, '#daf5ffdf'], [.972, '#8acfff55'], [1, '#75ccff00']]);
    arc(106, 3.48, 4.94, 5, '#ffccf790');
    arc(104, 4.25, 5.6, 3, '#b5fff5ce');
    arc(99, 3.7, 4.43, 9, '#fcffffea');
    arc(93, 3.82, 4.34, 3, '#beeaff90');
    arc(99, .24, 1.4, 7, '#88eeff95');
    arc(103, .55, .98, 3, '#fff7dedd');
    arc(110, 1.05, 2.35, 2, '#fccafdac');
    glow(60, 58, 29, [[0, '#ffffff'], [.2, '#ffffffde'], [1, '#ddfaff00']]);
    glow(91, 54, 9, [[0, '#ffffff'], [.55, '#ffffffba'], [1, '#ffffff00']]);
    glow(189, 199, 38, [[0, '#ffdcff89'], [1, '#b5fbff00']]);
  } else if (kind === 'particles') {
    // The material supplies the scene-specific tint.
    glow(128, 128, 126, [[0, '#ffffff'], [.19, '#fffffff5'], [.41, '#fffbda9d'],
      [.72, '#ffe8ae45'], [1, '#ffe0a000']]);
    for (const sign of [-1, 1]) {
      c.save();
      c.translate(128, 128);
      c.rotate(sign * .86);
      c.scale(.36, 1);
      glow(0, -41, 38, [[0, '#fff9dcbe'], [1, '#fffbea00']]);
      c.restore();
    }
    glow(128, 128, 39, [[0, '#ffffff'], [.5, '#fffef2fc'], [1, '#fffbe100']]);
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
    const targets = new Map();
    for (const key of ['particles', 'rain', 'snow', 'bubbles']) {
      targets.set(key, [weatherTypes172[key].mat]);
    }
    for (const key of ['embers197', 'shafts197', 'smoke197']) {
      targets.set(key, fxGroups197[key].items.map(item => item.m.material));
    }
    // All clones of one effect share a single map. Release the old GPU
    // texture only after every clone has switched, leaving atlas offsets alone.
    const retired = new Set();
    for (const [kind, materials] of targets) {
      const next = texture(kind, level);
      for (const mat of materials) {
        retired.add(mat.map);
        mat.map = next;
      }
    }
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
  const weather = locate('function texture172(kind){');
  const pool = locate('for(let [kind,count] of Object.entries({particles:960,');
  const extras = locate('function tex197(kind){');
  const leaves = locate("const leafPart24=meshes24('dry_quiver_leaf')");
  const panel = locate("const fxPanel25=Qt('effectsBox172');");
  if (!(weather < pool && pool < extras && extras < leaves && leaves < panel)) {
    throw new Error('Effects initialization order changed');
  }
  return html.slice(0, weather) + paintSprite15.toString() + '\n' + createEffects15.toString() + `
const effects15 = createEffects15();
function texture172(kind) { return effects15.texture(kind); }
` + html.slice(pool, extras) + `
function tex197(kind) {
  if (kind === 'leaves197') return assetTexture24('dry_quiver_leaf', false);
  if (kind === 'caustics197') {
    const atlas = assetTexture24('caustic');
    atlas.repeat.set(1 / 6, 1 / 4);
    return atlas;
  }
  return effects15.texture(kind);
}
` + html.slice(leaves, panel) + 'effects15.mount(effectsSection);\n' + html.slice(panel);
};
