// runtime.js - the world a bot thinks it lives in: a virtual clock, instant sleeps, no network, no secrets. install() returns a restore function.
'use strict';
const fs = require('fs'), net = require('net');

const clock = { ms: Date.now() };
const SECRET_ENV = /^(TELEGRAM_|DASHBOARD_|MEXC_|LUCIDIO_|ICORE_|LEDGER_|SUPABASE_)/;

function install() {
  const saved = { Date: global.Date, setTimeout: global.setTimeout, fetch: global.fetch, connect: net.Socket.prototype.connect, fsync: fs.fsyncSync, rename: fs.renameSync, log: console.log, env: { ...process.env } };
  const RealDate = saved.Date;
  global.Date = class extends RealDate {
    constructor(...a) { if (a.length) super(...a); else super(clock.ms); }
    static now() { return clock.ms; }
  };
  global.setTimeout = (fn, ms = 0, ...args) => setImmediate(() => { clock.ms += ms; fn(...args); });   // a sleep takes virtual time only
  const blocked = () => { throw new Error('bot-tester: network access is blocked'); };
  global.fetch = async () => blocked();
  net.Socket.prototype.connect = blocked;
  fs.fsyncSync = () => {};
  fs.renameSync = (a, b) => { for (let k = 0; ; k++) { try { return saved.rename(a, b); } catch (e) { if (k > 50 || !['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) throw e; } } };   // Windows: a scanner can hold the file for a moment
  console.log = () => {};   // the bots write their own bot.log inside the sandbox
  for (const k of Object.keys(process.env)) if (SECRET_ENV.test(k)) delete process.env[k];
  return () => {
    global.Date = saved.Date; global.setTimeout = saved.setTimeout; global.fetch = saved.fetch; net.Socket.prototype.connect = saved.connect;
    fs.fsyncSync = saved.fsync; fs.renameSync = saved.rename; console.log = saved.log;
    for (const k of Object.keys(process.env)) if (!(k in saved.env)) delete process.env[k];
    Object.assign(process.env, saved.env);
  };
}

module.exports = { clock, install };
