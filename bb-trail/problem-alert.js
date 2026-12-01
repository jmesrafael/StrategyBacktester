// problem-alert.js - tells the owner on Telegram when the bot has a PROBLEM (not for trades: those have their own messages in telegram.js).
//   const alerts = require('./problem-alert.js').create({ name: 'BB-CORE', dir: STATE_DIR, send: (t) => tg.send(t) });
//   alerts.problem(key, text)       "⚠️ <NAME> PROBLEM: <text>" + one plain "what to do" line. At most ONE message per key per 60 min; the throttle is kept in
//                                   <dir>/problem-alerts.json so a restart (systemd) does not repeat it. Returns true when a message was sent. Never throws, never awaited.
//   alerts.fromEvent(type, coin, msg)  the bot's event() calls this for every log event: picks out the ones that deserve an alert (see classify) and calls problem().
//   alerts.beginRun()               start of a run; alerts.resolvedIfAny(note) at the end of a clean run: ONE "✅ <NAME> back to normal" if a problem was open
//                                   (and none was reported again during this run), then the open list is cleared.
//   alerts.settle(ms)               promise that resolves when the last message is out or after ms: the crash handlers wait for it, then exit.
// Pure alerting: no trading decision lives here. No npm deps. The Telegram sender is the bot's own (token handling stays in telegram.js).
'use strict';
const fs = require('fs'), path = require('path');

const THROTTLE_MS = 60 * 60 * 1000;
const strip = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').replace(/\d+(\.\d+)?/g, '#').trim();   // numbers out: the same problem always gives the same key

// what the owner should do, by category (plain language)
const TODO = {
  mexc_access: 'Open positions stay protected by their stop and target on MEXC. Check the MEXC email / app and the API key (permissions, IP binding); the bot tries again at the next run.',
  protection: 'Open the MEXC app NOW and check that every open trade has its stop-loss. Place it by hand if it is missing.',
  close_failed: 'Open the MEXC app NOW and check the position; close it by hand if it should not be open.',
  candle_missing: 'MEXC has not published the new candle yet. The bot retries every 30 s; nothing to do unless the next message says it gave up.',
  candle_gave_up: 'The signals on that candle are lost (entry window over). Check MEXC status; the next candle is checked normally.',
  config: 'bot-config.json has a bad value, so the bot does NOT trade. Fix it in Settings (or restore the last good copy).',
  crash: 'The bot hit an unexpected error. If this repeats, restart it and check the log (journalctl) or ask for help.',
  state_damaged: 'Open trades may not be managed. Read WHEN-SOMETHING-BREAKS.md, section "damaged state", before anything else; the damaged file was kept next to state.json.',
  drawdown_halt: 'No new trades are taken until the account recovers. Nothing to do unless you want to change the halt limit.',
  error: 'Check the bot log (state/bot.log or journalctl) and the MEXC app if a trade is open.',
};

// -> { key, cat } or null. Order matters: specific situations first, then any 'error'. A 'warn' only alerts if it is one of the specific situations.
function classify(type, coin, msg) {
  msg = String(msg == null ? '' : msg);
  if (type !== 'error' && type !== 'warn') return null;
  if (/HALTED/.test(msg) && /skipped/i.test(msg)) return null;                 // drawdown halt: alerted once when it starts (by the bot), not on every skipped signal
  // a refused / unaffordable entry already has its own "SIGNAL MISSED" Telegram message (journal skip hook): not sent twice. A data problem in the v4 rules is not covered there.
  if (/skipped:/i.test(msg) && !/rules v4:/i.test(msg)) return null;
  if (/ACCESS (STILL )?BLOCKED|access still blocked/i.test(msg)) return { key: 'mexc_access', cat: 'mexc_access' };
  if (/could not be re-placed|TARGET MISSING|stop ?\/ ?target (could not|missing)/i.test(msg)) return { key: 'protection', cat: 'protection' };
  if (/close (order )?failed|CLOSE FAILED/i.test(msg)) return { key: 'close_failed', cat: 'close_failed' };
  if (/gave up|signals on that candle are lost/i.test(msg)) return { key: 'candle_gave_up', cat: 'candle_gave_up' };
  if (/has not published the new/i.test(msg)) return { key: 'candle_missing', cat: 'candle_missing' };
  if (/config refused/i.test(msg)) return { key: 'config', cat: 'config' };
  if (/run crashed|unhandled rejection|uncaught exception/i.test(msg)) return { key: 'crash', cat: 'crash' };
  if (type !== 'error') return null;
  return { key: 'error:' + String(coin || '') + ':' + strip(msg.replace(/^ERROR\s*/, '')).slice(0, 48).toLowerCase(), cat: 'error' };
}

