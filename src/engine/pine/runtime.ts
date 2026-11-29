import { parsePine, Expr, Stmt, PineParseError } from './parser';
import { validatePineForTradingView } from './validator';
import {
  OHLCVCandle,
  PineExecutionResult,
  PineInputDef,
  PinePlotOutput,
  PineHLineOutput,
  PineFillOutput,
  PineMarkerOutput,
  PineBgColorPoint,
  PineBarColorPoint,
  BacktestMetrics,
  BacktestTrade,
} from './types';

// ==================== COLOR HELPERS ====================
const NAMED_COLORS: Record<string, string> = {
  aqua: '#00bcd4',
  black: '#131722',
  blue: '#2962ff',
  fuchsia: '#e040fb',
  gray: '#787b86',
  green: '#089981',
  lime: '#00e676',
  maroon: '#880e4f',
  navy: '#1a237e',
  olive: '#808000',
  orange: '#ff9800',
  purple: '#9c27b0',
  red: '#f23645',
  silver: '#b2b5be',
  teal: '#00897b',
  white: '#ffffff',
  yellow: '#ffeb3b',
};

function hexToRgba(color: string, transpPct: number): string {
  if (!color || color === 'na') return 'transparent';
  const alpha = Math.max(0, Math.min(1, (100 - transpPct) / 100));
  if (color.startsWith('rgba')) {
    return color.replace(/[\d.]+\)\s*$/, `${alpha.toFixed(2)})`);
  }
  let hex = color.replace('#', '');
  if (hex.length === 3) {
    hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
  }
  if (hex.length >= 6) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
      return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(2)})`;
    }
  }
  return color;
}

function normalizeColor(c: any, fallback = '#2962ff'): string {
  if (c === null || c === undefined || c === 'na' || Number.isNaN(c)) return 'transparent';
  if (typeof c === 'string') {
    if (NAMED_COLORS[c]) return NAMED_COLORS[c];
    if (c.startsWith('#') && c.length === 9) {
      const r = parseInt(c.slice(1, 3), 16);
      const g = parseInt(c.slice(3, 5), 16);
      const b = parseInt(c.slice(5, 7), 16);
      const a = parseInt(c.slice(7, 9), 16) / 255;
      return `rgba(${r}, ${g}, ${b}, ${a.toFixed(2)})`;
    }
    return c;
  }
  return fallback;
}

function isNaVal(v: any): boolean {
  return v === null || v === undefined || (typeof v === 'number' && Number.isNaN(v));
}

function toNum(v: any): number {
  if (isNaVal(v)) return NaN;
  if (typeof v === 'boolean') return v ? 1 : 0;
  return Number(v);
}

function toBool(v: any): boolean {
  if (isNaVal(v)) return false;
  return Boolean(v);
}

// ==================== SERIES & TA STATE ENGINE ====================
interface CallState {
  argBuffers: number[][];
  outBuffer: number[];
  aux1?: number[];
  aux2?: number[];
  aux3?: number[];
  aux4?: number[];
  aux5?: number[];
  lastVal?: any;
  counter?: number;
}

function resolveMemberPath(expr: Expr): string | null {
  if (expr.kind === 'ident') return expr.name;
  if (expr.kind === 'na') return 'na';
  if (expr.kind === 'member') {
    const parent = resolveMemberPath(expr.object);
    return parent ? `${parent}.${expr.property}` : null;
  }
  return null;
}

export function executePineScript(
  source: string,
  candles: OHLCVCandle[],
  options: {
    symbol?: string;
    interval?: string;
    inputOverrides?: Record<string, any>;
  } = {}
): PineExecutionResult {
  const t0 = performance.now();
  const validationRes = validatePineForTradingView(source);

  let ast: Stmt[];
  try {
    ast = parsePine(source);
  } catch (err) {
    const line = err instanceof PineParseError ? err.line : 1;
    return {
      ok: false,
      error: (err as Error).message,
      errorLine: line,
      scriptType: 'indicator',
      title: 'Ошибка синтаксиса',
      shorttitle: 'Error',
      overlay: true,
      version: validationRes.version,
      inputs: [],
      plots: [],
      hlines: [],
      fills: [],
      markers: [],
      bgColors: [],
      barColors: [],
      logs: [(err as Error).message],
      validation: validationRes.issues,
      execTimeMs: performance.now() - t0,
    };
  }

  if (!candles.length) {
    return {
      ok: true,
      scriptType: 'indicator',
      title: 'Ожидание свечей',
      shorttitle: 'Pine',
      overlay: true,
      version: validationRes.version,
      inputs: [],
      plots: [],
      hlines: [],
      fills: [],
      markers: [],
      bgColors: [],
      barColors: [],
      logs: ['Нет исторических свечей для расчёта.'],
      validation: validationRes.issues,
      execTimeMs: performance.now() - t0,
    };
  }

  const N = candles.length;
  const overrides = options.inputOverrides || {};

  // Metadata
  const meta: { scriptType: 'indicator' | 'strategy' } = { scriptType: 'indicator' };
  let title = 'Пользовательский индикатор';
  let shorttitle = 'Pine';
  let overlay = false;
  let initialCapital = 100000;
  let defaultQtyType = 'percent_of_equity';
  let defaultQtyValue = 15;
  let commissionPct = 0.05;

  // Collected descriptors & outputs
  const inputsMap = new Map<string, PineInputDef>();
  const plotsMap = new Map<string, PinePlotOutput>();
  const hlinesMap = new Map<string, PineHLineOutput>();
  const fillsMap = new Map<string, PineFillOutput>();
  const markers: PineMarkerOutput[] = [];
  const bgColors: PineBgColorPoint[] = [];
  const barColors: PineBarColorPoint[] = [];
  const logs: string[] = [];

  // Variable history storage: varName -> array[barIndex]
  const varHistory = new Map<string, any[]>();
  const varPersistent = new Set<string>();
  const userFuncs = new Map<string, Extract<Stmt, { kind: 'func' }>>();

  // Persistent call-site state for ta.* and stateful ops
  const callStates = new Map<string, CallState>();
  const getCallState = (id: string): CallState => {
    let st = callStates.get(id);
    if (!st) {
      st = { argBuffers: [], outBuffer: [] };
      callStates.set(id, st);
    }
    return st;
  };

  // Precomputed built-in price series
  const openArr = candles.map((c) => c.open);
  const highArr = candles.map((c) => c.high);
  const lowArr = candles.map((c) => c.low);
  const closeArr = candles.map((c) => c.close);
  const volArr = candles.map((c) => c.volume || 0);
  const timeArr = candles.map((c) => c.time * 1000);
  const hl2Arr = candles.map((c) => (c.high + c.low) / 2);
  const hlc3Arr = candles.map((c) => (c.high + c.low + c.close) / 3);
  const ohlc4Arr = candles.map((c) => (c.open + c.high + c.low + c.close) / 4);
  const hlcc4Arr = candles.map((c) => (c.high + c.low + c.close * 2) / 4);

  const builtInSeries: Record<string, number[]> = {
    open: openArr,
    high: highArr,
    low: lowArr,
    close: closeArr,
    volume: volArr,
    time: timeArr,
    hl2: hl2Arr,
    hlc3: hlc3Arr,
    ohlc4: ohlc4Arr,
    hlcc4: hlcc4Arr,
  };

  // Precomputed TR & OBV & VWAP
  const trArr = new Array<number>(N);
  const obvArr = new Array<number>(N);
  const vwapArr = new Array<number>(N);
  let cumPV = 0;
  let cumV = 0;
  let prevDay = -1;
  for (let i = 0; i < N; i++) {
    if (i === 0) {
      trArr[i] = highArr[i] - lowArr[i];
      obvArr[i] = volArr[i];
    } else {
      trArr[i] = Math.max(
        highArr[i] - lowArr[i],
        Math.abs(highArr[i] - closeArr[i - 1]),
        Math.abs(lowArr[i] - closeArr[i - 1])
      );
      obvArr[i] =
        closeArr[i] > closeArr[i - 1]
          ? obvArr[i - 1] + volArr[i]
          : closeArr[i] < closeArr[i - 1]
          ? obvArr[i - 1] - volArr[i]
          : obvArr[i - 1];
    }
    const dayKey = Math.floor(candles[i].time / 86400);
    if (dayKey !== prevDay) {
      cumPV = 0;
      cumV = 0;
      prevDay = dayKey;
    }
    const v = volArr[i] > 0 ? volArr[i] : 1;
    cumPV += hlc3Arr[i] * v;
    cumV += v;
    vwapArr[i] = cumPV / cumV;
  }

  // ==================== STRATEGY BROKER EMULATOR ====================
  let cash = initialCapital;
  let posSide: 'long' | 'short' | null = null;
  let posQty = 0;
  let posEntryPrice = 0;
  let posEntryTime = 0;
  let posEntryId = '';
  let exitStopPrice: number | null = null;
  let exitLimitPrice: number | null = null;
  const trades: BacktestTrade[] = [];
  const equityCurve: { time: number; equity: number; drawdownPct: number }[] = [];
  let peakEquity = initialCapital;
  let maxDrawdown = 0;
  let maxDrawdownPct = 0;

  function calcUnrealized(price: number): number {
    if (!posSide || posQty <= 0) return 0;
    return posSide === 'long'
      ? (price - posEntryPrice) * posQty
      : (posEntryPrice - price) * posQty;
  }

  function closePositionAt(barIdx: number, exitPrice: number, comment: string) {
    if (!posSide || posQty <= 0) return;
    const rawPnl =
      posSide === 'long'
        ? (exitPrice - posEntryPrice) * posQty
        : (posEntryPrice - exitPrice) * posQty;
    const comm = ((posEntryPrice + exitPrice) * posQty * commissionPct) / 100;
    const netPnl = rawPnl - comm;
    const notional = posEntryPrice * posQty;
    const pnlPct = notional > 0 ? (netPnl / notional) * 100 : 0;
    cash += netPnl;

    trades.push({
      id: trades.length + 1,
      side: posSide,
      entryId: posEntryId,
      entryTime: posEntryTime,
      entryPrice: posEntryPrice,
      exitTime: candles[barIdx].time,
      exitPrice,
      qty: posQty,
      pnl: netPnl,
      pnlPct,
      commission: comm,
      exitComment: comment,
      cumulativeEquity: cash,
    });

    markers.push({
      time: candles[barIdx].time,
      position: posSide === 'long' ? 'aboveBar' : 'belowBar',
      shape: posSide === 'long' ? 'arrowDown' : 'arrowUp',
      color: netPnl >= 0 ? '#089981' : '#f23645',
      text: `${comment} (${netPnl >= 0 ? '+' : ''}${pnlPct.toFixed(1)}%)`,
    });

    posSide = null;
    posQty = 0;
    posEntryPrice = 0;
    exitStopPrice = null;
    exitLimitPrice = null;
  }

  function openPositionAt(
    barIdx: number,
    id: string,
    side: 'long' | 'short',
    explicitQty?: number,
    comment?: string
  ) {
    const price = closeArr[barIdx];
    if (posSide && posSide !== side) {
      closePositionAt(barIdx, price, 'Переворот');
    } else if (posSide === side) {
      return; // Avoid duplicate pyramiding unless configured
    }

    let qty = explicitQty && explicitQty > 0 ? explicitQty : 0;
    if (!qty) {
      const eq = cash;
      if (defaultQtyType === 'fixed') {
        qty = defaultQtyValue;
      } else if (defaultQtyType === 'cash') {
        qty = price > 0 ? defaultQtyValue / price : 0;
      } else {
        // percent_of_equity
        const alloc = Math.max(0, (eq * defaultQtyValue) / 100);
        qty = price > 0 ? alloc / price : 0;
      }
    }
    if (!Number.isFinite(qty) || qty <= 0) return;

    posSide = side;
    posQty = qty;
    posEntryPrice = price;
    posEntryTime = candles[barIdx].time;
    posEntryId = id || (side === 'long' ? 'Long' : 'Short');
    exitStopPrice = null;
    exitLimitPrice = null;

    markers.push({
      time: candles[barIdx].time,
      position: side === 'long' ? 'belowBar' : 'aboveBar',
      shape: side === 'long' ? 'arrowUp' : 'arrowDown',
      color: side === 'long' ? '#089981' : '#f23645',
      text: comment || (side === 'long' ? `Long ${id}` : `Short ${id}`),
    });
  }

  // ==================== CONSTANTS MAP ====================
  const CONSTANTS: Record<string, any> = {
    'strategy.long': 'long',
    'strategy.short': 'short',
    'strategy.percent_of_equity': 'percent_of_equity',
    'strategy.fixed': 'fixed',
    'strategy.cash': 'cash',
    'plot.style_line': 'line',
    'plot.style_linebr': 'line',
    'plot.style_stepline': 'stepline',
    'plot.style_histogram': 'histogram',
    'plot.style_columns': 'columns',
    'plot.style_area': 'area',
    'plot.style_areabr': 'area',
    'plot.style_circles': 'circles',
    'plot.style_cross': 'cross',
    'hline.style_solid': 'solid',
    'hline.style_dashed': 'dashed',
    'hline.style_dotted': 'dotted',
    'shape.triangleup': 'arrowUp',
    'shape.triangledown': 'arrowDown',
    'shape.arrowup': 'arrowUp',
    'shape.arrowdown': 'arrowDown',
    'shape.labelup': 'arrowUp',
    'shape.labeldown': 'arrowDown',
    'shape.circle': 'circle',
    'shape.cross': 'square',
    'shape.xcross': 'square',
    'shape.diamond': 'square',
    'shape.square': 'square',
    'shape.flag': 'circle',
    'location.belowbar': 'belowBar',
    'location.abovebar': 'aboveBar',
    'location.top': 'aboveBar',
    'location.bottom': 'belowBar',
    'location.absolute': 'inBar',
    'size.tiny': 1,
    'size.small': 1,
    'size.normal': 2,
    'size.large': 2,
    'size.huge': 3,
    'size.auto': 1,
    'math.pi': Math.PI,
    'math.e': Math.E,
    'syminfo.ticker': (options.symbol || 'BTCUSDT').split(':').pop(),
    'syminfo.tickerid': options.symbol || 'BINANCE:BTCUSDT',
    'syminfo.mintick': 0.01,
    'timeframe.period': options.interval || '60',
  };
  for (const [cname, hex] of Object.entries(NAMED_COLORS)) {
    CONSTANTS[`color.${cname}`] = hex;
  }

  // ==================== TA HELPER CALCULATIONS AT BAR i ====================
  function pushBuf(st: CallState, slot: number, barIdx: number, val: number): number[] {
    if (!st.argBuffers[slot]) st.argBuffers[slot] = new Array<number>(N).fill(NaN);
    st.argBuffers[slot][barIdx] = val;
    return st.argBuffers[slot];
  }

  function calcSMA(arr: number[], i: number, len: number): number {
    const L = Math.max(1, Math.round(len));
    if (i < L - 1) return NaN;
    let sum = 0;
    for (let k = i - L + 1; k <= i; k++) {
      const v = arr[k];
      if (!Number.isFinite(v)) return NaN;
      sum += v;
    }
    return sum / L;
  }

  function calcEMA(st: CallState, arr: number[], i: number, len: number): number {
    const L = Math.max(1, Math.round(len));
    if (!st.outBuffer.length) st.outBuffer = new Array<number>(N).fill(NaN);
    const val = arr[i];
    if (!Number.isFinite(val)) {
      st.outBuffer[i] = NaN;
      return NaN;
    }
    const prev = i > 0 ? st.outBuffer[i - 1] : NaN;
    if (!Number.isFinite(prev)) {
      // Seed with SMA over first L valid bars (exact TradingView formula)
      const sma = calcSMA(arr, i, L);
      st.outBuffer[i] = Number.isFinite(sma) ? sma : NaN;
      return st.outBuffer[i];
    }
    const alpha = 2 / (L + 1);
    const out = alpha * val + (1 - alpha) * prev;
    st.outBuffer[i] = out;
    return out;
  }

  function calcRMA(buf: number[], arr: number[], i: number, len: number): number {
    const L = Math.max(1, Math.round(len));
    const val = arr[i];
    if (!Number.isFinite(val)) {
      buf[i] = NaN;
      return NaN;
    }
    const prev = i > 0 ? buf[i - 1] : NaN;
    if (!Number.isFinite(prev)) {
      const sma = calcSMA(arr, i, L);
      buf[i] = Number.isFinite(sma) ? sma : NaN;
      return buf[i];
    }
    const alpha = 1 / L;
    buf[i] = alpha * val + (1 - alpha) * prev;
    return buf[i];
  }

  function calcStdev(arr: number[], i: number, len: number): number {
    const L = Math.max(1, Math.round(len));
    const mean = calcSMA(arr, i, L);
    if (!Number.isFinite(mean)) return NaN;
    let sumSq = 0;
    for (let k = i - L + 1; k <= i; k++) {
      const d = arr[k] - mean;
      sumSq += d * d;
    }
    return Math.sqrt(sumSq / L);
  }

  function calcDev(arr: number[], i: number, len: number): number {
    const L = Math.max(1, Math.round(len));
    const mean = calcSMA(arr, i, L);
    if (!Number.isFinite(mean)) return NaN;
    let sum = 0;
    for (let k = i - L + 1; k <= i; k++) {
      sum += Math.abs(arr[k] - mean);
    }
    return sum / L;
  }

  function calcWMA(arr: number[], i: number, len: number): number {
    const L = Math.max(1, Math.round(len));
    if (i < L - 1) return NaN;
    let norm = 0;
    let sum = 0;
    for (let k = 0; k < L; k++) {
      const v = arr[i - k];
      if (!Number.isFinite(v)) return NaN;
      const w = L - k;
      norm += w;
      sum += v * w;
    }
    return sum / norm;
  }

  function calcHighest(arr: number[], i: number, len: number): number {
    const L = Math.max(1, Math.round(len));
    if (i < L - 1) return NaN;
    let m = -Infinity;
    for (let k = i - L + 1; k <= i; k++) {
      if (Number.isFinite(arr[k]) && arr[k] > m) m = arr[k];
    }
    return m === -Infinity ? NaN : m;
  }

  function calcLowest(arr: number[], i: number, len: number): number {
    const L = Math.max(1, Math.round(len));
    if (i < L - 1) return NaN;
    let m = Infinity;
    for (let k = i - L + 1; k <= i; k++) {
      if (Number.isFinite(arr[k]) && arr[k] < m) m = arr[k];
    }
    return m === Infinity ? NaN : m;
  }

  // ==================== RUNTIME EVALUATOR ====================
  let currentBar = 0;
  let currentAssignVar = '';

  function getVarAt(name: string, barIdx: number, localScope?: Map<string, any>): any {
    if (localScope && localScope.has(name) && barIdx === currentBar) {
      return localScope.get(name);
    }
    if (name in builtInSeries) {
      if (barIdx < 0 || barIdx >= N) return NaN;
      return builtInSeries[name][barIdx];
    }
    if (name === 'bar_index') return barIdx;
    if (name === 'last_bar_index') return N - 1;
    const hist = varHistory.get(name);
    if (hist) {
      if (barIdx < 0 || barIdx >= hist.length) return NaN;
      return hist[barIdx];
    }
    return NaN;
  }

  function setVar(name: string, val: any, isVar: boolean) {
    let hist = varHistory.get(name);
    if (!hist) {
      hist = new Array(N).fill(NaN);
      varHistory.set(name, hist);
    }
    if (isVar) varPersistent.add(name);
    hist[currentBar] = val;
  }

  function getArg(
    args: { name?: string; value: Expr }[],
    posIndex: number,
    namedKeys: string[],
    localScope?: Map<string, any>
  ): any {
    for (const key of namedKeys) {
      const found = args.find((a) => a.name === key);
      if (found) return evalExpr(found.value, currentBar, localScope);
    }
    const positional = args.filter((a) => !a.name);
    if (posIndex >= 0 && posIndex < positional.length) {
      return evalExpr(positional[posIndex].value, currentBar, localScope);
    }
    return undefined;
  }

  function getArgRaw(
    args: { name?: string; value: Expr }[],
    posIndex: number,
    namedKeys: string[]
  ): Expr | undefined {
    for (const key of namedKeys) {
      const found = args.find((a) => a.name === key);
      if (found) return found.value;
    }
    const positional = args.filter((a) => !a.name);
    return posIndex >= 0 && posIndex < positional.length ? positional[posIndex].value : undefined;
  }

  function evalExpr(expr: Expr, barIdx: number, localScope?: Map<string, any>): any {
    switch (expr.kind) {
      case 'number':
        return expr.value;
      case 'string':
        return expr.value;
      case 'color':
        return expr.value;
      case 'bool':
        return expr.value;
      case 'na':
        return NaN;
      case 'array':
        return expr.elements.map((el) => evalExpr(el, barIdx, localScope));

      case 'ident': {
        if (expr.name === 'bar_index') return barIdx;
        if (expr.name === 'last_bar_index') return N - 1;
        return getVarAt(expr.name, barIdx, localScope);
      }

      case 'member': {
        const path = resolveMemberPath(expr);
        if (path) {
          if (path in CONSTANTS) return CONSTANTS[path];
          if (path === 'ta.tr') return trArr[barIdx];
          if (path === 'ta.obv') return obvArr[barIdx];
          if (path === 'ta.vwap') return vwapArr[barIdx];
          if (path === 'barstate.islast') return barIdx === N - 1;
          if (path === 'barstate.isfirst') return barIdx === 0;
          if (path === 'barstate.isconfirmed') return true;
          if (path === 'barstate.ishistory') return barIdx < N - 1;
          if (path === 'strategy.position_size') {
            return posSide === 'long' ? posQty : posSide === 'short' ? -posQty : 0;
          }
          if (path === 'strategy.position_avg_price') return posEntryPrice;
          if (path === 'strategy.equity') return cash + calcUnrealized(closeArr[barIdx]);
          if (path === 'strategy.netprofit') return cash - initialCapital;
          if (path === 'strategy.closedtrades') return trades.length;
          if (path === 'strategy.opentrades') return posSide ? 1 : 0;
        }
        return NaN;
      }

      case 'index': {
        const offset = Math.round(toNum(evalExpr(expr.index, barIdx, localScope)));
        if (!Number.isFinite(offset) || offset < 0) return NaN;
        const targetBar = barIdx - offset;
        if (targetBar < 0) return NaN;
        if (expr.target.kind === 'ident') {
          return getVarAt(expr.target.name, targetBar);
        }
        return evalExpr(expr.target, targetBar, localScope);
      }

      case 'unary': {
        const v = evalExpr(expr.arg, barIdx, localScope);
        if (expr.op === '-') return -toNum(v);
        if (expr.op === '+') return +toNum(v);
        if (expr.op === 'not') return !toBool(v);
        return NaN;
      }

      case 'binary': {
        if (expr.op === 'and') {
          return toBool(evalExpr(expr.left, barIdx, localScope)) && toBool(evalExpr(expr.right, barIdx, localScope));
        }
        if (expr.op === 'or') {
          return toBool(evalExpr(expr.left, barIdx, localScope)) || toBool(evalExpr(expr.right, barIdx, localScope));
        }
        const l = evalExpr(expr.left, barIdx, localScope);
        const r = evalExpr(expr.right, barIdx, localScope);
        if (expr.op === '+') {
          if (typeof l === 'string' || typeof r === 'string') return `${l ?? ''}${r ?? ''}`;
          return toNum(l) + toNum(r);
        }
        if (expr.op === '-') return toNum(l) - toNum(r);
        if (expr.op === '*') return toNum(l) * toNum(r);
        if (expr.op === '/') {
          const rv = toNum(r);
          return rv === 0 ? NaN : toNum(l) / rv;
        }
        if (expr.op === '%') return toNum(l) % toNum(r);
        if (expr.op === '==') return l === r;
        if (expr.op === '!=') return l !== r;
        if (expr.op === '<') return toNum(l) < toNum(r);
        if (expr.op === '<=') return toNum(l) <= toNum(r);
        if (expr.op === '>') return toNum(l) > toNum(r);
        if (expr.op === '>=') return toNum(l) >= toNum(r);
        return NaN;
      }

      case 'ternary': {
        const cond = toBool(evalExpr(expr.test, barIdx, localScope));
        return cond
          ? evalExpr(expr.consequent, barIdx, localScope)
          : evalExpr(expr.alternate, barIdx, localScope);
      }

      case 'call':
        return evalCall(expr, barIdx, localScope);
    }
  }

  function evalCall(
    expr: Extract<Expr, { kind: 'call' }>,
    barIdx: number,
    localScope?: Map<string, any>
  ): any {
    const fnPath = resolveMemberPath(expr.callee) || '';
    const args = expr.args;

    // 1. Script declarations: indicator(...) / strategy(...)
    if (fnPath === 'indicator' || fnPath === 'study' || fnPath === 'strategy') {
      if (barIdx === 0) {
        meta.scriptType = fnPath === 'strategy' ? 'strategy' : 'indicator';
        const tVal = getArg(args, 0, ['title'], localScope);
        const stVal = getArg(args, 1, ['shorttitle'], localScope);
        const ovVal = getArg(args, -1, ['overlay'], localScope);
        if (typeof tVal === 'string') title = tVal;
        if (typeof stVal === 'string') shorttitle = stVal;
        else shorttitle = title.slice(0, 22);
        if (ovVal !== undefined) overlay = toBool(ovVal);

        if (meta.scriptType === 'strategy') {
          const cap = getArg(args, -1, ['initial_capital'], localScope);
          const qtyType = getArg(args, -1, ['default_qty_type'], localScope);
          const qtyVal = getArg(args, -1, ['default_qty_value'], localScope);
          const comm = getArg(args, -1, ['commission_value'], localScope);
          if (Number.isFinite(Number(cap)) && Number(cap) > 0) {
            initialCapital = Number(cap);
            cash = initialCapital;
            peakEquity = initialCapital;
          }
          if (typeof qtyType === 'string') defaultQtyType = qtyType;
          if (Number.isFinite(Number(qtyVal)) && Number(qtyVal) > 0) defaultQtyValue = Number(qtyVal);
          if (Number.isFinite(Number(comm)) && Number(comm) >= 0) commissionPct = Number(comm);
        }
      }
      return null;
    }

    // 2. Dynamic Inputs: input.int / float / bool / string / source / color / timeframe / input
    if (fnPath === 'input' || fnPath.startsWith('input.')) {
      const sub = fnPath.startsWith('input.') ? fnPath.slice(6) : 'auto';
      const inputId = currentAssignVar || `inp_${expr.callId}`;

      if (sub === 'source') {
        const rawSrcExpr = getArgRaw(args, 0, ['defval']);
        const defaultSrcName = rawSrcExpr?.kind === 'ident' ? rawSrcExpr.name : 'close';
        if (barIdx === 0 && !inputsMap.has(inputId)) {
          inputsMap.set(inputId, {
            id: inputId,
            varName: currentAssignVar,
            type: 'source',
            title: String(getArg(args, 1, ['title'], localScope) || inputId),
            defval: defaultSrcName,
            options: ['close', 'open', 'high', 'low', 'hl2', 'hlc3', 'ohlc4'],
            group: getArg(args, -1, ['group'], localScope),
            line: expr.line,
          });
        }
        const chosen = String(overrides[inputId] ?? defaultSrcName);
        return builtInSeries[chosen]?.[barIdx] ?? closeArr[barIdx];
      }

      const defVal = getArg(args, 0, ['defval'], localScope);
      if (barIdx === 0 && !inputsMap.has(inputId)) {
        const inpTitle = String(getArg(args, 1, ['title'], localScope) || inputId);
        let type: PineInputDef['type'] = 'float';
        if (sub === 'int') type = 'int';
        else if (sub === 'float') type = 'float';
        else if (sub === 'bool') type = 'bool';
        else if (sub === 'color') type = 'color';
        else if (sub === 'string' || sub === 'timeframe') type = 'string';
        else if (typeof defVal === 'boolean') type = 'bool';
        else if (typeof defVal === 'string') type = defVal.startsWith('#') ? 'color' : 'string';
        else type = Number.isInteger(defVal) ? 'int' : 'float';

        inputsMap.set(inputId, {
          id: inputId,
          varName: currentAssignVar,
          type,
          title: inpTitle,
          defval: defVal,
          minval: getArg(args, -1, ['minval'], localScope),
          maxval: getArg(args, -1, ['maxval'], localScope),
          step: getArg(args, -1, ['step'], localScope),
          options: getArg(args, -1, ['options'], localScope),
          group: getArg(args, -1, ['group'], localScope),
          line: expr.line,
        });
      }
      if (inputId in overrides) {
        const ov = overrides[inputId];
        if (sub === 'int') return Math.round(Number(ov));
        if (sub === 'float') return Number(ov);
        if (sub === 'bool') return Boolean(ov);
        return ov;
      }
      return defVal;
    }

    // 3. Plot outputs: plot(...)
    if (fnPath === 'plot') {
      const plotId = expr.callId;
      const val = toNum(getArg(args, 0, ['series'], localScope));
      const pTitle = String(getArg(args, 1, ['title'], localScope) || `Plot ${plotsMap.size + 1}`);
      const pColorRaw = getArg(args, 2, ['color'], localScope);
      const pColor = normalizeColor(pColorRaw, '#2962ff');
      const pWidth = Math.max(1, Math.min(4, Math.round(Number(getArg(args, 3, ['linewidth'], localScope) ?? 2))));
      const pStyle = (getArg(args, 4, ['style'], localScope) || 'line') as PinePlotOutput['style'];

      let plotObj = plotsMap.get(plotId);
      if (!plotObj) {
        plotObj = {
          id: plotId,
          title: pTitle,
          overlay,
          style: pStyle,
          linewidth: pWidth,
          color: pColor === 'transparent' ? '#2962ff' : pColor,
          data: [],
        };
        plotsMap.set(plotId, plotObj);
      }
      plotObj.data.push({
        time: candles[barIdx].time,
        value: Number.isFinite(val) ? val : null,
        color: pColor !== 'transparent' ? pColor : undefined,
      });
      return { __plotRef: plotId };
    }

    // 4. Horizontal line: hline(...)
    if (fnPath === 'hline') {
      const hId = expr.callId;
      if (barIdx === 0) {
        const price = toNum(getArg(args, 0, ['price'], localScope));
        const hTitle = String(getArg(args, 1, ['title'], localScope) || `Level ${price}`);
        const hColor = normalizeColor(getArg(args, 2, ['color'], localScope), '#787b86');
        const hStyle = (getArg(args, 3, ['linestyle'], localScope) || 'dashed') as PineHLineOutput['linestyle'];
        const hWidth = Math.max(1, Math.round(Number(getArg(args, 4, ['linewidth'], localScope) ?? 1)));
        if (Number.isFinite(price)) {
          hlinesMap.set(hId, {
            id: hId,
            title: hTitle,
            price,
            color: hColor,
            linestyle: hStyle,
            linewidth: hWidth,
          });
        }
      }
      return { __plotRef: hId };
    }

    // 5. Fill between two plots/hlines: fill(p1, p2, color)
    if (fnPath === 'fill') {
      if (barIdx === 0) {
        const p1 = getArg(args, 0, ['plot1', 'hline1'], localScope);
        const p2 = getArg(args, 1, ['plot2', 'hline2'], localScope);
        const col = normalizeColor(getArg(args, 2, ['color'], localScope), 'rgba(41, 98, 255, 0.14)');
        const fTitle = getArg(args, 3, ['title'], localScope);
        if (p1?.__plotRef && p2?.__plotRef) {
          fillsMap.set(expr.callId, {
            id: expr.callId,
            plot1Id: p1.__plotRef,
            plot2Id: p2.__plotRef,
            color: col,
            title: fTitle,
          });
        }
      }
      return null;
    }

    // 6. plotshape / plotchar
    if (fnPath === 'plotshape' || fnPath === 'plotchar') {
      const cond = toBool(getArg(args, 0, ['series'], localScope));
      if (cond) {
        const shape = (getArg(args, 2, ['style'], localScope) || 'circle') as PineMarkerOutput['shape'];
        const loc = (getArg(args, 3, ['location'], localScope) || 'aboveBar') as PineMarkerOutput['position'];
        const col = normalizeColor(getArg(args, 4, ['color'], localScope), '#2962ff');
        const txt = String(
          getArg(args, -1, ['text'], localScope) ??
            getArg(args, 1, ['title'], localScope) ??
            ''
        );
        markers.push({
          time: candles[barIdx].time,
          position: loc,
          shape,
          color: col,
          text: txt,
        });
      }
      return null;
    }

    // 7. bgcolor & barcolor
    if (fnPath === 'bgcolor') {
      const col = normalizeColor(getArg(args, 0, ['color'], localScope), 'transparent');
      if (col && col !== 'transparent') {
        bgColors.push({ time: candles[barIdx].time, color: col });
      }
      return null;
    }
    if (fnPath === 'barcolor') {
      const col = normalizeColor(getArg(args, 0, ['color'], localScope), 'transparent');
      if (col && col !== 'transparent') {
        barColors.push({ time: candles[barIdx].time, color: col });
      }
      return null;
    }

    // 8. strategy.* execution calls
    if (fnPath === 'strategy.entry') {
      const id = String(getArg(args, 0, ['id'], localScope) || 'Entry');
      const dir = String(getArg(args, 1, ['direction'], localScope) || 'long') as 'long' | 'short';
      const qtyArg = getArg(args, 2, ['qty'], localScope);
      const comment = getArg(args, -1, ['comment'], localScope);
      openPositionAt(barIdx, id, dir, qtyArg ? Number(qtyArg) : undefined, comment);
      return null;
    }
    if (fnPath === 'strategy.close' || fnPath === 'strategy.close_all') {
      const id = fnPath === 'strategy.close' ? String(getArg(args, 0, ['id'], localScope) || '') : '';
      const whenArg = getArg(args, -1, ['when'], localScope);
      const comment = String(getArg(args, -1, ['comment'], localScope) || 'Закрытие');
      if (whenArg === undefined || toBool(whenArg)) {
        if (!id || id === posEntryId || fnPath === 'strategy.close_all') {
          closePositionAt(barIdx, closeArr[barIdx], comment);
        }
      }
      return null;
    }
    if (fnPath === 'strategy.exit') {
      const fromId = String(getArg(args, 1, ['from_entry'], localScope) || '');
      if (posSide && (!fromId || fromId === posEntryId)) {
        const stopArg = getArg(args, -1, ['stop'], localScope);
        const limitArg = getArg(args, -1, ['limit'], localScope);
        if (Number.isFinite(Number(stopArg))) exitStopPrice = Number(stopArg);
        if (Number.isFinite(Number(limitArg))) exitLimitPrice = Number(limitArg);
      }
      return null;
    }

    // 9. Alert & Log & Security
    if (fnPath === 'alertcondition' || fnPath === 'alert') return null;
    if (fnPath === 'log.info' || fnPath === 'log.warning' || fnPath === 'log.error') {
      if (barIdx >= N - 5) {
        const msg = getArg(args, 0, ['message'], localScope);
        logs.push(`[Bar ${barIdx}] ${String(msg ?? '')}`);
      }
      return null;
    }
    if (fnPath === 'request.security' || fnPath === 'security') {
      // Evaluate expression directly on active timeframe so multi-TF scripts stay runnable
      return getArg(args, 2, ['expression'], localScope);
    }

    // 10. Color utilities
    if (fnPath === 'color.new') {
      const base = normalizeColor(getArg(args, 0, ['color'], localScope), '#2962ff');
      const tr = Number(getArg(args, 1, ['transp'], localScope) ?? 0);
      return hexToRgba(base, tr);
    }
    if (fnPath === 'color.rgb') {
      const r = Math.round(toNum(getArg(args, 0, ['red'], localScope)));
      const g = Math.round(toNum(getArg(args, 1, ['green'], localScope)));
      const b = Math.round(toNum(getArg(args, 2, ['blue'], localScope)));
      const tr = Number(getArg(args, 3, ['transp'], localScope) ?? 0);
      const a = Math.max(0, Math.min(1, (100 - tr) / 100));
      return `rgba(${r}, ${g}, ${b}, ${a.toFixed(2)})`;
    }
    if (fnPath === 'color.from_gradient') {
      const val = toNum(getArg(args, 0, ['value'], localScope));
      const bot = toNum(getArg(args, 1, ['bottom_value'], localScope));
      const top = toNum(getArg(args, 2, ['top_value'], localScope));
      const botCol = normalizeColor(getArg(args, 3, ['bottom_color'], localScope), '#f23645');
      const topCol = normalizeColor(getArg(args, 4, ['top_color'], localScope), '#089981');
      return val >= (bot + top) / 2 ? topCol : botCol;
    }

    // 11. Built-in utility functions: nz, na, fixnan, str.tostring, math.*
    if (fnPath === 'nz') {
      const v = getArg(args, 0, ['source'], localScope);
      const rep = getArg(args, 1, ['replacement'], localScope);
      return isNaVal(v) ? (rep !== undefined ? rep : 0) : v;
    }
    if (fnPath === 'na') {
      return isNaVal(getArg(args, 0, ['x'], localScope));
    }
    if (fnPath === 'fixnan') {
      const st = getCallState(expr.callId);
      const v = getArg(args, 0, ['source'], localScope);
      if (!isNaVal(v)) st.lastVal = v;
      return st.lastVal !== undefined ? st.lastVal : NaN;
    }
    if (fnPath === 'str.tostring') {
      const v = getArg(args, 0, ['value'], localScope);
      if (typeof v === 'number' && Number.isFinite(v)) return v.toFixed(2);
      return String(v ?? '');
    }
    if (fnPath === 'int') return Math.trunc(toNum(getArg(args, 0, [], localScope)));
    if (fnPath === 'float') return toNum(getArg(args, 0, [], localScope));
    if (fnPath === 'bool') return toBool(getArg(args, 0, [], localScope));

    if (fnPath.startsWith('math.') || ['abs', 'max', 'min', 'avg', 'round', 'floor', 'ceil', 'sqrt', 'pow', 'log', 'exp', 'sign'].includes(fnPath)) {
      const mName = fnPath.startsWith('math.') ? fnPath.slice(5) : fnPath;
      const nums = args.map((a) => toNum(evalExpr(a.value, barIdx, localScope)));
      switch (mName) {
        case 'abs': return Math.abs(nums[0]);
        case 'max': return Math.max(...nums);
        case 'min': return Math.min(...nums);
        case 'avg': return nums.reduce((a, b) => a + b, 0) / Math.max(1, nums.length);
        case 'round': {
          const prec = nums[1] ?? 0;
          const mult = Math.pow(10, prec);
          return Math.round(nums[0] * mult) / mult;
        }
        case 'floor': return Math.floor(nums[0]);
        case 'ceil': return Math.ceil(nums[0]);
        case 'sqrt': return Math.sqrt(nums[0]);
        case 'pow': return Math.pow(nums[0], nums[1]);
        case 'log': return Math.log(nums[0]);
        case 'log10': return Math.log10(nums[0]);
        case 'exp': return Math.exp(nums[0]);
        case 'sign': return Math.sign(nums[0]);
        case 'sin': return Math.sin(nums[0]);
        case 'cos': return Math.cos(nums[0]);
        case 'tan': return Math.tan(nums[0]);
        case 'sum': {
          const st = getCallState(expr.callId);
          const buf = pushBuf(st, 0, barIdx, nums[0]);
          const L = Math.max(1, Math.round(nums[1] || 1));
          if (barIdx < L - 1) return NaN;
          let s = 0;
          for (let k = barIdx - L + 1; k <= barIdx; k++) s += buf[k];
          return s;
        }
      }
    }

    // 12. ==================== COMPLETE TA.* LIBRARY ====================
    if (fnPath.startsWith('ta.')) {
      const taName = fnPath.slice(3);
      const st = getCallState(expr.callId);

      switch (taName) {
        case 'sma': {
          const src = toNum(getArg(args, 0, ['source'], localScope));
          const len = toNum(getArg(args, 1, ['length'], localScope));
          const buf = pushBuf(st, 0, barIdx, src);
          return calcSMA(buf, barIdx, len);
        }
        case 'ema': {
          const src = toNum(getArg(args, 0, ['source'], localScope));
          const len = toNum(getArg(args, 1, ['length'], localScope));
          const buf = pushBuf(st, 0, barIdx, src);
          return calcEMA(st, buf, barIdx, len);
        }
        case 'rma': {
          const src = toNum(getArg(args, 0, ['source'], localScope));
          const len = toNum(getArg(args, 1, ['length'], localScope));
          const buf = pushBuf(st, 0, barIdx, src);
          if (!st.outBuffer.length) st.outBuffer = new Array<number>(N).fill(NaN);
          return calcRMA(st.outBuffer, buf, barIdx, len);
        }
        case 'wma': {
          const src = toNum(getArg(args, 0, ['source'], localScope));
          const len = toNum(getArg(args, 1, ['length'], localScope));
          const buf = pushBuf(st, 0, barIdx, src);
          return calcWMA(buf, barIdx, len);
        }
        case 'vwma': {
          const src = toNum(getArg(args, 0, ['source'], localScope));
          const len = Math.max(1, Math.round(toNum(getArg(args, 1, ['length'], localScope))));
          const buf = pushBuf(st, 0, barIdx, src);
          if (barIdx < len - 1) return NaN;
          let num = 0;
          let den = 0;
          for (let k = barIdx - len + 1; k <= barIdx; k++) {
            const v = volArr[k] > 0 ? volArr[k] : 1;
            num += buf[k] * v;
            den += v;
          }
          return den > 0 ? num / den : NaN;
        }
        case 'hma': {
          const src = toNum(getArg(args, 0, ['source'], localScope));
          const len = Math.max(2, Math.round(toNum(getArg(args, 1, ['length'], localScope))));
          const buf = pushBuf(st, 0, barIdx, src);
          if (!st.aux1) st.aux1 = new Array<number>(N).fill(NaN);
          const w1 = calcWMA(buf, barIdx, Math.max(1, Math.floor(len / 2)));
          const w2 = calcWMA(buf, barIdx, len);
          st.aux1[barIdx] = 2 * w1 - w2;
          return calcWMA(st.aux1, barIdx, Math.max(1, Math.round(Math.sqrt(len))));
        }
        case 'vwap': {
          return vwapArr[barIdx];
        }
        case 'tr': {
          return trArr[barIdx];
        }
        case 'atr': {
          const len = toNum(getArg(args, 0, ['length'], localScope));
          if (!st.outBuffer.length) st.outBuffer = new Array<number>(N).fill(NaN);
          return calcRMA(st.outBuffer, trArr, barIdx, len);
        }
        case 'rsi': {
          const src = toNum(getArg(args, 0, ['source'], localScope));
          const len = toNum(getArg(args, 1, ['length'], localScope));
          const buf = pushBuf(st, 0, barIdx, src);
          if (!st.aux1) st.aux1 = new Array<number>(N).fill(NaN);
          if (!st.aux2) st.aux2 = new Array<number>(N).fill(NaN);
          if (!st.aux3) st.aux3 = new Array<number>(N).fill(NaN);
          if (!st.aux4) st.aux4 = new Array<number>(N).fill(NaN);
          const diff = barIdx > 0 ? buf[barIdx] - buf[barIdx - 1] : NaN;
          st.aux1[barIdx] = Number.isFinite(diff) ? Math.max(diff, 0) : NaN;
          st.aux2[barIdx] = Number.isFinite(diff) ? Math.max(-diff, 0) : NaN;
          const up = calcRMA(st.aux3, st.aux1, barIdx, len);
          const dn = calcRMA(st.aux4, st.aux2, barIdx, len);
          if (!Number.isFinite(up) || !Number.isFinite(dn)) return NaN;
          if (dn === 0) return 100;
          if (up === 0) return 0;
          return 100 - 100 / (1 + up / dn);
        }
        case 'macd': {
          const src = toNum(getArg(args, 0, ['source'], localScope));
          const fastLen = toNum(getArg(args, 1, ['fastlen'], localScope) ?? 12);
          const slowLen = toNum(getArg(args, 2, ['slowlen'], localScope) ?? 26);
          const sigLen = toNum(getArg(args, 3, ['siglen'], localScope) ?? 9);
          const buf = pushBuf(st, 0, barIdx, src);
          if (!st.aux1) st.aux1 = new Array<number>(N).fill(NaN);
          if (!st.aux2) st.aux2 = new Array<number>(N).fill(NaN);
          if (!st.aux3) st.aux3 = new Array<number>(N).fill(NaN);
          if (!st.aux4) st.aux4 = new Array<number>(N).fill(NaN);

          const fastSt = getCallState(`${expr.callId}_f`);
          const slowSt = getCallState(`${expr.callId}_s`);
          const sigSt = getCallState(`${expr.callId}_g`);
          const fast = calcEMA(fastSt, buf, barIdx, fastLen);
          const slow = calcEMA(slowSt, buf, barIdx, slowLen);
          const macdLine = fast - slow;
          st.aux3[barIdx] = macdLine;
          const sigLine = calcEMA(sigSt, st.aux3, barIdx, sigLen);
          const hist = macdLine - sigLine;
          return [macdLine, sigLine, hist];
        }
        case 'bb': {
          const src = toNum(getArg(args, 0, ['series'], localScope));
          const len = toNum(getArg(args, 1, ['length'], localScope) ?? 20);
          const mult = toNum(getArg(args, 2, ['mult'], localScope) ?? 2);
          const buf = pushBuf(st, 0, barIdx, src);
          const basis = calcSMA(buf, barIdx, len);
          const dev = mult * calcStdev(buf, barIdx, len);
          return [basis, basis + dev, basis - dev];
        }
        case 'bbw': {
          const src = toNum(getArg(args, 0, ['series'], localScope));
          const len = toNum(getArg(args, 1, ['length'], localScope) ?? 20);
          const mult = toNum(getArg(args, 2, ['mult'], localScope) ?? 2);
          const buf = pushBuf(st, 0, barIdx, src);
          const basis = calcSMA(buf, barIdx, len);
          const dev = mult * calcStdev(buf, barIdx, len);
          return basis !== 0 ? (2 * dev) / basis : NaN;
        }
        case 'kc': {
          const src = toNum(getArg(args, 0, ['series'], localScope));
          const len = toNum(getArg(args, 1, ['length'], localScope) ?? 20);
          const mult = toNum(getArg(args, 2, ['mult'], localScope) ?? 1.5);
          const buf = pushBuf(st, 0, barIdx, src);
          const emaSt = getCallState(`${expr.callId}_kc_e`);
          const basis = calcEMA(emaSt, buf, barIdx, len);
          if (!st.aux1) st.aux1 = new Array<number>(N).fill(NaN);
          const rangeMa = calcRMA(st.aux1, trArr, barIdx, len);
          return [basis, basis + rangeMa * mult, basis - rangeMa * mult];
        }
        case 'supertrend': {
          const factor = toNum(getArg(args, 0, ['factor'], localScope) ?? 3);
          const atrPeriod = toNum(getArg(args, 1, ['atrPeriod'], localScope) ?? 10);
          if (!st.aux1) st.aux1 = new Array<number>(N).fill(NaN); // atr
          if (!st.aux2) st.aux2 = new Array<number>(N).fill(NaN); // upperBand
          if (!st.aux3) st.aux3 = new Array<number>(N).fill(NaN); // lowerBand
          if (!st.aux4) st.aux4 = new Array<number>(N).fill(NaN); // direction (-1 up, 1 down)
          if (!st.outBuffer.length) st.outBuffer = new Array<number>(N).fill(NaN);

          const atr = calcRMA(st.aux1, trArr, barIdx, atrPeriod);
          if (!Number.isFinite(atr)) return [NaN, 1];
          let upperBand = hl2Arr[barIdx] + factor * atr;
          let lowerBand = hl2Arr[barIdx] - factor * atr;

          const prevLower = barIdx > 0 ? st.aux3[barIdx - 1] : NaN;
          const prevUpper = barIdx > 0 ? st.aux2[barIdx - 1] : NaN;
          const prevClose = barIdx > 0 ? closeArr[barIdx - 1] : NaN;

          if (Number.isFinite(prevLower) && !(lowerBand > prevLower || prevClose < prevLower)) {
            lowerBand = prevLower;
          }
          if (Number.isFinite(prevUpper) && !(upperBand < prevUpper || prevClose > prevUpper)) {
            upperBand = prevUpper;
          }
          st.aux2[barIdx] = upperBand;
          st.aux3[barIdx] = lowerBand;

          const prevSt = barIdx > 0 ? st.outBuffer[barIdx - 1] : NaN;
          let dir = 1;
          if (!Number.isFinite(prevSt)) {
            dir = 1;
          } else if (prevSt === prevUpper) {
            dir = closeArr[barIdx] > upperBand ? -1 : 1;
          } else {
            dir = closeArr[barIdx] < lowerBand ? 1 : -1;
          }
          const stVal = dir === -1 ? lowerBand : upperBand;
          st.aux4[barIdx] = dir;
          st.outBuffer[barIdx] = stVal;
          return [stVal, dir];
        }
        case 'stoch': {
          const src = toNum(getArg(args, 0, ['source'], localScope));
          const hi = toNum(getArg(args, 1, ['high'], localScope));
          const lo = toNum(getArg(args, 2, ['low'], localScope));
          const len = toNum(getArg(args, 3, ['length'], localScope) ?? 14);
          const bH = pushBuf(st, 0, barIdx, hi);
          const bL = pushBuf(st, 1, barIdx, lo);
          const hh = calcHighest(bH, barIdx, len);
          const ll = calcLowest(bL, barIdx, len);
          return hh !== ll ? ((src - ll) / (hh - ll)) * 100 : 50;
        }
        case 'cci': {
          const src = toNum(getArg(args, 0, ['source'], localScope));
          const len = toNum(getArg(args, 1, ['length'], localScope) ?? 20);
          const buf = pushBuf(st, 0, barIdx, src);
          const ma = calcSMA(buf, barIdx, len);
          const md = calcDev(buf, barIdx, len);
          return md !== 0 ? (src - ma) / (0.015 * md) : 0;
        }
        case 'mfi': {
          const src = toNum(getArg(args, 0, ['series'], localScope));
          const len = Math.max(1, Math.round(toNum(getArg(args, 1, ['length'], localScope) ?? 14)));
          const buf = pushBuf(st, 0, barIdx, src);
          if (barIdx < len) return NaN;
          let posFlow = 0;
          let negFlow = 0;
          for (let k = barIdx - len + 1; k <= barIdx; k++) {
            const mf = buf[k] * (volArr[k] || 1);
            if (buf[k] > buf[k - 1]) posFlow += mf;
            else if (buf[k] < buf[k - 1]) negFlow += mf;
          }
          if (negFlow === 0) return 100;
          return 100 - 100 / (1 + posFlow / negFlow);
        }
        case 'stdev': {
          const src = toNum(getArg(args, 0, ['source'], localScope));
          const len = toNum(getArg(args, 1, ['length'], localScope));
          const buf = pushBuf(st, 0, barIdx, src);
          return calcStdev(buf, barIdx, len);
        }
        case 'dev': {
          const src = toNum(getArg(args, 0, ['source'], localScope));
          const len = toNum(getArg(args, 1, ['length'], localScope));
          const buf = pushBuf(st, 0, barIdx, src);
          return calcDev(buf, barIdx, len);
        }
        case 'variance': {
          const src = toNum(getArg(args, 0, ['source'], localScope));
          const len = toNum(getArg(args, 1, ['length'], localScope));
          const buf = pushBuf(st, 0, barIdx, src);
          const sd = calcStdev(buf, barIdx, len);
          return sd * sd;
        }
        case 'mom': {
          const src = toNum(getArg(args, 0, ['source'], localScope));
          const len = Math.max(1, Math.round(toNum(getArg(args, 1, ['length'], localScope) ?? 10)));
          const buf = pushBuf(st, 0, barIdx, src);
          return barIdx >= len ? src - buf[barIdx - len] : NaN;
        }
        case 'roc': {
          const src = toNum(getArg(args, 0, ['source'], localScope));
          const len = Math.max(1, Math.round(toNum(getArg(args, 1, ['length'], localScope) ?? 9)));
          const buf = pushBuf(st, 0, barIdx, src);
          if (barIdx < len || !buf[barIdx - len]) return NaN;
          return ((src - buf[barIdx - len]) / buf[barIdx - len]) * 100;
        }
        case 'change': {
          const src = toNum(getArg(args, 0, ['source'], localScope));
          const len = Math.max(1, Math.round(toNum(getArg(args, 1, ['length'], localScope) ?? 1)));
          const buf = pushBuf(st, 0, barIdx, src);
          return barIdx >= len ? src - buf[barIdx - len] : NaN;
        }
        case 'highest': {
          if (args.length === 1) {
            const len = toNum(getArg(args, 0, ['length'], localScope));
            return calcHighest(highArr, barIdx, len);
          }
          const src = toNum(getArg(args, 0, ['source'], localScope));
          const len = toNum(getArg(args, 1, ['length'], localScope));
          const buf = pushBuf(st, 0, barIdx, src);
          return calcHighest(buf, barIdx, len);
        }
        case 'lowest': {
          if (args.length === 1) {
            const len = toNum(getArg(args, 0, ['length'], localScope));
            return calcLowest(lowArr, barIdx, len);
          }
          const src = toNum(getArg(args, 0, ['source'], localScope));
          const len = toNum(getArg(args, 1, ['length'], localScope));
          const buf = pushBuf(st, 0, barIdx, src);
          return calcLowest(buf, barIdx, len);
        }
        case 'pivothigh': {
          const hasSrc = args.length >= 3;
          const src = hasSrc ? toNum(getArg(args, 0, ['source'], localScope)) : highArr[barIdx];
          const left = Math.max(1, Math.round(toNum(getArg(args, hasSrc ? 1 : 0, ['leftbars'], localScope))));
          const right = Math.max(1, Math.round(toNum(getArg(args, hasSrc ? 2 : 1, ['rightbars'], localScope))));
          const buf = pushBuf(st, 0, barIdx, src);
          const pivotIdx = barIdx - right;
          if (pivotIdx < left) return NaN;
          const pv = buf[pivotIdx];
          if (!Number.isFinite(pv)) return NaN;
          for (let k = pivotIdx - left; k <= barIdx; k++) {
            if (k !== pivotIdx && buf[k] >= pv) return NaN;
          }
          return pv;
        }
        case 'pivotlow': {
          const hasSrc = args.length >= 3;
          const src = hasSrc ? toNum(getArg(args, 0, ['source'], localScope)) : lowArr[barIdx];
          const left = Math.max(1, Math.round(toNum(getArg(args, hasSrc ? 1 : 0, ['leftbars'], localScope))));
          const right = Math.max(1, Math.round(toNum(getArg(args, hasSrc ? 2 : 1, ['rightbars'], localScope))));
          const buf = pushBuf(st, 0, barIdx, src);
          const pivotIdx = barIdx - right;
          if (pivotIdx < left) return NaN;
          const pv = buf[pivotIdx];
          if (!Number.isFinite(pv)) return NaN;
          for (let k = pivotIdx - left; k <= barIdx; k++) {
            if (k !== pivotIdx && buf[k] <= pv) return NaN;
          }
          return pv;
        }
        case 'crossover': {
          const a = toNum(getArg(args, 0, ['source1'], localScope));
          const b = toNum(getArg(args, 1, ['source2'], localScope));
          const bufA = pushBuf(st, 0, barIdx, a);
          const bufB = pushBuf(st, 1, barIdx, b);
          if (barIdx === 0) return false;
          return bufA[barIdx] > bufB[barIdx] && bufA[barIdx - 1] <= bufB[barIdx - 1];
        }
        case 'crossunder': {
          const a = toNum(getArg(args, 0, ['source1'], localScope));
          const b = toNum(getArg(args, 1, ['source2'], localScope));
          const bufA = pushBuf(st, 0, barIdx, a);
          const bufB = pushBuf(st, 1, barIdx, b);
          if (barIdx === 0) return false;
          return bufA[barIdx] < bufB[barIdx] && bufA[barIdx - 1] >= bufB[barIdx - 1];
        }
        case 'cross': {
          const a = toNum(getArg(args, 0, ['source1'], localScope));
          const b = toNum(getArg(args, 1, ['source2'], localScope));
          const bufA = pushBuf(st, 0, barIdx, a);
          const bufB = pushBuf(st, 1, barIdx, b);
          if (barIdx === 0) return false;
          return (
            (bufA[barIdx] > bufB[barIdx] && bufA[barIdx - 1] <= bufB[barIdx - 1]) ||
            (bufA[barIdx] < bufB[barIdx] && bufA[barIdx - 1] >= bufB[barIdx - 1])
          );
        }
        case 'rising': {
          const src = toNum(getArg(args, 0, ['source'], localScope));
          const len = Math.max(1, Math.round(toNum(getArg(args, 1, ['length'], localScope) ?? 1)));
          const buf = pushBuf(st, 0, barIdx, src);
          if (barIdx < len) return false;
          for (let k = barIdx - len + 1; k <= barIdx; k++) {
            if (!(buf[k] > buf[k - 1])) return false;
          }
          return true;
        }
        case 'falling': {
          const src = toNum(getArg(args, 0, ['source'], localScope));
          const len = Math.max(1, Math.round(toNum(getArg(args, 1, ['length'], localScope) ?? 1)));
          const buf = pushBuf(st, 0, barIdx, src);
          if (barIdx < len) return false;
          for (let k = barIdx - len + 1; k <= barIdx; k++) {
            if (!(buf[k] < buf[k - 1])) return false;
          }
          return true;
        }
        case 'cum': {
          const src = toNum(getArg(args, 0, ['source'], localScope));
          if (!st.outBuffer.length) st.outBuffer = new Array<number>(N).fill(0);
          const prev = barIdx > 0 ? st.outBuffer[barIdx - 1] : 0;
          st.outBuffer[barIdx] = prev + (Number.isFinite(src) ? src : 0);
          return st.outBuffer[barIdx];
        }
        case 'barssince': {
          const cond = toBool(getArg(args, 0, ['condition'], localScope));
          if (cond) st.counter = 0;
          else if (st.counter !== undefined) st.counter += 1;
          return st.counter !== undefined ? st.counter : NaN;
        }
        case 'valuewhen': {
          const cond = toBool(getArg(args, 0, ['condition'], localScope));
          const src = getArg(args, 1, ['source'], localScope);
          const occ = Math.max(0, Math.round(toNum(getArg(args, 2, ['occurrence'], localScope) ?? 0)));
          if (!st.aux1) st.aux1 = [];
          if (cond) st.aux1.unshift(src);
          return occ < st.aux1.length ? st.aux1[occ] : NaN;
        }
        case 'dmi': {
          const diLen = toNum(getArg(args, 0, ['diLength'], localScope) ?? 14);
          const adxSmooth = toNum(getArg(args, 1, ['adxSmoothing'], localScope) ?? 14);
          if (!st.aux1) st.aux1 = new Array<number>(N).fill(NaN); // plusDM
          if (!st.aux2) st.aux2 = new Array<number>(N).fill(NaN); // minusDM
          if (!st.aux3) st.aux3 = new Array<number>(N).fill(NaN); // rmaPlus
          if (!st.aux4) st.aux4 = new Array<number>(N).fill(NaN); // rmaMinus
          if (!st.aux5) st.aux5 = new Array<number>(N).fill(NaN); // dx
          if (!st.outBuffer.length) st.outBuffer = new Array<number>(N).fill(NaN);
          const trSt = getCallState(`${expr.callId}_dmi_tr`);
          if (!trSt.outBuffer.length) trSt.outBuffer = new Array<number>(N).fill(NaN);

          const up = barIdx > 0 ? highArr[barIdx] - highArr[barIdx - 1] : 0;
          const dn = barIdx > 0 ? lowArr[barIdx - 1] - lowArr[barIdx] : 0;
          st.aux1[barIdx] = up > dn && up > 0 ? up : 0;
          st.aux2[barIdx] = dn > up && dn > 0 ? dn : 0;
          const trRma = calcRMA(trSt.outBuffer, trArr, barIdx, diLen);
          const pRma = calcRMA(st.aux3, st.aux1, barIdx, diLen);
          const mRma = calcRMA(st.aux4, st.aux2, barIdx, diLen);
          const diPlus = trRma > 0 ? (100 * pRma) / trRma : 0;
          const diMinus = trRma > 0 ? (100 * mRma) / trRma : 0;
          const sum = diPlus + diMinus;
          st.aux5[barIdx] = sum > 0 ? (100 * Math.abs(diPlus - diMinus)) / sum : 0;
          const adx = calcRMA(st.outBuffer, st.aux5, barIdx, adxSmooth);
          return [diPlus, diMinus, adx];
        }
        case 'linreg': {
          const src = toNum(getArg(args, 0, ['source'], localScope));
          const len = Math.max(2, Math.round(toNum(getArg(args, 1, ['length'], localScope) ?? 14)));
          const offset = Math.round(toNum(getArg(args, 2, ['offset'], localScope) ?? 0));
          const buf = pushBuf(st, 0, barIdx, src);
          if (barIdx < len - 1) return NaN;
          let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
          for (let k = 0; k < len; k++) {
            const x = k;
            const y = buf[barIdx - len + 1 + k];
            sumX += x;
            sumY += y;
            sumXY += x * y;
            sumX2 += x * x;
          }
          const denom = len * sumX2 - sumX * sumX;
          if (denom === 0) return NaN;
          const slope = (len * sumXY - sumX * sumY) / denom;
          const intercept = (sumY - slope * sumX) / len;
          return intercept + slope * (len - 1 - offset);
        }
        case 'sar': {
          const start = toNum(getArg(args, 0, ['start'], localScope) ?? 0.02);
          const inc = toNum(getArg(args, 1, ['inc'], localScope) ?? 0.02);
          const max = toNum(getArg(args, 2, ['max'], localScope) ?? 0.2);
          if (!st.lastVal) {
            st.lastVal = { sar: lowArr[0], ep: highArr[0], af: start, bull: true };
          }
          if (barIdx === 0) return st.lastVal.sar;
          let { sar, ep, af, bull } = st.lastVal;
          sar = sar + af * (ep - sar);
          if (bull) {
            if (lowArr[barIdx] < sar) {
              bull = false;
              sar = ep;
              ep = lowArr[barIdx];
              af = start;
            } else {
              if (highArr[barIdx] > ep) {
                ep = highArr[barIdx];
                af = Math.min(max, af + inc);
              }
            }
          } else {
            if (highArr[barIdx] > sar) {
              bull = true;
              sar = ep;
              ep = highArr[barIdx];
              af = start;
            } else {
              if (lowArr[barIdx] < ep) {
                ep = lowArr[barIdx];
                af = Math.min(max, af + inc);
              }
            }
          }
          st.lastVal = { sar, ep, af, bull };
          return sar;
        }
        default:
          return NaN;
      }
    }

    // 13. User-defined functions
    const ufn = userFuncs.get(fnPath);
    if (ufn) {
      const fnScope = new Map<string, any>();
      ufn.params.forEach((p, idx) => {
        const val = getArg(args, idx, [p.name], localScope);
        fnScope.set(
          p.name,
          val !== undefined ? val : p.defaultVal ? evalExpr(p.defaultVal, barIdx, localScope) : NaN
        );
      });
      let ret: any = NaN;
      for (const s of ufn.body) {
        ret = execStmt(s, fnScope);
      }
      return ret;
    }

    return NaN;
  }

  function execStmt(stmt: Stmt, localScope?: Map<string, any>): any {
    switch (stmt.kind) {
      case 'func': {
        if (currentBar === 0) userFuncs.set(stmt.name, stmt);
        return null;
      }
      case 'expr': {
        return evalExpr(stmt.expr, currentBar, localScope);
      }
      case 'assign': {
        // Carry forward `var` variables after bar 0
        if (stmt.isVar && currentBar > 0 && !stmt.isReassign) {
          for (const t of stmt.targets) {
            const hist = varHistory.get(t);
            if (hist) hist[currentBar] = hist[currentBar - 1];
          }
          return null;
        }
        const prevAssign = currentAssignVar;
        currentAssignVar = stmt.targets[0] || '';
        const val = evalExpr(stmt.value, currentBar, localScope);
        currentAssignVar = prevAssign;

        if (stmt.targets.length > 1 && Array.isArray(val)) {
          stmt.targets.forEach((t, idx) => {
            if (t !== '_') setVar(t, val[idx], stmt.isVar);
          });
          return val;
        }

        const name = stmt.targets[0];
        let finalVal = val;
        if (['+=', '-=', '*=', '/='].includes(stmt.op)) {
          const prev = getVarAt(name, currentBar, localScope);
          const a = toNum(prev);
          const b = toNum(val);
          finalVal =
            stmt.op === '+='
              ? a + b
              : stmt.op === '-='
              ? a - b
              : stmt.op === '*='
              ? a * b
              : b !== 0
              ? a / b
              : NaN;
        }
        if (localScope && !varHistory.has(name)) {
          localScope.set(name, finalVal);
        } else {
          setVar(name, finalVal, stmt.isVar);
        }
        return finalVal;
      }
      case 'if': {
        for (const br of stmt.branches) {
          if (br.test === null || toBool(evalExpr(br.test, currentBar, localScope))) {
            let last: any = null;
            for (const s of br.body) last = execStmt(s, localScope);
            return last;
          }
        }
        return null;
      }
      case 'for': {
        const from = Math.round(toNum(evalExpr(stmt.from, currentBar, localScope)));
        const to = Math.round(toNum(evalExpr(stmt.to, currentBar, localScope)));
        const step = stmt.step ? Math.round(toNum(evalExpr(stmt.step, currentBar, localScope))) : from <= to ? 1 : -1;
        if (!Number.isFinite(from) || !Number.isFinite(to) || step === 0) return null;
        let guard = 0;
        let last: any = null;
        for (let k = from; step > 0 ? k <= to : k >= to; k += step) {
          if (++guard > 500) break;
          setVar(stmt.varName, k, false);
          for (const s of stmt.body) last = execStmt(s, localScope);
        }
        return last;
      }
    }
  }

  // ==================== MAIN BAR-BY-BAR LOOP ====================
  const deadlineMs = performance.now() + 1500;
  try {
    for (let i = 0; i < N; i++) {
      if ((i & 31) === 0 && performance.now() > deadlineMs) {
        throw new Error('Превышен лимит времени выполнения Pine-скрипта (1.5 сек)');
      }
      currentBar = i;

      // Propagate `var` state from previous bar before executing body
      if (i > 0) {
        for (const vn of varPersistent) {
          const h = varHistory.get(vn);
          if (h) h[i] = h[i - 1];
        }
      }

      // Check intrabar SL / TP exits for open strategy positions
      if (meta.scriptType === 'strategy' && posSide && posQty > 0) {
        if (posSide === 'long') {
          if (exitStopPrice !== null && lowArr[i] <= exitStopPrice) {
            closePositionAt(i, exitStopPrice, 'Stop Loss');
          } else if (exitLimitPrice !== null && highArr[i] >= exitLimitPrice) {
            closePositionAt(i, exitLimitPrice, 'Take Profit');
          }
        } else {
          if (exitStopPrice !== null && highArr[i] >= exitStopPrice) {
            closePositionAt(i, exitStopPrice, 'Stop Loss');
          } else if (exitLimitPrice !== null && lowArr[i] <= exitLimitPrice) {
            closePositionAt(i, exitLimitPrice, 'Take Profit');
          }
        }
      }

      for (const stmt of ast) {
        execStmt(stmt);
      }

      if (meta.scriptType === 'strategy') {
        const curEq = cash + calcUnrealized(closeArr[i]);
        if (curEq > peakEquity) peakEquity = curEq;
        const dd = peakEquity - curEq;
        const ddPct = peakEquity > 0 ? (dd / peakEquity) * 100 : 0;
        if (dd > maxDrawdown) maxDrawdown = dd;
        if (ddPct > maxDrawdownPct) maxDrawdownPct = ddPct;
        equityCurve.push({ time: candles[i].time, equity: curEq, drawdownPct: ddPct });
      }
    }
  } catch (err) {
    return {
      ok: false,
      error: `Ошибка выполнения: ${(err as Error).message}`,
      errorLine: 1,
      scriptType: meta.scriptType,
      title,
      shorttitle,
      overlay,
      version: validationRes.version,
      inputs: Array.from(inputsMap.values()),
      plots: [],
      hlines: [],
      fills: [],
      markers: [],
      bgColors: [],
      barColors: [],
      logs: [...logs, (err as Error).message],
      validation: validationRes.issues,
      execTimeMs: performance.now() - t0,
    };
  }

  // ==================== BUILD REAL BACKTEST METRICS ====================
  let backtest: BacktestMetrics | undefined;
  if (meta.scriptType === 'strategy') {
    const finalEquity = cash + calcUnrealized(closeArr[N - 1]);
    const netProfit = finalEquity - initialCapital;
    const netProfitPct = initialCapital > 0 ? (netProfit / initialCapital) * 100 : 0;
    const wins = trades.filter((t) => t.pnl > 0);
    const losses = trades.filter((t) => t.pnl <= 0);
    const grossProfit = wins.reduce((s, t) => s + t.pnl, 0);
    const grossLoss = Math.abs(losses.reduce((s, t) => s + t.pnl, 0));
    const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? 99 : 0;
    const winRatePct = trades.length > 0 ? (wins.length / trades.length) * 100 : 0;
    const avgTrade = trades.length > 0 ? trades.reduce((s, t) => s + t.pnl, 0) / trades.length : 0;
    const avgWin = wins.length > 0 ? grossProfit / wins.length : 0;
    const avgLoss = losses.length > 0 ? grossLoss / losses.length : 0;
    const payoffRatio = avgLoss > 0 ? avgWin / avgLoss : avgWin > 0 ? 99 : 0;

    // Sharpe ratio from trade returns
    let sharpeRatio = 0;
    if (trades.length >= 2) {
      const rets = trades.map((t) => t.pnlPct);
      const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
      const variance = rets.reduce((s, r) => s + (r - mean) ** 2, 0) / rets.length;
      const sd = Math.sqrt(variance);
      sharpeRatio = sd > 0 ? (mean / sd) * Math.sqrt(Math.min(252, trades.length)) : 0;
    }

    const buyAndHoldPct =
      closeArr[0] > 0 ? ((closeArr[N - 1] - closeArr[0]) / closeArr[0]) * 100 : 0;

    backtest = {
      initialCapital,
      finalEquity,
      netProfit,
      netProfitPct,
      grossProfit,
      grossLoss,
      profitFactor,
      totalTrades: trades.length,
      winningTrades: wins.length,
      losingTrades: losses.length,
      winRatePct,
      maxDrawdown,
      maxDrawdownPct,
      avgTrade,
      avgWin,
      avgLoss,
      payoffRatio,
      sharpeRatio,
      buyAndHoldPct,
      equityCurve,
      trades: trades.slice().reverse(),
    };
  }

  return {
    ok: true,
    scriptType: meta.scriptType,
    title,
    shorttitle,
    overlay,
    version: validationRes.version,
    inputs: Array.from(inputsMap.values()),
    plots: Array.from(plotsMap.values()),
    hlines: Array.from(hlinesMap.values()),
    fills: Array.from(fillsMap.values()),
    markers,
    bgColors,
    barColors,
    backtest,
    logs,
    validation: validationRes.issues,
    execTimeMs: performance.now() - t0,
  };
}
