'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const SCRIPT = path.join(__dirname, '..', 'stop-check.js');

// Creates a bot dir whose mexc.js is a stub. Read calls are logged to calls.log, write calls drop WRITE_MARKER.
function makeBot({ positions = [], stops = [], hasKeys = true, throws = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stopchk-'));
  const log = path.join(dir, 'calls.log'), marker = path.join(dir, 'WRITE_MARKER');
  fs.writeFileSync(path.join(dir, 'mexc.js'), `
const fs = require('fs');
const log = n => fs.appendFileSync(${JSON.stringify(log)}, n + '\\n');
const mark = n => fs.writeFileSync(${JSON.stringify(marker)}, n);
module.exports = {
  hasKeys: () => ${hasKeys},
  client: {
    syncTime: async () => { log('syncTime'); if (${throws}) throw new Error('boom'); return {}; },
    openPositions: async () => { log('openPositions'); return ${JSON.stringify(positions)}; },
    openTpSl: async () => { log('openTpSl'); return ${JSON.stringify(stops)}; },
    createOrder: async () => { mark('createOrder'); },
    placeTpSl: async () => { mark('placeTpSl'); },
    cancelTpSl: async () => { mark('cancelTpSl'); },
  },
};`);
  return { dir, log, marker, calls: () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').split('\n').filter(Boolean) : []) };
}

function run(bot, env = {}) {
  const e = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, GUARD_STATE: path.join(bot ? bot.dir : os.tmpdir(), 'state.json'), ...env };
  if (bot && !('BOT_DIR' in env)) e.BOT_DIR = bot.dir;
  if (!('BOT_NAME' in env)) e.BOT_NAME = 'TEST';
  return spawnSync(process.execPath, [SCRIPT], { env: e, encoding: 'utf8', timeout: 20000 });
}

const pos = (id, type = 1) => ({ symbol: 'BTC_USDT', positionId: id, positionType: type, holdVol: 10 });
const stop = (id) => ({ positionId: id, state: 1, isFinished: 0, stopLossPrice: 50000, vol: 10 });

test('(a) all positions have stops -> exit 0', () => {
  const b = makeBot({ positions: [pos(1), pos(2, 2)], stops: [stop(1), stop(2)] });
  const r = run(b);
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /2 open, 0 problem/);
  assert.ok(!fs.existsSync(b.marker), 'write method called');
});

test('(b) position without stop -> exit 1, NO STOP ORDER', () => {
  const b = makeBot({ positions: [pos(1), pos(2)], stops: [stop(1)] });
  const r = run(b);
  assert.strictEqual(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /NO STOP ORDER/);
  assert.match(r.stdout, /#2/);
  assert.ok(!fs.existsSync(b.marker), 'write method called');
});

test('(c) stub throws -> exit 2', () => {
  const b = makeBot({ throws: true });
  const r = run(b);
  assert.strictEqual(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /could not check/);
  assert.ok(!fs.existsSync(b.marker));
});

test('(c) hasKeys false -> exit 2, no client calls', () => {
  const b = makeBot({ hasKeys: false, positions: [pos(1)] });
  const r = run(b);
  assert.strictEqual(r.status, 2, r.stdout + r.stderr);
  assert.deepStrictEqual(b.calls(), []);
});

test('(d) no open positions -> exit 0, openTpSl not called', () => {
  const b = makeBot({ positions: [], stops: [stop(9)] });
  const r = run(b);
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  assert.ok(b.calls().includes('openPositions'));
  assert.ok(!b.calls().includes('openTpSl'));
  assert.ok(!fs.existsSync(b.marker));
});

test('(e) BOT_DIR unset -> exit 2', () => {
  const r = run(null);
  assert.strictEqual(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /BOT_DIR/);
});
