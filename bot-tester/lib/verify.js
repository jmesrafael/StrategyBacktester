// verify.js - replays the live period on MEXC candles with the rules switched on at their VPS dates, then compares the tester's trades with
// the trades the VPS really made (data/live/live-trades.csv, see live-trades.sql). Positions already open at the start are seeded.
'use strict';
const fs = require('fs'), path = require('path');
const E = require('./engine.js'), D = require('./data.js'), REP = require('./report.js');
const HERE = path.join(__dirname, '..'), FILE = path.join(HERE, 'data', 'live', 'live-trades.csv');
const IV = D.IV;

function load(file = FILE) {
  if (!fs.existsSync(file)) throw new Error(`no live trades file (${file}): see bot-tester/live-trades.sql`);
  return fs.readFileSync(file, 'utf8').split('\n').filter((l) => l.trim()).map((l) => {
    const [bot, type, coin, dir, ts, sig, entry, sl, contracts, qty, riskPct, exit, reason, r, id] = l.trim().split(',');
    const sigTime = type === 'entry' ? +sig : Math.round(+id.split('|')[2] / 1000);
    return { bot, type, coin, dir: +dir, ts: +ts, sigTime, entry: +entry, sl: +sl, vol: +contracts, qty: +qty, riskPct: +riskPct, exit: +exit, reason, r: +r, key: `${bot}|${coin}|${dir}|${sigTime}` };
  });
}

async function main(vps, { from = vps.deployed.rulesV3From, file, quiet = false } = {}) {
  const live = load(file), start = E.sec(from) + (E.sec(from) % IV === 0 ? IV : 0);
  const entries = live.filter((x) => x.type === 'entry'), exits = new Map(live.filter((x) => x.type === 'exit').map((x) => [x.key, x]));
  const names = Object.keys(vps.bots);
  // open at the start: entered before it and not closed before it
  const seed = Object.fromEntries(names.map((n) => [n, entries.filter((e) => e.bot === n && e.sigTime + IV < start && !(exits.get(e.key) && exits.get(e.key).ts < start))
    .map((e) => ({ coin: e.coin, dir: e.dir, entry: e.entry, stop: e.sl, vol: e.vol, sigTime: e.sigTime, t0: e.sigTime + IV }))]));
  // each wallet's own balance, worked back from its first live entry in the window (risk $ / risk % of the balance)
  const balances = {};
  for (const n of names) { const e = entries.find((x) => x.bot === n && x.sigTime + IV >= start); balances[n] = e ? (e.qty * Math.abs(e.entry - e.sl)) / e.riskPct : 100; }
  const end = Math.min(...[...new Set(names.flatMap((n) => vps.bots[n].config.coins))].map((c) => D.candles(c, 'mexc').at(-1).time));
  const res = await E.run({ vps, from: start, to: end, source: 'mexc', rules: 'deployed', rebalance: false, balances, seed, foreign: vps.deployed.foreignPositions });
  const out = compare(res, live, start);
  const md = markdown(res, out, start, balances);
  const dir = path.join(HERE, 'out', 'verify');
  REP.write(res, dir);
  fs.writeFileSync(path.join(dir, 'verify.md'), md);
  if (!quiet) process.stdout.write(md + `\nSaved to ${path.join(dir, 'verify.md')}\n`);
  return { ...out, bots: res.bots, from: start, to: res.to };
}

