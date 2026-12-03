import express from 'express';
import { registerBinaryApi } from './binary-api.mjs';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, '../dist');
const aiStorePath = path.join(__dirname, '.ai-keys-store.json');
const ADMIN_API_SECRET = process.env.ADMIN_API_SECRET || crypto.randomBytes(24).toString('hex');

let pineEngine = null;
try {
  pineEngine = await import('./pine-engine.mjs');
} catch {
  console.warn('Note: server/pine-engine.mjs not built yet; run `npm run build` to enable server-side Pine execution.');
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Defensive Security Headers (Anti-XSS, Clickjacking, MIME-sniffing, Referrer leakage)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (process.env.SPACE_ID) {
    // Allow embedding inside Hugging Face Spaces iframe while blocking arbitrary third-party clickjacking
    res.setHeader('Content-Security-Policy', "frame-ancestors 'self' https://huggingface.co https://*.hf.space");
  } else {
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  }
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  next();
});

// Strict request payload cap (Anti-Body-Flood DoS)
app.use(express.json({ limit: '256kb' }));

// Timing-safe secret comparison (prevents timing side-channel attacks on tokens)
function safeEqualStr(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// Strict Symbol & Interval allowlist validation (prevents SSRF & upstream URL path injection)
const SYMBOL_RE = /^[A-Za-z0-9_.:!\-\/]{1,40}$/;
const ALLOWED_INTERVALS = new Set(['1', '5', '15', '30', '60', '240', 'D', 'W', 'M']);
function sanitizeSymbol(raw, fallback = 'BINANCE:BTCUSDT') {
  const s = String(raw || '').trim();
  return SYMBOL_RE.test(s) ? s : fallback;
}
function sanitizeInterval(raw) {
  const iv = String(raw || '60').trim();
  return ALLOWED_INTERVALS.has(iv) ? iv : '60';
}

// Bounded Sliding-Window Anti-DDoS Rate Limiter (memory-capped against IP-rotation floods)
function createRateLimiter({ windowMs, max, keyFn }) {
  const buckets = new Map();
  return (req, res, next) => {
    const now = Date.now();
    if (buckets.size > 10_000) {
      for (const [k, v] of buckets) {
        if (now > v.resetAt) buckets.delete(k);
        if (buckets.size <= 5_000) break;
      }
      if (buckets.size > 10_000) buckets.clear();
    }
    const key = keyFn(req);
    let entry = buckets.get(key);
    if (!entry || now > entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      buckets.set(key, entry);
    }
    entry.count += 1;
    const remaining = Math.max(0, max - entry.count);
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(entry.resetAt / 1000)));
    if (entry.count > max) {
      const retrySec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retrySec));
      return res.status(429).json({
        ok: false,
        status: 429,
        error: `Too Many Requests — rate limit exceeded. Retry after ${retrySec}s.`,
      });
    }
    next();
  };
}

// Global API IP limiter (120 req/min per IP) & strict Admin limiter (15 req/min per IP)
app.use(
  '/api',
  createRateLimiter({
    windowMs: 60_000,
    max: 120,
    keyFn: (req) => req.ip || req.socket?.remoteAddress || 'unknown',
  })
);
app.use(
  '/api/admin',
  createRateLimiter({
    windowMs: 60_000,
    max: 15,
    keyFn: (req) => `admin:${req.ip || req.socket?.remoteAddress || 'unknown'}`,
  })
);

// Simple in-memory TTL cache
const cache = new Map();
function getCache(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expires) {
    cache.delete(key);
    return null;
  }
  return entry.data;
}
function setCache(key, data, ttlMs) {
  if (cache.size > 500) {
    const firstKey = cache.keys().next().value;
    cache.delete(firstKey);
  }
  cache.set(key, { data, expires: Date.now() + ttlMs });
}

const TV_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Origin: 'https://ru.tradingview.com',
  Referer: 'https://ru.tradingview.com/',
  Accept: 'application/json',
};

const QUOTE_COLUMNS = [
  'name',
  'description',
  'logoid',
  'base_currency_logoid',
  'currency_logoid',
  'close',
  'change',
  'change_abs',
  'volume',
  'currency',
  'Recommend.All',
  'high',
  'low',
  'open',
  'market_cap_basic',
  'price_earnings_ttm',
  'dividends_yield_current',
  'sector',
  'type',
  'exchange',
];

function mapScannerRow(row) {
  const d = row.d || [];
  const fullSymbol = row.s || '';
  const [exchangeFromS, tickerFromS] = fullSymbol.includes(':')
    ? fullSymbol.split(':')
    : ['', fullSymbol];
  return {
    fullSymbol,
    symbol: d[0] || tickerFromS,
    description: d[1] || tickerFromS,
    logoid: d[2] || '',
    baseLogoid: d[3] || '',
    currencyLogoid: d[4] || '',
    close: typeof d[5] === 'number' ? d[5] : null,
    change: typeof d[6] === 'number' ? d[6] : null,
    changeAbs: typeof d[7] === 'number' ? d[7] : null,
    volume: typeof d[8] === 'number' ? d[8] : null,
    currency: d[9] || '',
    recommend: typeof d[10] === 'number' ? d[10] : null,
    high: typeof d[11] === 'number' ? d[11] : null,
    low: typeof d[12] === 'number' ? d[12] : null,
    open: typeof d[13] === 'number' ? d[13] : null,
    marketCap: typeof d[14] === 'number' ? d[14] : null,
    pe: typeof d[15] === 'number' ? d[15] : null,
    divYield: typeof d[16] === 'number' ? d[16] : null,
    sector: d[17] || '',
    type: d[18] || '',
    exchange: d[19] || exchangeFromS,
  };
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

// Live TradingView Symbol Search proxy (Russian descriptions!)
app.get('/api/search', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const type = String(req.query.type || '').trim();
    const exchange = String(req.query.exchange || '').trim();
    const cacheKey = `search:${q}:${type}:${exchange}`;
    const cached = getCache(cacheKey);
    if (cached) return res.json(cached);

    const params = new URLSearchParams({
      text: q,
      hl: '0',
      lang: 'ru',
      domain: 'production',
    });
    if (type && type !== 'all') params.set('search_type', type);
    if (exchange) params.set('exchange', exchange);

    const url = `https://symbol-search.tradingview.com/symbol_search/v3/?${params.toString()}`;
    const resp = await fetch(url, { headers: TV_HEADERS, signal: AbortSignal.timeout(10_000) });
    if (!resp.ok) throw new Error(`TV search HTTP ${resp.status}`);
    const data = await resp.json();

    const items = (data.symbols || []).slice(0, 35).map((s) => {
      const prefix = s.prefix || s.exchange || '';
      const ticker = s.symbol || '';
      return {
        fullSymbol: prefix ? `${prefix}:${ticker}` : ticker,
        symbol: ticker,
        description: s.description || ticker,
        exchange: prefix,
        type: s.type || 'stock',
        country: s.country || '',
        currency: s.currency_code || '',
        logoid: s.logoid || (s.logo && s.logo.logoid) || '',
        baseLogoid: s['base-currency-logoid'] || '',
        currencyLogoid: s['currency-logoid'] || '',
      };
    });

    const payload = { symbols: items };
    setCache(cacheKey, payload, 60_000);
    res.json(payload);
  } catch (err) {
    console.error('Search error:', err.message);
    res.status(200).json({ symbols: [], error: err.message });
  }
});

