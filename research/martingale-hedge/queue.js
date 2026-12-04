// queue.js: run grid.js jobs (coin period) 3 at a time, each one only after its coin's 5m download is done.
'use strict';
const fs = require('fs'), { spawn } = require('child_process');
const jobs = process.argv.slice(2).map((s) => s.split(':')); // COIN:period
let running = 0;
const ready = (c) => fs.existsSync('fetch5m.log') && fs.readFileSync('fetch5m.log', 'utf8').split('\n').some((l) => l.startsWith(c + ' '));
function tick() {
  while (running < 3) {
    const k = jobs.findIndex(([c]) => ready(c)); if (k < 0) break;
    const [c, p] = jobs.splice(k, 1)[0]; running++;
    const ch = spawn(process.execPath, ['--max-old-space-size=3000', 'grid.js', c, p], { stdio: ['ignore', 'pipe', 'pipe'] });
    ch.stdout.on('data', (d) => process.stdout.write(d)); ch.stderr.on('data', (d) => process.stdout.write('ERR ' + c + ' ' + d));
    ch.on('exit', (code) => { running--; if (code) console.log('FAILED', c, p, code); if (!jobs.length && !running) { console.log('ALL DONE'); process.exit(0); } tick(); });
  }
  if (jobs.length) setTimeout(tick, 15000);
}
tick();
