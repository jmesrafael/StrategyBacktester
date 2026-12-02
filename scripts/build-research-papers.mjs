// Feeds every research study into the bot dashboard's "Research papers" page (signed-in only: the page and files are served by /api/command?mode=papers
// behind the dashboard cookie; nothing here is public).
//   node scripts/build-research-papers.mjs      then:  (cd ../ledger && node scripts/sync-papers.mjs)
// Reads research/TESTED-STRATEGIES.md + each research/<folder>/, and adds one paper per study folder to ledger/lib/papers/sources.json, marked "auto": true.
// Hand-written entries are never touched, and a folder already covered by one is skipped. Re-running replaces only the auto entries.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RESEARCH = path.join(ROOT, 'research');
const SOURCES = path.resolve(ROOT, '..', 'ledger', 'lib', 'papers', 'sources.json');
const SKIP = /^(node_modules|data|cache|trades|candles)$/i;
const MAX = 1_500_000;

function parseRegistry() {
  const rows = []; let section = '';
  for (const l of fs.readFileSync(path.join(RESEARCH, 'TESTED-STRATEGIES.md'), 'utf8').replace(/\r\n/g, '\n').split('\n')) {
    if (/^##\s/.test(l)) { section = l; continue; }
    if (!/^\|/.test(l) || /^\|[\s:|-]+\|\s*$/.test(l)) continue;
    const c = l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((x) => x.trim().replace(/\*\*/g, ''));
    if (/^## Running/.test(section) && c[0] !== 'Strategy') rows.push({ date: '', idea: c[0], verdict: c[3] || '', numbers: c[1] || '', evidence: c[4] || '' });
    else if (/^## Tested/.test(section) && /^\d{4}-\d\d-\d\d$/.test(c[0])) rows.push({ date: c[0], idea: c[1], verdict: c[2] || '', numbers: c.length >= 6 ? c[3] : c.slice(3, -1).join(' | '), evidence: c[c.length >= 6 ? 4 : c.length - 1] || '' });
  }
  return rows;
}
const verdictOf = (v) => { const u = v.toUpperCase(); return /^LIVE/.test(u) ? 'ADOPTED' : /^PAPER/.test(u) ? 'RUNNING' : /^(LEAD|UNPROVEN)/.test(u) ? 'LEAD' : /REJECT|^NO COIN CHANGE|NOT WORTH|^NOT CLEARLY/.test(u) ? 'REJECTED' : 'INFO'; };
const botsOf = (t) => {
  const b = new Set(); const s = t.toUpperCase();
  if (/BB-?CORE|BBCORE|BOLLINGER/.test(s)) b.add('bbcore'); if (/I-?CORE|ICHIMOKU/.test(s)) b.add('icore'); if (/T-?CORE|BB-TRAIL|TRAIL/.test(s)) b.add('tcore');
  if (/\b1H\b|BB1H|BB-CORE 1H/.test(s)) b.add('bb1h'); if (/WIDE/.test(s)) b.add('bbw'); if (/ICHI-?X4/.test(s)) b.add('ichix'); if (/TRI-?CORE/.test(s)) ['bbcore', 'icore', 'tcore'].forEach((x) => b.add(x));
  return b.size ? [...b] : ['bbcore', 'icore', 'tcore'];
};
const walk = (d, base = d, acc = []) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (SKIP.test(e.name) || e.name.startsWith('.')) continue; const p = path.join(d, e.name); if (e.isDirectory()) walk(p, base, acc); else if (/\.md$/i.test(e.name)) acc.push(path.relative(base, p).replace(/\\/g, '/')); } return acc; };
const ORDER = [/^report\.md$/i, /^report-/i, /^results?\.md$/i, /^results-/i, /^readme/i, /^scorecard/i, /^lead/i, /^note/i];
function mainOf(base, files) {
  const ok = files.filter((f) => fs.statSync(path.join(base, f)).size <= MAX);
  for (const re of ORDER) { const f = ok.filter((x) => re.test(path.basename(x))).sort((a, b) => a.split('/').length - b.split('/').length || a.length - b.length)[0]; if (f) return f; }
  return ok[0];
}
const clean = (s) => String(s).replace(/`/g, '').replace(/\s+/g, ' ').trim();
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s);

const reg = parseRegistry();
const j = JSON.parse(fs.readFileSync(SOURCES, 'utf8'));
const manual = j.papers.filter((p) => !p.auto);
const covered = (f) => manual.some((p) => (p.src || '').includes(`/research/${f}/`));
const auto = []; let skipped = 0;
for (const f of fs.readdirSync(RESEARCH, { withFileTypes: true }).filter((d) => d.isDirectory() && !SKIP.test(d.name)).map((d) => d.name).sort()) {
  const base = path.join(RESEARCH, f); const files = walk(base); if (!files.length) continue;
  if (covered(f)) { skipped++; continue; }
  const main = mainOf(base, files); if (!main) continue;
  const mine = reg.filter((r) => new RegExp(`(^|[^A-Za-z0-9_-])${f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/`).test(r.evidence)).sort((a, b) => b.date.localeCompare(a.date));
  const top = mine[0]; const md = fs.readFileSync(path.join(base, main), 'utf8');
  const h1 = (/^#{1,2}\s+(.+)$/m.exec(md) || [])[1];
  const para = md.replace(/\r\n/g, '\n').split('\n').filter((l) => l.trim() && !/^(#|\||```|---|>|\s*[-*]\s)/.test(l.trim())).slice(0, 3).join(' ');
  const date = (top && top.date) || new Date(fs.statSync(path.join(base, main)).mtimeMs).toISOString().slice(0, 10);
  const title = top ? cut(clean(top.idea), 110) : cut(clean(h1 || f), 110);
  const summary = top ? cut(clean(`${top.verdict}. ${top.numbers}`), 420) : cut(clean(para || h1 || f), 420);
  const id = `auto-${f}`.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 60);
  auto.push({ id, title, date, bots: botsOf(`${title} ${summary} ${f}`), kind: /pdf/i.test(main) ? 'pdf' : 'study', verdict: top ? verdictOf(top.verdict) : 'INFO', summary, src: `StrategyBacktester/research/${f}/${main}`, auto: true });
}
j.papers = [...manual, ...auto];
fs.writeFileSync(SOURCES, JSON.stringify(j, null, 2) + '\n');
console.log(`manual ${manual.length} kept | auto ${auto.length} written | ${skipped} folders already covered by a manual paper`);
