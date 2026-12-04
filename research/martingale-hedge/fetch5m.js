// fetch5m.js: 5m Binance USDT-M klines for this study only (the shared library has 1h/4h/funding; its 1m copy is not on this PC).
// Same fetch pattern as candles/update.js (closed bars only, rate-limited). Rows [openTimeSec,o,h,l,c,vol] -> data/<COIN>-5m.json
// Usage: node fetch5m.js BTC,ETH,...     (re-running appends only new closed bars)
'use strict';
const fs = require('fs'), path = require('path');
const START = Date.parse('2020-01-01') / 1000, SECS = 300;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let last = 0;
async function jget(u) {
  for (let i = 0; i < 8; i++) {
    const w = 260 - (Date.now() - last); if (w > 0) await sleep(w); last = Date.now();
    let r; try { r = await fetch(u); } catch (e) { await sleep(2000 * (i + 1)); continue; }
    if (r.ok) return r.json();
    if (r.status === 429 || r.status === 418) { await sleep(+(r.headers.get('retry-after') || 30) * 1000); continue; }
    if (r.status === 400) throw new Error(`400 ${await r.text()} ${u}`);
    await sleep(2000 * (i + 1));
  }
  throw new Error('fetch failed ' + u);
}
async function run(coin) {
  const F = path.join(__dirname, 'data', `${coin}-5m.json`);
  let rows = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F)) : [];
  let s = rows.length ? rows.at(-1)[0] + SECS : START; const now = Date.now() / 1000;
  for (;;) {
    const j = await jget(`https://fapi.binance.com/fapi/v1/klines?symbol=${coin}USDT&interval=5m&limit=1500&startTime=${s * 1000}`);
    if (!j.length) break;
    for (const k of j) { const t = k[0] / 1000; if (t + SECS <= now) rows.push([t, +k[1], +k[2], +k[3], +k[4], +k[5]]); }
    const l = j.at(-1)[0] / 1000; if (j.length < 1500 || l + SECS > now) break; s = l + SECS;
  }
  let gaps = 0; for (let i = 1; i < rows.length; i++) if (rows[i][0] - rows[i - 1][0] !== SECS) gaps++;
  fs.writeFileSync(F, JSON.stringify(rows));
  console.log(coin, rows.length, new Date(rows[0][0] * 1000).toISOString(), '->', new Date(rows.at(-1)[0] * 1000).toISOString(), 'gaps', gaps);
}
(async () => { for (const c of process.argv[2].split(',')) await run(c.trim().toUpperCase()); })();
