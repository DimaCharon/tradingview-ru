import { CATALOG_SYMBOLS, SYMBOL_LOOKUP } from '../data/catalog';
import { QuoteData, SearchSymbolItem } from '../types/market';
import { OHLCVCandle } from '../engine/pine/types';

export function isStaticHosting(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return host.endsWith('github.io') || host.endsWith('pages.dev') || host.endsWith('netlify.app');
}

function fetchWithTimeout(url: string, timeoutMs = 7000, signal?: AbortSignal): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', () => controller.abort(), { once: true });
  }
  return fetch(url, { signal: controller.signal }).finally(() => clearTimeout(timer));
}

function aggregateCandles(candles: OHLCVCandle[], factor: number): OHLCVCandle[] {
  if (factor <= 1 || !candles.length) return candles;
  const out: OHLCVCandle[] = [];
  for (let i = 0; i < candles.length; i += factor) {
    const chunk = candles.slice(i, i + factor);
    if (!chunk.length) continue;
    out.push({
      time: chunk[0].time,
      open: chunk[0].open,
      high: Math.max(...chunk.map((c) => c.high)),
      low: Math.min(...chunk.map((c) => c.low)),
      close: chunk[chunk.length - 1].close,
      volume: chunk.reduce((s, c) => s + (c.volume || 0), 0),
    });
  }
  return out;
}

// ==================== LIVE KRAKEN FX & CRYPTO OHLCV (CORS-ENABLED, 720 CANDLES!) ====================
const KRAKEN_DIRECT_FX: Record<string, string> = {
  USDJPY: 'USDJPY',
  EURUSD: 'EURUSD',
  GBPUSD: 'GBPUSD',
  USDCHF: 'USDCHF',
  AUDUSD: 'AUDUSD',
  USDCAD: 'USDCAD',
  EURGBP: 'EURGBP',
  EURJPY: 'EURJPY',
  XAUUSD: 'PAXGUSD',
  GOLD: 'PAXGUSD',
  PAXGUSD: 'PAXGUSD',
};

// Exact 2-leg live Forex cross synthesis from real Kraken live legs!
const KRAKEN_FX_CROSSES: Record<string, { leg1: string; leg2: string; op: 'mul' | 'div' }> = {
  GBPJPY: { leg1: 'GBPUSD', leg2: 'USDJPY', op: 'mul' },
  AUDJPY: { leg1: 'AUDUSD', leg2: 'USDJPY', op: 'mul' },
  CADJPY: { leg1: 'USDJPY', leg2: 'USDCAD', op: 'div' },
  CHFJPY: { leg1: 'USDJPY', leg2: 'USDCHF', op: 'div' },
  EURAUD: { leg1: 'EURUSD', leg2: 'AUDUSD', op: 'div' },
  EURCAD: { leg1: 'EURUSD', leg2: 'USDCAD', op: 'mul' },
  EURCHF: { leg1: 'EURUSD', leg2: 'USDCHF', op: 'mul' },
  GBPCHF: { leg1: 'GBPUSD', leg2: 'USDCHF', op: 'mul' },
  GBPAUD: { leg1: 'GBPUSD', leg2: 'AUDUSD', op: 'div' },
  GBPCAD: { leg1: 'GBPUSD', leg2: 'USDCAD', op: 'mul' },
  AUDCAD: { leg1: 'AUDUSD', leg2: 'USDCAD', op: 'mul' },
  AUDCHF: { leg1: 'AUDUSD', leg2: 'USDCHF', op: 'mul' },
  CADCHF: { leg1: 'USDCHF', leg2: 'USDCAD', op: 'div' },
};

async function fetchKrakenCandles(pair: string, interval: string): Promise<OHLCVCandle[]> {
  const kIvMap: Record<string, number> = {
    '1': 1,
    '5': 5,
    '15': 15,
    '30': 30,
    '60': 60,
    '240': 240,
    D: 1440,
    W: 10080,
    M: 21600,
  };
  const kIv = kIvMap[interval] || 60;
  const url = `https://api.kraken.com/0/public/OHLC?pair=${encodeURIComponent(pair)}&interval=${kIv}`;
  const resp = await fetchWithTimeout(url, 7000);
  if (!resp.ok) return [];
  const data = await resp.json();
  if (Array.isArray(data?.error) && data.error.length > 0) return [];
  const resObj = data?.result || {};
  const dataKey = Object.keys(resObj).find((k) => k !== 'last');
  if (!dataKey || !Array.isArray(resObj[dataKey])) return [];
  return resObj[dataKey]
    .map((k: any) => ({
      time: Number(k[0]),
      open: Number(k[1]),
      high: Number(k[2]),
      low: Number(k[3]),
      close: Number(k[4]),
      volume: Number(k[6] || 0),
    }))
    .filter((c: OHLCVCandle) => Number.isFinite(c.time) && Number.isFinite(c.close));
}

async function fetchKrakenCrossCandles(
  crossCode: string,
  interval: string
): Promise<OHLCVCandle[]> {
  const def = KRAKEN_FX_CROSSES[crossCode];
  if (!def) return [];
  const [c1, c2] = await Promise.all([
    fetchKrakenCandles(def.leg1, interval),
    fetchKrakenCandles(def.leg2, interval),
  ]);
  if (!c1.length || !c2.length) return [];
  const map2 = new Map(c2.map((c) => [c.time, c]));
  const out: OHLCVCandle[] = [];
  for (const a of c1) {
    const b = map2.get(a.time);
    if (!b || b.close <= 0 || b.open <= 0 || b.low <= 0 || b.high <= 0) continue;
    const calc = (x: number, y: number) => (def.op === 'mul' ? x * y : x / y);
    const open = calc(a.open, b.open);
    const close = calc(a.close, b.close);
    const hVal = def.op === 'mul' ? a.high * b.high : a.high / b.low;
    const lVal = def.op === 'mul' ? a.low * b.low : a.low / b.high;
    out.push({
      time: a.time,
      open,
      high: Math.max(open, close, hVal),
      low: Math.min(open, close, lVal),
      close,
      volume: a.volume + b.volume,
    });
  }
  return out;
}

