const { test } = require('node:test');
const assert = require('node:assert/strict');
const { broadBipedGuide, rigGroundEvidence } = require('../scripts/rig-scan.cjs');

// Simplified standing figure with separate bent arms and a wide torso.
// Sampled sections use the scan's depth/lateral convention. The world
// positions can rotate independently of the arbitrary PCA axis sign.
function upright(angle = 0, sign = 1, scale = 1) {
  return Array.from({ length: 31 }, (_, row) => {
    const parts = [];
    function part(side, front, width, depth) {
      const point = {
        x: scale * (side * Math.cos(angle) + front * Math.sin(angle)),
        y: scale * (row + .43) / 36,
        z: scale * (front * Math.cos(angle) - side * Math.sin(angle))
      };
      parts.push({ row, x: -front*scale*sign, z: side*scale*sign, w: depth*scale,
        l: width*scale, area: depth*width*scale**2, point });
    }
    if (row >= 13) part(0, 0, .9, .4);
    for (const sign of [-1,1]) {
      if (row < 13) part(sign*.17, .015, .10, .11);
      if (row >= 8 && row <= 19) part(sign*.34, Math.max(0,15-row)*.035, .09, .11);
    }
    if (row >= 26 && row <= 29) part(0, .24, .21, .17);
    return parts;
  });
}

test('paired supports and bent arms recover a broad upright pose', () => {
  const rows = upright();
  assert.ok(rigGroundEvidence(rows,1).two >= .57);
  const guide = broadBipedGuide(rows,1);
  assert.equal(guide.length,23);
  assert.ok(guide[2][1] > guide[1][1] && guide[1][1] > guide[0][1]);
  for (const [shoulder,elbow,wrist,palm,hip,knee,ankle,toe] of [
    [3,4,5,19,17,9,10,21], [6,7,8,20,18,11,12,22]
  ]) {
    assert.ok(guide[shoulder][1] > guide[elbow][1] && guide[elbow][1] > guide[wrist][1]);
    assert.ok(guide[palm][2] > guide[wrist][2] && guide[wrist][2] > guide[elbow][2]);
    assert.ok(guide[hip][1] > guide[knee][1] && guide[knee][1] > guide[ankle][1]);
    assert.ok(guide[toe][1] < guide[ankle][1]);
    assert.ok(guide[ankle][0]*guide[palm][0] > 0);
  }
});

test('yaw, scan axis reversal and scale preserve anatomical left and right', () => {
  const original = broadBipedGuide(upright(),1);
  for (const angle of [Math.PI/2, .53, Math.PI]) {
    const rotated = broadBipedGuide(upright(angle,-1,4),4);
    for (const [i,[x,y,z]] of original.entries()) {
      const expected = [x*Math.cos(angle)+z*Math.sin(angle), y, z*Math.cos(angle)-x*Math.sin(angle)];
      expected.forEach((v,k) => assert.ok(Math.abs(rotated[i][k]-4*v)<1e-8));
    }
  }
});

test('a second ground pair, missing arm or absent head leaves the existing fit in charge', () => {
  const four = upright();
  for (const row of four.slice(0,7)) row.push(...row.map(p=>({...p, x:p.x+.4})));
  assert.equal(broadBipedGuide(four,1), null);
  const oneArm = upright();
  for (const row of oneArm.slice(13,20)) row.pop();
  assert.equal(broadBipedGuide(oneArm,1), null);
  const noHead = upright();
  for (const row of noHead.slice(26,30)) row.pop();
  assert.equal(broadBipedGuide(noHead,1), null);
});
