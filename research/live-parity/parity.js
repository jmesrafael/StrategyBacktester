// Monthly parity check: do the live bots do what the backtest does? One run per month, same method every time.
//   node research/live-parity/parity.js 2026-12 [--replay-from 2026-12-01]
// Easiest: double-click run-month.cmd (does all the steps, see README.md). By hand: refresh bot-tester/data/live/live-trades.csv, fetch MEXC candles, check bot-tester/vps.json, add the month to live-usd.json.
'use strict';
const fs = require('fs'), path = require('path');
const V = require('../../bot-tester/lib/verify.js');
const HERE = __dirname, IV = 14400;
const read = (f) => JSON.parse(fs.readFileSync(path.join(HERE, f), 'utf8'));
const POOL = read('baseline-R.json').pool, USD = read('live-usd.json'), NOTES = read('notes.json');
const vps = JSON.parse(fs.readFileSync(path.join(HERE, '..', '..', 'bot-tester', 'vps.json'), 'utf8'));
const BOTS = ['bbcore', 'icore', 'tcore'], NAME = { bbcore: 'BB-CORE', icore: 'I-CORE', tcore: 'T-CORE' };
const LIVE_START = '2026-10-24', SAME_RULES = '2026-11-14';
// pass marks, fixed on Dec 1, 2026 before any later month was seen
const PASS = { match: 0.9, gapR: 0.2, odds: 0.05 };

const sec = (d) => Date.parse(d + 'T00:00:00Z') / 1000;
const day = (t) => new Date(t * 1000).toISOString().slice(0, 10);
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
const R = (v) => (v == null ? '-' : (v >= 0.005 ? '+' : v <= -0.005 ? '−' : '') + Math.abs(v).toFixed(2));
const pc = (v) => Math.round(v * 100) + '%';
const frac = (a, b) => (b ? `${a} of ${b}` : '-');

// draw each bot's number of trades from its backtest results, 50,000 times; Total adds the three draws together
function odds(list) {
  let s = 0x9e3779b9; const rand = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
  const sims = 50000, tot = new Float64Array(sims), out = {};
  const stats = (a, live) => { const c = Float64Array.from(a).sort(); return { below: a.reduce((n, v) => n + (v <= live ? 1 : 0), 0) / sims, p5: c[Math.floor(sims * 0.05)], p50: c[sims >> 1], p95: c[Math.floor(sims * 0.95)] }; };
  for (const bot of BOTS) {
    const mine = list.filter((x) => x.bot === bot), n = mine.length, total = sum(mine, (x) => x.r), pool = POOL[bot], a = new Float64Array(sims);
    for (let i = 0; i < sims; i++) { for (let j = 0; j < n; j++) a[i] += pool[Math.floor(rand() * pool.length)]; tot[i] += a[i]; }
    out[bot] = n ? { n, R: total, ...stats(a, total) } : { n, R: 0 };
  }
  const total = sum(list, (x) => x.r);
  out.total = list.length ? { n: list.length, R: total, ...stats(tot, total) } : { n: 0, R: 0 };
  return out;
}

async function run(month, replayFrom) {
  const start = sec(month + '-01'), d = new Date(start * 1000), end = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / 1000;
  const from = replayFrom ? sec(replayFrom) : Math.max(start, sec(SAME_RULES));
  const live = V.load(), exits = live.filter((x) => x.type === 'exit');
  const v = await V.main(vps, { from: new Date(from * 1000).toISOString(), quiet: true });
  const inWin = (t) => t >= v.from && t < end;
  const bots = {};
  for (const bot of BOTS) {
    const rows = v.rows.filter((r) => r.live.bot === bot && r.live.ts < end);
    const ex = v.exits.filter((x) => x.live.bot === bot && x.live.ts < end);
    const pairs = ex.filter((x) => x.sim && x.sim.tExit != null);
    const sim = v.bots[bot].trades.filter((t) => inWin(t.tExit));
    // closed in the replay but never booked live: also a difference
    const closedLive = new Set(exits.filter((x) => x.bot === bot && x.ts < end + IV).map((x) => x.key));
    const unbooked = sim.filter((t) => !closedLive.has(`${bot}|${t.coin}|${t.dir}|${t.sigTime}`));
    bots[bot] = { replayOnlyExits: unbooked.length, entries: rows.length, sameEntries: rows.filter((r) => r.sim).length, replayOnly: v.extra.filter((t) => t.bot === bot && t.t < end).length,
      exits: ex.length, sameExits: ex.filter((x) => x.same).length, pairs: pairs.length, liveR: sum(pairs, (x) => x.live.r), replayR: sum(pairs, (x) => x.sim.R),
      winLive: sum(ex, (x) => x.live.r), winReplayTrades: sim.length, winReplay: sum(sim, (t) => t.R),
      mismatches: [...rows.filter((r) => !r.sim).map((r) => `entry ${r.live.coin} ${r.live.dir > 0 ? 'long' : 'short'} ${day(r.live.ts)}: live only`),
        ...v.extra.filter((t) => t.bot === bot && t.t < end).map((t) => `entry ${t.coin} ${t.dir > 0 ? 'long' : 'short'} ${day(t.t)}: replay only`),
        ...unbooked.map((t) => `exit ${t.coin} ${day(t.tExit)}: replay closed it (${t.why} ${R(t.R)}R), live has no exit`),
        ...ex.filter((x) => !x.same).map((x) => `exit ${x.live.coin} ${day(x.live.ts)}: live ${x.live.reason} ${R(x.live.r)}R, replay ${x.sim && x.sim.tExit != null ? `${x.sim.why} ${R(x.sim.R)}R` : 'not closed'}`)] };
  }
  const monthExits = exits.filter((x) => x.ts >= Math.max(start, sec(LIVE_START)) && x.ts < end);
  const allExits = exits.filter((x) => x.ts >= sec(LIVE_START) && x.ts < end);
  const res = { month, replayFrom: day(v.from), replayTo: day(Math.min(end - 1, v.to)), complete: v.to + IV >= end, bots, monthOdds: odds(monthExits), sinceStart: odds(allExits), usd: USD[month] || null };
  fs.writeFileSync(path.join(HERE, 'months', month + '.json'), JSON.stringify(res, null, 1));
  return res;
}

