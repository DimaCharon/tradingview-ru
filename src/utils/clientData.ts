import { CATALOG_SYMBOLS, SYMBOL_LOOKUP } from '../data/catalog';
import { QuoteData, SearchSymbolItem } from '../types/market';
import { OHLCVCandle } from '../engine/pine/types';

export function isStaticHosting(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return host.endsWith('github.io') || host.endsWith('pages.dev') || host.endsWith('netlify.app');
}

function fetchWithTimeout(url: string, timeoutMs = 8000, signal?: AbortSignal, init?: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', () => controller.abort(), { once: true });
  }
  return fetch(url, { ...(init || {}), signal: controller.signal }).finally(() => clearTimeout(timer));
}

export function mergeCandlesHistory(older: OHLCVCandle[], existing: OHLCVCandle[]): OHLCVCandle[] {
  const byTime = new Map<number, OHLCVCandle>();
  for (const c of older) {
    if (Number.isFinite(c.time) && Number.isFinite(c.close) && c.close > 0) {
      byTime.set(c.time, c);
    }
  }
  for (const c of existing) {
    if (Number.isFinite(c.time) && Number.isFinite(c.close) && c.close > 0) {
      byTime.set(c.time, c);
    }
  }
  return Array.from(byTime.values()).sort((a, b) => a.time - b.time);
}

function filterBefore(candles: OHLCVCandle[], beforeSec?: number): OHLCVCandle[] {
  const dedup = mergeCandlesHistory(candles, []);
  if (!beforeSec) return dedup;
  return dedup.filter((c) => c.time < beforeSec);
}