// Live TradingView batch quotes via scanner.tradingview.com/global/scan
app.post('/api/quotes', async (req, res) => {
  try {
    const rawSymbols = Array.isArray(req.body?.symbols) ? req.body.symbols : [];
    const symbols = [...new Set(rawSymbols.filter((s) => typeof s === 'string' && SYMBOL_RE.test(s.trim())).map((s) => s.trim()))].slice(0, 80);
    if (!symbols.length) return res.json({ quotes: {} });

    const cacheKey = `quotes:${symbols.slice().sort().join(',')}`;
    const cached = getCache(cacheKey);
    if (cached) return res.json(cached);

    const resp = await fetch('https://scanner.tradingview.com/global/scan', {
      method: 'POST',
      headers: { ...TV_HEADERS, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({
        symbols: { tickers: symbols, query: { types: [] } },
        columns: QUOTE_COLUMNS,
      }),
    });
    if (!resp.ok) throw new Error(`TV quotes HTTP ${resp.status}`);
    const data = await resp.json();

    const quotes = {};
    for (const row of data.data || []) {
      const mapped = mapScannerRow(row);
      quotes[mapped.fullSymbol] = mapped;
    }

    const payload = { quotes, updatedAt: Date.now() };
    setCache(cacheKey, payload, 15_000);
    res.json(payload);
  } catch (err) {
    console.error('Quotes error:', err.message);
    res.status(200).json({ quotes: {}, error: err.message });
  }
});

// Live TradingView Market Scanner / Movers
app.get('/api/scanner', async (req, res) => {
  try {
    const market = String(req.query.market || 'russia');
    const sort = String(req.query.sort || 'volume');
    const limit = Math.min(Number(req.query.limit || 30), 100);
    const search = String(req.query.search || '').trim();
    const sector = String(req.query.sector || '').trim();

    const cacheKey = `scanner:${market}:${sort}:${limit}:${search}:${sector}`;
    const cached = getCache(cacheKey);
    if (cached) return res.json(cached);

    const endpointMap = {
      russia: 'https://scanner.tradingview.com/russia/scan',
      america: 'https://scanner.tradingview.com/america/scan',
      crypto: 'https://scanner.tradingview.com/crypto/scan',
      forex: 'https://scanner.tradingview.com/forex/scan',
      futures: 'https://scanner.tradingview.com/futures/scan',
    };
    const scanUrl = endpointMap[market] || endpointMap.russia;

    const filters = [{ left: 'close', operation: 'nempty' }];
    if (market === 'russia' || market === 'america') {
      filters.push({ left: 'type', operation: 'in_range', right: ['stock', 'dr'] });
      filters.push({ left: 'volume', operation: 'greater', right: 1000 });
    }
    if (market === 'crypto') {
      filters.push({ left: 'exchange', operation: 'equal', right: 'BINANCE' });
      filters.push({ left: 'currency', operation: 'equal', right: 'USDT' });
      filters.push({ left: 'type', operation: 'equal', right: 'spot' });
    }
    if (search) {
      filters.push({ left: 'name,description', operation: 'match', right: search });
    }
    if (sector && sector !== 'all') {
      filters.push({ left: 'sector', operation: 'equal', right: sector });
    }

    let sortObj = { sortBy: 'Value.Traded', sortOrder: 'desc' };
    if (sort === 'volume') {
      sortObj = market === 'forex'
        ? { sortBy: 'change', sortOrder: 'desc' }
        : { sortBy: market === 'crypto' ? '24h_vol|5' : 'Value.Traded', sortOrder: 'desc' };
    } else if (sort === 'gainers') {
      sortObj = { sortBy: 'change', sortOrder: 'desc' };
    } else if (sort === 'losers') {
      sortObj = { sortBy: 'change', sortOrder: 'asc' };
    } else if (sort === 'volatile') {
      sortObj = { sortBy: 'Volatility.D', sortOrder: 'desc' };
    } else if (sort === 'cap') {
      sortObj = { sortBy: market === 'crypto' ? '24h_vol|5' : 'market_cap_basic', sortOrder: 'desc' };
    }

    const FOREX_MAJORS = [
      'FX_IDC:USDRUB', 'FX_IDC:EURRUB', 'FX_IDC:CNYRUB', 'FX_IDC:GBPRUB',
      'FX:EURUSD', 'FX:GBPUSD', 'FX:USDJPY', 'FX:USDCHF', 'FX:AUDUSD',
      'FX:USDCAD', 'FX:NZDUSD', 'FX:EURGBP', 'FX:EURJPY', 'FX:GBPJPY',
      'FX:EURCHF', 'FX:AUDJPY', 'FX:EURAUD', 'FX_IDC:USDTRY', 'FX_IDC:USDKZT',
      'FX_IDC:CHFRUB',
    ];

    const body =
      market === 'forex' && !search
        ? {
            symbols: { tickers: FOREX_MAJORS, query: { types: [] } },
            options: { lang: 'ru' },
            columns: QUOTE_COLUMNS,
            sort: sortObj,
          }
        : {
            filter: filters,
            options: { lang: 'ru' },
            symbols: { query: { types: [] }, tickers: [] },
            columns: QUOTE_COLUMNS,
            sort: sortObj,
            range: [0, limit],
          };

    const resp = await fetch(scanUrl, {
      method: 'POST',
      headers: { ...TV_HEADERS, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify(body),
    });
    if (!resp.ok) throw new Error(`TV scanner HTTP ${resp.status}`);
    const data = await resp.json();

    const rows = (data.data || []).map(mapScannerRow);
    const payload = { totalCount: data.totalCount || rows.length, rows, updatedAt: Date.now() };
    setCache(cacheKey, payload, 25_000);
    res.json(payload);
  } catch (err) {
    console.error('Scanner error:', err.message);
    res.status(200).json({ totalCount: 0, rows: [], error: err.message });
  }
});

// ==================== REAL HISTORICAL OHLCV CANDLES API ====================
function aggregateCandles(candles, factor) {
  if (factor <= 1 || !candles.length) return candles;
  const out = [];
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

const YAHOO_SYMBOL_MAP = {
  'SP:SPX': '^GSPC',
  'FOREXCOM:SPXUSD': '^GSPC',
  'NASDAQ:NDX': '^NDX',
  'FOREXCOM:NSXUSD': '^NDX',
  'TVC:NI225': '^N225',
  'FOREXCOM:JP225': '^N225',
  'FTSE:UKX': '^FTSE',
  'FOREXCOM:UKXGBP': '^FTSE',
  'TVC:DXY': 'DX-Y.NYB',
  'TVC:GOLD': 'GC=F',
  'OANDA:XAUUSD': 'GC=F',
  'TVC:SILVER': 'SI=F',
  'OANDA:XAGUSD': 'SI=F',
  'TVC:UKOIL': 'BZ=F',
  'NYMEX:CL1!': 'CL=F',
  'TVC:USOIL': 'CL=F',
  'NYMEX:NG1!': 'NG=F',
  'COMEX:HG1!': 'HG=F',
  'FX_IDC:USDRUB': 'RUB=X',
  'FX_IDC:EURRUB': 'EURRUB=X',
  'FX_IDC:CNYRUB': 'CNYRUB=X',
  'FX:EURUSD': 'EURUSD=X',
  'FX:GBPUSD': 'GBPUSD=X',
  'FX:USDJPY': 'JPY=X',
  'FX:USDCHF': 'CHF=X',
  'FX:AUDUSD': 'AUDUSD=X',
  'FX:USDCAD': 'CAD=X',
};

async function fetchBinanceCandles(ticker, interval, limit = 1000, beforeSec = null) {
  const ivMap = {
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
  const clean = ticker.replace(/\.P$/i, '').toUpperCase();
  const binIv = ivMap[interval] || '1h';
  const endPart = beforeSec ? `&endTime=${Math.floor((beforeSec - 1) * 1000)}` : '';
  const url = `https://data-api.binance.vision/api/v3/klines?symbol=${encodeURIComponent(clean)}&interval=${binIv}&limit=${limit}${endPart}`;
  const resp = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(10_000) });
  if (!resp.ok) throw new Error(`Binance HTTP ${resp.status}`);
  const arr = await resp.json();
  const mapped = arr.map((k) => ({
    time: Math.floor(Number(k[0]) / 1000),
    open: Number(k[1]),
    high: Number(k[2]),
    low: Number(k[3]),
    close: Number(k[4]),
    volume: Number(k[5]),
  }));
  return beforeSec ? mapped.filter((c) => c.time < beforeSec) : mapped;
}

async function fetchBitstampServer(pair, interval, beforeSec = null, limit = 1000) {
  const stepMap = { '1': 60, '5': 300, '15': 900, '30': 1800, '60': 3600, '240': 14400, D: 86400, W: 86400, M: 86400 };
  const step = stepMap[interval] || 3600;
  const endSec = beforeSec ? Math.floor(beforeSec - 1) : Math.floor(Date.now() / 1000);
  const url = `https://www.bitstamp.net/api/v2/ohlc/${encodeURIComponent(pair)}/?step=${step}&limit=${limit}&end=${endSec}`;
  const resp = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(10_000) });
  if (!resp.ok) throw new Error(`Bitstamp HTTP ${resp.status}`);
  const data = await resp.json();
  const rows = data?.data?.ohlc;
  if (!Array.isArray(rows) || !rows.length) throw new Error('Bitstamp empty');
  let parsed = rows
    .map((k) => ({
      time: Number(k.timestamp),
      open: Number(k.open),
      high: Number(k.high),
      low: Number(k.low),
      close: Number(k.close),
      volume: Number(k.volume || 0),
    }))
    .filter((c) => Number.isFinite(c.time) && Number.isFinite(c.close) && c.close > 0);
  if (interval === 'W') parsed = aggregateCandles(parsed, 7);
  if (interval === 'M') parsed = aggregateCandles(parsed, 30);
  return beforeSec ? parsed.filter((c) => c.time < beforeSec) : parsed;
}

