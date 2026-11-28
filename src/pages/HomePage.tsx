import React, { useState, useEffect } from 'react';
import {
  Search,
  ChevronRight,
  LineChart,
  Rocket,
  MessageSquare,
  Play,
  ArrowUpRight,
  Code2,
  Star,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { TradingViewWidget } from '../components/TradingViewWidget';
import { SymbolLogo } from '../components/SymbolLogo';
import { CATALOG_SYMBOLS, FEATURED_IPOS } from '../data/catalog';
import { PINE_SCRIPTS } from '../data/ideas';
import { BROKERS_LIST } from '../data/brokers';
import { QuoteData } from '../types/market';
import { formatPrice, formatPercent, getShortTicker, getWidgetChartSymbol } from '../utils/format';

type SummaryTab = 'indices' | 'stocks-ru' | 'stocks-us' | 'crypto' | 'futures' | 'forex';

export const HomePage: React.FC = () => {
  const {
    theme,
    navigate,
    openChart,
    openSymbolPage,
    openSearchModal,
    quotes,
    ideas,
    toggleIdeaLike,
    setSelectedIdea,
    addStudyToActivePane,
    setPublishIdeaOpen,
  } = useApp();

  const [summaryTab, setSummaryTab] = useState<SummaryTab>('crypto');
  const [featuredSymbol, setFeaturedSymbol] = useState('BINANCE:BTCUSDT');
  const [ideaFilter, setIdeaFilter] = useState<'all' | 'editors' | 'crypto' | 'stocks-ru' | 'forex'>('editors');

  // Live Russian market movers from /api/scanner
  const [ruActive, setRuActive] = useState<QuoteData[]>([]);
  const [ruGainers, setRuGainers] = useState<QuoteData[]>([]);
  const [ruLosers, setRuLosers] = useState<QuoteData[]>([]);
  const [ruVolatile, setRuVolatile] = useState<QuoteData[]>([]);

  // Black Friday countdown timer (matching ru.tradingview.com!)
  const [countdown, setCountdown] = useState({ d: 1, h: 15, m: 42, s: 19 });
  useEffect(() => {
    const id = setInterval(() => {
      setCountdown((prev) => {
        if (prev.s > 0) return { ...prev, s: prev.s - 1 };
        if (prev.m > 0) return { ...prev, m: prev.m - 1, s: 59 };
        if (prev.h > 0) return { ...prev, h: prev.h - 1, m: 59, s: 59 };
        return { d: Math.max(0, prev.d - 1), h: 23, m: 59, s: 59 };
      });
    }, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const loadMovers = async () => {
      try {
        const [a, g, l, v] = await Promise.all([
          fetch('/api/scanner?market=russia&sort=volume&limit=6').then((r) => r.json()),
          fetch('/api/scanner?market=russia&sort=gainers&limit=6').then((r) => r.json()),
          fetch('/api/scanner?market=russia&sort=losers&limit=6').then((r) => r.json()),
          fetch('/api/scanner?market=russia&sort=volatile&limit=6').then((r) => r.json()),
        ]);
        if (a?.rows?.length) setRuActive(a.rows);
        if (g?.rows?.length) setRuGainers(g.rows);
        if (l?.rows?.length) setRuLosers(l.rows);
        if (v?.rows?.length) setRuVolatile(v.rows);
      } catch {
        // Fallback to catalog
      }
    };
    loadMovers();
  }, []);

  const summarySymbols = CATALOG_SYMBOLS.filter((s) => s.category === summaryTab).slice(0, 6);

  const handleTabChange = (t: SummaryTab) => {
    setSummaryTab(t);
    const first = CATALOG_SYMBOLS.find((s) => s.category === t);
    if (first) setFeaturedSymbol(first.fullSymbol);
  };

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const filteredIdeas = ideas.filter((i) => {
    if (ideaFilter === 'editors') return i.editorsPick;
    if (ideaFilter === 'all') return true;
    return i.category === ideaFilter;
  });

  const ruFallbackStocks: QuoteData[] = CATALOG_SYMBOLS.filter((s) => s.category === 'stocks-ru')
    .slice(0, 6)
    .map((s) => quotes[s.fullSymbol] || {
      fullSymbol: s.fullSymbol,
      symbol: s.symbol,
      description: s.nameRu,
      logoid: s.logoid,
      close: s.fallbackPrice,
      change: s.fallbackChange,
      changeAbs: 0,
      volume: null,
      currency: s.currency,
    });

  const renderTickerCard = (fullSymbol: string, labelOverride?: string, selectable = false) => {
    const meta = CATALOG_SYMBOLS.find((c) => c.fullSymbol === fullSymbol);
    const q = quotes[fullSymbol];
    const price = q?.close ?? meta?.fallbackPrice ?? null;
    const chg = q?.change ?? meta?.fallbackChange ?? null;
    const isSelected = selectable && featuredSymbol === fullSymbol;

    return (
      <div
        key={fullSymbol}
        onClick={() => (selectable ? setFeaturedSymbol(fullSymbol) : openSymbolPage(fullSymbol))}
        className={`group p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
          isSelected
            ? 'border-[#2962ff] bg-[#2962ff]/5 dark:bg-[#2962ff]/12 shadow-sm'
            : 'border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#161a25] hover:border-[#2962ff]/60 hover:shadow-md'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <SymbolLogo
            fullSymbol={fullSymbol}
            logoid={q?.logoid || meta?.logoid}
            baseLogoid={q?.baseLogoid || meta?.baseLogoid}
            currencyLogoid={q?.currencyLogoid || meta?.currencyLogoid}
            size={36}
          />
          <div className="min-w-0">
            <div className="text-[14px] font-bold truncate group-hover:text-[#2962ff] transition-colors">
              {labelOverride || meta?.nameRu || q?.description || getShortTicker(fullSymbol)}
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-[#787b86] mt-0.5">
              <span className="font-semibold px-1.5 py-0.2 rounded bg-[#f0f3fa] dark:bg-[#2a2e39] text-[#131722] dark:text-[#d1d4dc]">
                {getShortTicker(fullSymbol)}
              </span>
              <span className="inline-flex items-center gap-1 text-[#089981]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#089981]" />
                Рынок открыт
              </span>
            </div>
          </div>
        </div>

        <div className="text-right shrink-0 tabular-nums">
          <div className="text-[14px] font-bold">
            {formatPrice(price, q?.currency || meta?.currency)}
            <span className="text-[10px] font-normal text-[#787b86] ml-1">
              {q?.currency || meta?.currency || ''}
            </span>
          </div>
          <div
            className={`text-[13px] font-bold ${
              chg === null ? 'text-[#787b86]' : chg >= 0 ? 'text-[#089981]' : 'text-[#f23645]'
            }`}
          >
            {formatPercent(chg)}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-white dark:bg-[#0f1117] text-[#131722] dark:text-[#d1d4dc]">
      {/* Official Live TradingView Ticker Tape */}
      <div className="border-b border-[#e0e3eb] dark:border-[#2a2e39] h-[46px] bg-white dark:bg-[#131722]">
        <TradingViewWidget
          widget="ticker-tape"
          height={46}
          config={{
            symbols: [
              { proName: 'BINANCE:BTCUSDT', title: 'Bitcoin' },
              { proName: 'BINANCE:ETHUSDT', title: 'Ethereum' },
              { proName: 'FX_IDC:USDRUB', title: 'USD/RUB' },
              { proName: 'FX:EURUSD', title: 'EUR/USD' },
              { proName: 'OANDA:XAUUSD', title: 'Золото' },
              { proName: 'TVC:UKOIL', title: 'Нефть Brent' },
              { proName: 'FOREXCOM:SPXUSD', title: 'S&P 500' },
              { proName: 'FOREXCOM:NSXUSD', title: 'Nasdaq 100' },
              { proName: 'NASDAQ:NVDA', title: 'NVIDIA' },
              { proName: 'NASDAQ:AAPL', title: 'Apple' },
              { proName: 'NASDAQ:TSLA', title: 'Tesla' },
            ],
            showSymbolLogo: true,
            isTransparent: true,
            displayMode: 'adaptive',
            colorTheme: theme,
            locale: 'ru',
          }}
        />
      </div>

      {/* HERO SECTION (1:1 ru.tradingview.com dark impact hero + Black Friday banner) */}
      <section className="tv-hero-gradient text-white relative overflow-hidden">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[12px] font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-[#2962ff]" />
              <span>Официальные живые графики и котировки TradingView · 100+ млн трейдеров</span>
            </div>

            <h1 className="text-[38px] sm:text-[52px] lg:text-[62px] font-black tracking-[-0.03em] leading-[1.05]">
              Сначала анализ.
              <br />
              <span className="bg-gradient-to-r from-[#5b8cff] via-[#2962ff] to-[#089981] bg-clip-text text-transparent">
                Потом сделка.
              </span>
            </h1>

            <p className="text-[16px] sm:text-[18px] text-[#b2b5be] max-w-[600px] leading-relaxed">
              Лучшие сделки требуют исследований, а затем — решительности. Суперграфики, скринеры, тепловые карты и аналитика в реальном времени по всем мировым рынкам.
            </p>

            {/* Hero Search Bar */}
            <div className="flex flex-col sm:flex-row gap-3 max-w-[640px]">
              <button
                onClick={() => openSearchModal('chart')}
                className="flex-1 h-[52px] px-4 rounded-full bg-white text-[#131722] flex items-center gap-3 shadow-xl hover:bg-[#f8f9fd] transition-colors text-left"
              >
                <Search className="w-5 h-5 text-[#2962ff] shrink-0" />
                <span className="text-[15px] text-[#6a6d78] truncate">
                  Поиск рынков: SBER, IRUS, BTCUSDT, USDRUB, GOLD...
                </span>
              </button>

              <button
                onClick={() => openChart('BINANCE:BTCUSDT')}
                className="h-[52px] px-7 rounded-full bg-[#2962ff] hover:bg-[#1e53e5] text-white font-bold text-[15px] flex items-center justify-center gap-2 shadow-lg shadow-[#2962ff]/30 transition-all shrink-0"
              >
                <LineChart className="w-5 h-5" />
                Суперграфики
              </button>
            </div>

            {/* Quick Market Chips */}
            <div className="flex items-center gap-2 flex-wrap pt-1">
              {[
                { sym: 'RUS:IRUS', label: 'Индекс МосБиржи' },
                { sym: 'RUS:SBER', label: 'Сбербанк' },
                { sym: 'BINANCE:BTCUSDT', label: 'Биткоин' },
                { sym: 'FX_IDC:USDRUB', label: 'USD/RUB' },
                { sym: 'TVC:GOLD', label: 'Золото' },
                { sym: 'SP:SPX', label: 'S&P 500' },
                { sym: 'NASDAQ:NVDA', label: 'NVIDIA' },
              ].map((chip) => {
                const q = quotes[chip.sym];
                return (
                  <button
                    key={chip.sym}
                    onClick={() => openChart(chip.sym)}
                    className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/10 text-[12px] font-medium flex items-center gap-2 transition-colors tabular-nums"
                  >
                    <span>{chip.label}</span>
                    {q?.change != null && (
                      <span className={q.change >= 0 ? 'text-[#26a69a]' : 'text-[#ef5350]'}>
                        {formatPercent(q.change)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Black Friday Promo Card (1:1 from ru.tradingview.com fetch!) */}
          <div className="lg:col-span-5">
            <div className="tv-bf-gradient rounded-2xl p-6 sm:p-7 border border-white/15 shadow-2xl space-y-5 relative overflow-hidden">
              <div className="flex items-center justify-between">
                <span className="px-3 py-1 rounded-full bg-[#2962ff] text-white text-[11px] font-bold uppercase tracking-wider">
                  Black Friday
                </span>
                <span className="text-[12px] text-[#b2b5be]">Распродажа года уже началась</span>
              </div>

              <div>
                <div className="text-[36px] sm:text-[42px] font-black leading-none tracking-tight">
                  Скидки до 80%
                </div>
                <div className="text-[18px] font-bold text-[#5b8cff] mt-1">
                  + 1 месяц бесплатно
                </div>
                <p className="text-[13px] text-[#b2b5be] mt-2">
                  До 8 графиков на вкладку, 25 индикаторов, 400 оповещений и глубокий бэктестинг стратегий Pine Script®.
                </p>
              </div>

              {/* Live Countdown */}
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[#9598a1] mb-2">
                  Распродажа заканчивается через
                </div>
                <div className="grid grid-cols-4 gap-2 text-center tabular-nums">
                  {[
                    { val: String(countdown.d).padStart(2, '0'), lbl: 'день' },
                    { val: String(countdown.h).padStart(2, '0'), lbl: 'часов' },
                    { val: String(countdown.m).padStart(2, '0'), lbl: 'мин.' },
                    { val: String(countdown.s).padStart(2, '0'), lbl: 'сек.' },
                  ].map((item) => (
                    <div
                      key={item.lbl}
                      className="rounded-xl bg-black/40 border border-white/10 py-2.5"
                    >
                      <div className="text-[22px] font-black leading-none">{item.val}</div>
                      <div className="text-[11px] text-[#9598a1] mt-1">{item.lbl}</div>
                    </div>
                  ))}
                </div>
              </div>

              <button
                onClick={() => navigate('/pricing')}
                className="w-full h-11 rounded-full bg-white text-[#131722] hover:bg-[#f0f3fa] font-bold text-[14px] transition-colors"
              >
                Смотреть предложения
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Section Quick Navigation Pills (exact ru.tradingview.com sub-nav!) */}
      <div className="sticky top-[56px] z-30 bg-white/95 dark:bg-[#0f1117]/95 backdrop-blur border-b border-[#e0e3eb] dark:border-[#2a2e39]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2.5 flex items-center gap-2 overflow-x-auto tv-hide-scrollbar">
          {[
            { id: 'sec-summary', label: 'Обзор рынка' },
            { id: 'sec-ideas', label: 'Идеи сообщества' },
            { id: 'sec-scripts', label: 'Скрипты Pine' },
            { id: 'sec-ru-stocks', label: 'Акции России' },
            { id: 'sec-crypto-fx', label: 'Криптовалюты и Форекс' },
            { id: 'sec-news-cal', label: 'Новости и Экономика' },
            { id: 'sec-brokers', label: 'Брокеры' },
          ].map((pill) => (
            <button
              key={pill.id}
              onClick={() => scrollToSection(pill.id)}
              className="px-4 py-1.5 rounded-full text-[13px] font-semibold whitespace-nowrap bg-[#f0f3fa] dark:bg-[#1e222d] hover:bg-[#e3e7f1] dark:hover:bg-[#2a2e39] text-[#131722] dark:text-[#d1d4dc] transition-colors"
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 py-10 space-y-16">
        {/* ==================== 1. ОБЗОР РЫНКА (MARKET SUMMARY) ==================== */}
        <section id="sec-summary" className="scroll-mt-28 space-y-5">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <button
              onClick={() => navigate('/markets')}
              className="group flex items-center gap-1.5 text-[24px] sm:text-[28px] font-bold hover:text-[#2962ff] transition-colors"
            >
              Обзор рынка
              <ChevronRight className="w-6 h-6 transition-transform group-hover:translate-x-1" />
            </button>

            <div className="flex items-center gap-1.5 overflow-x-auto tv-hide-scrollbar">
              {(
                [
                  { id: 'indices', label: 'Индексы' },
                  { id: 'stocks-ru', label: 'Акции России' },
                  { id: 'stocks-us', label: 'Акции США' },
                  { id: 'crypto', label: 'Криптовалюты' },
                  { id: 'futures', label: 'Фьючерсы' },
                  { id: 'forex', label: 'Форекс' },
                ] as { id: SummaryTab; label: string }[]
              ).map((t) => (
                <button
                  key={t.id}
                  onClick={() => handleTabChange(t.id)}
                  className={`px-4 py-1.5 rounded-full text-[13px] font-semibold whitespace-nowrap transition-colors ${
                    summaryTab === t.id
                      ? 'bg-[#131722] text-white dark:bg-white dark:text-[#131722]'
                      : 'bg-[#f0f3fa] dark:bg-[#1e222d] hover:bg-[#e3e7f1] dark:hover:bg-[#2a2e39]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Interactive Official TradingView Main Summary Chart */}
          <div className="rounded-2xl border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#131722] overflow-hidden shadow-sm">
            <div className="px-4 py-3 border-b border-[#e0e3eb] dark:border-[#2a2e39] flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2.5">
                <SymbolLogo
                  fullSymbol={featuredSymbol}
                  logoid={quotes[featuredSymbol]?.logoid}
                  baseLogoid={quotes[featuredSymbol]?.baseLogoid}
                  currencyLogoid={quotes[featuredSymbol]?.currencyLogoid}
                  size={26}
                />
                <span className="font-bold text-[15px]">
                  {quotes[featuredSymbol]?.description || featuredSymbol}
                </span>
                <span className="text-[12px] px-2 py-0.5 rounded bg-[#f0f3fa] dark:bg-[#2a2e39] font-semibold">
                  {featuredSymbol}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => openSymbolPage(featuredSymbol)}
                  className="px-3 h-8 rounded-lg border border-[#e0e3eb] dark:border-[#2a2e39] hover:border-[#2962ff] text-[12px] font-semibold"
                >
                  Страница актива
                </button>
                <button
                  onClick={() => openChart(featuredSymbol)}
                  className="px-3.5 h-8 rounded-lg bg-[#2962ff] hover:bg-[#1e53e5] text-white text-[12px] font-semibold flex items-center gap-1.5"
                >
                  <LineChart className="w-3.5 h-3.5" /> Открыть на Суперграфике
                </button>
              </div>
            </div>

            <div className="h-[420px] w-full">
              <TradingViewWidget
                widget="advanced-chart"
                height={420}
                config={{
                  autosize: true,
                  symbol: getWidgetChartSymbol(featuredSymbol),
                  interval: 'D',
                  timezone: 'Europe/Moscow',
                  theme: theme,
                  backgroundColor: theme === 'dark' ? '#131722' : '#ffffff',
                  style: '3',
                  locale: 'ru',
                  allow_symbol_change: true,
                  hide_side_toolbar: true,
                  hide_top_toolbar: false,
                  withdateranges: true,
                  support_host: 'https://www.tradingview.com',
                }}
              />
            </div>
          </div>

          {/* Clickable Cards Grid (Click updates featured live chart above!) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {summarySymbols.map((s) => renderTickerCard(s.fullSymbol, s.nameRu, true))}
          </div>
        </section>

        {/* ==================== 2. КРИПТОРЫНОК + ВАЛЮТЫ И СЫРЬЁ (1:1 ru.tradingview.com!) ==================== */}
        <section id="sec-crypto-fx" className="scroll-mt-28 grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Crypto Market Card */}
          <div className="rounded-2xl border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#161a25] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <button
                onClick={() => navigate('/markets?tab=crypto')}
                className="text-[20px] font-bold flex items-center gap-1 hover:text-[#2962ff]"
              >
                Криптовалюты <ChevronRight className="w-5 h-5" />
              </button>
              <button
                onClick={() => navigate('/heatmap?tab=crypto')}
                className="text-[12px] font-semibold text-[#2962ff] hover:underline"
              >
                Тепловая карта →
              </button>
            </div>

            <div className="h-[190px] rounded-xl overflow-hidden border border-[#e0e3eb] dark:border-[#2a2e39]">
              <TradingViewWidget
                widget="mini-symbol-overview"
                height={190}
                config={{
                  symbol: 'CRYPTOCAP:TOTAL',
                  width: '100%',
                  height: 190,
                  locale: 'ru',
                  dateRange: '1M',
                  colorTheme: theme,
                  isTransparent: true,
                  autosize: true,
                }}
              />
            </div>

            {/* Bitcoin Dominance Bar (exact ru.tradingview.com detail!) */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-[13px] font-bold">
                <span>Доминация Биткоина</span>
                <span className="text-[12px] font-normal text-[#787b86]">CRYPTOCAP:BTC.D</span>
              </div>
              <div className="h-2.5 rounded-full overflow-hidden flex gap-0.5">
                <div className="bg-[#f7931a] h-full" style={{ width: '59.26%' }} title="Биткоин 59,26%" />
                <div className="bg-[#627eea] h-full" style={{ width: '10.05%' }} title="Эфириум 10,05%" />
                <div className="bg-[#2962ff] h-full flex-1" title="Другие 30,69%" />
              </div>
              <div className="flex items-center justify-between text-[12px] tabular-nums">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#f7931a]" /> Биткоин <strong>59,26%</strong>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#627eea]" /> Эфириум <strong>10,05%</strong>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#2962ff]" /> Другие <strong>30,69%</strong>
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {['BINANCE:BTCUSDT', 'BINANCE:ETHUSDT', 'BINANCE:SOLUSDT', 'BINANCE:TONUSDT'].map((sym) =>
                renderTickerCard(sym)
              )}
            </div>
          </div>

          {/* Currencies & Commodities Card */}
          <div className="rounded-2xl border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#161a25] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <button
                onClick={() => navigate('/markets?tab=futures')}
                className="text-[20px] font-bold flex items-center gap-1 hover:text-[#2962ff]"
              >
                Валюты и сырьё <ChevronRight className="w-5 h-5" />
              </button>
              <button
                onClick={() => navigate('/markets?tab=forex')}
                className="text-[12px] font-semibold text-[#2962ff] hover:underline"
              >
                Все курсы Форекс →
              </button>
            </div>

            <div className="h-[190px] rounded-xl overflow-hidden border border-[#e0e3eb] dark:border-[#2a2e39]">
              <TradingViewWidget
                widget="mini-symbol-overview"
                height={190}
                config={{
                  symbol: 'FX_IDC:USDRUB',
                  width: '100%',
                  height: 190,
                  locale: 'ru',
                  dateRange: '1M',
                  colorTheme: theme,
                  isTransparent: true,
                  autosize: true,
                }}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
              {['TVC:UKOIL', 'TVC:GOLD', 'NYMEX:NG1!', 'FX:EURUSD'].map((sym) =>
                renderTickerCard(sym)
              )}
            </div>
          </div>
        </section>

        {/* ==================== 3. РЕКОМЕНДОВАННЫЕ IPO ==================== */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <button
              onClick={() => navigate('/calendar?tab=ipo')}
              className="group flex items-center gap-1.5 text-[24px] font-bold hover:text-[#2962ff]"
            >
              Рекомендованные IPO
              <ChevronRight className="w-6 h-6 transition-transform group-hover:translate-x-1" />
            </button>
            <button
              onClick={() => navigate('/calendar?tab=ipo')}
              className="text-[13px] font-semibold text-[#2962ff] hover:underline"
            >
              Все события IPO →
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {FEATURED_IPOS.map((ipo) => (
              <div
                key={ipo.ticker}
                onClick={() => openChart(ipo.symbol)}
                className="p-4 rounded-xl border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#161a25] hover:border-[#2962ff] cursor-pointer transition-all space-y-3"
              >
                <div className="flex items-center gap-2.5">
                  <SymbolLogo fullSymbol={ipo.symbol} logoid={ipo.logoid} size={34} />
                  <div className="min-w-0">
                    <div className="font-bold text-[14px] truncate">{ipo.ticker}</div>
                    <div className="text-[11px] text-[#787b86] truncate">{ipo.name}</div>
                  </div>
                </div>
                <div className="space-y-1 text-[12px] pt-1 border-t border-[#e0e3eb]/60 dark:border-[#2a2e39]/60 tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-[#787b86]">Биржа</span>
                    <span className="font-semibold">{ipo.exchange}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#787b86]">Оценка / Кап.</span>
                    <span className="font-bold">{ipo.cap}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ==================== 4. ИДЕИ НАШЕГО СООБЩЕСТВА ==================== */}
        <section id="sec-ideas" className="scroll-mt-28 space-y-5">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <button
              onClick={() => navigate('/ideas')}
              className="group flex items-center gap-1.5 text-[24px] sm:text-[28px] font-bold hover:text-[#2962ff]"
            >
              Идеи нашего сообщества
              <ChevronRight className="w-6 h-6 transition-transform group-hover:translate-x-1" />
            </button>

            <div className="flex items-center gap-2 flex-wrap">
              {(
                [
                  { id: 'editors', label: 'Выбор редакции' },
                  { id: 'all', label: 'Популярные' },
                  { id: 'stocks-ru', label: 'Акции РФ' },
                  { id: 'crypto', label: 'Криптовалюты' },
                  { id: 'forex', label: 'Форекс' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  onClick={() => setIdeaFilter(f.id)}
                  className={`px-3.5 py-1.5 rounded-full text-[13px] font-semibold transition-colors ${
                    ideaFilter === f.id
                      ? 'bg-[#131722] text-white dark:bg-white dark:text-[#131722]'
                      : 'bg-[#f0f3fa] dark:bg-[#1e222d] hover:bg-[#e3e7f1] dark:hover:bg-[#2a2e39]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
              <button
                onClick={() => setPublishIdeaOpen(true)}
                className="px-3.5 py-1.5 rounded-full text-[13px] font-semibold bg-[#2962ff] text-white hover:bg-[#1e53e5]"
              >
                + Опубликовать
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {filteredIdeas.slice(0, 8).map((idea) => {
              const q = quotes[idea.symbol];
              const isUp = idea.direction === 'long';
              const isDown = idea.direction === 'short';
              return (
                <article
                  key={idea.id}
                  onClick={() => setSelectedIdea(idea)}
                  className="group rounded-2xl border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#161a25] hover:border-[#2962ff] transition-all cursor-pointer overflow-hidden flex flex-col"
                >
                  {/* Visual Chart Preview Header */}
                  <div className="h-[145px] relative bg-gradient-to-br from-[#131722] via-[#1a2234] to-[#131722] p-3.5 flex flex-col justify-between overflow-hidden">
                    {/* Decorative candlestick silhouette */}
                    <svg
                      viewBox="0 0 260 90"
                      className="absolute inset-x-0 bottom-0 w-full h-[95px] opacity-35 pointer-events-none"
                      preserveAspectRatio="none"
                    >
                      <path
                        d={
                          isDown
                            ? 'M0,18 L35,28 L65,20 L100,45 L140,38 L185,68 L220,58 L260,82'
                            : 'M0,74 L35,62 L70,68 L110,42 L150,48 L195,22 L230,30 L260,10'
                        }
                        fill="none"
                        stroke={isDown ? '#f23645' : '#089981'}
                        strokeWidth="3"
                      />
                    </svg>

                    <div className="flex items-center justify-between z-10">
                      <div className="flex items-center gap-1.5 bg-black/50 backdrop-blur px-2 py-1 rounded-lg">
                        <SymbolLogo
                          fullSymbol={idea.symbol}
                          logoid={idea.logoid}
                          baseLogoid={idea.baseLogoid}
                          currencyLogoid={idea.currencyLogoid}
                          size={18}
                        />
                        <span className="text-white text-[12px] font-bold">{idea.symbolShort}</span>
                        <span className="text-[#9598a1] text-[10px]">{idea.timeframe}</span>
                      </div>

                      {idea.direction !== 'neutral' && (
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                            isUp ? 'bg-[#089981] text-white' : 'bg-[#f23645] text-white'
                          }`}
                        >
                          {isUp ? 'Длинные' : 'Короткие'}
                        </span>
                      )}
                    </div>

                    <div className="flex items-end justify-between z-10">
                      <div className="text-white tabular-nums">
                        {q?.close != null && (
                          <div className="text-[15px] font-bold leading-none">
                            {formatPrice(q.close, q.currency)}
                          </div>
                        )}
                      </div>
                      {idea.videoDuration && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-black/70 text-white text-[11px] font-semibold">
                          <Play className="w-3 h-3 fill-white" /> {idea.videoDuration}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Body */}
                  <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                    <div className="space-y-1.5">
                      <h3 className="text-[15px] font-bold leading-snug line-clamp-2 group-hover:text-[#2962ff] transition-colors">
                        {idea.title}
                      </h3>
                      <p className="text-[12px] text-[#6a6d78] dark:text-[#787b86] line-clamp-3 leading-relaxed">
                        {idea.summary}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-[#e0e3eb]/60 dark:border-[#2a2e39]/60 flex items-center justify-between text-[12px] text-[#787b86]">
                      <div className="truncate">
                        от <strong className="text-[#131722] dark:text-white">{idea.author}</strong>
                        <div className="text-[11px]">{idea.publishedAt}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="inline-flex items-center gap-1">
                          <MessageSquare className="w-3.5 h-3.5" /> {idea.comments.length}
                        </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleIdeaLike(idea.id);
                          }}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border transition-colors ${
                            idea.likedByMe
                              ? 'bg-[#2962ff] text-white border-[#2962ff]'
                              : 'border-[#e0e3eb] dark:border-[#2a2e39] hover:border-[#2962ff]'
                          }`}
                        >
                          <Rocket className="w-3.5 h-3.5" /> {idea.likes}
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* ==================== 5. ИНДИКАТОРЫ И СТРАТЕГИИ PINE ==================== */}
        <section id="sec-scripts" className="scroll-mt-28 space-y-5">
          <div className="flex items-center justify-between">
            <button
              onClick={() => navigate('/scripts')}
              className="group flex items-center gap-1.5 text-[24px] sm:text-[28px] font-bold hover:text-[#2962ff]"
            >
              Индикаторы и стратегии Pine Script®
              <ChevronRight className="w-6 h-6 transition-transform group-hover:translate-x-1" />
            </button>
            <button
              onClick={() => navigate('/scripts')}
              className="text-[13px] font-semibold text-[#2962ff] hover:underline"
            >
              Все скрипты →
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {PINE_SCRIPTS.slice(0, 4).map((sc) => (
              <div
                key={sc.id}
                className="rounded-2xl border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#161a25] p-4 flex flex-col justify-between gap-3 hover:border-[#2962ff] transition-all"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="px-2 py-0.5 rounded bg-[#2962ff]/12 text-[#2962ff] text-[11px] font-bold flex items-center gap-1">
                      <Code2 className="w-3 h-3" /> {sc.type}
                    </span>
                    {sc.editorsPick && (
                      <span className="text-[10px] font-bold text-[#089981]">Выбор редакции</span>
                    )}
                  </div>
                  <h3 className="text-[15px] font-bold leading-snug">{sc.title}</h3>
                  <p className="text-[12px] text-[#6a6d78] dark:text-[#787b86] line-clamp-3 leading-relaxed">
                    {sc.description}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#e0e3eb]/60 dark:border-[#2a2e39]/60 flex items-center justify-between">
                  <div className="text-[12px] text-[#787b86]">
                    от <strong className="text-[#131722] dark:text-white">{sc.author}</strong> · 🚀 {sc.likes}
                  </div>
                  <button
                    onClick={() => {
                      if (sc.studyId) addStudyToActivePane(sc.studyId);
                      navigate('/chart');
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#2962ff]/10 hover:bg-[#2962ff] text-[#2962ff] hover:text-white text-[12px] font-semibold transition-colors"
                  >
                    На график
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ==================== 6. АКЦИИ РОССИИ (1:1 ru.tradingview.com LIVE MOVERS!) ==================== */}
        <section id="sec-ru-stocks" className="scroll-mt-28 space-y-6">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <button
              onClick={() => navigate('/markets?tab=russia')}
              className="group flex items-center gap-2.5 text-[24px] sm:text-[28px] font-bold hover:text-[#2962ff]"
            >
              <SymbolLogo fullSymbol="RUS:IRUS" logoid="country/RU" size={30} />
              Акции России
              <ChevronRight className="w-6 h-6 transition-transform group-hover:translate-x-1" />
            </button>
            <button
              onClick={() => navigate('/screener?tab=russia')}
              className="text-[13px] font-semibold text-[#2962ff] hover:underline"
            >
              Открыть скринер МосБиржи →
            </button>
          </div>

          {/* Popular with community pill strip */}
          <div className="space-y-2.5">
            <h3 className="text-[15px] font-bold text-[#6a6d78] dark:text-[#9598a1]">
              Популярно у сообщества
            </h3>
            <div className="flex items-center gap-2 overflow-x-auto tv-hide-scrollbar pb-1">
              {CATALOG_SYMBOLS.filter((s) => s.category === 'stocks-ru').map((st) => {
                const q = quotes[st.fullSymbol];
                const chg = q?.change ?? st.fallbackChange;
                return (
                  <button
                    key={st.fullSymbol}
                    onClick={() => openSymbolPage(st.fullSymbol)}
                    className="shrink-0 px-3.5 py-2 rounded-xl border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#161a25] hover:border-[#2962ff] flex items-center gap-2.5 transition-all"
                  >
                    <SymbolLogo fullSymbol={st.fullSymbol} logoid={st.logoid} size={24} />
                    <div className="text-left">
                      <div className="text-[13px] font-bold leading-tight">{st.symbol}</div>
                      <div
                        className={`text-[11px] font-semibold tabular-nums ${
                          chg >= 0 ? 'text-[#089981]' : 'text-[#f23645]'
                        }`}
                      >
                        {formatPercent(chg)}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live 4-Column Movers Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
            {[
              { title: 'Лидеры по объёму', rows: ruActive.length ? ruActive : ruFallbackStocks },
              { title: 'Лидеры роста', rows: ruGainers.length ? ruGainers : ruFallbackStocks },
              { title: 'Лидеры падения', rows: ruLosers.length ? ruLosers : ruFallbackStocks },
              { title: 'Самые волатильные', rows: ruVolatile.length ? ruVolatile : ruFallbackStocks },
            ].map((col) => (
              <div
                key={col.title}
                className="rounded-2xl border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#161a25] p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h4 className="text-[16px] font-bold">{col.title}</h4>
                  <button
                    onClick={() => navigate('/markets?tab=russia')}
                    className="text-[12px] text-[#2962ff] hover:underline"
                  >
                    Все
                  </button>
                </div>

                <div className="divide-y divide-[#e0e3eb]/50 dark:divide-[#2a2e39]/50">
                  {col.rows.slice(0, 6).map((row) => (
                    <div
                      key={row.fullSymbol}
                      onClick={() => openSymbolPage(row.fullSymbol)}
                      className="py-2.5 flex items-center justify-between gap-2 cursor-pointer hover:bg-[#f0f3fa]/60 dark:hover:bg-[#1e222d] -mx-2 px-2 rounded-lg transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <SymbolLogo fullSymbol={row.fullSymbol} logoid={row.logoid} size={28} />
                        <div className="min-w-0">
                          <div className="text-[13px] font-bold truncate">{row.symbol}</div>
                          <div className="text-[11px] text-[#787b86] truncate">{row.description}</div>
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <div className="text-[13px] font-semibold">
                          {formatPrice(row.close, row.currency)}
                        </div>
                        <div
                          className={`text-[12px] font-bold ${
                            (row.change ?? 0) >= 0 ? 'text-[#089981]' : 'text-[#f23645]'
                          }`}
                        >
                          {formatPercent(row.change)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ==================== 7. НОВОСТИ И ЭКОНОМИЧЕСКИЙ КАЛЕНДАРЬ ==================== */}
        <section id="sec-news-cal" className="scroll-mt-28 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#161a25] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[22px] font-bold">Новости мировых рынков</h2>
              <span className="text-[11px] px-2 py-0.5 rounded bg-[#089981]/15 text-[#089981] font-bold">
                LIVE FEED
              </span>
            </div>
            <div className="h-[460px] rounded-xl overflow-hidden border border-[#e0e3eb] dark:border-[#2a2e39]">
              <TradingViewWidget
                widget="timeline"
                height={460}
                config={{
                  feedMode: 'all_symbols',
                  isTransparent: true,
                  displayMode: 'regular',
                  width: '100%',
                  height: 460,
                  colorTheme: theme,
                  locale: 'ru',
                }}
              />
            </div>
          </div>

          <div className="rounded-2xl border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#161a25] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <button
                onClick={() => navigate('/calendar')}
                className="text-[22px] font-bold flex items-center gap-1 hover:text-[#2962ff]"
              >
                Экономический календарь <ChevronRight className="w-5 h-5" />
              </button>
              <button
                onClick={() => navigate('/calendar')}
                className="text-[12px] font-semibold text-[#2962ff] hover:underline"
              >
                Все события →
              </button>
            </div>
            <div className="h-[460px] rounded-xl overflow-hidden border border-[#e0e3eb] dark:border-[#2a2e39]">
              <TradingViewWidget
                widget="events"
                height={460}
                config={{
                  colorTheme: theme,
                  isTransparent: true,
                  width: '100%',
                  height: 460,
                  locale: 'ru',
                  importanceFilter: '-1,0,1',
                  countryFilter: 'ru,us,eu,cn,gb,jp',
                }}
              />
            </div>
          </div>
        </section>

        {/* ==================== 8. ТОРГОВЛЯ И БРОКЕРЫ ==================== */}
        <section id="sec-brokers" className="scroll-mt-28 space-y-5">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <button
                onClick={() => navigate('/brokers')}
                className="group flex items-center gap-1.5 text-[24px] sm:text-[28px] font-bold hover:text-[#2962ff]"
              >
                Торговля и брокеры
                <ChevronRight className="w-6 h-6 transition-transform group-hover:translate-x-1" />
              </button>
              <p className="text-[14px] text-[#6a6d78] dark:text-[#787b86] mt-1">
                Торгуйте прямо на Суперграфиках через проверенных брокеров или практикуйтесь без риска в симуляторе Paper Trading.
              </p>
            </div>
            <button
              onClick={() => navigate('/brokers')}
              className="px-4 h-9 rounded-full border border-[#e0e3eb] dark:border-[#2a2e39] hover:border-[#2962ff] text-[13px] font-semibold"
            >
              Все брокеры
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {BROKERS_LIST.slice(0, 8).map((b) => (
              <div
                key={b.id}
                className="rounded-2xl border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#161a25] p-5 flex flex-col justify-between gap-4 hover:border-[#2962ff] transition-all"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div
                      className="w-12 h-12 rounded-xl text-white font-black text-[16px] flex items-center justify-center shadow"
                      style={{ backgroundColor: b.logoColor }}
                    >
                      {b.initials}
                    </div>
                    {b.badge && (
                      <span className="px-2 py-0.5 rounded-full bg-[#2962ff]/12 text-[#2962ff] text-[11px] font-bold">
                        {b.badge}
                      </span>
                    )}
                  </div>

                  <div>
                    <h3 className="text-[17px] font-bold">{b.name}</h3>
                    <div className="text-[12px] text-[#787b86] mt-0.5">{b.assets.join(', ')}</div>
                  </div>

                  <div className="flex items-center gap-1.5 text-[13px]">
                    <Star className="w-4 h-4 text-[#ff9800] fill-[#ff9800]" />
                    <strong className="tabular-nums">{b.rating}</strong>
                    <span className="text-[#089981] font-semibold">{b.ratingLabel}</span>
                  </div>
                </div>

                <button
                  onClick={() => (b.id === 'paper' ? navigate('/chart') : navigate('/brokers'))}
                  className="w-full h-9 rounded-lg bg-[#f0f3fa] dark:bg-[#2a2e39] hover:bg-[#2962ff] hover:text-white text-[13px] font-semibold flex items-center justify-center gap-1 transition-colors"
                >
                  {b.id === 'paper' ? 'Открыть симулятор' : 'Подробнее'}
                  <ArrowUpRight className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
};
