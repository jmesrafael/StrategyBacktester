// dark-report.mjs - screen-only dark mode with a toggle for the A4-style report pages. Print and the PDF stay light.
const CSS = `
.simple { font-size: 12.5px; }
.simple-years { display: grid; grid-template-columns: repeat(auto-fit, minmax(80px, 1fr)); gap: 6px; margin-top: 8px; }
.simple-years div { border: 1px solid #cbd5e1; border-radius: 8px; padding: 6px 8px; }
.simple-years span { display: block; font-size: 10px; color: #64748b; } .simple-years b { font-size: 12.5px; }
.thbtn { position: fixed; top: 16px; left: 16px; z-index: 11; border: 1px solid #94a3b8; background: #fff; color: #0f172a; font: 600 13px 'Segoe UI', Arial, sans-serif; padding: 8px 14px; border-radius: 8px; cursor: pointer; }
@media print { .thbtn { display: none; } }
@media screen and (max-width: 760px) { .thbtn { position: static; display: block; width: calc(100% - 32px); margin: 10px 16px 0; } }
@media screen {
  html.dark { background: #05070d; color-scheme: dark; }
  html.dark body, html.dark .lbl { color: #e2e8f0; }
  html.dark .page { background: #0f1524; box-shadow: 0 4px 24px rgba(0,0,0,.5); }
  html.dark .thbtn { background: #1b2438; color: #e2e8f0; border-color: #334155; }
  html.dark .sub, html.dark .kpi .k, html.dark .legend, html.dark .foot, html.dark .flat, html.dark .simple-years span, html.dark .page span[style*="#64748b"] { color: #94a3b8 !important; }
  html.dark .step p, html.dark .card div[style*="#475569"] { color: #cbd5e1 !important; }
  html.dark .kpi, html.dark .card, html.dark .step, html.dark .foot, html.dark .simple-years div { border-color: #2a3550; }
  html.dark .pos { color: #4ade80; } html.dark .neg { color: #f87171; }
  html.dark .note { background: #17203a; } html.dark .warn { background: #2a1418; }
  html.dark .pill, html.dark .cal td.tot, html.dark [style*="background:#f1f5f9"] { background: #1b2438 !important; color: #cbd5e1; }
  html.dark table:not(.cal), html.dark table:not(.cal) th, html.dark table:not(.cal) td { border-color: #2a3550; }
  html.dark th { color: #cbd5e1; border-color: #475569; }
  html.dark table:not(.cal) th { background: #1b2438; color: #cbd5e1; }
  html.dark td { border-color: #2a3550; }
  html.dark table:not(.cal) tr:nth-child(even) td { background: #131b2e; }
  html.dark table:not(.cal) tr.tot td { background: #222d47; }
  html.dark table.cal td[style*="#14532d"] { color: #bbf7d0 !important; } html.dark table.cal td[style*="#7f1d1d"] { color: #fecaca !important; }
  html.dark table.cal td[style*="#15803d"] { color: #4ade80 !important; } html.dark table.cal td[style*="#b91c1c"] { color: #f87171 !important; }
  html.dark svg .ax { fill: #94a3b8; } html.dark svg .ax.b, html.dark svg .tiny, html.dark svg .lbl { fill: #e2e8f0; }
  html.dark svg line[stroke="#e2e8f0"] { stroke: #243049; }
  html.dark svg rect.band { fill: #162036; } html.dark svg line.yl { stroke: #3a4766; }
  html.dark svg .gain.up { fill: #4ade80; } html.dark svg .gain.dn { fill: #f87171; }
}`;
const HEAD = `<script data-theme-boot>(function(){var t;try{t=localStorage.getItem('report-theme')}catch(e){}if(t?t==='dark':matchMedia('(prefers-color-scheme: dark)').matches)document.documentElement.classList.add('dark')})()</script>`;
const BODY = `<button class="thbtn" type="button" id="thbtn"></button><script data-theme>(function(){var b=document.getElementById('thbtn'),r=document.documentElement;function l(){b.textContent=r.classList.contains('dark')?'Light mode':'Dark mode'}b.onclick=function(){var d=r.classList.toggle('dark');try{localStorage.setItem('report-theme',d?'dark':'light')}catch(e){}l()};l()})()</script>`;
export const makeDark = (html) => html.replace('</style>', () => CSS + '\n</style>').replace('</head>', () => HEAD + '</head>').replace(/<body>/, () => '<body>' + BODY);
