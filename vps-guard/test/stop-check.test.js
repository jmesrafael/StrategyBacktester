'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { evaluate, shouldAlert } = require('../stop-check.js');

const pos = (id, extra = {}) => ({ symbol: 'SOL_USDT', positionId: id, side: 'LONG', holdVol: 10, ...extra });
const stop = (id, extra = {}) => ({ id: 1, positionId: id, state: 1, isFinished: 0, stopLossPrice: 95, vol: 10, ...extra });

test('every position has a live stop: no problems', () => {
  assert.deepStrictEqual(evaluate([pos(1), pos(2)], [stop(1), stop(2)]), { problems: [], notes: [] });
});
test('no stop at all is a problem', () => {
  const r = evaluate([pos(1)], []);
  assert.strictEqual(r.problems.length, 1);
  assert.match(r.problems[0], /NO STOP ORDER/);
});
test('finished, cancelled or take-profit-only orders do not count', () => {
  for (const s of [stop(1, { isFinished: 1 }), stop(1, { state: 3 }), stop(1, { stopLossPrice: 0, takeProfitPrice: 110 })]) {
    assert.strictEqual(evaluate([pos(1)], [s]).problems.length, 1);
  }
});
test('a stop for another position does not cover this one', () => {
  assert.strictEqual(evaluate([pos(1)], [stop(2)]).problems.length, 1);
});
test('ids compare as text (number vs string)', () => {
  assert.strictEqual(evaluate([pos(77)], [stop('77')]).problems.length, 0);
});
test('a stop that covers less than the position is flagged; within tolerance is not', () => {
  assert.match(evaluate([pos(1)], [stop(1, { vol: 4 })]).problems[0], /covers 4 of 10/);
  assert.strictEqual(evaluate([pos(1)], [stop(1, { vol: 9.95 })]).problems.length, 0);
});
test('missing vol on the stop is not treated as undersized', () => {
  assert.strictEqual(evaluate([pos(1)], [stop(1, { vol: undefined })]).problems.length, 0);
});
test('a live stop left behind for a closed position is a note, not a problem', () => {
  const r = evaluate([], [stop(9)]);
  assert.strictEqual(r.problems.length, 0);
  assert.strictEqual(r.notes.length, 1);
});
test('null inputs do not throw', () => {
  assert.deepStrictEqual(evaluate(null, null), { problems: [], notes: [] });
});
test('alert on change, quiet while unchanged, repeat after 6 h, quiet when healthy', () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sc-')), 's.json');
  const t0 = 1_000_000_000_000;
  assert.strictEqual(shouldAlert(f, 'A', t0), true);
  assert.strictEqual(shouldAlert(f, 'A', t0 + 3600e3), false);
  assert.strictEqual(shouldAlert(f, 'B', t0 + 3600e3), true);
  assert.strictEqual(shouldAlert(f, 'B', t0 + 3600e3 + 6 * 3600e3), true);
  assert.strictEqual(shouldAlert(f, '', t0 + 20 * 3600e3), false);
  assert.strictEqual(shouldAlert(f, 'B', t0 + 21 * 3600e3), true);   // a problem after recovery alerts again
});
