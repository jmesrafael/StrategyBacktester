// screen.js - tag the baseline trades with USDT.D states and score every frozen variant. node screen.js [trades.csv]
const fs = require('fs'), path = require('path'), F = require('./features.js');
const file = process.argv[2] || path.join(__dirname, '../../bot-tester/out/usdtd-base/trades.csv');
const [head, ...lines] = fs.readFileSync(file, 'utf8').trim().split(/\r?\n/);
const cols = head.split(',');
const trades = lines.map((l) => { const a = l.split(','), o = Object.fromEntries(cols.map((c, i) => [c, a[i]]));
  return { bot: o.bot, coin: o.coin, dir: +o.dir, t: Date.parse(o.t.replace(' ', 'T') + 'Z') / 1000, x: Date.parse(o.tExit.replace(' ', 'T') + 'Z') / 1000, R: +o.R }; });
const OOS = Date.parse('2024-01-01T00:00Z') / 1000;
const P = { IS: (t) => t.t < OOS, OOS: (t) => t.t >= OOS };
function stats(rows) {                          // rows: [trade, size]
  const s = [...rows].sort((a, b) => a[0].x - b[0].x); let eq = 0, pk = 0, dd = 0, win = 0, gp = 0, gl = 0, n = 0;
  for (const [t, z] of s) { if (!z) continue; const r = t.R * z; n++; eq += r; pk = Math.max(pk, eq); dd = Math.max(dd, pk - eq); if (r > 0) { win++; gp += r; } else gl -= r; }
  return { n, win: 100 * win / n, avg: eq / n, tot: eq, pf: gp / gl, dd, rdd: eq / dd };
}
const names = Object.keys(F.build(F.usdtd())(OOS).v);
const scoreSet = ['d1 ema50', 'h4 ema50', 'h4 BOS state', 'h4 RSI50'];
function variants(at, bd) {                          // each variant: trade -> size
  const tag = new Map(trades.map((t) => [t, at(t.t)]));
  const need = (n) => (t) => (tag.get(t).v[n] === -t.dir ? 1 : 0);             // long needs USDT.D bearish
  const score = (t) => scoreSet.filter((n) => tag.get(t).v[n] === -t.dir).length;
  const V = {};
  for (const n of names) V[n] = need(n);
  V['veto h4 RSI exhausted'] = (t) => { const r = tag.get(t).rsi; return (t.dir === 1 && r < 30) || (t.dir === -1 && r > 70) ? 0 : 1; };
  for (const n of ['h4 fresh CHoCH', 'h4 fresh break', 'h4 sweep', 'd1 EMA50 rejection']) V['veto against ' + n] = (t) => (tag.get(t).v[n] === t.dir ? 0 : 1);
  for (const k of [1, 2, 3]) V['score>=' + k] = (t) => (score(t) >= k ? 1 : 0);
  V['size by score'] = (t) => 0.5 + score(t) / 4;
  const btag = new Map(trades.map((t) => [t, bd(t.t)]));
  const major = (t) => t.coin === 'BTC' || t.coin === 'ETH';
  for (const n of ['d1 ema50', 'h4 ema20/50', 'h4 BOS state', 'h4 RSI50']) {
    V['BTC.D falling=long: ' + n] = (t) => (btag.get(t).v[n] === -t.dir ? 1 : 0);
    V['BTC.D rising=long: ' + n] = (t) => (btag.get(t).v[n] === t.dir ? 1 : 0);
  }
  for (const n of ['h4 ema20/50', 'd1 ema50']) {
    V['block when USDT.D and BTC.D both oppose: ' + n] = (t) => (tag.get(t).v[n] === t.dir && !major(t) && btag.get(t).v[n] === t.dir ? 0 : 1);
    V['need USDT.D, and BTC.D falling for alt longs: ' + n] = (t) => (tag.get(t).v[n] === -t.dir && (major(t) || t.dir < 0 || btag.get(t).v[n] === -1) ? 1 : 0);
  }
  for (const n of ['h4 ema20/50', 'h4 BOS state', 'd1 ema50']) V['half size when USDT.D opposes: ' + n] = (t) => (tag.get(t).v[n] === t.dir ? 0.5 : 1);
  return V;
}
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
function pctRandom(set, kept, value, draws = 2000) {          // share of random same-size selections below `value`
  let below = 0; const a = set.slice();
  for (let d = 0; d < draws; d++) { for (let i = 0; i < kept; i++) { const j = i + Math.floor(rnd() * (a.length - i)); [a[i], a[j]] = [a[j], a[i]]; }
    let s = 0; for (let i = 0; i < kept; i++) s += a[i].R; if (s / kept < value) below++; }
  return 100 * below / draws;
}
const U = F.usdtd(), BD = require('./data/btcd-1h.json');
const make = (pts, lag) => variants(F.build(pts, lag), F.build(BD, lag));
const main = make(U, 0), lag1 = make(U, 3600), lag4 = make(U, 14400), twin = make(F.btcInv(), 0);
const evalOn = (fn, sel) => stats(trades.filter(sel).map((t) => [t, fn(t)]));
const base = {}; for (const p in P) base[p] = evalOn(() => 1, P[p]);
const res = [];
for (const k in main) {
  const r = { name: k };
  for (const p in P) { const s = evalOn(main[k], P[p]); r[p] = s; r[p + 'keep'] = 100 * s.n / base[p].n;
    r[p + 'twin'] = evalOn(twin[k], P[p]); r[p + 'lag1'] = evalOn(lag1[k], P[p]); r[p + 'lag4'] = evalOn(lag4[k], P[p]);
    if (!/size/.test(k)) { const set = trades.filter(P[p]); r[p + 'rand'] = pctRandom(set, s.n, s.avg); } }
  const sized = /size/.test(k), bdOnly = k.startsWith('BTC.D');
  const better = (p, s) => s.avg > base[p].avg && s.rdd > base[p].rdd;
  r.pass = better('IS', r.IS) && better('OOS', r.OOS) && r.ISkeep >= 50 && r.OOSkeep >= 50 && (sized || r.OOSrand >= 95) && (bdOnly || r.OOS.avg > r.OOStwin.avg) && better('OOS', r.OOSlag4);
  res.push(r);
}
const f = (x, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : '-');
const row = (n, s, keep) => `| ${n} | ${s.n} | ${f(keep, 0)}% | ${f(s.win, 1)} | ${f(s.avg, 3)} | ${f(s.pf)} | ${f(s.tot, 0)} | ${f(s.dd, 0)} | ${f(s.rdd, 1)} |`;
let md = `# USDT.D screen of TriCore trades (${trades.length} baseline trades)\n`;
for (const p of ['IS', 'OOS']) {
  md += `\n## ${p === 'IS' ? '2020-2023 (selection)' : '2024-2026 (unseen)'}\n\n| variant | trades | kept | win % | avg R | PF | total R | max DD R | R/DD | beats random % | BTC-twin avg R | 4h-late avg R |\n|---|---|---|---|---|---|---|---|---|---|---|---|\n`;
  md += row('**baseline (no filter)**', base[p], 100) + ' - | - | - |\n';
  for (const r of [...res].sort((a, b) => b.IS.rdd - a.IS.rdd)) md += row(r.name, r[p], r[p + 'keep']) + ` ${f(r[p + 'rand'], 0)} | ${f(r[p + 'twin'].avg, 3)} | ${f(r[p + 'lag4'].avg, 3)} |\n`;
}
md += `\nPass rule met by: ${res.filter((r) => r.pass).map((r) => r.name).join(', ') || 'none'}\n`;
// descriptive: by bot, direction and year
const split = (title, key) => { md += `\n## By ${title} (2020-2026): average R, baseline then variant\n\n`; const ks = [...new Set(trades.map(key))].sort();
  md += `| variant | ${ks.join(' | ')} |\n|---|${ks.map(() => '---|').join('')}\n| baseline | ${ks.map((k) => f(evalOn(() => 1, (t) => key(t) === k).avg, 3)).join(' | ')} |\n`;
  for (const r of res) md += `| ${r.name} | ${ks.map((k) => f(evalOn(main[r.name], (t) => key(t) === k).avg, 3)).join(' | ')} |\n`; };
split('bot', (t) => t.bot); split('direction', (t) => (t.dir > 0 ? 'long' : 'short')); split('year', (t) => String(new Date(t.t * 1000).getUTCFullYear()));
fs.writeFileSync(path.join(__dirname, 'out', 'screen.md'), md);
fs.writeFileSync(path.join(__dirname, 'out', 'screen.json'), JSON.stringify({ base, res }, null, 1));
console.log(md.split('## By bot')[0]);
