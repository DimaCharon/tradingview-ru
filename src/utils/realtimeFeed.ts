import { isStaticHosting } from './clientData';

export interface RealtimeTick {
  symbol: string;
  price: number;
  timeSec: number;
  open?: number;
  high?: number;
  low?: number;
  volume?: number;
  changePct?: number;
  bid?: number;
  ask?: number;
  source: string;
  isWebSocket: boolean;
}

const KRAKEN_WS_FX: Record<string, string> = {
  EURUSD: 'EUR/USD',
  GBPUSD: 'GBP/USD',
  USDJPY: 'USD/JPY',
  USDCHF: 'USD/CHF',
  AUDUSD: 'AUD/USD',
  USDCAD: 'USD/CAD',
  EURGBP: 'EUR/GBP',
  EURJPY: 'EUR/JPY',
  XAUUSD: 'PAXG/USD',
  GOLD: 'PAXG/USD',
  'GC1!': 'PAXG/USD',
  PAXGUSD: 'PAXG/USD',
};

const KRAKEN_WS_CROSSES: Record<string, { leg1: string; leg2: string; op: 'mul' | 'div' }> = {
  GBPJPY: { leg1: 'GBP/USD', leg2: 'USD/JPY', op: 'mul' },
  AUDJPY: { leg1: 'AUD/USD', leg2: 'USD/JPY', op: 'mul' },
  CADJPY: { leg1: 'USD/JPY', leg2: 'USD/CAD', op: 'div' },
  CHFJPY: { leg1: 'USD/JPY', leg2: 'USD/CHF', op: 'div' },
  EURAUD: { leg1: 'EUR/USD', leg2: 'AUD/USD', op: 'div' },
  EURCAD: { leg1: 'EUR/USD', leg2: 'USD/CAD', op: 'mul' },
  EURCHF: { leg1: 'EUR/USD', leg2: 'USD/CHF', op: 'mul' },
  GBPCHF: { leg1: 'GBP/USD', leg2: 'USD/CHF', op: 'mul' },
  GBPAUD: { leg1: 'GBP/USD', leg2: 'AUD/USD', op: 'div' },
  GBPCAD: { leg1: 'GBP/USD', leg2: 'USD/CAD', op: 'mul' },
  AUDCAD: { leg1: 'AUD/USD', leg2: 'USD/CAD', op: 'mul' },
  AUDCHF: { leg1: 'AUD/USD', leg2: 'USD/CHF', op: 'mul' },
  CADCHF: { leg1: 'USD/CHF', leg2: 'USD/CAD', op: 'div' },
};

const BINANCE_WS_FX: Record<string, string> = {
  EURUSD: 'eurusdt',
  USDTRY: 'usdttry',
  USDBRL: 'usdtbrl',
  USDMXN: 'usdtmxn',
  USDZAR: 'usdtzar',
  USDARS: 'usdtars',
  USDCOP: 'usdtcop',
  XAUUSD: 'paxgusdt',
  GOLD: 'paxgusdt',
  'GC1!': 'paxgusdt',
};

const OKX_WS_FX: Record<string, { instId: string; invert?: boolean }> = {
  EURUSD: { instId: 'USDT-EUR', invert: true },
  AUDUSD: { instId: 'USDT-AUD', invert: true },
  USDTRY: { instId: 'USDT-TRY' },
  USDBRL: { instId: 'USDT-BRL' },
  USDSGD: { instId: 'USDT-SGD' },
  USDAED: { instId: 'USDT-AED' },
  XAUUSD: { instId: 'XAUT-USDT' },
  GOLD: { instId: 'XAUT-USDT' },
  'GC1!': { instId: 'XAUT-USDT' },
};

function mapIntervalToBinance(interval: string): string {
  const m: Record<string, string> = {
    '1': '1m',
    '5': '5m',
    '15': '15m',
    '30': '30m',
    '60': '1h',
    '240': '4h',
    D: '1d',
    W: '1w',
    M: '1M',
  };
  return m[interval] || '1m';
}

