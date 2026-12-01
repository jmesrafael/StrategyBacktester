// deploy-tcore/watchdog.js (T-CORE copy; state in /var/lib/tcore via ICORE_STATE_DIR, keys via ICORE_KEYS, Telegram via /etc/tcore.env EnvironmentFile) — independent "is the bot alive?" check, run by a systemd timer every 10 minutes (and by OnFailure= when the service dies).
// A dead bot cannot report that it is dead, so this is a separate process. No npm packages, never prints a secret.
//
//   node deploy/watchdog.js                  alert (Telegram) when no run was recorded for 4h20m; repeat hourly; send "recovered" once
//   node deploy/watchdog.js --notify "text"  send one Telegram message now (used by tcore-failed.service)
//   (every run also) "running but failing": when the last 3 lines of state/runs.jsonl ALL recorded errors, one alert (repeat hourly, one "recovered" message, mark file watchdog-failing.json)
//   node deploy/watchdog.js --status         print the decision, send nothing
//
// MEXC API KEY EXPIRY (keyinfo.js): on every run it also warns by Telegram when a key is near its expiry day (14, 7, 3 and 1 days before, on the day, and every day while NO valid
// key is left), each warning once (state/key-alerts.json), and reports a key switch that really happened (state/api-key-event.json, written by mexc.js). It sends no secret.
//
// "A run" = state/state.json lastRun.ts (written at the end of every run, paper or live). The bot runs once per 4h candle close,
// so 4h + 20 min grace = the same rule as a healthchecks.io check with period 4h / grace 20 min on heartbeatUrl.
// WATCHDOG_LABEL = who is speaking in the Telegram message (default "T-CORE WATCHDOG").
// Test hooks: ICORE_STATE_DIR, ICORE_KEYS (path of mexc-keys.json), WATCHDOG_NOW (ms), WATCHDOG_DRY=1 (print instead of send).
'use strict';
const fs = require('fs'), path = require('path');
const { load: loadEnv } = require('../envfile.js');
const keyinfo = require('../keyinfo.js');

const MAX_SILENCE_MS = (4 * 60 + 20) * 60 * 1000;   // 4h20m
const REPEAT_MS = 60 * 60 * 1000;                   // re-alert hourly while the bot stays silent
const APP = path.join(__dirname, '..');
const STATE_DIR = process.env.ICORE_STATE_DIR || path.join(APP, 'state');
const KEYS = process.env.ICORE_KEYS || path.join(APP, 'mexc-keys.json');
const FAIL_MARK = path.join(STATE_DIR, 'watchdog-failing.json'), RUNS = path.join(STATE_DIR, 'runs.jsonl');
const MARK = path.join(STATE_DIR, 'watchdog.json'), KEY_ALERTS = path.join(STATE_DIR, 'key-alerts.json'), KEY_EVENT = path.join(STATE_DIR, 'api-key-event.json');

const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };

// last time the bot finished a run (ms), and where that came from; null = nothing recorded at all
function lastRunMs() {
  const st = readJson(path.join(STATE_DIR, 'state.json'));
  const t = st && st.lastRun && Date.parse(st.lastRun.ts);
  if (t) return { t, from: 'state.json lastRun' };
  const pid = readJson(path.join(STATE_DIR, 'bot.pid')), p = pid && Date.parse(pid.startedAt);   // started but never finished a run yet
  if (p) return { t: p, from: 'bot.pid startedAt' };
  return null;
}

async function send(text, fetchImpl = fetch) {
  const msg = `${process.env.WATCHDOG_LABEL || 'T-CORE WATCHDOG'}: ${text}`;
  if (process.env.WATCHDOG_DRY === '1') { console.log('[dry] would send: ' + msg); return true; }
  loadEnv();
  const k = readJson(KEYS) || {};
  const token = String(process.env.TELEGRAM_BOT_TOKEN || k.telegramToken || '').trim();
  const chatId = String(process.env.TELEGRAM_CHAT_ID || k.telegramChatId || '').trim();
  if (!token || !chatId) { console.error('ALERT (no Telegram configured): ' + msg); return false; }
  try {
    const res = await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(10000), body: JSON.stringify({ chat_id: chatId, text: msg }) });
    if (!res.ok) { console.error(`Telegram answered HTTP ${res.status}`); return false; }
    return true;
  } catch (e) { console.error('Telegram send failed: ' + (e.name || 'error')); return false; }   // never print e.message / URL: it can contain the token
}

async function check({ now = Number(process.env.WATCHDOG_NOW) || Date.now(), fetchImpl = fetch, statusOnly = false } = {}) {
  const last = lastRunMs(), mark = readJson(MARK) || {};
  const age = last ? now - last.t : Infinity, silent = age > MAX_SILENCE_MS;
  const human = last ? `${Math.floor(age / 3600000)}h${String(Math.floor(age / 60000) % 60).padStart(2, '0')}m` : 'never';
  const decision = { silent, age: human, lastRun: last ? new Date(last.t).toISOString() : null, down: !!mark.down };
  if (statusOnly) return { ...decision, action: 'none (--status)' };
  let action = 'none';
  if (silent && (!mark.down || now - (mark.alertedAt || 0) >= REPEAT_MS)) {
    const sent = await send(`no bot run recorded for ${human} (limit 4h20m, last run ${decision.lastRun || 'never'}). Check: systemctl status tcore; journalctl -u tcore -n 50`, fetchImpl);
    fs.mkdirSync(STATE_DIR, { recursive: true });
    fs.writeFileSync(MARK, JSON.stringify({ down: true, alertedAt: now, sent }));
    action = sent ? 'alert sent' : 'alert FAILED (no Telegram?)';
    if (!sent) process.exitCode = 2;                     // makes `systemctl --failed` show the watchdog unit
  } else if (!silent && mark.down) {
    await send(`bot is running again (last run ${decision.lastRun}).`, fetchImpl);
    fs.writeFileSync(MARK, JSON.stringify({ down: false, recoveredAt: now }));
    action = 'recovery sent';
  }
  return { ...decision, action };
}

