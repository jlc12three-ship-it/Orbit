const assert = require('node:assert/strict');
const { test } = require('node:test');
const { cinemaExportBudget, waitForCinemaExport } = require('../scripts/cinema-export.cjs');

test('Cinema accepts the byte budget and stops before retaining an oversized chunk', () => {
  const budget = cinemaExportBudget(100);
  budget.add(40);
  assert.throws(() => budget.add(61), /export memory limit/);
  budget.add(60);
  assert.throws(() => budget.add(1), /export memory limit/);
});

test('a pending encoder flush can be cancelled', async () => {
  const controller = new AbortController();
  const pending = waitForCinemaExport(new Promise(() => {}), controller.signal);
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(await waitForCinemaExport(Promise.resolve('done'), new AbortController().signal), 'done');
});
