// test/tcore-deploy-test.js - T-CORE VPS safety net: deploy-tcore/watchdog.js (label, running-but-failing check, env names), units, backup script, installer wiring.
//   node test/tcore-deploy-test.js      No network, no money: throw-away state dir, fetch() is a recorder, WATCHDOG_DRY is not needed.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..'), D = path.join(ROOT, 'deploy-tcore');
const BOX = fs.mkdtempSync(path.join(os.tmpdir(), 'tcore-deploy-')), STATE = path.join(BOX, 'state');
process.env.ICORE_STATE_DIR = STATE; process.env.ICORE_KEYS = path.join(BOX, 'mexc-keys.json');
for (const k of ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID', 'WATCHDOG_LABEL', 'WATCHDOG_DRY']) delete process.env[k];
process.env.TELEGRAM_BOT_TOKEN = '123456789' + ':' + 'FAKE_TOKEN_' + 'FOR_TEST_ONLY_0123456789'; process.env.TELEGRAM_CHAT_ID = '42';   // as systemd gives it from /etc/tcore.env
const sent = [];
global.fetch = async (url, opts) => { sent.push({ url: String(url), text: JSON.parse(opts.body).text }); return { ok: true, status: 200 }; };
let pass = 0, failN = 0;
const ok = (c, w) => { if (c) pass++; else failN++; console.log(`${c ? 'PASS' : 'FAIL'}  ${w}`); };
const px = (p) => p.split(path.sep).join('/');
const read = (f) => fs.readFileSync(path.join(D, f), 'utf8');

(async () => {
  const wd = require(path.join(D, 'watchdog.js'));
  const T0 = Date.UTC(2026, 11, 1, 12, 0, 0), min = 60000;
  fs.mkdirSync(STATE, { recursive: true });
  fs.writeFileSync(path.join(STATE, 'state.json'), JSON.stringify({ lastRun: { ts: new Date(T0).toISOString() } }));
  fs.writeFileSync(path.join(STATE, 'runs.jsonl'), [1, 2, 3].map((i) => JSON.stringify({ ts: new Date(T0).toISOString(), errors: [`SOL: boom ${i}`] })).join('\n') + '\n');
  let r = await wd.check({ now: T0 + 10 * min });
  ok(!r.silent && sent.length === 0, 'reads state.json from ICORE_STATE_DIR (run 10 min ago: quiet)');
  r = await wd.failingCheck({ now: T0 + 10 * min });
  ok(r.failing && sent.length === 1 && sent[0].text === 'T-CORE WATCHDOG: bot is running but its last 3 runs had errors: SOL: boom 3', 'last 3 runs with errors: alert, default label T-CORE WATCHDOG');
  ok(sent[0].url.includes('/bot123456789:') , 'Telegram token comes from the environment (EnvironmentFile=/etc/tcore.env)');
  r = await wd.check({ now: T0 + 5 * 3600000 });
  ok(r.silent && sent.length === 2 && /no bot run recorded for 5h00m/.test(sent[1].text) && /systemctl status tcore/.test(sent[1].text), 'silence alert names tcore');
  ok(fs.existsSync(path.join(STATE, 'watchdog.json')) && fs.existsSync(path.join(STATE, 'watchdog-failing.json')), 'separate mark files for silence and failing runs');

  // units
  const svc = read('tcore.service'), wsvc = read('tcore-watchdog.service'), fsvc = read('tcore-failed.service'), bsvc = read('tcore-backup.service');
  ok(/^OnFailure=tcore-failed\.service$/m.test(svc) && /^\[Unit\][\s\S]*OnFailure=[\s\S]*\[Service\]/m.test(svc), 'tcore.service has OnFailure=tcore-failed.service in [Unit]');
  ok(/^User=tcore$/m.test(wsvc) && /ICORE_STATE_DIR=\/var\/lib\/tcore/.test(wsvc) && /ICORE_KEYS=\/var\/lib\/tcore\/mexc-keys\.json/.test(wsvc) && /EnvironmentFile=-\/etc\/tcore\.env/.test(wsvc) && /ReadWritePaths=\/var\/lib\/tcore/.test(wsvc) && /ProtectSystem=strict/.test(wsvc) && /WATCHDOG_LABEL=T-CORE WATCHDOG/.test(wsvc), 'tcore-watchdog.service: user tcore, T-CORE env names, env file, hardened');
  ok(/watchdog\.js --notify/.test(fsvc) && /EnvironmentFile=-\/etc\/tcore\.env/.test(fsvc) && /ICORE_KEYS=/.test(fsvc), 'tcore-failed.service sends the notice with the same env');
  ok(/OnUnitActiveSec=10min/.test(read('tcore-watchdog.timer')) && /03:40:00 UTC/.test(read('tcore-backup.timer')), 'timers: watchdog every 10 min, backup 03:40 UTC');
  ok(/User=/.test(bsvc) === false && /backup-state\.sh/.test(bsvc), 'backup service runs as root (it must read the state and write /var/backups)');
  const inst = read('install-tcore-live.sh'), build = fs.readFileSync(path.join(ROOT, 'build-tcore-live.sh'), 'utf8');
  for (const f of ['watchdog.js', 'backup-state.sh', 'tcore-watchdog.service', 'tcore-watchdog.timer', 'tcore-failed.service', 'tcore-backup.service', 'tcore-backup.timer'])
    ok(build.includes('deploy-tcore/' + f) && (inst.includes(f) || inst.includes('SAFETY_UNITS=') && inst.includes(f.split('.')[0])), `installer + bundle list ${f}`);
  const crlf = fs.readdirSync(D).filter((f) => /\.(sh|service|timer)$/.test(f) && read(f).includes('\r'));
  ok(crlf.length === 0, 'no CRLF in deploy-tcore scripts and units' + (crlf.length ? ': ' + crlf : ''));

  // backup script: copies state and journal, never the key file or env files
  const bash = (() => { try { cp.execFileSync('bash', ['-c', 'true']); return true; } catch { return false; } })();
  if (bash) {
    const data = path.join(BOX, 'data'), bk = path.join(BOX, 'bk');
    fs.mkdirSync(path.join(data, 'audit'), { recursive: true });
    for (const [f, c] of [['state.json', '{}'], ['journal.jsonl', 'x'], ['mexc-keys.json', 'SECRET'], ['mexc-keys.json.bak', 'SECRET'], ['.env', 'SECRET'], ['audit/compare.txt', 'x']]) fs.writeFileSync(path.join(data, f), c);
    const env = { ...process.env, TCORE_DATA: data, TCORE_BACKUP_DIR: bk };
    for (let i = 0; i < 3; i++) cp.execFileSync('bash', [px(path.join(D, 'backup-state.sh'))], { env, stdio: 'pipe' });
    const tarName = fs.readdirSync(bk).filter((f) => f.endsWith('.tar.gz'))[0];
    const list = cp.execFileSync('tar', ['--force-local', '-tzf', tarName], { cwd: bk }).toString();
    ok(/state\.json/.test(list) && /journal\.jsonl/.test(list) && /audit\/compare\.txt/.test(list) && !/mexc-keys|\.env/.test(list), 'backup holds state, journal, audit and no key or env file');
    const env2 = { ...env, KEEP: '2' }; cp.execFileSync('bash', [px(path.join(D, 'backup-state.sh'))], { env: env2, stdio: 'pipe' });
    ok(fs.readdirSync(bk).filter((f) => f.endsWith('.tar.gz')).length <= 2, 'KEEP limits the number of copies');
  } else console.log('SKIP  backup script (no bash)');

  console.log(`\n${pass} passed, ${failN} failed`);
  fs.rmSync(BOX, { recursive: true, force: true });
  process.exit(failN ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
