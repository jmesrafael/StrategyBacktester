'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const SH = path.join(__dirname, '..', 'vps-guard.sh');
function findBash() {
  const exts = process.platform === 'win32' ? ['.exe', ''] : [''];
  for (const d of (process.env.PATH || '').split(path.delimiter)) for (const x of exts) {
    const p = path.join(d, 'bash' + x);
    try { if (fs.statSync(p).isFile()) return p; } catch {}
  }
  return 'bash';
}
const BASH = findBash();
const probe = spawnSync(BASH, ['-c', 'echo ok; command -v awk diff sed tr cut >/dev/null && echo tools'], { encoding: 'utf8' });
const HAVE_BASH = !probe.error && probe.status === 0 && /ok/.test(probe.stdout) && /tools/.test(probe.stdout);
const SKIP = HAVE_BASH ? false : 'bash (with awk/diff/sed) is unavailable; vps-guard.sh tests skipped';

const posix = (p) => {
  const r = spawnSync('cygpath', ['-u', p], { encoding: 'utf8' });
  return !r.error && r.status === 0 ? r.stdout.trim() : p.replace(/\\/g, '/');
};

// Fake environment: stub systemctl/df/hostname/curl on a PATH dir; control files live in the same dir.
function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vpsg-'));
  const bin = path.join(dir, 'bin');
  fs.mkdirSync(bin);
  const w = (n, body) => fs.writeFileSync(path.join(bin, n), '#!/usr/bin/env bash\n' + body + '\n', { mode: 0o755 });
  const D = posix(dir);
  w('systemctl', `
d="${D}"
case "$1" in
  cat) grep -qx "$2" "$d/installed" ;;
  is-active) if grep -qx "$2" "$d/inactive" 2>/dev/null; then echo inactive; exit 3; else echo active; fi ;;
  show) cat "$d/ts_$2" 2>/dev/null || echo "T0" ;;
esac`);
  w('df', `printf 'Use%%\\n %s%%\\n' "$(cat "${D}/diskpct")"`);
  w('hostname', 'echo testhost');
  w('curl', `echo "$*" >> "${D}/curl.log"`);
  const set = (n, v) => fs.writeFileSync(path.join(dir, n), v);
  set('installed', 'svca\nsvcb\n'); set('inactive', ''); set('diskpct', '10');
  set('meminfo', 'MemTotal: 8000000 kB\nMemAvailable: 4194304 kB\n');
  const logPath = path.join(dir, 'curl.log');
  return {
    dir, set,
    curls: () => (fs.existsSync(logPath) ? fs.readFileSync(logPath, 'utf8').split('\n').filter(Boolean) : []),
    run(env = {}) {
      const e = {
        PATH: `${D}/bin:${process.env.PATH ? posix_path(process.env.PATH) : '/usr/bin:/bin'}`,
        GUARD_SERVICES: 'svca svcb svcmissing', GUARD_STATE: `${D}/state`, GUARD_MEMINFO: `${D}/meminfo`,
        GUARD_HEARTBEAT_URL: 'http://hb.test/ping', SystemRoot: process.env.SystemRoot || '', ...env,
      };
      return spawnSync(BASH, [posix(SH)], { env: e, encoding: 'utf8', timeout: 20000 });
    },
  };
}
// Windows PATH entries must be converted so the stubs dir comes first and system tools remain reachable
function posix_path(p) {
  if (process.platform !== 'win32') return p;
  const r = spawnSync('cygpath', ['-up', p], { encoding: 'utf8' });
  return !r.error && r.status === 0 ? r.stdout.trim() : '/usr/bin:/bin';
}

test('healthy -> exit 0, empty stdout, heartbeat without /fail', { skip: SKIP }, () => {
  const s = setup();
  const r = s.run();
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  assert.strictEqual(r.stdout, '');
  const c = s.curls();
  assert.strictEqual(c.length, 1);
  assert.match(c[0], /http:\/\/hb\.test\/ping$/);
});

test('service not active -> exit 1, names it, /fail ping', { skip: SKIP }, () => {
  const s = setup(); s.set('inactive', 'svcb\n');
  const r = s.run();
  assert.strictEqual(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /service svcb is not active/);
  assert.ok(!/svca/.test(r.stdout));
  const c = s.curls();
  assert.strictEqual(c.length, 1);
  assert.match(c[0], /http:\/\/hb\.test\/ping\/fail$/);
});

test('disk over limit -> exit 1', { skip: SKIP }, () => {
  const s = setup(); s.set('diskpct', '55');
  const r = s.run({ GUARD_DISK_MAX: '50' });
  assert.strictEqual(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /disk \/ is 55% full \(limit 50%\)/);
});

test('low memory (GUARD_MEMINFO) -> exit 1', { skip: SKIP }, () => {
  const s = setup(); s.set('meminfo', 'MemAvailable: 102400 kB\n');
  const r = s.run();
  assert.strictEqual(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /only 100 MB memory available/);
});

test('restart between two runs -> exit 1 mentioning restarted', { skip: SKIP }, () => {
  const s = setup();
  s.set('ts_svca', 'Mon 10:00'); s.set('ts_svcb', 'Mon 10:00');
  assert.strictEqual(s.run().status, 0);
  s.set('ts_svca', 'Mon 10:05');
  const r = s.run();
  assert.strictEqual(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /restarted since last check: svca/);
  assert.ok(!/svcb/.test(r.stdout));
  // a third run with no change is healthy again
  assert.strictEqual(s.run().status, 0);
});

test('service not installed is skipped (not reported inactive)', { skip: SKIP }, () => {
  const s = setup(); s.set('inactive', 'svcmissing\n');
  const r = s.run();
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  assert.strictEqual(r.stdout, '');
});

test('no heartbeat URL -> no curl call', { skip: SKIP }, () => {
  const s = setup();
  const r = s.run({ GUARD_HEARTBEAT_URL: '' });
  assert.strictEqual(r.status, 0);
  assert.deepStrictEqual(s.curls(), []);
});

if (!HAVE_BASH) test('bash availability', (t) => t.skip(SKIP));
