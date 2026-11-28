import { CATALOG_SYMBOLS, SYMBOL_LOOKUP } from '../data/catalog';
import { QuoteData, SearchSymbolItem } from '../types/market';
import { OHLCVCandle } from '../engine/pine/types';

export function isStaticHosting(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return host.endsWith('github.io') || host.endsWith('pages.dev') || host.endsWith('netlify.app');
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

// Deterministic realistic fallback OHLCV series ONLY used on static hosts for CORS-blocked feeds (e.g. US stocks/FX)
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

  const volScale = interval === 'D' ? 0.016 : interval === '240' ? 0.009 : 0.005;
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
      volume: Math.round((50000 + rand() * 350000) * (1 + Math.abs(close - open) / Math.max(1e-6, open) * 20)),
    });
  }
  return out;
}

// ==================== 1. SMART CANDLES FETCH (Express -> Direct Binance/MOEX CORS) ====================
export async function fetchCandlesSmart(
  fullSymbol: string,
  interval: string,
  fallbackPrice = 100
): Promise<{ candles: OHLCVCandle[]; source: string }> {
  // Try Express backend first when not on static GitHub Pages
  if (!isStaticHosting()) {
    try {
      const resp = await fetch(
        `/api/candles?symbol=${encodeURIComponent(fullSymbol)}&interval=${encodeURIComponent(interval)}`
      );
      if (resp.ok && resp.headers.get('content-type')?.includes('application/json')) {
        const data = await resp.json();
        if (Array.isArray(data.candles) && data.candles.length > 0) {
          return { candles: data.candles, source: data.source || 'Live OHLCV' };
        }
      }
    } catch {
      // fall through to direct browser CORS APIs
    }
  }

  const [exRaw, tickRaw] = fullSymbol.includes(':') ? fullSymbol.split(':') : ['', fullSymbol];
  const ex = exRaw.toUpperCase();
  const ticker = tickRaw.toUpperCase();

  // Direct CORS-enabled Binance Vision API (Crypto + Gold via PAXGUSDT)
  const isCrypto =
    ex === 'BINANCE' || ex === 'OKX' || ex === 'BYBIT' || ex === 'CRYPTO' || ticker.endsWith('USDT');
  const binTicker =
    isCrypto
      ? ticker.replace(/\.P$/i, '')
      : fullSymbol === 'TVC:GOLD' || fullSymbol === 'OANDA:XAUUSD'
      ? 'PAXGUSDT'
      : null;

  if (binTicker) {
    try {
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
      const resp = await fetch(url);
      if (resp.ok) {
        const arr = await resp.json();
        const candles: OHLCVCandle[] = arr.map((k: any) => ({
          time: Math.floor(Number(k[0]) / 1000),
          open: Number(k[1]),
          high: Number(k[2]),
          low: Number(k[3]),
          close: Number(k[4]),
          volume: Number(k[5]),
        }));
        if (candles.length > 0) {
          return {
            candles,
            source: binTicker === 'PAXGUSDT' ? 'Binance Gold Live OHLCV' : 'Binance Live OHLCV',
          };
        }
      }
    } catch {}
  }

  // Direct CORS-enabled MOEX ISS API (Russian stocks & indices)
  if (ex === 'RUS' || ex === 'MOEX') {
    try {
      const isIndex = ticker === 'IRUS' || ticker === 'IMOEX' || ticker === 'RTSI';
      const sec = ticker === 'IRUS' ? 'IMOEX' : ticker;
      const market = isIndex ? 'index' : 'shares';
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
      const url = `https://iss.moex.com/iss/engines/stock/markets/${market}/securities/${encodeURIComponent(sec)}/candles.json?interval=${mIv}&iss.reverse=true&iss.meta=off`;
      const resp = await fetch(url);
      if (resp.ok) {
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
        const finalCandles = interval === '240' ? aggregateCandles(dedup, 4) : dedup;
        if (finalCandles.length > 0) {
          return { candles: finalCandles, source: 'МосБиржа (MOEX ISS) Live OHLCV' };
        }
      }
    } catch {}
  }

  // Fallback anchored simulation for static hosts when feed doesn't support browser CORS
  const cat = SYMBOL_LOOKUP[fullSymbol];
  const anchor = fallbackPrice || cat?.fallbackPrice || 100;
  return {
    candles: buildAnchoredCandles(fullSymbol, interval, anchor),
    source: 'Static Preview OHLCV (подключите Node-сервер для Yahoo)',
  };
}

