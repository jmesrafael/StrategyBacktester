// Adds the month summary (and its CSS) to the built tricore-30k.html (when report.js cannot be re-run). Idempotent.
//   node patch-html.js [path/to/tricore-30k.html]
'use strict';
const fs = require('fs'), path = require('path');
const { monthSummaryHtml, monthSummaryCss } = require('./month-summary.js');
const { peaksHtml, peaksCss } = require('./peaks.js');
const file = process.argv[2] || path.join(__dirname, '..', '..', '..', 'LDGR', 'reports', 'tricore-30k.html');
let html = fs.readFileSync(file, 'utf8');
const crlf = html.includes('\r\n'); html = html.replace(/\r\n/g, '\n');
html = html.replace(/\n?<h3>Which month is best to put money in\?<\/h3>[\s\S]*?<\/ul><p class="d"[^>]*>[^<]*<\/p><\/div>/, '');
html = html.replace(/\n?\/\*ms\*\/[\s\S]*?\/\*\/ms\*\//, '');
const s = html.indexOf('</style>'); if (s < 0) throw new Error('no </style> in ' + file);
html = html.slice(0, s) + monthSummaryCss + '\n' + html.slice(s);
const i = html.indexOf('<h3>Every month</h3>'), end = html.indexOf('</table></div>', i) + '</table></div>'.length;
const heat = html.slice(i, end), rows = [];
for (const tr of heat.split('<tr>').slice(2)) { const cells = [...tr.split("<tr class")[0].matchAll(/<td[^>]*>([^<]*)<\/td>/g)].map((m) => m[1]); if (cells.length === 14 && /^\d{4}$/.test(cells[0])) rows.push(cells.map((c) => (c === '·' ? '-' : c))); }
if (rows.length !== 7) throw new Error('expected 7 year rows, got ' + rows.length);
html = html.slice(0, end) + '\n' + monthSummaryHtml(rows) + html.slice(end);
// peaks section at the bottom + its nav link
html = html.replace(/\n?<!--pk-->[\s\S]*?<!--\/pk-->/, '').replace(/\n?\/\*pk\*\/[\s\S]*?\/\*\/pk\*\//, '').replace('<a href="#s7">Peaks by month</a>', '');
html = html.replace('</style>', () => peaksCss + '\n</style>').replace('All years together</a>', 'All years together</a><a href="#s7">Peaks by month</a>');
if (!html.includes('</div><div id="tip"></div>')) throw new Error('no page end in ' + file);
html = html.replace('</div><div id="tip"></div>', () => peaksHtml() + '\n</div><div id="tip"></div>');
fs.writeFileSync(file, crlf ? html.replace(/\n/g, '\r\n') : html);
console.log('patched', file);
