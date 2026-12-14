const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');

test('large creature contour scans yield during face processing and retain the traced cross-section', () => {
  const source = fs.readFileSync(require.resolve('../renderer/viewer-runtime.js'), 'latin1');
  const functions = source.slice(source.indexOf('function creatureSections('), source.indexOf('function traceCreatureLegs('));
  class Point {
    constructor(x = 0, y = 0, z = 0) { Object.assign(this, { x, y, z }); }
    fromBufferAttribute(attribute, index) {
      const fixtureStart = attribute.count - attribute.points.length;
      // Faces outside the sampled height range still exercise the large-mesh loop.
      [this.x, this.y, this.z] = attribute.points[index - fixtureStart] ?? [0, -1, 0];
      return this;
    }
    applyMatrix4() { return this; }
    clone() { return new Point(this.x, this.y, this.z); }
    addScaledVector(other, scale) {
      this.x += other.x * scale;
      this.y += other.y * scale;
      this.z += other.z * scale;
      return this;
    }
    setY(y) { this.y = y; return this; }
  }
  const points = [];
  const footprint = [[-2, -1], [2, -1], [2, 1], [-2, 1]];
  for (const [i, [x, z]] of footprint.entries()) {
    const [nextX, nextZ] = footprint[(i + 1) % footprint.length];
    points.push([x, 0, z], [nextX, 0, nextZ], [nextX, 3, nextZ],
      [x, 0, z], [nextX, 3, nextZ], [x, 3, z]);
  }
  const position = { points, count: points.length * 2700 };
  const mesh = { center: new Point(), size: { y: 3 }, bounds: { min: { y: 0 } } };
  const side = new Point(1, 0, 0);
  const direction = new Point(0, 0, 1);
  const matrixWorld = { clone() { return this; } };
  const { scanCreatureSections, creatureSections } = vm.runInNewContext(
    functions + '\n({ scanCreatureSections, creatureSections })',
    { N: Point, poseLayers: null, pi: { geometry: { attributes: { position } }, matrixWorld } }
  );
  const scan = scanCreatureSections(mesh, direction, side);
  let step = scan.next();
  assert.equal(step.done, false);
  assert.ok(step.value > 0 && step.value < 60);
  let previous = step.value;
  while (!step.done) {
    assert.ok(step.value >= previous);
    previous = step.value;
    step = scan.next();
  }
  assert.ok(previous >= 95);
  assert.equal(step.value.length, 31);
  const contour = step.value[15][0];
  assert.deepEqual([contour.x, contour.z, contour.w, contour.l, contour.area], [0, 0, 4, 2, 8]);
  assert.equal(JSON.stringify(step.value), JSON.stringify(creatureSections(mesh, direction, side)));
});
