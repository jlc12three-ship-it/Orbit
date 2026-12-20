// The fog uses the depth pass, so it needs no duplicate invisible geometry.
for (const kind of Object.keys(weatherSpec16)) weatherTypes172[kind] = makeWeather16(kind);
let lastWeather172 = 0, flash172 = 0, nextFlash172 = 0;
let weatherTime16 = 0;
const drift16 = { x: 0, z: 0 };

function tick172(t) {
  const dt = Math.min(.08, Math.max(0, (t - lastWeather172) * .001));
  lastWeather172 = t;
  const target = +Qt('rotation122').value * Math.PI / 180;
  const delta = target - rotationApplied188;
  if (Math.abs(delta) > .0001) {
    rotationApplied188 += delta * Math.min(1, dt * 8);
    if (Math.abs(target - rotationApplied188) < .0001) rotationApplied188 = target;
    world134();
  }

  const active = sampleWeather16(dt);
  const storm = fx176('storm172');
  if (storm) {
    if (t > nextFlash172) {
      flash172 = t;
      nextFlash172 = t + 1800 + Math.random() * 4500;
    }
    weatherLight172.intensity = storm * 7 * Math.max(0, 1 - (t - flash172) / 180);
  } else weatherLight172.intensity = 0;
  if (storm || active) gi = true;
}

function sampleWeather16(dt) {
  const moving = Qt('motion171').checked, wind = fx176('wind171');
  if (moving) {
    const angle = +Qt('dir171').value * Math.PI / 180;
    weatherTime16 += dt;
    drift16.x += dt * wind * Math.cos(angle);
    drift16.z += dt * wind * Math.sin(angle);
  }
  timeUniform24.value = weatherTime16;
  windUniform24.value = moving ? wind : 0;
  if (extraReady197) tickExtra197(weatherTime16 * 1000);
  const floorY = air17(setName123) ? -3 : floor.position.y;
  const power = +(Qt('scenePower190')?.value ?? 1);
  const illumination = Math.min(1.1, power, .18 + .27 * lights[0].intensity + .14 * lights[1].intensity);
  let active = fx176('mist172') || fx176('heat172') || fx176('caustics197');
  for (const [kind, field] of Object.entries(weatherTypes172)) {
    const strength = fx176(kind + '172');
    updateWeather16(kind, field, strength, floorY, wind, illumination);
    active ||= strength;
  }
  return moving && active;
}

// Both video encoders supply the exact presentation time. Sampling relative
// to a saved origin avoids drift and leaves preview motion intact on cancel.
let weatherOrigin16;
function beginWeatherExport16() {
  weatherOrigin16 = { time: weatherTime16, x: drift16.x, z: drift16.z };
}
function renderWeatherExport16(elapsed) {
  weatherTime16 = weatherOrigin16.time;
  drift16.x = weatherOrigin16.x;
  drift16.z = weatherOrigin16.z;
  sampleWeather16(elapsed);
}
function endWeatherExport16() {
  renderWeatherExport16(0);
  lastWeather172 = performance.now();
  weatherOrigin16 = undefined;
}
