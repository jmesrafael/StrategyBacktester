// engine.js - steps the real bots through time. At every 4h close: the exchange plays the finished candle (stops, funding), BB-CORE's
// between-candles close watcher runs if the bot has one, the shared-sizing wallet file is exported, then each bot's own runOnce() runs.
'use strict';
const fs = require('fs'), path = require('path');
const D = require('./data.js'), X = require('./exchange.js'), SB = require('./sandbox.js'), R = require('./runtime.js');
const IV = D.IV;
const sec = (v) => (typeof v === 'number' ? v : Math.floor(Date.parse(v) / 1000));

// opt: { vps, bots, from, to, capital, balances, source, rules: 'now'|'deployed', rebalance, fee, slip, candles, specs, seed, foreign, keep, onProgress }
async function run(opt) {
  const vps = opt.vps, names = opt.bots || Object.keys(vps.bots), source = opt.source || 'binance', rules = opt.rules || 'now';
  const coins = [...new Set(names.flatMap((n) => vps.bots[n].config.coins))];
  const specs = opt.specs || D.specs();
  const data = {}, fund = {};
  for (const c of coins) {
    const B = (opt.candles && opt.candles[c]) || D.candles(c, source);
    if (!specs[c]) throw new Error(`no contract spec for ${c}: run  node bot-tester/run.js fetch`);
    data[c] = { B, at: new Map(B.map((b, i) => [b.time, i])) };
    fund[c] = D.funding(c);
  }
  const lastOpen = Math.min(...coins.map((c) => data[c].B.at(-1).time));
  const from = Math.ceil(sec(opt.from) / IV) * IV, to = Math.min(opt.to ? Math.floor(sec(opt.to) / IV) * IV : lastOpen, lastOpen);
  if (!(to > from)) throw new Error(`nothing to run: candles end ${new Date(lastOpen * 1000).toISOString().slice(0, 16)}Z`);

  const fundBy = Object.fromEntries(coins.map((c) => { const m = new Map(); for (const [t, r] of fund[c]) { const k = Math.ceil((t - 1) / IV) * IV; (m.get(k) || m.set(k, []).get(k)).push(r); } return [c, m]; }));   // rates settled in (open, close], keyed by the close
  let now = from;
  const market = {
    spec: (c) => specs[c],
    price: (c) => { const i = data[c].at.get(now); if (i != null) return data[c].B[i].open; let j = data[c].B.length - 1; while (j > 0 && data[c].B[j].time >= now) j--; return data[c].B[j].close; },
  };
  // what MEXC answers right after a close: the closed candles plus the one that has just opened
  const klines = (c, n) => {
    const B = data[c].B; let lo = 0, hi = B.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (B[m].time < now) lo = m + 1; else hi = m; }
    const out = B.slice(Math.max(0, lo - n), lo);
    if (B[lo] && B[lo].time === now) { const o = B[lo].open; out.push({ time: now, open: o, high: o, low: o, close: o, volume: 0 }); }
    return out;
  };

  const restore = R.install();
  const bots = [];
  let root = null;
  const warnings = [];
  try {
    const capital = opt.capital ?? 1000, split = vps.pool.split;
    for (const name of names) {
      const def = vps.bots[name], box = SB.build(name, def, root || undefined); root = box.root;
      const cfg = { ...def.config };
      const others = names.filter((n) => n !== name).map((n) => vps.bots[n].walletName);
      const shared = { on: others.length === Object.keys(vps.bots).length - 1, weight: split[name], others, file: path.join(root, 'wallets.json'), maxAgeMin: 300 };
      if (rules === 'now' && 'tweakFrom' in cfg && cfg.tweakFrom) cfg.tweakFrom = '2000-01-01T00:00Z';
      const dated = rules === 'deployed' ? sec(vps.deployed.sharedSizingFrom) : null;
      cfg.sharedSizing = { ...shared, on: shared.on && (dated == null || from >= dated) };
      SB.writeConfig(box, cfg);
      process.env[def.allowEnv] = '1';   // the bot's own live gate: the "exchange" here is the simulator, and the network is blocked
      const mexc = require(path.join(box.dir, 'mexc.js')), core = require(path.join(box.dir, def.core)), bot = require(path.join(box.dir, def.main)), journal = require(path.join(box.dir, 'journal.js')), live = require(path.join(box.dir, 'live.js'));
      if (rules === 'now') core.RULES_V3_FROM = 0;
      const start = (opt.balances && opt.balances[name]) ?? capital * (names.length === 1 ? 1 : split[name]);
      const account = X.createAccount({ name, cash: start, market, clock: () => R.clock.ms, fee: opt.fee ?? 0.0005, slip: opt.slip ?? 0.0002 });
      Object.assign(mexc, {
        client: account.api, hasKeys: () => true,
        serverTime: async () => ({ data: R.clock.ms, ms: 0 }),
        klines: async (coin, n = 500) => ({ data: klines(coin, n), ms: 0 }),
        account: async () => { const a = await account.api.asset(); return { data: { ...a, available: a.availableBalance }, ms: 0 }; },
        positions: async () => ({ data: await account.api.openPositions(), ms: 0 }),
        ticker: async (coin) => ({ data: await account.api.ticker(`${coin}_USDT`), ms: 0 }),
      });
      const B = { name, def, box, cfg, shared, bot, core, live, account, start, snapshot: { mode: 'live', equity: start, ts_ms: from * 1000 }, watch: /opt\.watch/.test(fs.readFileSync(path.join(box.dir, def.main), 'utf8')) };
      journal.appendSnapshot = (i) => { B.snapshot = { mode: i.mode, equity: i.equity, ts_ms: R.clock.ms }; };   // the VPS appends it to journal/snapshots.jsonl; wallets-export.js reads the newest line
      const seed = opt.seed && opt.seed[name];
      if (seed) seedState(B, seed, market);
      // positions in this account that its bot did not open (a manual trade): the bot's reconcile() sees them and blocks new entries on that coin
      for (const f of (opt.foreign || []).filter((x) => x.bot === name)) { const { fee } = account.openDirect({ symbol: `${f.coin}_USDT`, dir: f.dir, vol: f.vol, px: f.entry, leverage: 5, stop: f.stop }); account.cash += fee; }
      bots.push(B);
    }
    if (names.length < Object.keys(vps.bots).length) warnings.push('not all three bots selected: shared sizing is off, each bot sizes from its own wallet');

    const equity = [];
    for (now = from; now <= to; now += IV) {
      // 1) the candle that just finished plays out on the exchange
      if (now > from) {
        for (const b of bots) {
          const closed = [];
          for (const c of coins) { const i = data[c].at.get(now - IV); if (i != null) { R.clock.ms = (now - IV / 2) * 1000; closed.push(...b.account.advance(c, data[c].B[i], fundBy[c].get(now) || [])); } }
          if (b.watch && closed.length) await watch(b, closed, now);
        }
      }
      // 2) quarterly rebalance of the cash between the three sub-accounts (the owner does this by hand on the VPS)
      const d = new Date(now * 1000);
      if (opt.rebalance !== false && names.length > 1 && now > from && d.getUTCDate() === 1 && d.getUTCHours() === 0 && vps.pool.rebalanceMonths.includes(d.getUTCMonth() + 1)) {
        const total = bots.reduce((s, b) => s + b.account.equity(), 0), w = bots.reduce((s, b) => s + vps.pool.split[b.name], 0);
        for (const b of bots) { b.account.cash += (total * vps.pool.split[b.name]) / w - b.account.equity(); b.snapshot = { ...b.snapshot, equity: b.account.equity() }; }
      }
      // 3) wallets-export.js: the newest reading of each wallet (from its previous run)
      fs.writeFileSync(path.join(root, 'wallets.json'), JSON.stringify({ generated_ms: now * 1000, wallets: Object.fromEntries(bots.map((b) => [b.def.walletName, { ok: true, ...b.snapshot }])) }));
      equity.push({ t: now, ...Object.fromEntries(bots.map((b) => [b.name, b.account.equity()])) });
      // 4) every bot wakes just after the close
      for (const b of bots) {
        if (rules === 'deployed' && !b.cfg.sharedSizing.on && b.shared.on && now >= sec(vps.deployed.sharedSizingFrom)) { b.cfg.sharedSizing = b.shared; SB.writeConfig(b.box, b.cfg); }
        R.clock.ms = (now + b.cfg.wakeDelaySec) * 1000;
        await b.bot.runOnce();
      }
      if (opt.onProgress && ((now - from) / IV) % 180 === 0) opt.onProgress((now - from) / (to - from));
    }
    return collect({ bots, equity, from, to, source, rules, warnings, root, opt });
  } finally {
    restore();
    for (const b of bots) for (const k of Object.keys(require.cache)) if (k.startsWith(b.box.dir)) delete require.cache[k];
    if (root && !opt.keep) { try { fs.rmSync(root, { recursive: true, force: true }); } catch {} }
  }
}
const stateFile = (b) => path.join(b.box.dir, 'state', 'state.json');
const readState = (b) => { try { return JSON.parse(fs.readFileSync(stateFile(b), 'utf8')); } catch { return { coins: {} }; } };