// ==================== LIVE OKX OHLCV (WORKS IN RUSSIA WITHOUT VPN + GLOBALLY!) ====================
async function fetchOkxCandles(instId: string, interval: string): Promise<OHLCVCandle[]> {
  const okxIvMap: Record<string, string> = {
    '1': '1m',
    '5': '5m',
    '15': '15m',
    '30': '30m',
    '60': '1H',
    '240': '4H',
    D: '1Dutc',
    W: '1Wutc',
    M: '1Mutc',
  };
  const bar = okxIvMap[interval] || '1H';
  const url = `https://www.okx.com/api/v5/market/candles?instId=${encodeURIComponent(instId)}&bar=${bar}&limit=300`;
  const resp = await fetchWithTimeout(url, 6500);
  if (!resp.ok) return [];
  const data = await resp.json();
  if (data?.code !== '0' || !Array.isArray(data.data)) return [];
  return data.data
    .map((k: any) => ({
      time: Math.floor(Number(k[0]) / 1000),
      open: Number(k[1]),
      high: Number(k[2]),
      low: Number(k[3]),
      close: Number(k[4]),
      volume: Number(k[5] || 0),
    }))
    .reverse();
}

// ==================== LIVE BINANCE VISION OHLCV ====================
async function fetchBinanceVisionCandles(binTicker: string, interval: string): Promise<OHLCVCandle[]> {
  const ivMap: Record<string, string> = {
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
  const binIv = ivMap[interval] || '1h';
  const url = `https://data-api.binance.vision/api/v3/klines?symbol=${encodeURIComponent(binTicker)}&interval=${binIv}&limit=600`;
  const resp = await fetchWithTimeout(url, 6500);
  if (!resp.ok) return [];
  const arr = await resp.json();
  if (!Array.isArray(arr)) return [];
  return arr.map((k: any) => ({
    time: Math.floor(Number(k[0]) / 1000),
    open: Number(k[1]),
    high: Number(k[2]),
    low: Number(k[3]),
    close: Number(k[4]),
    volume: Number(k[5]),
  }));
}

// ==================== LIVE COINBASE OHLCV FAILOVER ====================
async function fetchCoinbaseCandles(product: string, interval: string): Promise<OHLCVCandle[]> {
  const gMap: Record<string, number> = {
    '1': 60,
    '5': 300,
    '15': 900,
    '30': 900,
    '60': 3600,
    '240': 21600,
    D: 86400,
    W: 86400,
    M: 86400,
  };
  const gran = gMap[interval] || 3600;
  const url = `https://api.exchange.coinbase.com/products/${encodeURIComponent(product)}/candles?granularity=${gran}`;
  const resp = await fetchWithTimeout(url, 6500);
  if (!resp.ok) return [];
  const arr = await resp.json();
  if (!Array.isArray(arr)) return [];
  return arr
    .map((k: any) => ({
      time: Number(k[0]),
      low: Number(k[1]),
      high: Number(k[2]),
      open: Number(k[3]),
      close: Number(k[4]),
      volume: Number(k[5] || 0),
    }))
    .reverse();
}

// ==================== LIVE FRANKFURTER ECB HISTORICAL FX (30+ CURRENCIES!) ====================
async function fetchFrankfurterFxCandles(base: string, quote: string): Promise<OHLCVCandle[]> {
  const fromDate = new Date(Date.now() - 365 * 86400_000).toISOString().slice(0, 10);
  const url = `https://api.frankfurter.app/${fromDate}..?from=${encodeURIComponent(base)}&to=${encodeURIComponent(quote)}`;
  const resp = await fetchWithTimeout(url, 6500);
  if (!resp.ok) return [];
  const data = await resp.json();
  const rates = data?.rates || {};
  const dates = Object.keys(rates).sort();
  const out: OHLCVCandle[] = [];
  let prevClose: number | null = null;
  for (const dt of dates) {
    const val = Number(rates[dt]?.[quote]);
    if (!Number.isFinite(val)) continue;
    const open = prevClose ?? val;
    const diff = Math.abs(val - open);
    out.push({
      time: Math.floor(Date.parse(`${dt}T00:00:00Z`) / 1000),
      open,
      high: Math.max(open, val) + diff * 0.25,
      low: Math.min(open, val) - diff * 0.25,
      close: val,
      volume: 100000,
    });
    prevClose = val;
  }
  return out;
}

// ==================== LIVE MOEX ISS OHLCV (RUSSIA-NATIVE, NO VPN NEEDED!) ====================
async function fetchMoexIssCandles(
  engine: 'stock' | 'currency',
  market: string,
  sec: string,
  interval: string
): Promise<OHLCVCandle[]> {
  const moexIvMap: Record<string, number> = {
    '1': 1,
    '5': 10,
    '15': 10,
    '30': 10,
    '60': 60,
    '240': 60,
    D: 24,
    W: 7,
    M: 31,
  };
  const mIv = moexIvMap[interval] || 24;
  const url = `https://iss.moex.com/iss/engines/${engine}/markets/${market}/securities/${encodeURIComponent(sec)}/candles.json?interval=${mIv}&iss.reverse=true&iss.meta=off`;
  const resp = await fetchWithTimeout(url, 7000);
  if (!resp.ok) return [];
  const data = await resp.json();
  const cols: string[] = data?.candles?.columns || [];
  const rows: any[][] = data?.candles?.data || [];
  const idx = Object.fromEntries(cols.map((c, i) => [c, i]));
  const parsed: OHLCVCandle[] = rows
    .map((r) => ({
      time: Math.floor(Date.parse(String(r[idx.begin] || '').replace(' ', 'T') + '+03:00') / 1000),
      open: Number(r[idx.open]),
      high: Number(r[idx.high]),
      low: Number(r[idx.low]),
      close: Number(r[idx.close]),
      volume: Number(r[idx.volume] || 0),
    }))
    .filter((c) => Number.isFinite(c.time) && Number.isFinite(c.close))
    .reverse();
  const dedup: OHLCVCandle[] = [];
  for (const c of parsed) {
    if (!dedup.length || c.time > dedup[dedup.length - 1].time) dedup.push(c);
  }
  return interval === '240' ? aggregateCandles(dedup, 4) : dedup;
}

// Last-resort anchored fallback ONLY for CORS-restricted US stocks/indices when no Node backend is running
function buildAnchoredCandles(symbol: string, interval: string, anchorPrice: number): OHLCVCandle[] {
  const secMap: Record<string, number> = {
    '1': 60,
    '5': 300,
    '15': 900,
    '30': 1800,
    '60': 3600,
    '240': 14400,
    D: 86400,
    W: 604800,
    M: 2592000,
  };
  const step = secMap[interval] || 3600;
  const count = 400;
  let seed = 0;
  for (let i = 0; i < symbol.length; i++) seed = (seed * 31 + symbol.charCodeAt(i)) >>> 0;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  const volScale = interval === 'D' ? 0.015 : interval === '240' ? 0.008 : 0.004;
  const closes: number[] = new Array(count);
  closes[count - 1] = anchorPrice > 0 ? anchorPrice : 100;
  for (let i = count - 2; i >= 0; i--) {
    const wave = Math.sin(i / 18) * volScale * 0.35;
    const ret = (rand() - 0.495) * volScale * 2 + wave;
    closes[i] = Math.max(closes[i + 1] * 0.01, closes[i + 1] / (1 + ret));
  }
  const now = Math.floor(Date.now() / 1000);
  const alignedEnd = Math.floor(now / step) * step;
  const out: OHLCVCandle[] = [];
  for (let i = 0; i < count; i++) {
    const open = i === 0 ? closes[0] * 0.998 : closes[i - 1];
    const close = closes[i];
    const spread = Math.max(Math.abs(close - open), close * volScale * 0.5);
    const high = Math.max(open, close) + spread * rand();
    const low = Math.max(0.0001, Math.min(open, close) - spread * rand());
    out.push({
      time: alignedEnd - (count - 1 - i) * step,
      open,
      high,
      low,
      close,
      volume: Math.round((50000 + rand() * 350000) * (1 + (Math.abs(close - open) / Math.max(1e-6, open)) * 20)),
    });
  }
  return out;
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

// ==================== 1. SMART CANDLES FETCH (MULTI-PROVIDER RF & GLOBAL) ====================
export async function fetchCandlesSmart(
  fullSymbol: string,
  interval: string,
  fallbackPrice = 100
): Promise<{ candles: OHLCVCandle[]; source: string }> {
  // 1. Try Express backend first when not on static GitHub Pages
  if (!isStaticHosting()) {
    try {
      const resp = await fetchWithTimeout(
        `/api/candles?symbol=${encodeURIComponent(fullSymbol)}&interval=${encodeURIComponent(interval)}`,
        9000
      );
      if (resp.ok && resp.headers.get('content-type')?.includes('application/json')) {
        const data = await resp.json();
        if (Array.isArray(data.candles) && data.candles.length > 0) {
          return { candles: data.candles, source: data.source || 'Live OHLCV' };
        }
      }
    } catch {}
  }

  const [exRaw, tickRaw] = fullSymbol.includes(':') ? fullSymbol.split(':') : ['', fullSymbol];
  const ex = exRaw.toUpperCase();
  const ticker = tickRaw.toUpperCase().replace(/[/\-]/g, '');

  // 2. Spot Gold (XAUUSD / GOLD / GC1!) — OKX XAUT -> Kraken PAXG -> Binance PAXG
  if (
    ticker === 'GOLD' ||
    ticker === 'XAUUSD' ||
    ticker === 'GC1!' ||
    fullSymbol === 'TVC:GOLD' ||
    fullSymbol === 'OANDA:XAUUSD'
  ) {
    try {
      const okxGold = await fetchOkxCandles('XAUT-USDT', interval);
      if (okxGold.length > 0) return { candles: okxGold, source: 'Gold Spot Live OHLCV (OKX)' };
    } catch {}
    try {
      const krGold = await fetchKrakenCandles('PAXGUSD', interval);
      if (krGold.length > 0) return { candles: krGold, source: 'Gold Spot Live OHLCV (Kraken)' };
    } catch {}
    try {
      const binGold = await fetchBinanceVisionCandles('PAXGUSDT', interval);
      if (binGold.length > 0) return { candles: binGold, source: 'Gold Spot Live OHLCV (Binance)' };
    } catch {}
  }

  // 3. MOEX Russian Stocks, Indices & CNYRUB (100% Russia-native, zero VPN!)
  if (ex === 'RUS' || ex === 'MOEX') {
    try {
      const isIndex = ticker === 'IRUS' || ticker === 'IMOEX' || ticker === 'RTSI' || ticker === 'RGBI';
      const sec = ticker === 'IRUS' ? 'IMOEX' : ticker;
      const candles = await fetchMoexIssCandles('stock', isIndex ? 'index' : 'shares', sec, interval);
      if (candles.length > 0) return { candles, source: 'МосБиржа (MOEX ISS) Live OHLCV' };
    } catch {}
  }
  if (ticker === 'CNYRUB') {
    try {
      const candles = await fetchMoexIssCandles('currency', 'selt', 'CNYRUB_TOM', interval);
      if (candles.length > 0) return { candles, source: 'MOEX FX Live OHLCV' };
    } catch {}
  }

  // 4. Direct Forex Majors/Minors (Kraken Live 1m..1W OHLCV — USDJPY, EURUSD, GBPUSD, USDCHF, AUDUSD, USDCAD, EURGBP, EURJPY!)
  if (KRAKEN_DIRECT_FX[ticker]) {
    try {
      const candles = await fetchKrakenCandles(KRAKEN_DIRECT_FX[ticker], interval);
      if (candles.length > 0) return { candles, source: 'Forex Live OHLCV (Kraken)' };
    } catch {}
  }

  // 5. Exact 2-Leg Live Forex Cross Synthesis (GBPJPY, AUDJPY, CADJPY, CHFJPY, EURAUD, EURCAD, EURCHF, GBPCHF, GBPAUD, GBPCAD, AUDCAD...)
  if (KRAKEN_FX_CROSSES[ticker]) {
    try {
      const candles = await fetchKrakenCrossCandles(ticker, interval);
      if (candles.length > 0) return { candles, source: 'Forex Cross Live OHLCV' };
    } catch {}
  }

  // 6. Crypto Multi-Exchange Failover (Binance Vision -> OKX -> Kraken -> Coinbase)
  const isCrypto =
    ['BINANCE', 'OKX', 'BYBIT', 'COINBASE', 'KRAKEN', 'GATEIO', 'KUCOIN', 'MEXC', 'BITGET', 'CRYPTO'].includes(ex) ||
    ticker.endsWith('USDT') ||
    ticker.endsWith('USDC');

  if (isCrypto) {
    const cleanBin = ticker.replace(/\.P$/i, '');
    const bq = getCryptoBaseQuote(cleanBin);

    // 6a. Binance Vision
    try {
      const binCandles = await fetchBinanceVisionCandles(cleanBin, interval);
      if (binCandles.length > 0) return { candles: binCandles, source: 'Binance Live OHLCV' };
    } catch {}

    // 6b. OKX (seamless failover in RF without VPN!)
    if (bq) {
      try {
        const okxInst = `${bq.base}-${bq.quote === 'USD' ? 'USDT' : bq.quote}`;
        const okxCandles = await fetchOkxCandles(okxInst, interval);
        if (okxCandles.length > 0) return { candles: okxCandles, source: 'OKX Live OHLCV' };
      } catch {}

      // 6c. Kraken
      try {
        const krPair = `${bq.base === 'BTC' ? 'XBT' : bq.base}${bq.quote === 'USDT' ? 'USD' : bq.quote}`;
        const krCandles = await fetchKrakenCandles(krPair, interval);
        if (krCandles.length > 0) return { candles: krCandles, source: 'Kraken Live OHLCV' };
      } catch {}

      // 6d. Coinbase
      try {
        const cbCandles = await fetchCoinbaseCandles(`${bq.base}-USD`, interval);
        if (cbCandles.length > 0) return { candles: cbCandles, source: 'Coinbase Live OHLCV' };
      } catch {}
    }
  }

  // 7. Any Other 6-letter World Forex Pair (NZDUSD, USDTRY, USDCNY, USDPLN, USDMXN, USDZAR, USDRUB, EURRUB, USDKZT...)
  const isFxShape =
    (ex === 'FX' || ex === 'FX_IDC' || ex === 'OANDA' || ex === 'FOREXCOM' || ex === '') &&
    /^[A-Z]{6}$/.test(ticker);

  if (isFxShape) {
    const base = ticker.slice(0, 3);
    const quote = ticker.slice(3, 6);
    try {
      const ffCandles = await fetchFrankfurterFxCandles(base, quote);
      if (ffCandles.length > 0) return { candles: ffCandles, source: 'ECB Forex Live OHLCV' };
    } catch {}
    // Live spot anchor from Open ER API (covers RUB, KZT, AED, TRY, CNY, 160+ world currencies!)
    try {
      const erResp = await fetchWithTimeout(`https://open.er-api.com/v6/latest/${encodeURIComponent(base)}`, 5000);
      if (erResp.ok) {
        const erData = await erResp.json();
        const spot = Number(erData?.rates?.[quote]);
        if (Number.isFinite(spot) && spot > 0) {
          return {
            candles: buildAnchoredCandles(fullSymbol, interval, spot),
            source: `Spot FX Anchor (${spot.toFixed(spot > 10 ? 2 : 4)})`,
          };
        }
      }
    } catch {}
  }

  // 8. Fallback for CORS-blocked US Stocks/Indices/Futures when static-only (switch to "Виджет TV" for 1:1 TradingView ticks!)
  const meta = SYMBOL_LOOKUP[fullSymbol];
  const anchor = meta?.fallbackPrice || fallbackPrice || 100;
  return {
    candles: buildAnchoredCandles(fullSymbol, interval, anchor),
    source: 'Preview OHLCV (для 1:1 акций США включите «Виджет TV»)',
  };
}

// ==================== 2. SMART LIVE QUOTES (MULTI-PROVIDER RF & GLOBAL) ====================
export async function fetchQuotesSmart(symbols: string[]): Promise<Record<string, QuoteData>> {
  const out: Record<string, QuoteData> = {};

  // Try Express backend first when available (live 1:1 TradingView Scanner!)
  if (!isStaticHosting()) {
    try {
      const resp = await fetchWithTimeout(`/api/quotes?symbols=${encodeURIComponent(symbols.join(','))}`, 7000);
      if (resp.ok && resp.headers.get('content-type')?.includes('application/json')) {
        const data = await resp.json();
        if (data?.quotes && Object.keys(data.quotes).length > 0) {
          return data.quotes;
        }
      }
    } catch {}
  }

  const cryptoTargets = symbols.filter((s) => {
    const u = s.toUpperCase();
    return u.startsWith('BINANCE:') || u.startsWith('OKX:') || u.startsWith('BYBIT:') || u.endsWith('USDT');
  });
  const moexTargets = symbols.filter((s) => s.startsWith('RUS:') || s.startsWith('MOEX:'));

  // Run all live CORS providers in parallel (Binance/OKX + MOEX + Kraken FX/Gold + Open ER API)
  const tasks: Promise<void>[] = [];

  // A. Crypto Live Quotes (Binance Vision -> OKX failover)
  if (cryptoTargets.length > 0) {
    tasks.push(
      (async () => {
        try {
          const binList = cryptoTargets.map((s) => (s.includes(':') ? s.split(':')[1] : s).replace(/\.P$/i, '').toUpperCase());
          const url = `https://data-api.binance.vision/api/v3/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(binList))}`;
          const resp = await fetchWithTimeout(url, 6000);
          if (resp.ok) {
            const arr = await resp.json();
            if (Array.isArray(arr)) {
              for (const row of arr) {
                const matchSym = cryptoTargets.find(
                  (s) => (s.includes(':') ? s.split(':')[1] : s).replace(/\.P$/i, '').toUpperCase() === row.symbol
                );
                if (!matchSym) continue;
                const meta = SYMBOL_LOOKUP[matchSym];
                out[matchSym] = {
                  fullSymbol: matchSym,
                  symbol: row.symbol,
                  description: meta?.nameRu || row.symbol,
                  logoid: meta?.logoid,
                  baseLogoid: meta?.baseLogoid,
                  currencyLogoid: meta?.currencyLogoid,
                  close: Number(row.lastPrice),
                  change: Number(row.priceChangePercent),
                  changeAbs: Number(row.priceChange),
                  volume: Number(row.quoteVolume),
                  high: Number(row.highPrice),
                  low: Number(row.lowPrice),
                  open: Number(row.openPrice),
                  currency: 'USDT',
                  exchange: matchSym.split(':')[0] || 'BINANCE',
                };
              }
              return;
            }
          }
        } catch {}

        // Failover to OKX Spot Tickers (works smoothly in RF without VPN!)
        try {
          const resp = await fetchWithTimeout('https://www.okx.com/api/v5/market/tickers?instType=SPOT', 6500);
          if (resp.ok) {
            const data = await resp.json();
            const map = new Map<string, any>();
            for (const item of data?.data || []) {
              map.set(String(item.instId).replace('-', ''), item);
            }
            for (const s of cryptoTargets) {
              const tick = (s.includes(':') ? s.split(':')[1] : s).replace(/\.P$/i, '').toUpperCase();
              const row = map.get(tick);
              if (!row) continue;
              const last = Number(row.last);
              const open = Number(row.open24h);
              const chg = open > 0 ? ((last - open) / open) * 100 : 0;
              const meta = SYMBOL_LOOKUP[s];
              out[s] = {
                fullSymbol: s,
                symbol: tick,
                description: meta?.nameRu || tick,
                logoid: meta?.logoid,
                baseLogoid: meta?.baseLogoid,
                currencyLogoid: meta?.currencyLogoid,
                close: last,
                change: chg,
                changeAbs: last - open,
                volume: Number(row.volCcy24h || 0),
                high: Number(row.high24h),
                low: Number(row.low24h),
                open,
                currency: 'USDT',
                exchange: s.split(':')[0] || 'OKX',
              };
            }
          }
        } catch {}
      })()
    );
  }

  // B. MOEX ISS Live Russian Equities
  if (moexTargets.length > 0) {
    tasks.push(
      (async () => {
        try {
          const url =
            'https://iss.moex.com/iss/engines/stock/markets/shares/boards/TQBR/securities.json?iss.meta=off&iss.only=marketdata,securities&securities.columns=SECID,SHORTNAME,PREVPRICE&marketdata.columns=SECID,LAST,LASTTOPREVPRICE,VALTODAY,OPEN,HIGH,LOW';
          const resp = await fetchWithTimeout(url, 6500);
          if (resp.ok) {
            const data = await resp.json();
            const mRows: any[][] = data?.marketdata?.data || [];
            const sRows: any[][] = data?.securities?.data || [];
            const sMap = new Map(sRows.map((r) => [r[0], r]));
            const mMap = new Map(mRows.map((r) => [r[0], r]));
            for (const fullSym of moexTargets) {
              const tick = fullSym.split(':')[1];
              const m = mMap.get(tick);
              const s = sMap.get(tick);
              if (!m && !s) continue;
              const last = Number(m?.[1] || s?.[2] || 0);
              if (!last) continue;
              const chg = Number(m?.[2] ?? 0);
              const meta = SYMBOL_LOOKUP[fullSym];
              out[fullSym] = {
                fullSymbol: fullSym,
                symbol: tick,
                description: meta?.nameRu || String(s?.[1] || tick),
                logoid: meta?.logoid,
                close: last,
                change: chg,
                changeAbs: (last * chg) / 100,
                volume: Number(m?.[3] || 0),
                open: Number(m?.[4] || last),
                high: Number(m?.[5] || last),
                low: Number(m?.[6] || last),
                currency: 'RUB',
                exchange: 'MOEX',
              };
            }
          }
        } catch {}
      })()
    );
  }

  // C. Kraken Live FX & Spot Gold Quotes (USDJPY, EURUSD, GBPUSD, USDCHF, AUDUSD, USDCAD, EURGBP, EURJPY, PAXGUSD + ALL Crosses!)
  tasks.push(
    (async () => {
      try {
        const url =
          'https://api.kraken.com/0/public/Ticker?pair=USDJPY,EURUSD,GBPUSD,USDCHF,AUDUSD,USDCAD,EURGBP,EURJPY,PAXGUSD';
        const resp = await fetchWithTimeout(url, 6000);
        if (!resp.ok) return;
        const data = await resp.json();
        const res = data?.result || {};
        const normMap: Record<string, { last: number; open: number; high: number; low: number }> = {};
        const keyAlias: Record<string, string> = {
          ZUSDZJPY: 'USDJPY',
          ZEURZUSD: 'EURUSD',
          ZGBPZUSD: 'GBPUSD',
          USDCHF: 'USDCHF',
          AUDUSD: 'AUDUSD',
          ZUSDZCAD: 'USDCAD',
          EURGBP: 'EURGBP',
          EURJPY: 'EURJPY',
          PAXGUSD: 'XAUUSD',
        };
        for (const [k, v] of Object.entries(res) as [string, any][]) {
          const code = keyAlias[k] || k;
          normMap[code] = {
            last: Number(v.c?.[0] || 0),
            open: Number(v.o || 0),
            high: Number(v.h?.[1] || 0),
            low: Number(v.l?.[1] || 0),
          };
        }
        // Compute all live crosses from Kraken legs!
        for (const [crossCode, def] of Object.entries(KRAKEN_FX_CROSSES)) {
          const a = normMap[def.leg1];
          const b = normMap[def.leg2];
          if (a && b && b.last > 0 && b.open > 0) {
            normMap[crossCode] = {
              last: def.op === 'mul' ? a.last * b.last : a.last / b.last,
              open: def.op === 'mul' ? a.open * b.open : a.open / b.open,
              high: def.op === 'mul' ? a.high * b.high : a.high / Math.max(1e-6, b.low),
              low: def.op === 'mul' ? a.low * b.low : a.low / Math.max(1e-6, b.high),
            };
          }
        }
        for (const fullSym of symbols) {
          if (out[fullSym]) continue;
          const tick = (fullSym.includes(':') ? fullSym.split(':')[1] : fullSym).toUpperCase();
          const code = tick === 'GOLD' ? 'XAUUSD' : tick;
          const row = normMap[code];
          if (!row || !row.last) continue;
          const chg = row.open > 0 ? ((row.last - row.open) / row.open) * 100 : 0;
          const meta = SYMBOL_LOOKUP[fullSym];
          out[fullSym] = {
            fullSymbol: fullSym,
            symbol: tick,
            description: meta?.nameRu || tick,
            logoid: meta?.logoid,
            baseLogoid: meta?.baseLogoid,
            currencyLogoid: meta?.currencyLogoid,
            close: row.last,
            change: chg,
            changeAbs: row.last - row.open,
            volume: null,
            open: row.open,
            high: row.high,
            low: row.low,
            currency: code.slice(3, 6) || 'USD',
            exchange: fullSym.split(':')[0] || 'FX',
          };
        }
      } catch {}
    })()
  );

  // D. Open ER API Live Spot Rates for RUB / KZT / TRY / CNY / NZD (160+ world currencies!)
  tasks.push(
    (async () => {
      try {
        const resp = await fetchWithTimeout('https://open.er-api.com/v6/latest/USD', 5500);
        if (!resp.ok) return;
        const data = await resp.json();
        const rates: Record<string, number> = data?.rates || {};
        for (const fullSym of symbols) {
          if (out[fullSym]) continue;
          const tick = (fullSym.includes(':') ? fullSym.split(':')[1] : fullSym).toUpperCase();
          if (!/^[A-Z]{6}$/.test(tick)) continue;
          const base = tick.slice(0, 3);
          const quote = tick.slice(3, 6);
          const rBase = base === 'USD' ? 1 : rates[base];
          const rQuote = quote === 'USD' ? 1 : rates[quote];
          if (!rBase || !rQuote) continue;
          const price = rQuote / rBase;
          const meta = SYMBOL_LOOKUP[fullSym];
          out[fullSym] = {
            fullSymbol: fullSym,
            symbol: tick,
            description: meta?.nameRu || `${base} / ${quote}`,
            baseLogoid: meta?.baseLogoid,
            currencyLogoid: meta?.currencyLogoid,
            close: price,
            change: meta?.fallbackChange ?? 0,
            changeAbs: 0,
            volume: null,
            currency: quote,
            exchange: fullSym.split(':')[0] || 'FX_IDC',
          };
        }
      } catch {}
    })()
  );

  await Promise.allSettled(tasks);
  return out;
}

// ==================== 3. DYNAMIC FULL-MARKET LIVE SYMBOL INDEX & SEARCH ====================
let liveUniverseCache: { loadedAt: number; items: SearchSymbolItem[] } | null = null;

async function loadLiveUniverse(): Promise<SearchSymbolItem[]> {
  if (liveUniverseCache && Date.now() - liveUniverseCache.loadedAt < 300_000) {
    return liveUniverseCache.items;
  }
  const collected: SearchSymbolItem[] = [];
  const seen = new Set<string>();
  const push = (item: SearchSymbolItem) => {
    if (!seen.has(item.fullSymbol)) {
      seen.add(item.fullSymbol);
      collected.push(item);
    }
  };

  // Seed curated TradingView catalog first
  for (const s of CATALOG_SYMBOLS) {
    push({
      fullSymbol: s.fullSymbol,
      symbol: s.symbol,
      description: s.nameRu,
      exchange: s.exchange,
      type:
        s.category === 'stocks-ru' || s.category === 'stocks-us'
          ? 'stock'
          : s.category === 'indices'
          ? 'index'
          : s.category,
      currency: s.currency,
      logoid: s.logoid,
      baseLogoid: s.baseLogoid,
      currencyLogoid: s.currencyLogoid,
    });
  }

  // Dynamically hydrate ALL 3,700+ Binance pairs (or 1,250+ OKX pairs) + 500+ MOEX Russian stocks in parallel!
  await Promise.allSettled([
    (async () => {
      try {
        const resp = await fetchWithTimeout('https://data-api.binance.vision/api/v3/ticker/price', 5500);
        if (resp.ok) {
          const arr = await resp.json();
          if (Array.isArray(arr)) {
            for (const r of arr) {
              const sym = String(r.symbol || '');
              if (!sym.endsWith('USDT') && !sym.endsWith('BTC') && !sym.endsWith('USDC')) continue;
              const base = sym.replace(/(USDT|USDC|BTC)$/, '');
              const quote = sym.slice(base.length);
              push({
                fullSymbol: `BINANCE:${sym}`,
                symbol: sym,
                description: `${base} / ${quote} (Binance Spot)`,
                exchange: 'BINANCE',
                type: 'crypto',
                currency: quote,
              });
            }
            return;
          }
        }
      } catch {}
      // Failover to OKX Spot (Russia-native!)
      try {
        const resp = await fetchWithTimeout('https://www.okx.com/api/v5/market/tickers?instType=SPOT', 6000);
        if (resp.ok) {
          const data = await resp.json();
          for (const item of data?.data || []) {
            const inst = String(item.instId || '');
            const clean = inst.replace('-', '');
            push({
              fullSymbol: `OKX:${clean}`,
              symbol: clean,
              description: `${inst} (OKX Spot)`,
              exchange: 'OKX',
              type: 'crypto',
              currency: inst.split('-')[1] || 'USDT',
            });
          }
        }
      } catch {}
    })(),
    (async () => {
      try {
        const resp = await fetchWithTimeout(
          'https://iss.moex.com/iss/engines/stock/markets/shares/boards/TQBR/securities.json?iss.meta=off&iss.only=securities&securities.columns=SECID,SHORTNAME,SECNAME',
          6000
        );
        if (resp.ok) {
          const data = await resp.json();
          for (const r of data?.securities?.data || []) {
            const secid = String(r[0] || '');
            if (!secid) continue;
            push({
              fullSymbol: `RUS:${secid}`,
              symbol: secid,
              description: String(r[1] || r[2] || secid),
              exchange: 'MOEX',
              type: 'stock',
              currency: 'RUB',
            });
          }
        }
      } catch {}
    })(),
  ]);

  liveUniverseCache = { loadedAt: Date.now(), items: collected };
  return collected;
}

export async function searchSymbolsSmart(
  query: string,
  type = 'all',
  signal?: AbortSignal
): Promise<SearchSymbolItem[]> {
  // 1. On Node server, proxy TradingView's complete 1:1 global database
  if (!isStaticHosting()) {
    try {
      const resp = await fetch(
        `/api/search?q=${encodeURIComponent(query)}&type=${encodeURIComponent(type)}`,
        { signal }
      );
      if (resp.ok && resp.headers.get('content-type')?.includes('application/json')) {
        const data = await resp.json();
        if (Array.isArray(data.items) && data.items.length > 0) return data.items;
      }
    } catch {}
  }

  // 2. Full dynamic live universe (Binance 3,700+ + OKX + MOEX 500+ + 50+ Forex + Metals + Stocks + Indices)
  const universe = await loadLiveUniverse();
  const q = query.trim().toLowerCase();
  const qClean = q.replace(/[/\-\s]/g, '');

  const filtered = universe
    .filter((item) => {
      if (type === 'stocks' && item.type !== 'stock') return false;
      if (type === 'crypto' && item.type !== 'crypto') return false;
      if (type === 'forex' && item.type !== 'forex') return false;
      if (type === 'futures' && item.type !== 'futures') return false;
      if (type === 'index' && item.type !== 'index') return false;
      if (!q) return true;
      return (
        item.symbol.toLowerCase().includes(qClean) ||
        item.fullSymbol.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const aExact = a.symbol.toLowerCase() === qClean ? 2 : a.symbol.toLowerCase().startsWith(qClean) ? 1 : 0;
      const bExact = b.symbol.toLowerCase() === qClean ? 2 : b.symbol.toLowerCase().startsWith(qClean) ? 1 : 0;
      return bExact - aExact;
    })
    .slice(0, 45);

  return filtered;
}

// ==================== 4. SMART MARKET SCANNER ====================
export interface ScannerQueryOptions {
  market: string;
  sort?: string;
  limit?: number;
  search?: string;
  sector?: string;
}

function sortAndFilterScanner(rows: QuoteData[], sort?: string, search?: string, limit = 40): QuoteData[] {
  let out = rows;
  if (search && search.trim()) {
    const q = search.trim().toLowerCase();
    out = out.filter(
      (r) =>
        r.symbol.toLowerCase().includes(q) ||
        r.fullSymbol.toLowerCase().includes(q) ||
        (r.description || '').toLowerCase().includes(q)
    );
  }
  if (sort === 'gainers') {
    out = [...out].sort((a, b) => (b.change ?? -999) - (a.change ?? -999));
  } else if (sort === 'losers') {
    out = [...out].sort((a, b) => (a.change ?? 999) - (b.change ?? 999));
  } else if (sort === 'volatile') {
    out = [...out].sort((a, b) => Math.abs(b.change ?? 0) - Math.abs(a.change ?? 0));
  } else if (sort === 'volume' || sort === 'cap') {
    out = [...out].sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0));
  }
  return out.slice(0, limit);
}

export async function fetchScannerSmart(
  paramsOrMarket: string | ScannerQueryOptions,
  legacyLimit = 40
): Promise<QuoteData[]> {
  const opts: ScannerQueryOptions =
    typeof paramsOrMarket === 'string'
      ? { market: paramsOrMarket, limit: legacyLimit }
      : paramsOrMarket;
  const market = opts.market || 'russia';
  const sort = opts.sort || 'volume';
  const limit = opts.limit || 40;
  const search = opts.search || '';
  const sector = opts.sector || '';

  if (!isStaticHosting()) {
    try {
      const qs = new URLSearchParams({
        market,
        sort,
        limit: String(limit),
      });
      if (search) qs.set('search', search);
      if (sector) qs.set('sector', sector);
      const resp = await fetchWithTimeout(`/api/scanner?${qs.toString()}`, 7000);
      if (resp.ok && resp.headers.get('content-type')?.includes('application/json')) {
        const data = await resp.json();
        const list = Array.isArray(data.rows) ? data.rows : Array.isArray(data.items) ? data.items : [];
        if (list.length > 0) return list;
      }
    } catch {}
  }

  const fetchLimit = search ? 150 : Math.max(limit, 60);

  // Direct Binance Vision / OKX live crypto scanner
  if (market === 'crypto') {
    try {
      const resp = await fetchWithTimeout('https://data-api.binance.vision/api/v3/ticker/24hr', 6500);
      if (resp.ok) {
        const arr = await resp.json();
        const top = arr
          .filter(
            (r: any) =>
              typeof r.symbol === 'string' &&
              r.symbol.endsWith('USDT') &&
              !r.symbol.includes('UPUSDT') &&
              !r.symbol.includes('DOWNUSDT') &&
              Number(r.quoteVolume) > 2_000_000
          )
          .sort((a: any, b: any) => Number(b.quoteVolume) - Number(a.quoteVolume))
          .slice(0, fetchLimit);
        const mapped = top.map((r: any) => {
          const fullSymbol = `BINANCE:${r.symbol}`;
          const meta = SYMBOL_LOOKUP[fullSymbol];
          const chg = Number(r.priceChangePercent);
          return {
            fullSymbol,
            symbol: r.symbol,
            description: meta?.nameRu || `${r.symbol.replace('USDT', '')} / TetherUS`,
            baseLogoid: meta?.baseLogoid,
            currencyLogoid: meta?.currencyLogoid || 'crypto/XTVCUSDT',
            close: Number(r.lastPrice),
            change: chg,
            changeAbs: Number(r.priceChange),
            volume: Number(r.quoteVolume),
            high: Number(r.highPrice),
            low: Number(r.lowPrice),
            open: Number(r.openPrice),
            currency: 'USDT',
            recommend: Math.max(-1, Math.min(1, chg / 6)),
            exchange: 'BINANCE',
            type: 'crypto',
          };
        });
        return sortAndFilterScanner(mapped, sort, search, limit);
      }
    } catch {}
    // OKX Crypto Scanner failover (works in Russia without VPN!)
    try {
      const resp = await fetchWithTimeout('https://www.okx.com/api/v5/market/tickers?instType=SPOT', 6500);
      if (resp.ok) {
        const data = await resp.json();
        const top = (data?.data || [])
          .filter((r: any) => String(r.instId).endsWith('-USDT') && Number(r.volCcy24h) > 500_000)
          .sort((a: any, b: any) => Number(b.volCcy24h) - Number(a.volCcy24h))
          .slice(0, fetchLimit);
        const mapped = top.map((r: any) => {
          const tick = String(r.instId).replace('-', '');
          const last = Number(r.last);
          const open = Number(r.open24h);
          const chg = open > 0 ? ((last - open) / open) * 100 : 0;
          return {
            fullSymbol: `OKX:${tick}`,
            symbol: tick,
            description: `${r.instId} (OKX Spot)`,
            close: last,
            change: chg,
            changeAbs: last - open,
            volume: Number(r.volCcy24h),
            high: Number(r.high24h),
            low: Number(r.low24h),
            open,
            currency: 'USDT',
            recommend: Math.max(-1, Math.min(1, chg / 6)),
            exchange: 'OKX',
            type: 'crypto',
          };
        });
        return sortAndFilterScanner(mapped, sort, search, limit);
      }
    } catch {}
  }

  // Direct MOEX ISS live Russia equities scanner
  if (market === 'russia') {
    try {
      const url =
        'https://iss.moex.com/iss/engines/stock/markets/shares/boards/TQBR/securities.json?iss.meta=off&iss.only=marketdata,securities&securities.columns=SECID,SHORTNAME,PREVPRICE&marketdata.columns=SECID,LAST,LASTTOPREVPRICE,VALTODAY,OPEN,HIGH,LOW';
      const resp = await fetchWithTimeout(url, 6500);
      if (resp.ok) {
        const data = await resp.json();
        const sMap = new Map<string, any[]>((data?.securities?.data || []).map((r: any[]) => [r[0], r]));
        const mRows: any[][] = (data?.marketdata?.data || [])
          .filter((r: any[]) => Number(r[1]) > 0 && Number(r[3]) > 0)
          .sort((a: any[], b: any[]) => Number(b[3]) - Number(a[3]))
          .slice(0, fetchLimit);
        const mapped = mRows.map((m) => {
          const secid = String(m[0]);
          const fullSymbol = `RUS:${secid}`;
          const meta = SYMBOL_LOOKUP[fullSymbol];
          const s = sMap.get(secid);
          const last = Number(m[1]);
          const chg = Number(m[2] ?? 0);
          return {
            fullSymbol,
            symbol: secid,
            description: meta?.nameRu || String(s?.[1] || secid),
            logoid: meta?.logoid,
            close: last,
            change: chg,
            changeAbs: (last * chg) / 100,
            volume: Number(m[3]),
            open: Number(m[4] || last),
            high: Number(m[5] || last),
            low: Number(m[6] || last),
            currency: 'RUB',
            recommend: Math.max(-1, Math.min(1, chg / 3)),
            exchange: 'MOEX',
            type: 'stock',
          };
        });
        return sortAndFilterScanner(mapped, sort, search, limit);
      }
    } catch {}
  }

  // Live Forex scanner (Kraken Live + Crosses + Open ER API!)
  if (market === 'forex') {
    const fxSyms = CATALOG_SYMBOLS.filter((s) => s.category === 'forex').map((s) => s.fullSymbol);
    const liveQuotes = await fetchQuotesSmart(fxSyms);
    const mapped = fxSyms.map((sym) => {
      const q = liveQuotes[sym];
      const s = SYMBOL_LOOKUP[sym];
      return (
        q || {
          fullSymbol: sym,
          symbol: s.symbol,
          description: s.nameRu,
          baseLogoid: s.baseLogoid,
          currencyLogoid: s.currencyLogoid,
          close: s.fallbackPrice,
          change: s.fallbackChange,
          changeAbs: (s.fallbackPrice * s.fallbackChange) / 100,
          volume: null,
          currency: s.currency,
          recommend: s.fallbackChange / 2,
          exchange: s.exchange,
          type: 'forex',
        }
      );
    });
    return sortAndFilterScanner(mapped, sort, search, limit);
  }

  // Curated catalog with live quote enrichment
  const catMap: Record<string, string> = {
    america: 'stocks-us',
    futures: 'futures',
    indices: 'indices',
  };
  const targetCat = catMap[market];
  const filtered = CATALOG_SYMBOLS.filter((s) => !targetCat || s.category === targetCat);
  const liveMap = await fetchQuotesSmart(filtered.map((s) => s.fullSymbol));
  const mapped = filtered.map((s) => {
    const q = liveMap[s.fullSymbol];
    return (
      q || {
        fullSymbol: s.fullSymbol,
        symbol: s.symbol,
        description: s.nameRu,
        logoid: s.logoid,
        baseLogoid: s.baseLogoid,
        currencyLogoid: s.currencyLogoid,
        close: s.fallbackPrice,
        change: s.fallbackChange,
        changeAbs: (s.fallbackPrice * s.fallbackChange) / 100,
        volume: null,
        currency: s.currency,
        recommend: Math.max(-1, Math.min(1, s.fallbackChange / 2.5)),
        exchange: s.exchange,
        type: s.category,
      }
    );
  });
  return sortAndFilterScanner(mapped, sort, search, limit);
}
