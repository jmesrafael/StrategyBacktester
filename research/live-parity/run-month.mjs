// One command for the monthly "live against the backtest" check, no AI needed.
//   node research/live-parity/run-month.mjs [YYYY-MM] [--live-csv file] [--ledger-dir folder] [--skip-fetch] [--use-existing-csv]
// Default month = the previous calendar month (UTC). Double-click run-month.cmd to run it. Steps and prerequisites: README.md.
import { readFileSync, writeFileSync, existsSync, statSync, copyFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { previousMonth, monthRange, isMonth, usdFromClosedTrades, checkExport, latestBackup, normalizeLiveCsv, newestEvent } from './ledger-month.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, '..', '..');
const require = createRequire(import.meta.url);
const LIVE_CSV = path.join(ROOT, 'bot-tester', 'data', 'live', 'live-trades.csv'), USD_FILE = path.join(HERE, 'live-usd.json');
const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : undefined; };
const flag = (k) => args.includes('--' + k);
const month = args.find((a, i) => !a.startsWith('--') && !/^--(live-csv|ledger-dir)$/.test(args[i - 1] || '')) || previousMonth();
const say = (s = '') => console.log(s);
const step = (n, s) => say(`\n[${n}/6] ${s}`);
const stop = (msg) => { say('\nSTOPPED: ' + msg); process.exit(2); };

if (!isMonth(month)) stop(`"${month}" is not a month. Use YYYY-MM, for example 2026-12.`);
const [, monthEnd] = monthRange(month);
if (Date.now() < monthEnd) stop(`${month} has not ended yet (UTC). Run it after ${new Date(monthEnd).toISOString().slice(0, 10)}.`);
say(`Live against the backtest, month ${month} (UTC)`);

// ---- 1. live trades (entries and exits of the three bots)
step(1, 'Live trades file (bot-tester/data/live/live-trades.csv)');
let csvOk = true;
if (opt('live-csv')) {
  try {
    const text = normalizeLiveCsv(readFileSync(path.resolve(opt('live-csv')), 'utf8'));
    if (existsSync(LIVE_CSV)) copyFileSync(LIVE_CSV, LIVE_CSV.replace(/\.csv$/, '.previous.csv'));
    writeFileSync(LIVE_CSV, text);
    say(`  Installed ${text.trim().split('\n').length} rows from the file you gave (the old file is kept as live-trades.previous.csv).`);
  } catch (e) { stop('could not use the file given with --live-csv: ' + e.message); }
}
if (!existsSync(LIVE_CSV)) csvOk = false;
else {
  const newest = newestEvent(readFileSync(LIVE_CSV, 'utf8')), saved = statSync(LIVE_CSV).mtimeMs;
  say(`  File saved ${new Date(saved).toISOString().slice(0, 16).replace('T', ' ')} UTC, newest trade event ${newest ? new Date(newest * 1000).toISOString().slice(0, 10) : 'none'}.`);
  if (saved < monthEnd) csvOk = false;
}
if (!csvOk && !flag('use-existing-csv')) {
  say('  This file was saved before the month ended, so it cannot hold the whole month. The bots entries and exits live only in the dashboard database');
  say('  (table bot_events), which the ledger backup does not include and the public key cannot read. This one step cannot run by itself:');
  say('    1. Open the Supabase dashboard of the production project > SQL editor.');
  say('    2. Paste the whole of bot-tester/live-trades.sql and run it.');
  say('    3. Export the result (CSV) and save it anywhere, for example in Downloads.');
  say(`    4. Run this command again with the file:  run-month.cmd ${month} --live-csv "C:\\path\\to\\that-file.csv"`);
  say('  (Replay and comparison are skipped until then, so the record is never built on old trades. --use-existing-csv forces it.)');
}