function combineCandlesServer(c1, c2, op) {
  const m2 = new Map(c2.map((c) => [c.time, c]));
  const out = [];
  for (const a of c1) {
    const b = m2.get(a.time);
    if (!b || b.close <= 0 || b.open <= 0 || b.low <= 0 || b.high <= 0) continue;
    const calc = (x, y) => (op === 'mul' ? x * y : x / y);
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

async function fetchMoexCandles(ticker, interval, beforeSec = null) {
  const up = ticker.toUpperCase();
  const isIndex = up === 'IRUS' || up === 'IMOEX' || up === 'RTSI' || up === 'RGBI';
  const sec = up === 'IRUS' ? 'IMOEX' : up;
  const market = isIndex ? 'index' : 'shares';
  const moexIvMap = {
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
  const winDaysMap = { '1': 5, '5': 21, '15': 21, '30': 21, '60': 75, '240': 120, D: 730, W: 2190, M: 3650 };
  const mIv = moexIvMap[interval] || 24;
  const winDays = winDaysMap[interval] || 60;
  const endMs = beforeSec ? beforeSec * 1000 : Date.now();
  const fromStr = new Date(endMs - winDays * 86400_000).toISOString().slice(0, 10);
  const tillStr = new Date(endMs).toISOString().slice(0, 10);
  const rangePart = beforeSec
    ? `&from=${fromStr}&till=${tillStr}&iss.reverse=true`
    : `&from=${fromStr}&iss.reverse=true`;
  const url = `http://iss.moex.com/iss/engines/stock/markets/${market}/securities/${encodeURIComponent(sec)}/candles.json?interval=${mIv}${rangePart}&iss.meta=off`;
  const resp = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(10_000) });
  if (!resp.ok) throw new Error(`MOEX HTTP ${resp.status}`);
  const data = await resp.json();
  const cols = data?.candles?.columns || [];
  const rows = data?.candles?.data || [];
  const idx = Object.fromEntries(cols.map((c, i) => [c, i]));
  const parsed = rows
    .map((r) => {
      const begin = String(r[idx.begin] || '');
      const iso = begin.replace(' ', 'T') + '+03:00';
      const t = Math.floor(Date.parse(iso) / 1000);
      return {
        time: t,
        open: Number(r[idx.open]),
        high: Number(r[idx.high]),
        low: Number(r[idx.low]),
        close: Number(r[idx.close]),
        volume: Number(r[idx.volume] || 0),
      };
    })
    .filter((c) => Number.isFinite(c.time) && Number.isFinite(c.close) && (!beforeSec || c.time < beforeSec))
    .reverse();

  // Deduplicate ascending timestamps
  const dedup = [];
  for (const c of parsed) {
    if (!dedup.length || c.time > dedup[dedup.length - 1].time) dedup.push(c);
  }
  return interval === '240' ? aggregateCandles(dedup, 4) : dedup;
}

async function fetchYahooCandles(fullSymbol, ticker, interval, beforeSec = null) {
  const mapped =
    YAHOO_SYMBOL_MAP[fullSymbol] ||
    (fullSymbol.startsWith('FX:') || fullSymbol.startsWith('FX_IDC:')
      ? `${ticker}=X`
      : ticker.replace(/\./g, '-'));

  const yMap = {
    '1': { iv: '1m', range: '5d', winSec: 86400 * 5 },
    '5': { iv: '5m', range: '1mo', winSec: 86400 * 25 },
    '15': { iv: '15m', range: '1mo', winSec: 86400 * 25 },
    '30': { iv: '30m', range: '1mo', winSec: 86400 * 25 },
    '60': { iv: '1h', range: '6mo', winSec: 86400 * 180 },
    '240': { iv: '1h', range: '1y', winSec: 86400 * 240 },
    D: { iv: '1d', range: '5y', winSec: 86400 * 1825 },
    W: { iv: '1wk', range: '10y', winSec: 86400 * 3650 },
    M: { iv: '1mo', range: 'max', winSec: 86400 * 7300 },
  };
  const cfg = yMap[interval] || yMap.D;
  const rangeQs = beforeSec
    ? `period1=${Math.max(0, Math.floor(beforeSec - cfg.winSec))}&period2=${Math.floor(beforeSec)}`
    : `range=${cfg.range}`;
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(mapped)}?interval=${cfg.iv}&${rangeQs}`;
  const resp = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(10_000) });
  if (!resp.ok) throw new Error(`Yahoo HTTP ${resp.status}`);
  const data = await resp.json();
  const res = data?.chart?.result?.[0];
  if (!res) throw new Error('Yahoo empty result');
  const ts = res.timestamp || [];
  const q = res.indicators?.quote?.[0] || {};
  const candles = [];
  for (let i = 0; i < ts.length; i++) {
    const o = q.open?.[i];
    const h = q.high?.[i];
    const l = q.low?.[i];
    const c = q.close?.[i];
    const v = q.volume?.[i] ?? 0;
    if (o == null || h == null || l == null || c == null) continue;
    if (beforeSec && Number(ts[i]) >= beforeSec) continue;
    if (candles.length && ts[i] <= candles[candles.length - 1].time) continue;
    candles.push({
      time: Number(ts[i]),
      open: Number(o),
      high: Number(h),
      low: Number(l),
      close: Number(c),
      volume: Number(v || 0),
    });
  }
  return interval === '240' ? aggregateCandles(candles, 4) : candles;
}

async function fetchOkxCandlesServer(ticker, interval, beforeSec = null) {
  const clean = ticker.replace(/\.P$/i, '').toUpperCase();
  const base = clean.replace(/(USDT|USDC|USD)$/, '');
  const quote = clean.slice(base.length) || 'USDT';
  const instId = `${base}-${quote === 'USD' ? 'USDT' : quote}`;
  const barMap = { '1': '1m', '5': '5m', '15': '15m', '30': '30m', '60': '1H', '240': '4H', D: '1Dutc', W: '1Wutc', M: '1Mutc' };
  const bar = barMap[interval] || '1H';
  let cursorMs = beforeSec ? Math.floor(beforeSec * 1000) : null;
  const byTime = new Map();
  for (let p = 0; p < 2; p++) {
    const ep = cursorMs ? 'history-candles' : 'candles';
    const afterQs = cursorMs ? `&after=${cursorMs}` : '';
    const url = `https://www.okx.com/api/v5/market/${ep}?instId=${encodeURIComponent(instId)}&bar=${bar}&limit=300${afterQs}`;
    const resp = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!resp.ok) break;
    const data = await resp.json();
    if (data?.code !== '0' || !Array.isArray(data.data) || !data.data.length) break;
    const chunk = data.data
      .map((k) => ({
        time: Math.floor(Number(k[0]) / 1000),
        open: Number(k[1]),
        high: Number(k[2]),
        low: Number(k[3]),
        close: Number(k[4]),
        volume: Number(k[5] || 0),
      }))
      .reverse();
    for (const c of chunk) {
      if (!beforeSec || c.time < beforeSec) byTime.set(c.time, c);
    }
    cursorMs = chunk[0].time * 1000;
    if (chunk.length < 50) break;
  }
  const out = Array.from(byTime.values()).sort((a, b) => a.time - b.time);
  if (!out.length) throw new Error('OKX empty');
  return out;
}

