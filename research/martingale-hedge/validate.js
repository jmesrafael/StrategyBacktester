// validate.js: IS -> OOS checks. (1) rank correlation of avg R per config, IS vs OOS (8 selection coins);
// (2) the top 5 IS configs by t (no eligibility: nothing was eligible) re-run on OOS, hold-out coins, 2x costs,
// adverse-first intrabar order, entry one bar late, and a random-entry control with the same ladder.
'use strict';
const fs = require('fs'), L = require('./lib.js'), { configs } = require('./grid.js');
const cf = configs(), coins = L.SEL;
const avgOf = (per) => { const F = coins.map((c) => JSON.parse(fs.readFileSync(`out/grid-${per}-${c}.json`))); return cf.map((_, i) => { let n = 0, s = 0; for (const f of F) { n += f[i].n; s += f[i].s; } return n >= 100 ? s / n : NaN; }); };
const a = avgOf('is'), b = avgOf('oos'), idx = a.map((_, i) => i).filter((i) => a[i] === a[i] && b[i] === b[i]);
const rk = (v) => { const o = idx.slice().sort((x, y) => v[x] - v[y]), r = {}; o.forEach((i, k) => (r[i] = k)); return r; };
const ra = rk(a), rb = rk(b); let sx = 0; const m = idx.length; for (const i of idx) sx += (ra[i] - rb[i]) ** 2;
const spear = 1 - (6 * sx) / (m * (m * m - 1));
const isTopDecile = idx.filter((i) => ra[i] >= m * 0.9), oosPosOfTop = isTopDecile.filter((i) => b[i] > 0).length;
let out = `# IS -> OOS validation\n\nSpearman rank correlation of avg R per config, IS vs OOS (${m} configs with >= 100 baskets): **${spear.toFixed(3)}**.\n`;
out += `IS top decile (${isTopDecile.length} configs): ${oosPosOfTop} positive OOS; mean OOS avg R ${(isTopDecile.reduce((s, i) => s + b[i], 0) / isTopDecile.length).toFixed(4)} vs all configs ${(idx.reduce((s, i) => s + b[i], 0) / m).toFixed(4)}.\n`;
out += `OOS configs with positive avg R: ${idx.filter((i) => b[i] > 0).length} of ${m}.\n\n`;
const top = JSON.parse(fs.readFileSync('out/rank-is.json')).anyTop.slice(0, 5);
const f = (x, d = 3) => (+x).toFixed(d);
const run = (cfg, cs, from, to, extra = {}, sigFn) => { const all = []; for (const c of cs) { const ctx = L.load(c), sig = sigFn ? sigFn(ctx) : L.signal(ctx, cfg.entry, cfg.filter, cfg.vol); all.push(...L.simCoin(ctx, sig, { ...cfg, ...extra }, from, to)); } return L.stats(all); };
const row = (name, s) => `| ${name} | ${s.n} | ${f(s.avgR, 4)} | ${f(s.pf, 2)} | ${f(s.win * 100, 1)}% | ${f(s.stops * 100, 2)}% | ${f(s.worst, 2)} | ${f(s.dd, 2)} | ${f(s.ex3, 2)} | ${Object.entries(s.years).map(([y, v]) => y + ':' + f(v, 1)).join(' ')} |`;
for (const t of top) {
  const cfg = { entry: t.entry, filter: t.filter, vol: t.vol, zMode: t.zMode, z: t.z, tr: t.tr, sizing: t.sizing, N: t.N };
  out += `## ${t.entry} ${t.filter}${t.vol ? '+vol' : ''} Z=${t.zMode}${t.z} T=${t.tr}Z N=${t.N} x${t.sizing}  (IS t ${f(t.t, 2)})\n| test | baskets | avg R | PF | win | stops | worst R | DD R | ex-best-3 | R by year |\n|---|---|---|---|---|---|---|---|---|---|\n`;
  out += row('IS, selection coins', run(cfg, coins, 0, L.OOS_FROM)) + '\n';
  const oos = run(cfg, coins, L.OOS_FROM, Infinity);
  out += row('**OOS, selection coins**', oos) + '\n';
  out += row('OOS, 2x costs', run(cfg, coins, L.OOS_FROM, Infinity, { cm: 2 })) + '\n';
  out += row('OOS, adverse-first fills', run(cfg, coins, L.OOS_FROM, Infinity, { order: 'adverse' })) + '\n';
  out += row('OOS, entry 1 bar late', run(cfg, coins, L.OOS_FROM, Infinity, { delay: 1 })) + '\n';
  out += row('**Hold-out coins, all years**', run(cfg, L.HOLD, 0, Infinity)) + '\n';
  out += row('Random entries, same ladder, OOS', run(cfg, coins, L.OOS_FROM, Infinity, {}, (ctx) => { const s = L.signal(ctx, cfg.entry, cfg.filter, cfg.vol); let k = 0; for (const x of s) if (x) k++; return L.randomSignal(ctx, k, 777); })) + '\n\n';
  console.error('done', t.entry, t.filter);
}
fs.writeFileSync('out/validate.md', out); console.log(out);
