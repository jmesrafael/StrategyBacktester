// sandbox.js - builds each bot in a temporary folder from its REAL source files (byte for byte), the way the VPS is built.
// Only *.js files are copied: no key file, no .env, no state, no journal. T-CORE goes through its own live patch, as in build-tcore-live.sh.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), crypto = require('crypto');
const HERE = path.join(__dirname, '..');

const repoDir = (def) => path.resolve(HERE, def.repo);
function gitHead(dir) {
  try { const run = (a) => cp.execFileSync('git', a, { cwd: dir, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); return { commit: run(['rev-parse', '--short', 'HEAD']), dirty: run(['status', '--porcelain', '--', '*.js']).length > 0 }; }
  catch { return { commit: 'unknown', dirty: null }; }
}

function build(name, def, root = fs.mkdtempSync(path.join(os.tmpdir(), 'bot-tester-'))) {
  const src = repoDir(def), dir = path.join(root, name);
  if (!fs.existsSync(path.join(src, def.main))) throw new Error(`${name}: bot source not found at ${src}`);
  fs.mkdirSync(dir, { recursive: true });
  const hash = crypto.createHash('sha256');
  for (const f of fs.readdirSync(src).filter((x) => x.endsWith('.js')).sort()) {
    fs.copyFileSync(path.join(src, f), path.join(dir, f));
    hash.update(f).update(fs.readFileSync(path.join(src, f), 'utf8').replace(/\r\n/g, '\n'));
  }
  if (def.livePatch) cp.execFileSync(process.execPath, [path.join(src, def.livePatch), dir], { stdio: ['ignore', 'ignore', 'pipe'] });
  const git = gitHead(src);
  fs.writeFileSync(path.join(dir, 'BUILD_INFO.json'), JSON.stringify(git));
  return { name, dir, root, source: src, git, hash: hash.digest('hex').slice(0, 12) };
}

const writeConfig = (box, cfg) => fs.writeFileSync(path.join(box.dir, 'bot-config.json'), JSON.stringify(cfg, null, 2) + '\n');

module.exports = { build, writeConfig, repoDir };