// ==================== 2. SMART QUOTES FETCH ====================
export async function fetchQuotesSmart(symbols: string[]): Promise<Record<string, QuoteData>> {
  if (!isStaticHosting()) {
    try {
      const resp = await fetch('/api/quotes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbols }),
      });
      if (resp.ok && resp.headers.get('content-type')?.includes('application/json')) {
        const data = await resp.json();
        if (data.quotes) return data.quotes;
      }
    } catch {}
  }

  const out: Record<string, QuoteData> = {};
  const cryptoMap = new Map<string, string>(); // BTCUSDT -> BINANCE:BTCUSDT
  for (const s of symbols) {
    if (s.startsWith('BINANCE:') || s.endsWith('USDT')) {
      const tk = s.includes(':') ? s.split(':')[1] : s;
      cryptoMap.set(tk.toUpperCase(), s);
    }
  }

  // Live Binance 24h prices directly from browser (ACAO: *)
  if (cryptoMap.size > 0) {
    try {
      const list = JSON.stringify(Array.from(cryptoMap.keys()));
      const resp = await fetch(
        `https://data-api.binance.vision/api/v3/ticker/24hr?symbols=${encodeURIComponent(list)}`
      );
      if (resp.ok) {
        const arr = await resp.json();
        for (const item of arr) {
          const full = cryptoMap.get(String(item.symbol).toUpperCase());
          if (!full) continue;
          const meta = SYMBOL_LOOKUP[full];
          out[full] = {
            fullSymbol: full,
            symbol: item.symbol,
            description: meta?.nameRu || item.symbol,
            logoid: meta?.logoid,
            baseLogoid: meta?.baseLogoid,
            currencyLogoid: meta?.currencyLogoid,
            close: Number(item.lastPrice),
            change: Number(item.priceChangePercent),
            changeAbs: Number(item.priceChange),
            volume: Number(item.quoteVolume),
            currency: 'USD',
            exchange: 'BINANCE',
          };
        }
      }
    } catch {}
  }

  // Live MOEX Russian shares directly from browser (ACAO echoed)
  const rusWanted = symbols.filter((s) => s.startsWith('RUS:'));
  if (rusWanted.length > 0) {
    try {
      const resp = await fetch(
        'https://iss.moex.com/iss/engines/stock/markets/shares/boards/TQBR/securities.json?iss.meta=off&iss.only=marketdata&marketdata.columns=SECID,LAST,LASTTOPREVPRICE,VALTODAY'
      );
      if (resp.ok) {
        const data = await resp.json();
        const rows: any[][] = data?.marketdata?.data || [];
        const map = new Map<string, any[]>();
        for (const r of rows) map.set(String(r[0]), r);
        for (const full of rusWanted) {
          const sec = full.split(':')[1];
          const row = map.get(sec);
          if (!row || row[1] == null) continue;
          const meta = SYMBOL_LOOKUP[full];
          const price = Number(row[1]);
          const chg = Number(row[2] || 0);
          out[full] = {
            fullSymbol: full,
            symbol: sec,
            description: meta?.nameRu || sec,
            logoid: meta?.logoid,
            close: price,
            change: chg,
            changeAbs: (price * chg) / 100,
            volume: Number(row[3] || 0),
            currency: 'RUB',
            exchange: 'RUS',
          };
        }
      }
    } catch {}
  }

  return out;
}

