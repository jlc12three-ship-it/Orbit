'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(require.resolve('../scripts/scene-pass13.cjs'), 'utf8');
function projection(state) {
  const context = {
    air17: name => ['Sky','Sunset','Isles'].includes(name),
    Qt: name => state[name],
    fx176: name => state.muted ? 0 : +state[name].value,
    get weatherTime16() {
      assert.ok(state.caustics197, 'reading the clock before the panel mounts');
      return state.time;
    }
  };
  const prepare = vm.runInNewContext(source.slice(0, source.indexOf('function createFilm13()')) +
    '\nprepareWater16', context);
  const u = {lightPower13:{}, causticTime16:{}, causticPower16:{}};
  return (name, plain=false) => {
    u.lightPower13.value = state.key;
    prepare(u, name, plain);
    return [u.causticPower16.value, u.causticTime16.value];
  };
}

test('caustics follow the scene clock and light without leaking between views', () => {
  const state = {time:12.75, key:1.3, scenePower190:{value:'1'}};
  const render = projection(state);
  assert.deepEqual(render('Reef'), [0,0]);
  state.caustics197 = {value:'.85'};
  assert.deepEqual(render('Reef'), [.85,12.75]);
  assert.deepEqual(render('Reef', true), [0,0]);
  for (const name of ['Sky','Sunset','Isles']) assert.deepEqual(render(name), [0,0]);
  state.key = .5;
  assert.deepEqual(render('Reef'), [.425,12.75]);
  state.time += .25;
  state.scenePower190.value = '.25';
  assert.deepEqual(render('Kelp'), [.2125,13]);
  state.key = 0;
  assert.deepEqual(render('Kelp'), [0,0]);
  state.key = 1;
  state.muted = true;
  assert.deepEqual(render('Kelp'), [0,0]);
  state.muted = false;
  state.caustics197.value = '0';
  assert.deepEqual(render('Kelp'), [0,0]);
});
