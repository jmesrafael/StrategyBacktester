// "When did each year peak, and how far did it fall after?" section at the bottom of tricore-30k.html.
// Used by report.js and patch-html.js. Reads the fresh-start yearly runs in out/.
'use strict';
const fs = require('fs'), path = require('path');
const PHP = 58, YEARS = [2020, 2021, 2022, 2023, 2024, 2025, 2026];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const peso = (v) => '₱' + Math.round(v).toLocaleString('en-US');
const short = (v) => '₱' + (v >= 1e4 ? Math.round(v / 1e3) + 'K' : Math.round(v));
const days = (r) => Math.round((r.low[0] - r.peak[0]) / 86400);
const day = (t) => { const d = new Date(t * 1000); return `${MON[d.getUTCMonth()]} ${d.getUTCDate()}`; };

function load(y) {
  const j = JSON.parse(fs.readFileSync(path.join(__dirname, 'out', `nocap_${y}-01-01_${y === 2026 ? '2026-11-30' : y + 1 + '-01-01'}.json`), 'utf8'));
  const t0 = Date.UTC(y, 0, 1) / 1000, last = Date.UTC(y + 1, 0, 1) / 1000 - 1;
  const pts = [...j.equity, [j.to, j.endUsd]].map(([t, v]) => [Math.min(t, last), v * PHP]);
  let k = 0; pts.forEach((p, i) => { if (p[1] > pts[k][1]) k = i; });
  let l = k; for (let i = k; i < pts.length; i++) if (pts[i][1] < pts[l][1]) l = i;
  return { y, t0, len: last + 1 - t0, pts, peak: pts[k], low: pts[l], fall: 1 - pts[l][1] / pts[k][1], end: pts.at(-1)[1] };
}

function chart(r) {
  const w = 920, h = 150, L = 12, R = 12, T = 30, B = 40;
  const hi = r.peak[1], lo = Math.min(...r.pts.map((p) => p[1]));
  const x = (t) => L + ((w - L - R) * (t - r.t0)) / r.len, y = (v) => T + (h - T - B) * (1 - (v - lo) / (hi - lo));
  const step = Math.max(1, Math.floor(r.pts.length / 600));
  const line = r.pts.filter((p, i) => i % step === 0 || p === r.peak || p === r.low || i === r.pts.length - 1);
  let g = MON.map((m, i) => { const a = x(Date.UTC(r.y, i, 1) / 1000), b = x(Date.UTC(r.y, i + 1, 1) / 1000);
    return (i % 2 ? `<rect x="${a.toFixed(1)}" y="0" width="${(b - a).toFixed(1)}" height="${h - 14}" class="band"/>` : '') + `<text x="${((a + b) / 2).toFixed(1)}" y="${h - 2}" class="ax" text-anchor="middle">${m}</text>`; }).join('');
  g += `<path d="${line.map((p, i) => (i ? 'L' : 'M') + x(p[0]).toFixed(1) + ' ' + y(p[1]).toFixed(1)).join('')}" fill="none" stroke="#3987e5" stroke-width="1.6" stroke-linejoin="round"/>`;
  const badge = (p, text, color, by, tip) => { const bw = text.length * 6.1 + 14, px = x(p[0]), bx = Math.max(2, Math.min(w - bw - 2, px - bw / 2));
    return `<g data-tip="${tip}"><circle cx="${px.toFixed(1)}" cy="${y(p[1]).toFixed(1)}" r="4.5" fill="${color}" class="ring"/><rect x="${bx.toFixed(1)}" y="${by}" width="${bw.toFixed(1)}" height="18" rx="9" fill="${color}"/><text x="${(bx + bw / 2).toFixed(1)}" y="${by + 13}" text-anchor="middle" class="pk-b">${text}</text></g>`; };
  g += badge(r.peak, `Peak ${day(r.peak[0])} · ${short(r.peak[1])}`, '#3fce7c', 4, `${r.y} peak\n${day(r.peak[0])}: ${peso(r.peak[1])}`);
  g += badge(r.low, `Low ${day(r.low[0])} · ${short(r.low[1])} · −${Math.round(r.fall * 100)}% (−${short(r.peak[1] - r.low[1])})`, '#f47272', h - B + 6, `${r.y} lowest point after the peak\n${day(r.low[0])}: ${peso(r.low[1])}\nFall from peak: −${Math.round(r.fall * 100)}%
Given back: −${peso(r.peak[1] - r.low[1])}`);
  return `<h3>${r.y === 2020 ? '2020*' : r.y === 2026 ? '2026**' : r.y}: peak in ${MON[new Date(r.peak[0] * 1000).getUTCMonth()]}, then −${Math.round(r.fall * 100)}%</h3><div class="card"><div class="scroll"><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${r.y}: peak ${day(r.peak[0])}, low ${day(r.low[0])}">${g}</svg></div></div>`;
}

