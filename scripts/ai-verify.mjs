#!/usr/bin/env node
/**
 * TradingView RU — Headless AI Pine Script® Testing & Optimization Runner
 *
 * Allows Arena.ai Agent Mode, Claude Code, Cursor, or any CLI/Python agent to
 * validate, auto-fix, backtest, batch-test, and optimize Pine Script® v5/v6
 * indicators and strategies on REAL live market candles directly from the repo —
 * even without a separately hosted backend server!
 *
 * Usage:
 *   node scripts/ai-verify.mjs --file ./my_indicator.pine --symbol FX:EURGBP --interval 5 --bars 1500 --expiry 1,3,5
 *   node scripts/ai-verify.mjs --file ./my_strategy.pine --batch FX:EURGBP:5,FX:USDJPY:5,BINANCE:BTCUSDT:15 --bars 1000
 *   node scripts/ai-verify.mjs --file ./my_strategy.pine --symbol BINANCE:BTCUSDT --interval 60 --optimize '{"fast":[7,9,12],"slow":[21,26,34]}'
 *   cat my.pine | node scripts/ai-verify.mjs --symbol OANDA:XAUUSD --interval 15
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const pineBundlePath = path.join(rootDir, 'server', 'pine-engine.mjs');

function parseArgs(argv) {
  const opts = {
    file: '',
    code: '',
    symbol: 'FX:EURGBP',
    interval: '5',
    bars: 1000,
    expiry: [1, 3, 5],
    batch: '',
    optimize: '',
    metric: 'profitFactor',
    overrides: '{}',
    autoFix: true,
    pretty: true,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = argv[i + 1];
    if (a === '--file' || a === '-f') { opts.file = next; i++; }
    else if (a === '--code' || a === '-c') { opts.code = next; i++; }
    else if (a === '--symbol' || a === '-s') { opts.symbol = next; i++; }
    else if (a === '--interval' || a === '-i') { opts.interval = next; i++; }
    else if (a === '--bars' || a === '-b') { opts.bars = Number(next) || 1000; i++; }
    else if (a === '--expiry' || a === '-e') {
      opts.expiry = String(next || '1,3,5').split(',').map((x) => Number(x.trim())).filter(Boolean);
      i++;
    }
    else if (a === '--batch') { opts.batch = next; i++; }
    else if (a === '--optimize') { opts.optimize = next; i++; }
    else if (a === '--metric') { opts.metric = next; i++; }
    else if (a === '--overrides') { opts.overrides = next; i++; }
    else if (a === '--no-autofix') { opts.autoFix = false; }
    else if (a === '--compact') { opts.pretty = false; }
    else if (a === '--help' || a === '-h') {
      console.log(`TradingView RU — Headless Pine Script® AI Verifier
Options:
  --file <path>          Path to .pine script file (or pipe via stdin)
  --code <string>        Inline Pine Script code
  --symbol <EXCH:TICKER> Symbol (default FX:EURGBP, e.g. BINANCE:BTCUSDT, FX:USDJPY, RUS:SBER, OANDA:XAUUSD)
  --interval <tf>        Timeframe: 1, 5, 15, 30, 60, 240, D, W (default 5)
  --bars <N>             Historical bars to load (100..3000, default 1000)
  --expiry <1,3,5>       Forward bar horizons for BUY/SELL signal win-rate
  --batch <list>         Comma-separated SYMBOL:TF pairs (e.g. FX:EURGBP:5,FX:USDJPY:5,BINANCE:BTCUSDT:15)
  --optimize <json>      Parameter grid JSON e.g. '{"fast":[7,9,12],"slow":[21,26]}'
  --metric <name>        profitFactor | netProfitPct | winRatePct | expiryWinRate
  --overrides <json>     Input overrides JSON e.g. '{"len":14}'`);
      process.exit(0);
    }
  }
  return opts;
}

const IV_SEC = { '1': 60, '5': 300, '15': 900, '30': 1800, '60': 3600, '240': 14400, D: 86400, W: 604800, M: 2592000 };

async function fetchJson(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'TradingViewRU-AI-CLI/2.0' } });
  if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
  return r.json();
}

async function fetchBinanceCandles(ticker, iv, targetBars) {
  const bIv = { '1': '1m', '5': '5m', '15': '15m', '30': '30m', '60': '1h', '240': '4h', D: '1d', W: '1w', M: '1M' }[iv] || '1h';
  const sym = ticker.replace(/[^A-Z0-9]/gi, '').toUpperCase();
  const out = new Map();
  let endTime = null;
  for (let p = 0; p < 4 && out.size < targetBars; p++) {
    const q = endTime ? `&endTime=${endTime}` : '';
    const rows = await fetchJson(`https://data-api.binance.vision/api/v3/klines?symbol=${sym}&interval=${bIv}&limit=1000${q}`);
    if (!Array.isArray(rows) || !rows.length) break;
    for (const r of rows) {
      const t = Math.floor(Number(r[0]) / 1000);
      out.set(t, { time: t, open: Number(r[1]), high: Number(r[2]), low: Number(r[3]), close: Number(r[4]), volume: Number(r[5]) });
    }
    const oldestMs = Number(rows[0][0]);
    if (oldestMs <= 0 || oldestMs - 1 === endTime) break;
    endTime = oldestMs - 1;
  }
  return { candles: Array.from(out.values()).sort((a, b) => a.time - b.time).slice(-targetBars), source: 'Binance Live OHLCV' };
}

async function fetchYahooCandles(yahooSym, iv, targetBars) {
  const yIvMap = { '1': '1m', '5': '5m', '15': '15m', '30': '30m', '60': '60m', '240': '60m', D: '1d', W: '1wk', M: '1mo' };
  const yIv = yIvMap[iv] || '60m';
  const sec = IV_SEC[iv] || 3600;
  const nowSec = Math.floor(Date.now() / 1000);
  const maxDays = yIv === '1m' ? 7 : yIv === '5m' || yIv === '15m' || yIv === '30m' ? 58 : yIv === '60m' ? 720 : 3650;
  const startSec = Math.max(nowSec - maxDays * 86400, nowSec - Math.ceil(targetBars * sec * 1.8));
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSym)}?interval=${yIv}&period1=${startSec}&period2=${nowSec}`;
  const data = await fetchJson(url);
  const res = data?.chart?.result?.[0];
  const ts = res?.timestamp || [];
  const q = res?.indicators?.quote?.[0] || {};
  const candles = [];
  for (let i = 0; i < ts.length; i++) {
    const o = q.open?.[i], h = q.high?.[i], l = q.low?.[i], c = q.close?.[i];
    if (o == null || h == null || l == null || c == null) continue;
    candles.push({ time: ts[i], open: Number(o), high: Number(h), low: Number(l), close: Number(c), volume: Number(q.volume?.[i] || 0) });
  }
  return { candles: candles.slice(-targetBars), source: `Yahoo Finance (${yahooSym})` };
}

async function fetchLiveCandles(fullSymbol, iv, targetBars) {
  const [exchRaw, tickRaw] = fullSymbol.includes(':') ? fullSymbol.split(':') : ['', fullSymbol];
  const exch = exchRaw.toUpperCase();
  const tick = tickRaw.toUpperCase();
  if (exch === 'BINANCE' || tick.endsWith('USDT')) {
    try { return await fetchBinanceCandles(tick, iv, targetBars); } catch {}
  }
  const yahooSpecial = {
    XAUUSD: 'GC=F', GOLD: 'GC=F', XAGUSD: 'SI=F', SILVER: 'SI=F',
    USOIL: 'CL=F', 'CL1!': 'CL=F', UKOIL: 'BZ=F', SPX: '^GSPC', NDX: '^NDX', DJI: '^DJI', DXY: 'DX-Y.NYB',
  };
  let ySym = yahooSpecial[tick];
  if (!ySym && (exch === 'FX' || exch === 'OANDA' || exch === 'FX_IDC') && /^[A-Z]{6}$/.test(tick)) {
    ySym = `${tick}=X`;
  } else if (!ySym && (exch === 'RUS' || exch === 'MOEX')) {
    ySym = `${tick}.ME`;
  } else if (!ySym) {
    ySym = tick;
  }
  return fetchYahooCandles(ySym, iv, targetBars);
}

function evalSignals(result, candles, expiryBars) {
  const timeToIdx = new Map();
  candles.forEach((c, i) => timeToIdx.set(c.time, i));
  let buyCount = 0, sellCount = 0;
  const dir = [];
  for (const m of result.markers || []) {
    const txt = String(m.text || '').toLowerCase();
    const shape = String(m.shape || '').toLowerCase();
    const pos = String(m.position || '').toLowerCase();
    let side = 'other';
    if (!/cancel|отмен|wait|watch|флэт/.test(txt)) {
      if (/(^|\b)(buy|call|long|вверх|покуп|лонг|up)(\b|$)|▲|⬆/.test(txt) || shape === 'arrowup' || pos === 'belowbar') side = 'buy';
      else if (/(^|\b)(sell|put|short|вниз|продаж|шорт|down)(\b|$)|▼|⬇/.test(txt) || shape === 'arrowdown' || pos === 'abovebar') side = 'sell';
    }
    if (side === 'buy') buyCount++;
    else if (side === 'sell') sellCount++;
    const idx = timeToIdx.get(m.time);
    if ((side === 'buy' || side === 'sell') && idx !== undefined) dir.push({ side, idx, time: m.time, text: m.text || side.toUpperCase(), entry: candles[idx].close });
  }
  const expiryStats = expiryBars.map((h) => {
    let total = 0, wins = 0, losses = 0, sumPct = 0;
    for (const s of dir) {
      const ex = candles[s.idx + h];
      if (!ex || !s.entry) continue;
      const pct = ((ex.close - s.entry) / s.entry) * 100 * (s.side === 'buy' ? 1 : -1);
      total++; sumPct += pct;
      if (pct > 0) wins++; else if (pct < 0) losses++;
    }
    return {
      expiryBars: h,
      evaluatedSignals: total,
      wins,
      losses,
      winRatePct: total > 0 ? Number(((wins / total) * 100).toFixed(2)) : null,
      avgFavorableMovePct: total > 0 ? Number((sumPct / total).toFixed(4)) : null,
    };
  });
  return { buyCount, sellCount, totalMarkers: (result.markers || []).length, expiryStats };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(pineBundlePath)) {
    execSync('node scripts/build-pine-server.mjs', { cwd: rootDir, stdio: 'pipe' });
  }
  const pineEngine = await import(`file://${pineBundlePath}`);

  let code = opts.code;
  if (!code && opts.file) code = fs.readFileSync(path.resolve(opts.file), 'utf8');
  if (!code && !process.stdin.isTTY) code = fs.readFileSync(0, 'utf8');
  if (!code || !code.trim()) {
    console.error('Error: pass --file <path>, --code "...", or pipe Pine Script via stdin.');
    process.exit(1);
  }
  const inputOverrides = JSON.parse(opts.overrides || '{}');

  if (opts.batch) {
    const targets = opts.batch.split(',').map((s) => s.trim()).filter(Boolean).map((entry) => {
      const parts = entry.split(':');
      const interval = parts.length >= 3 ? parts.pop() : opts.interval;
      const symbol = parts.join(':');
      return { symbol, interval };
    });
    const results = [];
    for (const t of targets) {
      const { candles, source } = await fetchLiveCandles(t.symbol, t.interval, opts.bars);
      const r = pineEngine.executePineScript(code, candles, { symbol: t.symbol, interval: t.interval, inputOverrides });
      const sig = evalSignals(r, candles, opts.expiry);
      results.push({
        symbol: t.symbol,
        interval: t.interval,
        candlesCount: candles.length,
        source,
        ok: r.ok,
        error: r.error || null,
        signals: sig,
        backtest: r.backtest ? {
          netProfitPct: r.backtest.netProfitPct,
          winRatePct: r.backtest.winRatePct,
          profitFactor: r.backtest.profitFactor,
          maxDrawdownPct: r.backtest.maxDrawdownPct,
          totalTrades: r.backtest.totalTrades,
        } : null,
      });
    }
    console.log(JSON.stringify({ mode: 'batch-test', results }, null, opts.pretty ? 2 : 0));
    return;
  }

  const { candles, source } = await fetchLiveCandles(opts.symbol, opts.interval, opts.bars);

  if (opts.optimize) {
    const grid = JSON.parse(opts.optimize);
    let combos = [{}];
    for (const [k, vals] of Object.entries(grid)) {
      const next = [];
      for (const b of combos) for (const v of vals) {
        next.push({ ...b, [k]: v });
        if (next.length >= 60) break;
      }
      combos = next;
    }
    const runs = combos.map((ov) => {
      const r = pineEngine.executePineScript(code, candles, { symbol: opts.symbol, interval: opts.interval, inputOverrides: ov });
      const sig = evalSignals(r, candles, [opts.expiry[0] || 3]);
      const score = opts.metric === 'netProfitPct'
        ? (r.backtest?.netProfitPct ?? -9999)
        : opts.metric === 'expiryWinRate'
        ? (sig.expiryStats[0]?.winRatePct ?? -9999)
        : (r.backtest?.profitFactor ?? sig.expiryStats[0]?.winRatePct ?? -9999);
      return { params: ov, ok: r.ok, score, backtest: r.backtest ? { netProfitPct: r.backtest.netProfitPct, winRatePct: r.backtest.winRatePct, profitFactor: r.backtest.profitFactor, totalTrades: r.backtest.totalTrades } : null, expiryWinRatePct: sig.expiryStats[0]?.winRatePct ?? null, signalsCount: sig.buyCount + sig.sellCount };
    }).sort((a, b) => b.score - a.score);
    console.log(JSON.stringify({ mode: 'optimize', symbol: opts.symbol, interval: opts.interval, candlesCount: candles.length, source, best: runs[0], top10: runs.slice(0, 10) }, null, opts.pretty ? 2 : 0));
    return;
  }

  const r = pineEngine.executePineScript(code, candles, { symbol: opts.symbol, interval: opts.interval, inputOverrides });
  const errorsCount = r.validation.filter((v) => v.severity === 'error').length + (r.ok ? 0 : 1);
  const warningsCount = r.validation.filter((v) => v.severity === 'warning').length;
  const sig = evalSignals(r, candles, opts.expiry);
  const out = {
    mode: 'verify',
    ok: r.ok,
    symbol: opts.symbol,
    interval: opts.interval,
    candlesCount: candles.length,
    candlesSource: source,
    script: { title: r.title, scriptType: r.scriptType, version: r.version, overlay: r.overlay, plotsCount: r.plots.length, markersCount: r.markers.length, inputs: r.inputs.map((i) => ({ varName: i.varName, title: i.title, defval: i.defval })) },
    validation: {
      compatibleWithTradingView: r.ok && errorsCount === 0,
      errorsCount,
      warningsCount,
      issues: r.validation,
      autoFixedCode: opts.autoFix && (errorsCount > 0 || warningsCount > 0) ? pineEngine.autoFixPineForTradingView(code) : undefined,
    },
    signals: sig,
    backtest: r.backtest ? {
      netProfitPct: r.backtest.netProfitPct,
      winRatePct: r.backtest.winRatePct,
      profitFactor: r.backtest.profitFactor,
      maxDrawdownPct: r.backtest.maxDrawdownPct,
      sharpeRatio: r.backtest.sharpeRatio,
      totalTrades: r.backtest.totalTrades,
      buyAndHoldPct: r.backtest.buyAndHoldPct,
    } : null,
    execTimeMs: Number(r.execTimeMs.toFixed(2)),
  };
  console.log(JSON.stringify(out, null, opts.pretty ? 2 : 0));
}

main().catch((err) => {
  console.error(JSON.stringify({ ok: false, error: err?.message || String(err) }));
  process.exit(1);
});