// ==================== 3. SMART SYMBOL SEARCH ====================
export async function searchSymbolsSmart(
  query: string,
  type?: string,
  signal?: AbortSignal
): Promise<SearchSymbolItem[]> {
  if (!isStaticHosting()) {
    try {
      const params = new URLSearchParams({ q: query });
      if (type && type !== 'all') params.set('type', type);
      const resp = await fetch(`/api/search?${params.toString()}`, { signal });
      if (resp.ok && resp.headers.get('content-type')?.includes('application/json')) {
        const data = await resp.json();
        if (Array.isArray(data.symbols)) return data.symbols;
      }
    } catch (e: any) {
      if (e?.name === 'AbortError') throw e;
    }
  }

  const q = query.trim().toLowerCase();
  return CATALOG_SYMBOLS.filter((s) => {
    if (type && type !== 'all' && s.category !== type) return false;
    if (!q) return true;
    return (
      s.symbol.toLowerCase().includes(q) ||
      s.fullSymbol.toLowerCase().includes(q) ||
      s.nameRu.toLowerCase().includes(q) ||
      s.exchange.toLowerCase().includes(q)
    );
  }).map((s) => ({
    fullSymbol: s.fullSymbol,
    symbol: s.symbol,
    description: s.nameRu,
    exchange: s.exchange,
    type: s.category,
    currency: s.currency,
    logoid: s.logoid,
    baseLogoid: s.baseLogoid,
    currencyLogoid: s.currencyLogoid,
  }));
}