async function fetchCandlesData(rawSymbol, rawInterval, rawBefore = null) {
  const fullSymbol = sanitizeSymbol(rawSymbol);
  const interval = sanitizeInterval(rawInterval);
  const beforeNum = rawBefore !== null && rawBefore !== undefined && String(rawBefore).trim() !== ''
    ? Number(rawBefore)
    : null;
  const beforeSec = Number.isFinite(beforeNum) && beforeNum > 946684800 && beforeNum < 4102444800
    ? Math.floor(beforeNum)
    : null;

  const cacheKey = `candles:${fullSymbol}:${interval}:${beforeSec || 'latest'}`;
  const cached = getCache(cacheKey);
  if (cached) return cached;

  const [exRaw, tickRaw] = fullSymbol.includes(':') ? fullSymbol.split(':') : ['', fullSymbol];
  const ex = exRaw.toUpperCase();
  const ticker = tickRaw.toUpperCase().replace(/[/\-]/g, '');

  let candles = [];
  let source = '';
  try {
    if (ex === 'BINANCE' || ex === 'OKX' || ex === 'BYBIT' || ex === 'CRYPTO' || ticker.endsWith('USDT')) {
      try {
        candles = await fetchBinanceCandles(ticker, interval, 1000, beforeSec);
        source = 'Binance Live History';
      } catch {
        candles = await fetchOkxCandlesServer(ticker, interval, beforeSec);
        source = 'OKX Live History';
      }
    } else if (ex === 'RUS' || ex === 'MOEX') {
      candles = await fetchMoexCandles(ticker, interval, beforeSec);
      source = 'МосБиржа (MOEX ISS) Live History';
    } else if (ticker === 'EURUSD') {
      try {
        candles = await fetchBinanceCandles('EURUSDT', interval, 1000, beforeSec);
        source = 'Forex Live History (EUR/USD)';
      } catch {
        candles = await fetchBitstampServer('eurusd', interval, beforeSec, 1000);
        source = 'Forex Live History (Bitstamp)';
      }
    } else if (ticker === 'GBPUSD') {
      candles = await fetchBitstampServer('gbpusd', interval, beforeSec, 1000);
      source = 'Forex Live History (Bitstamp)';
    } else if (ticker === 'EURGBP') {
      const [eur, gbp] = await Promise.all([
        fetchBitstampServer('eurusd', interval, beforeSec, 1000),
        fetchBitstampServer('gbpusd', interval, beforeSec, 1000),
      ]);
      candles = combineCandlesServer(eur, gbp, 'div');
      source = 'Forex Live History (Bitstamp EUR/GBP)';
    } else if (ticker === 'USDJPY') {
      const [btcJpy, btcUsdt] = await Promise.all([
        fetchBinanceCandles('BTCJPY', interval, 1000, beforeSec),
        fetchBinanceCandles('BTCUSDT', interval, 1000, beforeSec),
      ]);
      candles = combineCandlesServer(btcJpy, btcUsdt, 'div');
      source = 'Forex Live History (USD/JPY)';
    } else if (ticker === 'XAUUSD' || ticker === 'GOLD' || ticker === 'GC1!') {
      candles = await fetchBinanceCandles('PAXGUSDT', interval, 1000, beforeSec);
      source = 'Gold Spot Live History';
    } else {
      candles = await fetchYahooCandles(fullSymbol, ticker, interval, beforeSec);
      source = 'Global Market Live History';
    }
  } catch (primaryErr) {
    try {
      candles = await fetchYahooCandles(fullSymbol, ticker, interval, beforeSec);
      source = 'Global Market Live History';
    } catch (fallbackErr) {
      console.error(`Candles failed for ${fullSymbol} (${interval}):`, primaryErr.message, fallbackErr.message);
      return { symbol: fullSymbol, interval, source: 'unavailable', candles: [], hasMore: false, error: primaryErr.message };
    }
  }

  const payload = {
    symbol: fullSymbol,
    interval,
    source,
    candles,
    hasMore: candles.length >= 10,
    updatedAt: Date.now(),
  };
  setCache(cacheKey, payload, beforeSec ? 300_000 : 20_000);
  return payload;
}

app.get('/api/candles', async (req, res) => {
  const fullSymbol = sanitizeSymbol(req.query.symbol);
  const interval = sanitizeInterval(req.query.interval);
  const payload = await fetchCandlesData(fullSymbol, interval, req.query.before);
  res.json(payload);
});

// ==================== AI INDICATOR VERIFICATION REST API v1 ====================
function loadAiStore() {
  let store = { keys: [], scripts: [], logs: [] };
  try {
    if (fs.existsSync(aiStorePath)) {
      const parsed = JSON.parse(fs.readFileSync(aiStorePath, 'utf8'));
      store = {
        keys: Array.isArray(parsed.keys) ? parsed.keys : [],
        scripts: Array.isArray(parsed.scripts) ? parsed.scripts : [],
        logs: Array.isArray(parsed.logs) ? parsed.logs : [],
      };
    }
  } catch {}

  // Hydrate persistent cloud environment API keys (AI_API_KEYS / AI_API_KEY) — survives Render/Docker restarts!
  const envRaw = String(process.env.AI_API_KEYS || process.env.AI_API_KEY || '').trim();
  if (envRaw) {
    let envTokens = [];
    if (envRaw.startsWith('[')) {
      try {
        const arr = JSON.parse(envRaw);
        if (Array.isArray(arr)) envTokens = arr.map((x) => (typeof x === 'string' ? x : x?.key)).filter(Boolean);
      } catch {}
    } else {
      envTokens = envRaw.split(/[,\s;]+/).map((s) => s.trim()).filter(Boolean);
    }
    const existingSet = new Set(store.keys.map((k) => k.key));
    envTokens.forEach((tok, idx) => {
      if (tok.length < 16 || existingSet.has(tok)) return;
      existingSet.add(tok);
      store.keys.unshift({
        id: `env-key-${idx + 1}`,
        name: `Cloud Env AI Key #${idx + 1}`,
        key: tok,
        prefix: `${tok.slice(0, 16)}...${tok.slice(-4)}`,
        createdAt: new Date().toISOString(),
        active: true,
        scopes: ['pine:validate', 'pine:backtest', 'market:read', 'scripts:read', 'scripts:write'],
        rateLimitPerMin: 120,
        requestCount: 0,
        fromEnv: true,
      });
    });
  }
  return store;
}

function saveAiStore(store) {
  try {
    const cleanStore = {
      ...store,
      keys: (store.keys || []).filter((k) => !k.fromEnv),
    };
    fs.writeFileSync(aiStorePath, JSON.stringify(cleanStore, null, 2), 'utf8');
  } catch {}
}

// Fetch up to 3,000 real historical candles by chaining paginated fetchCandlesData calls
async function fetchMultiPageCandles(symbol, interval, targetBars = 1000) {
  const capped = Math.max(100, Math.min(3000, Number(targetBars) || 1000));
  let all = [];
  let source = '';
  let before = null;
  const maxPages = Math.min(4, Math.ceil(capped / 800) + 1);

  for (let p = 0; p < maxPages && all.length < capped; p++) {
    const resp = await fetchCandlesData(symbol, interval, before);
    if (!source && resp.source) source = resp.source;
    const chunk = Array.isArray(resp.candles) ? resp.candles : [];
    if (!chunk.length) break;
    const byTime = new Map();
    for (const c of chunk) byTime.set(c.time, c);
    for (const c of all) byTime.set(c.time, c);
    all = Array.from(byTime.values()).sort((a, b) => a.time - b.time);
    const oldest = all[0]?.time;
    if (!oldest || oldest === before || !resp.hasMore) break;
    before = oldest;
  }
  return { candles: all.slice(-capped), source: source || 'Live OHLCV' };
}