// napWork() of the bot: a position the exchange closed is booked within a minute, not at the next candle close
async function watch(b, closed, now) {
  const state = readState(b), hooks = b.bot.makeHooks();
  const exec = (b.exec = b.exec || b.live.createLiveExecutor({ api: b.account.api, cfg: b.bot.CFG, log: () => {} }));
  R.clock.ms = (now - IV / 2) * 1000;
  for (const p of closed) {
    const coin = X.coinOf(p.symbol), st = state.coins[coin];
    if (!st || !st.pos || String(st.pos.positionId) !== String(p.positionId)) continue;
    const ev = await b.bot.processCoin(coin, [], st, exec, { acct: state, now: R.clock.ms / 1000, watch: true, hooks, save: () => {} });
    for (const msg of ev) fs.appendFileSync(path.join(b.box.dir, 'state', 'events.jsonl'), JSON.stringify({ ts: new Date().toISOString(), type: msg.startsWith('EXIT') ? 'exit' : msg.startsWith('ERROR') ? 'error' : 'info', coin, msg }) + '\n');
  }
  fs.writeFileSync(stateFile(b), JSON.stringify(state));
}

// positions that were already open at the start (verify): put on the exchange and into the bot's state; the bot then catches up by itself
function seedState(b, list, market) {
  const state = { mode: 'live', startedAt: new Date().toISOString(), coins: {} };
  for (const s of list) {
    const spec = market.spec(s.coin), qty = s.vol * +spec.contractSize;
    const { p, fee } = b.account.openDirect({ symbol: `${s.coin}_USDT`, dir: s.dir, vol: s.vol, px: s.entry, leverage: 5, stop: s.stop });
    b.account.cash += fee; p.createTime = s.t0 * 1000;
    state.coins[s.coin] = { lastTime: s.sigTime, realizedR: 0, n: 0, trades: [], pos: { coin: s.coin, dir: s.dir, entry: s.entry, stop: s.stop, stop0: s.stop, ext: s.entry, tp: null, vol: s.vol, qty, positionId: p.positionId, riskUsd: qty * Math.abs(s.entry - s.stop), dist: Math.abs(s.entry - s.stop) / s.entry, t0: s.t0, sigTime: s.sigTime, openedAt: s.t0 * 1000, live: true, seeded: true } };
  }
  fs.mkdirSync(path.dirname(stateFile(b)), { recursive: true });
  fs.writeFileSync(stateFile(b), JSON.stringify(state));
}

