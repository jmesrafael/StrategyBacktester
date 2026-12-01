// test/problem-alert-test.js - problem alerts (problem-alert.js) + damaged-state handling and state.json.prev in icore.js.
//   node test/problem-alert-test.js      No network (a fake send function), temp folders, nothing sent anywhere.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const STATE = fs.mkdtempSync(path.join(os.tmpdir(), 'icore-problem-'));
process.env.ICORE_STATE_DIR = STATE; process.env.ICORE_JOURNAL_DIR = path.join(STATE, 'journal');
process.env.ICORE_ENV_FILE = path.join(STATE, 'no-such.env'); process.env.ICORE_KEYS = path.join(STATE, 'no-such-keys.json');
process.env.ICORE_NO_NOTIFY = '1';                       // the bot's own Telegram sender is off as well
const NAME = 'T-CORE';
const pa = require('../problem-alert.js'), bot = require('../icore.js');

let pass = 0, failN = 0;
const ok = (c, w) => { if (c) pass++; else failN++; console.log(`${c ? 'PASS' : 'FAIL'}  ${w}`); };
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pa-'));
const mk = (dir, clock = { t: 1700000000000 }) => { const sent = []; const a = pa.create({ name: NAME, dir, send: (t) => { sent.push(t); return Promise.resolve({ ok: true }); }, now: () => clock.t }); return { a, sent, clock }; };