// Evaluate indicator BUY/SELL markers + fixed-expiry forward-return win rates (ideal for Pocket Option / Signal indicators!)
function evaluateIndicatorSignals(result, candles, expiryBars = [1, 3, 5]) {
  const markers = Array.isArray(result.markers) ? result.markers : [];
  const timeToIdx = new Map();
  candles.forEach((c, i) => timeToIdx.set(c.time, i));

  const classify = (m) => {
    const txt = String(m.text || '').toLowerCase();
    const shape = String(m.shape || '').toLowerCase();
    const pos = String(m.position || '').toLowerCase();
    if (/cancel|отмен|wait|watch|ждж|флэт|skip/.test(txt)) return 'other';
    if (/(^|\b)(buy|call|long|вверх|покуп|лонг|up)(\b|$)|▲|⬆/.test(txt)) return 'buy';
    if (/(^|\b)(sell|put|short|вниз|продаж|шорт|down)(\b|$)|▼|⬇/.test(txt)) return 'sell';
    if (shape === 'arrowup' || pos === 'belowbar') return 'buy';
    if (shape === 'arrowdown' || pos === 'abovebar') return 'sell';
    return 'other';
  };

  let buyCount = 0;
  let sellCount = 0;
  let otherCount = 0;
  const directional = [];

  for (const m of markers) {
    const side = classify(m);
    if (side === 'buy') buyCount++;
    else if (side === 'sell') sellCount++;
    else otherCount++;
    const idx = timeToIdx.get(m.time);
    if ((side === 'buy' || side === 'sell') && idx !== undefined) {
      directional.push({ side, idx, time: m.time, text: m.text || side.toUpperCase(), entryPrice: candles[idx].close });
    }
  }

  const cleanHorizons = (Array.isArray(expiryBars) ? expiryBars : [1, 3, 5])
    .map((n) => Math.max(1, Math.min(100, Math.round(Number(n)))))
    .filter((n, i, a) => Number.isFinite(n) && a.indexOf(n) === i)
    .slice(0, 8);

  const expiryStats = cleanHorizons.map((h) => {
    let total = 0;
    let wins = 0;
    let losses = 0;
    let draws = 0;
    let avgMovePct = 0;
    for (const sig of directional) {
      const exitIdx = sig.idx + h;
      if (exitIdx >= candles.length) continue;
      const entry = sig.entryPrice;
      const exit = candles[exitIdx].close;
      if (!entry || !exit) continue;
      const diffPct = ((exit - entry) / entry) * 100 * (sig.side === 'buy' ? 1 : -1);
      total++;
      avgMovePct += diffPct;
      if (diffPct > 0) wins++;
      else if (diffPct < 0) losses++;
      else draws++;
    }
    return {
      expiryBars: h,
      evaluatedSignals: total,
      wins,
      losses,
      draws,
      winRatePct: total > 0 ? Number(((wins / total) * 100).toFixed(2)) : null,
      avgFavorableMovePct: total > 0 ? Number((avgMovePct / total).toFixed(4)) : null,
    };
  });

  const plotsSummary = (result.plots || []).slice(0, 20).map((p) => {
    const vals = (p.data || []).map((d) => d.value).filter((v) => v !== null && Number.isFinite(v));
    return {
      title: p.title,
      nonNullCount: vals.length,
      lastValue: vals.length ? Number(vals[vals.length - 1].toFixed(6)) : null,
      minValue: vals.length ? Number(Math.min(...vals).toFixed(6)) : null,
      maxValue: vals.length ? Number(Math.max(...vals).toFixed(6)) : null,
    };
  });

  return {
    totalMarkers: markers.length,
    buyCount,
    sellCount,
    otherCount,
    expiryStats,
    plotsSummary,
    recentSignals: directional.slice(-20).map((s) => ({
      time: new Date(s.time * 1000).toISOString(),
      side: s.side.toUpperCase(),
      text: s.text,
      entryPrice: s.entryPrice,
    })),
  };
}

let aiStore = loadAiStore();
const aiKeyRateBuckets = new Map();

// CORS middleware for external AI agents (Arena.ai, ChatGPT Actions, Claude MCP, Python SDKs)
app.use('/api/v1/ai', (req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, X-API-Key, Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  next();
});

// Protected Admin key synchronization (requires X-Admin-Secret verified with timingSafeEqual!)
app.post('/api/admin/sync-keys', (req, res) => {
  const providedSecret = String(req.headers['x-admin-secret'] || '').trim();
  if (!safeEqualStr(providedSecret, ADMIN_API_SECRET)) {
    return res.status(401).json({
      ok: false,
      status: 401,
      error: 'Unauthorized: valid X-Admin-Secret header required',
    });
  }
  const incoming = Array.isArray(req.body?.keys) ? req.body.keys : null;
  if (!incoming || incoming.length > 200) {
    return res.status(400).json({ ok: false, error: 'Valid keys array (max 200) required' });
  }
  const envKeys = (aiStore.keys || []).filter((k) => k.fromEnv);
  const synced = incoming.filter(
    (k) => k && typeof k.key === 'string' && k.key.startsWith('tvru_ai_live_') && k.key.length >= 24
  );
  const seen = new Set(envKeys.map((k) => k.key));
  aiStore.keys = [...envKeys, ...synced.filter((k) => !seen.has(k.key))];
  saveAiStore(aiStore);
  res.json({ ok: true, count: aiStore.keys.length });
});

function requireAiKey(requiredScope) {
  return (req, res, next) => {
    const authHeader = String(req.headers.authorization || '').trim();
    const xKey = String(req.headers['x-api-key'] || '').trim();
    const token = authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : xKey;

    if (!token) {
      return res.status(401).json({
        ok: false,
        status: 401,
        error: 'Missing Authorization: Bearer <tvru_ai_live_...> or X-API-Key header',
      });
    }
    const matched = (aiStore.keys || []).find((k) => safeEqualStr(k.key, token));
    if (!matched) {
      return res.status(401).json({ ok: false, status: 401, error: 'Invalid AI API key' });
    }
    if (!matched.active) {
      return res.status(403).json({ ok: false, status: 403, error: 'API key is paused/disabled by admin' });
    }
    if (matched.expiresAt && Date.now() > new Date(matched.expiresAt).getTime()) {
      return res.status(403).json({ ok: false, status: 403, error: 'API key has expired' });
    }
    if (requiredScope && !(matched.scopes || []).includes(requiredScope)) {
      return res.status(403).json({
        ok: false,
        status: 403,
        error: `API key missing required scope: ${requiredScope}`,
      });
    }
    const limitPerMin = Math.max(1, Math.min(600, Number(matched.rateLimitPerMin) || 60));
    const now = Date.now();
    let bucket = aiKeyRateBuckets.get(matched.id);
    if (!bucket || now > bucket.resetAt) {
      bucket = { count: 0, resetAt: now + 60_000 };
      aiKeyRateBuckets.set(matched.id, bucket);
    }
    bucket.count += 1;
    if (bucket.count > limitPerMin) {
      const retrySec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retrySec));
      return res.status(429).json({
        ok: false,
        status: 429,
        error: `API key rate limit (${limitPerMin}/min) exceeded. Retry in ${retrySec}s.`,
      });
    }

    matched.requestCount = (matched.requestCount || 0) + 1;
    matched.lastUsedAt = new Date().toISOString();
    req.aiKey = matched;
    next();
  };
}

