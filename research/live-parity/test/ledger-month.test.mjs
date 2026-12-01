// node --test research/live-parity/test/ledger-month.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { previousMonth, monthRange, usdFromClosedTrades, normalizeLiveCsv, checkExport, newestEvent } from '../ledger-month.mjs';

test('default month is the previous UTC month', () => {
  assert.equal(previousMonth(new Date('2026-12-01T00:00:00Z')), '2026-11');
  assert.equal(previousMonth(new Date('2027-01-15T10:00:00Z')), '2026-12');
  assert.equal(previousMonth(new Date('2026-03-31T23:59:59Z')), '2026-02');
  assert.deepEqual(monthRange('2026-11'), [Date.UTC(2026, 10, 1), Date.UTC(2026, 11, 1)]);
});

test('live-usd month from closed_trades: by close time (UTC), per bot, rounded to cents, other wallets ignored', () => {
  const rows = [
    { wallet: 'bbcore', closed_at: '2026-11-01T00:00:00+00:00', realized_usd: '10.005', fees_usd: '-1.10', funding_usd: '0.20' },
    { wallet: 'bbcore', closed_at: '2026-11-30T23:59:59Z', realized_usd: '-4.00', fees_usd: '-0.5', funding_usd: null },
    { wallet: 'bbcore', closed_at: '2026-12-01T00:00:00Z', realized_usd: '99', fees_usd: '-9', funding_usd: '9' },      // next month
    { wallet: 'bbcore', closed_at: '2026-10-31T23:59:59Z', realized_usd: '99', fees_usd: '-9', funding_usd: '9' },      // month before
    { wallet: 'tcore', closed_at: '2026-11-10T12:00:00Z', realized_usd: -4.61, fees_usd: -0.38, funding_usd: -0.09 },
    { wallet: 'cbb', closed_at: '2026-11-10T12:00:00Z', realized_usd: 500, fees_usd: 0, funding_usd: 0 },              // paper coin-lab wallet
  ];
  assert.deepEqual(usdFromClosedTrades(rows, '2026-11'), {
    bbcore: { trades: 2, usd: 6.01, fees: -1.6, funding: 0.2 },
    icore: { trades: 0, usd: 0, fees: 0, funding: 0 },
    tcore: { trades: 1, usd: -4.61, fees: -0.38, funding: -0.09 },
  });
});

test('export without closed_trades is reported', () => {
  assert.match(checkExport({ ledger: [] }), /closed_trades/);
  assert.equal(checkExport({ closed_trades: [] }), null);
});

const ROW = 'bbcore,entry,SOL,-1,1792857609,1792843200,99.62,104.31,6,0.6,0.053796,,,,SOL_USDT|SHORT|1792843200000';
const ROW2 = 'icore,exit,SOL,-1,1795000000,,,,,,,95.1,target,3.5,SOL_USDT|SHORT|1792843200000';
test('live csv: plain file, and the Supabase editor export, give the same lines', () => {
  const plain = ROW + '\n' + ROW2 + '\n';
  assert.equal(normalizeLiveCsv(plain), plain);
  assert.equal(normalizeLiveCsv('﻿csv\r\n"' + ROW + '\r\n' + ROW2 + '"\r\n'), plain);
  assert.equal(newestEvent(plain), 1795000000);
  assert.throws(() => normalizeLiveCsv('id,name\n1,x\n'), /not a live-trades row/);
  assert.throws(() => normalizeLiveCsv(''), /no trades/);
});
