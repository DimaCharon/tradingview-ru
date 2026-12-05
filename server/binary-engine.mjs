// Shared, deterministic paper-trading engine. Never connects to a broker.
export const TRAINER_ACCOUNT = { id: 'acc-user-ai-trainer', username: 'AI_Trainer', role: 'user', mode: 'paper-only' };
const number = (v, low, high, name) => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < low || v > high) throw new Error(`Invalid ${name}: ${low}..${high}`);
  return v;
};
const money = n => Math.round((n + Number.EPSILON) * 100) / 100;
export function createSession(candles, options = {}) {
  const balance = number(options.balance ?? 10000, 1, 1000000, 'balance');
  const payout = number(options.payout ?? 0.8, 0.01, 1, 'payout');
  const clean = [...new Map(candles.filter(c => ['time','open','high','low','close'].every(k => Number.isFinite(c[k])) && c.close > 0 && c.low > 0 && c.high >= Math.max(c.open, c.close) && c.low <= Math.min(c.open, c.close)).map(c => [c.time, c])).values()].sort((a,b) => a.time-b.time).slice(-600);
  if (clean.length < 80) throw new Error('Нужно минимум 80 закрытых свечей. Данные недоступны — попробуйте другой инструмент.');
  return { version: 1, symbol: options.symbol || 'BINANCE:BTCUSDT', interval: options.interval || '1', source: options.source || 'OHLCV', candles: clean, cursor: 59, balance, initialBalance: balance, payout, trades: [], createdAt: Date.now(), expiresAt: Date.now() + 86400000 };
}
export function observation(s) {
  const settled = s.trades.filter(t => t.status !== 'open');
  const wins = settled.filter(t => t.status === 'win').length;
  return { ...(s.practice ? {practice:s.practice,decisions:s.decisions || []} : {}), account: TRAINER_ACCOUNT, symbol: s.symbol, interval: s.interval, source: s.source, clock: s.candles[s.cursor].time, candles: s.candles.slice(Math.max(0, s.cursor-(s.practice?.windowBars || 100)+1), s.cursor+1), balance: s.balance, equity: money(s.balance + s.trades.filter(t=>t.status==='open').reduce((a,t)=>a+t.stake,0)), payout: s.payout, breakEvenWinRate: 1/(1+s.payout), remainingBars: s.candles.length-s.cursor-1, done: s.cursor >= s.candles.length-1, trades: s.trades, stats: { settled: settled.length, wins, losses: settled.filter(t=>t.status==='loss').length, ties: settled.filter(t=>t.status==='tie').length, winRate: settled.length ? wins/settled.length : 0, profit: money(s.balance + s.trades.filter(t=>t.status==='open').reduce((a,t)=>a+t.stake,0) - s.initialBalance) } };
}
export function stepSession(state, action = {}) {
  const s = structuredClone(state);
  if (s.cursor >= s.candles.length-1) throw new Error('Эпизод завершён. Создайте новый.');
  const kind = action.action || 'wait';
  if (!['call','put','wait'].includes(kind)) throw new Error('action: call | put | wait');
  if (kind !== 'wait') {
    if (s.trades.length >= 500) throw new Error('Trade limit reached');
    const stake = number(action.stake ?? 100, 1, s.balance, 'stake');
    const expiry = number(action.expiryBars ?? 1, 1, 60, 'expiryBars');
    if (!Number.isInteger(expiry) || s.cursor+expiry >= s.candles.length) throw new Error('Экспирация выходит за пределы эпизода');
    s.trades.push({ id: `trade-${s.cursor}-${s.trades.length+1}`, direction: kind, stake: money(stake), entry: s.candles[s.cursor].close, entryTime: s.candles[s.cursor].time, expiryIndex: s.cursor+expiry, status: 'open', profit: 0 });
    s.balance = money(s.balance - money(stake));
  }
  const advance = number(action.advanceBars ?? 1, 1, 60, 'advanceBars');
  if (!Number.isInteger(advance)) throw new Error('advanceBars must be an integer');
  const end = Math.min(s.candles.length-1, s.cursor+advance);
  while (s.cursor < end) {
    s.cursor++;
    for (const t of s.trades.filter(t => t.status === 'open' && t.expiryIndex <= s.cursor)) {
      t.exit = s.candles[t.expiryIndex].close;
      t.exitTime = s.candles[t.expiryIndex].time;
      const diff = (t.exit-t.entry) * (t.direction==='call'?1:-1);
      t.status = diff === 0 ? 'tie' : diff > 0 ? 'win' : 'loss';
      t.profit = diff === 0 ? 0 : diff > 0 ? money(t.stake*s.payout) : -t.stake;
      s.balance = money(s.balance + (diff === 0 ? t.stake : diff > 0 ? t.stake+t.profit : 0));
    }
  }
  return s;
}