// ---- 2. live money from the ledger's closed trades
step(2, 'Live money (live-usd.json) from the ledger backup export');
async function ledgerExport() {
  const ledger = path.resolve(opt('ledger-dir') || process.env.LEDGER_DIR || path.join(ROOT, '..', 'ledger'));
  const cfgFile = path.join(ledger, 'backup.config.json'), cfg = existsSync(cfgFile) ? JSON.parse(readFileSync(cfgFile, 'utf8')) : {};
  const key = process.env.LEDGER_BACKUP_KEY || cfg.key, cfgJs = path.join(ledger, 'js', 'config.js');
  const site = existsSync(cfgJs) ? readFileSync(cfgJs, 'utf8') : '';
  const url = (site.match(/SUPABASE_URL:\s*'([^']+)'/) || [])[1], pub = (site.match(/SUPABASE_KEY:\s*'([^']+)'/) || [])[1];
  const why = [], hide = (s) => (key ? String(s).split(key).join('***') : String(s));
  if (key && url && pub) {
    try {
      const res = await fetch(`${url}/rest/v1/rpc/backup_export`, { method: 'POST', signal: AbortSignal.timeout(90000),
        headers: { apikey: pub, Authorization: 'Bearer ' + pub, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_key: key }) });
      const body = await res.text();
      if (res.ok) return { x: JSON.parse(body), from: 'the ledger backup export (live download)' };
      let m = body.slice(0, 120); try { m = JSON.parse(body).message || m; } catch { /* keep text */ }
      why.push(/invalid backup key/i.test(m) ? 'the backup key was rejected (revoked or mistyped)' : hide(`download failed: HTTP ${res.status} ${m}`));
    } catch (e) { why.push(hide('download failed: ' + e.message)); }
  } else why.push(!key ? `no backup key (expected in ${cfgFile}, see ledger/backup.config.example.json)` : `cannot read the site address from ${cfgJs}`);
  const b = latestBackup(path.resolve(ledger, cfg.outDir || 'backups'));
  if (b) {
    say(`  Using the newest local backup ${b.folder} instead (${why.join('; ')}).`);
    return { x: b.data, from: 'local backup ' + b.folder, exportedAt: Date.parse(b.data.exported_at) };
  }
  return { x: null, why };
}
let usdDone = false;
try {
  const got = await ledgerExport();
  if (!got.x) {
    for (const w of got.why) say('  - ' + w);
    say('  No ledger data available, so live-usd.json is left as it is. Fix: put the backup key in ledger/backup.config.json (in the app: Fund > Log > Backups > "Create nightly backup key"), or run ledger/backup-ledger.cmd once.');
  } else if (checkExport(got.x)) say('  Cannot use the ledger export: ' + checkExport(got.x));
  else if (got.exportedAt && got.exportedAt < monthEnd) say(`  The local backup was made before ${month} ended, so it cannot hold the month. live-usd.json left as it is.`);
  else {
    const usd = usdFromClosedTrades(got.x.closed_trades, month), all = JSON.parse(readFileSync(USD_FILE, 'utf8')), before = JSON.stringify(all[month] || null);
    all[month] = usd; writeFileSync(USD_FILE, JSON.stringify(all, null, 1) + '\n'); usdDone = true;
    const n = Object.values(usd).reduce((s, b) => s + b.trades, 0);
    say(`  ${month}: ${n} closed trades from ${got.from} (bbcore ${usd.bbcore.trades}, icore ${usd.icore.trades}, tcore ${usd.tcore.trades}).`);
    if (before !== 'null' && before !== JSON.stringify(usd)) say('  Note: this replaced a different month entry that was already in live-usd.json.');
    if (!n) say('  Warning: no closed trades for this month in the ledger.');
  }
} catch (e) { say('  Could not read the ledger data: ' + e.message + '. live-usd.json left as it is.'); }

if (!csvOk && !flag('use-existing-csv')) stop(`step 1 needs the live trades file (see above). ${usdDone ? 'Step 2 is done.' : ''}`);

// ---- 3. settings on the VPS (cannot be done from this PC)
step(3, 'Settings on the VPS');
say('  REMINDER: if you changed coins, risk or rules on the VPS this month, update bot-tester/vps.json first (with the date), then run this again. Continuing.');

// ---- 4. candles, 5. replay
const node = (a, quiet) => spawnSync(process.execPath, a, { cwd: ROOT, stdio: ['ignore', quiet ? 'ignore' : 'inherit', 'inherit'] }).status;
step(4, 'MEXC candles');
if (flag('skip-fetch')) say('  skipped (--skip-fetch).');
else if (node(['bot-tester/run.js', 'fetch'])) stop('fetching the MEXC candles failed (internet?). Try again.');
// (from December 2026 on, parity.js starts the replay on the 1st of the month by itself, the same as --replay-from YYYY-MM-01)
step(5, `Replay and comparison for ${month} (a few minutes)`);
if (node(['research/live-parity/parity.js', month], true)) stop('parity.js failed (message above).');

// ---- 6. result
step(6, 'Result');
const P = require('./parity.js'), m = JSON.parse(readFileSync(path.join(HERE, 'months', month + '.json'), 'utf8')), d = P.differences(m);
say(`  Replay ${m.replayFrom} to ${m.replayTo}${m.complete ? '' : ' (month data NOT complete: candles are missing at the end)'}`);
for (const k of P.marks(m)) say(`  ${k.ok ? 'PASS ' : 'CHECK'}  ${k.name}: ${k.text}`);
say(`\n  Verdict: ${P.verdict(m)}`);
say(`  Differences: ${d.list.length}; with a written cause: ${d.list.length - d.unexplained}; with NO cause written: ${d.unexplained}.`);
for (const x of d.list.filter((y) => !y.cause)) say('    - ' + x.line);
if (d.unexplained) say('  To explain one, add an item to research/live-parity/notes.json (format in README.md), then run run-month.cmd again for the same month.');
say(`\n  Record: ${path.join(HERE, 'PARITY.md')}`);
process.exitCode = P.verdict(m) === 'Parity holds' ? 0 : 1;
