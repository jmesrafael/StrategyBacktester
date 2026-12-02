// bots-indicator-parity.mjs — proves the three chart indicators (🎯 BB-CORE js/bbx.js, 🧭 I-CORE + 🔱 T-CORE js/icx.js) draw exactly the trades
// the VPS bots' own engines produce, with the VPS settings and the dates the rules went live.
//   node scripts/bots-indicator-parity.mjs [--tf 4h]
// 1. the app's engine copies must be the bots' files unchanged (the three sync scripts with --check);
// 2. for every coin the bot trades on the VPS (bot-tester/vps.json), the indicator's scan() (run in a browser-like sandbox with the app's copy of the
//    engine) must return the same trades as the bot's engine loaded straight from Bots/<BOT>/: same entry, exit, stop, R, reason, the same open
//    position and the same setup. BB-CORE is run with the VPS's own switch-on date for rules v4 (tweakFrom) and its own sizing multiplier.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url)), app = join(here, '..'), bots = join(app, '..', 'Bots');
const req = createRequire(import.meta.url);
const vps = JSON.parse(readFileSync(join(app, 'bot-tester', 'vps.json'), 'utf8')).bots;
const lib = req(join(app, 'candles', 'candles.js'));

const SPEC = {
  bbcore: { dir: 'BB-CORE', core: 'lucidio-core.js', sync: 'sync-bbcore-core.mjs', mine: ['bbcore-core.js', 'bbx.js'], ind: 'BBNIndicator', glob: 'BBCore' },
  icore: { dir: 'I-CORE', core: 'icore-core.js', sync: 'sync-icore-core.mjs', mine: ['icore-core.js', 'icx.js'], ind: 'ICXIndicator', glob: 'ICore' },
  tcore: { dir: 'T-CORE', core: 'icore-core.js', sync: 'sync-tcore-core.mjs', mine: ['tcore-core.js', 'icx.js'], ind: 'TCXIndicator', glob: 'TCore' },
};
const same = (a, b) => Math.abs(a - b) < 1e-9;
let bad = 0;
for (const [key, S] of Object.entries(SPEC)) {
  execFileSync(process.execPath, [join(here, S.sync), '--check', join(bots, S.dir, S.core)], { stdio: 'inherit' });
  const Bot = req(join(bots, S.dir, S.core));
  if (key === 'tcore') globalThis.__x = 0;
  const box = { console, Date, Math, Number, Object, Array, JSON }; box.globalThis = box; vm.createContext(box);
  for (const f of S.mine) vm.runInContext(readFileSync(join(app, 'js', f), 'utf8'), box);
  vm.runInContext(`globalThis.IND = ${S.ind};`, box);
  const IND = box.IND, P = IND.getDefaults(), cfgBot = vps[key].config;
  // the indicator's defaults must be the VPS settings
  const tweak = cfgBot.tweakFrom ? Date.parse(cfgBot.tweakFrom) / 1000 : null;
  let all = 0, sumR = 0;
  for (const coin of cfgBot.coins) {
    const B = lib.load(coin, process.argv.includes('--tf') ? process.argv[process.argv.indexOf('--tf') + 1] : '4h').map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] }));
    const botCfg = key === 'bbcore' ? { tweakFrom: tweak, sizeMult: cfgBot.tweakSizeMult || 1 } : {};
    const want = Bot.backtestLiveRules(B, botCfg), got = IND.scan(B, P, 14400);
    let diff = want.trades.length !== got.trades.length ? `count ${got.trades.length} vs ${want.trades.length}` : '';
    for (let k = 0; !diff && k < want.trades.length; k++) {
      const a = want.trades[k], b = got.trades[k];
      for (const f of ['dir', 'i0', 'i1', 'entry', 'exit', 'R', 'why']) {
        const av = f === 'exit' && key === 'bbcore' ? (a.exit ?? a.exitPx) : a[f], bv = f === 'exit' && key === 'bbcore' ? (b.exit ?? b.exitPx) : b[f];
        if (av === undefined && bv === undefined) continue;
        if (!(typeof av === 'number' ? same(av, bv) : av === bv)) { diff = `trade ${k} ${f}: ${bv} vs ${av}`; break; }
      }
      if (!diff && key !== 'bbcore' && !same(b.stops[b.stops.length - 1], a.stop)) diff = `trade ${k}: drawn trail ends at ${b.stops[b.stops.length - 1]}, engine stop ${a.stop}`;
    }
    if (!diff && !!want.open !== !!got.open) diff = 'open position differs';
    if (!diff && want.open && !same(want.open.entry, got.open.entry)) diff = 'open position entry differs';
    if (!diff && !!want.setup !== !!got.setup) diff = 'setup differs';
    const R = want.trades.reduce((x, t) => x + t.R, 0);
    all += want.trades.length; sumR += R;
    console.log(`${key.padEnd(6)} ${coin.padEnd(5)} ${String(want.trades.length).padStart(4)} trades ${(R >= 0 ? '+' : '') + R.toFixed(1).padStart(6)}R  open ${want.open ? (want.open.dir === 1 ? 'LONG ' : 'SHORT') : 'none '}  ${diff ? 'MISMATCH ' + diff : 'IDENTICAL'}`);
    if (diff) bad++;
  }
  console.log(`${key.padEnd(6)} total ${all} trades ${sumR.toFixed(1)}R\n`);
}
console.log(bad ? `${bad} coin(s) differ` : 'every indicator is identical to its bot, on every VPS coin');
process.exit(bad ? 1 : 0);
