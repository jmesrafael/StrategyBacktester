// fetch.js - hourly total crypto market cap (CoinMarketCap public site data, unofficial) + daily USDT supply (DeFiLlama).
const fs = require('fs'), path = require('path');
const H = { 'User-Agent': 'Mozilla/5.0' }, D = path.join(__dirname, 'data');
const get = async (u) => { for (let i = 0; ; i++) { try { const r = await fetch(u, { headers: H, signal: AbortSignal.timeout(40000) }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } catch (e) { if (i === 3) throw e; await new Promise((s) => setTimeout(s, 3000 * (i + 1))); } } };
(async () => {
  const m = new Map(), end = Date.parse('2026-12-04T00:00Z') / 1000;
  for (let a = Date.parse('2019-06-01T00:00Z') / 1000; a < end; a += 20 * 86400) {
    const j = await get(`https://api.coinmarketcap.com/data-api/v3/global-metrics/quotes/historical?format=chart&interval=1h&timeStart=${a}&timeEnd=${Math.min(end, a + 20 * 86400)}`);
    for (const q of j.data?.quotes || []) m.set(Date.parse(q.timestamp) / 1000, [q.quote[0].totalMarketCap, q.btcDominance]);
    await new Promise((s) => setTimeout(s, 400));
  }
  fs.writeFileSync(path.join(D, 'total-1h.json'), JSON.stringify([...m].sort((x, y) => x[0] - y[0]).map(([t, v]) => [t, v[0]])));
  fs.writeFileSync(path.join(D, 'btcd-1h.json'), JSON.stringify([...m].sort((x, y) => x[0] - y[0]).filter(([, v]) => v[1] > 0).map(([t, v]) => [t, v[1]])));
  const s = await get('https://stablecoins.llama.fi/stablecoincharts/all?stablecoin=1');
  fs.writeFileSync(path.join(D, 'usdt-supply.json'), JSON.stringify(s.map((r) => [+r.date, +r.totalCirculatingUSD.peggedUSD])));
  const k = [...m.keys()].sort((x, y) => x - y); let gaps = 0, big = 0;
  for (let i = 1; i < k.length; i++) if (k[i] - k[i - 1] > 3600) { gaps++; big = Math.max(big, (k[i] - k[i - 1]) / 3600); }
  console.log('hours', k.length, new Date(k[0] * 1000).toISOString(), new Date(k.at(-1) * 1000).toISOString(), 'gaps', gaps, 'largest(h)', big);
})();