// Public AI Agent Guide (Arena.ai / ChatGPT / Claude can read this immediately!)
app.get('/api/v1/ai/guide', (req, res) => {
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  const guide = {
    service: 'TradingView RU — AI Pine Script® Testing & Optimization API v2',
    baseUrl,
    auth: 'Send header: Authorization: Bearer <tvru_ai_live_...> (or X-API-Key: <key>)',
    openapiUrl: `${baseUrl}/api/v1/ai/openapi.json`,
    endpoints: [
      { method: 'GET', path: '/api/v1/ai/status', desc: 'Verify API key, scopes & Pine engine readiness' },
      {
        method: 'POST',
        path: '/api/v1/ai/indicators/verify',
        desc: 'Validate Pine v5/v6 syntax, auto-fix issues, run full strategy backtest AND indicator BUY/SELL expiry win-rate stats on up to 3,000 real OHLCV candles',
        bodyExample: {
          symbol: 'FX:EURGBP',
          interval: '5',
          bars: 1500,
          expiryBars: [1, 3, 5],
          autoFix: true,
          inputOverrides: {},
          code: '//@version=6\nindicator("Test", overlay=true)\nplot(ta.ema(close, 20))',
        },
      },
      {
        method: 'POST',
        path: '/api/v1/ai/indicators/batch-test',
        desc: 'Test one Pine script across up to 12 symbol/timeframe pairs in a single call',
        bodyExample: {
          code: '//@version=6\n...',
          bars: 1000,
          expiryBars: [1, 3, 5],
          targets: [
            { symbol: 'FX:EURGBP', interval: '5' },
            { symbol: 'FX:USDJPY', interval: '5' },
            { symbol: 'BINANCE:BTCUSDT', interval: '15' },
          ],
        },
      },
      {
        method: 'POST',
        path: '/api/v1/ai/indicators/optimize',
        desc: 'Grid-search up to 40 input parameter combinations on real OHLCV candles and return top 10 ranked configs',
        bodyExample: {
          code: '//@version=6\n...',
          symbol: 'BINANCE:BTCUSDT',
          interval: '60',
          bars: 1000,
          metric: 'profitFactor',
          paramGrid: { fastLen: [7, 9, 12], slowLen: [21, 26, 34] },
        },
      },
      { method: 'GET', path: '/api/v1/ai/candles?symbol=FX:EURGBP&interval=5&bars=1500', desc: 'Fetch up to 3,000 live historical OHLCV candles (supports ?before=<unixSec>)' },
      { method: 'GET', path: '/api/v1/ai/scripts', desc: 'List saved Pine scripts on the server' },
      { method: 'POST', path: '/api/v1/ai/scripts', desc: 'Save a verified Pine script { name, code }' },
      { method: 'GET', path: '/api/v1/ai/logs', desc: 'Recent AI verification audit logs' },
    ],
  };
  if (req.query.format === 'text') {
    res.type('text/plain').send(JSON.stringify(guide, null, 2));
    return;
  }
  res.json(guide);
});

// Complete valid OpenAPI 3.1.0 schema (compatible with ChatGPT Custom GPT Actions, Arena.ai, Claude MCP, LangChain)
app.get('/api/v1/ai/openapi.json', (req, res) => {
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  res.json({
    openapi: '3.1.0',
    info: {
      title: 'TradingView RU — AI Pine Script® Testing & Optimization API',
      version: '2.0.0',
      description:
        'Validate, auto-fix, backtest, batch-test, and optimize Pine Script® v5/v6 indicators and strategies on real multi-market OHLCV candles (Forex, Crypto, MOEX, Gold, US Stocks).',
    },
    servers: [{ url: baseUrl }],
    components: {
      securitySchemes: {
        BearerAuth: { type: 'http', scheme: 'bearer' },
      },
      schemas: {
        VerifyRequest: {
          type: 'object',
          required: ['code'],
          properties: {
            code: { type: 'string', description: 'Full Pine Script v5 or v6 source code' },
            symbol: { type: 'string', default: 'BINANCE:BTCUSDT', description: 'TradingView symbol e.g. FX:EURGBP, FX:USDJPY, BINANCE:BTCUSDT, RUS:SBER, OANDA:XAUUSD' },
            interval: { type: 'string', enum: ['1', '5', '15', '30', '60', '240', 'D', 'W', 'M'], default: '60' },
            bars: { type: 'integer', minimum: 100, maximum: 3000, default: 1000 },
            expiryBars: { type: 'array', items: { type: 'integer' }, default: [1, 3, 5], description: 'Forward bar horizons for BUY/SELL signal win-rate analysis' },
            inputOverrides: { type: 'object', additionalProperties: true, description: 'Override input.* values by varName or id' },
            autoFix: { type: 'boolean', default: true },
          },
        },
        BatchTestRequest: {
          type: 'object',
          required: ['code', 'targets'],
          properties: {
            code: { type: 'string' },
            bars: { type: 'integer', minimum: 100, maximum: 2000, default: 1000 },
            expiryBars: { type: 'array', items: { type: 'integer' }, default: [1, 3, 5] },
            inputOverrides: { type: 'object', additionalProperties: true },
            targets: {
              type: 'array',
              maxItems: 12,
              items: {
                type: 'object',
                required: ['symbol', 'interval'],
                properties: {
                  symbol: { type: 'string' },
                  interval: { type: 'string' },
                },
              },
            },
          },
        },
        OptimizeRequest: {
          type: 'object',
          required: ['code', 'paramGrid'],
          properties: {
            code: { type: 'string' },
            symbol: { type: 'string', default: 'BINANCE:BTCUSDT' },
            interval: { type: 'string', default: '60' },
            bars: { type: 'integer', minimum: 100, maximum: 2000, default: 1000 },
            metric: { type: 'string', enum: ['profitFactor', 'netProfitPct', 'winRatePct', 'expiryWinRate'], default: 'profitFactor' },
            expiryBar: { type: 'integer', default: 3 },
            paramGrid: {
              type: 'object',
              description: 'Map of Pine input varName/id to array of candidate values (max 40 combinations)',
              additionalProperties: { type: 'array', items: {} },
            },
          },
        },
        SaveScriptRequest: {
          type: 'object',
          required: ['name', 'code'],
          properties: {
            name: { type: 'string' },
            code: { type: 'string' },
          },
        },
      },
    },
    security: [{ BearerAuth: [] }],
    paths: {
      '/api/v1/ai/status': {
        get: {
          operationId: 'getAiApiStatus',
          summary: 'Check API key status, scopes, and Pine engine readiness',
          responses: { '200': { description: 'Status JSON' } },
        },
      },
      '/api/v1/ai/indicators/verify': {
        post: {
          operationId: 'verifyPineIndicator',
          summary: 'Validate Pine Script v5/v6, auto-fix, run strategy backtest and BUY/SELL expiry win-rate analysis',
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { $ref: '#/components/schemas/VerifyRequest' } } },
          },
          responses: { '200': { description: 'Verification & backtest report' } },
        },
      },
      '/api/v1/ai/indicators/batch-test': {
        post: {
          operationId: 'batchTestPineIndicator',
          summary: 'Test one Pine script across multiple symbols and timeframes in one call',
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { $ref: '#/components/schemas/BatchTestRequest' } } },
          },
          responses: { '200': { description: 'Multi-market batch test results' } },
        },
      },
      '/api/v1/ai/indicators/optimize': {
        post: {
          operationId: 'optimizePineParameters',
          summary: 'Grid-search Pine input parameters on live OHLCV data and rank best configurations',
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { $ref: '#/components/schemas/OptimizeRequest' } } },
          },
          responses: { '200': { description: 'Top ranked parameter combinations' } },
        },
      },
      '/api/v1/ai/candles': {
        get: {
          operationId: 'getHistoricalCandles',
          summary: 'Fetch real historical OHLCV candles (supports multi-page bars up to 3000)',
          parameters: [
            { name: 'symbol', in: 'query', required: true, schema: { type: 'string', default: 'FX:EURGBP' } },
            { name: 'interval', in: 'query', required: false, schema: { type: 'string', default: '5' } },
            { name: 'bars', in: 'query', required: false, schema: { type: 'integer', default: 500 } },
            { name: 'before', in: 'query', required: false, schema: { type: 'integer' } },
          ],
          responses: { '200': { description: 'OHLCV candles array' } },
        },
      },
      '/api/v1/ai/scripts': {
        get: {
          operationId: 'listSavedScripts',
          summary: 'List saved Pine scripts',
          responses: { '200': { description: 'Saved scripts list' } },
        },
        post: {
          operationId: 'saveVerifiedScript',
          summary: 'Save a verified Pine script',
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { $ref: '#/components/schemas/SaveScriptRequest' } } },
          },
          responses: { '200': { description: 'Saved script record' } },
        },
      },
    },
  });
});