function create({ name = 'BOT', dir, send, now = Date.now, throttleMs = THROTTLE_MS } = {}) {
  const file = dir ? path.join(dir, 'problem-alerts.json') : null;
  let runMark = 0, last = Promise.resolve();
  const seen = {};                                                              // key -> ms it was last reported (memory only): "a problem reported during this run" blocks resolvedIfAny
  const read = () => { try { const j = JSON.parse(fs.readFileSync(file, 'utf8')); return { open: j.open || {}, sent: j.sent || {} }; } catch { return { open: {}, sent: {} }; } };
  const write = (d) => { try { fs.mkdirSync(dir, { recursive: true }); const tmp = file + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(d)); fs.renameSync(tmp, file); } catch {} };
  const out = (text) => {                                                       // fire-and-forget; the promise is kept only so settle() can wait for it
    try { const p = Promise.resolve(send(text)).catch(() => null); last = p; return p; } catch { return Promise.resolve(null); }
  };

  function problem(key, text, opt = {}) {
    try {
      if (!file || typeof send !== 'function') return false;
      const t = now(); seen[key] = t;
      const d = read(), cat = opt.cat || (TODO[key] ? key : 'error');
      if (opt.track !== false) d.open[key] = d.open[key] || { since: new Date(t).toISOString() };
      if (d.sent[key] && t - d.sent[key] < throttleMs) { write(d); return false; }   // already told within the hour
      d.sent[key] = t;
      for (const k of Object.keys(d.sent)) if (t - d.sent[k] > 24 * throttleMs) delete d.sent[k];
      write(d);
      const body = String(text == null ? '' : text).replace(/^ERROR\s*/, '').replace(/\s+/g, ' ').slice(0, 400);
      out(`⚠️ ${name} PROBLEM: ${body}\n${opt.todo || TODO[cat] || TODO.error}`);
      return true;
    } catch { return false; }
  }

  function fromEvent(type, coin, msg) {
    try { const c = classify(type, coin, msg); if (!c) return; const m = String(msg).replace(/^(ERROR|WARNING)\s*/, ''); problem(c.key, coin && !m.startsWith(coin) ? `${coin}: ${m}` : m, { cat: c.cat }); } catch {}
  }

  function beginRun() { runMark = now(); }

  function resolvedIfAny(note) {
    try {
      if (!file || typeof send !== 'function') return false;
      const d = read(), keys = Object.keys(d.open);
      if (!keys.length) return false;
      if (keys.some((k) => (seen[k] || 0) >= runMark && runMark > 0)) return false;   // reported again during this very run: not resolved yet
      out(`✅ ${name} back to normal${note ? ': ' + String(note).slice(0, 200) : ''}`);
      for (const k of keys) delete d.sent[k];
      d.open = {};
      write(d);
      return true;
    } catch { return false; }
  }

  const settle = (ms = 3000) => new Promise((res) => { const t = setTimeout(res, ms); last.then(() => { clearTimeout(t); res(); }, () => { clearTimeout(t); res(); }); });
  return { problem, fromEvent, beginRun, resolvedIfAny, settle, file };
}

module.exports = { create, classify, strip, TODO, THROTTLE_MS };
