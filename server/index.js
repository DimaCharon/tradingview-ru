import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, '../dist');

const app = express();
app.use(express.json());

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
    const resp = await fetch(url, { headers: TV_HEADERS });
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
    const symbols = [...new Set(rawSymbols.filter((s) => typeof s === 'string' && s.length > 0))].slice(0, 80);
    if (!symbols.length) return res.json({ quotes: {} });

    const cacheKey = `quotes:${symbols.slice().sort().join(',')}`;
    const cached = getCache(cacheKey);
    if (cached) return res.json(cached);

    const resp = await fetch('https://scanner.tradingview.com/global/scan', {
      method: 'POST',
      headers: { ...TV_HEADERS, 'Content-Type': 'application/json' },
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

async function fetchBinanceCandles(ticker, interval, limit = 600) {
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
  const url = `https://data-api.binance.vision/api/v3/klines?symbol=${encodeURIComponent(clean)}&interval=${binIv}&limit=${limit}`;
  const resp = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!resp.ok) throw new Error(`Binance HTTP ${resp.status}`);
  const arr = await resp.json();
  return arr.map((k) => ({
    time: Math.floor(Number(k[0]) / 1000),
    open: Number(k[1]),
    high: Number(k[2]),
    low: Number(k[3]),
    close: Number(k[4]),
    volume: Number(k[5]),
  }));
}

async function fetchMoexCandles(ticker, interval) {
  const up = ticker.toUpperCase();
  const isIndex = up === 'IRUS' || up === 'IMOEX' || up === 'RTSI';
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
  const mIv = moexIvMap[interval] || 24;
  const url = `http://iss.moex.com/iss/engines/stock/markets/${market}/securities/${encodeURIComponent(sec)}/candles.json?interval=${mIv}&iss.reverse=true&iss.meta=off`;
  const resp = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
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
    .filter((c) => Number.isFinite(c.time) && Number.isFinite(c.close))
    .reverse();

  // Deduplicate ascending timestamps
  const dedup = [];
  for (const c of parsed) {
    if (!dedup.length || c.time > dedup[dedup.length - 1].time) dedup.push(c);
  }
  return interval === '240' ? aggregateCandles(dedup, 4) : dedup;
}

async function fetchYahooCandles(fullSymbol, ticker, interval) {
  const mapped =
    YAHOO_SYMBOL_MAP[fullSymbol] ||
    (fullSymbol.startsWith('FX:') || fullSymbol.startsWith('FX_IDC:')
      ? `${ticker}=X`
      : ticker.replace(/\./g, '-'));

  const yMap = {
    '1': { iv: '1m', range: '5d' },
    '5': { iv: '5m', range: '1mo' },
    '15': { iv: '15m', range: '1mo' },
    '30': { iv: '30m', range: '1mo' },
    '60': { iv: '1h', range: '6mo' },
    '240': { iv: '1h', range: '1y' },
    D: { iv: '1d', range: '2y' },
    W: { iv: '1wk', range: '5y' },
    M: { iv: '1mo', range: '10y' },
  };
  const cfg = yMap[interval] || yMap.D;
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(mapped)}?interval=${cfg.iv}&range=${cfg.range}`;
  const resp = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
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

app.get('/api/candles', async (req, res) => {
  const fullSymbol = String(req.query.symbol || 'BINANCE:BTCUSDT').trim();
  const interval = String(req.query.interval || '60').trim();
  const cacheKey = `candles:${fullSymbol}:${interval}`;
  const cached = getCache(cacheKey);
  if (cached) return res.json(cached);

  const [exRaw, tickRaw] = fullSymbol.includes(':') ? fullSymbol.split(':') : ['', fullSymbol];
  const ex = exRaw.toUpperCase();
  const ticker = tickRaw.toUpperCase();

  let candles = [];
  let source = '';
  try {
    if (ex === 'BINANCE' || ex === 'OKX' || ex === 'BYBIT' || ex === 'CRYPTO' || ticker.endsWith('USDT')) {
      candles = await fetchBinanceCandles(ticker, interval, 600);
      source = 'Binance Live OHLCV';
    } else if (ex === 'RUS' || ex === 'MOEX') {
      candles = await fetchMoexCandles(ticker, interval);
      source = 'МосБиржа (MOEX ISS) Live OHLCV';
    } else {
      candles = await fetchYahooCandles(fullSymbol, ticker, interval);
      source = 'Global Market Live OHLCV';
    }
  } catch (primaryErr) {
    // Secondary fallback to Yahoo if needed
    try {
      candles = await fetchYahooCandles(fullSymbol, ticker, interval);
      source = 'Global Market Live OHLCV';
    } catch (fallbackErr) {
      console.error(`Candles failed for ${fullSymbol} (${interval}):`, primaryErr.message, fallbackErr.message);
      return res.status(200).json({ symbol: fullSymbol, interval, source: 'unavailable', candles: [], error: primaryErr.message });
    }
  }

  const payload = { symbol: fullSymbol, interval, source, candles, updatedAt: Date.now() };
  setCache(cacheKey, payload, 20_000);
  res.json(payload);
});

// Serve static Vite build
app.use(express.static(distDir, { maxAge: '1h' }));

// SPA fallback
app.get('*', (_req, res) => {
  res.sendFile(path.join(distDir, 'index.html'));
});

const PORT = Number(process.env.PORT || 3000);
app.listen(PORT, '0.0.0.0', () => {
  console.log(`TradingView RU server running on http://0.0.0.0:${PORT}`);
});
