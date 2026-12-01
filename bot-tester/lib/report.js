// report.js - turns one engine run into markdown tables and CSV files.
'use strict';
const fs = require('fs'), path = require('path');
const day = (t) => new Date(t * 1000).toISOString().slice(0, 10);
const when = (t) => new Date(t * 1000).toISOString().slice(0, 16).replace('T', ' ');
const usd = (v) => (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const pct = (v) => (v >= 0 ? '+' : '') + (v * 100).toFixed(1) + '%';
const r1 = (v) => (v >= 0 ? '+' : '') + v.toFixed(1);
const table = (head, rows) => ['| ' + head.join(' | ') + ' |', '|' + head.map(() => '---').join('|') + '|', ...rows.map((r) => '| ' + r.join(' | ') + ' |')].join('\n');
const drawdown = (series) => { let pk = -Infinity, dd = 0; for (const v of series) { pk = Math.max(pk, v); if (pk > 0) dd = Math.max(dd, 1 - v / pk); } return dd; };
const SKIPS = [['trade already open', /trade is already open/], ['waiting after a loss', /after a losing/], ['rules v4 filter', /rules v4/], ['one contract risks too much', /1 contract would risk/], ['not enough margin', /free margin/], ['halted (drawdown limit)', /HALTED/], ['candle gap', /gap in the last/], ['other', /./]];

function summarize(res) {
  const names = Object.keys(res.bots), total = res.equity.map((e) => names.reduce((s, n) => s + e[n], 0));
  const rows = names.map((n) => {
    const b = res.bots[n], T = b.trades, wins = T.filter((t) => t.R > 0).length;
    const skips = {}; let errors = 0;
    for (const e of b.events) {
      if (e.type === 'error') errors++;
      else if (/skipped|SKIPPED/.test(e.msg)) { const k = SKIPS.find(([, re]) => re.test(e.msg))[0]; skips[k] = (skips[k] || 0) + 1; }
    }
    return { name: n, label: b.label, n: T.length, wins, R: T.reduce((s, t) => s + t.R, 0), pnl: T.reduce((s, t) => s + t.usd, 0), start: b.start, end: b.end, dd: drawdown(res.equity.map((e) => e[n])), fees: b.fees, funding: b.funding, open: b.open.length, skips, errors };
  });
  const sum = (k) => rows.reduce((s, r) => s + r[k], 0);
  const totals = { label: 'Total', n: sum('n'), wins: sum('wins'), R: sum('R'), pnl: sum('pnl'), start: sum('start'), end: sum('end'), dd: drawdown(total), fees: sum('fees'), funding: sum('funding'), open: sum('open'), errors: sum('errors') };
  const months = [];
  for (let i = 0; i < res.equity.length; i++) {
    const m = day(res.equity[i].t).slice(0, 7);
    if (!months.length || months.at(-1).m !== m) months.push({ m, start: total[i], trades: Object.fromEntries(names.map((n) => [n, 0])) });
    months.at(-1).end = total[i + 1] ?? names.reduce((s, n) => s + res.bots[n].end, 0);
  }
  for (const n of names) for (const t of res.bots[n].trades) { const mm = months.find((x) => x.m === day(t.tExit).slice(0, 7)); if (mm) mm.trades[n]++; }
  return { rows, totals, months, names };
}

function markdown(res) {
  const s = summarize(res), L = [];
  L.push('# Bot tester run', '',
    `${when(res.from)} to ${when(res.to)} UTC · candles: ${res.source} · rules: ${res.rules === 'now' ? 'as on the VPS today, for the whole period' : 'switched on at their VPS dates'}`,
    'The bots\' own code ran against a simulated MEXC account. Past results do not predict future results.', '');
  for (const w of res.warnings) L.push(`> ${w}`, '');
  L.push('## Result', '', table(['Bot', 'Trades', 'Wins', 'R', 'Closed P&L', 'Start', 'End', 'Change', 'Worst drop', 'Fees', 'Funding', 'Open', 'Bot errors'],
    [...s.rows, s.totals].map((r) => [r.label, r.n, r.n ? Math.round((100 * r.wins) / r.n) + '%' : '-', r1(r.R), usd(r.pnl), usd(r.start), usd(r.end), pct(r.end / r.start - 1), '-' + (r.dd * 100).toFixed(1) + '%', usd(r.fees), usd(r.funding), r.open, r.errors])), '');
  L.push('## Month by month (all selected bots together)', '', table(['Month', 'Start', 'End', 'Change', ...s.names.map((n) => res.bots[n].label + ' closed')],
    [...s.months.map((m) => [m.m, usd(m.start), usd(m.end), pct(m.end / m.start - 1), ...s.names.map((n) => m.trades[n])]),
      ['Total', usd(s.months[0].start), usd(s.months.at(-1).end), pct(s.months.at(-1).end / s.months[0].start - 1), ...s.names.map((n) => res.bots[n].trades.length)]]), '');
  const kinds = SKIPS.map(([k]) => k).filter((k) => s.rows.some((r) => r.skips[k]));
  if (kinds.length) L.push('## Signals not taken', '', table(['Reason', ...s.rows.map((r) => r.label), 'Total'],
    [...kinds.map((k) => [k, ...s.rows.map((r) => r.skips[k] || 0), s.rows.reduce((a, r) => a + (r.skips[k] || 0), 0)]),
      ['Total', ...s.rows.map((r) => Object.values(r.skips).reduce((a, b) => a + b, 0)), s.rows.reduce((a, r) => a + Object.values(r.skips).reduce((x, y) => x + y, 0), 0)]]), '');
  const open = s.names.flatMap((n) => res.bots[n].open);
  if (open.length) L.push('## Open at the end', '', table(['Bot', 'Coin', 'Side', 'Opened', 'Entry', 'Stop', 'Contracts'], open.map((o) => [res.bots[o.bot].label, o.coin, o.dir === 1 ? 'LONG' : 'SHORT', when(o.t), +o.entry.toPrecision(6), +o.stop.toPrecision(6), o.vol])), '');
  L.push('## Code that ran', '', table(['Bot', 'Commit', 'Uncommitted changes', 'Source hash'], s.names.map((n) => { const b = res.bots[n]; return [b.label, b.commit, b.dirty ? 'yes' : 'no', b.codeHash]; })), '');
  L.push('## Not simulated', '', 'Order book depth and partial fills, liquidation, MEXC errors or outages, late wake-ups, the dashboard P and Extend buttons, manual trades. Funding rates are Binance\'s.', '');
  return L.join('\n');
}

function write(res, dir) {
  fs.mkdirSync(dir, { recursive: true });
  const md = markdown(res);
  fs.writeFileSync(path.join(dir, 'report.md'), md);
  const all = Object.values(res.bots).flatMap((b) => b.trades).sort((a, b) => a.t - b.t);
  const cols = ['bot', 'coin', 'dir', 'sigTime', 't', 'tExit', 'entry', 'exit', 'why', 'R', 'usd', 'vol', 'riskUsd', 'fees', 'funding'];
  fs.writeFileSync(path.join(dir, 'trades.csv'), [cols.join(','), ...all.map((t) => cols.map((k) => (['sigTime', 't', 'tExit'].includes(k) ? when(t[k]) : t[k] ?? '')).join(','))].join('\n') + '\n');
  const names = Object.keys(res.bots);
  fs.writeFileSync(path.join(dir, 'equity.csv'), [['time', ...names, 'total'].join(','), ...res.equity.map((e) => [when(e.t), ...names.map((n) => e[n].toFixed(4)), names.reduce((s, n) => s + e[n], 0).toFixed(4)].join(','))].join('\n') + '\n');
  return md;
}

module.exports = { summarize, markdown, write, table, when, usd };