const total = (b) => { const o = { mismatches: [] }; for (const k of ['entries', 'sameEntries', 'replayOnly', 'replayOnlyExits', 'exits', 'sameExits', 'pairs', 'liveR', 'replayR', 'winLive', 'winReplayTrades', 'winReplay']) o[k] = sum(BOTS, (n) => b[n][k]); return o; };
// each pass mark on its own: { name, ok, text }. Marks that cannot be judged yet (no trades) count as passed, as before.
function marks(m) {
  const t = total(m.bots), pc1 = (a, b) => (b ? pc(a / b) : '-');
  return [
    { name: 'entries', ok: !(t.entries && t.sameEntries / t.entries < PASS.match), text: `same entries ${pc1(t.sameEntries, t.entries)} (needs ${pc(PASS.match)})` },
    { name: 'exits', ok: !(t.exits + t.replayOnlyExits && t.sameExits / (t.exits + t.replayOnlyExits) < PASS.match), text: `same exits ${pc1(t.sameExits, t.exits + t.replayOnlyExits)} (needs ${pc(PASS.match)})` },
    { name: 'result gap', ok: !(t.pairs && Math.abs(t.liveR - t.replayR) / t.pairs > PASS.gapR), text: `gap ${t.pairs ? (Math.abs(t.liveR - t.replayR) / t.pairs).toFixed(2) : '-'}R per shared trade (at most ${PASS.gapR}R)` },
    { name: 'live far below backtest', ok: !(m.sinceStart.total.n && m.sinceStart.total.below < PASS.odds), text: `chance of a result this low ${m.sinceStart.total.n ? pc(m.sinceStart.total.below) : '-'} (at least ${pc(PASS.odds)})` },
  ];
}
function verdict(m) {
  const why = marks(m).filter((x) => !x.ok).map((x) => x.name);
  if (!m.complete) return 'Month not complete';
  return why.length ? 'CHECK: ' + why.join(', ') : 'Parity holds';
}
// notes.json, per month: a list of items. A text item is a general remark. An object {"match": "...", "cause": "..."} explains the difference whose line
// (as shown in PARITY.md, e.g. "BB-CORE exit SOL 2026-11-17") contains the match text (capitals do not matter). Differences with no such item are shown as unexplained.
function differences(m) {
  const items = NOTES[m.month] || [], causes = items.filter((x) => x && typeof x === 'object' && x.match && x.cause), used = new Set();
  const list = BOTS.flatMap((b) => m.bots[b].mismatches.map((s) => `${NAME[b]} ${s}`)).map((line) => {
    const c = causes.find((x) => line.toLowerCase().includes(String(x.match).toLowerCase())); if (c) used.add(c);
    return { line, cause: c ? c.cause : null };
  });
  return { list, general: items.filter((x) => typeof x === 'string'), unmatched: causes.filter((c) => !used.has(c)), unexplained: list.filter((d) => !d.cause).length };
}
const table = (head, rows) => ['| ' + head.join(' | ') + ' |', '|' + head.map((_, i) => (i ? '---:' : '---')).join('|') + '|', ...rows.map((r, j) => '| ' + (j === rows.length - 1 ? r.map((c) => `**${c}**`) : r).join(' | ') + ' |')].join('\n');

