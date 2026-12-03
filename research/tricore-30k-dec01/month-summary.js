// "Which month is best to put money in?" summary under the Every-month heatmap.
// Used by report.js and by patch-html.js (patches the built HTML when report.js cannot be re-run).
// Input: the heatmap table as { rows: [[year, Jan..Dec, yearTotal], ...] } with cells like '+73%', '−11%', '-'.
// Output: a strip of 12 month tiles (best first) with an "All months" line, then a light bar graph of the average
// result per calendar month, then the bullets and "Read with care".
// Its CSS is monthSummaryCss (report.js puts it in <head>; patch-html.js inserts it between the /*ms*/ markers).
'use strict';
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const pv = (c) => parseFloat(String(c).replace('−', '-').replace(/[+%,]/g, ''));
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
const med = (a) => { const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const p0 = (v) => { const r = Math.round(v); return (r >= 0 ? '+' : '−') + Math.abs(r).toLocaleString('en-US') + '%'; };
const ud = (v) => (Math.round(v) > 0 ? 'up' : Math.round(v) < 0 ? 'down' : '');
const val = (v) => `<b class="${ud(v)}">${p0(v)}</b>`;
const verdict = (m) => (m.rate >= 0.7 ? 'Strongest' : m.rate <= 0.4 ? 'Weakest' : 'Mixed');
const VK = { Strongest: 's', Mixed: 'm', Weakest: 'w' };

const monthSummaryCss = `/*ms*/
.ms-tiles{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px}
.ms-t{background:#0b1224;border:1px solid var(--line);border-left:3px solid var(--muted);border-radius:10px;padding:8px 10px;min-width:0;font-size:11.5px;line-height:1.4;color:var(--muted);font-variant-numeric:tabular-nums}
.ms-t.s{border-left-color:#3fce7c}.ms-t.w{border-left-color:#f47272}
.ms-th{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:0 6px}.ms-th b{font-size:14px;color:var(--text)}
.ms-vd{font-size:10.5px;font-weight:600;letter-spacing:.02em;text-transform:uppercase}.s .ms-vd,.ms-g.s{color:#3fce7c}.w .ms-vd,.ms-g.w{color:#f47272}
.ms-big{font-size:21px;font-weight:700;line-height:1.15;margin-top:4px}
.ms-pips{display:flex;flex-wrap:wrap;align-items:center;gap:2px 6px;margin:5px 0 3px}.ms-dots{display:inline-flex;gap:2px}
.ms-dots i{width:6px;height:6px;border-radius:50%;border:1px solid #6b7aa6}.ms-dots i.y{background:#3fce7c;border-color:#3fce7c}
.ms-t b{font-weight:600}.ms-t .ms-big{font-weight:700}.ms-rg{white-space:nowrap}
.ms-tot{display:flex;flex-wrap:wrap;gap:4px 18px;margin-top:12px;padding-top:10px;border-top:1px solid var(--line);font-size:12.5px;color:var(--muted);font-variant-numeric:tabular-nums}.ms-tot>b{color:var(--text)}.ms-tot span b{color:var(--text)}.ms-tot span b.up{color:#3fce7c}.ms-tot span b.down{color:#f47272}
.ms-bars{background:#0b1224;border:1px solid var(--line);color:var(--muted);border-radius:12px;padding:14px 16px 16px;margin:12px 0}
.ms-bars h4{margin:0 0 6px;font-size:15px;color:var(--text)}.ms-bars p{margin:0 0 8px;font-size:13px;line-height:1.5;color:var(--muted)}
.ms-box{border:1px solid var(--line);border-radius:10px;padding:10px 8px 6px;overflow-x:auto}.ms-box svg{display:block;width:100%;min-width:520px}
.ms-box text{font-family:inherit;font-size:9.5px;fill:var(--muted)}.ms-box text.v{font-size:9px;fill:var(--text)}.ms-box text.m{font-size:10px;font-weight:700;fill:var(--text)}
@media(max-width:760px){.ms-tiles{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media(max-width:520px){.ms-tiles{grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}.ms-t{padding:7px 7px 7px 8px}.ms-big{font-size:18px}}
/*/ms*/`;

function monthSummaryHtml(rows) {
  const all = [];
  const M = MON.map((name, i) => {
    const v = rows.map((r) => r[i + 1]).filter((c) => c !== '-').map(pv); all.push(...v);
    const up = v.filter((x) => x > 0).length;
    return { name, n: v.length, up, med: med(v), avg: sum(v, (x) => x) / v.length, worst: Math.min(...v), best: Math.max(...v), rate: up / v.length };
  }).sort((x, y) => y.rate - x.rate || y.med - x.med);
  M.forEach((m) => { m.v = verdict(m); m.k = VK[m.v]; });
  const names = (a) => a.map((m) => m.name).join(', ');
  const top = M.filter((m) => m.rate >= 0.7), low = M.filter((m) => m.rate <= 0.4), mid = M.filter((m) => m.rate > 0.4 && m.rate < 0.7);
  const dots = (m) => `<span class="ms-dots" aria-hidden="true">${Array.from({ length: m.n }, (_, i) => `<i${i < m.up ? ' class="y"' : ''}></i>`).join('')}</span>`;
  const tipOf = (m) => `${m.name} · ${m.v}\nYears up: ${m.up} of ${m.n}\nMiddle result: ${p0(m.med)}\nAverage: ${p0(m.avg)}\nWorst: ${p0(m.worst)}\nBest: ${p0(m.best)}`;

  // 1. one tile per month, best first
  const tile = (m) => `<div class="ms-t ${m.k}"><div class="ms-th"><b>${m.name}</b><span class="ms-vd">${m.v}</span></div>`
    + `<div class="ms-big ${ud(m.med)}">${p0(m.med)}</div><div>Middle result</div>`
    + `<div class="ms-pips">${dots(m)}<span>${m.up} of ${m.n} years up</span></div>`
    + `<div>Average ${val(m.avg)}</div><div>Worst to best</div><div class="ms-rg">${val(m.worst)} to ${val(m.best)}</div></div>`;
  const tot = `<div class="ms-tot"><b>All months</b><span>Years up <b>${sum(M, (m) => m.up)} of ${sum(M, (m) => m.n)}</b></span><span>Middle result ${val(med(all))}</span><span>Average ${val(sum(all, (x) => x) / all.length)}</span><span>Worst ${val(Math.min(...all))}</span><span>Best ${val(Math.max(...all))}</span></div>`;
  const tiles = `<div class="card"><div class="ms-tiles">${M.map(tile).join('')}</div>${tot}</div>`;

  // 2. simple bar graph, Jan to Dec: bar = average result, label under it = years it did not end higher
  const C = [...M].sort((a, b) => MON.indexOf(a.name) - MON.indexOf(b.name));
  const x0 = 44, step = (672 - x0) / 12, bw = step * 0.64, S = 78 / (Math.max(...C.map((m) => Math.abs(m.avg))) || 1), base = 98;
  const drop = Math.max(0, ...C.map((m) => (m.avg < 0 ? -m.avg * S + 14 : 0))), f1 = (v) => v.toFixed(1);
  const bars = C.map((m, i) => {
    const cx = x0 + step * (i + 0.5), h = Math.max(1, Math.abs(m.avg) * S), pos = m.avg >= 0, red = m.n - m.up, t = tipOf(m);
    return `<rect x="${f1(cx - bw / 2)}" y="${f1(pos ? base - h : base)}" width="${f1(bw)}" height="${f1(h)}" rx="2.5" fill="${pos ? '#3fce7c' : '#f47272'}" opacity="${(1 - 0.55 * (red / m.n)).toFixed(2)}" data-tip="${esc(t)}"/>`
      + `<text class="v" x="${f1(cx)}" y="${f1(pos ? base - h - 4 : base + h + 11)}" text-anchor="middle">${p0(m.avg)}</text>`
      + `<text class="m" x="${f1(cx)}" y="${f1(118 + drop)}" text-anchor="middle">${m.name}</text><text x="${f1(cx)}" y="${f1(130 + drop)}" text-anchor="middle">${red}/${m.n} red</text>`;
  }).join('');
  const alt = 'Average result per calendar month. ' + C.map((m) => `${m.name} ${p0(m.avg)}, ${m.n - m.up} of ${m.n} red`).join('; ');
  const chart = `<div class="ms-bars"><h4>Average result per calendar month</h4><p>Bar = the average % change of that month across all years. Below each month = how many times it ended red (not higher). Paler bars had more red years. A few huge months pull some averages up a lot, so read them as a guide, not a rule.</p>`
    + `<div class="ms-box"><svg viewBox="0 0 680 ${f1(136 + drop)}" role="img" aria-label="${esc(alt)}"><line x1="${x0}" x2="672" y1="${base}" y2="${base}" stroke="#8d9ac0"/><text x="38" y="${base + 3}" text-anchor="end">0%</text>${bars}</svg></div></div>`;

  const lines = [
    `Greenest months: ${names(top)}. Each ended higher in ${Math.min(...top.map((m) => m.up))} or more of ${top[0].n} years${top[0].up > top[top.length - 1].up ? ', and ' + top[0].name + ' is the most reliable (' + top[0].up + ' of ' + top[0].n + ')' : ''}.`,
    `Weakest months: ${names(low)}. Each ended higher in just ${Math.max(...low.map((m) => m.up))} years, and the middle result for both was a loss.`,
    `The rest (${names(mid)}) were up in about half of the years: neither a good nor a bad time.`];
  return `<h3>Which month is best to put money in?</h3><p class="d">The same numbers as the table above, month by month: in how many years the month ended higher and how big the move usually was. Most reliable month first.</p>${tiles}${chart}<div class="card" style="padding:14px 18px"><ul style="margin:0;padding-left:18px">${lines.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><p class="d" style="margin:10px 0 0">Read with care: each month has only 6 or 7 years behind it, so one huge month can lift an average. The middle result is the better guide. The bots trade all year, so a green month raises the odds a little but does not guarantee a gain. Past results do not promise future ones.</p></div>`;
}
module.exports = { monthSummaryHtml, monthSummaryCss };
