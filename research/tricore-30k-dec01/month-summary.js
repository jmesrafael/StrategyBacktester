// "Which month is best to put money in?" summary under the Every-month heatmap.
// Used by report.js and by patch-html.js (patches the built HTML when report.js cannot be re-run).
// Input: the heatmap table as { rows: [[year, Jan..Dec, yearTotal], ...] } with cells like '+73%', '−11%', '-'.
'use strict';
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const pv = (c) => parseFloat(String(c).replace('−', '-').replace(/[+%,]/g, ''));
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
const med = (a) => { const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const p0 = (v) => { const r = Math.round(v); return (r >= 0 ? '+' : '−') + Math.abs(r).toLocaleString('en-US') + '%'; };
const sign = (c) => (/^\+\d/.test(c) ? ' up' : /^−\d/.test(c) ? ' down' : '');
const verdict = (m) => (m.rate >= 0.7 ? 'Strongest' : m.rate <= 0.4 ? 'Weakest' : 'Mixed');

function monthSummaryHtml(rows) {
  const all = [];
  const M = MON.map((name, i) => {
    const v = rows.map((r) => r[i + 1]).filter((c) => c !== '-').map(pv); all.push(...v);
    const up = v.filter((x) => x > 0).length;
    return { name, n: v.length, up, med: med(v), avg: sum(v, (x) => x) / v.length, worst: Math.min(...v), best: Math.max(...v), rate: up / v.length };
  }).sort((x, y) => y.rate - x.rate || y.med - x.med);
  const names = (a) => a.map((m) => m.name).join(', ');
  const top = M.filter((m) => m.rate >= 0.7), low = M.filter((m) => m.rate <= 0.4), mid = M.filter((m) => m.rate > 0.4 && m.rate < 0.7);
  const trs = M.map((m) => [m.name, m.up + ' of ' + m.n, p0(m.med), p0(m.avg), p0(m.worst), p0(m.best), verdict(m)]);
  const tot = ['All months', sum(M, (m) => m.up) + ' of ' + sum(M, (m) => m.n), p0(med(all)), p0(sum(all, (x) => x) / all.length), p0(Math.min(...all)), p0(Math.max(...all)), ''];
  const head = ['Month (best first)', 'Years up', 'Middle result', 'Average', 'Worst', 'Best', 'Verdict'];
  const cell = (c, i) => `<td${i ? ` class="r${i < 6 ? sign(String(c)) : ''}"` : ''}>${esc(c)}</td>`;
  const table = `<div class="card tw"><table><tr>${head.map((h, i) => `<th${i ? ' class="r"' : ''}>${esc(h)}</th>`).join('')}</tr>${trs.map((r) => `<tr>${r.map(cell).join('')}</tr>`).join('')}<tr class="tot">${tot.map(cell).join('')}</tr></table></div>`;
  const lines = [
    `Greenest months: ${names(top)}. Each ended higher in ${Math.min(...top.map((m) => m.up))} or more of ${top[0].n} years${top[0].up > top[top.length - 1].up ? ', and ' + top[0].name + ' is the most reliable (' + top[0].up + ' of ' + top[0].n + ')' : ''}.`,
    `Weakest months: ${names(low)}. Each ended higher in just ${Math.max(...low.map((m) => m.up))} years, and the middle result for both was a loss.`,
    `The rest (${names(mid)}) were up in about half of the years: neither a good nor a bad time.`];
  return `<h3>Which month is best to put money in?</h3><p class="d">The same numbers as the table above, month by month: in how many years the month ended higher and how big the move usually was. Most reliable month first.</p>${table}<div class="card" style="padding:14px 18px"><ul style="margin:0;padding-left:18px">${lines.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><p class="d" style="margin:10px 0 0">Read with care: each month has only 6 or 7 years behind it, so one huge month can lift an average. The middle result is the better guide. The bots trade all year, so a green month raises the odds a little but does not guarantee a gain. Past results do not promise future ones.</p></div>`;
}
module.exports = { monthSummaryHtml };
