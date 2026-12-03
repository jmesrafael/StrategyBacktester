'use strict';
// stop-check: READ-ONLY. For one bot's MEXC account, confirm every open position has a live stop order.
// Never places, changes or cancels anything: it calls only openPositions() and openTpSl() of the bot's own mexc.js.
// Usage (on the VPS, as the bot's own user so it can read that bot's key file):
//   BOT_DIR=/opt/lucidio BOT_NAME=BB-CORE node stop-check.js
// Alert (optional, env): GUARD_TG_TOKEN, GUARD_TG_CHAT, GUARD_HEARTBEAT_URL. Exit 0 = ok, 1 = problem, 2 = could not check.

const fs = require('fs');
const path = require('path');

// Pure: positions = [{symbol, positionId, side, holdVol}], stops = raw MEXC stop orders. Returns { problems: [], notes: [] }.
function evaluate(positions, stops, { volTolerance = 0.01 } = {}) {
  const problems = [], notes = [];
  const live = (stops || []).filter((s) => +s.isFinished !== 1 && +s.state === 1);
  for (const p of positions || []) {
    const mine = live.filter((s) => String(s.positionId) === String(p.positionId));
    const sl = mine.filter((s) => +s.stopLossPrice > 0);
    const tag = `${p.symbol} ${p.side} #${p.positionId}`;
    if (!sl.length) { problems.push(`${tag}: NO STOP ORDER`); continue; }
    const covered = sl.reduce((a, s) => a + (+s.vol || 0), 0);
    if (+p.holdVol > 0 && covered > 0 && covered < +p.holdVol * (1 - volTolerance)) {
      problems.push(`${tag}: stop covers ${covered} of ${p.holdVol} contracts`);
    }
  }
  const open = new Set((positions || []).map((p) => String(p.positionId)));
  for (const s of live) if (!open.has(String(s.positionId)) && +s.stopLossPrice > 0) notes.push(`stop ${s.id ?? s.stopPlanOrderId ?? '?'} for closed position #${s.positionId} is still live`);
  return { problems, notes };
}

async function runBot(botDir, name) {
  const mexc = require(path.join(botDir, 'mexc.js'));
  if (!mexc.hasKeys()) throw new Error('no API keys readable (run as the bot user)');
  await mexc.client.syncTime();
  const raw = (await mexc.client.openPositions()) || [];
  const positions = raw.map((p) => ({ symbol: p.symbol, positionId: p.positionId, side: p.positionType === 1 ? 'LONG' : 'SHORT', holdVol: +p.holdVol }));
  const stops = positions.length ? (await mexc.client.openTpSl()) || [] : [];
  return { name, positions, ...evaluate(positions, stops) };
}

// alert only when the problem list changes, or every 6 h while it stays the same
function shouldAlert(stateFile, key, now = Date.now(), repeatMs = 6 * 3600e3) {
  let prev = {};
  try { prev = JSON.parse(fs.readFileSync(stateFile, 'utf8')); } catch {}
  const send = key !== '' && (prev.key !== key || now - (prev.at || 0) >= repeatMs);
  try { fs.writeFileSync(stateFile, JSON.stringify({ key, at: send ? now : prev.at || now })); } catch {}
  return send;
}

async function tg(text) {
  const { GUARD_TG_TOKEN: t, GUARD_TG_CHAT: c } = process.env;
  if (!t || !c) return;
  try { await fetch(`https://api.telegram.org/bot${t}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: c, text }), signal: AbortSignal.timeout(10000) }); } catch {}
}
const ping = async (suffix = '') => { const u = process.env.GUARD_HEARTBEAT_URL; if (u) try { await fetch(u + suffix, { signal: AbortSignal.timeout(10000) }); } catch {} };

async function main() {
  const botDir = process.env.BOT_DIR, name = process.env.BOT_NAME || path.basename(botDir || '?');
  if (!botDir) { console.error('set BOT_DIR (e.g. /opt/lucidio)'); process.exit(2); }
  const stateFile = process.env.GUARD_STATE || path.join(process.env.TMPDIR || '/var/tmp', `stop-check-${name}.json`);
  let r;
  try { r = await runBot(botDir, name); }
  catch (e) {
    console.error(`${name}: could not check: ${e.message}`);
    if (shouldAlert(stateFile, 'ERR:' + e.message.slice(0, 60))) await tg(`❓🛡️ STOP-CHECK ${name}: could not check (${e.message.slice(0, 120)})`);
    await ping('/fail'); process.exit(2);
  }
  console.log(`${name}: ${r.positions.length} open, ${r.problems.length} problem(s)`);
  r.problems.forEach((x) => console.log('  PROBLEM ' + x)); r.notes.forEach((x) => console.log('  note ' + x));
  if (r.problems.length) {
    if (shouldAlert(stateFile, r.problems.join('|'))) await tg(`🚨🛡️ STOP-CHECK ${name}: ${r.problems.join('; ')}`);
    await ping('/fail'); process.exit(1);
  }
  shouldAlert(stateFile, '');
  await ping(); process.exit(0);
}

module.exports = { evaluate, shouldAlert };
if (require.main === module) main();