function compare(res, live, start) {
  const sim = new Map();
  for (const [bot, b] of Object.entries(res.bots)) for (const t of [...b.trades, ...b.open]) sim.set(`${bot}|${t.coin}|${t.dir}|${t.sigTime}`, { ...t, bot });
  const inWindow = live.filter((x) => x.type === 'entry' && x.sigTime + IV >= start && x.sigTime + IV <= res.to);
  const rows = inWindow.map((e) => {
    const s = sim.get(e.key);
    return { key: e.key, live: e, sim: s || null };
  });
  const liveKeys = new Set(live.filter((x) => x.type === 'entry').map((x) => x.key));
  const extra = [...sim.values()].filter((t) => t.t >= start && !liveKeys.has(`${t.bot}|${t.coin}|${t.dir}|${t.sigTime}`));
  const exits = live.filter((x) => x.type === 'exit' && x.ts >= start && x.ts <= res.to + IV).map((x) => {
    const s = sim.get(x.key), done = s && s.tExit != null;
    // the same exit = within one candle of the live time and within 0.5% of the live price
    const same = done && Math.abs(s.tExit - x.ts) <= IV && Math.abs(s.exit / x.exit - 1) <= 0.005;
    return { key: x.key, live: x, sim: s || null, same: !!same };
  });
  return { rows, extra, exits, matched: rows.filter((r) => r.sim).length, sameExits: exits.filter((x) => x.same).length };
}

function markdown(res, c, start, balances) {
  const w = REP.when, side = (d) => (d === 1 ? 'LONG' : 'SHORT'), label = (n) => res.bots[n].label, near = (a, b) => ((a / b - 1) * 100).toFixed(2) + '%';
  const names = Object.keys(res.bots);
  const L = ['# Tester against the real VPS trades', '', `${w(start)} to ${w(res.to)} UTC · MEXC candles · rules switched on at their VPS dates`,
    `Starting wallets (worked back from the first live entry): ${names.map((n) => `${label(n)} $${balances[n].toFixed(2)}`).join(', ')}.`, '', '## Summary', '',
    REP.table(['Bot', 'Live entries', 'Tester made the same', 'Tester only', 'Live exits', 'Same exit'], [...names.map((n) => [label(n), c.rows.filter((r) => r.live.bot === n).length, c.rows.filter((r) => r.live.bot === n && r.sim).length, c.extra.filter((t) => t.bot === n).length, c.exits.filter((x) => x.live.bot === n).length, c.exits.filter((x) => x.live.bot === n && x.same).length]),
      ['Total', c.rows.length, c.matched, c.extra.length, c.exits.length, c.sameExits]]), '',
    '## Entries', '', REP.table(['Bot', 'Coin', 'Side', 'Signal candle', 'Live fill', 'Tester fill', 'Fill gap', 'Live contracts', 'Tester contracts', 'Result'],
      c.rows.map((r) => [label(r.live.bot), r.live.coin, side(r.live.dir), w(r.live.sigTime), r.live.entry, r.sim ? +r.sim.entry.toPrecision(6) : '-', r.sim ? near(r.sim.entry, r.live.entry) : '-', r.live.vol, r.sim ? r.sim.vol : '-', r.sim ? 'same' : 'NOT in tester'])), ''];
  if (c.extra.length) L.push('## Trades only the tester made', '', REP.table(['Bot', 'Coin', 'Side', 'Signal candle', 'Fill', 'Contracts'], c.extra.map((t) => [label(t.bot), t.coin, side(t.dir), w(t.sigTime), +t.entry.toPrecision(6), t.vol])), '');
  L.push('## Exits', '', REP.table(['Bot', 'Coin', 'Live time', 'Live exit', 'Live reason', 'Tester time', 'Tester exit', 'Tester reason', 'Result'],
    c.exits.map((x) => [label(x.live.bot), x.live.coin, w(x.live.ts), x.live.exit, x.live.reason, x.sim && x.sim.tExit != null ? w(x.sim.tExit) : '-', x.sim && x.sim.exit != null ? +x.sim.exit.toPrecision(6) : '-', x.sim ? x.sim.why || 'still open' : '-', x.same ? 'same' : 'differs'])), '',
    'The dashboard records exits as they are booked, so a time can differ by up to one candle. Owner actions on MEXC (a hand-set target, a manual close) are not simulated.', '');
  return L.join('\n');
}

module.exports = { main, load, compare, FILE };