function collect({ bots, equity, from, to, source, rules, warnings, root }) {
  const out = { from, to, source, rules, warnings, equity, bots: {}, sandbox: root };
  for (const b of bots) {
    const state = readState(b), trades = [], open = [];
    for (const [coin, c] of Object.entries(state.coins || {})) {
      for (const t of c.trades || []) trades.push({ bot: b.name, coin, dir: t.dir, sigTime: t.t - IV, t: t.t, tExit: t.tExit, entry: t.entry, exit: t.exit, why: t.why, R: t.R, usd: t.usd, vol: t.vol, riskUsd: t.riskUsd, fees: t.fees, funding: t.funding });
      if (c.pos) open.push({ bot: b.name, coin, dir: c.pos.dir, sigTime: c.pos.sigTime, t: c.pos.t0, entry: c.pos.entry, stop: c.pos.stop, vol: c.pos.vol, riskUsd: c.pos.riskUsd });
    }
    trades.sort((x, y) => x.tExit - y.tExit || x.t - y.t);
    let events = [];
    try { events = fs.readFileSync(path.join(b.box.dir, 'state', 'events.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch {}
    out.bots[b.name] = { label: b.def.label, commit: b.box.git.commit, dirty: b.box.git.dirty, codeHash: b.box.hash, coins: b.cfg.coins, start: b.start, end: b.account.equity(), fees: b.account.fees, funding: b.account.funding, trades, open, events };
  }
  return out;
}

module.exports = { run, sec };