app.get('/api/v1/ai/status', requireAiKey(null), (req, res) => {
  res.json({
    ok: true,
    status: 200,
    apiVersion: '2.0.0',
    engineReady: Boolean(pineEngine),
    keyName: req.aiKey.name,
    scopes: req.aiKey.scopes,
    rateLimitPerMin: req.aiKey.rateLimitPerMin,
    requestCount: req.aiKey.requestCount,
    savedScriptsCount: (aiStore.scripts || []).length,
    capabilities: [
      'pine-v5-v6-validation',
      'auto-fix',
      'strategy-backtest',
      'indicator-expiry-winrate',
      'batch-test-multi-market',
      'parameter-grid-optimizer',
      'multi-page-real-ohlcv',
    ],
    time: new Date().toISOString(),
  });
});

app.post('/api/v1/ai/indicators/verify', requireAiKey('pine:validate'), async (req, res) => {
  try {
    if (!pineEngine) {
      return res.status(503).json({
        ok: false,
        status: 503,
        error: 'Server Pine engine bundle missing; run `npm run build` first.',
      });
    }
    const {
      code,
      symbol = 'BINANCE:BTCUSDT',
      interval = '60',
      bars = 1000,
      expiryBars = [1, 3, 5],
      inputOverrides = {},
      autoFix = true,
    } = req.body || {};
    if (!code || typeof code !== 'string' || !code.trim()) {
      return res.status(400).json({ ok: false, status: 400, error: 'Field "code" (Pine Script string) is required' });
    }
    if (code.length > 100_000) {
      return res.status(413).json({ ok: false, status: 413, error: 'Pine script exceeds maximum size (100 KB)' });
    }
    const safeSym = sanitizeSymbol(symbol);
    const safeIv = sanitizeInterval(interval);

    const canBacktest = (req.aiKey.scopes || []).includes('pine:backtest');
    const candleResp = await fetchMultiPageCandles(safeSym, safeIv, bars);
    const candles = candleResp.candles || [];
    const result = pineEngine.executePineScript(code, candles, {
      symbol: safeSym,
      interval: safeIv,
      inputOverrides: inputOverrides && typeof inputOverrides === 'object' ? inputOverrides : {},
    });

    const errorsCount = result.validation.filter((v) => v.severity === 'error').length + (result.ok ? 0 : 1);
    const warningsCount = result.validation.filter((v) => v.severity === 'warning').length;
    const compatible = result.ok && errorsCount === 0;
    const autoFixedCode =
      autoFix && (errorsCount > 0 || warningsCount > 0)
        ? pineEngine.autoFixPineForTradingView(code)
        : undefined;
    const bt = canBacktest && result.backtest ? result.backtest : null;
    const signals = evaluateIndicatorSignals(result, candles, expiryBars);

    const payload = {
      ok: result.ok,
      status: result.ok ? 200 : 422,
      error: result.error,
      checkedAt: new Date().toISOString(),
      source: 'api-server',
      symbol: safeSym,
      interval: safeIv,
      candlesCount: candles.length,
      candlesSource: candleResp.source,
      dateRange: candles.length
        ? {
            from: new Date(candles[0].time * 1000).toISOString(),
            to: new Date(candles[candles.length - 1].time * 1000).toISOString(),
          }
        : null,
      script: {
        title: result.title,
        shorttitle: result.shorttitle,
        scriptType: result.scriptType,
        version: result.version,
        overlay: result.overlay,
        plotsCount: result.plots.length,
        markersCount: result.markers.length,
        inputsCount: result.inputs.length,
        inputs: result.inputs.map((i) => ({
          id: i.id,
          varName: i.varName,
          title: i.title,
          type: i.type,
          defval: i.defval,
        })),
      },
      validation: {
        compatibleWithTradingView: compatible,
        errorsCount,
        warningsCount,
        issues: result.validation,
        autoFixedCode,
      },
      signals,
      backtest: bt
        ? {
            initialCapital: bt.initialCapital,
            finalEquity: bt.finalEquity,
            netProfit: bt.netProfit,
            netProfitPct: bt.netProfitPct,
            totalTrades: bt.totalTrades,
            winningTrades: bt.winningTrades,
            losingTrades: bt.losingTrades,
            winRatePct: bt.winRatePct,
            profitFactor: bt.profitFactor,
            maxDrawdownPct: bt.maxDrawdownPct,
            sharpeRatio: bt.sharpeRatio,
            buyAndHoldPct: bt.buyAndHoldPct,
            recentTrades: bt.trades.slice(-15),
          }
        : null,
      logs: result.logs,
      execTimeMs: Number(result.execTimeMs.toFixed(2)),
    };

    aiStore.logs = [
      {
        id: `srvlog-${Date.now()}`,
        timestamp: payload.checkedAt,
        keyId: req.aiKey.id,
        keyName: req.aiKey.name,
        endpoint: 'POST /api/v1/ai/indicators/verify',
        symbol: safeSym,
        interval: safeIv,
        scriptTitle: result.title || 'Pine Script',
        ok: result.ok,
        compatibleWithTV: compatible,
        errorsCount,
        warningsCount,
        netProfitPct: bt?.netProfitPct,
        winRatePct: bt?.winRatePct ?? signals.expiryStats[0]?.winRatePct ?? undefined,
        totalTrades: bt?.totalTrades ?? (signals.buyCount + signals.sellCount),
        execTimeMs: payload.execTimeMs,
        source: 'api-server',
      },
      ...(aiStore.logs || []),
    ].slice(0, 100);
    saveAiStore(aiStore);

    res.status(result.ok ? 200 : 422).json(payload);
  } catch (err) {
    res.status(500).json({ ok: false, status: 500, error: err?.message || 'Verification failed' });
  }
});

// Multi-Symbol & Multi-Timeframe Batch Testing for AI Agents (up to 12 targets in ONE call!)
app.post('/api/v1/ai/indicators/batch-test', requireAiKey('pine:backtest'), async (req, res) => {
  try {
    if (!pineEngine) {
      return res.status(503).json({ ok: false, status: 503, error: 'Server Pine engine not built' });
    }
    const {
      code,
      targets = [
        { symbol: 'FX:EURGBP', interval: '5' },
        { symbol: 'FX:USDJPY', interval: '5' },
        { symbol: 'FX:EURUSD', interval: '15' },
        { symbol: 'BINANCE:BTCUSDT', interval: '15' },
      ],
      bars = 1000,
      expiryBars = [1, 3, 5],
      inputOverrides = {},
    } = req.body || {};

    if (!code || typeof code !== 'string' || !code.trim()) {
      return res.status(400).json({ ok: false, status: 400, error: 'Field "code" is required' });
    }
    if (code.length > 100_000) {
      return res.status(413).json({ ok: false, status: 413, error: 'Pine script exceeds 100 KB' });
    }
    if (!Array.isArray(targets) || !targets.length) {
      return res.status(400).json({ ok: false, status: 400, error: 'Non-empty targets array required' });
    }

    const cappedTargets = targets.slice(0, 12);
    const cappedBars = Math.min(2000, Math.max(100, Number(bars) || 1000));
    const results = [];

    for (const t of cappedTargets) {
      const sym = sanitizeSymbol(t?.symbol);
      const iv = sanitizeInterval(t?.interval);
      const cResp = await fetchMultiPageCandles(sym, iv, cappedBars);
      const candles = cResp.candles || [];
      const r = pineEngine.executePineScript(code, candles, {
        symbol: sym,
        interval: iv,
        inputOverrides: inputOverrides && typeof inputOverrides === 'object' ? inputOverrides : {},
      });
      const sig = evaluateIndicatorSignals(r, candles, expiryBars);
      const errorsCount = r.validation.filter((v) => v.severity === 'error').length + (r.ok ? 0 : 1);
      results.push({
        symbol: sym,
        interval: iv,
        candlesCount: candles.length,
        candlesSource: cResp.source,
        ok: r.ok,
        compatibleWithTradingView: r.ok && errorsCount === 0,
        error: r.error || null,
        scriptType: r.scriptType,
        buySignals: sig.buyCount,
        sellSignals: sig.sellCount,
        expiryStats: sig.expiryStats,
        backtest: r.backtest
          ? {
              netProfitPct: r.backtest.netProfitPct,
              winRatePct: r.backtest.winRatePct,
              profitFactor: r.backtest.profitFactor,
              maxDrawdownPct: r.backtest.maxDrawdownPct,
              totalTrades: r.backtest.totalTrades,
              sharpeRatio: r.backtest.sharpeRatio,
            }
          : null,
        execTimeMs: Number(r.execTimeMs.toFixed(2)),
      });
    }

    const okRows = results.filter((x) => x.ok);
    const avgBtWr = okRows.filter((x) => x.backtest && x.backtest.totalTrades > 0);
    const avgSigWr = okRows.filter((x) => x.expiryStats?.[0]?.winRatePct !== null);
    res.json({
      ok: true,
      testedCount: results.length,
      compatibleCount: okRows.filter((x) => x.compatibleWithTradingView).length,
      summary: {
        avgStrategyWinRatePct: avgBtWr.length
          ? Number((avgBtWr.reduce((s, x) => s + x.backtest.winRatePct, 0) / avgBtWr.length).toFixed(2))
          : null,
        avgStrategyNetProfitPct: avgBtWr.length
          ? Number((avgBtWr.reduce((s, x) => s + x.backtest.netProfitPct, 0) / avgBtWr.length).toFixed(2))
          : null,
        avgPrimaryExpiryWinRatePct: avgSigWr.length
          ? Number((avgSigWr.reduce((s, x) => s + x.expiryStats[0].winRatePct, 0) / avgSigWr.length).toFixed(2))
          : null,
      },
      results,
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err?.message || 'Batch test failed' });
  }
});