(async () => {
  // ---------- throttle ----------
  const d1 = tmp(); let { a, sent, clock } = mk(d1);
  ok(a.problem('mexc_access', 'MEXC access blocked: HTTP 403') === true && sent.length === 1, 'first alert is sent');
  ok(sent[0].startsWith(`⚠️ ${NAME} PROBLEM: MEXC access blocked: HTTP 403\n`) && sent[0].split('\n').length === 2 && sent[0].split('\n')[1].length > 20, 'message = "⚠️ NAME PROBLEM: text" + one what-to-do line');
  clock.t += 30 * 60000; ok(a.problem('mexc_access', 'again') === false && sent.length === 1, 'second alert for the same key 30 min later is suppressed');
  clock.t += 29 * 60000; ok(a.problem('mexc_access', 'again') === false && sent.length === 1, '59 min after the first: still suppressed');
  ok(a.problem('protection', 'stop missing') === true && sent.length === 2, 'a different key is not throttled by the first');
  clock.t += 2 * 60000; ok(a.problem('mexc_access', 'again') === true && sent.length === 3, 'after 60 min the same key is sent again');
  const r = mk(d1, clock); r.a.problem('protection', 'stop missing');   // a restart = a new alerter on the same folder
  ok(r.sent.length === 0, 'after a restart the throttle is still in force (problem-alerts.json)');
  ok(fs.existsSync(path.join(d1, 'problem-alerts.json')), 'throttle state is kept in <state dir>/problem-alerts.json');
  const bad = pa.create({ name: NAME, dir: d1, send: () => { throw new Error('boom'); } });
  let threw = false; try { bad.problem('x', 'y'); bad.fromEvent('error', 'SOL', 'ERROR z'); bad.resolvedIfAny(); } catch { threw = true; }
  ok(!threw, 'a send that throws never throws out of the alerter');
  const rej = pa.create({ name: NAME, dir: d1, send: () => Promise.reject(new Error('net')) }); rej.problem('q', 'q'); await rej.settle(200);
  ok(true, 'a rejected send is swallowed (no unhandled rejection)');

  // ---------- resolved ----------
  const d2 = tmp(); ({ a, sent, clock } = mk(d2));
  a.beginRun(); ok(a.resolvedIfAny() === false && sent.length === 0, 'nothing open: no "back to normal"');
  a.beginRun(); a.problem('candle_missing', 'candle late'); clock.t += 1000;
  ok(a.resolvedIfAny() === false && sent.length === 1, 'a problem reported during this same run is not resolved yet');
  clock.t += 4 * 3600000; a.beginRun(); clock.t += 1000;
  ok(a.resolvedIfAny('run clean') === true && sent.length === 2 && sent[1].startsWith(`✅ ${NAME} back to normal`), 'a later clean run sends "✅ NAME back to normal"');
  ok(a.resolvedIfAny() === false && sent.length === 2, 'the resolved message is sent once only');
  a.problem('candle_missing', 'late again'); ok(sent.length === 3, 'a problem that returns after "back to normal" is alerted at once');
  const h = mk(tmp()); h.a.problem('drawdown_halt', 'halted', { track: false }); h.clock.t += 1; h.a.beginRun(); h.clock.t += 1;
  ok(h.a.resolvedIfAny() === false && h.sent.length === 1, 'a halt alert (track: false) never produces "back to normal"');

  // ---------- which events alert ----------
  const C = pa.classify;
  ok(C('error', 'SOL', 'ERROR something odd 123').key === C('error', 'SOL', 'ERROR something odd 456').key, 'numbers are stripped: the same problem has one key');
  ok(C('error', 'BOT', 'ERROR config refused: bad').key === 'config', 'config refused');
  ok(C('error', 'BOT', 'run crashed: x').key === 'crash' && C('error', 'BOT', 'unhandled rejection: x').key === 'crash', 'run crashed / unhandled rejection');
  ok(C('error', 'BOT', 'ERROR gave up: MEXC candle still missing for SOL 900s after the close — signals on that candle are lost (entry window over)').key === 'candle_gave_up', 'gave up / signals lost');
  ok(C('error', 'SOL', 'ERROR SOL: MEXC has not published the new 4h candle 2026-12-01 00:00 5s after the close').key === 'candle_missing', 'candle missing');
  ok(C('error', 'MEXC', 'ERROR MEXC ACCESS BLOCKED (no retries)').key === 'mexc_access' && C('warn', 'MEXC', 'WARNING MEXC access still blocked since 2026').key === 'mexc_access', 'access blocked (the error and the "still blocked" warning)');
  ok(C('warn', 'SOL', 'WARNING SOL: stop / target missing on MEXC and could not be re-placed — CHECK THE APP').key === 'protection', 'stop/target missing (a warn)');
  ok(C('warn', 'SOL', 'STOP / TARGET MISSING AND CLOSE FAILED — CHECK MEXC NOW').key === 'protection', 'stop/target missing and close failed');
  ok(C('error', 'SOL', 'ERROR SOL: owner close failed — position still open on MEXC').key === 'close_failed', 'close failed');
  ok(C('warn', 'SOL', 'WARNING nap work failed: x') === null && C('info', 'BOT', 'ERROR in text but info') === null, 'ordinary warnings and info events do not alert');
  ok(C('error', 'SOL', 'ERROR SIGNAL SOL LONG on candle X skipped: MEXC refused the order') === null, 'a refused entry already has the SIGNAL MISSED message: no second alert');
  ok(C('skip', 'SOL', 'SIGNAL SOL LONG skipped: HALTED (account 40R below)') === null && C('error', 'SOL', 'SIGNAL x skipped: HALTED (account 1R)') === null, 'drawdown-halt skips are not alerted per signal');

  const SF = path.join(STATE, 'state.json');
  // ---------- state.json.prev ----------
  fs.writeFileSync(SF, JSON.stringify({ coins: { SOL: { n: 1 } }, marker: 'old' }));
  bot.startRun(); bot.saveState({ coins: {}, marker: 'new' });
  ok(JSON.parse(fs.readFileSync(SF, 'utf8')).marker === 'new' && JSON.parse(fs.readFileSync(SF + '.prev', 'utf8')).marker === 'old', 'saveState writes the new state and keeps the old one as state.json.prev');
  ok(!fs.existsSync(SF + '.tmp'), 'the save stays atomic (no .tmp left behind)');
  bot.saveState({ coins: {}, marker: 'second save, same run' });
  ok(JSON.parse(fs.readFileSync(SF + '.prev', 'utf8')).marker === 'old', 'within one run .prev stays the state from before the run (one-run-old copy)');
  bot.startRun(); fs.writeFileSync(SF, '{ broken'); bot.saveState({ coins: {}, marker: 'newer' });
  ok(JSON.parse(fs.readFileSync(SF, 'utf8')).marker === 'newer' && JSON.parse(fs.readFileSync(SF + '.prev', 'utf8')).marker === 'old', 'a damaged state.json never replaces a good .prev, and the save still happens');
  bot.startRun(); fs.rmSync(SF + '.prev'); fs.mkdirSync(SF + '.prev');      // .prev is a folder: the copy must fail quietly
  let t2 = false; try { bot.saveState({ coins: {}, marker: 'x' }); } catch { t2 = true; }
  ok(!t2 && JSON.parse(fs.readFileSync(SF, 'utf8')).marker === 'x', 'a failing .prev copy never throws out of saveState');

  // ---------- damaged state ----------
  const empty = bot.loadState();
  ok(!!empty && empty.coins && Object.keys(empty.coins).length === 0 && !fs.existsSync(path.join(STATE, 'problem-alerts.json')), 'no state.json: empty state, no alert (as before)');
  fs.writeFileSync(SF, '{ "coins": { "SOL": { "pos": ');      // cut off mid-write
  const s1 = bot.loadState();
  ok(s1 && s1.coins && Object.keys(s1.coins).length === 0 && s1.startedAt, 'damaged state.json: the same empty state as before is returned');
  const corrupt = () => fs.readdirSync(STATE).filter((f) => f.startsWith('state.json.corrupt-'));
  ok(corrupt().length === 1 && fs.readFileSync(path.join(STATE, corrupt()[0]), 'utf8').startsWith('{ "coins"'), 'the damaged file was copied to state.json.corrupt-<time>');
  bot.loadState(); bot.loadState(); ok(corrupt().length === 1, 'repeated loads of the same damaged file make one copy only');
  const pj = JSON.parse(fs.readFileSync(path.join(STATE, 'problem-alerts.json'), 'utf8'));
  ok(pj.open && pj.open.state_damaged, 'a "state damaged" problem was raised (kept in problem-alerts.json)');

  // after a damaged state.json was seen, .prev is frozen (the last good state) until the bot restarts
  fs.rmSync(SF + '.prev', { recursive: true, force: true }); fs.writeFileSync(SF + '.prev', JSON.stringify({ coins: {}, marker: 'last good' }));
  bot.startRun(); bot.saveState({ coins: {}, marker: 'empty after damage' }); bot.startRun(); bot.saveState({ coins: {}, marker: 'next run' });
  ok(JSON.parse(fs.readFileSync(SF + '.prev', 'utf8')).marker === 'last good' && JSON.parse(fs.readFileSync(SF, 'utf8')).marker === 'next run', 'after damage, .prev keeps the last good state (frozen) while saves go on');

  console.log(`\n${pass} passed, ${failN} failed`);
  process.exit(failN ? 1 : 0);
})().catch((e) => { console.log('FAIL  test crashed: ' + e.stack); process.exit(1); });