// ==================== 4. SMART SCANNER FETCH ====================
export async function fetchScannerSmart(params: {
  market: string;
  sort?: string;
  limit?: number;
  search?: string;
}): Promise<QuoteData[]> {
  const { market, sort = 'volume', limit = 30, search = '' } = params;

  if (!isStaticHosting()) {
    try {
      const qs = new URLSearchParams({ market, sort, limit: String(limit) });
      if (search) qs.set('search', search);
      const resp = await fetch(`/api/scanner?${qs.toString()}`);
      if (resp.ok && resp.headers.get('content-type')?.includes('application/json')) {
        const data = await resp.json();
        const list = data.rows || data.items;
        if (Array.isArray(list) && list.length > 0) return list;
      }
    } catch {}
  }

  const q = search.trim().toLowerCase();

  // Direct live Binance Crypto Scanner
  if (market === 'crypto') {
    try {
      const resp = await fetch('https://data-api.binance.vision/api/v3/ticker/24hr');
      if (resp.ok) {
        const all = await resp.json();
        let items: QuoteData[] = all
          .filter((x: any) => String(x.symbol).endsWith('USDT') && Number(x.quoteVolume) > 5_000_000)
          .map((x: any) => {
            const full = `BINANCE:${x.symbol}`;
            const meta = SYMBOL_LOOKUP[full];
            return {
              fullSymbol: full,
              symbol: x.symbol,
              description: meta?.nameRu || `${String(x.symbol).replace('USDT', '')} / Tether`,
              logoid: meta?.logoid,
              baseLogoid: meta?.baseLogoid,
              currencyLogoid: meta?.currencyLogoid,
              close: Number(x.lastPrice),
              change: Number(x.priceChangePercent),
              changeAbs: Number(x.priceChange),
              volume: Number(x.quoteVolume),
              currency: 'USD',
              exchange: 'BINANCE',
              recommend: Number(x.priceChangePercent) > 2 ? 0.5 : Number(x.priceChangePercent) < -2 ? -0.5 : 0,
            };
          });
        if (q) {
          items = items.filter(
            (i) => i.symbol.toLowerCase().includes(q) || i.description.toLowerCase().includes(q)
          );
        }
        items.sort((a, b) => {
          if (sort === 'gainers') return (b.change || 0) - (a.change || 0);
          if (sort === 'losers') return (a.change || 0) - (b.change || 0);
          if (sort === 'volatile') return Math.abs(b.change || 0) - Math.abs(a.change || 0);
          return (b.volume || 0) - (a.volume || 0);
        });
        return items.slice(0, limit);
      }
    } catch {}
  }

  // Direct live MOEX Russian Shares Scanner
  if (market === 'russia') {
    try {
      const resp = await fetch(
        'https://iss.moex.com/iss/engines/stock/markets/shares/boards/TQBR/securities.json?iss.meta=off&marketdata.columns=SECID,LAST,LASTTOPREVPRICE,VALTODAY,VOLTODAY&securities.columns=SECID,SHORTNAME'
      );
      if (resp.ok) {
        const data = await resp.json();
        const names = new Map<string, string>(
          (data?.securities?.data || []).map((r: any[]) => [String(r[0]), String(r[1])])
        );
        let items: QuoteData[] = (data?.marketdata?.data || [])
          .filter((r: any[]) => r[1] != null && Number(r[3] || 0) > 1_000_000)
          .map((r: any[]) => {
            const sec = String(r[0]);
            const full = `RUS:${sec}`;
            const meta = SYMBOL_LOOKUP[full];
            const close = Number(r[1]);
            const chg = Number(r[2] || 0);
            return {
              fullSymbol: full,
              symbol: sec,
              description: meta?.nameRu || names.get(sec) || sec,
              logoid: meta?.logoid,
              close,
              change: chg,
              changeAbs: (close * chg) / 100,
              volume: Number(r[3] || 0),
              currency: 'RUB',
              exchange: 'RUS',
              recommend: chg > 1.5 ? 0.5 : chg < -1.5 ? -0.5 : 0,
            };
          });
        if (q) {
          items = items.filter(
            (i) => i.symbol.toLowerCase().includes(q) || i.description.toLowerCase().includes(q)
          );
        }
        items.sort((a, b) => {
          if (sort === 'gainers') return (b.change || 0) - (a.change || 0);
          if (sort === 'losers') return (a.change || 0) - (b.change || 0);
          if (sort === 'volatile') return Math.abs(b.change || 0) - Math.abs(a.change || 0);
          return (b.volume || 0) - (a.volume || 0);
        });
        return items.slice(0, limit);
      }
    } catch {}
  }

  // Fallback to curated catalog for america/forex/futures on static hosts
  const catMap: Record<string, string[]> = {
    russia: ['russia'],
    america: ['usa'],
    crypto: ['crypto'],
    forex: ['forex'],
    futures: ['futures', 'index'],
  };
  const cats = catMap[market] || ['russia', 'usa'];
  let list = CATALOG_SYMBOLS.filter((s) => cats.includes(s.category)).map((s) => ({
    fullSymbol: s.fullSymbol,
    symbol: s.symbol,
    description: s.nameRu,
    logoid: s.logoid,
    baseLogoid: s.baseLogoid,
    currencyLogoid: s.currencyLogoid,
    close: s.fallbackPrice,
    change: s.fallbackChange,
    changeAbs: (s.fallbackPrice * s.fallbackChange) / 100,
    volume: 1000000,
    currency: s.currency,
    exchange: s.exchange,
    recommend: s.fallbackChange > 1 ? 0.45 : s.fallbackChange < -1 ? -0.45 : 0,
  }));
  if (q) {
    list = list.filter(
      (i) => i.symbol.toLowerCase().includes(q) || i.description.toLowerCase().includes(q)
    );
  }
  list.sort((a, b) => {
    if (sort === 'gainers') return (b.change || 0) - (a.change || 0);
    if (sort === 'losers') return (a.change || 0) - (b.change || 0);
    if (sort === 'volatile') return Math.abs(b.change || 0) - Math.abs(a.change || 0);
    return (b.close || 0) - (a.close || 0);
  });
  return list.slice(0, limit);
}