// Pine Script Parameter Grid Optimizer for AI Agents (up to 40 combinations on live candles!)
app.post('/api/v1/ai/indicators/optimize', requireAiKey('pine:backtest'), async (req, res) => {
  try {
    if (!pineEngine) {
      return res.status(503).json({ ok: false, status: 503, error: 'Server Pine engine not built' });
    }
    const {
      code,
      symbol = 'BINANCE:BTCUSDT',
      interval = '60',
      bars = 1000,
      paramGrid = {},
      metric = 'profitFactor',
      expiryBar = 3,
    } = req.body || {};

    if (!code || typeof code !== 'string' || !code.trim()) {
      return res.status(400).json({ ok: false, error: 'Field "code" is required' });
    }
    if (code.length > 100_000) {
      return res.status(413).json({ ok: false, error: 'Pine script exceeds 100 KB' });
    }
    const entries = Object.entries(paramGrid || {}).filter(([, vals]) => Array.isArray(vals) && vals.length > 0);
    if (!entries.length) {
      return res.status(400).json({ ok: false, error: 'paramGrid object with arrays of values is required' });
    }

    // Build Cartesian product capped at 40 runs
    let combos = [{}];
    for (const [key, vals] of entries) {
      const next = [];
      for (const base of combos) {
        for (const v of vals.slice(0, 10)) {
          next.push({ ...base, [key]: v });
          if (next.length >= 40) break;
        }
        if (next.length >= 40) break;
      }
      combos = next;
    }

    const safeSym = sanitizeSymbol(symbol);
    const safeIv = sanitizeInterval(interval);
    const cResp = await fetchMultiPageCandles(safeSym, safeIv, Math.min(2000, Number(bars) || 1000));
    const candles = cResp.candles || [];

    const runs = combos.map((overrides) => {
      const r = pineEngine.executePineScript(code, candles, {
        symbol: safeSym,
        interval: safeIv,
        inputOverrides: overrides,
      });
      const sig = evaluateIndicatorSignals(r, candles, [expiryBar]);
      const expStat = sig.expiryStats[0] || null;
      const score =
        metric === 'netProfitPct'
          ? r.backtest?.netProfitPct ?? -9999
          : metric === 'winRatePct'
          ? r.backtest?.winRatePct ?? expStat?.winRatePct ?? -9999
          : metric === 'expiryWinRate'
          ? expStat?.winRatePct ?? -9999
          : r.backtest?.profitFactor ?? (expStat?.winRatePct ?? -9999);
      return {
        params: overrides,
        ok: r.ok,
        score: Number.isFinite(score) ? Number(score.toFixed(4)) : -9999,
        backtest: r.backtest
          ? {
              netProfitPct: r.backtest.netProfitPct,
              winRatePct: r.backtest.winRatePct,
              profitFactor: r.backtest.profitFactor,
              maxDrawdownPct: r.backtest.maxDrawdownPct,
              totalTrades: r.backtest.totalTrades,
            }
          : null,
        signalsCount: sig.buyCount + sig.sellCount,
        expiryWinRatePct: expStat?.winRatePct ?? null,
      };
    });

    runs.sort((a, b) => b.score - a.score);
    res.json({
      ok: true,
      symbol: safeSym,
      interval: safeIv,
      candlesCount: candles.length,
      metric,
      evaluatedCombinations: runs.length,
      best: runs[0] || null,
      topResults: runs.slice(0, 10),
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err?.message || 'Optimization failed' });
  }
});

app.get('/api/v1/ai/scripts', requireAiKey('scripts:read'), (_req, res) => {
  res.json({ ok: true, scripts: aiStore.scripts || [] });
});

app.post('/api/v1/ai/scripts', requireAiKey('scripts:write'), (req, res) => {
  const { name, code } = req.body || {};
  if (typeof name !== 'string' || typeof code !== 'string' || !name.trim() || !code.trim()) {
    return res.status(400).json({ ok: false, error: 'name and code strings are required' });
  }
  if (name.length > 120 || code.length > 100_000) {
    return res.status(413).json({ ok: false, error: 'Script name (max 120 chars) or code (max 100 KB) too large' });
  }
  const item = {
    id: `aiscr-${Date.now()}`,
    name: String(name),
    code: String(code),
    updatedAt: new Date().toISOString(),
    createdByKey: req.aiKey.name,
  };
  aiStore.scripts = [item, ...(aiStore.scripts || [])].slice(0, 100);
  saveAiStore(aiStore);
  res.json({ ok: true, script: item });
});

app.get('/api/v1/ai/candles', requireAiKey('market:read'), async (req, res) => {
  const fullSymbol = sanitizeSymbol(req.query.symbol);
  const interval = sanitizeInterval(req.query.interval);
  const bars = Number(req.query.bars || 0);
  if (bars > 0 && !req.query.before) {
    const multi = await fetchMultiPageCandles(fullSymbol, interval, bars);
    return res.json({
      ok: true,
      symbol: fullSymbol,
      interval,
      source: multi.source,
      count: multi.candles.length,
      candles: multi.candles,
    });
  }
  const payload = await fetchCandlesData(fullSymbol, interval, req.query.before);
  res.json({ ok: true, ...payload });
});

app.get('/api/v1/ai/logs', requireAiKey(null), (_req, res) => {
  res.json({ ok: true, logs: aiStore.logs || [] });
});

registerBinaryApi(app, {
  fetchCandles: fetchMultiPageCandles, safeEqualStr,
  executePine: pineEngine?.executePineScript,
  loginLimiter: createRateLimiter({ windowMs: 60000, max: 6, keyFn: req => req.ip }),
  limiter: createRateLimiter({ windowMs: 60000, max: 60, keyFn: req => req.ip }),
});

// Serve static Vite build & listen when running as standalone Node server (Render, VPS, local)
// On Vercel, static files are served from dist/ by Edge CDN and api/index.js exports this Express app.
if (!process.env.VERCEL) {
  app.use(express.static(distDir, { maxAge: '1h' }));

  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });

  const PORT = Number(process.env.PORT || (process.env.SPACE_ID ? 7860 : 3000));
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TradingView RU server running on http://0.0.0.0:${PORT}`);
  });
}

export default app;
