'use strict';
// drift-check: READ-ONLY. Compares the code deployed on the VPS with the repo, by SHA-256.
//   On the PC (repo side):   node drift-check.js make <repoBotDir> <manifest.json>
//   On the VPS (as guard or the bot user, read access to the folder):
//                            node drift-check.js check <deployedDir> <manifest.json> [name]
// Compares every *.js file plus package.json. bot-config.json is compared too but reported as "config differs" (it may differ on purpose, e.g. risk steps).
// Never reads .env, key files, state/ or journal/. Exit 0 = same, 1 = code differs, 2 = bad input.
// Alert (optional env): GUARD_TG_TOKEN, GUARD_TG_CHAT.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SKIP_DIRS = new Set(['node_modules', 'state', 'journal', 'data', 'test', 'archive-done', '.git', 'dashboard', 'design', 'sidecar', 'backups']);
const wanted = (rel) => /\.js$/.test(rel) || rel === 'package.json' || rel === 'bot-config.json';
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

// Normalise line endings first: a repo checked out on Windows must hash the same as the Linux copy.
const shaText = (f) => crypto.createHash('sha256').update(fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n')).digest('hex');

function walk(dir, base = dir, out = {}) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name), rel = path.relative(base, full).split(path.sep).join('/');
    if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(full, base, out); }
    else if (e.isFile() && wanted(rel)) out[rel] = shaText(full);
  }
  return out;
}

function compare(expected, actual) {
  const changed = [], missing = [], extra = [], config = [];
  for (const [f, h] of Object.entries(expected)) {
    if (!(f in actual)) missing.push(f);
    else if (actual[f] !== h) (f === 'bot-config.json' ? config : changed).push(f);
  }
  for (const f of Object.keys(actual)) if (!(f in expected) && f !== 'bot-config.json') extra.push(f);
  return { changed, missing, extra, config };
}

async function tg(text) {
  const { GUARD_TG_TOKEN: t, GUARD_TG_CHAT: c } = process.env;
  if (!t || !c) return;
  try { await fetch(`https://api.telegram.org/bot${t}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: c, text }), signal: AbortSignal.timeout(10000) }); } catch {}
}

async function main() {
  const [cmd, dir, manifestPath, name = path.basename(process.argv[3] || '?')] = process.argv.slice(2);
  try {
    if (cmd === 'make') { fs.writeFileSync(manifestPath, JSON.stringify({ made: new Date().toISOString(), files: walk(dir) }, null, 2) + '\n'); console.log(`manifest written: ${Object.keys(walk(dir)).length} files`); return; }
    if (cmd !== 'check') throw new Error('usage: make <repoDir> <manifest> | check <deployedDir> <manifest> [name]');
    const r = compare(JSON.parse(fs.readFileSync(manifestPath, 'utf8')).files, walk(dir));
    console.log(`${name}: ${r.changed.length} changed, ${r.missing.length} missing, ${r.extra.length} extra, config ${r.config.length ? 'differs' : 'same'}`);
    for (const k of ['changed', 'missing', 'extra']) r[k].forEach((f) => console.log(`  ${k}: ${f}`));
    if (r.changed.length || r.missing.length) { await tg(`🧬 DRIFT ${name}: changed ${r.changed.join(',') || '-'}; missing ${r.missing.join(',') || '-'}`); process.exit(1); }
  } catch (e) { console.error(e.message); process.exit(2); }
}

module.exports = { walk, compare };
if (require.main === module) main();