function getCryptoBaseQuote(rawTicker: string): { base: string; quote: string } | null {
  const clean = rawTicker.toUpperCase().replace(/\.P$/i, '').replace(/[-/_]/g, '');
  for (const q of ['USDT', 'USDC', 'BUSD', 'USD', 'BTC', 'ETH', 'EUR']) {
    if (clean.endsWith(q) && clean.length > q.length) {
      return { base: clean.slice(0, -q.length), quote: q };
    }
  }
  return null;
}

/**
 * Subscribe to REAL-TIME tick-by-tick price updates for ANY TradingView symbol.
 * Uses direct browser WebSockets (Binance Vision, OKX [works in RF without VPN],
 * Kraken v2 FX + 2-leg crosses, Coinbase) with automatic failover & fast live polling
 * for MOEX ISS & Express/Global equities.
 */
export function subscribeRealtimePrice(
  fullSymbol: string,
  interval: string,
  onTick: (tick: RealtimeTick) => void
): () => void {
  let closed = false;
  let activeWs: WebSocket | null = null;
  let backupWs: WebSocket | null = null;
  let pollTimer: number | null = null;
  let reconnectTimer: number | null = null;
  let receivedWsTick = false;

  const [exRaw, tickRaw] = fullSymbol.includes(':') ? fullSymbol.split(':') : ['', fullSymbol];
  const ex = exRaw.toUpperCase();
  const ticker = tickRaw.toUpperCase().replace(/[/\-]/g, '');
  const cleanBin = ticker.replace(/\.P$/i, '');

  const safeEmit = (tick: RealtimeTick) => {
    if (closed || !Number.isFinite(tick.price) || tick.price <= 0) return;
    onTick(tick);
  };

  const cleanupWs = () => {
    if (activeWs) {
      try {
        activeWs.close();
      } catch {}
      activeWs = null;
    }
    if (backupWs) {
      try {
        backupWs.close();
      } catch {}
      backupWs = null;
    }
  };

  // --- A. OKX Public WebSocket (works from Russia without VPN + globally!) ---
  const connectOkxWs = (instId: string, invert = false) => {
    if (closed) return;
    try {
      const ws = new WebSocket('wss://ws.okx.com:8443/ws/v5/public');
      backupWs = ws;
      ws.onopen = () => {
        if (closed) return;
        ws.send(JSON.stringify({ op: 'subscribe', args: [{ channel: 'tickers', instId }] }));
      };
      ws.onmessage = (ev) => {
        if (closed) return;
        try {
          const msg = JSON.parse(String(ev.data));
          const row = msg?.data?.[0];
          if (!row?.last) return;
          const rawLast = Number(row.last);
          const rawOpen = Number(row.open24h || rawLast);
          if (!Number.isFinite(rawLast) || rawLast <= 0) return;
          const price = invert ? 1 / rawLast : rawLast;
          const open24 = invert && rawOpen > 0 ? 1 / rawOpen : rawOpen;
          const chg = open24 > 0 ? ((price - open24) / open24) * 100 : undefined;
          receivedWsTick = true;
          safeEmit({
            symbol: fullSymbol,
            price,
            timeSec: Math.floor(Number(row.ts || Date.now()) / 1000),
            bid: row.bidPx ? (invert ? 1 / Number(row.askPx || row.bidPx) : Number(row.bidPx)) : undefined,
            ask: row.askPx ? (invert ? 1 / Number(row.bidPx || row.askPx) : Number(row.askPx)) : undefined,
            changePct: chg,
            source: 'OKX Real-Time WS',
            isWebSocket: true,
          });
        } catch {}
      };
      ws.onclose = () => {
        if (!closed && !receivedWsTick) {
          startRestFallback();
        }
      };
    } catch {}
  };

  // --- B. Binance Vision WebSocket (@kline + instant sub-second updates) ---
  const connectBinanceWs = (binStreamSym: string, onFail?: () => void) => {
    if (closed) return;
    const binIv = mapIntervalToBinance(interval);
    let gotTick = false;
    try {
      const ws = new WebSocket(
        `wss://data-stream.binance.vision/ws/${binStreamSym.toLowerCase()}@kline_${binIv}`
      );
      activeWs = ws;
      const watchdog = window.setTimeout(() => {
        if (!closed && !gotTick) {
          try {
            ws.close();
          } catch {}
          if (onFail) onFail();
        }
      }, 4500);

      ws.onmessage = (ev) => {
        if (closed) return;
        try {
          const msg = JSON.parse(String(ev.data));
          const k = msg?.k;
          if (!k?.c) return;
          gotTick = true;
          receivedWsTick = true;
          window.clearTimeout(watchdog);
          safeEmit({
            symbol: fullSymbol,
            price: Number(k.c),
            open: Number(k.o),
            high: Number(k.h),
            low: Number(k.l),
            volume: Number(k.v || 0),
            timeSec: Math.floor(Number(msg.E || Date.now()) / 1000),
            source: 'Binance Real-Time WS',
            isWebSocket: true,
          });
        } catch {}
      };
      ws.onerror = () => {
        window.clearTimeout(watchdog);
        if (!closed && !gotTick && onFail) onFail();
      };
      ws.onclose = () => {
        window.clearTimeout(watchdog);
        if (!closed && gotTick) {
          reconnectTimer = window.setTimeout(() => connectBinanceWs(binStreamSym, onFail), 3000);
        }
      };
    } catch {
      if (onFail) onFail();
    }
  };

  // --- C. Kraken WebSocket v2 (LIVE sub-second Forex Bid/Ask/Last + 2-Leg G10 Crosses!) ---
  const connectKrakenFxWs = (
    symbols: string[],
    crossDef?: { leg1: string; leg2: string; op: 'mul' | 'div' },
    onFail?: () => void
  ) => {
    if (closed) return;
    let gotTick = false;
    const legPrices: Record<string, { mid: number; chg?: number }> = {};

    try {
      const ws = new WebSocket('wss://ws.kraken.com/v2');
      activeWs = ws;
      const watchdog = window.setTimeout(() => {
        if (!closed && !gotTick) {
          try {
            ws.close();
          } catch {}
          if (onFail) onFail();
        }
      }, 5000);

      ws.onopen = () => {
        if (closed) return;
        ws.send(
          JSON.stringify({
            method: 'subscribe',
            params: { channel: 'ticker', symbol: symbols },
          })
        );
      };

      ws.onmessage = (ev) => {
        if (closed) return;
        try {
          const msg = JSON.parse(String(ev.data));
          if (msg.channel !== 'ticker' || !Array.isArray(msg.data)) return;
          for (const item of msg.data) {
            const sym = String(item.symbol || '');
            const bid = Number(item.bid);
            const ask = Number(item.ask);
            const last = Number(item.last);
            const mid = Number.isFinite(bid) && Number.isFinite(ask) && bid > 0 && ask > 0
              ? (bid + ask) / 2
              : last;
            if (!Number.isFinite(mid) || mid <= 0) continue;

            if (!crossDef) {
              gotTick = true;
              receivedWsTick = true;
              window.clearTimeout(watchdog);
              safeEmit({
                symbol: fullSymbol,
                price: mid,
                bid: Number.isFinite(bid) ? bid : undefined,
                ask: Number.isFinite(ask) ? ask : undefined,
                changePct: Number.isFinite(Number(item.change_pct)) ? Number(item.change_pct) : undefined,
                timeSec: Math.floor(Date.now() / 1000),
                source: 'Forex Real-Time WS',
                isWebSocket: true,
              });
            } else {
              legPrices[sym] = {
                mid,
                chg: Number.isFinite(Number(item.change_pct)) ? Number(item.change_pct) : undefined,
              };
              const p1 = legPrices[crossDef.leg1]?.mid;
              const p2 = legPrices[crossDef.leg2]?.mid;
              if (p1 && p2 && p2 > 0) {
                gotTick = true;
                receivedWsTick = true;
                window.clearTimeout(watchdog);
                const price = crossDef.op === 'mul' ? p1 * p2 : p1 / p2;
                const c1 = legPrices[crossDef.leg1]?.chg ?? 0;
                const c2 = legPrices[crossDef.leg2]?.chg ?? 0;
                const chg = crossDef.op === 'mul' ? c1 + c2 : c1 - c2;
                safeEmit({
                  symbol: fullSymbol,
                  price,
                  changePct: chg,
                  timeSec: Math.floor(Date.now() / 1000),
                  source: 'Forex Cross Real-Time WS',
                  isWebSocket: true,
                });
              }
            }
          }
        } catch {}
      };
      ws.onerror = () => {
        window.clearTimeout(watchdog);
        if (!closed && !gotTick && onFail) onFail();
      };
      ws.onclose = () => {
        window.clearTimeout(watchdog);
        if (!closed && gotTick) {
          reconnectTimer = window.setTimeout(() => connectKrakenFxWs(symbols, crossDef, onFail), 3000);
        }
      };
    } catch {
      if (onFail) onFail();
    }
  };

  // --- D. Fast Live REST Poller (MOEX ISS 2.5s RF-native / Express 3s / Multi-provider FX) ---
  const startRestFallback = () => {
    if (closed || pollTimer !== null) return;

    const pollOnce = async () => {
      if (closed) return;
      try {
        // 1. Express backend real-time quote (US Stocks, ETFs, Indices, Futures, FX!)
        if (!isStaticHosting()) {
          const resp = await fetch('/api/quotes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ symbols: [fullSymbol] }),
          });
          if (resp.ok) {
            const d = await resp.json();
            const q = d?.quotes?.[fullSymbol];
            if (q?.close > 0) {
              safeEmit({
                symbol: fullSymbol,
                price: Number(q.close),
                changePct: typeof q.change === 'number' ? q.change : undefined,
                timeSec: Math.floor(Date.now() / 1000),
                source: 'TradingView Live Quote',
                isWebSocket: false,
              });
              return;
            }
          }
        }

        // 2. MOEX ISS Russian Stocks / Indices / CNYRUB_TOM (2.5s real-time, Russia-native!)
        if (ex === 'RUS' || ex === 'MOEX' || ticker === 'CNYRUB') {
          const isCny = ticker === 'CNYRUB';
          const isIdx = ticker === 'IRUS' || ticker === 'IMOEX' || ticker === 'RTSI' || ticker === 'RGBI';
          const sec = isCny ? 'CNYRUB_TOM' : ticker === 'IRUS' ? 'IMOEX' : ticker;
          const url = isCny
            ? `https://iss.moex.com/iss/engines/currency/markets/selt/boards/CETS/securities/${sec}.json?iss.meta=off&iss.only=marketdata&marketdata.columns=LAST,LASTTOPREVPRICE`
            : isIdx
            ? `https://iss.moex.com/iss/engines/stock/markets/index/securities/${sec}.json?iss.meta=off&iss.only=marketdata&marketdata.columns=CURRENTVALUE,LASTCHANGEPRC`
            : `https://iss.moex.com/iss/engines/stock/markets/shares/boards/TQBR/securities/${sec}.json?iss.meta=off&iss.only=marketdata&marketdata.columns=LAST,LASTTOPREVPRICE`;
          const resp = await fetch(url);
          if (resp.ok) {
            const d = await resp.json();
            const row = d?.marketdata?.data?.[0];
            if (row && Number(row[0]) > 0) {
              safeEmit({
                symbol: fullSymbol,
                price: Number(row[0]),
                changePct: Number.isFinite(Number(row[1])) ? Number(row[1]) : undefined,
                timeSec: Math.floor(Date.now() / 1000),
                source: 'MOEX Real-Time',
                isWebSocket: false,
              });
              return;
            }
          }
        }

        // 3. OKX REST fast ticker failover (RF without VPN)
        const bq = getCryptoBaseQuote(cleanBin);
        if (bq) {
          const instId = `${bq.base}-${bq.quote === 'USD' ? 'USDT' : bq.quote}`;
          const r = await fetch(`https://www.okx.com/api/v5/market/ticker?instId=${encodeURIComponent(instId)}`);
          if (r.ok) {
            const d = await r.json();
            const row = d?.data?.[0];
            if (row?.last) {
              const last = Number(row.last);
              const open = Number(row.open24h || last);
              safeEmit({
                symbol: fullSymbol,
                price: last,
                changePct: open > 0 ? ((last - open) / open) * 100 : undefined,
                timeSec: Math.floor(Date.now() / 1000),
                source: 'OKX Live',
                isWebSocket: false,
              });
              return;
            }
          }
        }
      } catch {}
    };

    pollOnce();
    pollTimer = window.setInterval(pollOnce, ex === 'RUS' || ex === 'MOEX' ? 2500 : 3000);
  };

  // ==================== ROUTING LOGIC ====================
  const isCrypto =
    ['BINANCE', 'OKX', 'BYBIT', 'COINBASE', 'KRAKEN', 'GATEIO', 'KUCOIN', 'MEXC', 'BITGET', 'CRYPTO', 'HYPERLIQUID'].includes(ex) ||
    ticker.endsWith('USDT') ||
    ticker.endsWith('USDC');

  if (ex === 'RUS' || ex === 'MOEX' || ticker === 'CNYRUB') {
    startRestFallback();
  } else if (KRAKEN_WS_FX[ticker]) {
    // Direct Forex / Spot Gold via Kraken v2 WS (sub-second Bid/Ask/Last!) -> fallback Binance/OKX WS
    const fallbackToOther = () => {
      if (BINANCE_WS_FX[ticker]) {
        connectBinanceWs(BINANCE_WS_FX[ticker], () => {
          if (OKX_WS_FX[ticker]) connectOkxWs(OKX_WS_FX[ticker].instId, OKX_WS_FX[ticker].invert);
          else startRestFallback();
        });
      } else if (OKX_WS_FX[ticker]) {
        connectOkxWs(OKX_WS_FX[ticker].instId, OKX_WS_FX[ticker].invert);
      } else {
        startRestFallback();
      }
    };
    connectKrakenFxWs([KRAKEN_WS_FX[ticker]], undefined, fallbackToOther);
  } else if (KRAKEN_WS_CROSSES[ticker]) {
    // Live 2-leg G10 Forex Cross via Kraken v2 WS (GBPJPY, AUDJPY, EURCHF, GBPCHF, EURAUD...)
    const def = KRAKEN_WS_CROSSES[ticker];
    connectKrakenFxWs([def.leg1, def.leg2], def, startRestFallback);
  } else if (BINANCE_WS_FX[ticker]) {
    connectBinanceWs(BINANCE_WS_FX[ticker], () => {
      if (OKX_WS_FX[ticker]) connectOkxWs(OKX_WS_FX[ticker].instId, OKX_WS_FX[ticker].invert);
      else startRestFallback();
    });
  } else if (OKX_WS_FX[ticker]) {
    connectOkxWs(OKX_WS_FX[ticker].instId, OKX_WS_FX[ticker].invert);
  } else if (isCrypto) {
    const bq = getCryptoBaseQuote(cleanBin);
    // Primary: Binance Vision WS -> automatic failover to OKX WS (works in RF without VPN!) -> REST poll
    connectBinanceWs(cleanBin, () => {
      if (bq) {
        connectOkxWs(`${bq.base}-${bq.quote === 'USD' ? 'USDT' : bq.quote}`);
      } else {
        startRestFallback();
      }
    });
  } else {
    // US Stocks, ETFs, Indices, Futures, Exotic FX
    startRestFallback();
  }

  return () => {
    closed = true;
    cleanupWs();
    if (pollTimer !== null) window.clearInterval(pollTimer);
    if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
  };
}
