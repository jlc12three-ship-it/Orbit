const assert = require('node:assert/strict');
const { test } = require('node:test');
const { cinemaExportBudget, waitForCinemaExport, waitForCinemaQueue, runCinemaCleanup, cinemaSavedMessage } = require('../scripts/cinema-export.cjs');

test('Cinema accepts the byte budget and stops before retaining an oversized chunk', () => {
  const budget = cinemaExportBudget(100);
  budget.add(40);
  assert.throws(() => budget.add(61), /export memory limit/);
  budget.add(60);
  assert.throws(() => budget.add(1), /export memory limit/);
  for (const value of [NaN, -10, Infinity, .1]) assert.throws(() => budget.add(value), /Invalid encoded/);
});

test('a pending encoder flush can be cancelled', async () => {
  const controller = new AbortController();
  const pending = waitForCinemaExport(new Promise(() => {}), controller.signal);
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(await waitForCinemaExport(Promise.resolve('done'), new AbortController().signal), 'done');
});

test('an unresponsive finalisation times out without leaking an abort listener', async () => {
  const controller = new AbortController();
  await assert.rejects(waitForCinemaExport(new Promise(() => {}), controller.signal, 10, 'Encoder timed out.'), /Encoder timed out/);
  controller.abort();
  await assert.rejects(waitForCinemaExport(Promise.reject(Error('late encoder error')), controller.signal), { name: 'AbortError' });
});

test('encoder queue may drain, but a stuck queue fails rather than freezing the export', async () => {
  const signal = new AbortController().signal;
  const encoder = { encodeQueueSize: 9, state: 'configured' };
  let now = 0;
  await waitForCinemaQueue(encoder, signal, () => null, {
    now: () => now, wait: async () => { now += 3; encoder.encodeQueueSize--; }, stallMs: 5,
  });
  assert.equal(encoder.encodeQueueSize, 6);
  encoder.encodeQueueSize = 9;
  await assert.rejects(waitForCinemaQueue(encoder, signal, () => null, {
    now: () => now, wait: async () => { now += 3; }, stallMs: 5,
  }), /stopped making progress/);
});

test('graphics context loss aborts a pending video operation distinctly from user cancellation', async () => {
  const controller = new AbortController();
  const pending = waitForCinemaExport(new Promise(() => {}), controller.signal);
  controller.abort(Error('Graphics context lost.'));
  await assert.rejects(pending, /Graphics context lost/);
});

test('cleanup proceeds even when individual media or graphics restoration steps fail', () => {
  const steps = [];
  const error = runCinemaCleanup([
    () => { steps.push('recorder'); throw Error('recorder failed'); },
    () => steps.push('tracks'),
    () => { steps.push('graphics'); throw Error('graphics lost'); },
    () => steps.push('controls'),
  ]);
  assert.equal(error.message, 'recorder failed');
  assert.deepEqual(steps, ['recorder', 'tracks', 'graphics', 'controls']);
});

test('export status distinguishes committed file, browser download and cancellation', () => {
  assert.equal(cinemaSavedMessage('saved', true), 'Video exported (60 FPS).');
  assert.equal(cinemaSavedMessage('download', true), 'Video download started.');
  assert.equal(cinemaSavedMessage('cancelled', false), 'Video save cancelled.');
});