const peaksCss = `/*pk*/
svg text.pk-b{font-size:11px;font-weight:700;fill:#070b16}
.pk-months{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:6px;margin-top:12px}
.pk-m{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:8px 4px;text-align:center;font-size:12px;color:var(--muted)}
.pk-m b{display:block;font-size:22px;line-height:1.3;color:var(--muted)}.pk-m.on{border-color:#3fce7c}.pk-m.on b{color:#3fce7c}
.pk-m small{display:block;font-size:10.5px;min-height:34px}
@media(max-width:760px){.pk-months{grid-template-columns:repeat(4,minmax(0,1fr))}}
/*/pk*/`;

function peaksHtml() {
  const R = YEARS.map(load), mo = (r) => new Date(r.peak[0] * 1000).getUTCMonth();
  const tiles = MON.map((m, i) => { const a = R.filter((r) => mo(r) === i); return `<div class="pk-m${a.length ? ' on' : ''}">${m}<b>${a.length}</b><small>${a.map((r) => r.y).join('<br>')}</small></div>`; }).join('');
  const novDec = R.filter((r) => mo(r) >= 10).length, falls = R.map((r) => Math.round(r.fall * 100)).sort((a, b) => a - b);
  const rows = R.map((r) => `<tr><td>${r.y}</td><td class="r">${day(r.peak[0])}</td><td class="r up">${peso(r.peak[1])}</td><td class="r">${day(r.low[0])}</td><td class="r down">${peso(r.low[1])}</td><td class="r down">−${Math.round(r.fall * 100)}%</td><td class="r down">−${peso(r.peak[1] - r.low[1])}</td><td class="r">${days(r)}</td><td class="r">${peso(r.end)}</td></tr>`).join('');
  const lm = (r) => new Date(r.low[0] * 1000).getUTCMonth(), season = (m) => (m >= 10 ? 'Nov–Dec' : MON[m]);
  const G = {}; for (const r of R) { const k = `${season(mo(r))}|${MON[lm(r)]}`; (G[k] = G[k] || []).push(r); }
  const med = (a) => { const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
  const pat = Object.entries(G).sort((a, b) => b[1].length - a[1].length).map(([k, a]) => { const [p, l] = k.split('|'); return `<tr><td>Peak <b class="up">${p}</b> → low <b class="down">${l}</b></td><td class="r">${a.length} of ${R.length}</td><td class="r">${a.map((r) => r.y).join(', ')}</td><td class="r down">−${Math.round(100 * med(a.map((r) => r.fall)))}%</td><td class="r down">−${peso(med(a.map((r) => r.peak[1] - r.low[1])))}</td><td class="r">${Math.round(med(a.map(days)))}</td></tr>`; }).join('');
  const top = Object.entries(G).sort((a, b) => b[1].length - a[1].length)[0], [tp, tl] = top[0].split('|');
  const summary = `<h3>Summary: peak ${tp}, low in ${tl} in ${top[1].length} of ${R.length} years</h3><p class="d">Grouped by the month of the peak and the month of the low that followed. Middle values per group.</p><div class="card tw"><table><tr><th>Pattern</th><th class="r">Years</th><th class="r">Which</th><th class="r">Middle fall</th><th class="r">Middle given back</th><th class="r">Middle days to low</th></tr>${pat}</table></div>`;
  return `<!--pk--><h2 id="s7">7. When did each year peak, and how far did it fall after?</h2>
<p class="d">Each year starts fresh with ₱30,000. The peak is the highest value in the year; the low is the lowest value after it, within the same year. 2026 runs to Nov 30.</p>
<h3>Number of yearly peaks in each month: ${novDec} of ${R.length} in November or December</h3><div class="pk-months">${tiles}</div>
${summary}
${R.map(chart).join('\n')}
<h3>Peaks and lows</h3><div class="card tw"><table><tr><th>Year</th><th class="r">Peak date</th><th class="r">Peak value</th><th class="r">Low date</th><th class="r">Low value</th><th class="r">Fall</th><th class="r">Given back</th><th class="r">Days peak to low</th><th class="r">Year end</th></tr>${rows}</table></div>
<div class="card"><b>Read with care</b><ul><li>Falls after the peak ran from ${falls[0]}% to ${falls.at(-1)}%.</li><li>A rising year tends to peak late even with its days in random order, so late peaks alone do not show that November or December is special.</li><li>A peak is only known afterwards. This is a past test, not a signal to sell or to time a deposit.</li><li>Lows near December 31 are cut off by the year end; the fall may have continued. Each chart has its own scale.</li></ul></div><!--/pk-->`;
}
module.exports = { peaksHtml, peaksCss };
