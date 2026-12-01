// Pure helpers for run-month.mjs (no network, no printing), so they can be tested on small fixtures. See test/ledger-month.test.mjs.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';

export const BOTS = ['bbcore', 'icore', 'tcore'];

export const isMonth = (s) => /^\d{4}-(0[1-9]|1[0-2])$/.test(s || '');
// the calendar month before `now`, in UTC
export function previousMonth(now = new Date()) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}
// [start, end) in ms, UTC
export function monthRange(month) {
  const [y, m] = month.split('-').map(Number);
  return [Date.UTC(y, m - 1, 1), Date.UTC(y, m, 1)];
}

const r2 = (v) => { const x = Math.round(v * 100) / 100; return x === 0 ? 0 : x; };   // no "-0"
const num = (v) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };

// live-usd.json month entry from the ledger's closed_trades rows (wallet = bot name). A trade belongs to the month in which it closed (UTC).
// usd = realized_usd, fees = fees_usd, funding = funding_usd, summed per bot and rounded to cents. Other wallets (the paper coin-lab ones) are ignored.
export function usdFromClosedTrades(rows, month) {
  const [from, to] = monthRange(month), out = Object.fromEntries(BOTS.map((b) => [b, { trades: 0, usd: 0, fees: 0, funding: 0 }]));
  for (const t of rows || []) {
    const bot = String(t.wallet || '').toLowerCase(), at = Date.parse(t.closed_at);
    if (!out[bot] || !Number.isFinite(at) || at < from || at >= to) continue;
    out[bot].trades += 1; out[bot].usd += num(t.realized_usd); out[bot].fees += num(t.fees_usd); out[bot].funding += num(t.funding_usd);
  }
  for (const b of BOTS) for (const k of ['usd', 'fees', 'funding']) out[b][k] = r2(out[b][k]);
  return out;
}

// the ledger export must carry closed_trades; says what is wrong otherwise
export function checkExport(x) {
  if (!x || typeof x !== 'object') return 'not a ledger export';
  if (!Array.isArray(x.closed_trades)) return 'the export has no closed_trades table (the ledger database is missing the closed-trades migration, or the backup function does not include it)';
  return null;
}

// the newest ledger backup folder's ledger.json (written by ledger/scripts/backup-ledger.mjs), or null
export function latestBackup(outDir) {
  if (!existsSync(outDir)) return null;
  const dirs = readdirSync(outDir).filter((f) => /^ledger-\d{4}-\d{2}-\d{2}_\d{6}$/.test(f)).sort().reverse();
  for (const d of dirs) { const f = path.join(outDir, d, 'ledger.json'); if (existsSync(f)) { try { return { file: f, folder: d, data: JSON.parse(readFileSync(f, 'utf8')) }; } catch { /* try the one before */ } } }
  return null;
}

// live-trades.csv text: accepts the plain file, or what the Supabase SQL editor exports for live-trades.sql (a header line "csv" and the one cell in quotes)
export function normalizeLiveCsv(text) {
  let t = String(text).replace(/^﻿/, '').replace(/\r/g, '').trim();
  if (/^csv\n/i.test(t)) t = t.slice(4).trim();
  if (t.startsWith('"') && t.endsWith('"')) t = t.slice(1, -1).replace(/""/g, '"');
  const lines = t.split('\n').map((l) => l.trim()).filter(Boolean);
  if (!lines.length) throw new Error('the file has no trades');
  lines.forEach((l, i) => {
    const f = l.split(',');
    if (f.length !== 15 || !/^(bbcore|icore|tcore)$/.test(f[0]) || !/^(entry|exit)$/.test(f[1]) || !/^\d{9,11}$/.test(f[4])) throw new Error(`line ${i + 1} is not a live-trades row (expected 15 comma-separated fields: bot,type,coin,dir,ts,...)`);
  });
  return lines.join('\n') + '\n';
}

// newest event time in a live-trades.csv text (unix seconds), or null
export function newestEvent(csv) {
  const ts = csv.split('\n').filter(Boolean).map((l) => +l.split(',')[4]).filter(Number.isFinite);
  return ts.length ? Math.max(...ts) : null;
}
