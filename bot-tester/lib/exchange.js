// exchange.js - a simulated MEXC futures sub-account: the same calls the bots' live.js and runOnce() make, answered from candles.
// Market orders fill at the current price +/- slippage with a taker fee. Stops (and targets) are triggered by candle high / low, a gap fills at the open.
// Funding comes from settled rates. Not modelled: order book depth, partial fills, liquidation, API errors, latency.
'use strict';
const sym = (coin) => `${coin}_USDT`;
const coinOf = (symbol) => symbol.replace(/_USDT$/, '');

// market = { price(coin) -> last price now, spec(coin) -> contract detail }
function createAccount({ name, cash, market, clock, fee = 0.0005, slip = 0.0002 }) {
  let seq = 0;
  const A = { name, cash, positions: new Map(), stops: [], orders: new Map(), history: [], fees: 0, funding: 0 };
  const size = (coin) => +market.spec(coin).contractSize;
  const nid = () => `${name}-${++seq}`;
  const unreal = (p) => (p.positionType === 1 ? 1 : -1) * (market.price(coinOf(p.symbol)) - p.openAvgPrice) * p.holdVol * size(coinOf(p.symbol));
  const margin = (p) => (p.openAvgPrice * p.holdVol * size(coinOf(p.symbol))) / p.leverage;
  A.unrealized = () => [...A.positions.values()].reduce((s, p) => s + unreal(p), 0);
  A.equity = () => A.cash + A.unrealized();
  A.available = () => A.cash + Math.min(0, A.unrealized()) - [...A.positions.values()].reduce((s, p) => s + margin(p), 0);

  function open({ symbol, dir, vol, px, leverage, stop, tp }) {
    const f = px * vol * size(coinOf(symbol)) * fee, id = nid();
    const p = { positionId: id, symbol, positionType: dir === 1 ? 1 : 2, holdVol: vol, openAvgPrice: px, holdAvgPrice: px, closeAvgPrice: 0, closeVol: 0, leverage: leverage || 1, fee: -f, holdFee: 0, realised: -f, createTime: clock(), updateTime: clock(), state: 1, liquidatePrice: 0 };
    A.cash -= f; A.fees += f; A.positions.set(id, p);
    if (stop != null || tp != null) A.stops.push({ id: nid(), positionId: id, symbol, stopLossPrice: stop, takeProfitPrice: tp, vol, state: 1, isFinished: 0 });
    return { p, fee: f };
  }
  function close(p, vol, px) {
    const coin = coinOf(p.symbol), v = Math.min(vol, p.holdVol), dir = p.positionType === 1 ? 1 : -1;
    const f = px * v * size(coin) * fee, pnl = dir * (px - p.openAvgPrice) * v * size(coin);
    A.cash += pnl - f; A.fees += f;
    p.closeAvgPrice = (p.closeAvgPrice * p.closeVol + px * v) / (p.closeVol + v);
    p.closeVol += v; p.holdVol = +(p.holdVol - v).toFixed(10); p.fee -= f; p.realised += pnl - f; p.updateTime = clock();
    if (p.holdVol <= 1e-9) { p.holdVol = 0; p.state = 3; A.positions.delete(p.positionId); A.history.push(p); A.stops = A.stops.filter((s) => s.positionId !== p.positionId); }
    return { fee: f };
  }
  A.openDirect = open;   // used to seed a position that already exists (verify)

  // one finished candle of one coin: triggers stops / targets, then charges funding to what is still open. Returns the positions it closed.
  A.advance = (coin, c, rates = []) => {
    const closed = [];
    for (const p of [...A.positions.values()].filter((x) => x.symbol === sym(coin))) {
      const long = p.positionType === 1, mine = A.stops.filter((s) => s.positionId === p.positionId);
      const sls = mine.map((s) => s.stopLossPrice).filter((v) => v != null), tps = mine.map((s) => s.takeProfitPrice).filter((v) => v != null);
      const sl = sls.length ? (long ? Math.max(...sls) : Math.min(...sls)) : null, tp = tps.length ? tps[0] : null;
      let px = null;
      if (sl != null && (long ? c.low <= sl : c.high >= sl)) px = (long ? Math.min(sl, c.open) : Math.max(sl, c.open)) * (1 - (long ? slip : -slip));
      else if (tp != null && (long ? c.high >= tp : c.low <= tp)) px = (long ? Math.max(tp, c.open) : Math.min(tp, c.open)) * (1 - (long ? slip : -slip));
      if (px != null) { close(p, p.holdVol, px); closed.push(p); continue; }
      for (const rate of rates) {
        const amt = -(long ? 1 : -1) * rate * c.close * p.holdVol * size(coin);
        p.holdFee += amt; p.realised += amt; A.cash += amt; A.funding += amt;
      }
    }
    return closed;
  };

  const copy = (x) => ({ ...x });
  const bySymbol = (list, symbol) => list.filter((x) => !symbol || x.symbol === symbol).map(copy);
  // the surface of mexc.js createClient()
  A.api = {
    now: () => clock(),
    syncTime: async () => ({ offsetMs: 0, rttMs: 0, serverMs: clock() }),
    contract: async (symbol) => ({ ...market.spec(coinOf(symbol)) }),
    ticker: async (symbol) => ({ symbol, lastPrice: market.price(coinOf(symbol)) }),
    depth: async () => ({ asks: [], bids: [] }),
    asset: async () => { const u = A.unrealized(); return { currency: 'USDT', equity: A.cash + u, availableBalance: A.available(), availableCash: A.available(), cashBalance: A.cash, unrealized: u, positionMargin: [...A.positions.values()].reduce((s, p) => s + margin(p), 0), frozenBalance: 0 }; },
    positionMode: async () => 1,
    openPositions: async (symbol) => bySymbol([...A.positions.values()], symbol),
    historyPositions: async (symbol, startMs = 0) => bySymbol(A.history.filter((p) => p.updateTime >= startMs), symbol).reverse().slice(0, 50),
    orderByExternalOid: async (symbol, oid) => (A.orders.has(oid) ? copy(A.orders.get(oid)) : null),
    openTpSl: async (symbol) => bySymbol(A.stops, symbol),
    async createOrder(o) {
      const coin = coinOf(o.symbol), buy = o.side === 1 || o.side === 2, px = market.price(coin) * (1 + (buy ? slip : -slip));
      if (A.orders.has(o.externalOid)) throw Object.assign(new Error('duplicate external order id'), { code: 2000 });
      if (!(+o.vol > 0)) throw Object.assign(new Error('bad volume'), { code: 2001 });
      let r, positionId;
      if (o.side === 1 || o.side === 3) {
        const need = (px * o.vol * size(coin)) / (o.leverage || 1);
        if (need > A.available()) throw Object.assign(new Error('insufficient margin'), { code: 2005 });
        r = open({ symbol: o.symbol, dir: o.side === 1 ? 1 : -1, vol: +o.vol, px, leverage: o.leverage, stop: o.stopLossPrice, tp: o.takeProfitPrice });
        positionId = r.p.positionId;
      } else {
        const p = A.positions.get(o.positionId);
        if (!p) throw Object.assign(new Error('position does not exist'), { code: 2009 });
        r = close(p, +o.vol, px); positionId = o.positionId;
      }
      A.orders.set(o.externalOid, { externalOid: o.externalOid, symbol: o.symbol, state: 3, dealVol: +o.vol, dealAvgPrice: px, positionId, takerFee: r.fee });
      return nid();
    },
    async placeTpSl(o) {
      const p = A.positions.get(o.positionId);
      if (!p) throw Object.assign(new Error('position does not exist'), { code: 2009 });
      A.stops.push({ id: nid(), positionId: o.positionId, symbol: p.symbol, stopLossPrice: o.stopLossPrice, takeProfitPrice: o.takeProfitPrice, vol: o.vol, state: 1, isFinished: 0 });
    },
    async cancelTpSl(ids) { A.stops = A.stops.filter((s) => !ids.includes(s.id)); },
  };
  return A;
}

module.exports = { createAccount, sym, coinOf };
