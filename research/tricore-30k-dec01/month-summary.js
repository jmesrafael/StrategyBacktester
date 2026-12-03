// "Which month is best to put money in?" summary under the Every-month heatmap.
// Used by report.js and by patch-html.js (patches the built HTML when report.js cannot be re-run).
// Input: the heatmap table as { rows: [[year, Jan..Dec, yearTotal], ...] } with cells like '+73%', '−11%', '-'.
// Output: a strip of 12 month tiles (best first) with an "All months" line, then a bar chart of the middle
// result per month (thin line = worst to best year, white tick = average), then the bullets and "Read with care".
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
.ms-lg .ms-dots i{width:6px;height:6px;border-radius:50%;margin:0;vertical-align:0}.ms-pl .ms-dots{vertical-align:1px;margin-right:4px}
.ms-lg i.ms-ln{height:2px;width:16px;border-radius:0;background:var(--muted);vertical-align:3px}.ms-lg i.ms-av{width:2px;height:12px;border-radius:0;background:var(--text);margin-left:4px;margin-right:8px}
.ms-r,.ms-ax{display:grid;grid-template-columns:2.6em 56px minmax(0,1fr) 3.4em;gap:0 10px;align-items:center}
.ms-r{border-radius:6px;font-variant-numeric:tabular-nums}.ms-r:hover{background:#16203b}
.ms-r>b{font-size:13px;padding-left:4px}.ms-r>span:last-child{text-align:right;font-size:13px;font-weight:600;padding-right:4px}
.ms-r svg{display:block;width:100%;height:22px;overflow:visible}.ms-r .ms-dots i{width:5px;height:5px}
.ms-g{grid-column:1/-1;font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin:10px 0 2px 4px}.ms-g:first-of-type{margin-top:2px}
.ms-ax{margin-top:4px;font-size:11px;color:var(--muted);font-variant-numeric:tabular-nums}.ms-ax>div{position:relative;height:14px;grid-column:3}.ms-ax span{position:absolute;transform:translateX(-50%);white-space:nowrap}
@media(max-width:760px){.ms-tiles{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media(max-width:520px){.ms-tiles{grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}.ms-t{padding:7px 7px 7px 8px}.ms-big{font-size:18px}
.ms-r,.ms-ax{grid-template-columns:2.4em minmax(0,1fr) 3.2em;gap:0 8px}.ms-r .ms-dots,.ms-pl{display:none}.ms-ax>div{grid-column:2}.ms-ax .ms-n{display:none}}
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

  // 2. bar chart: bar = middle result, thin line = worst to best year, white tick = average; grouped by verdict
  const lo0 = Math.min(...all), hi0 = Math.max(...all), stp = 25;
  const lo = Math.min(0, lo0) - 2, hi = Math.max(Math.ceil(hi0 / stp) * stp, hi0 + 2), W = hi - lo, H = 22;
  const x = (v) => +(v - lo).toFixed(2), ticks = [];
  for (let t = Math.ceil(lo / stp) * stp; t <= hi; t += stp) ticks.push(t);
  const ns = ' vector-effect="non-scaling-stroke"';
  const grid = ticks.map((t) => `<line x1="${x(t)}" x2="${x(t)}" y1="0" y2="${H}" class="${t ? 'grid' : 'base'}"${ns}/>`).join('');
  const row = (m) => {
    const col = m.med >= 0 ? '#3fce7c' : '#f47272', a = Math.min(x(0), x(m.med)), bw = Math.max(Math.abs(x(m.med) - x(0)), 0.6), cy = H / 2;
    const g = grid
      + `<line x1="${x(m.worst)}" x2="${x(m.best)}" y1="${cy}" y2="${cy}" stroke="#8d9ac0" stroke-width="1.5"${ns}/>`
      + [m.worst, m.best].map((v) => `<line x1="${x(v)}" x2="${x(v)}" y1="${cy - 4}" y2="${cy + 4}" stroke="#8d9ac0" stroke-width="1.5"${ns}/>`).join('')
      + `<rect x="${a}" y="${cy - 6}" width="${bw.toFixed(2)}" height="12" fill="${col}"/>`
      + `<line x1="${x(m.avg)}" x2="${x(m.avg)}" y1="${cy - 8}" y2="${cy + 8}" stroke="#e8ecf6" stroke-width="2"${ns}/>`;
    const t = tipOf(m);
    return `<div class="ms-r"><b>${m.name}</b>${dots(m)}<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(t.replace(/\n/g, '. '))}" data-tip="${esc(t)}">${g}</svg><span class="${ud(m.med)}">${p0(m.med)}</span></div>`;
  };
  let rowsHtml = '', last = '';
  for (const m of M) { if (m.v !== last) { rowsHtml += `<div class="ms-g ${m.k}">${m.v}</div>`; last = m.v; } rowsHtml += row(m); }
  const axis = `<div class="ms-ax"><div>${ticks.filter((t) => t % 50 === 0 || t < 0).map((t) => `<span${t < 0 ? ' class="ms-n"' : ''} style="left:${((x(t) / W) * 100).toFixed(2)}%">${t > 0 ? '+' : t < 0 ? '−' : ''}${Math.abs(t)}%</span>`).join('')}</div></div>`;
  const legend = `<div class="legend ms-lg"><span><i style="background:#3fce7c"></i>Middle result, gain</span><span><i style="background:#f47272"></i>Middle result, loss</span><span><i class="ms-ln"></i>Worst to best year</span><span><i class="ms-av"></i>Average</span><span class="ms-pl"><span class="ms-dots" aria-hidden="true"><i class="y"></i><i></i></span> Year up / not up</span></div>`;
  const chart = `<div class="card">${legend}<div role="list" aria-label="Middle result of each month, most reliable first">${rowsHtml.replace(/<div class="ms-(r|g)/g, '<div role="listitem" class="ms-$1')}</div>${axis}</div>`;

  const lines = [
    `Greenest months: ${names(top)}. Each ended higher in ${Math.min(...top.map((m) => m.up))} or more of ${top[0].n} years${top[0].up > top[top.length - 1].up ? ', and ' + top[0].name + ' is the most reliable (' + top[0].up + ' of ' + top[0].n + ')' : ''}.`,
    `Weakest months: ${names(low)}. Each ended higher in just ${Math.max(...low.map((m) => m.up))} years, and the middle result for both was a loss.`,
    `The rest (${names(mid)}) were up in about half of the years: neither a good nor a bad time.`];
  return `<h3>Which month is best to put money in?</h3><p class="d">The same numbers as the table above, month by month: in how many years the month ended higher and how big the move usually was. Most reliable month first.</p>${tiles}${chart}<div class="card" style="padding:14px 18px"><ul style="margin:0;padding-left:18px">${lines.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><p class="d" style="margin:10px 0 0">Read with care: each month has only 6 or 7 years behind it, so one huge month can lift an average. The middle result is the better guide. The bots trade all year, so a green month raises the odds a little but does not guarantee a gain. Past results do not promise future ones.</p></div>`;
}
module.exports = { monthSummaryHtml, monthSummaryCss };
