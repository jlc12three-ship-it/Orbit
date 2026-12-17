const assert = require('node:assert/strict');
const test = require('node:test');
const { pairedSupportParts, levelArmSpan, shoulderMerge } = require('../scripts/rig-scan.cjs');

test('two matching boots link through the pelvis to a broad upper shell', () => {
  function box(x, lower, width, upper) {
    const min = { x: x - width/2, y: -.08, z: lower };
    const max = { x: x + width/2, y: .08, z: upper };
    const center = { x, y: 0, z: (upper+lower)/2 };
    return { center, bounds: { min, max }, size: { x: width, y: .16, z: upper-lower }, area: width*(upper-lower) };
  }
  const feet = [-.12,.12].map(x => box(x, 0, .12, .19));
  const hips = box(0, .21, .38, .5);
  const torso = box(0, .49, 1.3, 1);
  const prop = box(.4, .28, .14, .55);
  const result = pairedSupportParts([torso,hips,...feet,prop], 0, 1);
  assert.equal(result.core, torso);
  assert.deepEqual(result.linked, new Set([torso,hips,...feet]));
  assert.equal(pairedSupportParts([torso,hips,feet[0]], 0, 1), null);
  assert.equal(pairedSupportParts([torso,...feet], 0, 1), null);
  assert.equal(pairedSupportParts([box(0,.49,.4,1),hips,...feet], 0, 1), null);
  assert.equal(pairedSupportParts([torso,hips,...feet,box(0,0,.4,1)], 0, 1), null);
});

test('level arms require paired ground support and two slim, aligned spans across yaw angles', () => {
  for (const angle of [0, .5, Math.PI/2]) {
    const axis = { x: Math.cos(angle), z: Math.sin(angle) };
    const samples = [-1,1].flatMap(sign => Array.from({ length: 25 }, (_,i) => {
      const t = sign*(.3+i*.008);
      return { x: t*axis.x, y: .75+i*.001, z: t*axis.z };
    }));
    const scan = (points, two=1) => levelArmSpan(points,0,1,{x:0,z:0},axis,1.3,{two,four:0});
    assert.equal(scan(samples), .762);
    assert.equal(scan(samples,0), null);
    assert.equal(scan(samples.slice(25)), null);
    assert.equal(scan(samples.map((p,i) => i<25 ? {...p,y:.53} : p)), null);
    assert.equal(scan(samples.map((p,i) => ({...p,y:i%2?.8:.52}))), null);
  }
});

test('A-pose shoulder merge needs three successive, bilateral arm contours', () => {
  const point = (x,y) => ({
    x,y,clone:()=>point(x,y),lerp(other,t){this.x += t*(other.x-x); return this;},
    setY(height){this.y=height;return this;}
  });
  const contour = (z,y,l=.08) => ({x:0,z,w:.07,l,point:point(z,y)});
  const rows = Array.from({length:31},()=>[]);
  for(let i=21;i<=23;i++) {
    const d=.14+(23-i)*.045;
    rows[i]=[-d,0,d].map(offset=>contour(offset,i/36));
  }
  rows[24]=[contour(0,24/36,.29)];
  const scan = () => shoulderMerge(rows,1,{two:1});
  const [left,right] = scan();
  assert(left.x < 0 && right.x > 0 && left.y === 24/36);
  rows[22].pop();
  assert.equal(scan(),null);
});
