import React, { useState } from 'react';
import {
  Wallet,
  LineChart,
  RotateCcw,
  TrendingUp,
  TrendingDown,
  X,
  Search,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SymbolLogo } from '../components/SymbolLogo';
import { formatPrice, formatPercent, getShortTicker } from '../utils/format';

const QUICK_SYMBOLS = [
  'BINANCE:BTCUSDT',
  'BINANCE:ETHUSDT',
  'FX:EURUSD',
  'FX:USDJPY',
  'FX:GBPUSD',
  'OANDA:XAUUSD',
  'RUS:SBER',
  'NASDAQ:NVDA',
];

export const BrokersPage: React.FC = () => {
  const {
    quotes,
    getPrice,
    openChart,
    paperBalance,
    paperPositions,
    paperOrders,
    placePaperOrder,
    closePaperPosition,
    cancelPaperOrder,
    resetPaperAccount,
  } = useApp();

  const [symbol, setSymbol] = useState('BINANCE:BTCUSDT');
  const [customTicker, setCustomTicker] = useState('');
  const [orderType, setOrderType] = useState<'market' | 'limit' | 'stop'>('market');
  const [qty, setQty] = useState('1');
  const [limitPrice, setLimitPrice] = useState('');
  const [sl, setSl] = useState('');
  const [tp, setTp] = useState('');
  const [tableTab, setTableTab] = useState<'positions' | 'orders'>('positions');

  const curPrice = getPrice(symbol);
  const curQuote = quotes[symbol];

  const unrealizedPnl = paperPositions.reduce((sum, p) => {
    const now = getPrice(p.symbol);
    const diff = p.side === 'buy' ? now - p.entryPrice : p.entryPrice - now;
    return sum + diff * p.qty;
  }, 0);
  const equity = paperBalance + unrealizedPnl;
  const orderValue = (Number(qty) || 0) * (orderType === 'market' ? curPrice : Number(limitPrice) || curPrice);

  const handlePlaceOrder = (side: 'buy' | 'sell') => {
    const q = Number(qty);
    if (!q || q <= 0) return;
    placePaperOrder({
      symbol,
      side,
      orderType,
      qty: q,
      limitPrice: limitPrice ? Number(limitPrice) : curPrice,
      stopLoss: sl ? Number(sl) : undefined,
      takeProfit: tp ? Number(tp) : undefined,
    });
  };

  return (
    <div className="max-w-[1360px] mx-auto px-3 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Header Banner — Pure Demo Trading Account (zero external brokers) */}
      <div className="rounded-2xl bg-gradient-to-br from-[#131722] via-[#1a2235] to-[#131722] text-white p-5 sm:p-7 border border-[#2a2e39] shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#089981]/20 text-[#26a69a] text-xs font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" /> Встроенный Демо-счёт · Без риска и комиссий
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold">Торговля на демо-счёте</h1>
            <p className="text-xs sm:text-sm text-[#9598a1] max-w-2xl">
              Открывайте сделки Long и Short по любым рыночным парам с реальными котировками, выставляйте Stop Loss и Take Profit и проверяйте свои торговые идеи без сторонних брокеров.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => openChart(symbol)}
              className="h-10 px-4 rounded-xl bg-[#2962ff] hover:bg-[#1e53e5] text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5"
            >
              <LineChart className="w-4 h-4" /> Открыть {getShortTicker(symbol)} на графике
            </button>
          </div>
        </div>

        {/* Account Balance Metrics */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-6 pt-5 border-t border-white/10">
          <div className="p-3 rounded-xl bg-white/5">
            <div className="text-[11px] text-[#9598a1]">Баланс демо-счёта</div>
            <div className="text-lg sm:text-xl font-bold tabular-nums mt-0.5">
              ${paperBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-white/5">
            <div className="text-[11px] text-[#9598a1]">Средства (Equity)</div>
            <div className="text-lg sm:text-xl font-bold tabular-nums mt-0.5">
              ${equity.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-white/5">
            <div className="text-[11px] text-[#9598a1]">Открытый PnL</div>
            <div
              className={`text-lg sm:text-xl font-bold tabular-nums mt-0.5 ${
                unrealizedPnl >= 0 ? 'text-[#089981]' : 'text-[#f23645]'
              }`}
            >
              {unrealizedPnl >= 0 ? '+' : ''}${unrealizedPnl.toFixed(2)}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-white/5 flex flex-col justify-between">
            <div className="text-[11px] text-[#9598a1]">Сброс / Стартовый депозит</div>
            <div className="flex flex-wrap gap-1 mt-1.5">
              {[10000, 50000, 100000, 500000].map((amt) => (
                <button
                  key={amt}
                  onClick={() => resetPaperAccount(amt)}
                  className="px-2 py-0.5 rounded bg-white/10 hover:bg-[#2962ff] text-[10px] font-semibold transition-colors"
                  title={`Установить демо-баланс $${amt.toLocaleString('en-US')}`}
                >
                  ${amt / 1000}K
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Main Trading Workspace: Order Ticket (Left) + Positions & Orders (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Order Ticket */}
        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold flex items-center gap-2">
              <Wallet className="w-4 h-4 text-[#2962ff]" /> Новая демо-сделка
            </h2>
            <button
              onClick={() => resetPaperAccount(100000)}
              className="text-xs text-[#787b86] hover:text-[#2962ff] flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Сбросить счёт
            </button>
          </div>

          {/* Quick Popular Pairs */}
          <div className="flex flex-wrap gap-1.5">
            {QUICK_SYMBOLS.map((sym) => (
              <button
                key={sym}
                type="button"
                onClick={() => setSymbol(sym)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                  symbol === sym
                    ? 'bg-[#2962ff] text-white'
                    : 'bg-[#f0f3fa] dark:bg-[#131722] text-[#6a6d78] dark:text-[#b2b5be] hover:text-[#131722] dark:hover:text-white'
                }`}
              >
                {getShortTicker(sym)}
              </button>
            ))}
          </div>

          {/* Custom Pair Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (customTicker.trim()) {
                setSymbol(customTicker.trim().toUpperCase());
                setCustomTicker('');
              }
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#787b86] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={customTicker}
                onChange={(e) => setCustomTicker(e.target.value)}
                placeholder="Любой тикер (например FX:GBPJPY, BINANCE:SOLUSDT)"
                className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] text-xs outline-none focus:border-[#2962ff]"
              />
            </div>
            <button
              type="submit"
              className="px-3 h-9 rounded-lg bg-[#f0f3fa] dark:bg-[#2a2e39] text-xs font-semibold hover:bg-[#2962ff] hover:text-white transition-colors"
            >
              Выбрать
            </button>
          </form>

          {/* Active Instrument Price Card */}
          <div className="p-3 rounded-xl bg-[#f8f9fd] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <SymbolLogo
                fullSymbol={symbol}
                logoid={curQuote?.logoid}
                baseLogoid={curQuote?.baseLogoid}
                currencyLogoid={curQuote?.currencyLogoid}
                size={32}
              />
              <div className="min-w-0">
                <div className="text-sm font-bold truncate">{symbol}</div>
                <div className="text-[11px] text-[#787b86] truncate">
                  {curQuote?.description || getShortTicker(symbol)}
                </div>
              </div>
            </div>
            <div className="text-right tabular-nums">
              <div className="text-base font-bold">{formatPrice(curPrice)}</div>
              {curQuote?.change !== null && curQuote?.change !== undefined && (
                <div
                  className={`text-xs font-semibold ${
                    curQuote.change >= 0 ? 'text-[#089981]' : 'text-[#f23645]'
                  }`}
                >
                  {formatPercent(curQuote.change)}
                </div>
              )}
            </div>
          </div>

          {/* Order Type */}
          <div className="grid grid-cols-3 gap-1.5 text-xs">
            {(['market', 'limit', 'stop'] as const).map((ot) => (
              <button
                key={ot}
                type="button"
                onClick={() => setOrderType(ot)}
                className={`h-9 rounded-lg font-semibold transition-colors ${
                  orderType === ot
                    ? 'bg-[#2962ff] text-white'
                    : 'bg-[#f0f3fa] dark:bg-[#131722] text-[#787b86]'
                }`}
              >
                {ot === 'market' ? 'Рыночный' : ot === 'limit' ? 'Лимитный' : 'Стоп'}
              </button>
            ))}
          </div>

          {/* Qty + Price */}
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="text-[#787b86] block mb-1">Количество (лоты / шт.)</label>
              <input
                type="number"
                step="any"
                min="0"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] tabular-nums font-semibold outline-none focus:border-[#2962ff]"
              />
            </div>
            {orderType !== 'market' ? (
              <div>
                <label className="text-[#787b86] block mb-1">Цена исполнения</label>
                <input
                  type="number"
                  step="any"
                  value={limitPrice}
                  onChange={(e) => setLimitPrice(e.target.value)}
                  placeholder={formatPrice(curPrice)}
                  className="w-full h-10 px-3 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] tabular-nums outline-none focus:border-[#2962ff]"
                />
              </div>
            ) : (
              <div>
                <label className="text-[#787b86] block mb-1">Объём позиции</label>
                <div className="h-10 px-3 rounded-lg bg-[#f8f9fd] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] flex items-center font-bold tabular-nums">
                  ${orderValue.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                </div>
              </div>
            )}
          </div>

          {/* SL / TP */}
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="text-[#787b86] block mb-1">Stop Loss (необяз.)</label>
              <input
                type="number"
                step="any"
                value={sl}
                onChange={(e) => setSl(e.target.value)}
                placeholder="Цена стопа"
                className="w-full h-9 px-3 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] tabular-nums outline-none focus:border-[#f23645]"
              />
            </div>
            <div>
              <label className="text-[#787b86] block mb-1">Take Profit (необяз.)</label>
              <input
                type="number"
                step="any"
                value={tp}
                onChange={(e) => setTp(e.target.value)}
                placeholder="Цена тейка"
                className="w-full h-9 px-3 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] tabular-nums outline-none focus:border-[#089981]"
              />
            </div>
          </div>

          {/* Buy / Sell Buttons */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={() => handlePlaceOrder('buy')}
              className="h-11 rounded-xl bg-[#089981] hover:bg-[#067a67] text-white font-bold text-sm flex items-center justify-center gap-1.5 shadow-sm"
            >
              <TrendingUp className="w-4 h-4" /> Купить (Long)
            </button>
            <button
              type="button"
              onClick={() => handlePlaceOrder('sell')}
              className="h-11 rounded-xl bg-[#f23645] hover:bg-[#d62839] text-white font-bold text-sm flex items-center justify-center gap-1.5 shadow-sm"
            >
              <TrendingDown className="w-4 h-4" /> Продать (Short)
            </button>
          </div>

          <div className="text-[11px] text-[#787b86] flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#089981] shrink-0" />
            Все открытые сделки синхронизированы с Торговой панелью на Суперграфиках.
          </div>
        </div>

        {/* Open Positions & Orders History */}
        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] flex flex-col overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#e0e3eb] dark:border-[#2a2e39] flex items-center justify-between gap-2">
            <div className="flex items-center gap-4 text-sm">
              <button
                onClick={() => setTableTab('positions')}
                className={`font-bold pb-1 border-b-2 transition-colors ${
                  tableTab === 'positions'
                    ? 'border-[#2962ff] text-[#2962ff]'
                    : 'border-transparent text-[#787b86]'
                }`}
              >
                Открытые позиции ({paperPositions.length})
              </button>
              <button
                onClick={() => setTableTab('orders')}
                className={`font-bold pb-1 border-b-2 transition-colors ${
                  tableTab === 'orders'
                    ? 'border-[#2962ff] text-[#2962ff]'
                    : 'border-transparent text-[#787b86]'
                }`}
              >
                История заявок ({paperOrders.length})
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-x-auto">
            {tableTab === 'positions' ? (
              <table className="w-full min-w-[560px] text-xs tabular-nums">
                <thead className="bg-[#f8f9fd] dark:bg-[#181c27] text-[#787b86] border-b border-[#e0e3eb] dark:border-[#2a2e39]">
                  <tr>
                    <th className="py-2.5 px-4 text-left">Инструмент</th>
                    <th className="py-2.5 px-2 text-left">Сторона</th>
                    <th className="py-2.5 px-2 text-right">Кол-во</th>
                    <th className="py-2.5 px-2 text-right">Вход</th>
                    <th className="py-2.5 px-2 text-right">Текущая</th>
                    <th className="py-2.5 px-2 text-right">PnL ($)</th>
                    <th className="py-2.5 px-4 text-right">Закрыть</th>
                  </tr>
                </thead>
                <tbody>
                  {paperPositions.map((p) => {
                    const now = getPrice(p.symbol);
                    const pnl = (p.side === 'buy' ? now - p.entryPrice : p.entryPrice - now) * p.qty;
                    return (
                      <tr
                        key={p.id}
                        className="border-b border-[#e0e3eb]/50 dark:border-[#2a2e39]/50 hover:bg-[#f8f9fd] dark:hover:bg-[#181c27]"
                      >
                        <td className="py-3 px-4 font-bold">
                          <button
                            onClick={() => openChart(p.symbol)}
                            className="hover:text-[#2962ff] hover:underline"
                          >
                            {p.symbol}
                          </button>
                        </td>
                        <td
                          className={`py-3 px-2 font-bold ${
                            p.side === 'buy' ? 'text-[#089981]' : 'text-[#f23645]'
                          }`}
                        >
                          {p.side === 'buy' ? 'LONG' : 'SHORT'}
                        </td>
                        <td className="py-3 px-2 text-right">{p.qty}</td>
                        <td className="py-3 px-2 text-right">{formatPrice(p.entryPrice)}</td>
                        <td className="py-3 px-2 text-right">{formatPrice(now)}</td>
                        <td
                          className={`py-3 px-2 text-right font-bold ${
                            pnl >= 0 ? 'text-[#089981]' : 'text-[#f23645]'
                          }`}
                        >
                          {pnl >= 0 ? '+' : ''}${pnl.toFixed(2)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => closePaperPosition(p.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#f23645]/12 text-[#f23645] hover:bg-[#f23645] hover:text-white font-semibold transition-colors"
                          >
                            <X className="w-3.5 h-3.5" /> Закрыть
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {paperPositions.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-[#787b86]">
                        Нет открытых позиций. Выберите пару слева и откройте свою первую демо-сделку!
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            ) : (
              <table className="w-full min-w-[540px] text-xs tabular-nums">
                <thead className="bg-[#f8f9fd] dark:bg-[#181c27] text-[#787b86] border-b border-[#e0e3eb] dark:border-[#2a2e39]">
                  <tr>
                    <th className="py-2.5 px-4 text-left">Инструмент</th>
                    <th className="py-2.5 px-2 text-left">Сторона / Тип</th>
                    <th className="py-2.5 px-2 text-right">Кол-во</th>
                    <th className="py-2.5 px-2 text-right">Цена</th>
                    <th className="py-2.5 px-2 text-left">Статус</th>
                    <th className="py-2.5 px-4 text-right">Время / Действие</th>
                  </tr>
                </thead>
                <tbody>
                  {paperOrders.map((o) => (
                    <tr
                      key={o.id}
                      className="border-b border-[#e0e3eb]/50 dark:border-[#2a2e39]/50"
                    >
                      <td className="py-2.5 px-4 font-bold">{o.symbol}</td>
                      <td className="py-2.5 px-2">
                        <span
                          className={`font-bold ${
                            o.side === 'buy' ? 'text-[#089981]' : 'text-[#f23645]'
                          }`}
                        >
                          {o.side === 'buy' ? 'BUY' : 'SELL'}
                        </span>{' '}
                        <span className="text-[#787b86]">({o.orderType})</span>
                      </td>
                      <td className="py-2.5 px-2 text-right">{o.qty}</td>
                      <td className="py-2.5 px-2 text-right">{formatPrice(o.price)}</td>
                      <td className="py-2.5 px-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            o.status === 'filled'
                              ? 'bg-[#089981]/15 text-[#089981]'
                              : o.status === 'working'
                              ? 'bg-[#2962ff]/15 text-[#2962ff]'
                              : 'bg-[#787b86]/15 text-[#787b86]'
                          }`}
                        >
                          {o.status === 'filled'
                            ? 'Исполнена'
                            : o.status === 'working'
                            ? 'Активна'
                            : 'Отменена'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right text-[#787b86]">
                        {o.status === 'working' ? (
                          <button
                            onClick={() => cancelPaperOrder(o.id)}
                            className="text-[#f23645] font-semibold hover:underline"
                          >
                            Отменить
                          </button>
                        ) : (
                          o.createdAt
                        )}
                      </td>
                    </tr>
                  ))}
                  {paperOrders.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-[#787b86]">
                        История заявок пуста.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
