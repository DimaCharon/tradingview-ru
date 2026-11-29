import React, { useState, useRef, useEffect } from 'react';
import {
  Search,
  PlusCircle,
  Sliders,
  Bell,
  Sun,
  Moon,
  Maximize2,
  Minimize2,
  Menu,
  Columns2,
  Rows2,
  Grid2x2,
  Square,
  CandlestickChart,
  ChevronDown,
  Home,
  BarChart3,
  LayoutGrid,
  Calendar,
  Lightbulb,
  Code2,
  Building2,
  Send,
  X,
  FastForward,
  Cpu,
  Globe,
  KeyRound,
  User,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { CHART_INTERVALS, CHART_STYLES } from '../../data/studies';
import { SymbolLogo } from '../SymbolLogo';
import { formatPrice, formatPercent, getShortTicker } from '../../utils/format';
import { ChartLayoutMode } from '../../types/market';

interface ChartTopBarProps {
  onOpenIndicators: () => void;
  onOpenAlert: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}

export const ChartTopBar: React.FC<ChartTopBarProps> = ({
  onOpenIndicators,
  onOpenAlert,
  isFullscreen,
  onToggleFullscreen,
}) => {
  const {
    navigate,
    theme,
    toggleTheme,
    activePane,
    updateActivePane,
    quotes,
    openSearchModal,
    chartLayout,
    setChartLayout,
    setPublishIdeaOpen,
    chartEngineMode,
    setChartEngineMode,
    pineLayers,
    candles,
    barReplayIndex,
    setBarReplayIndex,
    pushToast,
    isAdmin,
  } = useApp();

  const [menuOpen, setMenuOpen] = useState(false);
  const [tfOpen, setTfOpen] = useState(false);
  const [styleOpen, setStyleOpen] = useState(false);
  const [layoutOpen, setLayoutOpen] = useState(false);
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setTfOpen(false);
        setStyleOpen(false);
        setLayoutOpen(false);
      }
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const quote = quotes[activePane.symbol];
  const change = quote?.change ?? null;
  const currentStyleLabel = CHART_STYLES.find((s) => s.value === activePane.style)?.label || 'Свечи';

  const layoutOptions: { id: ChartLayoutMode; label: string; icon: React.ReactNode }[] = [
    { id: '1', label: '1 график', icon: <Square className="w-4 h-4" /> },
    { id: '2v', label: '2 графика (рядом)', icon: <Columns2 className="w-4 h-4" /> },
    { id: '2h', label: '2 графика (сверху/снизу)', icon: <Rows2 className="w-4 h-4" /> },
    { id: '4', label: '4 графика (сетка 2×2)', icon: <Grid2x2 className="w-4 h-4" /> },
  ];

  return (
    <div
      ref={barRef}
      className="h-[42px] shrink-0 bg-white dark:bg-[#131722] border-b border-[#e0e3eb] dark:border-[#2a2e39] px-1.5 flex items-center justify-between gap-1 select-none z-30"
    >
      {/* Left controls */}
      <div className="flex items-center gap-0.5 min-w-0 overflow-x-auto tv-hide-scrollbar">
        {/* Hamburger Menu */}
        <div className="relative">
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            className="w-8 h-8 rounded hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] flex items-center justify-center text-[#131722] dark:text-[#d1d4dc]"
            title="Меню TradingView"
          >
            <Menu className="w-[18px] h-[18px]" />
          </button>

          {menuOpen && (
            <div className="fixed left-2 top-[44px] w-[240px] bg-white dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] rounded-xl shadow-2xl p-1.5 z-50">
              {[
                { label: 'Главная TradingView', to: '/', icon: <Home className="w-4 h-4" /> },
                {
                  label: isAdmin ? 'Админ и API для ИИ' : 'Личный кабинет',
                  to: '/account',
                  icon: isAdmin ? <KeyRound className="w-4 h-4" /> : <User className="w-4 h-4" />,
                },
                { label: 'Обзор рынков', to: '/markets', icon: <BarChart3 className="w-4 h-4" /> },
                { label: 'Скринеры', to: '/screener', icon: <Sliders className="w-4 h-4" /> },
                { label: 'Тепловые карты', to: '/heatmap', icon: <LayoutGrid className="w-4 h-4" /> },
                { label: 'Календари', to: '/calendar', icon: <Calendar className="w-4 h-4" /> },
                { label: 'Торговые идеи', to: '/ideas', icon: <Lightbulb className="w-4 h-4" /> },
                { label: 'Скрипты Pine', to: '/scripts', icon: <Code2 className="w-4 h-4" /> },
                { label: 'Демо-счёт (Торговля)', to: '/demo', icon: <Building2 className="w-4 h-4" /> },
              ].map((item) => (
                <button
                  key={item.to}
                  onClick={() => {
                    setMenuOpen(false);
                    navigate(item.to);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-[#131722] dark:text-[#d1d4dc]"
                >
                  <span className="text-[#2962ff]">{item.icon}</span>
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="h-5 w-[1px] bg-[#e0e3eb] dark:bg-[#2a2e39] mx-0.5 shrink-0" />

        {/* Symbol Selector Button */}
        <button
          onClick={() => openSearchModal('chart')}
          className="h-8 px-2 rounded hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] flex items-center gap-2 transition-colors shrink-0"
          title="Сменить инструмент (Ctrl+K)"
        >
          <SymbolLogo
            fullSymbol={activePane.symbol}
            logoid={quote?.logoid}
            baseLogoid={quote?.baseLogoid}
            currencyLogoid={quote?.currencyLogoid}
            size={20}
          />
          <span className="font-bold text-[13px] text-[#131722] dark:text-white">
            {getShortTicker(activePane.symbol)}
          </span>
          {quote?.close != null && (
            <span className="hidden md:inline-flex items-center gap-1.5 text-[12px] tabular-nums">
              <span className="font-semibold text-[#131722] dark:text-[#d1d4dc]">
                {formatPrice(quote.close, quote.currency)}
              </span>
              {change != null && (
                <span className={change >= 0 ? 'text-[#089981]' : 'text-[#f23645]'}>
                  {formatPercent(change)}
                </span>
              )}
            </span>
          )}
          <Search className="w-3.5 h-3.5 text-[#787b86]" />
        </button>

        {/* Compare button */}
        <button
          onClick={() => openSearchModal('compare')}
          className="h-8 px-1.5 rounded hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-[#6a6d78] dark:text-[#d1d4dc] flex items-center gap-1 text-[12px] shrink-0"
          title="Сравнить или добавить инструмент на график"
        >
          <PlusCircle className="w-4 h-4" />
        </button>

        {/* Active compare chips */}
        {activePane.compareSymbols.map((cs) => (
          <span
            key={cs}
            className="inline-flex items-center gap-1 h-6 px-2 rounded bg-[#2962ff]/15 text-[#2962ff] text-[11px] font-semibold shrink-0"
          >
            vs {getShortTicker(cs)}
            <button
              onClick={() =>
                updateActivePane({
                  compareSymbols: activePane.compareSymbols.filter((x) => x !== cs),
                })
              }
              className="hover:text-[#f23645]"
            >
              <X className="w-3 h-3" />
            </button>
          </span>
        ))}

        <div className="h-5 w-[1px] bg-[#e0e3eb] dark:bg-[#2a2e39] mx-0.5 shrink-0" />

        {/* Mobile Compact Timeframe Dropdown (< md) */}
        <div className="relative md:hidden shrink-0">
          <button
            onClick={() => setTfOpen((v) => !v)}
            className="h-7 px-2 rounded bg-[#2962ff]/12 text-[#2962ff] text-[12px] font-bold flex items-center gap-0.5"
            title="Выбрать таймфрейм"
          >
            {CHART_INTERVALS.find((t) => t.value === activePane.interval)?.label ||
              activePane.interval}
            <ChevronDown className="w-3 h-3" />
          </button>
          {tfOpen && (
            <div className="fixed left-12 top-[44px] w-[200px] bg-white dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] rounded-xl shadow-2xl p-2 z-50 grid grid-cols-3 gap-1">
              {CHART_INTERVALS.map((tf) => {
                const active = activePane.interval === tf.value;
                return (
                  <button
                    key={tf.value}
                    onClick={() => {
                      updateActivePane({ interval: tf.value });
                      setTfOpen(false);
                    }}
                    className={`h-8 rounded-lg text-[12px] font-semibold ${
                      active
                        ? 'bg-[#2962ff] text-white'
                        : 'hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39]'
                    }`}
                  >
                    {tf.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Desktop Timeframe pills (md+) */}
        <div className="hidden md:flex items-center gap-0.5 shrink-0">
          {CHART_INTERVALS.map((tf) => {
            const active = activePane.interval === tf.value;
            return (
              <button
                key={tf.value}
                onClick={() => updateActivePane({ interval: tf.value })}
                title={tf.full}
                className={`h-7 px-2 rounded text-[12px] font-semibold transition-colors ${
                  active
                    ? 'bg-[#2962ff]/15 text-[#2962ff]'
                    : 'text-[#131722] dark:text-[#d1d4dc] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39]'
                }`}
              >
                {tf.label}
              </button>
            );
          })}
        </div>

        <div className="h-5 w-[1px] bg-[#e0e3eb] dark:bg-[#2a2e39] mx-0.5 shrink-0" />

        {/* Chart Style selector */}
        <div className="relative shrink-0">
          <button
            onClick={() => setStyleOpen(!styleOpen)}
            className="h-8 px-2 rounded hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] flex items-center gap-1 text-[12px] font-medium text-[#131722] dark:text-[#d1d4dc]"
            title="Тип графика"
          >
            <CandlestickChart className="w-4 h-4" />
            <span className="hidden xl:inline">{currentStyleLabel}</span>
            <ChevronDown className="w-3 h-3 opacity-60" />
          </button>

          {styleOpen && (
            <div className="fixed top-[44px] bg-white dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] rounded-xl shadow-2xl p-1.5 w-[180px] z-50">
              {CHART_STYLES.map((st) => (
                <button
                  key={st.value}
                  onClick={() => {
                    updateActivePane({ style: st.value });
                    setStyleOpen(false);
                  }}
                  className={`w-full text-left px-3 py-1.5 rounded-lg text-[13px] ${
                    activePane.style === st.value
                      ? 'bg-[#2962ff]/15 text-[#2962ff] font-semibold'
                      : 'hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39]'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="h-5 w-[1px] bg-[#e0e3eb] dark:bg-[#2a2e39] mx-0.5 shrink-0" />

        {/* Indicators Button */}
        <button
          onClick={onOpenIndicators}
          className="h-8 px-2.5 rounded hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] flex items-center gap-1.5 text-[12px] font-medium text-[#131722] dark:text-[#d1d4dc] shrink-0"
          title="Индикаторы и стратегии Pine"
        >
          <span className="font-serif italic font-bold text-[14px] leading-none">fx</span>
          <span className="hidden lg:inline">Индикаторы</span>
          {(chartEngineMode === 'pine' ? pineLayers.length : activePane.studies.length) > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-[#2962ff] text-white text-[10px] font-bold">
              {chartEngineMode === 'pine' ? pineLayers.length : activePane.studies.length}
            </span>
          )}
        </button>

        {/* Alert button */}
        <button
          onClick={onOpenAlert}
          className="h-8 px-2.5 rounded hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] flex items-center gap-1.5 text-[12px] font-medium text-[#131722] dark:text-[#d1d4dc] shrink-0"
          title="Создать ценовое оповещение"
        >
          <Bell className="w-4 h-4" />
          <span className="hidden xl:inline">Оповещение</span>
        </button>

        {/* Bar Replay (Симулятор рынка) */}
        <button
          onClick={() => {
            if (chartEngineMode !== 'pine') setChartEngineMode('pine');
            if (barReplayIndex !== null) {
              setBarReplayIndex(null);
            } else if (candles.length > 40) {
              setBarReplayIndex(Math.floor(candles.length * 0.65));
              pushToast('Симулятор рынка включён', 'Нажимайте «+1 бар» или Play для пошаговой отладки индикатора', 'info');
            }
          }}
          className={`h-8 px-2 rounded flex items-center gap-1 text-[12px] font-medium shrink-0 transition-colors ${
            barReplayIndex !== null
              ? 'bg-[#2962ff]/15 text-[#2962ff] font-semibold'
              : 'hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-[#131722] dark:text-[#d1d4dc]'
          }`}
          title="Симулятор рынка (Bar Replay — тестирование индикатора бар за баром)"
        >
          <FastForward className="w-4 h-4" />
          <span className="hidden xl:inline">Симулятор</span>
        </button>

        <div className="h-5 w-[1px] bg-[#e0e3eb] dark:bg-[#2a2e39] mx-0.5 shrink-0" />

        {/* Dual Engine Mode Switcher: Pine Studio vs Official TV Embed */}
        <div
          className="flex items-center p-0.5 rounded-lg bg-[#f0f3fa] dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] shrink-0"
          title="Переключение между Pine Studio (выполнение вашего кода Pine v6) и официальным виджетом TradingView"
        >
          <button
            onClick={() => {
              setChartEngineMode('pine');
              setChartLayout('1');
            }}
            className={`h-6 px-2 rounded-md text-[11px] font-semibold flex items-center gap-1 transition-all ${
              chartEngineMode === 'pine'
                ? 'bg-[#2962ff] text-white shadow-sm'
                : 'text-[#6a6d78] dark:text-[#b2b5be] hover:text-[#131722] dark:hover:text-white'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Pine Studio</span>
            <span className="sm:hidden">Pine</span>
          </button>
          <button
            onClick={() => setChartEngineMode('tv-embed')}
            className={`h-6 px-2 rounded-md text-[11px] font-semibold flex items-center gap-1 transition-all ${
              chartEngineMode === 'tv-embed'
                ? 'bg-[#2962ff] text-white shadow-sm'
                : 'text-[#6a6d78] dark:text-[#b2b5be] hover:text-[#131722] dark:hover:text-white'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Виджет TV</span>
            <span className="sm:hidden">TV</span>
          </button>
        </div>
      </div>

      {/* Right controls */}
      <div className="flex items-center gap-1 shrink-0">
        {/* Multi-chart Layout Switcher */}
        <div className="relative">
          <button
            onClick={() => setLayoutOpen(!layoutOpen)}
            className="h-8 px-2 rounded hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] flex items-center gap-1 text-[12px] font-medium text-[#131722] dark:text-[#d1d4dc]"
            title="Выбрать расположение графиков"
          >
            {layoutOptions.find((l) => l.id === chartLayout)?.icon}
            <ChevronDown className="w-3 h-3 opacity-60" />
          </button>

          {layoutOpen && (
            <div className="fixed right-24 top-[44px] w-[220px] bg-white dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] rounded-xl shadow-2xl p-1.5 z-50">
              <div className="px-2.5 py-1 text-[11px] font-semibold uppercase text-[#787b86]">
                Расположение графиков
              </div>
              {layoutOptions.map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => {
                    setChartLayout(opt.id);
                    if (opt.id !== '1') setChartEngineMode('tv-embed');
                    setLayoutOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] ${
                    chartLayout === opt.id
                      ? 'bg-[#2962ff]/15 text-[#2962ff] font-semibold'
                      : 'hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39]'
                  }`}
                >
                  {opt.icon}
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Theme toggle */}
        <button
          onClick={toggleTheme}
          className="w-8 h-8 rounded hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] flex items-center justify-center text-[#131722] dark:text-[#d1d4dc]"
          title={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        {/* Fullscreen */}
        <button
          onClick={onToggleFullscreen}
          className="w-8 h-8 rounded hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] flex items-center justify-center text-[#131722] dark:text-[#d1d4dc]"
          title="Полноэкранный режим"
        >
          {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>

        {/* Publish Idea */}
        <button
          onClick={() => setPublishIdeaOpen(true)}
          className="hidden sm:inline-flex items-center gap-1.5 h-7 px-3 rounded-md bg-[#2962ff] hover:bg-[#1e53e5] text-white text-[12px] font-semibold transition-colors"
        >
          <Send className="w-3.5 h-3.5" />
          Опубликовать
        </button>
      </div>
    </div>
  );
};
