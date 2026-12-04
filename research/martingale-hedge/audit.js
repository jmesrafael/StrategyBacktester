// audit.js: look-ahead audit. Rebuild BTC from data truncated at several cut points; every signal and feature
// known at a 15m bar must be identical to the full-data value (a peeking feature changes when the future is removed).
'use strict';
const L = require('./lib.js');
const rows = L.readRows('BTC'), full = L.load('BTC');
let bad = 0, checked = 0;
for (const cutDate of ['2021-06-17T13:45:00Z', '2022-11-09T02:15:00Z', '2024-03-05T21:30:00Z']) {
  const cut = Date.parse(cutDate) / 1000, tr = L.load('BTC', rows.filter((r) => r[0] < cut)), sec = tr.m15.sec, n = tr.m15.T.filter((x) => x + sec <= cut).length; // closed bars only: a half-built last bar is never acted on
  for (const e of L.ENTRIES) for (const f of L.FILTERS) for (const v of [false, true]) {
    const a = L.signal(full, e, f, v), b = L.signal(tr, e, f, v);
    for (let i = 0; i < n; i++) { checked++; if (a[i] !== b[i]) { bad++; if (bad < 10) console.log('MISMATCH', cutDate, e, f, v, i); } }
  }
  for (const k of ['atr', 'rsi', 'sh', 'sl']) for (let i = 0; i < n; i++) { const x = full[k][i], y = tr[k][i]; if (!(x === y || (x !== x && y !== y) || Math.abs(x - y) < 1e-9 * Math.abs(x))) { bad++; if (bad < 20) console.log('FEATURE', k, i, x, y); } }
  for (const k of ['c1', 'e1', 'c4', 'e4', 'top', 'bot']) for (let i = 0; i < n; i++) { const x = full.F[k][i], y = tr.F[k][i]; if (!(x === y || (x !== x && y !== y) || Math.abs(x - y) < 1e-9 * Math.abs(x))) { bad++; if (bad < 30) console.log('HTF', k, i, x, y); } }
}
console.log(`checked ${checked} signal values + features at 3 cut points: ${bad ? bad + ' MISMATCHES (look-ahead!)' : 'all identical (no look-ahead)'}`);
