import React, { useState, useEffect } from 'react';
import { LineChart, Plus, Search, Loader2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { TradingViewWidget } from '../components/TradingViewWidget';
import { SymbolLogo } from '../components/SymbolLogo';
import { QuoteData } from '../types/market';
import { formatPrice, formatPercent, formatCompact, getTechRating } from '../utils/format';

type MarketTab = 'overview' | 'russia' | 'america' | 'crypto' | 'forex' | 'futures';

export const MarketsPage: React.FC = () => {
  const { theme, searchParams, openChart, openSymbolPage, addSymbolToWatchlist } = useApp();
  const initialTab = (searchParams.get('tab') as MarketTab) || 'overview';
  const [tab, setTab] = useState<MarketTab>(initialTab);
  const [sort, setSort] = useState<'volume' | 'gainers' | 'losers' | 'volatile' | 'cap'>('volume');
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState<QuoteData[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const paramTab = searchParams.get('tab') as MarketTab | null;
    if (paramTab) setTab(paramTab);
  }, [searchParams]);

  useEffect(() => {
    if (tab === 'overview' || tab === 'futures') return;
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          market: tab,
          sort,
          limit: '45',
        });
        if (search.trim()) params.set('search', search.trim());
        const r = await fetch(`/api/scanner?${params.toString()}`);
        const d = await r.json();
        if (!cancelled) setRows(d.rows || []);
      } catch {
        if (!cancelled) setRows([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    const t = setTimeout(load, 150);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [tab, sort, search]);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-[28px] sm:text-[32px] font-bold">Рынки мира</h1>
          <p className="text-[14px] text-[#6a6d78] dark:text-[#787b86]">
            Живые котировки, лидеры роста/падения и технический рейтинг TradingView в реальном времени.
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto tv-hide-scrollbar border-b border-[#e0e3eb] dark:border-[#2a2e39] pb-3">
        {(
          [
            { id: 'overview', label: 'Глобальный обзор' },
            { id: 'russia', label: 'Акции России (МосБиржа)' },
            { id: 'america', label: 'Акции США' },
            { id: 'crypto', label: 'Криптовалюты' },
            { id: 'forex', label: 'Форекс' },
            { id: 'futures', label: 'Фьючерсы и сырьё' },
          ] as { id: MarketTab; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-full text-[13px] font-semibold whitespace-nowrap transition-colors ${
              tab === t.id
                ? 'bg-[#131722] text-white dark:bg-white dark:text-[#131722]'
                : 'bg-[#f0f3fa] dark:bg-[#1e222d] hover:bg-[#e3e7f1] dark:hover:bg-[#2a2e39]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* OVERVIEW TAB */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 h-[560px] rounded-2xl border border-[#e0e3eb] dark:border-[#2a2e39] overflow-hidden bg-white dark:bg-[#131722]">
              <TradingViewWidget
                widget="market-overview"
                height={560}
                config={{
                  colorTheme: theme,
                  dateRange: '12M',
                  showChart: true,
                  locale: 'ru',
                  width: '100%',
                  height: 560,
                  isTransparent: true,
                  showSymbolLogo: true,
                  tabs: [
                    {
                      title: 'Индексы',
                      symbols: [
                        { s: 'FOREXCOM:SPXUSD', d: 'S&P 500' },
                        { s: 'FOREXCOM:NSXUSD', d: 'Nasdaq 100' },
                        { s: 'FOREXCOM:DJI', d: 'Dow 30' },
                        { s: 'FOREXCOM:JP225', d: 'Nikkei 225' },
                        { s: 'FOREXCOM:UKXGBP', d: 'FTSE 100' },
                        { s: 'INDEX:DEU40', d: 'DAX 40' },
                      ],
                    },
                    {
                      title: 'Акции США',
                      symbols: [
                        { s: 'NASDAQ:NVDA', d: 'NVIDIA' },
                        { s: 'NASDAQ:AAPL', d: 'Apple' },
                        { s: 'NASDAQ:MSFT', d: 'Microsoft' },
                        { s: 'NASDAQ:TSLA', d: 'Tesla' },
                        { s: 'NASDAQ:AMZN', d: 'Amazon' },
                        { s: 'NASDAQ:META', d: 'Meta' },
                      ],
                    },
                    {
                      title: 'Крипто',
                      symbols: [
                        { s: 'BINANCE:BTCUSDT', d: 'Bitcoin' },
                        { s: 'BINANCE:ETHUSDT', d: 'Ethereum' },
                        { s: 'BINANCE:SOLUSDT', d: 'Solana' },
                        { s: 'BINANCE:TONUSDT', d: 'Toncoin' },
                        { s: 'BINANCE:BNBUSDT', d: 'BNB' },
                      ],
                    },
                    {
                      title: 'Форекс',
                      symbols: [
                        { s: 'FX_IDC:USDRUB', d: 'USD/RUB' },
                        { s: 'FX_IDC:EURRUB', d: 'EUR/RUB' },
                        { s: 'FX:EURUSD', d: 'EUR/USD' },
                        { s: 'FX:GBPUSD', d: 'GBP/USD' },
                        { s: 'FX:USDJPY', d: 'USD/JPY' },
                      ],
                    },
                  ],
                }}
              />
            </div>

            <div className="lg:col-span-7 h-[560px] rounded-2xl border border-[#e0e3eb] dark:border-[#2a2e39] overflow-hidden bg-white dark:bg-[#131722]">
              <TradingViewWidget
                widget="market-quotes"
                height={560}
                config={{
                  width: '100%',
                  height: 560,
                  symbolsGroups: [
                    {
                      name: 'Индексы и Акции',
                      symbols: [
                        { name: 'FOREXCOM:SPXUSD', displayName: 'S&P 500' },
                        { name: 'FOREXCOM:NSXUSD', displayName: 'Nasdaq 100' },
                        { name: 'NASDAQ:NVDA', displayName: 'NVIDIA' },
                        { name: 'NASDAQ:AAPL', displayName: 'Apple' },
                        { name: 'NASDAQ:TSLA', displayName: 'Tesla' },
                        { name: 'NASDAQ:MSFT', displayName: 'Microsoft' },
                      ],
                    },
                    {
                      name: 'Сырьё и Валюты',
                      symbols: [
                        { name: 'OANDA:XAUUSD', displayName: 'Золото' },
                        { name: 'TVC:UKOIL', displayName: 'Нефть Brent' },
                        { name: 'TVC:USOIL', displayName: 'Нефть WTI' },
                        { name: 'FX_IDC:USDRUB', displayName: 'USD/RUB' },
                        { name: 'FX:EURUSD', displayName: 'EUR/USD' },
                      ],
                    },
                    {
                      name: 'Криптовалюты',
                      symbols: [
                        { name: 'BINANCE:BTCUSDT', displayName: 'Bitcoin' },
                        { name: 'BINANCE:ETHUSDT', displayName: 'Ethereum' },
                        { name: 'BINANCE:SOLUSDT', displayName: 'Solana' },
                        { name: 'BINANCE:TONUSDT', displayName: 'Toncoin' },
                      ],
                    },
                  ],
                  showSymbolLogo: true,
                  isTransparent: true,
                  colorTheme: theme,
                  locale: 'ru',
                }}
              />
            </div>
          </div>

          <div className="rounded-2xl border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#131722] p-4 space-y-3">
            <h2 className="text-[18px] font-bold">Кросс-курсы Форекс (Official TradingView)</h2>
            <div className="h-[380px]">
              <TradingViewWidget
                widget="forex-cross-rates"
                height={380}
                config={{
                  width: '100%',
                  height: 380,
                  currencies: ['RUB', 'USD', 'EUR', 'GBP', 'JPY', 'CNY', 'CHF', 'CAD'],
                  isTransparent: true,
                  colorTheme: theme,
                  locale: 'ru',
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* FUTURES TAB */}
      {tab === 'futures' && (
        <div className="h-[620px] rounded-2xl border border-[#e0e3eb] dark:border-[#2a2e39] overflow-hidden bg-white dark:bg-[#131722]">
          <TradingViewWidget
            widget="market-quotes"
            height={620}
            config={{
              width: '100%',
              height: 620,
              symbolsGroups: [
                {
                  name: 'Энергоносители',
                  symbols: [
                    { name: 'TVC:UKOIL', displayName: 'Нефть Brent' },
                    { name: 'NYMEX:CL1!', displayName: 'Нефть WTI' },
                    { name: 'NYMEX:NG1!', displayName: 'Природный газ' },
                    { name: 'NYMEX:RB1!', displayName: 'Бензин RBOB' },
                  ],
                },
                {
                  name: 'Металлы',
                  symbols: [
                    { name: 'TVC:GOLD', displayName: 'Золото' },
                    { name: 'TVC:SILVER', displayName: 'Серебро' },
                    { name: 'COMEX:HG1!', displayName: 'Медь' },
                    { name: 'NYMEX:PL1!', displayName: 'Платина' },
                    { name: 'NYMEX:PA1!', displayName: 'Палладий' },
                  ],
                },
                {
                  name: 'Индексные фьючерсы',
                  symbols: [
                    { name: 'CME_MINI:ES1!', displayName: 'S&P 500 E-Mini' },
                    { name: 'CME_MINI:NQ1!', displayName: 'Nasdaq 100 E-Mini' },
                    { name: 'CBOT_MINI:YM1!', displayName: 'Dow E-Mini' },
                    { name: 'EUREX:FDAX1!', displayName: 'DAX Futures' },
                  ],
                },
              ],
              showSymbolLogo: true,
              isTransparent: true,
              colorTheme: theme,
              locale: 'ru',
            }}
          />
        </div>
      )}

      {/* LIVE SCANNER TABLE FOR RUSSIA / AMERICA / CRYPTO / FOREX */}
      {['russia', 'america', 'crypto', 'forex'].includes(tab) && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 overflow-x-auto tv-hide-scrollbar">
              {[
                { id: 'volume', label: 'Лидеры по объёму' },
                { id: 'gainers', label: 'Лидеры роста' },
                { id: 'losers', label: 'Лидеры падения' },
                { id: 'volatile', label: 'Волатильные' },
                { id: 'cap', label: 'По капитализации' },
              ].map((s) => (
                <button
                  key={s.id}
                  onClick={() => setSort(s.id as any)}
                  className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold whitespace-nowrap transition-colors ${
                    sort === s.id
                      ? 'bg-[#2962ff] text-white'
                      : 'bg-[#f0f3fa] dark:bg-[#1e222d] hover:bg-[#e3e7f1] dark:hover:bg-[#2a2e39]'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-[260px]">
              <Search className="w-4 h-4 text-[#787b86] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Фильтр по тикеру..."
                className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#f0f3fa] dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] text-[13px] outline-none focus:border-[#2962ff]"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#131722] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] text-left">
                <thead className="text-[11px] uppercase text-[#787b86] bg-[#f8f9fd] dark:bg-[#181c27] border-b border-[#e0e3eb] dark:border-[#2a2e39]">
                  <tr>
                    <th className="py-3 px-4">Инструмент</th>
                    <th className="py-3 px-3 text-right">Цена</th>
                    <th className="py-3 px-3 text-right">Изм. %</th>
                    <th className="py-3 px-3 text-right">Объём</th>
                    <th className="py-3 px-3 text-right hidden md:table-cell">Кап-ция</th>
                    <th className="py-3 px-3 text-right hidden lg:table-cell">P/E</th>
                    <th className="py-3 px-3">Теханализ</th>
                    <th className="py-3 px-4 text-right">Действия</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e0e3eb]/60 dark:divide-[#2a2e39]/60 tabular-nums">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="py-14 text-center text-[#787b86]">
                        <Loader2 className="w-6 h-6 animate-spin inline mr-2 text-[#2962ff]" />
                        Загрузка живых котировок TradingView...
                      </td>
                    </tr>
                  ) : rows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-[#787b86]">
                        Нет данных по заданному фильтру.
                      </td>
                    </tr>
                  ) : (
                    rows.map((r) => {
                      const rating = getTechRating(r.recommend);
                      return (
                        <tr
                          key={r.fullSymbol}
                          onClick={() => openSymbolPage(r.fullSymbol)}
                          className="hover:bg-[#f0f3fa]/60 dark:hover:bg-[#1e222d] cursor-pointer transition-colors"
                        >
                          <td className="py-2.5 px-4">
                            <div className="flex items-center gap-2.5">
                              <SymbolLogo
                                fullSymbol={r.fullSymbol}
                                logoid={r.logoid}
                                baseLogoid={r.baseLogoid}
                                currencyLogoid={r.currencyLogoid}
                                size={28}
                              />
                              <div className="min-w-0">
                                <div className="font-bold text-[#2962ff]">{r.symbol}</div>
                                <div className="text-[11px] text-[#787b86] truncate max-w-[220px]">
                                  {r.description}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold">
                            {formatPrice(r.close, r.currency)}{' '}
                            <span className="text-[10px] font-normal text-[#787b86]">{r.currency}</span>
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-bold ${
                              (r.change ?? 0) >= 0 ? 'text-[#089981]' : 'text-[#f23645]'
                            }`}
                          >
                            {formatPercent(r.change)}
                          </td>
                          <td className="py-2.5 px-3 text-right">{formatCompact(r.volume)}</td>
                          <td className="py-2.5 px-3 text-right hidden md:table-cell">
                            {formatCompact(r.marketCap)}
                          </td>
                          <td className="py-2.5 px-3 text-right hidden lg:table-cell">
                            {r.pe ? r.pe.toFixed(1) : '—'}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${rating.colorClass} ${rating.bgClass}`}>
                              {rating.label}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                onClick={() => addSymbolToWatchlist(r.fullSymbol)}
                                className="p-1.5 rounded-lg hover:bg-[#e3e7f1] dark:hover:bg-[#2a2e39] text-[#787b86] hover:text-[#2962ff]"
                                title="В список котировок"
                              >
                                <Plus className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => openChart(r.fullSymbol)}
                                className="px-2.5 h-7 rounded-lg bg-[#2962ff]/12 hover:bg-[#2962ff] text-[#2962ff] hover:text-white text-[12px] font-semibold inline-flex items-center gap-1 transition-colors"
                              >
                                <LineChart className="w-3.5 h-3.5" /> График
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