function report() {
  const months = fs.readdirSync(path.join(HERE, 'months')).filter((f) => f.endsWith('.json')).sort().map((f) => read(path.join('months', f)));
  const logRow = (label, from, t, o, v) => [label, from, frac(t.sameEntries, t.entries), t.replayOnly, frac(t.sameExits, t.exits), t.replayOnlyExits, R(t.liveR), R(t.replayR), o.n, R(o.R), o.n ? pc(o.below) : '-', v];
  const rows = months.map((m) => logRow(m.month, m.replayFrom, total(m.bots), m.monthOdds.total, verdict(m)));
  const all = {}; for (const b of BOTS) { all[b] = {}; for (const k of Object.keys(months[0].bots[b])) if (k !== 'mismatches') all[b][k] = sum(months, (m) => m.bots[b][k]); }
  const last = months.at(-1);
  rows.push(logRow('Total', months[0].replayFrom, total(all), last.sinceStart.total, `${months.filter((m) => verdict(m) === 'Parity holds').length} of ${months.length} months hold`));
  const L = ['# Live against the backtest, month by month', '',
    'Same method every month: `node research/live-parity/parity.js YYYY-MM` (steps in README.md).', '',
    '## Running record', '',
    table(['Month', 'Replay from', 'Same entries', 'Replay-only entries', 'Same exits', 'Replay-only exits', 'Live R (shared trades)', 'Replay R (shared trades)', 'Live closed trades', 'Live R', 'Chance backtest does this badly or worse', 'Verdict'], rows), '',
    `The Total row's last three number columns cover every live closed trade since ${LIVE_START}.`, '',
    `Pass marks (fixed Dec 1, 2026): same entries and same exits at least ${pc(PASS.match)} (an exit only the replay made counts against it); live and replay differ by at most ${PASS.gapR}R per shared trade; since ${LIVE_START}, the chance of a result this low is at least ${pc(PASS.odds)}.`, ''];
  for (const m of [...months].reverse()) {
    const t = total(m.bots);
    L.push(`## ${m.month}: ${verdict(m)}`, '', `### Same trades (replay ${m.replayFrom} to ${m.replayTo})`, '',
      table(['Bot', 'Live entries', 'Replay made the same', 'Replay-only entries', 'Live exits', 'Same exit', 'Replay-only exits'], [...BOTS.map((b) => { const x = m.bots[b]; return [NAME[b], x.entries, x.sameEntries, x.replayOnly, x.exits, x.sameExits, x.replayOnlyExits]; }), ['Total', t.entries, t.sameEntries, t.replayOnly, t.exits, t.sameExits, t.replayOnlyExits]]), '',
      '### Same results (same window)', '',
      table(['Bot', 'Trades closed on both', 'Live R', 'Replay R', 'Gap', 'All live closed', 'All live R', 'All replay closed', 'All replay R'], [...BOTS, 'total'].map((b) => { const x = b === 'total' ? t : m.bots[b]; return [NAME[b] || 'Total', x.pairs, R(x.liveR), R(x.replayR), R(x.liveR - x.replayR), x.exits, R(x.winLive), x.winReplayTrades, R(x.winReplay)]; })), '');
    for (const [title, o] of [[`### Is ${m.month} normal for the backtest?`, m.monthOdds], [`### All live trades since ${LIVE_START}, to the end of ${m.month}`, m.sinceStart]])
      L.push(title, '', table(['Bot', 'Closed live trades', 'Live R', 'Backtest middle', '9 in 10 range', 'Chance backtest does this badly or worse'], [...BOTS, 'total'].map((b) => { const x = o[b]; return [NAME[b] || 'Total', x.n, R(x.R), x.n ? R(x.p50) : '-', x.n ? `${R(x.p5)} to ${R(x.p95)}` : '-', x.n ? pc(x.below) : '-']; })), '');
    if (m.usd) { const u = BOTS.map((b) => m.usd[b] || { trades: 0, usd: 0, fees: 0, funding: 0 }), $ = (v) => (v < 0 ? '−$' : '+$') + Math.abs(v).toFixed(2);
      L.push('### Live money (ledger closed trades, MEXC figures)', '', table(['Bot', 'Trades', 'Result', 'Fees', 'Funding'], [...BOTS.map((b, i) => [NAME[b], u[i].trades, $(u[i].usd), $(u[i].fees), $(u[i].funding)]), ['Total', sum(u, (x) => x.trades), $(sum(u, (x) => x.usd)), $(sum(u, (x) => x.fees)), $(sum(u, (x) => x.funding))]]), ''); }
    const d = differences(m);
    L.push('### Differences', '', ...(d.list.length ? d.list.map((x) => `- ${x.line}${x.cause ? ` (cause: ${x.cause})` : ' (**unexplained, no note**)'}`) : ['- None.']), '');
    if (d.list.length) L.push(`${d.list.length - d.unexplained} of ${d.list.length} differences have a written cause; ${d.unexplained} unexplained.`, '');
    const rest = [...d.general, ...d.unmatched.map((c) => `${c.match}: ${c.cause}`)];
    if (rest.length) L.push('### Known causes', '', ...rest.map((s) => `- ${s}`), '');
  }
  fs.writeFileSync(path.join(HERE, 'PARITY.md'), L.join('\n'));
  return L.join('\n');
}

module.exports = { marks, verdict, differences, total, run, report, HERE, PASS };
if (require.main === module) (async () => {
  const month = process.argv[2], i = process.argv.indexOf('--replay-from');
  if (month) { if (!/^\d{4}-\d{2}$/.test(month)) throw new Error('month is YYYY-MM'); await run(month, i > 0 ? process.argv[i + 1] : null); }
  console.log(report());
})().catch((e) => { console.error('parity:', e.message); process.exitCode = 1; });