function intervalToSeconds(interval: string): number {
  const map: Record<string, number> = {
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
  return map[interval] || 3600;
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

function combineLegCandles(
  c1: OHLCVCandle[],
  c2: OHLCVCandle[],
  op: 'mul' | 'div'
): OHLCVCandle[] {
  if (!c1.length || !c2.length) return [];
  const map2 = new Map(c2.map((c) => [c.time, c]));
  const out: OHLCVCandle[] = [];
  for (const a of c1) {
    const b = map2.get(a.time);
    if (!b || b.close <= 0 || b.open <= 0 || b.low <= 0 || b.high <= 0) continue;
    const calc = (x: number, y: number) => (op === 'mul' ? x * y : x / y);
    const open = calc(a.open, b.open);
    const close = calc(a.close, b.close);
    const hVal = op === 'mul' ? a.high * b.high : a.high / b.low;
    const lVal = op === 'mul' ? a.low * b.low : a.low / b.high;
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

function invertCandles(candles: OHLCVCandle[]): OHLCVCandle[] {
  return candles
    .filter((c) => c.open > 0 && c.high > 0 && c.low > 0 && c.close > 0)
    .map((c) => ({
      time: c.time,
      open: 1 / c.open,
      high: 1 / c.low,
      low: 1 / c.high,
      close: 1 / c.close,
      volume: c.volume,
    }));
}

// ==================== LIVE BITSTAMP OHLCV (CORS *, 1000 BARS/PAGE, MULTI-YEAR FX & CRYPTO!) ====================
async function fetchBitstampCandles(
  pair: string,
  interval: string,
  beforeSec?: number,
  limit = 1000
): Promise<OHLCVCandle[]> {
  const stepMap: Record<string, number> = {
    '1': 60,
    '5': 300,
    '15': 900,
    '30': 1800,
    '60': 3600,
    '240': 14400,
    D: 86400,
    W: 86400,
    M: 86400,
  };
  const step = stepMap[interval] || 3600;
  const endSec = beforeSec ? Math.floor(beforeSec - 1) : Math.floor(Date.now() / 1000);
  const url = `https://www.bitstamp.net/api/v2/ohlc/${encodeURIComponent(pair.toLowerCase())}/?step=${step}&limit=${limit}&end=${endSec}`;
  const resp = await fetchWithTimeout(url, 8000);
  if (!resp.ok) return [];
  const data = await resp.json();
  const rows = data?.data?.ohlc;
  if (!Array.isArray(rows) || !rows.length) return [];
  let parsed: OHLCVCandle[] = rows
    .map((k: any) => ({
      time: Number(k.timestamp),
      open: Number(k.open),
      high: Number(k.high),
      low: Number(k.low),
      close: Number(k.close),
      volume: Number(k.volume || 0),
    }))
    .filter((c: OHLCVCandle) => Number.isFinite(c.time) && Number.isFinite(c.close) && c.close > 0);

  if (interval === 'W') parsed = aggregateCandles(parsed, 7);
  if (interval === 'M') parsed = aggregateCandles(parsed, 30);
  return filterBefore(parsed, beforeSec);
}

// ==================== LIVE BINANCE VISION OHLCV (CORS *, 1000 BARS/PAGE, BACK TO 2017!) ====================
async function fetchBinanceVisionCandles(
  binTicker: string,
  interval: string,
  beforeSec?: number,
  limit = 1000
): Promise<OHLCVCandle[]> {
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
  const endParam = beforeSec ? `&endTime=${Math.floor((beforeSec - 1) * 1000)}` : '';
  const url = `https://data-api.binance.vision/api/v3/klines?symbol=${encodeURIComponent(binTicker)}&interval=${binIv}&limit=${limit}${endParam}`;
  const resp = await fetchWithTimeout(url, 8000);
  if (!resp.ok) return [];
  const arr = await resp.json();
  if (!Array.isArray(arr)) return [];
  const parsed: OHLCVCandle[] = arr.map((k: any) => ({
    time: Math.floor(Number(k[0]) / 1000),
    open: Number(k[1]),
    high: Number(k[2]),
    low: Number(k[3]),
    close: Number(k[4]),
    volume: Number(k[5]),
  }));
  return filterBefore(parsed, beforeSec);
}

// ==================== LIVE OKX OHLCV + HISTORY-CANDLES (RF WITHOUT VPN + MULTI-YEAR!) ====================
async function fetchOkxCandles(
  instId: string,
  interval: string,
  beforeSec?: number,
  pages = 2
): Promise<OHLCVCandle[]> {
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
  let cursorMs = beforeSec ? Math.floor(beforeSec * 1000) : null;
  let all: OHLCVCandle[] = [];

  for (let p = 0; p < pages; p++) {
    const endpoint = cursorMs ? 'history-candles' : 'candles';
    const afterPart = cursorMs ? `&after=${cursorMs}` : '';
    const url = `https://www.okx.com/api/v5/market/${endpoint}?instId=${encodeURIComponent(instId)}&bar=${bar}&limit=300${afterPart}`;
    const resp = await fetchWithTimeout(url, 7500);
    if (!resp.ok) break;
    const data = await resp.json();
    if (data?.code !== '0' || !Array.isArray(data.data) || !data.data.length) break;
    const chunk: OHLCVCandle[] = data.data
      .map((k: any) => ({
        time: Math.floor(Number(k[0]) / 1000),
        open: Number(k[1]),
        high: Number(k[2]),
        low: Number(k[3]),
        close: Number(k[4]),
        volume: Number(k[5] || 0),
      }))
      .reverse();
    all = mergeCandlesHistory(chunk, all);
    if (!chunk.length) break;
    cursorMs = chunk[0].time * 1000;
    if (chunk.length < 50) break;
  }
  return filterBefore(all, beforeSec);
}

// ==================== LIVE BITGET HISTORY-CANDLES (CORS *, EXTRA GLOBAL/RF FAILOVER!) ====================
async function fetchBitgetCandles(
  symbol: string,
  interval: string,
  beforeSec?: number
): Promise<OHLCVCandle[]> {
  const ivMap: Record<string, string> = {
    '1': '1min',
    '5': '5min',
    '15': '15min',
    '30': '30min',
    '60': '1h',
    '240': '4h',
    D: '1day',
    W: '1week',
    M: '1M',
  };
  const gran = ivMap[interval] || '1h';
  const endMs = beforeSec ? Math.floor((beforeSec - 1) * 1000) : Date.now();
  const url = `https://api.bitget.com/api/v2/spot/market/history-candles?symbol=${encodeURIComponent(symbol)}&granularity=${gran}&endTime=${endMs}&limit=200`;
  const resp = await fetchWithTimeout(url, 7000);
  if (!resp.ok) return [];
  const data = await resp.json();
  if (data?.code !== '00000' || !Array.isArray(data.data)) return [];
  const parsed: OHLCVCandle[] = data.data.map((k: any) => ({
    time: Math.floor(Number(k[0]) / 1000),
    open: Number(k[1]),
    high: Number(k[2]),
    low: Number(k[3]),
    close: Number(k[4]),
    volume: Number(k[5] || 0),
  }));
  return filterBefore(parsed, beforeSec);
}

// ==================== LIVE COINBASE OHLCV (CORS *, INFINITE START/END PAGINATION!) ====================
async function fetchCoinbaseCandles(
  product: string,
  interval: string,
  beforeSec?: number
): Promise<OHLCVCandle[]> {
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
  const endSec = beforeSec ? Math.floor(beforeSec - 1) : Math.floor(Date.now() / 1000);
  const startSec = endSec - gran * 290;
  const qs = `granularity=${gran}&start=${encodeURIComponent(new Date(startSec * 1000).toISOString())}&end=${encodeURIComponent(new Date(endSec * 1000).toISOString())}`;
  const url = `https://api.exchange.coinbase.com/products/${encodeURIComponent(product)}/candles?${qs}`;
  const resp = await fetchWithTimeout(url, 7500);
  if (!resp.ok) return [];
  const arr = await resp.json();
  if (!Array.isArray(arr)) return [];
  let parsed: OHLCVCandle[] = arr
    .map((k: any) => ({
      time: Number(k[0]),
      low: Number(k[1]),
      high: Number(k[2]),
      open: Number(k[3]),
      close: Number(k[4]),
      volume: Number(k[5] || 0),
    }))
    .reverse();
  if (interval === '30') parsed = aggregateCandles(parsed, 2);
  if (interval === 'W') parsed = aggregateCandles(parsed, 7);
  if (interval === 'M') parsed = aggregateCandles(parsed, 30);
  return filterBefore(parsed, beforeSec);
}

// ==================== LIVE KRAKEN OHLC + HISTORICAL TRADES AGGREGATOR ====================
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
  const resp = await fetchWithTimeout(url, 7500);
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

// Reconstruct historical OHLCV bars from real Kraken historical trades before `beforeSec`
async function fetchKrakenTradesHistory(
  pair: string,
  interval: string,
  beforeSec: number
): Promise<OHLCVCandle[]> {
  const step = intervalToSeconds(interval);
  const targetSpan = Math.min(86400 * 30, Math.max(step * 250, 3600 * 24));
  const startSec = Math.max(1577836800, beforeSec - targetSpan);
  let sinceNs = String(Math.floor(startSec) * 1_000_000_000);
  const buckets = new Map<number, OHLCVCandle>();

  for (let page = 0; page < 4; page++) {
    const url = `https://api.kraken.com/0/public/Trades?pair=${encodeURIComponent(pair)}&since=${sinceNs}&count=1000`;
    const resp = await fetchWithTimeout(url, 7500);
    if (!resp.ok) break;
    const data = await resp.json();
    if (Array.isArray(data?.error) && data.error.length > 0) break;
    const resObj = data?.result || {};
    const key = Object.keys(resObj).find((k) => k !== 'last');
    const rows = key ? resObj[key] : [];
    if (!Array.isArray(rows) || !rows.length) break;

    let hitCutoff = false;
    for (const tr of rows) {
      const price = Number(tr[0]);
      const vol = Number(tr[1] || 0);
      const ts = Number(tr[2]);
      if (!Number.isFinite(price) || !Number.isFinite(ts) || price <= 0) continue;
      if (ts >= beforeSec) {
        hitCutoff = true;
        break;
      }
      const bTime = Math.floor(ts / step) * step;
      const cur = buckets.get(bTime);
      if (!cur) {
        buckets.set(bTime, { time: bTime, open: price, high: price, low: price, close: price, volume: vol });
      } else {
        cur.high = Math.max(cur.high, price);
        cur.low = Math.min(cur.low, price);
        cur.close = price;
        cur.volume += vol;
      }
    }
    if (hitCutoff || !resObj.last || resObj.last === sinceNs) break;
    sinceNs = String(resObj.last);
  }
  return filterBefore(Array.from(buckets.values()), beforeSec);
}

// ==================== LIVE FRANKFURTER ECB MULTI-YEAR DAILY FX (1999..TODAY!) ====================
async function fetchFrankfurterFxCandles(
  base: string,
  quote: string,
  interval: string,
  beforeSec?: number
): Promise<OHLCVCandle[]> {
  const endMs = beforeSec ? (beforeSec - 86400) * 1000 : Date.now();
  const minEpochMs = Date.parse('1999-01-04T00:00:00Z');
  if (endMs <= minEpochMs) return [];
  const spanDays = interval === 'M' ? 3650 : interval === 'W' ? 2190 : 1095;
  const startMs = Math.max(minEpochMs, endMs - spanDays * 86400_000);
  const fromDate = new Date(startMs).toISOString().slice(0, 10);
  const toDate = new Date(endMs).toISOString().slice(0, 10);
  const url = `https://api.frankfurter.app/${fromDate}..${toDate}?from=${encodeURIComponent(base)}&to=${encodeURIComponent(quote)}`;
  const resp = await fetchWithTimeout(url, 7500);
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
  const agg = interval === 'W' ? aggregateCandles(out, 5) : interval === 'M' ? aggregateCandles(out, 21) : out;
  return filterBefore(agg, beforeSec);
}

// ==================== MULTI-YEAR PAGINATABLE FOREX ENGINE (1000 BARS/PAGE!) ====================
async function fetchPaginatedFxLeg(
  pair: string,
  interval: string,
  beforeSec?: number
): Promise<{ candles: OHLCVCandle[]; source: string } | null> {
  // 1. EURUSD: Binance EURUSDT (1000/page) -> Bitstamp eurusd (1000/page) -> OKX 1/USDT-EUR -> Coinbase
  if (pair === 'EURUSD') {
    try {
      const b = await fetchBinanceVisionCandles('EURUSDT', interval, beforeSec, 1000);
      if (b.length > 0) return { candles: b, source: 'Forex Live History (Binance EUR/USD)' };
    } catch {}
    try {
      const bs = await fetchBitstampCandles('eurusd', interval, beforeSec, 1000);
      if (bs.length > 0) return { candles: bs, source: 'Forex Live History (Bitstamp)' };
    } catch {}
    try {
      const okx = await fetchOkxCandles('USDT-EUR', interval, beforeSec, 2);
      if (okx.length > 0) return { candles: invertCandles(okx), source: 'Forex Live History (OKX)' };
    } catch {}
    try {
      const cb = await fetchCoinbaseCandles('USDT-EUR', interval, beforeSec);
      if (cb.length > 0) return { candles: invertCandles(cb), source: 'Forex Live History (Coinbase)' };
    } catch {}
    if (!beforeSec) {
      const kr = await fetchKrakenCandles('EURUSD', interval);
      if (kr.length > 0) return { candles: kr, source: 'Forex Live OHLCV (Kraken)' };
    }
    return null;
  }

  // 2. GBPUSD: Bitstamp gbpusd (1000/page, multi-year!) -> Coinbase 1/USDT-GBP -> Kraken
  if (pair === 'GBPUSD') {
    try {
      const bs = await fetchBitstampCandles('gbpusd', interval, beforeSec, 1000);
      if (bs.length > 0) return { candles: bs, source: 'Forex Live History (Bitstamp)' };
    } catch {}
    try {
      const cb = await fetchCoinbaseCandles('USDT-GBP', interval, beforeSec);
      if (cb.length > 0) return { candles: invertCandles(cb), source: 'Forex Live History (Coinbase)' };
    } catch {}
    if (!beforeSec) {
      const kr = await fetchKrakenCandles('GBPUSD', interval);
      if (kr.length > 0) return { candles: kr, source: 'Forex Live OHLCV (Kraken)' };
    }
    return null;
  }

  // 3. EURGBP: Bitstamp eurusd / gbpusd (1000/page, continuous multi-year!) -> Coinbase -> Kraken
  if (pair === 'EURGBP') {
    try {
      const [eur, gbp] = await Promise.all([
        fetchBitstampCandles('eurusd', interval, beforeSec, 1000),
        fetchBitstampCandles('gbpusd', interval, beforeSec, 1000),
      ]);
      const cross = combineLegCandles(eur, gbp, 'div');
      if (cross.length > 0) return { candles: cross, source: 'Forex Live History (Bitstamp EUR/GBP)' };
    } catch {}
    try {
      const [usdtGbp, usdtEur] = await Promise.all([
        fetchCoinbaseCandles('USDT-GBP', interval, beforeSec),
        fetchCoinbaseCandles('USDT-EUR', interval, beforeSec),
      ]);
      const cross = combineLegCandles(usdtGbp, usdtEur, 'div');
      if (cross.length > 0) return { candles: cross, source: 'Forex Live History (Coinbase EUR/GBP)' };
    } catch {}
    if (!beforeSec) {
      const kr = await fetchKrakenCandles('EURGBP', interval);
      if (kr.length > 0) return { candles: kr, source: 'Forex Live OHLCV (Kraken)' };
    }
    return null;
  }

  // 4. USDJPY: Binance BTCJPY / BTCUSDT (1000/page, continuous multi-year!) + Kraken fallback
  if (pair === 'USDJPY') {
    try {
      const [btcJpy, btcUsdt] = await Promise.all([
        fetchBinanceVisionCandles('BTCJPY', interval, beforeSec, 1000),
        fetchBinanceVisionCandles('BTCUSDT', interval, beforeSec, 1000),
      ]);
      const jpy = combineLegCandles(btcJpy, btcUsdt, 'div');
      if (jpy.length > 0) return { candles: jpy, source: 'Forex Live History (USD/JPY)' };
    } catch {}
    if (!beforeSec) {
      const kr = await fetchKrakenCandles('USDJPY', interval);
      if (kr.length > 0) return { candles: kr, source: 'Forex Live OHLCV (Kraken)' };
    } else {
      const tr = await fetchKrakenTradesHistory('USDJPY', interval, beforeSec);
      if (tr.length > 0) return { candles: tr, source: 'Forex Live History (Kraken)' };
    }
    return null;
  }

  // 5. AUDUSD: OKX 1 / USDT-AUD (RF-native + multi-year!) + Kraken
  if (pair === 'AUDUSD') {
    try {
      const okx = await fetchOkxCandles('USDT-AUD', interval, beforeSec, 2);
      if (okx.length > 0) return { candles: invertCandles(okx), source: 'Forex Live History (OKX AUD/USD)' };
    } catch {}
    if (!beforeSec) {
      const kr = await fetchKrakenCandles('AUDUSD', interval);
      if (kr.length > 0) return { candles: kr, source: 'Forex Live OHLCV (Kraken)' };
    } else {
      const tr = await fetchKrakenTradesHistory('AUDUSD', interval, beforeSec);
      if (tr.length > 0) return { candles: tr, source: 'Forex Live History (Kraken)' };
    }
    return null;
  }

  // 6. Direct EM & Regional Forex on Binance Vision / OKX (1000 bars/page!)
  const BIN_DIRECT_FX: Record<string, string> = {
    USDTRY: 'USDTTRY',
    USDBRL: 'USDTBRL',
    USDMXN: 'USDTMXN',
    USDZAR: 'USDTZAR',
    USDARS: 'USDTARS',
    USDCOP: 'USDTCOP',
  };
  if (BIN_DIRECT_FX[pair]) {
    try {
      const b = await fetchBinanceVisionCandles(BIN_DIRECT_FX[pair], interval, beforeSec, 1000);
      if (b.length > 0) return { candles: b, source: `Forex Live History (${pair})` };
    } catch {}
  }
  const OKX_DIRECT_FX: Record<string, string> = {
    USDTRY: 'USDT-TRY',
    USDBRL: 'USDT-BRL',
    USDSGD: 'USDT-SGD',
    USDAED: 'USDT-AED',
  };
  if (OKX_DIRECT_FX[pair]) {
    try {
      const o = await fetchOkxCandles(OKX_DIRECT_FX[pair], interval, beforeSec, 2);
      if (o.length > 0) return { candles: o, source: `Forex Live History (OKX ${pair})` };
    } catch {}
  }

  // 7. USDCHF / USDCAD: Daily+ via Frankfurter (back to 1999!), Intraday via Kraken OHLC + Trades History!
  if (pair === 'USDCHF' || pair === 'USDCAD') {
    if (interval === 'D' || interval === 'W' || interval === 'M') {
      try {
        const ff = await fetchFrankfurterFxCandles('USD', pair.slice(3), interval, beforeSec);
        if (ff.length > 0) return { candles: ff, source: 'ECB Forex Live History' };
      } catch {}
    }
    if (!beforeSec) {
      const kr = await fetchKrakenCandles(pair, interval);
      if (kr.length > 0) return { candles: kr, source: 'Forex Live OHLCV (Kraken)' };
    } else {
      const tr = await fetchKrakenTradesHistory(pair, interval, beforeSec);
      if (tr.length > 0) return { candles: tr, source: 'Forex Live History (Kraken Trades)' };
    }
    return null;
  }

  // 8. Paginatable G10 Crosses built from multi-year legs!
  const PAGINATED_CROSSES: Record<string, { leg1: string; leg2: string; op: 'mul' | 'div' }> = {
    EURJPY: { leg1: 'EURUSD', leg2: 'USDJPY', op: 'mul' },
    GBPJPY: { leg1: 'GBPUSD', leg2: 'USDJPY', op: 'mul' },
    AUDJPY: { leg1: 'AUDUSD', leg2: 'USDJPY', op: 'mul' },
    EURAUD: { leg1: 'EURUSD', leg2: 'AUDUSD', op: 'div' },
    GBPAUD: { leg1: 'GBPUSD', leg2: 'AUDUSD', op: 'div' },
    EURCHF: { leg1: 'EURUSD', leg2: 'USDCHF', op: 'mul' },
    EURCAD: { leg1: 'EURUSD', leg2: 'USDCAD', op: 'mul' },
    GBPCHF: { leg1: 'GBPUSD', leg2: 'USDCHF', op: 'mul' },
    GBPCAD: { leg1: 'GBPUSD', leg2: 'USDCAD', op: 'mul' },
    CADJPY: { leg1: 'USDJPY', leg2: 'USDCAD', op: 'div' },
    CHFJPY: { leg1: 'USDJPY', leg2: 'USDCHF', op: 'div' },
    AUDCAD: { leg1: 'AUDUSD', leg2: 'USDCAD', op: 'mul' },
    AUDCHF: { leg1: 'AUDUSD', leg2: 'USDCHF', op: 'mul' },
    CADCHF: { leg1: 'USDCHF', leg2: 'USDCAD', op: 'div' },
  };
  const crossDef = PAGINATED_CROSSES[pair];
  if (crossDef) {
    if (interval === 'D' || interval === 'W' || interval === 'M') {
      try {
        const ff = await fetchFrankfurterFxCandles(pair.slice(0, 3), pair.slice(3), interval, beforeSec);
        if (ff.length > 0) return { candles: ff, source: 'ECB Forex Live History' };
      } catch {}
    }
    const [r1, r2] = await Promise.all([
      fetchPaginatedFxLeg(crossDef.leg1, interval, beforeSec),
      fetchPaginatedFxLeg(crossDef.leg2, interval, beforeSec),
    ]);
    if (r1?.candles.length && r2?.candles.length) {
      const combined = combineLegCandles(r1.candles, r2.candles, crossDef.op);
      if (combined.length > 0) {
        return { candles: combined, source: `Forex Cross Live History (${pair})` };
      }
    }
  }

  // 9. Universal Dynamic Triangulation for ANY 6-letter Forex Cross AAABBB via live USD legs!
  if (/^[A-Z]{6}$/.test(pair)) {
    const base = pair.slice(0, 3);
    const quote = pair.slice(3, 6);
    const usdPerUnit = new Set(['EUR', 'GBP', 'AUD']);
    const unitsPerUsd = new Set(['JPY', 'CHF', 'CAD', 'TRY', 'BRL', 'MXN', 'ZAR', 'SGD', 'AED', 'ARS', 'COP']);
    const known = (c: string) => c === 'USD' || usdPerUnit.has(c) || unitsPerUsd.has(c);

    if (base !== quote && base !== 'USD' && quote !== 'USD' && known(base) && known(quote)) {
      const getUsdValue = async (cur: string): Promise<OHLCVCandle[]> => {
        if (usdPerUnit.has(cur)) {
          const r = await fetchPaginatedFxLeg(`${cur}USD`, interval, beforeSec);
          return r?.candles || [];
        }
        const r = await fetchPaginatedFxLeg(`USD${cur}`, interval, beforeSec);
        return r?.candles ? invertCandles(r.candles) : [];
      };
      const [baseUsd, quoteUsd] = await Promise.all([getUsdValue(base), getUsdValue(quote)]);
      const tri = combineLegCandles(baseUsd, quoteUsd, 'div');
      if (tri.length > 0) {
        return { candles: tri, source: `Forex Cross Live History (${base}/${quote})` };
      }
    }
  }

  return null;
}

// ==================== LIVE MOEX ISS OHLCV (RUSSIA-NATIVE, MULTI-YEAR FROM/TILL PAGINATION!) ====================
async function fetchMoexIssCandles(
  engine: 'stock' | 'currency',
  market: string,
  sec: string,
  interval: string,
  beforeSec?: number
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
  const windowDaysMap: Record<string, number> = {
    '1': 5,
    '5': 21,
    '15': 21,
    '30': 21,
    '60': 75,
    '240': 120,
    D: 730,
    W: 2190,
    M: 3650,
  };
  const winDays = windowDaysMap[interval] || 60;
  const endMs = beforeSec ? beforeSec * 1000 : Date.now();
  const startMs = endMs - winDays * 86400_000;
  const fromStr = new Date(startMs).toISOString().slice(0, 10);
  const tillStr = new Date(endMs).toISOString().slice(0, 10);

  const rangeParams = beforeSec
    ? `&from=${fromStr}&till=${tillStr}&iss.reverse=true`
    : `&from=${fromStr}&iss.reverse=true`;
  const url = `https://iss.moex.com/iss/engines/${engine}/markets/${market}/securities/${encodeURIComponent(sec)}/candles.json?interval=${mIv}${rangeParams}&iss.meta=off`;
  const resp = await fetchWithTimeout(url, 8000);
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

  const dedup = filterBefore(parsed, beforeSec);
  return interval === '240' ? aggregateCandles(dedup, 4) : dedup;
}

// Last-resort anchored fallback ONLY for CORS-restricted US stocks/indices when no Node backend is running
function buildAnchoredCandles(symbol: string, interval: string, anchorPrice: number): OHLCVCandle[] {
  const step = intervalToSeconds(interval);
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

// ==================== 1. SMART CANDLES FETCH WITH INFINITE REAL HISTORY PAGINATION ====================
export async function fetchCandlesSmart(
  fullSymbol: string,
  interval: string,
  fallbackPrice = 100,
  beforeSec?: number
): Promise<{ candles: OHLCVCandle[]; source: string; hasMore: boolean }> {
  // 1. Try Express backend first when not on static GitHub Pages
  if (!isStaticHosting()) {
    try {
      const beforeQs = beforeSec ? `&before=${Math.floor(beforeSec)}` : '';
      const resp = await fetchWithTimeout(
        `/api/candles?symbol=${encodeURIComponent(fullSymbol)}&interval=${encodeURIComponent(interval)}${beforeQs}`,
        10_000
      );
      if (resp.ok && resp.headers.get('content-type')?.includes('application/json')) {
        const data = await resp.json();
        const rows = filterBefore(Array.isArray(data.candles) ? data.candles : [], beforeSec);
        if (rows.length > 0) {
          return {
            candles: rows,
            source: data.source || 'Live OHLCV',
            hasMore: data.hasMore !== false && rows.length >= 10,
          };
        }
        if (beforeSec) {
          return { candles: [], source: data.source || '', hasMore: false };
        }
      }
    } catch {}
  }

  const [exRaw, tickRaw] = fullSymbol.includes(':') ? fullSymbol.split(':') : ['', fullSymbol];
  const ex = exRaw.toUpperCase();
  const ticker = tickRaw.toUpperCase().replace(/[/\-]/g, '');

  // 2. Spot Gold (XAUUSD / GOLD / GC1!) — Binance PAXG (1000/page) -> OKX XAUT (RF!) -> Coinbase PAXG -> Kraken
  if (
    ticker === 'GOLD' ||
    ticker === 'XAUUSD' ||
    ticker === 'GC1!' ||
    fullSymbol === 'TVC:GOLD' ||
    fullSymbol === 'OANDA:XAUUSD'
  ) {
    try {
      const binGold = await fetchBinanceVisionCandles('PAXGUSDT', interval, beforeSec, 1000);
      if (binGold.length > 0) {
        return { candles: binGold, source: 'Gold Spot Live History (Binance PAXG)', hasMore: binGold.length >= 20 };
      }
    } catch {}
    try {
      const okxGold = await fetchOkxCandles('XAUT-USDT', interval, beforeSec, 2);
      if (okxGold.length > 0) {
        return { candles: okxGold, source: 'Gold Spot Live History (OKX XAUT)', hasMore: okxGold.length >= 20 };
      }
    } catch {}
    try {
      const cbGold = await fetchCoinbaseCandles('PAXG-USD', interval, beforeSec);
      if (cbGold.length > 0) {
        return { candles: cbGold, source: 'Gold Spot Live History (Coinbase)', hasMore: cbGold.length >= 20 };
      }
    } catch {}
    if (!beforeSec) {
      try {
        const krGold = await fetchKrakenCandles('PAXGUSD', interval);
        if (krGold.length > 0) return { candles: krGold, source: 'Gold Spot Live OHLCV (Kraken)', hasMore: true };
      } catch {}
    }
  }

  // 3. MOEX Russian Stocks, Indices & CNYRUB (100% Russia-native, multi-year from/till pagination!)
  if (ex === 'RUS' || ex === 'MOEX') {
    try {
      const isIndex = ticker === 'IRUS' || ticker === 'IMOEX' || ticker === 'RTSI' || ticker === 'RGBI';
      const sec = ticker === 'IRUS' ? 'IMOEX' : ticker;
      const candles = await fetchMoexIssCandles('stock', isIndex ? 'index' : 'shares', sec, interval, beforeSec);
      if (candles.length > 0) {
        return { candles, source: 'МосБиржа (MOEX ISS) Live History', hasMore: candles.length >= 10 };
      }
      if (beforeSec) return { candles: [], source: 'МосБиржа (MOEX ISS) Live History', hasMore: false };
    } catch {}
  }
  if (ticker === 'CNYRUB') {
    try {
      const candles = await fetchMoexIssCandles('currency', 'selt', 'CNYRUB_TOM', interval, beforeSec);
      if (candles.length > 0) {
        return { candles, source: 'MOEX FX Live History', hasMore: candles.length >= 10 };
      }
      if (beforeSec) return { candles: [], source: 'MOEX FX Live History', hasMore: false };
    } catch {}
  }

  // 4. Multi-Year Paginatable Forex Majors, Minors, Crosses & EM Pairs (1000 bars/page!)
  const fxHit = await fetchPaginatedFxLeg(ticker, interval, beforeSec);
  if (fxHit && fxHit.candles.length > 0) {
    return { candles: fxHit.candles, source: fxHit.source, hasMore: fxHit.candles.length >= 10 };
  }

  // 5. Crypto Multi-Exchange Infinite History Failover (Binance Vision -> OKX -> Bitget -> Coinbase -> Kraken)
  const isCrypto =
    ['BINANCE', 'OKX', 'BYBIT', 'COINBASE', 'KRAKEN', 'GATEIO', 'KUCOIN', 'MEXC', 'BITGET', 'CRYPTO'].includes(ex) ||
    ticker.endsWith('USDT') ||
    ticker.endsWith('USDC');

  if (isCrypto) {
    const cleanBin = ticker.replace(/\.P$/i, '');
    const bq = getCryptoBaseQuote(cleanBin);

    // 5a. Binance Vision (1000 bars/page back to 2017!)
    try {
      const binCandles = await fetchBinanceVisionCandles(cleanBin, interval, beforeSec, 1000);
      if (binCandles.length > 0) {
        return { candles: binCandles, source: 'Binance Live History', hasMore: binCandles.length >= 20 };
      }
    } catch {}

    if (bq) {
      // 5b. OKX history-candles (RF without VPN, 600 bars/scroll!)
      try {
        const okxInst = `${bq.base}-${bq.quote === 'USD' ? 'USDT' : bq.quote}`;
        const okxCandles = await fetchOkxCandles(okxInst, interval, beforeSec, 2);
        if (okxCandles.length > 0) {
          return { candles: okxCandles, source: 'OKX Live History', hasMore: okxCandles.length >= 20 };
        }
      } catch {}

      // 5c. Bitget history-candles (CORS *)
      try {
        const bgSym = `${bq.base}${bq.quote === 'USD' ? 'USDT' : bq.quote}`;
        const bgCandles = await fetchBitgetCandles(bgSym, interval, beforeSec);
        if (bgCandles.length > 0) {
          return { candles: bgCandles, source: 'Bitget Live History', hasMore: bgCandles.length >= 20 };
        }
      } catch {}

      // 5d. Coinbase (start/end pagination)
      try {
        const cbCandles = await fetchCoinbaseCandles(`${bq.base}-USD`, interval, beforeSec);
        if (cbCandles.length > 0) {
          return { candles: cbCandles, source: 'Coinbase Live History', hasMore: cbCandles.length >= 20 };
        }
      } catch {}

      // 5e. Kraken (initial fallback)
      if (!beforeSec) {
        try {
          const krPair = `${bq.base === 'BTC' ? 'XBT' : bq.base}${bq.quote === 'USDT' ? 'USD' : bq.quote}`;
          const krCandles = await fetchKrakenCandles(krPair, interval);
          if (krCandles.length > 0) return { candles: krCandles, source: 'Kraken Live OHLCV', hasMore: true };
        } catch {}
      }
    }
    if (beforeSec) return { candles: [], source: 'Crypto History', hasMore: false };
  }

  // 6. Any Other 6-letter World Forex Pair (NZDUSD, USDCNY, USDPLN, USDRUB, EURRUB, USDKZT...)
  const isFxShape =
    (ex === 'FX' || ex === 'FX_IDC' || ex === 'OANDA' || ex === 'FOREXCOM' || ex === '') &&
    /^[A-Z]{6}$/.test(ticker);

  if (isFxShape) {
    const base = ticker.slice(0, 3);
    const quote = ticker.slice(3, 6);
    try {
      const ffCandles = await fetchFrankfurterFxCandles(base, quote, interval, beforeSec);
      if (ffCandles.length > 0) {
        return { candles: ffCandles, source: 'ECB Forex Live History', hasMore: ffCandles.length >= 10 };
      }
    } catch {}
    if (beforeSec) return { candles: [], source: 'Forex History', hasMore: false };

    // Live spot anchor from Open ER API (RUB, KZT, AED, TRY, CNY, 160+ currencies)
    try {
      const erResp = await fetchWithTimeout(`https://open.er-api.com/v6/latest/${encodeURIComponent(base)}`, 5000);
      if (erResp.ok) {
        const erData = await erResp.json();
        const spot = Number(erData?.rates?.[quote]);
        if (Number.isFinite(spot) && spot > 0) {
          return {
            candles: buildAnchoredCandles(fullSymbol, interval, spot),
            source: `Spot FX Anchor (${spot.toFixed(spot > 10 ? 2 : 4)})`,
            hasMore: false,
          };
        }
      }
    } catch {}
  }

  // Never synthesize fake older history on scroll-back!
  if (beforeSec) {
    return { candles: [], source: '', hasMore: false };
  }

  // 7. Initial fallback for CORS-blocked US Stocks/Indices/Futures when static-only
  const meta = SYMBOL_LOOKUP[fullSymbol];
  const anchor = meta?.fallbackPrice || fallbackPrice || 100;
  return {
    candles: buildAnchoredCandles(fullSymbol, interval, anchor),
    source: 'Preview OHLCV (для полной истории акций США включите «Виджет TV»)',
    hasMore: false,
  };
}

// ==================== 2. SMART LIVE QUOTES (MULTI-PROVIDER RF & GLOBAL) ====================
export async function fetchQuotesSmart(symbols: string[]): Promise<Record<string, QuoteData>> {
  const out: Record<string, QuoteData> = {};

  // Try Express backend first when available (live 1:1 TradingView Scanner!)
  if (!isStaticHosting()) {
    try {
      const resp = await fetchWithTimeout('/api/quotes', 7000, undefined, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbols: symbols.slice(0, 80) }),
      });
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

  // Dynamically hydrate ALL 7 live global & Russian exchanges (~8,500+ pairs!) in parallel!
  await Promise.allSettled([
    // 1. Binance Vision (ALL ~3,700+ spot pairs)
    (async () => {
      try {
        const resp = await fetchWithTimeout('https://data-api.binance.vision/api/v3/ticker/price', 6000);
        if (resp.ok) {
          const arr = await resp.json();
          if (Array.isArray(arr)) {
            for (const r of arr) {
              const sym = String(r.symbol || '');
              const m = sym.match(/^([A-Z0-9]+?)(USDT|USDC|FDUSD|BTC|ETH|EUR|TRY|BRL|JPY)$/);
              if (!m) continue;
              push({
                fullSymbol: `BINANCE:${sym}`,
                symbol: sym,
                description: `${m[1]} / ${m[2]} (Binance Spot)`,
                exchange: 'BINANCE',
                type: 'crypto',
                currency: m[2],
              });
            }
          }
        }
      } catch {}
    })(),
    // 2. OKX Spot + Perpetual Swaps (RF-native without VPN! ~1,500+ pairs)
    (async () => {
      try {
        const [spotResp, swapResp] = await Promise.allSettled([
          fetchWithTimeout('https://www.okx.com/api/v5/market/tickers?instType=SPOT', 6000),
          fetchWithTimeout('https://www.okx.com/api/v5/market/tickers?instType=SWAP', 6000),
        ]);
        if (spotResp.status === 'fulfilled' && spotResp.value.ok) {
          const data = await spotResp.value.json();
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
        if (swapResp.status === 'fulfilled' && swapResp.value.ok) {
          const data = await swapResp.value.json();
          for (const item of data?.data || []) {
            const inst = String(item.instId || '');
            const parts = inst.split('-');
            if (parts.length < 2) continue;
            const clean = `${parts[0]}${parts[1]}.P`;
            push({
              fullSymbol: `OKX:${clean}`,
              symbol: clean,
              description: `${parts[0]}/${parts[1]} Perpetual (OKX)`,
              exchange: 'OKX',
              type: 'crypto',
              currency: parts[1],
            });
          }
        }
      } catch {}
    })(),
    // 3. Bitget Spot (~900+ pairs, CORS *)
    (async () => {
      try {
        const resp = await fetchWithTimeout('https://api.bitget.com/api/v2/spot/public/symbols', 6000);
        if (resp.ok) {
          const data = await resp.json();
          for (const s of data?.data || []) {
            if (s.status !== 'online') continue;
            push({
              fullSymbol: `BITGET:${s.symbol}`,
              symbol: s.symbol,
              description: `${s.baseCoin} / ${s.quoteCoin} (Bitget Spot)`,
              exchange: 'BITGET',
              type: 'crypto',
              currency: s.quoteCoin || 'USDT',
            });
          }
        }
      } catch {}
    })(),
    // 4. Coinbase Exchange (~600+ USD/EUR/GBP pairs, CORS *)
    (async () => {
      try {
        const resp = await fetchWithTimeout('https://api.exchange.coinbase.com/products', 6000);
        if (resp.ok) {
          const arr = await resp.json();
          if (Array.isArray(arr)) {
            for (const p of arr) {
              if (p.status !== 'online') continue;
              const clean = String(p.id || '').replace('-', '');
              push({
                fullSymbol: `COINBASE:${clean}`,
                symbol: clean,
                description: `${p.base_currency} / ${p.quote_currency} (Coinbase)`,
                exchange: 'COINBASE',
                type: 'crypto',
                currency: p.quote_currency || 'USD',
              });
            }
          }
        }
      } catch {}
    })(),
    // 5. Kraken (~1,000+ Crypto & Forex pairs)
    (async () => {
      try {
        const resp = await fetchWithTimeout('https://api.kraken.com/0/public/AssetPairs', 6000);
        if (resp.ok) {
          const data = await resp.json();
          for (const info of Object.values<any>(data?.result || {})) {
            const wsName = String(info?.wsname || '');
            if (!wsName.includes('/')) continue;
            const [b, q] = wsName.split('/');
            const clean = `${b}${q}`.replace(/[^A-Z0-9]/g, '');
            const isFx = ['EUR', 'GBP', 'USD', 'JPY', 'CHF', 'AUD', 'CAD'].includes(b) &&
              ['EUR', 'GBP', 'USD', 'JPY', 'CHF', 'AUD', 'CAD'].includes(q);
            push({
              fullSymbol: `${isFx ? 'FX' : 'KRAKEN'}:${clean}`,
              symbol: clean,
              description: `${wsName} (${isFx ? 'Forex' : 'Kraken'})`,
              exchange: isFx ? 'FX' : 'KRAKEN',
              type: isFx ? 'forex' : 'crypto',
              currency: q,
            });
          }
        }
      } catch {}
    })(),
    // 6. Hyperliquid Perpetuals (~235+ perps, CORS *)
    (async () => {
      try {
        const resp = await fetchWithTimeout('https://api.hyperliquid.xyz/info', 5500, undefined, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'meta' }),
        });
        if (resp.ok) {
          const data = await resp.json();
          for (const u of data?.universe || []) {
            const coin = String(u.name || '');
            if (!coin) continue;
            push({
              fullSymbol: `HYPERLIQUID:${coin}USD.P`,
              symbol: `${coin}USD.P`,
              description: `${coin} / USD Perpetual (Hyperliquid)`,
              exchange: 'HYPERLIQUID',
              type: 'crypto',
              currency: 'USD',
            });
          }
        }
      } catch {}
    })(),
    // 7. MOEX ISS (ALL 500+ Russian TQBR stocks + Indices + Currency CETS pairs, Russia-native!)
    (async () => {
      try {
        const [sharesResp, idxResp] = await Promise.allSettled([
          fetchWithTimeout(
            'https://iss.moex.com/iss/engines/stock/markets/shares/boards/TQBR/securities.json?iss.meta=off&iss.only=securities&securities.columns=SECID,SHORTNAME,SECNAME',
            6000
          ),
          fetchWithTimeout(
            'https://iss.moex.com/iss/engines/stock/markets/index/securities.json?iss.meta=off&iss.only=securities&securities.columns=SECID,SHORTNAME',
            6000
          ),
        ]);
        if (sharesResp.status === 'fulfilled' && sharesResp.value.ok) {
          const data = await sharesResp.value.json();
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
        if (idxResp.status === 'fulfilled' && idxResp.value.ok) {
          const data = await idxResp.value.json();
          for (const r of (data?.securities?.data || []).slice(0, 80)) {
            const secid = String(r[0] || '');
            if (!secid) continue;
            push({
              fullSymbol: `RUS:${secid}`,
              symbol: secid,
              description: `${String(r[1] || secid)} (Индекс MOEX)`,
              exchange: 'MOEX',
              type: 'index',
              currency: 'RUB',
            });
          }
        }
      } catch {}
    })(),
  ]);

  // 8. Complete World Forex Cross Matrix (ALL combinations of top 18 world currencies -> ~300 Forex pairs!)
  const fxMajorOrder = ['EUR', 'GBP', 'AUD', 'NZD', 'USD', 'CAD', 'CHF', 'JPY', 'CNY', 'RUB', 'TRY', 'PLN', 'SEK', 'NOK', 'SGD', 'HKD', 'MXN', 'ZAR', 'BRL', 'INR', 'KZT'];
  for (let i = 0; i < fxMajorOrder.length; i++) {
    for (let j = i + 1; j < fxMajorOrder.length; j++) {
      const a = fxMajorOrder[i];
      const b = fxMajorOrder[j];
      const code = `${a}${b}`;
      const isG10 = i < 8 && j < 8;
      push({
        fullSymbol: `${isG10 ? 'FX' : 'FX_IDC'}:${code}`,
        symbol: code,
        description: `${a} / ${b} (Forex)`,
        exchange: isG10 ? 'FX' : 'FX_IDC',
        type: 'forex',
        currency: b,
      });
    }
  }

  liveUniverseCache = { loadedAt: Date.now(), items: collected };
  return collected;
}

export async function searchSymbolsSmart(
  query: string,
  type = 'all',
  signal?: AbortSignal
): Promise<SearchSymbolItem[]> {
  // 1. On Node server, proxy TradingView's complete 1:1 global database (millions of tickers!)
  if (!isStaticHosting()) {
    try {
      const resp = await fetch(
        `/api/search?q=${encodeURIComponent(query)}&type=${encodeURIComponent(type)}`,
        { signal }
      );
      if (resp.ok && resp.headers.get('content-type')?.includes('application/json')) {
        const data = await resp.json();
        const rows = Array.isArray(data.symbols) ? data.symbols : Array.isArray(data.items) ? data.items : [];
        if (rows.length > 0) return rows;
      }
    } catch {}
  }

  // 2. Full dynamic live universe (~8,500+ live exchange tickers + full world Forex matrix + Stocks/Futures/Indices)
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
    .slice(0, 60);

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
