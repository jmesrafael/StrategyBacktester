// Pre-2020 history: Binance SPOT candles (api.binance.com, public) for coins listed before 2020, spliced in front of the perp library.
//   node spot-history.js            download + splice every coin in SPOT_COINS
//   node spot-history.js BTC,ETH    just these
// Output: binance-spot/{1h,4h}/<COIN>.json      raw spot, from first spot bar up to the perp start (or to now if the coin has no perp file)
//         binance-spliced/{1h,4h}/<COIN>.json   spot bars before the first perp bar + the perp bars from binance-futures. Same row format [t,o,h,l,c,vol]
//         binance-spliced/MANIFEST.json         per coin: splice time, price jump at the splice, gaps
// Spot and perp are different markets: the splice is for stress tests of long history, not for funding-dependent logic (no funding before the perp existed).
const fs = require('fs'), path = require('path');
const SPOT = path.join(__dirname, 'binance-spot'), SPL = path.join(__dirname, 'binance-spliced'), PERP = path.join(__dirname, 'binance-futures');
const SPOT_COINS = 'BTC ETH BNB NEO LTC QTUM ADA XRP IOTA XLM ONT TRX ETC VET LINK HOT ZIL ZRX FET BAT ZEC IOST CELR DASH THETA ENJ ATOM TFUEL ONE ALGO DOGE DUSK ANKR WIN MTL CVC CHZ BAND XTZ RVN HBAR KAVA STX ARPA RLC IOTX BCH FTT'.split(' ');
const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
const COINS = args.length ? args.join(',').split(',').map(s => s.toUpperCase()) : SPOT_COINS;
const TF = [['1h', 3600], ['4h', 14400]];
const sleep = ms => new Promise(r => setTimeout(r, ms));
let last = 0;
async function jget(u) {
  for (let i = 0; i < 8; i++) {
    const w = 200 - (Date.now() - last); if (w > 0) await sleep(w); last = Date.now();
    let r; try { r = await fetch(u); } catch (e) { await sleep(2000 * (i + 1)); continue; }
    if (r.ok) return r.json();
    if (r.status === 429 || r.status === 418) { await sleep(+(r.headers.get('retry-after') || 30) * 1000); continue; }
    if (r.status === 400) throw new Error(`400 ${await r.text()} ${u}`);
    await sleep(2000 * (i + 1));
  }
  throw new Error('fetch failed ' + u);
}
async function klines(sym, iv, secs, endSec) { // closed bars from the first spot bar; stops before endSec (exclusive open time)
  const out = []; const now = Math.floor(Date.now() / 1000); let s = 0;
  for (;;) {
    const j = await jget(`https://api.binance.com/api/v3/klines?symbol=${sym}&interval=${iv}&limit=1000&startTime=${s * 1000}`);
    if (!j.length) break;
    for (const k of j) { const t = k[0] / 1000; if (t + secs <= now && (endSec == null || t < endSec)) out.push([t, +k[1], +k[2], +k[3], +k[4], +k[5]]); }
    const l = j[j.length - 1][0] / 1000;
    if (j.length < 1000 || l + secs > now || (endSec != null && l + secs >= endSec)) break;
    s = l + secs;
  }
  const o = []; out.sort((a, b) => a[0] - b[0]); for (const r of out) if (!o.length || o.at(-1)[0] !== r[0]) o.push(r);
  return o;
}
const iso = t => new Date(t * 1000).toISOString().slice(0, 16).replace('T', ' ');
function check(rows, secs) {
  let gaps = 0, missing = 0, bad = 0;
  for (let i = 0; i < rows.length; i++) {
    const [t, o, h, l, c] = rows[i];
    if (!(h >= Math.max(o, c) && l <= Math.min(o, c) && l > 0)) bad++;
    if (i && rows[i][0] - rows[i - 1][0] !== secs) { gaps++; missing += (rows[i][0] - rows[i - 1][0]) / secs - 1; }
  }
  return { bars: rows.length, first: rows.length ? iso(rows[0][0]) : null, last: rows.length ? iso(rows.at(-1)[0]) : null, gaps, missing, bad };
}
(async () => {
  for (const d of [SPOT, SPL]) for (const [tf] of TF) fs.mkdirSync(path.join(d, tf), { recursive: true });
  const mf = fs.existsSync(path.join(SPL, 'MANIFEST.json')) ? JSON.parse(fs.readFileSync(path.join(SPL, 'MANIFEST.json'))) : { note: 'Binance spot before the perp listing + Binance USDT-M perp after it. Closed candles only.', coins: {} };
  for (const c of COINS) {
    const m = { };
    for (const [tf, secs] of TF) {
      const pf = path.join(PERP, tf, `${c}.json`);
      const perp = fs.existsSync(pf) ? JSON.parse(fs.readFileSync(pf)) : [];
      const end = perp.length ? perp[0][0] : null;
      const spot = await klines(`${c}USDT`, tf, secs, end);
      fs.writeFileSync(path.join(SPOT, tf, `${c}.json`), JSON.stringify(spot));
      const sp = spot.filter(r => end == null || r[0] < end), merged = sp.concat(perp);
      fs.writeFileSync(path.join(SPL, tf, `${c}.json`), JSON.stringify(merged));
      let jump = null;
      if (sp.length && perp.length) jump = +((perp[0][1] / sp.at(-1)[4] - 1) * 100).toFixed(3); // perp first open vs spot last close, %
      m[tf] = { ...check(merged, secs), spot_bars: sp.length, perp_bars: perp.length, splice: end ? iso(end) : 'none (spot only)', jump_pct: jump };
    }
    mf.coins[c] = m;
    console.log(c, m['1h'].first, '->', m['1h'].splice, '1h bars', m['1h'].bars, 'gaps', m['1h'].gaps, 'jump%', m['1h'].jump_pct);
    fs.writeFileSync(path.join(SPL, 'MANIFEST.json'), JSON.stringify(mf, null, 1));
  }
})();