// "Running but failing": the last 3 runs in runs.jsonl (one JSON line per run, run.errors = array of messages) ALL recorded errors. Returns { failing, runs, first } ; never throws.
function recentRuns(n = 3) {
  try {
    const fd = fs.openSync(RUNS, 'r');
    try {
      const size = fs.fstatSync(fd).size, len = Math.min(size, 512 * 1024), buf = Buffer.alloc(len);
      fs.readSync(fd, buf, 0, len, size - len);
      const lines = buf.toString('utf8').split(/\r?\n/).filter((l) => l.trim());
      if (len < size) lines.shift();                          // first line may be cut in half
      return lines.slice(-n).map((l) => { try { return JSON.parse(l); } catch { return null; } });
    } finally { fs.closeSync(fd); }
  } catch { return []; }
}
const errList = (r) => (r && Array.isArray(r.errors) ? r.errors : []);
async function failingCheck({ now = Number(process.env.WATCHDOG_NOW) || Date.now(), fetchImpl = fetch, statusOnly = false } = {}) {
  const runs = recentRuns(3), mark = readJson(FAIL_MARK) || {};
  const failing = runs.length === 3 && runs.every((r) => errList(r).length > 0);
  const raw = failing ? errList(runs[2])[0] : '', first = String(typeof raw === 'string' ? raw : JSON.stringify(raw)).replace(/\s+/g, ' ').trim().slice(0, 200);
  const decision = { failing, first, down: !!mark.down };
  if (statusOnly) return { ...decision, action: 'none (--status)' };
  let action = 'none';
  if (failing && (!mark.down || now - (mark.alertedAt || 0) >= REPEAT_MS)) {
    const sent = await send(`bot is running but its last 3 runs had errors: ${first}`, fetchImpl);
    fs.mkdirSync(STATE_DIR, { recursive: true });
    fs.writeFileSync(FAIL_MARK, JSON.stringify({ down: true, alertedAt: now, sent }));
    action = sent ? 'alert sent' : 'alert FAILED (no Telegram?)';
    if (!sent) process.exitCode = 2;
  } else if (!failing && mark.down && runs.length > 0) {
    await send('bot runs are clean again (the latest runs have no errors).', fetchImpl);
    fs.writeFileSync(FAIL_MARK, JSON.stringify({ down: false, recoveredAt: now }));
    action = 'recovery sent';
  }
  return { ...decision, action };
}

// API key expiry warnings + a real key switch. Never throws; a warning that could not be delivered is tried again on the next run (10 minutes later).
async function keyAlerts({ now = Number(process.env.WATCHDOG_NOW) || Date.now(), fetchImpl = fetch, statusOnly = false } = {}) {
  try {
    const keys = readJson(KEYS) || {}, mark = readJson(KEY_ALERTS) || {}, sent = mark.sent || {}, ev = readJson(KEY_EVENT);
    const due = keyinfo.alerts(keys, now, sent), switched = ev && ev.at && mark.event !== ev.at ? ev : null;
    if (statusOnly) return { due: due.map((d) => d.id), switched: !!switched, lines: keyinfo.describe(keys, now) };
    const done = [];
    for (const a of due) if (await send(a.text, fetchImpl)) { sent[a.id] = now; done.push(a.id); }
    let eventAt = mark.event;
    if (switched && await send(`MEXC rejected the ${switched.from} API key (${switched.reason}). The bot switched to the ${switched.to} key and keeps going. Add the next key as the new reserve: ${keyinfo.ADD_CMD}`, fetchImpl)) { eventAt = switched.at; done.push('switched:' + switched.at); }
    if (done.length) { fs.mkdirSync(STATE_DIR, { recursive: true }); fs.writeFileSync(KEY_ALERTS, JSON.stringify({ sent: Object.fromEntries(Object.entries(sent).sort((x, y) => y[1] - x[1]).slice(0, 60)), event: eventAt })); }
    return { due: due.map((d) => d.id), sent: done, switched: !!switched };
  } catch (e) { return { error: e.message }; }
}

module.exports = { check, failingCheck, recentRuns, keyAlerts, send, lastRunMs, MAX_SILENCE_MS };

if (require.main === module) {
  const i = process.argv.indexOf('--notify');
  if (i > 0) send(process.argv[i + 1] || 'notification').then((ok) => { process.exitCode = ok ? 0 : 2; });
  else check({ statusOnly: process.argv.includes('--status') }).then(async (r) => {
    console.log(`[${new Date().toISOString()}] watchdog: last run ${r.lastRun || 'never'} (${r.age} ago) · ${r.silent ? 'SILENT' : 'ok'} · ${r.action}`);
    const fc = await failingCheck({ statusOnly: process.argv.includes('--status') });
    if (fc.failing || fc.action !== 'none') console.log(`  runs: ${fc.failing ? 'LAST 3 RUNS HAD ERRORS' : 'ok'} · ${fc.action}`);
    const k = await keyAlerts({ statusOnly: process.argv.includes('--status') });
    if (k.error) console.log(`  API key check failed: ${k.error}`); else if (k.lines && k.lines.length) k.lines.forEach((l) => console.log('  ' + l)); else if (k.sent && k.sent.length) console.log(`  API key warnings sent: ${k.sent.join(', ')}`);
  });
}
